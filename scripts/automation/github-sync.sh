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

REPO="$("$GH" repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null || true)"
[ -n "$REPO" ] || die "cannot resolve repository (run inside the repo with gh authenticated)"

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
  [ -z "$scopes" ] && return 0
  case "$scopes" in *project*) return 0 ;; *) return 1 ;; esac
}

ensure_project() {
  if ! has_project_scope; then
    log "PROJECT_SCOPE_MISSING — run: gh auth refresh -h github.com -s project,read:org"
    return 3
  fi
  local pid="" num=""
  if [ -f "$PROJECT_FILE" ]; then
    pid="$("$JQ" -r '.id // empty' "$PROJECT_FILE")"
    num="$("$JQ" -r '.number // empty' "$PROJECT_FILE")"
  fi
  if [ -z "$pid" ]; then
    local viewer created
    viewer="$("$GH" api graphql -f query='query{viewer{id login}}' --jq '.data.viewer.id' 2>/dev/null)"
    [ -n "$viewer" ] || { log "cannot resolve viewer id"; return 1; }
    created="$("$GH" api graphql \
      -f query='mutation($o:ID!,$t:String!){createProjectV2(input:{ownerId:$o,title:$t}){projectV2{id number}}}' \
      -f o="$viewer" -f t="SAMS Delivery" 2>&1)" || { log "project create failed: $created"; return 1; }
    pid="$(echo "$created" | "$JQ" -r '.data.createProjectV2.projectV2.id')"
    num="$(echo "$created" | "$JQ" -r '.data.createProjectV2.projectV2.number')"
    printf '{"id":"%s","number":"%s","title":"SAMS Delivery"}\n' "$pid" "$num" > "$PROJECT_FILE"
    local repoid
    repoid="$("$GH" api "repos/$REPO" --jq .node_id 2>/dev/null)"
    if [ -n "$repoid" ]; then
      "$GH" api graphql \
        -f query='mutation($p:ID!,$r:ID!){linkProjectV2ToRepository(input:{projectId:$p,repositoryId:$r}){repository{id}}}' \
        -f p="$pid" -f r="$repoid" >/dev/null 2>&1 \
        && log "project linked to $REPO" || log "project link failed (link it in the UI)"
    fi
  fi
  echo "project: $pid ($num)" >&2
  echo "$pid"
}

add_to_project() {
  local issue="$1" pid content
  pid="$(project_meta | "$JQ" -r '.id // empty' 2>/dev/null)"
  if [ -z "$pid" ]; then
    log "PROJECT_SCOPE_MISSING — issue #$issue not added to the board"
    return 3
  fi
  content="$("$GH" api "repos/$REPO/issues/$issue" --jq .node_id 2>/dev/null)"
  [ -n "$content" ] || return 1
  "$GH" api graphql \
    -f query='mutation($p:ID!,$c:ID!){addProjectV2ItemById(input:{projectId:$p,contentId:$c}){item{id}}}' \
    -f p="$pid" -f c="$content" >/dev/null 2>&1 \
    && log "project: added #$issue" || log "project: add #$issue failed"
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

  # de-duplicate on a stable marker before creating anything
  if [ -n "$key" ]; then
    local existing
    existing="$("$GH" issue list --repo "$REPO" --state all --search "automation-key:$key in:body" \
      --json number --jq '.[0].number // empty' 2>/dev/null)"
    if [ -n "$existing" ]; then
      log "issue already exists: #$existing (key $key)"
      echo "$existing"
      return 0
    fi
  fi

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
  echo "$num"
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
  ahead="$("$GIT" -C "$WT" rev-list --count origin/master..HEAD 2>/dev/null || echo 0)"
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
    echo "$existing"
    return 0
  fi

  err="$(mktemp)"
  url="$("$GH" pr create --repo "$REPO" --base master --head automation/daily --title "$title" --body-file "$body" 2>"$err")" \
    || { log "pr create failed: $(cat "$err")"; rm -f "$err"; exit 1; }
  rm -f "$err"
  num="$(echo "$url" | sed 's#.*/##')"
  log "created PR #$num $url"
  echo "$num"
}

case "${1:-}" in
  labels) sync_labels ;;
  milestone) ensure_milestone | tail -1 ;;
  project) ensure_project ;;
  add-to-project) shift; add_to_project "$@" ;;
  issue) shift; cmd_issue "$@" ;;
  pr) shift; cmd_pr "$@" ;;
  repo) echo "$REPO" ;;
  *) echo "usage: github-sync.sh {labels|milestone|project|add-to-project <n>|issue ...|pr ...|repo}" >&2; exit 1 ;;
esac
