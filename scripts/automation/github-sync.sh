#!/usr/bin/env bash
# GitHub operations for the nightly pipeline (idempotent).
# Requires the `gh` CLI authenticated (see docs/AUTOMATION/WORKFLOW.md).
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WT="$(cd "$SCRIPT_DIR/../.." && pwd)"
GH="${GH_BIN:-$HOME/.local/bin/gh}"
[ -x "$GH" ] || GH="$(command -v gh || true)"
STATE_DIR="$WT/.automation"
PROJECT_FILE="$STATE_DIR/project.json"
mkdir -p "$STATE_DIR"

die() { echo "github-sync: $*" >&2; exit 1; }
[ -n "$GH" ] && [ -x "$GH" ] || die "gh CLI not found"

REPO="$("$GH" repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null || true)"
[ -n "$REPO" ] || die "cannot resolve repository (run inside the repo with gh authenticated)"

gh_ok() { "$GH" "$@" >/dev/null 2>&1; }

# ---------------------------------------------------------------- labels
sync_labels() {
  while IFS='|' read -r name color desc; do
    [ -z "$name" ] && continue
    "$GH" label create "$name" --repo "$REPO" --color "$color" --description "$desc" --force >/dev/null 2>&1 \
      || echo "label: skipped $name"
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
  echo "labels: synced"
}

# ------------------------------------------------------------ milestone
current_sprint() {
  node -e '
    const now = new Date();
    const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((t - yearStart) / 86400000) + 1) / 7);
    const due = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 4));
    due.setUTCDate(due.getUTCDate() - 4 + (7 - (due.getUTCDay() || 7)) + 4);
    const sunday = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + (7 - day)));
    const dueOn = new Date(Date.UTC(sunday.getUTCFullYear(), sunday.getUTCMonth(), sunday.getUTCDate(), 20, 59, 0));
    console.log(`${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}|${dueOn.toISOString().replace(/\.\d+Z$/, "Z")}`);
  '
}

ensure_milestone() {
  local pair title due existing
  pair="$(current_sprint)"
  title="Sprint ${pair%%|*}"
  due="${pair##*|}"
  existing="$("$GH" api "repos/$REPO/milestones?state=all&per_page=100" --jq ".[] | select(.title==\"$title\") | .number" 2>/dev/null | head -1)"
  if [ -n "$existing" ]; then
    echo "$title"
    return 0
  fi
  "$GH" api "repos/$REPO/milestones" -f title="$title" -f state=open -f due_on="$due" --jq '.title' 2>/dev/null || echo "$title"
}

# --------------------------------------------------------------- project
project_meta() { [ -f "$PROJECT_FILE" ] && cat "$PROJECT_FILE" || echo ''; }

has_project_scope() {
  local scopes
  scopes="$("$GH" api user -i 2>/dev/null | tr -d '\r' | grep -i '^x-oauth-scopes:' || true)"
  if [ -z "$scopes" ]; then
    return 0   # fine-grained token: no scope header, try anyway
  fi
  case "$scopes" in
    *project*) return 0 ;;
    *) return 1 ;;
  esac
}

ensure_project() {
  if ! has_project_scope; then
    echo "project: SKIPPED (token missing 'project' scope — run: gh auth refresh -s project)" >&2
    return 3
  fi
  local pid="" num=""
  if [ -f "$PROJECT_FILE" ]; then
    pid="$(jq -r '.id // empty' "$PROJECT_FILE")"
    num="$(jq -r '.number // empty' "$PROJECT_FILE")"
  fi
  if [ -z "$pid" ]; then
    local viewer
    viewer="$("$GH" api graphql -f query='query{viewer{id login}}' --jq '.data.viewer.id' 2>/dev/null)"
    [ -n "$viewer" ] || { echo "project: cannot resolve viewer id" >&2; return 1; }
    local created
    created="$("$GH" api graphql \
      -f query='mutation($o:ID!,$t:String!){createProjectV2(input:{ownerId:$o,title:$t}){projectV2{id number}}}' \
      -f o="$viewer" -f t="SAMS Delivery" 2>/dev/null)" || { echo "project: create failed" >&2; return 1; }
    pid="$(echo "$created" | jq -r '.data.createProjectV2.projectV2.id')"
    num="$(echo "$created" | jq -r '.data.createProjectV2.projectV2.number')"
    printf '{"id":"%s","number":"%s","title":"SAMS Delivery"}\n' "$pid" "$num" > "$PROJECT_FILE"
    local repoid
    repoid="$("$GH" api "repos/$REPO" --jq .node_id 2>/dev/null)"
    if [ -n "$repoid" ]; then
      "$GH" api graphql \
        -f query='mutation($p:ID!,$r:ID!){linkProjectV2ToRepository(input:{projectId:$p,repositoryId:$r}){repository{id}}}' \
        -f p="$pid" -f r="$repoid" >/dev/null 2>&1 \
        && echo "project: linked to $REPO" || echo "project: link to repo failed (link manually in the UI)" >&2
    fi
  fi
  echo "project: $pid ($num)"
}

