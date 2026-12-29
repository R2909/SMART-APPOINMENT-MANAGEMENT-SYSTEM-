import "server-only";

import type { NotificationRecord } from "@/lib/domain/types";
import { getRepositories } from "@/lib/container";

export const PATIENT_NOTIFICATIONS_PAGE_SIZE = 10;

function createdAtMs(iso: string): number {
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : 0;
}

/**
 * Patient's own notification history, newest first (stable on equal times).
 * Rows are filtered to `patientId === userId` as defence-in-depth on top of
 * the Supabase patient RLS policy on `notifications` (#26).
 */
export async function getPatientNotifications(
  userId: string,
): Promise<NotificationRecord[]> {
  const rows = await getRepositories().notifications.listByPatient(userId);
  return rows
    .map((record, index) => ({ record, index }))
    .filter(({ record }) => record.patientId === userId)
    .sort((a, b) => {
      const diff =
        createdAtMs(b.record.createdAt) - createdAtMs(a.record.createdAt);
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map(({ record }) => record);
}

/** Reads `?page=` defensively: invalid/negative values fall back to page 1. */
export function parseNotificationsPage(
  raw: string | string[] | undefined,
): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export interface PatientNotificationsPage {
  items: NotificationRecord[];
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  /** 1-based index of the first visible row (0 when the list is empty). */
  from: number;
  /** 1-based index of the last visible row (0 when the list is empty). */
  to: number;
}

/** Slices a page and clamps out-of-range requests to `[1, totalPages]`. */
export function paginatePatientNotifications(
  records: readonly NotificationRecord[],
  requestedPage: number,
  pageSize: number = PATIENT_NOTIFICATIONS_PAGE_SIZE,
): PatientNotificationsPage {
  const safeSize =
    Number.isFinite(pageSize) && pageSize >= 1
      ? Math.floor(pageSize)
      : PATIENT_NOTIFICATIONS_PAGE_SIZE;
  const total = records.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const requested = Number.isFinite(requestedPage)
    ? Math.floor(requestedPage)
    : 1;
  const page = Math.min(Math.max(1, requested), totalPages);
  const start = (page - 1) * safeSize;
  const items = records.slice(start, start + safeSize);
  return {
    items,
    page,
    totalPages,
    total,
    pageSize: safeSize,
    from: total === 0 ? 0 : start + 1,
    to: Math.min(total, start + safeSize),
  };
}
