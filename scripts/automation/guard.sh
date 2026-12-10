#!/usr/bin/env bash
# Fail unless we are inside the automation worktree on the automation branch.
# Exit 78 = configuration error (never retry on master).
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WT="$(cd "$SCRIPT_DIR/../.." && pwd)"
GIT=/usr/bin/git
EXPECTED_BRANCH="automation/daily"

PWD_REAL="$(pwd -P)"
WT_REAL="$(cd "$WT" && pwd -P)"

case "$PWD_REAL/" in
  "$WT_REAL"/*) ;;
  *)
    echo "GUARD: cwd '$PWD_REAL' is outside the automation worktree '$WT_REAL'" >&2
    exit 78
    ;;
esac

BRANCH="$("$GIT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo none)"
if [ "$BRANCH" != "$EXPECTED_BRANCH" ]; then
  echo "GUARD: branch is '$BRANCH', expected '$EXPECTED_BRANCH'" >&2
  exit 78
fi

if "$GIT" rev-parse --verify master >/dev/null 2>&1; then :; fi

echo "GUARD OK: $WT_REAL @ $EXPECTED_BRANCH"
