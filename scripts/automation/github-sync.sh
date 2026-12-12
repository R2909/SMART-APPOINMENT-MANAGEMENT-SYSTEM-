#!/usr/bin/env bash
# GitHub operations for the nightly pipeline.
# Machine-readable output (issue/PR number) on stdout; logs on stderr.
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WT="$(cd "$SCRIPT_DIR/../.." && pwd)"
GH="${GH_BIN:-$HOME/.local/bin/gh}"
[ -x "$GH" ] || GH="$(command -v gh || echo '')"
JQ="${JQ_BIN:-$(command -v jq || echo /opt/anaconda3/bin/jq)}"
NODE="${NODE_BIN:-$(command -v node || echo /usr/local/bin/node)}"
GIT=/usr/bin/git
STATE_DIR="$WT/.automation"
PROJECT_FILE="$STATE_DIR/project.json"
mkdir -p "$STATE_DIR"

die() { echo "github-sync: $*" >&2; exit 1; }
log() { echo "github-sync: $*" >&2; }
[ -n "$GH" ] && [ -x "$GH" ] || die "gh CLI not found"

REMOTE="$("$GIT" -C "$WT" remote get-url origin 2>/dev/null || true)"
REPO="$(echo "$REMOTE" | sed -e 's#^.*github\.com[:/]##' -e 's#\.git$##' -e 's#/*$##')"
if [ -z "$REPO" ]; then
  REPO="$("$GH" repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null || true)"
fi
[ -n "$REPO" ] || die "cannot resolve repository (run inside the repo with gh authenticated)"
OWNER="${REPO%%/*}"
PROJECT_ID=""
PROJECT_NUM=""
PROJECT_OWNER="@me"
PROJECT_TITLE="SAMS Delivery"
PROJECT_FIELDS=""

AREAS="frontend backend db uiux qa devops docs"
TYPES="feature bug chore tech-debt"
AGENTS="strategist scrum-master build-planner senior-database senior-backend senior-frontend senior-ui-ux junior-dev qa-tester release-manager"

contains() { case " $1 " in *" $2 "*) return 0 ;; *) return 1 ;; esac; }

valid_label() {
  case "$1" in
    p0|p1|p2|p3|status:blocked|status:needs-decision) return 0 ;;
    area:*) contains "$AREAS" "${1#area:}" ;;
    type:*) contains "$TYPES" "${1#type:}" ;;
    agent:*) contains "$AGENTS" "${1#agent:}" ;;
    *) return 1 ;;
  esac
}

# ---------------------------------------------------------------- labels
sync_labels() {
  while IFS='|' read -r name color desc; do
    [ -z "$name" ] && continue
    out="$("$GH" label create "$name" --repo "$REPO" --color "$color" --description "$desc" --force 2>&1)" \
      || log "label skipped: $name ($out)"
  done <<'LABELS'
p0|b60205|Blocks paying customers
p1|d93f0b|Needed in the first month
p2|fbca04|Next
p3|0e8a16|Later
area:frontend|1d76db|Next.js App Router UI
area:backend|0052cc|Server actions, routes, services
area:db|5319e7|Supabase schema, migrations, RLS
area:uiux|e99695|Design, accessibility, RTL
area:qa|0e8a16|Testing and verification
area:devops|c2e0c6|CI, deploy, tooling
area:docs|bfd4f2|Documentation
type:feature|a2eeef|New capability
type:bug|d73a4a|Defect
type:chore|fef2c0|Maintenance
type:tech-debt|8b5cf6|Refactor or hardening
agent:strategist|6f42c1|Owned by strategist
agent:scrum-master|6f42c1|Owned by scrum master
agent:build-planner|6f42c1|Owned by build planner
agent:senior-database|5319e7|Owned by senior database
agent:senior-backend|0052cc|Owned by senior backend
agent:senior-frontend|1d76db|Owned by senior frontend
agent:senior-ui-ux|e99695|Owned by senior UI/UX
agent:junior-dev|bfd4f2|Owned by junior dev
agent:qa-tester|0e8a16|Owned by QA
agent:release-manager|c2e0c6|Owned by release manager
status:blocked|000000|Blocked
status:needs-decision|ffffff|Needs a human decision
LABELS
  log "labels synced"
}