add_to_project() {
  local issue="$1" pid content
  pid="$(project_meta | jq -r '.id // empty' 2>/dev/null)"
  [ -z "$pid" ] && { echo "project: not configured, skipping issue #$issue" >&2; return 3; }
  content="$("$GH" api "repos/$REPO/issues/$issue" --jq .node_id 2>/dev/null)"
  [ -z "$content" ] && return 1
  "$GH" api graphql \
    -f query='mutation($p:ID!,$c:ID!){addProjectV2ItemById(input:{projectId:$p,contentId:$c}){item{id}}}' \
    -f p="$pid" -f c="$content" >/dev/null 2>&1 \
    && echo "project: added #$issue" || echo "project: add #$issue failed" >&2
}

# ----------------------------------------------------------------- issue
cmd_issue() {
  local title="" body="" labels="" milestone="" agent="" area="" priority="" type="type:feature"
  while [ $# -gt 0 ]; do
    case "$1" in
      --title) title="$2"; shift 2 ;;
      --body-file) body="$2"; shift 2 ;;
      --labels) labels="$2"; shift 2 ;;
      --milestone) milestone="$2"; shift 2 ;;
      --agent) agent="$2"; shift 2 ;;
      --area) area="$2"; shift 2 ;;
      --priority) priority="$2"; shift 2 ;;
      --type) type="$2"; shift 2 ;;
      *) shift ;;
    esac
  done
  [ -n "$title" ] || die "issue: --title required"
  [ -n "$body" ] || body="/dev/null"
  [ -n "$milestone" ] || milestone="$(ensure_milestone | tail -1)"

  local all="$labels"
  for l in "$priority" "$area" "$type" "$agent"; do
    [ -n "$l" ] && all="$all,$l"
  done
  all="$(echo "$all" | sed 's/^,//; s/,,*/,/g; s/,$//')"

  local args
  args=(issue create --repo "$REPO" --title "$title" --body-file "$body")
  [ -n "$milestone" ] && args+=(--milestone "$milestone")
  IFS=','; for l in $all; do args+=(--label "$l"); done; unset IFS

  local url num
  url="$("$GH" "${args[@]}" 2>/dev/null)" || die "issue: create failed"
  num="$(echo "$url" | sed 's#.*/##')"
  echo "issue: #$num $url"
  echo "$num"
  add_to_project "$num" || true
}

# -------------------------------------------------------------------- pr
cmd_pr() {
  local title="" body=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --title) title="$2"; shift 2 ;;
      --body-file) body="$2"; shift 2 ;;
      *) shift ;;
    esac
  done
  [ -n "$title" ] || title="Nightly $(date +%F)"
  [ -n "$body" ] || body="/dev/null"
  local existing
  existing="$("$GH" pr list --repo "$REPO" --head automation/daily --state open --json number --jq '.[0].number // empty' 2>/dev/null)"
  if [ -n "$existing" ]; then
    "$GH" pr edit "$existing" --repo "$REPO" --title "$title" --body-file "$body" >/dev/null 2>&1 \
      && echo "pr: updated #$existing" || die "pr: update failed"
    echo "$existing"
    return 0
  fi
  local url num
  url="$("$GH" pr create --repo "$REPO" --base master --head automation/daily --title "$title" --body-file "$body" 2>/dev/null)" \
    || die "pr: create failed (branch pushed?)"
  num="$(echo "$url" | sed 's#.*/##')"
  echo "pr: created #$num $url"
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
  *) echo "usage: github-sync.sh {labels|milestone|project|add-to-project <n>|issue ...|pr ...|repo}"; exit 1 ;;
esac
