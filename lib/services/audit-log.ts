import type { AuditEvent } from "@/lib/domain/types";
import { dateKey } from "@/lib/time";

/**
 * Pure filtering helpers for the admin audit page (#13 / A1).
 * Kept free of server-only imports so they can be unit tested directly.
 */

export const AUDIT_EVENT_TYPES = [
  "appointment.created",
  "appointment.approved",
  "appointment.rejected",
  "appointment.rescheduled",
  "appointment.cancelled",
  "appointment.completed",
  "appointment.no_show",
] as const;

export interface AuditFilter {
  type?: string;
  actor?: string;
  from?: string;
  to?: string;
}

type SearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseDate(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && DATE_PATTERN.test(trimmed) ? trimmed : undefined;
}

export function parseAuditFilter(input: SearchParams): AuditFilter {
  const rawType = (first(input.type) ?? "").trim();
  const type = (AUDIT_EVENT_TYPES as readonly string[]).includes(rawType)
    ? rawType
    : undefined;
  const actor = (first(input.actor) ?? "").trim().slice(0, 80) || undefined;
  let from = parseDate(first(input.from));
  let to = parseDate(first(input.to));
  if (from && to && from > to) [from, to] = [to, from];
  return {
    ...(type ? { type } : {}),
    ...(actor ? { actor } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

export function filterAuditEvents(
  events: readonly AuditEvent[],
  filter: AuditFilter,
): AuditEvent[] {
  const actorNeedle = filter.actor?.trim().toLowerCase();
  return events.filter((event) => {
    if (filter.type && event.type !== filter.type) return false;
    if (actorNeedle) {
      const haystack = `${event.actorName} ${event.actorId}`.toLowerCase();
      if (!haystack.includes(actorNeedle)) return false;
    }
    const day = dateKey(new Date(event.createdAt));
    if (filter.from && day < filter.from) return false;
    if (filter.to && day > filter.to) return false;
    return true;
  });
}
