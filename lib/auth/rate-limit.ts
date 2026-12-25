import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";

import { isSupabaseMode } from "@/lib/config/env";
import type { LoginAttemptRecord } from "@/lib/domain/types";
import { getStore } from "@/lib/store";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Login / registration rate limiter (issue #15, hardened by #47/#49/#51).
 *
 * Fixed 15-minute window; 5 failures lock the key until 15 minutes after the
 * threshold failure. Two dimensions are checked for every auth attempt:
 *   1. email + client IP: `sha256(lower(email) + ":" + sha256(ip + secret))`
 *   2. email only: `sha256("email:" + lower(email))`
 * The email-only bucket cannot be bypassed by rotating `x-forwarded-for`.
 * Neither raw emails nor raw IPs are stored. A successful sign-in clears both
 * counters, and rows untouched for 24h are purged.
 *
 * Client IP trust: on Vercel only the platform headers are trusted
 * (`x-vercel-forwarded-for`, then `x-real-ip`); generic `x-forwarded-for` uses
 * the rightmost (closest proxy) hop. Static mode uses the in-memory store;
 * Supabase mode uses `public.login_attempts` (migration 0012) via the
 * service-role admin client and fails open with a server log if unavailable.
 */

export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const RATE_LIMIT_MAX_FAILURES = 5;
export const RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function secretSalt(): string {
  return (
    process.env.AUTH_SECRET ??
    process.env.SESSION_SECRET ??
    "smart-appointments-dev-salt"
  );
}

export function hashIp(ip: string | undefined): string {
  return sha256(`${ip?.trim() || "unknown"}:${secretSalt()}`);
}

export function rateLimitKey(email: string, ip?: string): string {
  return sha256(`${email.trim().toLowerCase()}:${hashIp(ip)}`);
}

export function emailRateLimitKey(email: string): string {
  return sha256(`email:${email.trim().toLowerCase()}`);
}

export function resetConfirmRateLimitKey(token: string): string {
  return sha256(`reset-confirm:${token.trim()}`);
}

/** Reads the client IP best-effort; never throws outside a request scope. */
export async function getRequestIp(): Promise<string> {
  try {
    const store = await headers();
    const vercel = store.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercel) return vercel;
    const realIp = store.get("x-real-ip")?.trim();
    if (realIp) return realIp;
    const forwarded = store.get("x-forwarded-for");
    if (forwarded) {
      const hops = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
      // Rightmost hop is the one added by the closest trusted proxy; the
      // leftmost value is client-controlled.
      if (hops.length > 0) return hops[hops.length - 1]!;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

export interface RateLimitEvaluation {
  limited: boolean;
  retryAfterSeconds?: number;
}

/** Pure evaluation of one stored attempt record at `nowMs`. */
export function evaluateLoginAttempt(
  record: LoginAttemptRecord | undefined,
  nowMs: number,
): RateLimitEvaluation {
  if (!record) return { limited: false };
  const lockedUntil = record.lockedUntil ? Date.parse(record.lockedUntil) : NaN;
  if (Number.isFinite(lockedUntil) && lockedUntil > nowMs) {
    return {
      limited: true,
      retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil - nowMs) / 1000)),
    };
  }
  return { limited: false };
}

/** Pure next-state computation for one failure at `nowMs`. */
export function calculateFailureRecord(
  existing: LoginAttemptRecord | undefined,
  key: string,
  nowMs: number,
): LoginAttemptRecord {
  const nowIso = new Date(nowMs).toISOString();
  let failureCount = 0;
  let windowStartIso = nowIso;
  let lockedUntil: string | undefined;

  if (existing) {
    const windowStart = Date.parse(existing.windowStart);
    const windowExpired =
      !Number.isFinite(windowStart) ||
      nowMs - windowStart >= RATE_LIMIT_WINDOW_MS;
    if (!windowExpired) {
      failureCount = existing.failureCount;
      windowStartIso = existing.windowStart;
    }
  }

  failureCount += 1;
  if (failureCount >= RATE_LIMIT_MAX_FAILURES) {
    lockedUntil = new Date(nowMs + RATE_LIMIT_WINDOW_MS).toISOString();
  }

  return {
    key,
    failureCount,
    windowStart: windowStartIso,
    ...(lockedUntil ? { lockedUntil } : {}),
    updatedAt: nowIso,
  };
}

type LoginAttemptRow = {
  key: string;
  failure_count: number;
  window_start: string;
  locked_until: string | null;
  updated_at: string;
};

function rowToRecord(row: LoginAttemptRow): LoginAttemptRecord {
  return {
    key: row.key,
    failureCount: row.failure_count,
    windowStart: row.window_start,
    ...(row.locked_until ? { lockedUntil: row.locked_until } : {}),
    updatedAt: row.updated_at,
  };
}

