import { beforeEach, describe, expect, it } from "vitest";

import {
  calculateFailureRecord,
  cleanupLoginAttempts,
  clearLoginFailures,
  checkLoginRateLimit,
  checkRateLimitByKey,
  evaluateLoginAttempt,
  RATE_LIMIT_MAX_FAILURES,
  RATE_LIMIT_WINDOW_MS,
  rateLimitKey,
  recordFailureByKey,
  recordLoginFailure,
  resetConfirmRateLimitKey,
} from "@/lib/auth/rate-limit";
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  RESET_TOKEN_TTL_MS,
} from "@/lib/auth/reset";
import {
  disableUser,
  inviteStaff,
  listStaffAuditEvents,
} from "@/lib/auth/staff";
import { loginUser } from "@/lib/auth/store";
import { resetContainer } from "@/lib/container";
import type { SessionUser } from "@/lib/domain/types";
import {
  disableUserSchema,
  inviteStaffSchema,
  loginSchema,
  registerSchema,
} from "@/lib/validation/schemas";
import { getStore, resetStore } from "@/lib/store";

const admin: SessionUser = {
  id: "u-admin",
  name: "أحمد المدير",
  email: "admin@demo.com",
  role: "admin",
  isGuest: false,
};

const patient: SessionUser = {
  id: "u-patient",
  name: "ليان العتيبي",
  email: "patient@demo.com",
  role: "patient",
  isGuest: false,
};

beforeEach(() => {
  resetStore();
  resetContainer();
});

