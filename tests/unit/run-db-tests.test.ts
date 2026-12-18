import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  evaluateTap,
  extractResultLines,
  isPoolerConnection,
  resolveConnectionConfig,
  resolveTimeouts,
  sanitizeError,
  stripSqlComments,
  validateTestFileSql,
} from "../../scripts/run-db-tests.mjs";

const REPO_ROOT = process.cwd();
const SUPABASE_TESTS_DIR = resolve(REPO_ROOT, "supabase/tests");

function passLines(plan: number): string[] {
  return [
    `1..${plan}`,
    ...Array.from(
      { length: plan },
      (_, index) => `ok ${index + 1} - assertion ${index + 1}`,
    ),
  ];
}

describe("evaluateTap", () => {
  it("passes when the plan and all ok assertions match", () => {
    const result = evaluateTap(passLines(6));

    expect(result.failed).toBe(false);
    expect(result.plan).toBe(6);
    expect(result.okCount).toBe(6);
    expect(result.notOkCount).toBe(0);
    expect(result.assertionCount).toBe(6);
    expect(result.failures).toEqual([]);
  });

  it("accepts a plan embedded in text output and trailing finish() diagnostics", () => {
    const result = evaluateTap([
      "pgTAP plan: 1..2",
      "ok 1 - first",
      "ok 2 - second",
      "# Looks like you passed all 2 tests.",
    ]);

    expect(result.failed).toBe(false);
    expect(result.plan).toBe(2);
    expect(result.okCount).toBe(2);
  });

  it("fails on a not ok assertion and keeps the failure lines", () => {
    const result = evaluateTap([
      "1..6",
      "ok 1 - a",
      "ok 2 - b",
      "ok 3 - c",
      "ok 4 - d",
      "ok 5 - e",
      "not ok 6 - owning doctor keeps confirmed",
      "# Looks like you failed 1 test of 6.",
    ]);

    expect(result.failed).toBe(true);
    expect(result.plan).toBe(6);
    expect(result.okCount).toBe(5);
    expect(result.notOkCount).toBe(1);
    expect(result.failures).toContain(
      "not ok 6 - owning doctor keeps confirmed",
    );
    expect(result.failures).toContain("# Looks like you failed 1 test of 6.");
  });

  it("fails on a parse error line", () => {
    const result = evaluateTap([
      "1..1",
      "ok 1 - a",
      'parse error at or near "select"',
    ]);

    expect(result.failed).toBe(true);
    expect(
      result.failures.some((line: string) => /parse error/i.test(line)),
    ).toBe(true);
  });

  it("fails on a Bail out! line", () => {
    const result = evaluateTap(["1..2", "ok 1 - a", "Bail out! connection lost"]);

    expect(result.failed).toBe(true);
    expect(
      result.failures.some((line: string) => /Bail out!/i.test(line)),
    ).toBe(true);
  });

  it("fails when there is no TAP output at all", () => {
    const result = evaluateTap([]);

    expect(result.failed).toBe(true);
    expect(result.plan).toBeNull();
    expect(result.assertionCount).toBe(0);
    expect(
      result.failures.some((line: string) => /No TAP output/i.test(line)),
    ).toBe(true);
  });

  it("fails when only non-TAP rows are present", () => {
    const result = evaluateTap([
      "2026-12-21 10:00:00+03",
      "key-expiry-1",
    ]);

    expect(result.failed).toBe(true);
    expect(result.plan).toBeNull();
    expect(result.okCount).toBe(0);
    expect(
      result.failures.some((line: string) => /Missing TAP plan/i.test(line)),
    ).toBe(true);
    expect(
      result.failures.some((line: string) =>
        /No TAP assertions/i.test(line),
      ),
    ).toBe(true);
  });

  it("fails when ok count is lower than the plan (plan mismatch)", () => {
    const result = evaluateTap(passLines(5).map((line, index) =>
      index === 0 ? "1..6" : line,
    ));

    expect(result.failed).toBe(true);
    expect(result.plan).toBe(6);
    expect(result.okCount).toBe(5);
    expect(
      result.failures.some(
        (line: string) =>
          /TAP plan mismatch: planned 6, ok 5, not ok 0/.test(line),
      ),
    ).toBe(true);
  });

  it("fails when there are more ok assertions than the plan", () => {
    const lines = [...passLines(6), "ok 7 - extra assertion"];
    const result = evaluateTap(lines);

    expect(result.failed).toBe(true);
    expect(result.plan).toBe(6);
    expect(result.okCount).toBe(7);
    expect(
      result.failures.some(
        (line: string) =>
          /TAP plan mismatch: planned 6, ok 7, not ok 0/.test(line),
      ),
    ).toBe(true);
  });

  it("fails when the plan is missing even if ok lines exist", () => {
    const result = evaluateTap(["ok 1 - a", "ok 2 - b"]);

    expect(result.failed).toBe(true);
    expect(result.plan).toBeNull();
    expect(result.okCount).toBe(2);
    expect(
      result.failures.some((line: string) => /Missing TAP plan/i.test(line)),
    ).toBe(true);
  });

  it("fails on conflicting plans", () => {
    const result = evaluateTap(["1..2", "1..3", "ok 1 - a", "ok 2 - b"]);

    expect(result.failed).toBe(true);
    expect(
      result.failures.some((line: string) => /Conflicting TAP plans/i.test(line)),
    ).toBe(true);
  });
});

