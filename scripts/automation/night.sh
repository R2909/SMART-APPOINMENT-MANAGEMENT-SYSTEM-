#!/usr/bin/env bash
# Night orchestration helpers. Safe to re-run.
# One night = 20:00 -> 02:00 Asia/Riyadh; everything after midnight belongs to the previous date.
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WT="$(cd "$SCRIPT_DIR/../.." && pwd)"
GIT=/usr/bin/git
JQ="${JQ_BIN:-$(command -v jq || echo /opt/anaconda3/bin/jq)}"
NODE="${NODE_BIN:-$(command -v node || echo /usr/local/bin/node)}"
export TZ="Asia/Riyadh"

night_date() {
  local h
  h="$(date +%H)"
  if [ "$h" -lt 4 ]; then date -v-1d +%F; else date +%F; fi
}

DATE="$(night_date)"
STATE_DIR="$WT/.automation"
NIGHTS="$STATE_DIR/nights"
LOCK="$STATE_DIR/lock.d"
LOGS="$STATE_DIR/logs"
STATE="$NIGHTS/$DATE.json"
mkdir -p "$NIGHTS" "$LOGS"

need_guard() {
  bash "$SCRIPT_DIR/guard.sh" >/dev/null || { echo "night: guard failed" >&2; exit 78; }
}

state_write() { # filter
  local tmp
  tmp="$(mktemp "$NIGHTS/.state.XXXXXX")"
  if ! "$JQ" "$@" "$STATE" > "$tmp"; then
    rm -f "$tmp"
    echo "night: state write failed (jq)" >&2
    return 1
  fi
  mv "$tmp" "$STATE"
}

init_state() {
  [ -f "$STATE" ] && return 0
  cat > "$STATE" <<EOF
{
  "date": "$DATE",
  "branch": "automation/daily",
  "phases": {},
  "issues": [],
  "pr": null
}
EOF
}

cmd_date() { echo "$DATE"; }

record() { # phase status note
  init_state
  case "$2" in
    done|partial|blocked|skipped) ;;
    *) echo "phase-done: invalid status '$2'" >&2; return 1 ;;
  esac
  state_write --arg p "$1" --arg s "$2" --arg n "$3" --arg t "$(date +%H:%M)" \
    '.phases[$p] = {status: $s, at: $t, note: $n}' \
    && echo "phase-done: $1 $2"
}

lock_owner() { [ -f "$LOCK/owner" ] && cat "$LOCK/owner" || echo ""; }

cmd_phase_start() {
  local phase="${1:-unknown}"
  need_guard
  if ! mkdir "$LOCK" 2>/dev/null; then
    local owner age
    owner="$(lock_owner)"
    age=$(( $(date +%s) - $(stat -f %m "$LOCK" 2>/dev/null || echo 0) ))
    if [ "$owner" = "$phase" ]; then
      echo "phase-start: $phase already holds the lock"
      return 0
    fi
    if [ "$age" -lt 5400 ]; then
      echo "phase-start: lock held by '$owner' (${age}s) — skipping $phase"
      exit 75
    fi
    echo "phase-start: stealing stale lock from '$owner' (${age}s)" >&2
    rm -rf "$LOCK"
    mkdir "$LOCK" 2>/dev/null || { echo "phase-start: race on lock" >&2; exit 75; }
  fi
  echo "$phase" > "$LOCK/owner"
  echo "phase-start: $phase"
}

cmd_release() { # phase
  [ "$(lock_owner)" = "${1:-}" ] && rm -rf "$LOCK"
  true
}

