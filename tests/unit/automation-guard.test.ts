// @vitest-environment node
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

// Regression smoke for `scripts/automation/guard.sh`, which is the first line of
// defence for the nightly automation: it refuses to run outside the
// automation worktree, on the wrong branch, or against a fork remote (exit 78).
// Each test builds a throwaway git repo with the real guard.sh copied into
// `<tmp>/scripts/automation/` and runs it with a neutralised git environment.
// No network and no credentials are used.

const REPO_ROOT = process.cwd();
const GUARD_SH = path.join(REPO_ROOT, "scripts/automation/guard.sh");
const GIT = "/usr/bin/git";
const VALID_ORIGIN =
  "https://github.com/R2909/SMART-APPOINMENT-MANAGEMENT-SYSTEM-.git";

const tmpDirs: string[] = [];

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeTmp(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "automation-guard-"));
  tmpDirs.push(dir);
  return dir;
}

function git(cwd: string, args: string[], home: string) {
  const res = spawnSync(
    GIT,
    ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
    {
      cwd,
      encoding: "utf8",
      env: {
        ...cleanEnv(home),
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_SYSTEM: "/dev/null",
      },
    },
  );
  if (res.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed: ${res.status}\n${res.stderr ?? ""}`,
    );
  }
  return res;
}

function cleanEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  return env;
}

/** Build a temp repo with guard.sh at the expected relative path. */
function makeRepo(opts: {
  branch: string;
  origin: string;
}): { dir: string; home: string } {
  const dir = makeTmp();
  const home = makeTmp();
  mkdirSync(path.join(dir, "scripts/automation"), { recursive: true });
  copyFileSync(GUARD_SH, path.join(dir, "scripts/automation/guard.sh"));

  git(dir, ["init", "-q", "-b", opts.branch], home);
  // Commit an empty tree so `rev-parse --abbrev-ref HEAD` resolves on the branch.
  git(dir, ["commit", "-q", "--allow-empty", "-m", "init"], home);
  git(dir, ["remote", "add", "origin", opts.origin], home);
  return { dir, home };
}

function runGuard(
  repoDir: string,
  home: string,
  extraEnv: Record<string, string> = {},
  cwd: string = repoDir,
) {
  const script = path.join(repoDir, "scripts/automation/guard.sh");
  return spawnSync("bash", [script], {
    cwd,
    encoding: "utf8",
    env: { ...cleanEnv(home), ...extraEnv },
  });
}

// `/usr/bin/git` is the hard-coded binary inside guard.sh; if it is absent
// (e.g. a non-macOS dev box), skip explicitly rather than silently passing.
const hasSystemGit = existsSync(GIT);

describe.skipIf(!hasSystemGit)("automation guard.sh", () => {
  it("1. refuses the master branch with exit 78", () => {
    const { dir, home } = makeRepo({
      branch: "master",
      origin: VALID_ORIGIN,
    });
    const res = runGuard(dir, home);
    expect(res.status).toBe(78);
    expect(res.stderr).toContain("expected 'automation/daily'");
    expect(res.stdout).not.toContain("GUARD OK:");
  });

  it("2. refuses a fork origin with exit 78", () => {
    const { dir, home } = makeRepo({
      branch: "automation/daily",
      origin: "https://github.com/someone/FORK.git",
    });
    const res = runGuard(dir, home);
    expect(res.status).toBe(78);
    expect(res.stderr).toContain(
      "is not SMART-APPOINMENT-MANAGEMENT-SYSTEM-",
    );
    expect(res.stdout).not.toContain("GUARD OK:");
  });

  it("3. accepts the automation branch and canonical origin", () => {
    const { dir, home } = makeRepo({
      branch: "automation/daily",
      origin: VALID_ORIGIN,
    });
    const res = runGuard(dir, home);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("GUARD OK:");
  });

  it("4. allows a nested cwd and refuses a directory outside the worktree", () => {
    const { dir, home } = makeRepo({
      branch: "automation/daily",
      origin: VALID_ORIGIN,
    });
    const nested = path.join(dir, "sub");
    mkdirSync(nested, { recursive: true });
    const inside = runGuard(dir, home, {}, nested);
    expect(inside.status).toBe(0);
    expect(inside.stdout).toContain("GUARD OK:");

    // A directory outside the worktree must be rejected by the cwd check.
    const outside = makeTmp();
    const res = runGuard(dir, home, {}, outside);
    expect(res.status).toBe(78);
    expect(res.stderr).toContain("is outside");
  });

  it("5. ignores a stray GIT_DIR pointing at a nonexistent path", () => {
    const { dir, home } = makeRepo({
      branch: "automation/daily",
      origin: VALID_ORIGIN,
    });
    const res = runGuard(dir, home, { GIT_DIR: "/nonexistent" });
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("GUARD OK:");
  });
});
