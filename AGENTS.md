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

`guard.sh` fails if the current directory is not the automation worktree or the branch is not
`automation/daily`. A phase that cannot pass the guard must stop and write a blocker — it must
never "just work on master".

## 2. Git rules

- Use `/usr/bin/git` (2.39) — `/usr/local/bin/git` is 2.15 and lacks modern flags.
- One merge from `origin/master` per night (`scripts/automation/night.sh prep`). Never rebase a
  branch that has an open PR.
- Never `push --force`, never delete a branch, never rewrite published history.
- Never commit `.env*`, secrets, `node_modules/`, `.next/`, `coverage/`, `.automation/`.
- A push may happen only after the verification gate is green.

## 3. Verification gate (before any commit)

```bash
npm run verify   # typecheck + vitest + next build
```

Red gate = no commit, no push. Report the exact failing command and output in the phase report.

## 4. GitHub conventions

- Issues are created only through `scripts/automation/github-sync.sh` (labels, milestone, project).
- Every issue carries exactly one `area:*`, one `type:*`, one `p:*` and the owning `agent:*` label.
- Branches: only `automation/daily` writes; PRs target `master` and are never auto-merged.
- PR body lists `Refs #<issue>` for every issue touched that night.

## 5. Reporting contract

Each phase writes its own file (see `docs/AUTOMATION/PHASE-CONTRACT.md`) and updates
`.automation/nights/<YYYY-MM-DD>.json`. A phase that changes nothing still writes a report and
says so. No invented features, no placeholder data, no claims without a file/line reference.

## 6. Secrets

`.env.local` stays local and git-ignored. Never print, copy into a report, or commit any key.
GitHub auth for automation comes from the `gh` CLI — do not export tokens into prompts.

## 7. Scope

Each specialist owns its layer only (DB → backend → frontend → UI/UX). Cross-layer work is handed
off through the night state file, not done by whoever happens to be running.
