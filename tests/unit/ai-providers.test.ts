import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockedEnv = vi.hoisted(() => ({
  GEMINI_API_KEY: undefined as string | undefined,
  GEMINI_MODEL: "gemini-test",
}));

vi.mock("@/lib/config/env", () => ({ env: mockedEnv }));

import { buildProviders } from "@/lib/ai/providers";

beforeEach(() => {
  mockedEnv.GEMINI_API_KEY = undefined;
  mockedEnv.GEMINI_MODEL = "gemini-test";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("provider factory — Gemini-only", () => {
  it("returns null when no Gemini key is configured", () => {
    expect(buildProviders()).toBeNull();
  });

  it("builds a Gemini adapter when a key is configured", () => {
    mockedEnv.GEMINI_API_KEY = "test-gemini-key";

    const provider = buildProviders();

    expect(provider?.id).toBe("gemini");
  });
});
