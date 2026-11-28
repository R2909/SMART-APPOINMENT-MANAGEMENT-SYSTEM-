#!/usr/bin/env node
/**
 * scripts/check-env.mjs
 *
 * Validates the environment for the selected data source and prints a safe
 * summary. It only ever prints KEY NAMES and SET/MISSING — never values.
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

const REQUIRED_SUPABASE = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

const OPTIONAL_SUPABASE = [
  "SUPABASE_PROJECT_ID",
  "DATABASE_URL",
  "DIRECT_URL",
  "NEXT_PUBLIC_APP_URL",
];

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

  if (source === "static") {
    console.log("DATA_SOURCE=static — Supabase is not required.");
    console.log("Set DATA_SOURCE=supabase to validate the Supabase keys.");
    return;
  }

  const rows = [];
  for (const name of REQUIRED_SUPABASE) {
    rows.push({ name, ok: Boolean(process.env[name]), note: "" });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (url) {
    const urlIndex = rows.findIndex((row) => row.name === "NEXT_PUBLIC_SUPABASE_URL");
    if (!isHttpUrl(url)) {
      rows[urlIndex] = { ...rows[urlIndex], ok: false, note: "must be an http(s) URL" };
    }
  }

  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (anon && anon.length < 20) {
    const index = rows.findIndex((row) => row.name === "NEXT_PUBLIC_SUPABASE_ANON_KEY");
    rows[index] = { ...rows[index], ok: false, note: "looks too short" };
  }

  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (service) {
    const index = rows.findIndex((row) => row.name === "SUPABASE_SERVICE_ROLE_KEY");
    if (service.length < 20) {
      rows[index] = { ...rows[index], ok: false, note: "looks too short" };
    } else if (anon && service === anon) {
      rows[index] = {
        ...rows[index],
        ok: false,
        note: "must not equal the public anon key",
      };
    }
  }

  console.log("Required for DATA_SOURCE=supabase:");
  printSummary(rows);

  const optionalRows = OPTIONAL_SUPABASE.map((name) => ({
    name,
    ok: Boolean(process.env[name]),
    note: "optional",
  }));
  console.log("");
  console.log("Optional:");
  printSummary(optionalRows);

  const warnings = [];
  if (process.env.SUPABASE_SERVICE_ROLE_KEY?.startsWith("NEXT_PUBLIC_")) {
    warnings.push("SUPABASE_SERVICE_ROLE_KEY must never use a NEXT_PUBLIC_ variable.");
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