describe("extractResultLines", () => {
  it("extracts every text cell across multiple pg results and columns", () => {
    const lines = extractResultLines([
      { rows: [] },
      { rows: [{ is: "ok 1 - first" }, { is: "ok 2 - second" }] },
      {
        rows: [
          { a: "ok 3 - third", b: "ok 4 - fourth" },
          { a: null, b: undefined },
        ],
      },
      { rows: [{ plan: "1..4\n# trailing note" }] },
    ]);

    expect(lines).toEqual([
      "ok 1 - first",
      "ok 2 - second",
      "ok 3 - third",
      "ok 4 - fourth",
      "1..4",
      "# trailing note",
    ]);
  });

  it("ignores non-result entries defensively", () => {
    expect(extractResultLines([null, {}, { rows: [{ x: 42 }] }])).toEqual([
      "42",
    ]);
  });
});

describe("sanitizeError", () => {
  it("redacts connection strings, passwords and appends SQLSTATE", () => {
    const error = Object.assign(
      new Error(
        "failed to connect to postgresql://postgres.supersecret@db.example.co:5432/postgres?password=topsecret",
      ),
      { code: "28P01" },
    );

    const message = sanitizeError(error);

    expect(message).toContain("[redacted-database-url]");
    expect(message).toContain("SQLSTATE 28P01");
    expect(message).not.toContain("supersecret");
    expect(message).not.toContain("topsecret");
    expect(message).not.toContain("postgresql://");
  });

  it("redacts standalone password assignments and non-Error values", () => {
    const message = sanitizeError(
      "auth failed password=topsecret user=someone postgres://u:p@h/db",
    );

    expect(message).toContain("password=[redacted]");
    expect(message).toContain("[redacted-database-url]");
    expect(message).not.toContain("topsecret");
    expect(message).not.toContain("postgres://");
  });
});

describe("resolveConnectionConfig", () => {
  const directUrl =
    "postgresql://postgres:directpass@db.example.supabase.co:5432/postgres";
  const databasePoolerUrl =
    "postgresql://postgres:poolerpass@aws-0-eu-central-1.pooler.supabase.com:6543/postgres";
  const databaseDirectUrl =
    "postgresql://postgres:databasepass@db.example.supabase.co:5432/postgres";

  it("prefers DIRECT_URL when both are set, without warnings", () => {
    const config = resolveConnectionConfig({
      DIRECT_URL: directUrl,
      DATABASE_URL: databaseDirectUrl,
    });

    expect(config.error).toBeUndefined();
    expect(config.name).toBe("DIRECT_URL");
    expect(config.connectionString).toBe(directUrl);
    expect(config.warnings).toEqual([]);
  });

  it("picks DIRECT_URL without warning when DATABASE_URL is a pooler", () => {
    const config = resolveConnectionConfig({
      DIRECT_URL: directUrl,
      DATABASE_URL: databasePoolerUrl,
    });

    expect(config.error).toBeUndefined();
    expect(config.name).toBe("DIRECT_URL");
    expect(config.connectionString).toBe(directUrl);
    expect(config.warnings).toEqual([]);
  });

  it("falls back to DATABASE_URL when DIRECT_URL is empty", () => {
    const config = resolveConnectionConfig({
      DIRECT_URL: "   ",
      DATABASE_URL: databaseDirectUrl,
    });

    expect(config.error).toBeUndefined();
    expect(config.name).toBe("DATABASE_URL");
    expect(config.connectionString).toBe(databaseDirectUrl);
    expect(config.warnings).toEqual([]);
  });

  it("warns when the chosen connection is a pooler (port 6543 or host)", () => {
    const config = resolveConnectionConfig({
      DIRECT_URL: "",
      DATABASE_URL: databasePoolerUrl,
    });

    expect(config.error).toBeUndefined();
    expect(config.name).toBe("DATABASE_URL");
    expect(config.warnings).toHaveLength(1);
    expect(config.warnings[0]).toMatch(/pooler/i);
    expect(config.warnings[0]).not.toContain("poolerpass");
    expect(config.warnings[0]).not.toContain("postgresql://");
  });

  it("warns when the chosen URL uses port 6543 without a pooler host", () => {
    const config = resolveConnectionConfig({
      DIRECT_URL: "postgresql://postgres:secret@db.example.co:6543/postgres",
    });

    expect(config.warnings).toHaveLength(1);
    expect(config.warnings[0]).toMatch(/pooler/i);
    expect(config.warnings[0]).not.toContain("secret");
  });

  it("does not warn for a direct port 5432 connection", () => {
    const config = resolveConnectionConfig({ DATABASE_URL: databaseDirectUrl });

    expect(config.error).toBeUndefined();
    expect(config.warnings).toEqual([]);
  });

  it("returns a clear error when both values are missing or empty", () => {
    const missing = resolveConnectionConfig({});
    const empty = resolveConnectionConfig({
      DIRECT_URL: "",
      DATABASE_URL: "   ",
    });

    for (const config of [missing, empty]) {
      expect(config.error).toBeDefined();
      expect(config.connectionString).toBeUndefined();
      expect(config.error).toContain("DIRECT_URL");
      expect(config.error).toContain("DATABASE_URL");
    }
  });

  it("rejects invalid schemes without echoing the value", () => {
    const config = resolveConnectionConfig({
      DIRECT_URL: "mysql://user:secret@example.invalid/db",
      DATABASE_URL: "not-a-url-secret",
    });

    expect(config.error).toBeDefined();
    expect(config.connectionString).toBeUndefined();
    expect(config.error).toContain("must be a postgres:// or postgresql://");
    expect(config.error).not.toContain("secret");
    expect(config.error).not.toContain("mysql://");
  });

  it("falls back to a valid DATABASE_URL if DIRECT_URL is malformed", () => {
    const config = resolveConnectionConfig({
      DIRECT_URL: "mysql://user:secret@example.invalid/db",
      DATABASE_URL: databaseDirectUrl,
    });

    expect(config.error).toBeUndefined();
    expect(config.name).toBe("DATABASE_URL");
    expect(config.connectionString).toBe(databaseDirectUrl);
  });

  it("detects pooler connections", () => {
    expect(isPoolerConnection(databasePoolerUrl)).toBe(true);
    expect(
      isPoolerConnection("postgresql://u:p@db.example.co:6543/postgres"),
    ).toBe(true);
    expect(isPoolerConnection(databaseDirectUrl)).toBe(false);
  });
});

