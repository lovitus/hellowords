"""Verify the original atlas first paint and the original bedroom reading."""
import json
import math
import os
from pathlib import Path


temp = Path(os.environ["RUNNER_TEMP"])
report = json.loads((temp / "evidence/browser.json").read_bytes())
cases = report["cases"]
assert report["status"] == "failed" and report["globalErrors"] == 0
assert sorted(report["planned"]) == sorted(case["id"] for case in cases)
assert all(case["device"] == "chromium" and case["retry"] == 0 for case in cases)
assert {case["file"] for case in cases} == {"atlas-overview.spec.ts", "bedroom-photo-reading.spec.ts"}


def failure_observation(file, message, data, screenshot):
    case, = [entry for entry in cases if entry["file"] == file]
    assert case["status"] == "failed", (file, case["status"])
    directory = temp / "readings" / f"{cases.index(case) + 1}-chromium"
    error, = json.loads((directory / "errors.json").read_bytes())
    assert message in error["message"], file
    image_file, = directory.glob(f"*-{screenshot}.png")
    assert image_file.stat().st_size > 512 and image_file.read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
    observation, = directory.glob(f"*-{data}.json")
    return json.loads(observation.read_bytes())


first = failure_observation("atlas-overview.spec.ts",
                            "desktop atlas overview decodes fewer pixels than the full base photograph",
                            "atlas-first", "atlas-first")
base = json.loads(Path("public/data/scenes/world-map.json").read_bytes())["assets"]["base"]
assert first["src"] == base["src"] and first["src"] in first["fullRequests"]
assert first["decoded"] == [base["width"], base["height"]] == [2604, 989]
assert first["visible"] and 0 < first["rect"]["width"] < base["width"] and first["dpr"] == 1
clock = failure_observation("bedroom-photo-reading.spec.ts", "the photographed alarm clock opens its own card",
                            "bedroom-clock-result", "bedroom-clock")
assert (clock["scene"], clock["photo"], clock["x"], clock["y"]) == ("bedroom", "/scenes/bedroom-premium-v2.jpg", 787, 484)
assert clock["point"]["visible"] and all(math.isfinite(clock["point"][key]) for key in ("x", "y"))
assert clock["word"] != "alarm clock" and (clock["word"] is None or isinstance(clock["word"], str))
receipt = {"source": os.environ["ATLAS_BEFORE"], "candidate": os.environ["PRODUCT"],
           "observedSource": first["src"], "decoded": first["decoded"], "renderWidth": first["rect"]["width"],
           "bedroomClock": {"x": clock["x"], "y": clock["y"], "word": clock["word"], "meaning": clock["meaning"]}}
(temp / "evidence/atlas-before.json").write_text(json.dumps(receipt) + "\n")
