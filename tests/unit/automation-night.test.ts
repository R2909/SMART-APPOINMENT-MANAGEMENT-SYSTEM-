// @vitest-environment node
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

// These tests drive the real `scripts/automation/night.sh` inside a throwaway
// tree. The clock is frozen with NIGHT_NOW_EPOCH so post-midnight behaviour
// (active night = yesterday) is deterministic at any time of day.

const REPO_ROOT = process.cwd();
const NIGHT_SH = path.join(REPO_ROOT, "scripts/automation/night.sh");
const ALL_PHASES = [
  "prep",
  "strategy",
  "scrum-master",
  "build",
  "db",
  "backend",
  "frontend",
  "uiux",
  "junior",
  "qa",
  "review",
  "release",
  "recap",
];

const tmpDirs: string[] = [];

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Epoch seconds for a wall time in Asia/Riyadh (+03, no DST) via Date.UTC. */
function riyadh(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): string {
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, 0) - 3 * 3600 * 1000;
  return String(utcMs / 1000);
}

type PhaseRow = { status: string; at?: string; note?: string };

function makeTmp(
  phases: Record<string, PhaseRow>,
  nightFile = "2026-12-29",
): { dir: string; statePath: string } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "automation-night-"));
  tmpDirs.push(dir);
  mkdirSync(path.join(dir, "scripts/automation"), { recursive: true });
  copyFileSync(NIGHT_SH, path.join(dir, "scripts/automation/night.sh"));
  // Stub guard so phase-start paths can be exercised without a real repo.
  writeFileSync(
    path.join(dir, "scripts/automation/guard.sh"),
    "#!/usr/bin/env bash\nexit 0\n",
  );
  mkdirSync(path.join(dir, ".automation/nights"), { recursive: true });
  const statePath = path.join(dir, ".automation/nights", `${nightFile}.json`);
  writeFileSync(
    statePath,
    JSON.stringify(
      {
        date: nightFile,
        branch: "automation/daily",
        phases,
        issues: [],
        pr: null,
      },
      null,
      2,
    ),
  );
  return { dir, statePath };
}

function runNight(
  dir: string,
  args: string[],
  nowEpoch: string,
  extraEnv: Record<string, string> = {},
) {
  return spawnSync(
    "bash",
    [path.join(dir, "scripts/automation/night.sh"), ...args],
    {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        TZ: "Asia/Riyadh",
        NIGHT_NOW_EPOCH: nowEpoch,
        ...extraEnv,
      },
    },
  );
}

type StateFile = { phases: Record<string, PhaseRow> };

function readState(statePath: string): StateFile {
  return JSON.parse(readFileSync(statePath, "utf8")) as StateFile;
}

