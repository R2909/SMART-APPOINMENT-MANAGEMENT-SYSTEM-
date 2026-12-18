import type { Appointment } from "@/lib/domain/types";

/**
 * Pending-hold expiry rules shared by both repository adapters.
 *
 * The database is the source of truth: `appointments.expires_at` is minted by
 * `private.set_pending_expiry()` (supabase/migrations/0010_pending_expiry.sql)
 * with `clinic_settings.pending_expiry_hours`, clamped to `start_at`, and
 * `private.blocks_slot()` treats a stale hold as not occupying its slot. The
 * static adapter mirrors those two rules here so demo mode cannot hold a slot
 * forever and so the read predicates stay identical.
 *
 * No `server-only` import: this module is isomorphic and unit-testable.
 */

/** Mirrors the `clinic_settings.pending_expiry_hours` default in 0010. */
export const PENDING_EXPIRY_HOURS = 48;

/** Mirrors the `p_limit` default of `public.expire_stale_appointments`. */
export const PENDING_EXPIRY_SWEEP_LIMIT = 500;

const MAX_SWEEP_LIMIT = 5000;

/** Clamps a caller-supplied sweep limit into `[1, 5000]`, defaulting when invalid. */
export function normalizeSweepLimit(limit: number): number {
  if (!Number.isFinite(limit)) return PENDING_EXPIRY_SWEEP_LIMIT;
  return Math.min(Math.max(Math.trunc(limit), 1), MAX_SWEEP_LIMIT);
}

function toMillis(value: Date | string): number {
  return typeof value === "string" ? Date.parse(value) : value.getTime();
}

/**
 * Deadline a pending hold would get when it enters `pending` at `now`: the TTL
 * clamped to the appointment start (the `expires_at <= start_at` invariant).
 *
 * Returns `undefined` when the start is not in the future. The database rejects
 * past starts (`book_appointment` -> OUTSIDE_AVAILABILITY), and legacy fixtures
 * use past timestamps; minting a deadline that is already elapsed there would
 * silently turn an existing pending row into a ghost.
 */
export function mintPendingExpiry(
  startAt: string,
  now: Date | string = new Date(),
  hours: number = PENDING_EXPIRY_HOURS,
): string | undefined {
  const start = Date.parse(startAt);
  const reference = toMillis(now);
  if (!Number.isFinite(start) || !Number.isFinite(reference) || start <= reference) {
    return undefined;
  }
  return new Date(Math.min(reference + hours * 3_600_000, start)).toISOString();
}

/** True when a `pending` row's hold deadline has passed (mirrors `blocks_slot`). */
export function isPendingHoldStale(
  appointment: Pick<Appointment, "status" | "expiresAt">,
  now: Date | string = new Date(),
): boolean {
  if (appointment.status !== "pending" || !appointment.expiresAt) return false;
  const deadline = Date.parse(appointment.expiresAt);
  const reference = toMillis(now);
  if (!Number.isFinite(deadline) || !Number.isFinite(reference)) return false;
  return deadline <= reference;
}

/**
 * True when the row still occupies its `[startAt,endAt)` range.
 * Cancelled rows and stale pending holds do not — same predicate as
 * `private.blocks_slot(status, expires_at)` in 0010.
 */
export function holdsSlot(
  appointment: Pick<Appointment, "status" | "expiresAt">,
  now: Date | string = new Date(),
): boolean {
  return appointment.status !== "cancelled" && !isPendingHoldStale(appointment, now);
}
