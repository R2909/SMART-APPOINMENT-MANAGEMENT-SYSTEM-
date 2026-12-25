// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieJar } = vi.hoisted(() => ({
  cookieJar: new Map<string, string>(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    set: (options: { name: string; value: string }) => {
      if (options.value === "") cookieJar.delete(options.name);
      else cookieJar.set(options.name, options.value);
    },
  }),
}));

import {
  consumePasswordResetToken,
  createPasswordResetToken,
} from "@/lib/auth/reset";
import { findUserByEmail, loginUser, toSessionUser } from "@/lib/auth/store";
import {
  clearSessionCookie,
  getSession,
  setSessionCookie,
} from "@/lib/auth/session";
import { getRepositories, resetContainer } from "@/lib/container";
import { resetStore } from "@/lib/store";

beforeEach(() => {
  cookieJar.clear();
  resetStore();
  resetContainer();
});

describe("static session version revocation (sign-out-all, #15)", () => {
  it("accepts a freshly issued session and rejects it after version bump", async () => {
    const account = await findUserByEmail("patient@demo.com");
    expect(account).toBeDefined();
    await setSessionCookie(toSessionUser(account!));

    const active = await getSession();
    expect(active?.id).toBe("u-patient");
    expect(active?.sessionVersion).toBe(0);

    await getRepositories().users.setSessionVersion(account!.id, 1);
    expect(await getSession()).toBeNull();

    // A new login carries the bumped version and works again.
    const refreshed = await findUserByEmail("patient@demo.com");
    await setSessionCookie(toSessionUser(refreshed!));
    const next = await getSession();
    expect(next?.id).toBe("u-patient");
    expect(next?.sessionVersion).toBe(1);
  });

  it("rejects a session for a disabled account", async () => {
    const account = await findUserByEmail("patient@demo.com");
    await setSessionCookie(toSessionUser(account!));
    await getRepositories().users.setDisabled(account!.id, true);
    expect(await getSession()).toBeNull();
  });

  it("revokes existing sessions on a password reset (#48)", async () => {
    const account = await findUserByEmail("patient@demo.com");
    await setSessionCookie(toSessionUser(account!));
    expect((await getSession())?.id).toBe("u-patient");

    const token = await createPasswordResetToken("patient@demo.com");
    expect(token).toBeTruthy();
    const consumed = await consumePasswordResetToken(token!, "newpass123");
    expect(consumed.ok).toBe(true);

    // The old cookie is invalidated by the sessionVersion bump.
    expect(await getSession()).toBeNull();

    const signIn = await loginUser("patient@demo.com", "newpass123");
    expect(signIn.ok).toBe(true);
    if (signIn.ok) expect(signIn.user.sessionVersion).toBe(1);
  });

  it("returns null after the cookie is cleared", async () => {
    const account = await findUserByEmail("doctor@demo.com");
    await setSessionCookie(toSessionUser(account!));
    expect((await getSession())?.doctorId).toBe("d1");
    await clearSessionCookie();
    expect(await getSession()).toBeNull();
  });
});