describe("automation night.sh clock and slot guard", () => {
  it("a. at 00:35 the active night is yesterday; qa/review/release/recap slots resolve to this morning", () => {
    const now = riyadh(2026, 12, 30, 0, 35);
    const { dir, statePath } = makeTmp({
      prep: { status: "done", at: "20:34", note: "ok" },
    });

    const date = runNight(dir, ["date"], now);
    expect(date.status).toBe(0);
    expect(date.stdout.trim()).toBe("2026-12-29");

    // review slot 01:20 is still in the future -> refused, exit 1, and the
    // caller's lock is released so the pipeline cannot wedge.
    const lockDir = path.join(dir, ".automation/lock.d");
    mkdirSync(lockDir, { recursive: true });
    writeFileSync(path.join(lockDir, "owner"), "review\n");
    const refused = runNight(dir, ["phase-done", "review", "done", "x"], now);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(
      "phase-done: 'review' slot is 01:20 — refusing to record before its slot",
    );
    expect(existsSync(lockDir)).toBe(false);
    expect(readState(statePath).phases.review).toBeUndefined();

    // qa slot 00:30 already passed at 00:35 -> accepted with at 00:35.
    const qa = runNight(dir, ["phase-done", "qa", "done", "x"], now);
    expect(qa.status).toBe(0);
    expect(readState(statePath).phases.qa).toEqual({
      status: "done",
      at: "00:35",
      note: "x",
    });

    // build slot 21:15 of 12-29 already passed -> accepted.
    const build = runNight(dir, ["phase-done", "build", "done", "x"], now);
    expect(build.status).toBe(0);
    expect(readState(statePath).phases.build).toEqual({
      status: "done",
      at: "00:35",
      note: "x",
    });
  });

  it("b. sanitize at 00:40 keeps evening and 00:30 rows, drops later post-midnight rows, idempotent", () => {
    const now = riyadh(2026, 12, 30, 0, 40);
    const { dir, statePath } = makeTmp({
      prep: { status: "done", at: "20:00", note: "" },
      "scrum-master": { status: "partial", at: "20:48", note: "" },
      qa: { status: "skipped", at: "00:30", note: "" },
      review: { status: "skipped", at: "01:20", note: "" },
      release: { status: "skipped", at: "01:50", note: "" },
      recap: { status: "done", at: "02:00", note: "" },
    });

    const first = runNight(dir, ["sanitize"], now);
    expect(first.status).toBe(0);
    expect(first.stdout).toContain("dropped future phase row 'review' [01:20]");
    expect(first.stdout).toContain("dropped future phase row 'release' [01:50]");
    expect(first.stdout).toContain("dropped future phase row 'recap' [02:00]");
    expect(Object.keys(readState(statePath).phases).sort()).toEqual([
      "prep",
      "qa",
      "scrum-master",
    ]);

    const second = runNight(dir, ["sanitize"], now);
    expect(second.status).toBe(0);
    expect(second.stdout).toBe("");
    expect(Object.keys(readState(statePath).phases).sort()).toEqual([
      "prep",
      "qa",
      "scrum-master",
    ]);
  });

  it("c. closeout at 02:10 marks every missing phase of the active night skipped", () => {
    const now = riyadh(2026, 12, 30, 2, 10);
    const { dir, statePath } = makeTmp({
      prep: { status: "done", at: "20:34", note: "" },
      "scrum-master": { status: "partial", at: "20:48", note: "" },
    });

    const res = runNight(dir, ["closeout"], now);
    expect(res.status).toBe(0);
    expect(res.stderr).not.toContain("refusing");
    expect(res.stdout.trim().endsWith("closeout: 02:10")).toBe(true);

    const phases = readState(statePath).phases;
    expect(Object.keys(phases).sort()).toEqual([...ALL_PHASES].sort());
    for (const phase of ALL_PHASES) {
      if (phase === "prep") {
        expect(phases[phase]).toEqual({ status: "done", at: "20:34", note: "" });
      } else if (phase === "scrum-master") {
        expect(phases[phase]).toEqual({
          status: "partial",
          at: "20:48",
          note: "",
        });
      } else {
        expect(phases[phase]).toEqual({
          status: "skipped",
          at: "02:10",
          note: "not reported at closeout",
        });
      }
    }
  });

  it("d. out-of-window phase-done at 14:59 is refused and writes nothing", () => {
    const now = riyadh(2026, 12, 29, 14, 59);
    const { dir, statePath } = makeTmp({
      prep: { status: "done", at: "20:00", note: "" },
    });
    const before = readFileSync(statePath, "utf8");

    const res = runNight(
      dir,
      ["phase-done", "build", "skipped", "outside"],
      now,
    );
    expect(res.status).toBe(1);
    expect(res.stderr).toContain(
      "phase-done: 'build' slot is 21:15 — refusing to record before its slot",
    );
    expect(readState(statePath).phases.build).toBeUndefined();
    expect(readFileSync(statePath, "utf8")).toBe(before);

    // phase-start on the same instant keeps its exit code 75 and writes no row.
    const start = runNight(dir, ["phase-start", "build"], now);
    expect(start.status).toBe(75);
    expect(readState(statePath).phases.build).toBeUndefined();
    expect(readFileSync(statePath, "utf8")).toBe(before);
  });

  it("e. tolerance: 3 min early allowed, 10 min early refused, invalid env falls back to 5", () => {
    const early3 = riyadh(2026, 12, 29, 21, 12); // 3 min before build 21:15
    const early10 = riyadh(2026, 12, 29, 21, 5); // 10 min before build 21:15

    const ok = makeTmp({});
    const okRes = runNight(ok.dir, ["phase-done", "build", "done", "3min"], early3);
    expect(okRes.status).toBe(0);
    expect(readState(ok.statePath).phases.build).toEqual({
      status: "done",
      at: "21:12",
      note: "3min",
    });

    const bad = makeTmp({});
    const badRes = runNight(
      bad.dir,
      ["phase-done", "build", "done", "10min"],
      early10,
    );
    expect(badRes.status).toBe(1);
    expect(badRes.stderr).toContain("slot is 21:15");
    expect(readState(bad.statePath).phases.build).toBeUndefined();

    // SLOT_EARLY_TOLERANCE_MIN=abc must behave like the default (5 min).
    const badEnv10 = makeTmp({});
    const badEnv10Res = runNight(
      badEnv10.dir,
      ["phase-done", "build", "done", "10min"],
      early10,
      { SLOT_EARLY_TOLERANCE_MIN: "abc" },
    );
    expect(badEnv10Res.status).toBe(1);
    expect(readState(badEnv10.statePath).phases.build).toBeUndefined();

    const badEnv3 = makeTmp({});
    const badEnv3Res = runNight(
      badEnv3.dir,
      ["phase-done", "build", "done", "3min"],
      early3,
      { SLOT_EARLY_TOLERANCE_MIN: "abc" },
    );
    expect(badEnv3Res.status).toBe(0);
    expect(readState(badEnv3.statePath).phases.build).toEqual({
      status: "done",
      at: "21:12",
      note: "3min",
    });
  });

  it("f. sanitize keeps rows whose at is missing or malformed", () => {
    const now = riyadh(2026, 12, 30, 0, 40);
    const { dir, statePath } = makeTmp({
      prep: { status: "done", at: "20:00", note: "" },
      weird: { status: "skipped", at: "n/a", note: "" },
      missing: { status: "skipped", note: "" },
      invalid: { status: "skipped", at: "25:99", note: "" },
    });

    const res = runNight(dir, ["sanitize"], now);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe("");
    expect(Object.keys(readState(statePath).phases).sort()).toEqual([
      "invalid",
      "missing",
      "prep",
      "weird",
    ]);
  });
});