# ------------------------------------------------------------ milestone
# ISO week + the Sunday that closes it (20:59Z = 23:59 Asia/Riyadh).
current_sprint() {
  "$NODE" -e '
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const dow = d.getUTCDay() || 7;
    const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - (dow - 1));
    const thursday = new Date(monday); thursday.setUTCDate(monday.getUTCDate() + 3);
    const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((thursday - yearStart) / 86400000) + 1) / 7);
    const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
    const due = new Date(Date.UTC(sunday.getUTCFullYear(), sunday.getUTCMonth(), sunday.getUTCDate(), 20, 59, 0));
    console.log(`${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}|${due.toISOString().replace(/\.\d+Z$/, "Z")}`);
  '
}

ensure_milestone() {
  local pair title due existing
  pair="$(current_sprint)"
  title="Sprint ${pair%%|*}"
  due="${pair##*|}"
  existing="$("$GH" api --paginate "repos/$REPO/milestones?state=all&per_page=100" \
    --jq ".[] | select(.title==\"$title\") | .number" 2>/dev/null | head -1)"
  if [ -n "$existing" ]; then
    echo "$title"
    return 0
  fi
  out="$("$GH" api "repos/$REPO/milestones" -f title="$title" -f state=open -f due_on="$due" --jq '.title' 2>&1)" \
    || { log "milestone create failed: $out"; return 1; }
  echo "$out"
}

# --------------------------------------------------------------- project
project_meta() { [ -f "$PROJECT_FILE" ] && cat "$PROJECT_FILE" || echo ''; }

has_project_scope() {
  local scopes
  scopes="$("$GH" api user -i 2>/dev/null | tr -d '\r' | grep -i '^x-oauth-scopes:' || true)"
  if [ -z "$scopes" ]; then
    # Fine-grained tokens may not expose the scopes header; probe the API instead.
    "$GH" project list --owner "$OWNER" --limit 1 >/dev/null 2>&1 && return 0
    log "PROJECT_SCOPE_MISSING — run: gh auth refresh -h github.com -s project,read:org"
    return 1
  fi
  case "$scopes" in
    *project*) return 0 ;;
    *) log "PROJECT_SCOPE_MISSING — token lacks the project scope"; return 1 ;;
  esac
}

project_load() {
  PROJECT_ID=""
  PROJECT_NUM=""
  PROJECT_OWNER="@me"
  PROJECT_FIELDS=""
  if [ -f "$PROJECT_FILE" ]; then
    PROJECT_ID="$("$JQ" -r '.id // empty' "$PROJECT_FILE" 2>/dev/null)"
    PROJECT_NUM="$("$JQ" -r '.number // empty' "$PROJECT_FILE" 2>/dev/null)"
    PROJECT_OWNER="$("$JQ" -r '.owner // empty' "$PROJECT_FILE" 2>/dev/null)"
    [ -n "$PROJECT_OWNER" ] || PROJECT_OWNER="@me"
  fi
}

project_save() { # id number owner title
  printf '{"id":"%s","number":"%s","owner":"%s","title":"%s"}\n' \
    "$1" "$2" "$3" "$4" > "$PROJECT_FILE"
}

link_project() { # number
  "$GH" project link "$1" --owner "$PROJECT_OWNER" --repo "$REPO" >/dev/null 2>&1 \
    && log "project linked to $REPO" || true
}

