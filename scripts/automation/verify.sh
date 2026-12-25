#!/usr/bin/env bash
# Single verification gate: typecheck + unit/contract/integration tests + production build.
set -u
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WT="$(cd "$SCRIPT_DIR/../.." && pwd)"
LOG_DIR="$WT/.automation/logs"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/verify-$(date +%Y%m%d-%H%M%S).log"
cd "$WT" || exit 1

run() {
  echo "=== $* ===" | tee -a "$LOG"
  "$@" >>"$LOG" 2>&1
  local code=$?
  if [ $code -ne 0 ]; then
    echo "FAIL: $*" | tee -a "$LOG"
    tail -30 "$LOG"
    exit 1
  fi
  echo "ok: $*"
}

run npm run typecheck
run npm run test:run

# #20: pgTAP is a required pre-release step whenever a database URL is
# configured. Cloud credentials are never stored in CI, so runs without
# DIRECT_URL/DATABASE_URL skip with an explicit notice; any run that has them
# (including release on a machine with a direct connection) must pass pgTAP.
if [ -n "${DIRECT_URL:-}" ] || [ -n "${DATABASE_URL:-}" ] || \
   grep -Eq '^(DIRECT_URL|DATABASE_URL)=[^[:space:]]+' "$WT/.env.local" 2>/dev/null; then
  run npm run test:db
else
  echo "skip: npm run test:db (DIRECT_URL/DATABASE_URL not configured; required pre-release when DB is reachable)" | tee -a "$LOG"
fi

if [ -d "$WT/openspec" ]; then
  run npx openspec validate --all --strict
fi
run npm run build

echo "VERIFY GREEN ($LOG)"
