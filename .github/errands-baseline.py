import json
import os
from pathlib import Path
import re

root = Path(os.environ["RUNNER_TEMP"])
report = json.loads((root / "evidence/browser.json").read_bytes())
expected = {"the parent photograph offers the Home laundry entrance", "the parent photograph offers the Grocery bagging counter entrance",
            "the HelloWords home link returns to the world map"}
observed = {name: set() for name in ("chromium", "mobile-chromium")}
assert report["status"] == "failed" and not report["globalErrors"]
assert len(report["planned"]) == len(report["cases"]) == 6
for i, case in enumerate(report["cases"], 1):
    assert case["file"] == "everyday-errands.spec.ts" and case["status"] == "failed" and case["retry"] == 0
    folder = root / "readings" / f"{i}-{case['device']}"
    error, = json.loads((folder / "errors.json").read_bytes())
    lines = re.sub(r"\x1b\[[0-9;]*m", "", error["message"]).splitlines()
    reason = lines[0].removeprefix("Error: ")
    assert reason in expected, reason
    observed[case["device"]].add(reason)
assert all(errors == expected for errors in observed.values())
(root / "evidence/errands-baseline.json").write_text(json.dumps({k: sorted(v) for k, v in observed.items()}))
