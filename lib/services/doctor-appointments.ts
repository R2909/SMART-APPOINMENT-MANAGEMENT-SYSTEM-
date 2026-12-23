import type {
  AppointmentStatus,
  AppointmentWithDetails,
} from "@/lib/domain/types";
import { dateKey } from "@/lib/time";

/**
 * Pure read-model helpers for the doctor portal (#12).
 *
 * Kept free of `server-only` / repository imports so the doctor pages, the
 * dashboard and unit tests share one definition of "upcoming", filtering and
 * pagination.
 */

export const DOCTOR_APPOINTMENTS_PAGE_SIZE = 10;

export const DOCTOR_APPOINTMENT_STATUSES = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
  "no_show",
] as const satisfies readonly AppointmentStatus[];

/** Status tabs plus an `upcoming` cross-status tab. */
export const DOCTOR_APPOINTMENT_TABS = [
  "all",
  "upcoming",
  ...DOCTOR_APPOINTMENT_STATUSES,
] as const;

export type DoctorAppointmentTab = (typeof DOCTOR_APPOINTMENT_TABS)[number];

export interface DoctorAppointmentsQuery {
  tab: DoctorAppointmentTab;
  /** Inclusive clinic-local date (YYYY-MM-DD). */
  from?: string;
  /** Inclusive clinic-local date (YYYY-MM-DD). */
  to?: string;
  page: number;
}

type SearchParams = Record<string, string | string[] | undefined>;
type AppointmentTimes = Pick<
  AppointmentWithDetails,
  "startAt" | "endAt" | "status"
>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isTab(value: string | undefined): value is DoctorAppointmentTab {
  return Boolean(value) && (DOCTOR_APPOINTMENT_TABS as readonly string[]).includes(value as string);
}

function parseDate(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || !DATE_PATTERN.test(trimmed)) return undefined;
  const [year, month, day] = trimmed.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return valid ? trimmed : undefined;
}

/**
 * Normalizes URL search params into a safe query: unknown tabs fall back to
 * `all`, malformed dates are ignored, a reversed range is swapped, and the
 * page is a positive integer. Uses `status` as the legacy public param name.
 */
export function parseDoctorAppointmentsQuery(
  input: SearchParams,
): DoctorAppointmentsQuery {
  // Empty strings are treated as absent so `?tab=&status=pending` still
  // resolves the legacy `status` param (review low finding).
  const rawTab =
    (first(input.tab) ?? "").trim() ||
    (first(input.status) ?? "").trim() ||
    undefined;
  const tab: DoctorAppointmentTab = isTab(rawTab) ? rawTab : "all";
  let from = parseDate(first(input.from));
  let to = parseDate(first(input.to));
  if (from && to && from > to) [from, to] = [to, from];
  const rawPage = (first(input.page) ?? "").trim();
  const parsedPage = /^\d+$/.test(rawPage)
    ? Number.parseInt(rawPage, 10)
    : NaN;
  const page =
    Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  return {
    tab,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    page,
  };
}

/** Only live appointments can still be upcoming. */
const UPCOMING_STATUSES: readonly AppointmentStatus[] = [
  "pending",
  "confirmed",
];

/**
 * Single definition of "upcoming": the appointment is still pending/confirmed
 * and its end time has not passed. `completed`, `cancelled` and `no_show`
 * are history even when their clock time is in the future (Day-1 review).
 * Also used by the patient queries so the two surfaces agree.
 */
export function isUpcomingAppointment(
  appointment: Pick<AppointmentTimes, "endAt" | "status">,
  now: number = Date.now(),
): boolean {
  return (
    UPCOMING_STATUSES.includes(appointment.status) &&
    new Date(appointment.endAt).getTime() >= now
  );
}

export function getUpcomingDoctorAppointments<T extends AppointmentTimes>(
  appointments: readonly T[],
  now: number = Date.now(),
): T[] {
  return appointments.filter((appointment) =>
    isUpcomingAppointment(appointment, now),
  );
}

export function filterDoctorAppointments<
  T extends Pick<AppointmentWithDetails, "startAt" | "endAt" | "status">,
>(
  appointments: readonly T[],
  query: Pick<DoctorAppointmentsQuery, "tab" | "from" | "to">,
  now: number = Date.now(),
): T[] {
  return appointments.filter((appointment) => {
    if (query.tab === "upcoming") {
      if (!isUpcomingAppointment(appointment, now)) return false;
    } else if (query.tab !== "all" && appointment.status !== query.tab) {
      return false;
    }

    const day = dateKey(new Date(appointment.startAt));
    if (query.from && day < query.from) return false;
    if (query.to && day > query.to) return false;
    return true;
  });
}

export interface PaginatedDoctorAppointments<T> {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
}

/** Clamps the requested page into range and slices the filtered list. */
export function paginateDoctorAppointments<T>(
  appointments: readonly T[],
  page: number,
  pageSize: number = DOCTOR_APPOINTMENTS_PAGE_SIZE,
): PaginatedDoctorAppointments<T> {
  const safeSize =
    Number.isFinite(pageSize) && pageSize >= 1
      ? Math.floor(pageSize)
      : DOCTOR_APPOINTMENTS_PAGE_SIZE;
  const total = appointments.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const requested = Number.isFinite(page) ? Math.floor(page) : 1;
  const safePage = Math.min(Math.max(1, requested), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    items: appointments.slice(start, start + safeSize),
    page: safePage,
    totalPages,
    total,
    pageSize: safeSize,
  };
}

/** Newest first for the full history table. */
export function sortDoctorAppointmentsDesc<
  T extends Pick<AppointmentWithDetails, "startAt">,
>(appointments: readonly T[]): T[] {
  return [...appointments].sort(
    (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
  );
}

/** Ascending start time for queues (pending requests, today's list). */
export function sortDoctorAppointmentsAsc<
  T extends Pick<AppointmentWithDetails, "startAt">,
>(appointments: readonly T[]): T[] {
  return [...appointments].sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
  );
}
