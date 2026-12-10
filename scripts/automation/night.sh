#!/usr/bin/env bash
# Night orchestration helpers. Safe to re-run.
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WT="$(cd "$SCRIPT_DIR/../.." && pwd)"
GIT=/usr/bin/git
STATE_DIR="$WT/.automation"
NIGHTS="$STATE_DIR/nights"
LOCK="$STATE_DIR/lock"
LOGS="$STATE_DIR/logs"
DATE="$(date +%F)"
STATE="$NIGHTS/$DATE.json"

mkdir -p "$NIGHTS" "$LOGS"

need_guard() {
  bash "$SCRIPT_DIR/guard.sh" >/dev/null || { echo "night: guard failed" >&2; exit 78; }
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

cmd_prep() {
  need_guard
  mkdir -p "$WT/docs/reports" "$WT/docs/strategy" "$WT/docs/plans"
  rm -f "$LOCK"
  echo "prep: fetching origin"
  "$GIT" fetch origin --prune >>"$LOGS/prep-$DATE.log" 2>&1 || { echo "prep: fetch failed"; exit 1; }
  if "$GIT" rev-parse --verify origin/master >/dev/null 2>&1; then
    echo "prep: merging origin/master (no rebase)"
    if ! "$GIT" merge --no-edit origin/master >>"$LOGS/prep-$DATE.log" 2>&1; then
      "$GIT" merge --abort >/dev/null 2>&1
      echo "prep: MERGE CONFLICT — night aborted, see $LOGS/prep-$DATE.log"
      init_state
      cmd_phase_done prep blocked "merge conflict with origin/master"
      exit 2
    fi
  fi
  init_state
  bash "$SCRIPT_DIR/github-sync.sh" labels >>"$LOGS/prep-$DATE.log" 2>&1 || echo "prep: label sync skipped"
  bash "$SCRIPT_DIR/github-sync.sh" milestone >>"$LOGS/prep-$DATE.log" 2>&1 || echo "prep: milestone sync skipped"
  cmd_phase_done prep done "synced with origin/master; labels+milestone ensured"
  echo "prep: ready"
}

cmd_phase_start() {
  local phase="${1:-unknown}"
  need_guard
  init_state
  if [ -f "$LOCK" ]; then
    local age
    age=$(( $(date +%s) - $(stat -f %m "$LOCK") ))
    if [ "$age" -lt 5400 ]; then
      local holder
      holder=$(cat "$LOCK" 2>/dev/null)
      if [ "$holder" != "$phase" ]; then
        echo "phase-start: lock held by '$holder' (${age}s) — skipping $phase"
        exit 75
      fi
    fi
  fi
  echo "$phase" > "$LOCK"
  echo "phase-start: $phase"
}

cmd_phase_done() {
  local phase="${1:-unknown}" status="${2:-done}" note="${3:-}"
  init_state
  local tmp="$STATE.tmp"
  jq --arg p "$phase" --arg s "$status" --arg n "$note" --arg t "$(date +%H:%M)" \
     '.phases[$p] = {status: $s, at: $t, note: $n}' "$STATE" > "$tmp" && mv "$tmp" "$STATE"
  rm -f "$LOCK"
  echo "phase-done: $phase $status"
}

cmd_summary() {
  init_state
  echo "Night $DATE ($(jq -r '.branch' "$STATE"))"
  jq -r '.phases | to_entries[] | "  \(.key): \(.value.status) [\(.value.at)] \(.value.note)"' "$STATE"
  local missing=""
  local extra=""
  local dow
  dow="$(date +%u)"
  if [ "$dow" = "7" ] || [ "$dow" = "3" ]; then extra="strategy"; fi
  for p in prep $extra scrum-master build db backend frontend uiux junior qa review release; do
    if [ "$(jq -r --arg p "$p" '.phases[$p] // "missing"' "$STATE")" = "missing" ]; then
      missing="$missing $p"
    fi
  done
  [ -n "$missing" ] && echo "  not reported:$missing"
  echo "  issues: $(jq -r '.issues | join(", ")' "$STATE")"
  echo "  pr: $(jq -r '.pr // "none"' "$STATE")"
  true
}

cmd_issue_add() {
  local n="${1:-}"
  [ -z "$n" ] && exit 1
  init_state
  local tmp="$STATE.tmp"
  jq --argjson n "$n" '.issues = ((.issues + [$n]) | unique)' "$STATE" > "$tmp" && mv "$tmp" "$STATE"
}

cmd_set_pr() {
  init_state
  local tmp="$STATE.tmp"
  jq --argjson n "${1:-0}" '.pr = $n' "$STATE" > "$tmp" && mv "$tmp" "$STATE"
}

case "${1:-}" in
  prep) cmd_prep ;;
  phase-start) shift; cmd_phase_start "$@" ;;
  phase-done) shift; cmd_phase_done "$@" ;;
  summary) cmd_summary ;;
  issue-add) shift; cmd_issue_add "$@" ;;
  set-pr) shift; cmd_set_pr "$@" ;;
  *) echo "usage: night.sh {prep|phase-start <phase>|phase-done <phase> <status> <note>|summary|issue-add <n>|set-pr <n>}"; exit 1 ;;
esac
