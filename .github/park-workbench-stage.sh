set -euo pipefail
out="$RUNNER_TEMP/photo-proof/$PHASE"
mkdir -p "$out"
exec >"$out/stage.log" 2>&1

# Browser startup uses the archived production server through the product's regular Playwright config.
python ../.github/check-product-inventory.py "$BASELINE" "$INVENTORY"
if [[ "$PHASE" == after ]]; then
  for scene in city-park potting-workbench; do
    cp "public/data/scenes/$scene.json" "dist/client/data/scenes/$scene.json"
  done
fi
export PLAYWRIGHT_JSON_OUTPUT_NAME="$out/report.json"
status=0
./node_modules/.bin/playwright test tests/e2e/park-workbench-photo-reading.spec.ts \
  --config=park-workbench.config.ts --project=chromium --project=mobile-chromium \
  --workers=1 --retries=0 --reporter=json --output="$out/test-results" || status=$?
python ../.github/park-workbench-proof.py results "$PHASE" "$status"
