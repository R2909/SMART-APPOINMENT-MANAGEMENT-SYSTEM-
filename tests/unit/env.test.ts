import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `lib/config/env.ts` parses `process.env` once at module load and throws for
 * unsafe production configurations (D1: fail closed). Each case therefore
 * reloads the module with a stubbed environment and asserts on the import.
 */

const MANAGED_KEYS = [
  "NODE_ENV",
  "DATA_SOURCE",
  "ALLOW_STATIC_DEMO",
  "AUTH_SECRET",
  "NEXT_PHASE",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

type EnvOverrides = Record<string, string | undefined>;

const STRONG_SECRET = "a".repeat(40);

const original: EnvOverrides = {};
for (const key of MANAGED_KEYS) original[key] = process.env[key];

function applyEnv(overrides: EnvOverrides): void {
  for (const key of MANAGED_KEYS) {
    const value = overrides[key];
    if (value === undefined) {
      Reflect.deleteProperty(process.env, key);
    } else {
      // `Reflect.set` keeps this working with Node's readonly `NODE_ENV` type.
      Reflect.set(process.env, key, value);
    }
  }
}

/** Imports a fresh copy of the env module under the given environment. */
async function loadEnv(overrides: EnvOverrides) {
  vi.resetModules();
  applyEnv(overrides);
  return import("@/lib/config/env");
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  applyEnv(original);
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("env: production fail-closed (H1)", () => {
  it("refuses production with DATA_SOURCE=static and no explicit demo flag", async () => {
    await expect(
      loadEnv({ NODE_ENV: "production", DATA_SOURCE: "static" }),
    ).rejects.toThrow(/DATA_SOURCE=static is refused in production/);

    await vi.resetModules();
    await expect(
      loadEnv({ NODE_ENV: "production", DATA_SOURCE: "static" }),
    ).rejects.toThrow(/ALLOW_STATIC_DEMO=true/);
  });

  it("names the data-loss consequence in the refusal message", async () => {
    await vi.resetModules();
    await expect(
      loadEnv({ NODE_ENV: "production", DATA_SOURCE: "static" }),
    ).rejects.toThrow(/appointments are lost/i);
  });

  it("allows production static mode when ALLOW_STATIC_DEMO=true and logs it", async () => {
    const mod = await loadEnv({
      NODE_ENV: "production",
      DATA_SOURCE: "static",
      ALLOW_STATIC_DEMO: "true",
      AUTH_SECRET: STRONG_SECRET,
    });

    expect(mod.env.DATA_SOURCE).toBe("static");
    expect(mod.allowStaticDemo).toBe(true);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("ALLOW_STATIC_DEMO=true"),
    );
  });

  it("still requires a strong AUTH_SECRET in allowed demo mode", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        DATA_SOURCE: "static",
        ALLOW_STATIC_DEMO: "true",
      }),
    ).rejects.toThrow(/AUTH_SECRET is required in production/);
  });

  it("keeps the build-phase exemption so `next build` survives", async () => {
    const mod = await loadEnv({
      NODE_ENV: "production",
      DATA_SOURCE: "static",
      NEXT_PHASE: "phase-production-build",
    });

    expect(mod.env.DATA_SOURCE).toBe("static");
    expect(mod.allowStaticDemo).toBe(false);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("does not refuse static mode outside production", async () => {
    const mod = await loadEnv({ NODE_ENV: "development", DATA_SOURCE: "static" });

    expect(mod.env.DATA_SOURCE).toBe("static");
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("does not refuse production when DATA_SOURCE=supabase is configured", async () => {
    const mod = await loadEnv({
      NODE_ENV: "production",
      DATA_SOURCE: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    });

    expect(mod.isSupabaseMode).toBe(true);
    expect(console.warn).not.toHaveBeenCalled();
  });
});
