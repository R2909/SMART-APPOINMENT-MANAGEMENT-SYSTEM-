import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { hashPassword } from "@/lib/auth/password";
import { getRepositories } from "@/lib/container";
import { getStore } from "@/lib/store";

/**
 * Static-mode password reset tokens (#15).
 *
 * - 32-byte random token returned once to the caller (dev link only); only its
 *   SHA-256 hash is stored.
 * - 30-minute expiry, single use.
 * - Requesting a new token invalidates earlier unused tokens for that user.
 * - A missing email, guest, or disabled account yields no token (the action
 *   still returns the same neutral response to prevent enumeration).
 */

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashesEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function createPasswordResetToken(
  email: string,
  nowMs: number = Date.now(),
): Promise<string | undefined> {
  const user = await getRepositories().users.findByEmail(email);
  if (!user || user.isGuest || user.disabled) return undefined;

  const token = randomBytes(24).toString("hex");
  const store = getStore();
  const nowIso = new Date(nowMs).toISOString();
  for (const record of store.passwordResetTokens) {
    if (record.userId === user.id && !record.usedAt) {
      record.usedAt = nowIso;
    }
  }
  store.passwordResetTokens.push({
    tokenHash: hashToken(token),
    userId: user.id,
    expiresAt: new Date(nowMs + RESET_TOKEN_TTL_MS).toISOString(),
    createdAt: nowIso,
  });
  return token;
}

export type ConsumeResetResult =
  | { ok: true; userId: string }
  | { ok: false; code: "TOKEN_INVALID" };

export async function consumePasswordResetToken(
  token: string,
  newPassword: string,
  nowMs: number = Date.now(),
): Promise<ConsumeResetResult> {
  const trimmed = token.trim();
  if (!trimmed) return { ok: false, code: "TOKEN_INVALID" };
  const store = getStore();
  const tokenHash = hashToken(trimmed);
  // Constant-time hash comparison (#15 low finding).
  const record = store.passwordResetTokens.find((item) =>
    hashesEqual(item.tokenHash, tokenHash),
  );
  if (
    !record ||
    record.usedAt ||
    Date.parse(record.expiresAt) <= nowMs
  ) {
    return { ok: false, code: "TOKEN_INVALID" };
  }

  record.usedAt = new Date(nowMs).toISOString();
  const repos = getRepositories();
  const account = await repos.users.findById(record.userId);
  await repos.users.updatePasswordHash(
    record.userId,
    hashPassword(newPassword),
  );
  // #48: a password reset must revoke every existing session.
  await repos.users.setSessionVersion(
    record.userId,
    (account?.sessionVersion ?? 0) + 1,
  );
  return { ok: true, userId: record.userId };
}
