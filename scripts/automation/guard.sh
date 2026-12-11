#!/usr/bin/env bash
# Fail unless we are inside the automation worktree on the automation branch.
# Exit 78 = configuration error (never retry on master).
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WT="$(cd "$SCRIPT_DIR/../.." && pwd)"
GIT=/usr/bin/git
EXPECTED_BRANCH="automation/daily"
EXPECTED_REMOTE="SMART-APPOINMENT-MANAGEMENT-SYSTEM-"

# A stray GIT_DIR/GIT_WORK_TREE would silently retarget every command.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE

PWD_REAL="$(pwd -P)"
WT_REAL="$(cd "$WT" && pwd -P)" || { echo "GUARD: cannot resolve worktree $WT" >&2; exit 78; }
[ -n "$WT_REAL" ] || { echo "GUARD: empty worktree path" >&2; exit 78; }

# 1) cwd must be the worktree (exact, not a prefix match on an empty string)
if [ "$PWD_REAL" != "$WT_REAL" ] && [ "${PWD_REAL#$WT_REAL/}" = "$PWD_REAL" ]; then
  echo "GUARD: cwd '$PWD_REAL' is outside '$WT_REAL'" >&2
  exit 78
fi

# 2) git must agree that the toplevel is the worktree
TOP="$("$GIT" rev-parse --show-toplevel 2>/dev/null || echo none)"
TOP_REAL="$(cd "$TOP" 2>/dev/null && pwd -P || echo none)"
[ "$TOP_REAL" = "$WT_REAL" ] || {
  echo "GUARD: git toplevel '$TOP_REAL' != worktree '$WT_REAL'" >&2
  exit 78
}

# 3) branch must be the automation branch
BRANCH="$("$GIT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo none)"
[ "$BRANCH" = "$EXPECTED_BRANCH" ] || {
  echo "GUARD: branch is '$BRANCH', expected '$EXPECTED_BRANCH'" >&2
  exit 78
}

# 4) origin must be the expected repository (never push from a fork)
REMOTE_URL="$("$GIT" remote get-url origin 2>/dev/null || echo none)"
case "$REMOTE_URL" in
  *"$EXPECTED_REMOTE"*) ;;
  *) echo "GUARD: origin '$REMOTE_URL' is not $EXPECTED_REMOTE" >&2; exit 78 ;;
esac

echo "GUARD OK: $WT_REAL @ $EXPECTED_BRANCH"