describe("resolveTimeouts", () => {
  it("uses sensible defaults when unset", () => {
    expect(resolveTimeouts({})).toEqual({
      statementTimeoutMs: 60_000,
      lockTimeoutMs: 15_000,
      queryTimeoutMs: 90_000,
    });
  });

  it("honours positive overrides and ignores invalid values", () => {
    expect(
      resolveTimeouts({
        PG_STATEMENT_TIMEOUT_MS: "1234",
        PG_LOCK_TIMEOUT_MS: "0",
        PG_QUERY_TIMEOUT_MS: "not-a-number",
      }),
    ).toEqual({
      statementTimeoutMs: 1234,
      lockTimeoutMs: 15_000,
      queryTimeoutMs: 90_000,
    });
  });
});

describe("validateTestFileSql", () => {
  const safeFile = `-- header comment
begin;

select plan(1);
select ok(true, 'safe');
select * from finish();
rollback;
-- trailing comment
`;

  it("accepts a BEGIN ... ROLLBACK file with trailing comments", () => {
    const result = validateTestFileSql(safeFile);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("ignores COMMIT mentioned in line and block comments", () => {
    const result = validateTestFileSql(
      `/* never commit; rollback to savepoint */\n-- commit;\n${safeFile}`,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects COMMIT outside comments", () => {
    const result = validateTestFileSql(
      "begin;\nselect 1;\ncommit;\nrollback;\n",
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/COMMIT/);
  });

  it("rejects uppercase COMMIT and ROLLBACK TO", () => {
    const result = validateTestFileSql(
      "BEGIN;\nROLLBACK TO SAVEPOINT sp;\nCOMMIT;\nROLLBACK;\n",
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/COMMIT/);
    expect(result.errors.join(" ")).toMatch(/ROLLBACK TO/);
  });

  it("rejects a file without BEGIN", () => {
    const result = validateTestFileSql("select plan(1);\nrollback;\n");
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/missing BEGIN/);
  });

  it("rejects a file that does not end with ROLLBACK;", () => {
    const result = validateTestFileSql("begin;\nselect plan(1);\nselect 1;\n");
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/end with ROLLBACK/);
  });

  it("rejects a file that continues after ROLLBACK", () => {
    const result = validateTestFileSql(
      "begin;\nselect plan(1);\nrollback;\nselect 1;\n",
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/end with ROLLBACK/);
  });

  it("strips line comments and block comments", () => {
    expect(stripSqlComments("select 1; -- commit\n/* commit */ select 2;")).not
      .toMatch(/commit/i);
  });

  it("accepts every current supabase/tests/*.sql file", () => {
    const files = readdirSync(SUPABASE_TESTS_DIR)
      .filter((name) => name.endsWith(".sql"))
      .sort();

    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const sql = readFileSync(join(SUPABASE_TESTS_DIR, file), "utf8");
      const result = validateTestFileSql(sql);
      expect(result.ok, `${file}: ${result.errors.join("; ")}`).toBe(true);
    }
  });
});
