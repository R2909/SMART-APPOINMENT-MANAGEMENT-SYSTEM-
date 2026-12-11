# AGENTS.md — working agreement

This repository is worked on by a nightly autonomous team ("Automation Daily") and by humans.

## 1. Branch policy (hard rule)

| Area | Permission |
| --- | --- |
| `master` (and the human main checkout) | **READ ONLY.** Never checkout, commit, push, merge into, reset, or run `git -C <main>` against it. |
| `automation/daily` (the automation worktree) | **READ + WRITE.** Commits, merges, pushes are allowed here. |

Every phase starts with:

```bash
bash scripts/automation/guard.sh || exit 78
```

`guard.sh` verifies cwd, `git rev-parse --show-toplevel`, branch, and origin URL. A phase that
cannot pass the guard stops and reports — it never "just works on master". GitHub branch protection
is the second layer; the guard is the first.

## 2. Git rules

- Use `/usr/bin/git` (2.39) — `/usr/local/bin/git` is 2.15 and lacks modern flags.
- One merge from `origin/master` per night (`night.sh prep`). **Never rebase** a branch with an open PR.
- The PR must be merged with a **merge commit**, never squash or rebase: squash-merged history
  disjoints the branch and wedges the next prep. The repo is configured accordingly.
- Never `push --force`, never delete a branch, never rewrite published history.
- Never commit `.env*`, secrets, `node_modules/`, `.next/`, `coverage/`, `.automation/`.
- A phase starts only through `night.sh phase-start`. It refuses outside 20:00–02:00, more than
  90 minutes late, or a read-only worktree, and records `skipped`/`blocked`. Long phases call
  `night.sh heartbeat`; a lock older than 90 minutes is stale.

## 3. Who commits

**Only the release-manager commits.** All other phases verify, write their report and leave the
worktree dirty. Release stages an explicit path list, makes one concise commit, pushes, and
updates the rolling PR. If the verification gate is red, release commits nothing.

## 4. Verification gate

```bash
npm run verify   # typecheck + vitest + next build
```

Red gate = no commit, no push. Report the exact failing command and output.

## 5. Night date

One night spans 20:00 → 02:00 Asia/Riyadh. Everything after midnight belongs to the **previous**
date. Always take the date from:

```bash
bash scripts/automation/night.sh date
```

Report filenames, state files, issue attribution and PR titles must use that value — never bare
`date +%F`.

## 6. GitHub conventions

- Issues are created only through `scripts/automation/github-sync.sh issue` (labels, milestone, project).
- Every issue carries exactly one `area:*`, one `type:*`, one `p0|p1|p2|p3` and the owning `agent:*`
  label. Labels are validated against an allowlist; invalid labels abort creation.
- Issues are de-duplicated by the exact `--key` marker; re-running a phase must not open a second issue.
- The board is project #2 `SAMS Delivery` (project #1 is closed) with `Status` = **Todo / In Progress /
  Done**; `Agent` and `Priority` mirror the labels. Lifecycle:
  `issue` (Todo) → `issue-start <n>` (In Progress) → `issue-done <n> "evidence"` (closed + Done);
  `issue-sync` reconciles closed → Done and reopened → Todo, and runs at `night.sh prep`.
- PRs target `master`, are never merged by an agent, and list `Closes #<n>` for completed work and
  `Refs #<issue>` for partial work.
- If the token lacks the `project` scope, project calls report `PROJECT_SCOPE_MISSING` and must be
  recorded in the phase note instead of failing the night.

## 7. Reporting contract

Each phase writes its own file (see `docs/AUTOMATION/PHASE-CONTRACT.md`) and updates
`.automation/nights/<night-date>.json`. A phase that changes nothing still writes a report and says
so. No invented features, no placeholder data, no claims without a file/line reference.

Reports live in the worktree and are **not** committed (`docs/` is git-ignored by repository policy).
The human reads them at the worktree path; the PR carries code and summaries only.

## 8. Secrets

`.env.local` stays local and git-ignored. Never print, copy into a report, or commit any key.
GitHub auth for automation comes from the `gh` CLI — do not export tokens into prompts.

## 9. Scope

Each specialist owns its layer only (DB → backend → frontend → UI/UX). Cross-layer work is handed
off through the night state file, not done by whoever happens to be running.
