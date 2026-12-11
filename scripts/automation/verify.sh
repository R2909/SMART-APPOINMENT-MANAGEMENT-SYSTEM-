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
if [ -d "$WT/openspec" ]; then
  run npx openspec validate --all --strict
fi
run npm run build

echo "VERIFY GREEN ($LOG)"
