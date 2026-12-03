import json
import os
from pathlib import Path

work = Path(os.environ["RUNNER_TEMP"])
report = json.loads((work / "evidence/browser.json").read_bytes())
assert report["globalErrors"] == 0 and report["status"] == "failed"
cases = report["cases"]
assert {case["device"] for case in cases} == {"chromium", "mobile-chromium"} and len(cases) == 2
for index, case in enumerate(cases, 1):
    assert case["status"] == "failed" and case["file"] == "scene-directory.spec.ts" and case["retry"] == 0
    folder = work / "readings" / f"{index}-{case['device']}"
    errors = json.loads((folder / "errors.json").read_bytes())
    assert len(errors) == 1 and "the detailed minimap starts folded on the world photograph" in errors[0]["message"]
    screenshot, = folder.glob("*-folded-entry.png")
    assert screenshot.stat().st_size > 1000