ensure_project() {
  project_load
  if [ -n "$PROJECT_ID" ] && [ -n "$PROJECT_NUM" ]; then
    echo "$PROJECT_ID"
    return 0
  fi
  has_project_scope || return 3

  # Adopt the existing "SAMS Delivery" project before creating a duplicate.
  local found pid="" num=""
  found="$("$GH" project list --owner "$OWNER" --format json 2>/dev/null \
    | "$JQ" -r --arg t "$PROJECT_TITLE" '.projects[] | select(.title==$t) | "\(.id)|\(.number)"' \
    | head -1)"
  if [ -n "$found" ]; then
    pid="${found%%|*}"
    num="${found##*|}"
    log "project: adopting existing #$num"
  else
    local viewer created
    viewer="$("$GH" api graphql -f query='query{viewer{id login}}' --jq '.data.viewer.id' 2>/dev/null)"
    [ -n "$viewer" ] || { log "cannot resolve viewer id"; return 1; }
    created="$("$GH" api graphql \
      -f query='mutation($o:ID!,$t:String!){createProjectV2(input:{ownerId:$o,title:$t}){projectV2{id number}}}' \
      -f o="$viewer" -f t="$PROJECT_TITLE" 2>&1)" || { log "project create failed: $created"; return 1; }
    pid="$(echo "$created" | "$JQ" -r '.data.createProjectV2.projectV2.id')"
    num="$(echo "$created" | "$JQ" -r '.data.createProjectV2.projectV2.number')"
    log "project: created #$num $PROJECT_TITLE"
  fi
  [ -n "$pid" ] && [ -n "$num" ] || { log "project resolution failed"; return 1; }

  PROJECT_ID="$pid"
  PROJECT_NUM="$num"
  PROJECT_OWNER="@me"
  project_save "$pid" "$num" "@me" "$PROJECT_TITLE"
  link_project "$num"
  echo "$pid"
}

project_field_names() {
  "$GH" project field-list "$PROJECT_NUM" --owner "$PROJECT_OWNER" --format json 2>/dev/null \
    | "$JQ" -r '.fields[].name' 2>/dev/null || true
}

set_issue_field() { # issue field value
  local issue="$1" field="$2" value="$3"
  [ -n "$issue" ] || return 0
  [ -n "$value" ] || return 0
  [ -n "$PROJECT_NUM" ] || project_load
  [ -n "$PROJECT_NUM" ] || return 0
  if [ -z "$PROJECT_FIELDS" ]; then
    PROJECT_FIELDS="$(project_field_names)"
  fi
  if ! printf '%s\n' "$PROJECT_FIELDS" | grep -qx "$field"; then
    return 0
  fi
  "$GH" project item-edit "$PROJECT_NUM" --owner "$PROJECT_OWNER" \
    --url "https://github.com/$REPO/issues/$issue" \
    --field "$field" --value "$value" >/dev/null 2>&1 \
    && log "project: #$issue $field=$value" || log "project: #$issue $field=$value failed"
}

set_issue_status() { # issue status
  local issue="$1" status="$2"
  set_issue_field "$issue" "Status" "$status"
}

label_for_issue() { # issue prefix
  "$GH" issue view "$1" --repo "$REPO" --json labels \
    --jq ".labels[].name | select(startswith(\"$2:\"))" 2>/dev/null \
    | head -1 | cut -d: -f2
}

add_to_project() {
  local issue="$1" item labels agent priority
  ensure_project >/dev/null || return 3
  item="$("$GH" project item-add "$PROJECT_NUM" --owner "$PROJECT_OWNER" \
    --url "https://github.com/$REPO/issues/$issue" --format json --jq '.id' 2>/dev/null)" \
    || item="$("$GH" project item-list "$PROJECT_NUM" --owner "$PROJECT_OWNER" --format json 2>/dev/null \
      | "$JQ" -r --argjson n "$issue" '.items[] | select(.content.number==$n) | .id' | head -1)"
  [ -n "$item" ] || { log "project: add #$issue failed"; return 1; }
  log "project: added #$issue"

  labels="$("$GH" api "repos/$REPO/issues/$issue" --jq '.labels[].name' 2>/dev/null || true)"
  agent="$(echo "$labels" | grep '^agent:' | head -1 | cut -d: -f2)"
  priority="$(echo "$labels" | grep -E '^p[0-3]$' | head -1)"
  set_issue_field "$issue" "Status" "Todo"
  [ -n "$agent" ] && set_issue_field "$issue" "Agent" "$agent"
  [ -n "$priority" ] && set_issue_field "$issue" "Priority" "$priority"
}