describe("auth input schemas (#15 validation parity)", () => {
  it("rejects invalid login input with field errors", () => {
    const parsed = loginSchema.safeParse({ email: "not-an-email", password: "" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const keys = parsed.error.issues.map((issue) => issue.path[0]);
      expect(keys).toContain("email");
      expect(keys).toContain("password");
    }
  });

  it("rejects short passwords and invalid registration emails", () => {
    expect(
      registerSchema.safeParse({
        name: "أ",
        email: "bad",
        password: "123",
      }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({
        name: "مستخدم جديد",
        email: "new@example.com",
        password: "secret123",
      }).success,
    ).toBe(true);
  });
});

describe("login rate limiter (#15)", () => {
  const start = Date.UTC(2026, 11, 23, 10, 0, 0);

  it("uses an opaque key that never contains the raw email or IP", () => {
    const key = rateLimitKey("Patient@Demo.com", "203.0.113.9");
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(key).not.toContain("patient");
    expect(key).not.toContain("203.0.113.9");
    // Email normalization is case-insensitive.
    expect(rateLimitKey("patient@demo.com", "203.0.113.9")).toBe(key);
  });

  it("locks the key after 5 failures and reports retryAfterSeconds", async () => {
    const email = "patient@demo.com";
    const ip = "203.0.113.9";
    for (let index = 0; index < RATE_LIMIT_MAX_FAILURES; index += 1) {
      const before = await checkLoginRateLimit(email, ip, start + index * 1000);
      expect(before.limited).toBe(false);
      await recordLoginFailure(email, ip, start + index * 1000);
    }

    const locked = await checkLoginRateLimit(email, ip, start + 10_000);
    expect(locked.limited).toBe(true);
    expect(locked.retryAfterSeconds).toBeGreaterThan(0);
    expect(locked.retryAfterSeconds).toBeLessThanOrEqual(
      RATE_LIMIT_WINDOW_MS / 1000,
    );
  });

  it("locks the email dimension too, so IP rotation cannot bypass the lock (#51)", async () => {
    for (let index = 0; index < RATE_LIMIT_MAX_FAILURES; index += 1) {
      await recordLoginFailure("patient@demo.com", "198.51.100.1", start);
    }
    expect(
      (await checkLoginRateLimit("patient@demo.com", "198.51.100.1", start))
        .limited,
    ).toBe(true);
    // Same email through a rotated IP is still locked (email-only bucket).
    expect(
      (await checkLoginRateLimit("patient@demo.com", "198.51.100.2", start))
        .limited,
    ).toBe(true);
    // A different email from the same IP is unaffected.
    expect(
      (await checkLoginRateLimit("doctor@demo.com", "198.51.100.1", start))
        .limited,
    ).toBe(false);
  });

  it("cleans stale rows when recording new failures (#49)", async () => {
    const oldStart = start;
    for (let index = 0; index < 2; index += 1) {
      await recordLoginFailure("stale@demo.com", "198.51.100.3", oldStart);
    }
    const later = oldStart + 25 * 60 * 60 * 1000;
    await recordLoginFailure("fresh@demo.com", "198.51.100.3", later);
    expect(
      (await checkLoginRateLimit("stale@demo.com", "198.51.100.3", later))
        .limited,
    ).toBe(false);
    // The stale bucket was purged, not just expired.
    expect(getStore().loginAttempts[rateLimitKey("stale@demo.com", "198.51.100.3")]).toBeUndefined();
  });

  it("clears the counter after a successful sign-in", async () => {
    const email = "patient@demo.com";
    const ip = "198.51.100.7";
    for (let index = 0; index < 4; index += 1) {
      await recordLoginFailure(email, ip, start);
    }
    expect(
      (await checkLoginRateLimit(email, ip, start)).limited,
    ).toBe(false);
    await clearLoginFailures(email, ip);
    for (let index = 0; index < 4; index += 1) {
      await recordLoginFailure(email, ip, start);
    }
    // After clearing, the previous 4 failures no longer count toward the lock.
    expect(
      (await checkLoginRateLimit(email, ip, start)).limited,
    ).toBe(false);
  });

  it("resets the counter when the 15-minute window expires", async () => {
    const email = "patient@demo.com";
    const ip = "198.51.100.8";
    for (let index = 0; index < 4; index += 1) {
      await recordLoginFailure(email, ip, start);
    }
    const afterWindow = start + RATE_LIMIT_WINDOW_MS + 1;
    await recordLoginFailure(email, ip, afterWindow);
    expect(
      (await checkLoginRateLimit(email, ip, afterWindow + 1000)).limited,
    ).toBe(false);
  });

  it("locks until 15 minutes after the threshold failure", () => {
    const existing = {
      key: "k",
      failureCount: 4,
      windowStart: new Date(start).toISOString(),
      updatedAt: new Date(start).toISOString(),
    };
    const next = calculateFailureRecord(existing, "k", start + 60_000);
    expect(next.failureCount).toBe(5);
    expect(next.lockedUntil).toBe(
      new Date(start + 60_000 + RATE_LIMIT_WINDOW_MS).toISOString(),
    );
    const evaluation = evaluateLoginAttempt(next, start + 60_000);
    expect(evaluation).toEqual({
      limited: true,
      retryAfterSeconds: RATE_LIMIT_WINDOW_MS / 1000,
    });
  });

  it("throttles reset-confirm attempts by token key (#47)", async () => {
    const key = resetConfirmRateLimitKey("secret-token");
    for (let index = 0; index < RATE_LIMIT_MAX_FAILURES; index += 1) {
      expect((await checkRateLimitByKey(key, start)).limited).toBe(false);
      await recordFailureByKey(key, start);
    }
    expect((await checkRateLimitByKey(key, start)).limited).toBe(true);
    expect(
      (await checkRateLimitByKey(resetConfirmRateLimitKey("other"), start))
        .limited,
    ).toBe(false);
  });

  it("cleans up rows untouched for 24 hours", async () => {
    const email = "patient@demo.com";
    await recordLoginFailure(email, "198.51.100.9", start);
    expect(await cleanupLoginAttempts(start + 23 * 60 * 60 * 1000)).toBe(0);
    // Two buckets per failure: email+IP and email-only (#51).
    expect(await cleanupLoginAttempts(start + 25 * 60 * 60 * 1000)).toBe(2);
    expect(
      (await checkLoginRateLimit(email, "198.51.100.9", start)).limited,
    ).toBe(false);
  });
});

describe("password reset tokens (static mode, #15)", () => {
  it("issues a single-use token that sets a new password", async () => {
    const token = await createPasswordResetToken("patient@demo.com");
    expect(token).toBeTruthy();
    const consumed = await consumePasswordResetToken(token!, "newpass123");
    expect(consumed.ok).toBe(true);

    const oldLogin = await loginUser("patient@demo.com", "patient123");
    expect(oldLogin.ok).toBe(false);
    const newLogin = await loginUser("patient@demo.com", "newpass123");
    expect(newLogin.ok).toBe(true);

    const reused = await consumePasswordResetToken(token!, "otherpass123");
    expect(reused).toEqual({ ok: false, code: "TOKEN_INVALID" });
  });

  it("rejects an expired token", async () => {
    const issuedAt = Date.UTC(2026, 11, 23, 8, 0, 0);
    const token = await createPasswordResetToken("patient@demo.com", issuedAt);
    const result = await consumePasswordResetToken(
      token!,
      "newpass123",
      issuedAt + RESET_TOKEN_TTL_MS + 1,
    );
    expect(result).toEqual({ ok: false, code: "TOKEN_INVALID" });
  });

  it("invalidates earlier unused tokens when a new one is requested", async () => {
    const first = await createPasswordResetToken("patient@demo.com");
    const second = await createPasswordResetToken("patient@demo.com");
    expect(first).not.toBe(second);
    expect(await consumePasswordResetToken(first!, "newpass123")).toEqual({
      ok: false,
      code: "TOKEN_INVALID",
    });
    expect((await consumePasswordResetToken(second!, "newpass123")).ok).toBe(
      true,
    );
  });

  it("returns no token for unknown emails (neutral response, no enumeration)", async () => {
    expect(await createPasswordResetToken("nobody@example.com")).toBeUndefined();
  });
});

describe("staff lifecycle primitives (#15)", () => {
  it("invites a doctor as admin and records an audit event", async () => {
    expect(
      inviteStaffSchema.safeParse({
        name: "د. جديد",
        email: "new-doctor@demo.com",
        role: "patient",
      }).success,
    ).toBe(false);

    const result = await inviteStaff(admin, {
      name: "د. جديد",
      email: "new-doctor@demo.com",
      role: "doctor",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.role).toBe("doctor");
      expect(result.data.email).toBe("new-doctor@demo.com");
    }
    const audit = listStaffAuditEvents();
    expect(audit[0]).toMatchObject({
      type: "staff.invited",
      actorId: "u-admin",
      targetEmail: "new-doctor@demo.com",
    });

    const duplicate = await inviteStaff(admin, {
      name: "د. مكرر",
      email: "new-doctor@demo.com",
      role: "doctor",
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.error.code).toBe("DUPLICATE_EMAIL");
  });

  it("forbids non-admins from inviting or disabling", async () => {
    const invite = await inviteStaff(patient, {
      name: "د. جديد",
      email: "new-doctor@demo.com",
      role: "doctor",
    });
    expect(invite.ok).toBe(false);
    if (!invite.ok) expect(invite.error.code).toBe("FORBIDDEN");

    const disable = await disableUser(patient, { userId: "u-doctor" });
    expect(disable.ok).toBe(false);
    if (!disable.ok) expect(disable.error.code).toBe("FORBIDDEN");
  });

  it("disables an account, blocks login, bumps session version, and audits", async () => {
    expect(
      disableUserSchema.safeParse({ userId: "" }).success,
    ).toBe(false);

    const result = await disableUser(admin, { userId: "u-patient" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.disabled).toBe(true);
      expect(result.data.sessionVersion).toBe(1);
    }
    const denied = await loginUser("patient@demo.com", "patient123");
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.code).toBe("INVALID_CREDENTIALS");
    expect(listStaffAuditEvents()[0]).toMatchObject({
      type: "staff.disabled",
      targetId: "u-patient",
    });

    const enabled = await disableUser(admin, {
      userId: "u-patient",
      disabled: false,
    });
    expect(enabled.ok).toBe(true);
    const allowed = await loginUser("patient@demo.com", "patient123");
    expect(allowed.ok).toBe(true);
  });

  it("refuses to disable yourself or the last active admin", async () => {
    const self = await disableUser(admin, { userId: "u-admin" });
    expect(self.ok).toBe(false);
    if (!self.ok) expect(self.error.code).toBe("FORBIDDEN");

    const lastAdmin = await disableUser(admin, { userId: "u-admin" });
    expect(lastAdmin.ok).toBe(false);
  });
});
