set -euo pipefail
out="$RUNNER_TEMP/photo-proof/$PHASE"
mkdir -p "$out"
exec >"$out/stage.log" 2>&1

# Between browser sessions restore only the five known overlays. An accidental
# change anywhere else in the working dist must fail the original inventory.
if [[ "$PHASE" != before ]]; then
  for scene in city-park potting-workbench community-garden greenhouse-interior tomato-plant; do
    cp "../frozen-source/public/data/scenes/$scene.json" "dist/client/data/scenes/$scene.json"
  done
fi
python ../.github/check-product-inventory.py "$FROZEN" "$INVENTORY"
for scene in city-park potting-workbench; do
  cp "../reference/public/data/scenes/$scene.json" "dist/client/data/scenes/$scene.json"
done
scene_root=.
if [[ "$PHASE" == before ]]; then scene_root=../reference; fi
for scene in community-garden greenhouse-interior tomato-plant; do
  cp "$scene_root/public/data/scenes/$scene.json" "dist/client/data/scenes/$scene.json"
done

export PLAYWRIGHT_JSON_OUTPUT_NAME="$out/report.json"
spec=tests/e2e/park-workbench-photo-reading.spec.ts
selection='community-garden|greenhouse-interior|tomato-plant'
devices=(--project=chromium --project=mobile-chromium)
if [[ "$PHASE" == before ]]; then
  # Run the candidate's original navigation and fixed photo points on the old
  # data. The observer collects both real readings before reporting a failure.
  cp ../.github/garden-before-reader.ts tests/e2e/garden-before-reader.ts
  sed 's@import { photoReader } from "./photo-journey";@import { photoReader } from "./garden-before-reader";@' \
    "$spec" > tests/e2e/garden-before.spec.ts
  spec=tests/e2e/garden-before.spec.ts
elif [[ "$PHASE" == return ]]; then
  spec=tests/e2e/label-zoom-retention.spec.ts
  selection='returning to the garden overview'
  devices=(--project=chromium)
fi

status=0
./node_modules/.bin/playwright test "$spec" --grep "$selection" --config=park-workbench.config.ts \
  "${devices[@]}" --workers=1 --retries=0 --reporter=json --output="$out/test-results" || status=$?
python ../.github/garden-route-proof.py results "$PHASE" "$status"