cmd_prep() {
  need_guard
  mkdir -p "$WT/docs/reports" "$WT/docs/strategy" "$WT/docs/plans"
  init_state
  local note="" status="done"

  # a release still running must keep its lock
  if [ -d "$LOCK" ]; then
    local owner age
    owner="$(lock_owner)"
    age=$(( $(date +%s) - $(stat -f %m "$LOCK" 2>/dev/null || echo 0) ))
    if [ "$age" -lt 5400 ] && [ "$owner" != "prep" ]; then
      echo "prep: busy — phase '$owner' is still running (${age}s); skipping prep" >&2
      exit 75
    fi
    rm -rf "$LOCK"
  fi

  # unfinished work from a red-gate night must not wedge the merge
  if [ -n "$("$GIT" status --porcelain 2>/dev/null)" ]; then
    echo "prep: dirty tree — stashing to recoverable stash"
    if "$GIT" stash push -u -m "automation-$DATE" >>"$LOGS/prep-$DATE.log" 2>&1; then
      note="uncommitted work stashed; "
      status="partial"
    else
      echo "prep: cannot stash; aborting"
      record prep blocked "dirty tree, stash failed"
      exit 2
    fi
  fi

  echo "prep: fetching origin"
  if ! "$GIT" fetch origin --prune >>"$LOGS/prep-$DATE.log" 2>&1; then
    record prep blocked "git fetch failed"
    exit 1
  fi

  if "$GIT" rev-parse --verify origin/master >/dev/null 2>&1; then
    echo "prep: merging origin/master (no rebase)"
    if ! "$GIT" merge --no-edit origin/master >>"$LOGS/prep-$DATE.log" 2>&1; then
      "$GIT" merge --abort >/dev/null 2>&1
      # squash-merge recovery: same tree as master means our work already landed
      if [ -z "$("$GIT" diff --name-only origin/master...HEAD 2>/dev/null)" ]; then
        echo "prep: branch already merged (squash) — resetting to origin/master"
        "$GIT" reset --hard origin/master >>"$LOGS/prep-$DATE.log" 2>&1
        note="${note}squash-merged branch reset to master; "
      else
        echo "prep: MERGE CONFLICT — night aborted, see $LOGS/prep-$DATE.log"
        record prep blocked "merge conflict with origin/master"
        exit 2
      fi
    fi
  fi

  local lab="ok" ms="ok" prj="ok"
  bash "$SCRIPT_DIR/github-sync.sh" labels >>"$LOGS/prep-$DATE.log" 2>&1 || { lab="failed"; status="partial"; }
  bash "$SCRIPT_DIR/github-sync.sh" milestone >>"$LOGS/prep-$DATE.log" 2>&1 || { ms="failed"; status="partial"; }
  bash "$SCRIPT_DIR/github-sync.sh" project >>"$LOGS/prep-$DATE.log" 2>&1 || { prj="scope-missing"; status="partial"; }

  record prep "$status" "${note}labels=$lab milestone=$ms project=$prj"
  echo "prep: ready ($status)"
}

cmd_summary() {
  init_state
  echo "Night $DATE ($("$JQ" -r '.branch' "$STATE"))"
  "$JQ" -r '.phases | to_entries[] | "  \(.key): \(.value.status) [\(.value.at)] \(.value.note)"' "$STATE"
  local missing="" extra="" dow
  dow="$(date +%u)"
  if [ "$dow" = "7" ] || [ "$dow" = "3" ]; then extra="strategy"; fi
  for p in prep $extra scrum-master build db backend frontend uiux junior qa review release; do
    if [ "$("$JQ" -r --arg p "$p" '.phases[$p] // "missing"' "$STATE")" = "missing" ]; then
      missing="$missing $p"
    fi
  done
  [ -n "$missing" ] && echo "  not reported:$missing"
  echo "  issues: $("$JQ" -r '.issues | join(", ")' "$STATE")"
  echo "  pr: $("$JQ" -r '.pr // "none"' "$STATE")"
  true
}

cmd_issue_add() {
  local n="${1:-}"
  case "$n" in ''|*[!0-9]*) echo "issue-add: not a number: '$n'" >&2; exit 1 ;; esac
  init_state
  state_write --argjson n "$n" '.issues = ((.issues + [$n]) | unique)'
}

cmd_set_pr() {
  local n="${1:-0}"
  case "$n" in ''|*[!0-9]*) echo "set-pr: not a number: '$n'" >&2; exit 1 ;; esac
  init_state
  state_write --argjson n "$n" '.pr = (if $n > 0 then $n else null end)'
}

case "${1:-}" in
  prep) cmd_prep ;;
  date) cmd_date ;;
  phase-start) shift; cmd_phase_start "$@" ;;
  phase-done) shift; record "$1" "${2:-done}" "${3:-}" && cmd_release "$1" ;;
  release) shift; cmd_release "$@" ;;
  summary) cmd_summary ;;
  issue-add) shift; cmd_issue_add "$@" ;;
  set-pr) shift; cmd_set_pr "$@" ;;
  *) echo "usage: night.sh {prep|date|phase-start <phase>|phase-done <phase> <status> <note>|release <phase>|summary|issue-add <n>|set-pr <n>}"; exit 1 ;;
esac
