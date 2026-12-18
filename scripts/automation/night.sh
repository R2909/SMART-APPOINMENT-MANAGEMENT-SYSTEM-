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
export GIT_TERMINAL_PROMPT=0

# BSD (macOS) and GNU (CI/Linux) compatible helpers.
portable_yesterday() {
  date -v-1d +%F 2>/dev/null || date -d 'yesterday' +%F
}

run_with_timeout() { # seconds command...
  local secs="$1"; shift
  if command -v timeout >/dev/null 2>&1; then
    timeout "$secs" "$@"
  elif command -v gtimeout >/dev/null 2>&1; then
    gtimeout "$secs" "$@"
  elif command -v perl >/dev/null 2>&1; then
    perl -e 'alarm shift @ARGV; exec @ARGV or exit 127' "$secs" "$@"
  else
    "$@"
  fi
}

fetch_origin() { # bounded, retried fetch; output goes to the prep log
  local attempts="${FETCH_ATTEMPTS:-3}" timeout_s="${FETCH_TIMEOUT:-45}"
  local attempt=1 delay=2
  while [ "$attempt" -le "$attempts" ]; do
    if run_with_timeout "$timeout_s" \
        "$GIT" -C "$WT" fetch origin --prune >>"$LOGS/prep-$DATE.log" 2>&1; then
      [ "$attempt" -gt 1 ] && echo "prep: fetch succeeded on attempt $attempt/$attempts"
      return 0
    fi
    echo "prep: fetch attempt $attempt/$attempts failed or timed out (${timeout_s}s)"
    if [ "$attempt" -lt "$attempts" ]; then
      echo "prep: retrying fetch in ${delay}s"
      sleep "$delay"
      delay=$((delay * 2))
    fi
    attempt=$((attempt + 1))
  done
  return 1
}

file_mtime() {
  stat -f %m "$1" 2>/dev/null || stat -c %Y "$1" 2>/dev/null || echo 0
}

night_date() {
  local h
  h=$((10#$(date +%H)))
  if [ "$h" -lt 4 ]; then portable_yesterday; else date +%F; fi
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

probe_write() {
  local probe="$STATE_DIR/.write-probe.$$"
  if ! ( echo ok > "$probe" ) 2>/dev/null; then
    echo "night: worktree is not writable (read-only session / Plan mode?)" >&2
    return 1
  fi
  rm -f "$probe"
  return 0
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

cmd_date() {
  # --active resolves the night a late close-out belongs to: if today's state
  # does not exist but yesterday's does, use yesterday.
  if [ "${1:-}" = "--active" ] && [ ! -f "$STATE" ]; then
    local yesterday
    yesterday="$(portable_yesterday)"
    if [ -f "$NIGHTS/$yesterday.json" ]; then
      echo "$yesterday"
      return 0
    fi
  fi
  echo "$DATE"
}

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

# Minutes since midnight for the phase's scheduled slot.
phase_schedule() {
  case "$1" in
    prep) echo 1200 ;;
    strategy) echo 1215 ;;
    scrum-master) echo 1245 ;;
    build) echo 1275 ;;
    db) echo 1315 ;;
    backend) echo 1345 ;;
    frontend) echo 1375 ;;
    uiux) echo 1405 ;;
    junior) echo 1435 ;;
    qa) echo 30 ;;
    review) echo 80 ;;
    release) echo 110 ;;
    recap) echo 120 ;;
    *) echo "" ;;
  esac
}

