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
# A phase record is refused when it is written more than this many minutes
# before the phase's scheduled slot (guards against pre-seeded future rows).
SLOT_EARLY_TOLERANCE_MIN_RAW="${SLOT_EARLY_TOLERANCE_MIN:-5}"
case "$SLOT_EARLY_TOLERANCE_MIN_RAW" in
  ''|*[!0-9]*) SLOT_EARLY_TOLERANCE_MIN=5 ;;
  *) SLOT_EARLY_TOLERANCE_MIN=$((10#$SLOT_EARLY_TOLERANCE_MIN_RAW)) ;;
esac

# Clock abstraction: NIGHT_NOW_EPOCH pins "now" so tests can simulate any
# instant deterministically; otherwise the real wall clock is used.
now_epoch() { echo "${NIGHT_NOW_EPOCH:-$(date +%s)}"; }

# BSD (macOS) and GNU (CI/Linux) compatible helpers.
portable_yesterday() {
  date -v-1d +%F 2>/dev/null || date -d 'yesterday' +%F
}

portable_tomorrow() {
  date -v+1d +%F 2>/dev/null || date -d 'tomorrow' +%F
}

epoch_of_local() { # "YYYY-MM-DD HH:MM" (Asia/Riyadh) -> epoch seconds
  date -j -f "%Y-%m-%d %H:%M" "$1" +%s 2>/dev/null || date -d "$1" +%s 2>/dev/null || echo ""
}

epoch_hhmm() { # epoch seconds -> HH:MM in Asia/Riyadh
  date -r "$1" +%H:%M 2>/dev/null || date -d "@$1" +%H:%M 2>/dev/null || echo ""
}

epoch_day() { # epoch seconds -> YYYY-MM-DD in Asia/Riyadh
  date -r "$1" +%F 2>/dev/null || date -d "@$1" +%F 2>/dev/null || echo ""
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
  local now_e h
  now_e="$(now_epoch)"
  h=$((10#$(epoch_hhmm "$now_e" | cut -d: -f1)))
  # Asia/Riyadh has no DST, so a fixed 86400s step is exact.
  if [ "$h" -lt 4 ]; then epoch_day "$((now_e - 86400))"; else epoch_day "$now_e"; fi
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
    yesterday="$(epoch_day "$(( $(now_epoch) - 86400 ))")"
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
  local slot_epoch now_e sched slot_label
  now_e="$(now_epoch)"
  slot_epoch="$(phase_slot_epoch "$1")"
  if [ -n "$slot_epoch" ]; then
    if [ $((now_e + SLOT_EARLY_TOLERANCE_MIN * 60)) -lt "$slot_epoch" ]; then
      sched="$(phase_schedule "$1")"
      slot_label="$(printf '%02d:%02d' $((sched / 60)) $((sched % 60)))"
      echo "phase-done: '$1' slot is $slot_label — refusing to record before its slot" >&2
      return 1
    fi
  fi
  state_write --arg p "$1" --arg s "$2" --arg n "$3" --arg t "$(epoch_hhmm "$now_e")" \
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

# Epoch seconds of the phase's slot for the active night ($DATE, Asia/Riyadh).
# Slots >= 20:00 fall on $DATE; post-midnight slots (qa/review/release/recap)
# on the day after $DATE. Anchoring to $DATE (not the wall clock) keeps the
# post-midnight pipeline correct when night_date() returns yesterday.
# Empty output for phases with no scheduled slot (no guard).
phase_slot_epoch() {
  local phase="$1" sched base
  sched="$(phase_schedule "$phase")"
  [ -z "$sched" ] && return 0
  base="$(epoch_of_local "$DATE 00:00")"
  [ -n "$base" ] || return 0
  if [ "$sched" -ge 1200 ]; then
    echo $((base + sched * 60))
  else
    echo $((base + (1440 + sched) * 60))
  fi
}

phase_on_time() { # phase -> 0 ok, 1 late/outside window
  local phase="$1" sched now_min h m late now_hhmm
  sched="$(phase_schedule "$phase")"
  [ -z "$sched" ] && return 0
  now_hhmm="$(epoch_hhmm "$(now_epoch)")"
  [ -n "$now_hhmm" ] || return 0
  h=$((10#${now_hhmm%%:*}))
  m=$((10#${now_hhmm##*:}))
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
    age=$(( $(now_epoch) - $(file_mtime "$LOCK") ))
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

# Drop state phase rows whose `at` lies in the future for the current night
# (hour < 12 means the next calendar day). Pre-seeded rows must not masquerade
# as completed phases. Requires an existing state file.
sanitize_future_rows() {
  [ -f "$STATE" ] || return 0
  local base now_e phase at hh mm offset row_epoch
  base="$(epoch_of_local "$DATE 00:00")"
  [ -n "$base" ] || return 0
  now_e="$(now_epoch)"
  while IFS=$'\t' read -r phase at; do
    [ -n "$phase" ] || continue
    case "$at" in
      [0-9][0-9]:[0-9][0-9]) ;;
      *) continue ;;
    esac
    hh=$((10#${at%%:*}))
    mm=$((10#${at##*:}))
    if [ "$hh" -ge 24 ] || [ "$mm" -ge 60 ]; then continue; fi
    # Hour < 12 belongs to the morning after $DATE (post-midnight phase).
    offset=$(( (1440 + hh * 60 + mm) * 60 ))
    if [ "$hh" -ge 12 ]; then offset=$(( (hh * 60 + mm) * 60 )); fi
    row_epoch=$((base + offset))
    if [ "$row_epoch" -gt "$now_e" ]; then
      if state_write --arg p "$phase" 'del(.phases[$p])'; then
        echo "night.sh: dropped future phase row '$phase' [$at]"
      fi
    fi
  done < <("$JQ" -r '.phases // {} | to_entries[] | "\(.key)\t\(.value.at // "")"' "$STATE" 2>/dev/null)
  return 0
}

# Run a github-sync subcommand, log its combined output, and retry once (2s)
# on a non-zero exit or a transient failure marker in the output.
# Leaves the last output in GITHUB_SYNC_OUT and both attempts' output combined
# in GITHUB_SYNC_OUT_ALL (for marker inspection across retries).
run_github_sync() { # subcmd -> 0 ok, 1 failed
  local sub="$1" out rc attempt=1
  GITHUB_SYNC_OUT_ALL=""
  while [ "$attempt" -le 2 ]; do
    out="$(bash "$SCRIPT_DIR/github-sync.sh" "$sub" 2>&1)"
    rc=$?
    GITHUB_SYNC_OUT="$out"
    GITHUB_SYNC_OUT_ALL="${GITHUB_SYNC_OUT_ALL}${out}"$'\n'
    printf '%s\n' "$out" >> "$LOGS/prep-$DATE.log"
    if [ "$rc" -eq 0 ] && ! printf '%s\n' "$out" | grep -Eiq 'failed|connection reset|read: connection|timed out|rate limit'; then
      return 0
    fi
    if [ "$attempt" -lt 2 ]; then
      echo "prep: github-sync $sub failed (rc=$rc) — retrying once in 2s" >> "$LOGS/prep-$DATE.log"
      sleep 2
    fi
    attempt=$((attempt + 1))
  done
  return 1
}

cmd_prep() {
  need_guard
  probe_write || { record prep blocked "worktree is read-only"; exit 78; }
  mkdir -p "$WT/docs/reports" "$WT/docs/strategy" "$WT/docs/plans"
  init_state
  local note="" status="done"

  # Pre-seeded future phase rows must not survive into the night's record.
  local sanitized
  sanitized="$(sanitize_future_rows)"
  if [ -n "$sanitized" ]; then
    echo "$sanitized"
    printf '%s\n' "$sanitized" >> "$LOGS/prep-$DATE.log"
  fi

  # a release still running must keep its lock
  if [ -d "$LOCK" ]; then
    local owner age
    owner="$(lock_owner)"
    age=$(( $(now_epoch) - $(file_mtime "$LOCK") ))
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

  local lab="ok" ms="ok" prj="ok" sync="ok" failures=0 marker=""
  if ! run_github_sync labels; then lab="failed"; status="partial"; failures=$((failures + 1)); fi
  if ! run_github_sync milestone; then ms="failed"; status="partial"; failures=$((failures + 1)); fi
  if ! run_github_sync project; then
    if printf '%s\n' "$GITHUB_SYNC_OUT_ALL" | grep -q 'PROJECT_SCOPE_MISSING'; then
      prj="scope-missing"
      marker=" marker=PROJECT_SCOPE_MISSING"
    else
      prj="failed"
    fi
    status="partial"; failures=$((failures + 1))
  fi
  if ! run_github_sync issue-sync; then sync="failed"; status="partial"; failures=$((failures + 1)); fi
  echo "prep: github-sync results labels=$lab milestone=$ms project=$prj sync=$sync failures=$failures" >> "$LOGS/prep-$DATE.log"

  record prep "$status" "${note}labels=$lab milestone=$ms project=$prj sync=$sync github_failures=$failures$marker"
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
  echo "closeout: $(epoch_hhmm "$(now_epoch)")"
}

case "${1:-}" in
  prep) cmd_prep ;;
  sanitize) sanitize_future_rows ;;
  date) shift; cmd_date "$@" ;;
  phase-start) shift; cmd_phase_start "$@" ;;
  phase-done)
    shift
    # A refused record must still release the caller's lock (otherwise a
    # pre-slot call wedges the pipeline) while preserving exit code 1.
    if record "$1" "${2:-done}" "${3:-}"; then
      cmd_release "$1"
    else
      rc=$?
      cmd_release "$1"
      exit "$rc"
    fi
    ;;
  release) shift; cmd_release "$@" ;;
  heartbeat) cmd_heartbeat ;;
  summary) cmd_summary ;;
  closeout) cmd_closeout ;;
  issue-add) shift; cmd_issue_add "$@" ;;
  set-pr) shift; cmd_set_pr "$@" ;;
  *) echo "usage: night.sh {prep|sanitize|date [--active]|phase-start <phase>|phase-done <phase> <status> <note>|release <phase>|heartbeat|summary|closeout|issue-add <n>|set-pr <n>}"; exit 1 ;;
esac