# ----------------------------------------------------------------- issue
cmd_issue() {
  local title="" body="" labels="" milestone="" agent="" area="" priority="" type="" key=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --title) title="${2:-}"; shift 2 ;;
      --body-file) body="${2:-}"; shift 2 ;;
      --labels) labels="${2:-}"; shift 2 ;;
      --milestone) milestone="${2:-}"; shift 2 ;;
      --agent) agent="${2:-}"; shift 2 ;;
      --area) area="${2:-}"; shift 2 ;;
      --priority) priority="${2:-}"; shift 2 ;;
      --type) type="${2:-}"; shift 2 ;;
      --key) key="${2:-}"; shift 2 ;;
      *) log "unknown flag: $1"; shift ;;
    esac
  done
  [ -n "$title" ] || die "issue: --title required"
  [ -n "$body" ] && [ -f "$body" ] || body="/dev/null"

  # de-duplicate on the exact hidden marker (GitHub text search matches tokens,
  # not the full key, so it can return a different issue).
  if [ -n "$key" ]; then
    local existing
    existing="$("$GH" api --paginate "repos/$REPO/issues?state=all&per_page=100" 2>/dev/null \
      | "$JQ" -r --arg marker "automation-key:$key -->" \
        '.[] | select(.pull_request == null) | select((.body // "") | contains($marker)) | .number' 2>/dev/null | head -1)"
    if [ -n "$existing" ]; then
      log "issue already exists: #$existing (key $key)"
      echo "$existing"
      return 0
    fi
  fi

  # Accept both `--area backend` and `--area area:backend` (same for type/agent).
  if [ -n "$area" ]; then case "$area" in area:*) ;; *) area="area:$area" ;; esac; fi
  if [ -n "$type" ]; then case "$type" in type:*) ;; *) type="type:$type" ;; esac; fi
  if [ -n "$agent" ]; then case "$agent" in agent:*) ;; *) agent="agent:$agent" ;; esac; fi

  local all="" l
  for l in $(echo "$labels" | tr ',' ' ') "$priority" "$area" "$type" "$agent"; do
    [ -n "$l" ] || continue
    valid_label "$l" || die "issue: invalid label '$l'"
    all="$all $l"
  done

  local bodyfile="$body"
  if [ -n "$key" ]; then
    bodyfile="$(mktemp)"
    cat "$body" > "$bodyfile" 2>/dev/null
    printf '\n\n<!-- automation-key:%s -->\n' "$key" >> "$bodyfile"
  fi

  [ -n "$milestone" ] || milestone="$(ensure_milestone | tail -1)"
  local args=(issue create --repo "$REPO" --title "$title" --body-file "$bodyfile")
  [ -n "$milestone" ] && args+=(--milestone "$milestone")
  for l in $all; do args+=(--label "$l"); done

  local url num err
  err="$(mktemp)"
  url="$("$GH" "${args[@]}" 2>"$err")" || { log "issue create failed: $(cat "$err")"; rm -f "$err" "$bodyfile"; exit 1; }
  rm -f "$err"
  [ "$bodyfile" != "$body" ] && rm -f "$bodyfile"
  num="$(echo "$url" | sed 's#.*/##')"
  log "created issue #$num $url"
  add_to_project "$num" || true
  bash "$SCRIPT_DIR/night.sh" issue-add "$num" >/dev/null 2>&1 || true
  echo "$num"
}

cmd_issue_start() {
  local n="${1:-}"
  case "$n" in ''|*[!0-9]*) die "issue-start: not a number: '$n'" ;; esac
  ensure_project >/dev/null || return 3
  add_to_project "$n" >/dev/null 2>&1 || true
  set_issue_status "$n" "In Progress"
  echo "$n"
}

cmd_issue_done() {
  local n="${1:-}" msg="${2:-}"
  case "$n" in ''|*[!0-9]*) die "issue-done: not a number: '$n'" ;; esac
  ensure_project >/dev/null || return 3
  add_to_project "$n" >/dev/null 2>&1 || true
  if [ -n "$msg" ]; then
    "$GH" issue close "$n" --repo "$REPO" --comment "$msg" >/dev/null 2>&1 \
      || log "issue close #$n failed"
  else
    "$GH" issue close "$n" --repo "$REPO" >/dev/null 2>&1 \
      || log "issue close #$n failed"
  fi
  set_issue_status "$n" "Done"
  echo "$n"
}