phase_on_time() { # phase -> 0 ok, 1 late/outside window
  local phase="$1" sched now_min h m late
  sched="$(phase_schedule "$phase")"
  [ -z "$sched" ] && return 0
  h="$(date +%H)"
  m="$(date +%M)"
  h=$((10#$h))
  m=$((10#$m))
  now_min=$((h * 60 + m))

  # Outside the nightly window (04:00-19:59): never start new work.
  if [ "$h" -ge 4 ] && [ "$h" -lt 20 ]; then
    return 1
  fi

  if [ "$sched" -ge 1200 ]; then
    if [ "$now_min" -ge 1200 ]; then
      late=$((now_min - sched))
    else
      late=$((now_min + 1440 - sched))
    fi
  else
    if [ "$now_min" -lt 240 ]; then
      late=$((now_min - sched))
    else
      late=9999
    fi
  fi
  [ "$late" -le 90 ]
}

cmd_phase_start() {
  local phase="${1:-unknown}"
  need_guard
  probe_write || { record "$phase" blocked "worktree is read-only"; exit 78; }
  if ! phase_on_time "$phase"; then
    echo "phase-start: '$phase' is outside its window or >90m late — skipping" >&2
    record "$phase" skipped "outside nightly window or >90m late"
    exit 75
  fi
  if ! mkdir "$LOCK" 2>/dev/null; then
    local owner age
    owner="$(lock_owner)"
    age=$(( $(date +%s) - $(file_mtime "$LOCK") ))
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
  echo "$phase" > "$LOCK/started"
  echo "phase-start: $phase"
}

cmd_heartbeat() {
  [ -d "$LOCK" ] && touch "$LOCK" && echo "heartbeat: $(lock_owner)"
}

cmd_release() { # phase
  [ "$(lock_owner)" = "${1:-}" ] && rm -rf "$LOCK"
  true
}

cmd_prep() {
  need_guard
  probe_write || { record prep blocked "worktree is read-only"; exit 78; }
  mkdir -p "$WT/docs/reports" "$WT/docs/strategy" "$WT/docs/plans"
  init_state
  local note="" status="done"

  # a release still running must keep its lock
  if [ -d "$LOCK" ]; then
    local owner age
    owner="$(lock_owner)"
    age=$(( $(date +%s) - $(file_mtime "$LOCK") ))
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
  if ! fetch_origin; then
    # A transient DNS/network outage must not wedge the whole night. Prefer the
    # cached remote-tracking ref and flag prep partial so release re-syncs later.
    if "$GIT" rev-parse --verify origin/master >/dev/null 2>&1; then
      echo "prep: fetch failed after retries — continuing with cached origin/master"
      note="${note}fetch failed (cached origin/master); "
      status="partial"
    else
      record prep blocked "git fetch failed (no cached origin/master)"
      exit 1
    fi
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

  local lab="ok" ms="ok" prj="ok" sync="ok"
  bash "$SCRIPT_DIR/github-sync.sh" labels >>"$LOGS/prep-$DATE.log" 2>&1 || { lab="failed"; status="partial"; }
  bash "$SCRIPT_DIR/github-sync.sh" milestone >>"$LOGS/prep-$DATE.log" 2>&1 || { ms="failed"; status="partial"; }
  bash "$SCRIPT_DIR/github-sync.sh" project >>"$LOGS/prep-$DATE.log" 2>&1 || { prj="scope-missing"; status="partial"; }
  bash "$SCRIPT_DIR/github-sync.sh" issue-sync >>"$LOGS/prep-$DATE.log" 2>&1 || { sync="failed"; status="partial"; }

  record prep "$status" "${note}labels=$lab milestone=$ms project=$prj sync=$sync"
  echo "prep: ready ($status)"
}

cmd_summary() {
  init_state
  echo "Night $DATE ($("$JQ" -r '.branch' "$STATE"))"
  "$JQ" -r '.phases | to_entries[] | "  \(.key): \(.value.status) [\(.value.at)] \(.value.note)"' "$STATE"
  local missing="" extra="" dow
  dow="$(date +%u)"
  if [ "$dow" = "7" ] || [ "$dow" = "3" ]; then extra="strategy"; fi
  for p in prep $extra scrum-master build db backend frontend uiux junior qa review release recap; do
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

cmd_closeout() {
  init_state
  local p
  for p in prep strategy scrum-master build db backend frontend uiux junior qa review release recap; do
    if [ "$("$JQ" -r --arg p "$p" '.phases[$p] // "missing"' "$STATE")" = "missing" ]; then
      record "$p" skipped "not reported at closeout"
    fi
  done
  if [ -n "$("$GIT" status --porcelain 2>/dev/null)" ]; then
    record release blocked "dirty tree not released; carry to next prep"
  fi
  echo "closeout: $(date +%H:%M)"
}

case "${1:-}" in
  prep) cmd_prep ;;
  date) shift; cmd_date "$@" ;;
  phase-start) shift; cmd_phase_start "$@" ;;
  phase-done) shift; record "$1" "${2:-done}" "${3:-}" && cmd_release "$1" ;;
  release) shift; cmd_release "$@" ;;
  heartbeat) cmd_heartbeat ;;
  summary) cmd_summary ;;
  closeout) cmd_closeout ;;
  issue-add) shift; cmd_issue_add "$@" ;;
  set-pr) shift; cmd_set_pr "$@" ;;
  *) echo "usage: night.sh {prep|date [--active]|phase-start <phase>|phase-done <phase> <status> <note>|release <phase>|heartbeat|summary|closeout|issue-add <n>|set-pr <n>}"; exit 1 ;;
esac
