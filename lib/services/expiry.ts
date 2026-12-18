import "server-only";

import { normalizeSweepLimit } from "@/lib/domain/appointment-expiry";
import { getRepositories } from "@/lib/container";

/**
 * Pending-hold expiry service (issue #38).
 *
 * The database sweep lives in `public.expire_stale_appointments(int)`
 * (supabase/migrations/0010_pending_expiry.sql, service_role only). This module
 * is the single application entry point for it: the cron route calls
 * `sweepExpiredPendingAppointments`, and the repository port selects the
 * adapter (RPC in Supabase mode, deterministic in-memory sweep in demo mode).
 *
 * The cron authorization predicate is `isCronAuthorized` in
 * `lib/auth/cron.ts` (pure, no server imports).
 */

export const SWEEP_LIMIT = 500;

/**
 * Cancels stale pending appointments and returns how many rows were swept.
 *
 * Safe to call repeatedly (the sweep is idempotent). Errors are re-thrown for
 * the route to map to a 503 — the route never forwards the DB message.
 */
export async function sweepExpiredPendingAppointments(
  limit: number = SWEEP_LIMIT,
): Promise<number> {
  const repositories = getRepositories();
  return repositories.appointments.expireStalePending(normalizeSweepLimit(limit));
}
