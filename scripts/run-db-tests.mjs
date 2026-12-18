#!/usr/bin/env node
/**
 * scripts/run-db-tests.mjs
 *
 * Pure-Node pgTAP runner for Supabase Cloud — NO Docker, NO Supabase CLI
 * container, NO interactive prompt.
 *
 * Why: `supabase test db --remote` shells out to pg_prove inside a Docker
 * container and asks for confirmation. This script talks to the cloud
 * Postgres directly with `pg` (node-postgres).
 *
 * Usage:
 *   npm run test:db
 *   node scripts/run-db-tests.mjs
 *   node scripts/run-db-tests.mjs --help
 *
 * Connection:
 *   Prefers DIRECT_URL (session-scoped direct connection) over DATABASE_URL,
 *   falling back to DATABASE_URL when DIRECT_URL is missing/empty. One of the
 *   two is required. Values are never printed. A warning is emitted when the
 *   chosen URL looks like a Supabase pooler (port 6543 or a `pooler` host).
 *   SSL is enabled by default (rejectUnauthorized: false for Supabase's
 *   certificate chain). Set PGSSL=disable (or PGSSLMODE=disable) to disable.
 *
 * Timeouts:
 *   statement_timeout 60s, lock_timeout 15s, query_timeout 90s (override via
 *   PG_STATEMENT_TIMEOUT_MS / PG_LOCK_TIMEOUT_MS / PG_QUERY_TIMEOUT_MS).
 *
 * Safety against the production cloud database:
 *   Every supabase/tests/*.sql file is statically validated BEFORE connecting:
 *     * must contain BEGIN,
 *     * must end with ROLLBACK; (ignoring trailing whitespace/comments),
 *     * must not contain COMMIT or ROLLBACK TO outside line comments,
 *     * must not contain an unsafe transaction escape.
 *   Files are then executed, sorted, as a single query string on the same
 *   connection. Each file manages its own BEGIN ... finish() ... ROLLBACK
 *   transaction (we deliberately do not wrap the file in an outer transaction,
 *   because an inner ROLLBACK would abort an outer transaction block). If a
 *   file errors, the runner always sends a best-effort ROLLBACK, checks the
 *   connection is usable, and reconnects if it is not, so a failed transaction
 *   can never bleed into the next file.
 *
 * pgTAP extension:
 *   If pgTAP is not installed, the runner attempts
 *   `create extension if not exists pgtap with schema extensions;` (once,
 *   outside any test transaction). Set PGTAP_AUTO_INSTALL=false to disable
 *   the auto-create and fail instead. Supabase migration 0001 already does
 *   this on projects that have the `extensions` schema.
 *   The session search_path is `public, extensions` plus the schema where
 *   pgTAP is actually installed.
 *
 * TAP evaluation:
 *   Requires a TAP plan (`1..N`), at least one `ok`/`not ok` assertion, zero
 *   `not ok`, and ok count === plan N. Missing/empty TAP output, a plan
 *   mismatch, or any failure marker (`not ok`, `Looks like you failed`,
 *   `parse error`, `Bail out!`) fails the file.
 *
 * Exit code:
 *   0 when every file passes, 1 when any assertion fails, a file errors or is
 *   rejected as unsafe, or configuration/connection fails.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import pg from "pg";

const { Client } = pg;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TESTS_DIR = join(ROOT, "supabase", "tests");
const ENV_FILE = join(ROOT, ".env.local");

const USAGE = `Usage: node scripts/run-db-tests.mjs [--help]

Runs supabase/tests/*.sql (pgTAP) against Supabase Cloud using node-postgres.
No Docker and no Supabase CLI are used.

Environment (loaded from .env.local via dotenv-cli, or parsed by this script):
  DIRECT_URL              Postgres direct connection string (preferred)
  DATABASE_URL            Fallback when DIRECT_URL is missing/empty
  PGSSL=disable           Disable SSL (also accepts PGSSLMODE=disable)
  PGTAP_AUTO_INSTALL=false  Do not auto-create the pgTAP extension
  PG_STATEMENT_TIMEOUT_MS  Server statement_timeout (default 60000)
  PG_LOCK_TIMEOUT_MS       Server lock_timeout (default 15000)
  PG_QUERY_TIMEOUT_MS      Client query_timeout (default 90000)
  PGCONNECT_TIMEOUT_MS     TCP connection timeout (default 15000)
`;

/* ------------------------------------------------------------------------- */
/* Output helpers (never print connection strings or credentials)            */
/* ------------------------------------------------------------------------- */
export function sanitizeError(error) {
  let message =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  message = message.replace(
    /postgres(?:ql)?:\/\/[^\s'"`]+/gi,
    "[redacted-database-url]",
  );
  message = message.replace(
    /\b(password|passwd|pwd|pass)\s*[=:]\s*[^\s,;'"]+/gi,
    "$1=[redacted]",
  );
  const code =
    error && typeof error === "object" && typeof error.code === "string"
      ? ` (SQLSTATE ${error.code})`
      : "";
  return `${message}${code}`;
}

function positiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.floor(parsed)
    : fallback;
}

/**
 * @param {Record<string, string | undefined>} [env]
 */
export function resolveTimeouts(env = process.env) {
  return {
    statementTimeoutMs: positiveInt(env.PG_STATEMENT_TIMEOUT_MS, 60_000),
    lockTimeoutMs: positiveInt(env.PG_LOCK_TIMEOUT_MS, 15_000),
    queryTimeoutMs: positiveInt(env.PG_QUERY_TIMEOUT_MS, 90_000),
  };
}

function loadEnvFile() {
  // dotenv-cli already populated process.env under `npm run test:db`. When the
  // script is run directly, parse .env.local if present without overriding real
  // environment variables (same minimal parser as scripts/seed-supabase.mjs).
  // Never prints values.
  if (!existsSync(ENV_FILE)) return;
  const content = readFileSync(ENV_FILE, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(
      line,
    );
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

export function isPoolerConnection(connectionString) {
  if (/pooler/i.test(connectionString)) return true;
  if (/[:/]6543(?:[/?#]|$)/.test(connectionString)) return true;
  try {
    const parsed = new URL(connectionString);
    return parsed.port === "6543";
  } catch {
    return false;
  }
}

/**
 * Pure connection-string resolution (never returns/logs the URL in errors).
 * Prefers DIRECT_URL (direct/session connection) over DATABASE_URL.
 * @param {NodeJS.ProcessEnv | Record<string, string | undefined>} env
 */
export function resolveConnectionConfig(env = process.env) {
  const candidates = [
    [
      "DIRECT_URL",
      typeof env.DIRECT_URL === "string" ? env.DIRECT_URL.trim() : "",
    ],
    [
      "DATABASE_URL",
      typeof env.DATABASE_URL === "string" ? env.DATABASE_URL.trim() : "",
    ],
  ].filter(([, value]) => value.length > 0);

  if (candidates.length === 0) {
    return {
      name: undefined,
      connectionString: undefined,
      warnings: [],
      error:
        "DIRECT_URL / DATABASE_URL are not set or are empty. Add the Supabase Cloud direct Postgres URL (DIRECT_URL preferred) to .env.local (see README Environment Variables). Connection values are never printed.",
    };
  }

  const chosen = candidates.find(([, value]) =>
    /^postgres(?:ql)?:\/\//i.test(value),
  );
  if (!chosen) {
    const names = candidates.map(([name]) => name).join(" / ");
    return {
      name: undefined,
      connectionString: undefined,
      warnings: [],
      error: `${names} must be a postgres:// or postgresql:// connection string. (Value not printed.)`,
    };
  }

  const [name, connectionString] = chosen;
  const warnings = [];
  if (isPoolerConnection(connectionString)) {
    warnings.push(
      `chosen connection (${name}) looks like a Supabase pooler (port 6543 or 'pooler' host). ` +
        "pgTAP files run session-scoped BEGIN...ROLLBACK transactions; prefer DIRECT_URL (direct port 5432).",
    );
  }
  return { name, connectionString, warnings, error: undefined };
}

function buildSsl() {
  const mode = String(process.env.PGSSL ?? process.env.PGSSLMODE ?? "")
    .trim()
    .toLowerCase();
  if (mode === "disable" || mode === "off" || mode === "false") {
    return false;
  }
  return { rejectUnauthorized: false };
}

/* ------------------------------------------------------------------------- */
/* Static test-file safety guard                                              */
/* ------------------------------------------------------------------------- */
export function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n");
}

/**
 * Validates that a test file stays inside its own BEGIN ... ROLLBACK and can
 * never commit against the single production cloud database.
 * @param {string} sql
 */
export function validateTestFileSql(sql) {
  const stripped = stripSqlComments(sql);
  const errors = [];

  if (/\bcommit\b/i.test(stripped)) {
    errors.push(
      "contains COMMIT outside comments (tests must never commit to the production database)",
    );
  }
  if (/\brollback\s+to\b/i.test(stripped)) {
    errors.push(
      "contains ROLLBACK TO (savepoint rollbacks are not allowed in test files)",
    );
  }
  if (!/\bbegin\b/i.test(stripped)) {
    errors.push("missing BEGIN (test files must open their own transaction)");
  }
  if (!/rollback\s*;\s*$/i.test(stripped.trim())) {
    errors.push(
      "must end with ROLLBACK; (ignoring trailing whitespace and comments)",
    );
  }

  return { ok: errors.length === 0, errors };
}

/* ------------------------------------------------------------------------- */
/* pgTAP setup                                                               */
/* ------------------------------------------------------------------------- */
function quoteIdent(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error("Unexpected schema identifier for pgTAP search_path");
  }
  return `"${name}"`;
}

async function findPgtapSchema(client) {
  const result = await client.query(`
    select n.nspname as schema
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pgtap'
    limit 1
  `);
  return result.rows[0]?.schema ?? null;
}

async function ensurePgtap(client) {
  let schema = await findPgtapSchema(client);
  if (schema) return schema;

  const autoInstall = !["false", "0", "no", "off"].includes(
    String(process.env.PGTAP_AUTO_INSTALL ?? "true")
      .trim()
      .toLowerCase(),
  );
  if (!autoInstall) {
    throw new Error(
      "pgTAP extension is not installed and PGTAP_AUTO_INSTALL is disabled. " +
        "Install it (create extension pgtap) or apply migration 0001.",
    );
  }

  const hasExtensionsSchema = (
    await client.query(
      "select exists (select 1 from pg_namespace where nspname = 'extensions') as ok",
    )
  ).rows[0]?.ok;

  if (hasExtensionsSchema) {
    await client.query(
      "create extension if not exists pgtap with schema extensions",
    );
  } else {
    await client.query("create extension if not exists pgtap");
  }

  schema = await findPgtapSchema(client);
  if (!schema) {
    throw new Error(
      "pgTAP extension is not available after installation attempt.",
    );
  }
  return schema;
}

async function applySearchPath(client, pgtapSchema) {
  const schemas = ["public", "extensions", pgtapSchema];
  const unique = [...new Set(schemas.filter(Boolean))];
  // Schema names come from the connection's own catalog / literals; quoted.
  await client.query(
    `set search_path to ${unique.map(quoteIdent).join(", ")}`,
  );
}

async function openClient(connectionString, pgtapSchema) {
  const timeouts = resolveTimeouts();
  const client = new Client({
    connectionString,
    ssl: buildSsl(),
    connectionTimeoutMillis: positiveInt(
      process.env.PGCONNECT_TIMEOUT_MS,
      15_000,
    ),
    statement_timeout: timeouts.statementTimeoutMs,
    lock_timeout: timeouts.lockTimeoutMs,
    query_timeout: timeouts.queryTimeoutMs,
    application_name: "smart-appointments-db-tests",
  });
  await client.connect();
  // Also set session-level timeouts explicitly (covers any pg startup-param
  // behavior differences); integer values are validated by positiveInt().
  await client.query(`set statement_timeout = ${timeouts.statementTimeoutMs}`);
  await client.query(`set lock_timeout = ${timeouts.lockTimeoutMs}`);
  if (pgtapSchema) {
    await applySearchPath(client, pgtapSchema);
  }
  return client;
}

/* ------------------------------------------------------------------------- */
/* TAP extraction and evaluation                                             */
/* ------------------------------------------------------------------------- */
export function extractResultLines(results) {
  const lines = [];
  for (const result of results) {
    if (!result || !Array.isArray(result.rows)) continue;
    for (const row of result.rows) {
      for (const column of Object.keys(row)) {
        const value = row[column];
        if (value === null || value === undefined) continue;
        for (const line of String(value).split(/\r?\n/)) {
          if (line.trim() === "") continue;
          lines.push(line);
        }
      }
    }
  }
  return lines;
}

const FAILURE_PATTERNS = [
  /not ok/i,
  /Looks like you failed/i,
  /parse error/i,
  /^\s*Bail out!/i,
];

export function evaluateTap(lines) {
  const failures = [];

  for (const line of lines) {
    if (FAILURE_PATTERNS.some((pattern) => pattern.test(line))) {
      failures.push(line);
    }
  }

  const planValues = [];
  for (const line of lines) {
    for (const match of line.matchAll(/\b1\.\.(\d+)\b/g)) {
      planValues.push(Number.parseInt(match[1], 10));
    }
  }

  const okCount = lines.filter((line) => /^\s*ok\b/i.test(line)).length;
  const notOkCount = lines.filter((line) => /^\s*not ok\b/i.test(line)).length;
  const assertionCount = okCount + notOkCount;

  const distinctPlans = [...new Set(planValues)];
  const plan = distinctPlans.length > 0 ? distinctPlans[0] : null;

  if (lines.length === 0) {
    failures.push("# No TAP output found (empty result set)");
  }
  if (distinctPlans.length === 0) {
    failures.push("# Missing TAP plan (expected a 1..N plan line from pgTAP)");
  } else if (distinctPlans.length > 1) {
    failures.push(
      `# Conflicting TAP plans found: ${distinctPlans.join(", ")}`,
    );
  }
  if (assertionCount === 0) {
    failures.push("# No TAP assertions found (expected ok / not ok lines)");
  }
  if (plan !== null && okCount !== plan) {
    failures.push(
      `# TAP plan mismatch: planned ${plan}, ok ${okCount}, not ok ${notOkCount}`,
    );
  }

  const uniqueFailures = [...new Set(failures)];
  return {
    failed: uniqueFailures.length > 0,
    failures: uniqueFailures,
    plan,
    okCount,
    notOkCount,
    assertionCount,
  };
}

function isTapLine(line) {
  const trimmed = line.trim();
  return (
    /^(ok|not ok)(\s|$)/i.test(trimmed) ||
    /^1\.\.\d+/.test(trimmed) ||
    /^#/.test(trimmed) ||
    /^(Bail out!|Looks like you failed|parse error)/i.test(trimmed)
  );
}

function normalizeResults(result) {
  return Array.isArray(result) ? result : [result];
}

/* ------------------------------------------------------------------------- */
/* Main                                                                      */
/* ------------------------------------------------------------------------- */
async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(USAGE.trimEnd());
    return 0;
  }

  loadEnvFile();
  const config = resolveConnectionConfig(process.env);
  if (config.error) {
    console.error(`ERROR: ${config.error}`);
    return 1;
  }
  for (const warning of config.warnings ?? []) {
    console.error(`WARNING: ${warning}`);
  }
  const connectionString = config.connectionString;

  if (!existsSync(TESTS_DIR)) {
    console.error(`ERROR: tests directory not found: ${TESTS_DIR}`);
    return 1;
  }

  const files = readdirSync(TESTS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  if (files.length === 0) {
    console.error(`ERROR: no *.sql test files found in ${TESTS_DIR}`);
    return 1;
  }

  // Static safety validation BEFORE connecting: refuse to run any file that
  // could commit to (or escape) the production cloud database.
  const fileSql = new Map();
  const unsafe = [];
  for (const file of files) {
    const sql = readFileSync(join(TESTS_DIR, file), "utf8");
    fileSql.set(file, sql);
    const validation = validateTestFileSql(sql);
    if (!validation.ok) {
      unsafe.push({ file, errors: validation.errors });
    }
  }
  if (unsafe.length > 0) {
    console.error(
      "ERROR: refusing to run unsafe test file(s) against the production database:",
    );
    for (const { file, errors } of unsafe) {
      for (const message of errors) {
        console.error(`  - supabase/tests/${file}: ${message}`);
      }
    }
    return 1;
  }

  let client = null;
  let pgtapSchema = null;

  try {
    client = await openClient(connectionString, null);
    pgtapSchema = await ensurePgtap(client);
    await applySearchPath(client, pgtapSchema);
  } catch (error) {
    console.error(
      `ERROR: failed to prepare database connection/pgTAP: ${sanitizeError(error)}`,
    );
    if (client) await client.end().catch(() => {});
    return 1;
  }

  let passed = 0;
  let failedFiles = 0;

  for (const file of files) {
    if (!client) {
      try {
        client = await openClient(connectionString, pgtapSchema);
      } catch (error) {
        console.error(
          `ERROR: could not reconnect for ${file}: ${sanitizeError(error)}`,
        );
        failedFiles += 1;
        continue;
      }
    }

    const sql = fileSql.get(file) ?? "";
    let lines = [];
    let queryError = null;

    try {
      const result = await client.query(sql);
      lines = extractResultLines(normalizeResults(result));
    } catch (error) {
      queryError = error;
      // Always clear any aborted transaction, then verify the connection is
      // still usable; reconnect if not so the next file starts clean.
      let connectionUsable = false;
      try {
        await client.query("rollback");
        await client.query("select 1");
        connectionUsable = true;
      } catch {
        connectionUsable = false;
      }
      if (!connectionUsable) {
        await client.end().catch(() => {});
        client = null;
      }
    }

    const evaluation = evaluateTap(lines);
    const failures = evaluation.failures;
    const failed = Boolean(queryError) || evaluation.failed;

    console.log(`\n── supabase/tests/${file}`);
    const displayed = new Set();
    for (const line of lines) {
      if (isTapLine(line) || failures.includes(line)) {
        console.log(`   ${line}`);
        displayed.add(line);
      }
    }
    for (const failure of failures) {
      if (!displayed.has(failure)) {
        console.log(`   ${failure}`);
      }
    }
    if (queryError) {
      console.log(`   ERROR: ${sanitizeError(queryError)}`);
    }
    if (failed) {
      failedFiles += 1;
      console.log(`   FAIL: supabase/tests/${file}`);
    } else {
      passed += 1;
      console.log(`   ok: supabase/tests/${file}`);
    }
  }

  if (client) await client.end().catch(() => {});

  console.log(
    `\nDatabase tests: ${passed} passed, ${failedFiles} failed (${files.length} file(s)).`,
  );
  return failedFiles > 0 ? 1 : 0;
}

const isMain =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(`ERROR: unexpected failure: ${sanitizeError(error)}`);
      process.exitCode = 1;
    });
}
