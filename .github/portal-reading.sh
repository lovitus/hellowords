#!/usr/bin/env bash
set -euo pipefail
phase="$1"
case "$phase" in
  before) archive=../old-package; expected=1 ;;
  after) archive=../new-package; expected=0 ;;
  *) exit 2 ;;
esac
out="$RUNNER_TEMP/readings/$phase"
mkdir -p "$out"
test ! -e dist
mv "$archive/dist" dist
trap 'mv dist "$archive/dist"' EXIT
export PLAYWRIGHT_JSON_OUTPUT_NAME="$out/report.json"
code=0
./node_modules/.bin/playwright test tests/e2e/hosted-portal-reading.spec.ts \
  --project=chromium --project=mobile-chromium --workers=1 --retries=0 --reporter=json \
  --output="$out/test-results" > "$RUNNER_TEMP/portal-$phase.log" 2>&1 || code=$?
printf '%s\n' "$code" > "$out/exit"
test "$code" = "$expected"
