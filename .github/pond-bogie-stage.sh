#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=.github/pond-bogie-evidence.sh
source ../.github/pond-bogie-evidence.sh
out="$proof/$PHASE"
mkdir -p "$out"
trap 'printf "%s\n" "$?" >"$out/stage.exit"' EXIT
exec >"$out/stage.log" 2>&1

# Restore the only two allowed overlays before checking the entire frozen inventory.
for scene in pond-edge rail-bogie; do
  cp "../reference/public/data/scenes/$scene.json" "dist/client/data/scenes/$scene.json"
done
record_exit "$PHASE/inventory" python ../.github/check-product-inventory.py "$FROZEN" "$INVENTORY"
if [[ "$PHASE" != before ]]; then
  for scene in pond-edge rail-bogie; do
    cp "public/data/scenes/$scene.json" "dist/client/data/scenes/$scene.json"
  done
fi

cp ../.github/park-workbench.config.ts park-workbench.config.ts
export PLAYWRIGHT_JSON_OUTPUT_NAME="$out/report.json"
projects=(--project=chromium --project=mobile-chromium)
specs=(tests/e2e/park-workbench-photo-reading.spec.ts)
selection='pond-edge reads the photographed|rail-bogie reads the photographed'
case "$PHASE" in
  before)
    cp ../.github/garden-before-reader.ts tests/e2e/garden-before-reader.ts
    sed 's@import { photoReader } from "./photo-journey";@import { photoReader } from "./garden-before-reader";@' \
      "${specs[0]}" > tests/e2e/pond-bogie-before.spec.ts
    specs=(tests/e2e/pond-bogie-before.spec.ts)
    ;;
  after) ;;
  atlas-park)
    specs=(tests/e2e/atlas-overview.spec.ts tests/e2e/world.spec.ts)
    selection='the atlas photograph survives an apartment round trip|city park exposes its expanded'
    ;;
  lexical)
    projects=(--project=performance)
    specs=(tests/perf/world-performance.spec.ts)
    selection='the lexical world searches 44 shards'
    ;;
  *) exit 2 ;;
esac

status=0
record_exit "$PHASE/browser" ./node_modules/.bin/playwright test "${specs[@]}" --grep "$selection" \
  --config=park-workbench.config.ts "${projects[@]}" --workers=1 --retries=0 --reporter=json \
  --output="$out/test-results" || status=$?
if [[ "$PHASE" == lexical && -f artifacts/perf/semantic-summary.json ]]; then
  cp artifacts/perf/semantic-summary.json "$out/"
fi
record_exit "$PHASE/verdict" python ../.github/pond-bogie-proof.py results "$PHASE" "$status"