async function readAttemptSupabase(
  key: string,
): Promise<LoginAttemptRecord | undefined> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("login_attempts")
      .select("key, failure_count, window_start, locked_until, updated_at")
      .eq("key", key)
      .maybeSingle();
    if (error) {
      console.error("[rate-limit] read failed:", error.message);
      return undefined;
    }
    return data ? rowToRecord(data as LoginAttemptRow) : undefined;
  } catch (error) {
    console.error(
      "[rate-limit] client unavailable:",
      error instanceof Error ? error.message : "unknown error",
    );
    return undefined;
  }
}

export async function readLoginAttempt(
  key: string,
): Promise<LoginAttemptRecord | undefined> {
  if (!isSupabaseMode) return getStore().loginAttempts[key];
  return readAttemptSupabase(key);
}

export async function checkRateLimitByKey(
  key: string,
  nowMs: number = Date.now(),
): Promise<RateLimitEvaluation> {
  return evaluateLoginAttempt(await readLoginAttempt(key), nowMs);
}

export async function recordFailureByKey(
  key: string,
  nowMs: number = Date.now(),
): Promise<LoginAttemptRecord> {
  if (!isSupabaseMode) {
    const store = getStore();
    const next = calculateFailureRecord(store.loginAttempts[key], key, nowMs);
    store.loginAttempts[key] = next;
    await cleanupLoginAttempts(nowMs);
    return next;
  }

  const existing = await readAttemptSupabase(key);
  const next = calculateFailureRecord(existing, key, nowMs);
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("login_attempts").upsert({
      key,
      failure_count: next.failureCount,
      window_start: next.windowStart,
      locked_until: next.lockedUntil ?? null,
      updated_at: next.updatedAt,
    });
    if (error) console.error("[rate-limit] write failed:", error.message);
  } catch (error) {
    console.error(
      "[rate-limit] client unavailable:",
      error instanceof Error ? error.message : "unknown error",
    );
  }
  await cleanupLoginAttempts(nowMs);
  return next;
}

export async function clearRateLimitByKey(key: string): Promise<void> {
  if (!isSupabaseMode) {
    delete getStore().loginAttempts[key];
    return;
  }
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("login_attempts").delete().eq("key", key);
    if (error) console.error("[rate-limit] clear failed:", error.message);
  } catch (error) {
    console.error(
      "[rate-limit] client unavailable:",
      error instanceof Error ? error.message : "unknown error",
    );
  }
}

function authKeys(email: string, ip?: string): string[] {
  return [rateLimitKey(email, ip), emailRateLimitKey(email)];
}

export async function checkLoginRateLimit(
  email: string,
  ip?: string,
  nowMs: number = Date.now(),
): Promise<RateLimitEvaluation> {
  let worst: RateLimitEvaluation = { limited: false };
  for (const key of authKeys(email, ip)) {
    const evaluation = await checkRateLimitByKey(key, nowMs);
    if (
      evaluation.limited &&
      (!worst.limited ||
        (evaluation.retryAfterSeconds ?? 0) > (worst.retryAfterSeconds ?? 0))
    ) {
      worst = evaluation;
    }
  }
  return worst;
}

export async function recordLoginFailure(
  email: string,
  ip?: string,
  nowMs: number = Date.now(),
): Promise<LoginAttemptRecord> {
  let last: LoginAttemptRecord | undefined;
  for (const key of authKeys(email, ip)) {
    last = await recordFailureByKey(key, nowMs);
  }
  return last!;
}

export async function clearLoginFailures(
  email: string,
  ip?: string,
): Promise<void> {
  for (const key of authKeys(email, ip)) {
    await clearRateLimitByKey(key);
  }
}

/** Removes counters untouched for 24 hours; returns the number removed. */
export async function cleanupLoginAttempts(
  nowMs: number = Date.now(),
): Promise<number> {
  const cutoffMs = nowMs - RATE_LIMIT_RETENTION_MS;
  if (!isSupabaseMode) {
    const store = getStore();
    let removed = 0;
    for (const [key, record] of Object.entries(store.loginAttempts)) {
      if (Date.parse(record.updatedAt) < cutoffMs) {
        delete store.loginAttempts[key];
        removed += 1;
      }
    }
    return removed;
  }
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("cleanup_login_attempts", {
      p_before: new Date(cutoffMs).toISOString(),
    });
    if (error) {
      console.error("[rate-limit] cleanup failed:", error.message);
      return 0;
    }
    return typeof data === "number" ? data : 0;
  } catch (error) {
    console.error(
      "[rate-limit] client unavailable:",
      error instanceof Error ? error.message : "unknown error",
    );
    return 0;
  }
}
