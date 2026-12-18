import { timingSafeEqual } from "node:crypto";

/**
 * Bearer-secret check for the scheduled expiry sweep (issue #38).
 *
 * Pure and dependency-free (no env read, no network) so the cron route's auth
 * branch is unit-testable without a Supabase client. `node:crypto` keeps the
 * comparison constant-time; the route that calls this runs on the Node runtime.
 */

const BEARER_PREFIX = "Bearer ";

/**
 * True only for `Authorization: Bearer <secret>` with a non-empty configured
 * secret and an exact byte-for-byte match. A missing secret always denies — an
 * unauthenticated sweep must never run.
 */
export function isCronAuthorized(
  authorization: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || !authorization) return false;
  if (!authorization.startsWith(BEARER_PREFIX)) return false;

  const provided = authorization.slice(BEARER_PREFIX.length).trim();
  if (!provided) return false;

  const providedBytes = Buffer.from(provided, "utf8");
  const secretBytes = Buffer.from(secret, "utf8");
  if (providedBytes.length !== secretBytes.length) return false;

  return timingSafeEqual(providedBytes, secretBytes);
}
