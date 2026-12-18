import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const REPO_ROOT = process.cwd();
const SCRIPT_PATH = resolve(REPO_ROOT, "scripts/check-env.mjs");

const PUB_SENTINEL = "sb_publishable_SENTINEL_0123456789";
const LEGACY_SENTINEL = "legacy_anon_SENTINEL_0123456789";
const SERVICE_SENTINEL = "service_role_SENTINEL_0123456789";
const GEMINI_SENTINEL = "gemini_key_SENTINEL_0123456789";

const SANITIZED_ENV_KEYS = [
  "DATA_SOURCE",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_PROJECT_ID",
  "DATABASE_URL",
  "DIRECT_URL",
  "NEXT_PUBLIC_APP_URL",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
] as const;

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "sakina-check-env-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

function runCheckEnv(name: string, lines: string[]) {
  const envPath = join(tempDir, `${name}.env`);
  writeFileSync(envPath, `${lines.join("\n")}\n`, "utf8");

  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of SANITIZED_ENV_KEYS) {
    Reflect.deleteProperty(env, key);
  }

  const result = spawnSync(
    process.execPath,
    [SCRIPT_PATH, `--env=${envPath}`, "--source=supabase"],
    { cwd: REPO_ROOT, env, encoding: "utf8" },
  );

  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    output: `${result.stdout ?? ""}\n${result.stderr ?? ""}`,
  };
}

function baseLines(extra: string[]): string[] {
  return [
    "DATA_SOURCE=supabase",
    "NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co",
    ...extra,
  ];
}

describe("scripts/check-env.mjs", () => {
  it("accepts the canonical publishable key and never echoes secrets", () => {
    const { status, output } = runCheckEnv("publishable", [
      ...baseLines([
        `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${PUB_SENTINEL}`,
        `SUPABASE_SERVICE_ROLE_KEY=${SERVICE_SENTINEL}`,
        `GEMINI_API_KEY=${GEMINI_SENTINEL}`,
        "GEMINI_MODEL=gemini-3.1-flash-lite",
      ]),
    ]);

    expect(status).toBe(0);
    expect(output).toContain("READY");
    expect(output).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(output).not.toContain(PUB_SENTINEL);
    expect(output).not.toContain(SERVICE_SENTINEL);
    expect(output).not.toContain(GEMINI_SENTINEL);
  });

  it("accepts the legacy anon key as a fallback", () => {
    const { status, output } = runCheckEnv("legacy", [
      ...baseLines([
        `NEXT_PUBLIC_SUPABASE_ANON_KEY=${LEGACY_SENTINEL}`,
        `SUPABASE_SERVICE_ROLE_KEY=${SERVICE_SENTINEL}`,
      ]),
    ]);

    expect(status).toBe(0);
    expect(output).toContain("READY");
    expect(output).toContain("legacy NEXT_PUBLIC_SUPABASE_ANON_KEY");
    expect(output).not.toContain(LEGACY_SENTINEL);
    expect(output).not.toContain(SERVICE_SENTINEL);
  });

  it("reports NOT READY when both public keys are missing", () => {
    const { status, output } = runCheckEnv("missing-public", [
      ...baseLines([`SUPABASE_SERVICE_ROLE_KEY=${SERVICE_SENTINEL}`]),
    ]);

    expect(status).toBe(1);
    expect(output).toContain("NOT READY");
    expect(output).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(output).not.toContain(SERVICE_SENTINEL);
  });

  it("rejects a service role key equal to the publishable key", () => {
    const { status, output } = runCheckEnv("equal-publishable", [
      ...baseLines([
        `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${PUB_SENTINEL}`,
        `SUPABASE_SERVICE_ROLE_KEY=${PUB_SENTINEL}`,
      ]),
    ]);

    expect(status).toBe(1);
    expect(output).toContain("must not equal the public key");
    expect(output).toContain("NOT READY");
    expect(output).not.toContain(PUB_SENTINEL);
  });

  it("rejects a service role key equal to the legacy anon key", () => {
    const { status, output } = runCheckEnv("equal-legacy", [
      ...baseLines([
        `NEXT_PUBLIC_SUPABASE_ANON_KEY=${LEGACY_SENTINEL}`,
        `SUPABASE_SERVICE_ROLE_KEY=${LEGACY_SENTINEL}`,
      ]),
    ]);

    expect(status).toBe(1);
    expect(output).toContain("must not equal the public key");
    expect(output).toContain("NOT READY");
    expect(output).not.toContain(LEGACY_SENTINEL);
  });

  it("rejects a non-http Supabase URL", () => {
    const { status, output } = runCheckEnv("bad-url", [
      "DATA_SOURCE=supabase",
      "NEXT_PUBLIC_SUPABASE_URL=not-a-url",
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${PUB_SENTINEL}`,
      `SUPABASE_SERVICE_ROLE_KEY=${SERVICE_SENTINEL}`,
    ]);

    expect(status).toBe(1);
    expect(output).toContain("must be an http(s) URL");
    expect(output).not.toContain(PUB_SENTINEL);
    expect(output).not.toContain(SERVICE_SENTINEL);
  });
});
