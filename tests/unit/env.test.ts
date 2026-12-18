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
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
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

  it("does not refuse production when DATA_SOURCE=supabase is configured with the legacy anon key", async () => {
    const mod = await loadEnv({
      NODE_ENV: "production",
      DATA_SOURCE: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    });

    expect(mod.isSupabaseMode).toBe(true);
    expect(mod.supabasePublicKey).toBe("anon-key");
    expect(console.warn).not.toHaveBeenCalled();
  });
});

describe("env: Supabase publishable key naming", () => {
  it("accepts NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for supabase mode", async () => {
    const mod = await loadEnv({
      DATA_SOURCE: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    });

    expect(mod.isSupabaseMode).toBe(true);
    expect(mod.supabasePublicKey).toBe("sb_publishable_test");
  });

  it("falls back to the legacy anon key when the publishable key is unset", async () => {
    const mod = await loadEnv({
      DATA_SOURCE: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    });

    expect(mod.supabasePublicKey).toBe("legacy-anon-key");
  });

  it("prefers the publishable key when both keys are set", async () => {
    const mod = await loadEnv({
      DATA_SOURCE: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    });

    expect(mod.supabasePublicKey).toBe("sb_publishable_test");
  });

  it("throws a message mentioning the publishable key when both public keys are missing", async () => {
    await expect(
      loadEnv({
        DATA_SOURCE: "supabase",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
      }),
    ).rejects.toThrow(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });
});

describe("env: GEMINI_MODEL defaulting (H1)", () => {
  const DEFAULT_MODEL = "gemini-3.1-flash-lite";

  it("falls back to the default when GEMINI_MODEL is empty", async () => {
    const mod = await loadEnv({
      NODE_ENV: "development",
      DATA_SOURCE: "static",
      GEMINI_MODEL: "",
    });

    expect(mod.env.GEMINI_MODEL).toBe(DEFAULT_MODEL);
  });

  it("falls back to the default when GEMINI_MODEL is whitespace", async () => {
    const mod = await loadEnv({
      NODE_ENV: "development",
      DATA_SOURCE: "static",
      GEMINI_MODEL: "   \t ",
    });

    expect(mod.env.GEMINI_MODEL).toBe(DEFAULT_MODEL);
  });

  it("falls back to the default when GEMINI_MODEL is missing", async () => {
    const mod = await loadEnv({
      NODE_ENV: "development",
      DATA_SOURCE: "static",
    });

    expect(mod.env.GEMINI_MODEL).toBe(DEFAULT_MODEL);
  });

  it("preserves and trims a valid custom model", async () => {
    const mod = await loadEnv({
      NODE_ENV: "development",
      DATA_SOURCE: "static",
      GEMINI_MODEL: "  gemini-2.5-pro  ",
    });

    expect(mod.env.GEMINI_MODEL).toBe("gemini-2.5-pro");
  });
});
