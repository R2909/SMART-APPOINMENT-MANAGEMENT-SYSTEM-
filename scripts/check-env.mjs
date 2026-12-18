#!/usr/bin/env node
/**
 * scripts/check-env.mjs
 *
 * Validates the environment for the selected data source and prints a safe
 * summary. It only ever prints KEY NAMES and SET/MISSING — never secret
 * values. Non-secret model names may be shown for AI provider status.
 *
 * Usage:
 *   node scripts/check-env.mjs
 *   DATA_SOURCE=supabase node scripts/check-env.mjs
 *   node scripts/check-env.mjs --source=supabase --env=.env.local
 *
 * Exit code: 0 = ready, 1 = missing/invalid configuration.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = process.cwd();

function parseEnvFile(path) {
  const content = readFileSync(path, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue;
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

async function loadEnv(file) {
  const envPath = resolve(ROOT, file);
  if (!existsSync(envPath)) return { path: envPath, loaded: false };
  try {
    const dotenv = await import("dotenv");
    dotenv.config({ path: envPath });
    return { path: envPath, loaded: true, mode: "dotenv" };
  } catch {
    parseEnvFile(envPath);
    return { path: envPath, loaded: true, mode: "fallback-parser" };
  }
}

function argValue(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isPostgresUrl(value) {
  return /^postgres(ql)?:\/\//.test(value);
}

const PUBLIC_KEY_VAR = "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY";
const LEGACY_PUBLIC_KEY_VAR = "NEXT_PUBLIC_SUPABASE_ANON_KEY";

const REQUIRED_SUPABASE = [
  "NEXT_PUBLIC_SUPABASE_URL",
  PUBLIC_KEY_VAR,
  "SUPABASE_SERVICE_ROLE_KEY",
];

const OPTIONAL_SUPABASE = [
  LEGACY_PUBLIC_KEY_VAR,
  "SUPABASE_PROJECT_ID",
  "DATABASE_URL",
  "DIRECT_URL",
  "NEXT_PUBLIC_APP_URL",
];

const AI_PROVIDER = {
  name: "Gemini",
  keyVar: "GEMINI_API_KEY",
  modelVar: "GEMINI_MODEL",
};

function printAiProvider() {
  console.log(
    "AI provider (optional; Gemini-only — when unset the assistant replies with a booking/appointments fallback)"
  );

  const keySet = Boolean(process.env[AI_PROVIDER.keyVar]?.trim());
  const rawModel = process.env[AI_PROVIDER.modelVar];
  const model = typeof rawModel === "string" ? rawModel.trim() : "";
  const modelValid = model.length > 0;

  let modelStatus;
  if (modelValid) {
    modelStatus = `${model} (valid)`;
  } else if (rawModel === undefined) {
    modelStatus = "MISSING";
  } else {
    modelStatus = "INVALID (empty or whitespace)";
  }

  console.log(`  ${AI_PROVIDER.keyVar.padEnd(16)}  ${keySet ? "SET" : "MISSING"}`);
  console.log(`  ${AI_PROVIDER.modelVar.padEnd(16)}  ${modelStatus}`);

  if (keySet && !modelValid) {
    console.log(
      `  WARNING: ${AI_PROVIDER.name}: ${AI_PROVIDER.keyVar} is set but ${AI_PROVIDER.modelVar} is missing or invalid — provider not ready.`
    );
  }

  if (keySet && modelValid) {
    console.log(`  Summary: ${AI_PROVIDER.name} is ready.`);
  } else {
    console.log(
      `  Summary: ${AI_PROVIDER.name} is not configured — the assistant returns a booking/appointments fallback.`
    );
  }
}

function printSummary(rows) {
  const width = Math.max(...rows.map((row) => row.name.length), 10);
  for (const row of rows) {
    const status = row.ok ? "OK" : "FAIL";
    const note = row.note ? `  (${row.note})` : "";
    console.log(`  ${row.name.padEnd(width)}  ${status}${note}`);
  }
}

async function main() {
  const envFile = argValue("env") ?? ".env.local";
  const env = await loadEnv(envFile);
  const source = (argValue("source") ?? process.env.DATA_SOURCE ?? "static").toLowerCase();

  if (!["static", "supabase"].includes(source)) {
    console.error(`Invalid DATA_SOURCE="${source}". Expected "static" or "supabase".`);
    process.exitCode = 1;
    return;
  }

  console.log("Smart Appointments — environment check");
  console.log(`  env file:    ${env.path} (${env.loaded ? env.mode ?? "loaded" : "not found"})`);
  console.log(`  data source: ${source}`);
  console.log("");

  printAiProvider();
  console.log("");

  if (source === "static") {
    console.log("DATA_SOURCE=static — Supabase is not required.");
    console.log("Set DATA_SOURCE=supabase to validate the Supabase keys.");
    return;
  }

  const read = (name) => (process.env[name] ?? "").trim();
  const url = read("NEXT_PUBLIC_SUPABASE_URL");
  const publishableKey = read(PUBLIC_KEY_VAR);
  const legacyAnonKey = read(LEGACY_PUBLIC_KEY_VAR);
  const publicKey = publishableKey || legacyAnonKey;
  const service = read("SUPABASE_SERVICE_ROLE_KEY");

  const rows = REQUIRED_SUPABASE.map((name) => ({
    name,
    ok: false,
    note: "",
  }));
  const setRow = (name, ok, note = "") => {
    const index = rows.findIndex((row) => row.name === name);
    if (index >= 0) rows[index] = { name, ok, note };
  };

  setRow("NEXT_PUBLIC_SUPABASE_URL", Boolean(url));
  setRow(
    PUBLIC_KEY_VAR,
    Boolean(publicKey),
    publishableKey
      ? legacyAnonKey && legacyAnonKey !== publishableKey
        ? "legacy alias is also set"
        : ""
      : legacyAnonKey
        ? `using legacy ${LEGACY_PUBLIC_KEY_VAR}`
        : "",
  );
  setRow("SUPABASE_SERVICE_ROLE_KEY", Boolean(service));

  if (url && !isHttpUrl(url)) {
    setRow("NEXT_PUBLIC_SUPABASE_URL", false, "must be an http(s) URL");
  }

  if (publicKey && publicKey.length < 20) {
    setRow(PUBLIC_KEY_VAR, false, "looks too short");
  }

  if (service) {
    if (service.length < 20) {
      setRow("SUPABASE_SERVICE_ROLE_KEY", false, "looks too short");
    } else if (
      (publicKey && service === publicKey) ||
      (legacyAnonKey && service === legacyAnonKey)
    ) {
      setRow(
        "SUPABASE_SERVICE_ROLE_KEY",
        false,
        "must not equal the public key",
      );
    }
  }

  console.log("Required for DATA_SOURCE=supabase:");
  printSummary(rows);

  const optionalRows = OPTIONAL_SUPABASE.map((name) => ({
    name,
    ok: Boolean(process.env[name]),
    note: name === LEGACY_PUBLIC_KEY_VAR ? "optional legacy alias" : "optional",
  }));
  console.log("");
  console.log("Optional:");
  printSummary(optionalRows);

  const warnings = [];
  if (legacyAnonKey && !publishableKey) {
    warnings.push(
      `${PUBLIC_KEY_VAR} is not set; using legacy ${LEGACY_PUBLIC_KEY_VAR}.`
    );
  }
  if (publishableKey && legacyAnonKey && publishableKey !== legacyAnonKey) {
    warnings.push(
      `Both ${PUBLIC_KEY_VAR} and legacy ${LEGACY_PUBLIC_KEY_VAR} are set; ${PUBLIC_KEY_VAR} takes precedence.`
    );
  }
  if (process.env.DATABASE_URL && !isPostgresUrl(process.env.DATABASE_URL)) {
    warnings.push("DATABASE_URL must start with postgres:// or postgresql://.");
  }
  if (process.env.DIRECT_URL && !isPostgresUrl(process.env.DIRECT_URL)) {
    warnings.push("DIRECT_URL must start with postgres:// or postgresql://.");
  }
  if (process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://") &&
      !/localhost|127\.0\.0\.1/.test(process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    warnings.push("NEXT_PUBLIC_SUPABASE_URL is plain http on a non-local host.");
  }

  if (warnings.length > 0) {
    console.log("");
    console.log("Warnings:");
    for (const warning of warnings) console.log(`  - ${warning}`);
  }

  const failed = rows.filter((row) => !row.ok);
  console.log("");
  if (failed.length > 0) {
    console.log(`NOT READY — ${failed.length} required key(s) missing or invalid.`);
    process.exitCode = 1;
    return;
  }

  console.log("READY — required Supabase keys are present.");
}

main().catch((error) => {
  console.error(`Env check failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