cmd_issue_sync() {
  ensure_project >/dev/null || return 3
  local rows row num state status itemid body
  rows="$("$GH" project item-list "$PROJECT_NUM" --owner "$PROJECT_OWNER" --format json 2>/dev/null \
    | "$JQ" -r '.items[] | "\(.content.number)|\(.status // "")|\(.id)"' 2>/dev/null || true)"
  while IFS= read -r row; do
    [ -n "$row" ] || continue
    IFS='|' read -r num state dup <<< "$row"
    status="$(echo "$rows" | grep "^$num|" | head -1 | cut -d'|' -f2)"
    itemid="$(echo "$rows" | grep "^$num|" | head -1 | cut -d'|' -f3)"
    if [ "$dup" = "DUP" ]; then
      [ -n "$itemid" ] && "$GH" project item-delete "$PROJECT_NUM" --owner "$PROJECT_OWNER" \
        --id "$itemid" >/dev/null 2>&1 && log "project: removed duplicate #$num"
      continue
    fi
    if [ -z "$status" ]; then
      add_to_project "$num" >/dev/null 2>&1 || true
      if [ "$state" = "CLOSED" ]; then set_issue_status "$num" "Done"; fi
      continue
    fi
    if [ "$state" = "CLOSED" ] && [ "$status" != "Done" ]; then
      set_issue_status "$num" "Done"
    elif [ "$state" = "OPEN" ] && [ "$status" = "Done" ]; then
      set_issue_status "$num" "Todo"
    fi
    sleep 1
  done < <("$GH" api --paginate "repos/$REPO/issues?state=all&per_page=100" 2>/dev/null \
    | "$JQ" -r '.[] | select(.pull_request == null) | "\(.number)|\(if .state=="closed" then "CLOSED" else "OPEN" end)|\(if ((.body // "") | test("Duplicate of #"; "i")) then "DUP" else "OK" end)"' 2>/dev/null || true)
  log "issue sync complete"
}

# -------------------------------------------------------------------- pr
cmd_pr() {
  local title="" body=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --title) title="${2:-}"; shift 2 ;;
      --body-file) body="${2:-}"; shift 2 ;;
      *) shift ;;
    esac
  done
  [ -n "$title" ] || title="Nightly $(date +%F)"
  [ -n "$body" ] && [ -f "$body" ] || body="/dev/null"

  local ahead
  ahead="$("$GIT" -C "$WT" rev-list --count origin/master..HEAD 2>/dev/null)" \
    || die "cannot count commits ahead of origin/master"
  if [ "$ahead" -eq 0 ]; then
    log "nothing to release: no commits ahead of origin/master"
    echo 0
    return 0
  fi

  local existing err
  existing="$("$GH" pr list --repo "$REPO" --head automation/daily --state open --json number --jq '.[0].number // empty' 2>/dev/null)"
  if [ -n "$existing" ]; then
    err="$(mktemp)"
    if "$GH" pr edit "$existing" --repo "$REPO" --title "$title" --body-file "$body" 2>"$err"; then
      log "updated PR #$existing"
    else
      log "pr update failed: $(cat "$err")"; rm -f "$err"; exit 1
    fi
    rm -f "$err"
    bash "$SCRIPT_DIR/night.sh" set-pr "$existing" >/dev/null 2>&1 || true
    echo "$existing"
    return 0
  fi

  err="$(mktemp)"
  url="$("$GH" pr create --repo "$REPO" --base master --head automation/daily --title "$title" --body-file "$body" 2>"$err")" \
    || { log "pr create failed: $(cat "$err")"; rm -f "$err"; exit 1; }
  rm -f "$err"
  num="$(echo "$url" | sed 's#.*/##')"
  log "created PR #$num $url"
  bash "$SCRIPT_DIR/night.sh" set-pr "$num" >/dev/null 2>&1 || true
  echo "$num"
}

case "${1:-}" in
  labels) sync_labels ;;
  milestone) ensure_milestone | tail -1 ;;
  project) ensure_project ;;
  add-to-project) shift; add_to_project "$@" ;;
  issue) shift; cmd_issue "$@" ;;
  issue-start) shift; cmd_issue_start "$@" ;;
  issue-done) shift; cmd_issue_done "$@" ;;
  issue-sync) cmd_issue_sync ;;
  pr) shift; cmd_pr "$@" ;;
  repo) echo "$REPO" ;;
  *) echo "usage: github-sync.sh {labels|milestone|project|add-to-project <n>|issue ...|issue-start <n>|issue-done <n> [comment]|issue-sync|pr ...|repo}" >&2; exit 1 ;;
esac
