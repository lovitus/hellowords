"""Certify this one photo journey from the browser's own observations and private screenshots."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys


variant, code = sys.argv[1:]
assert variant in {"before", "after"}
root = Path(os.environ["RUNNER_TEMP"])
before = variant == "before"
expected = "failed" if before else "passed"
report = json.loads((root / "evidence/browser.json").read_bytes())
case, = report["cases"]
assert report["status"] == case["status"] == expected and report["globalErrors"] == 0
assert report["planned"] == [case["id"]] and case["device"] == "chromium" and case["retry"] == 0
assert case["file"] == "hosted-transit-reading.spec.ts" and case["target"] and int(code) == (1 if before else 0)
files = root / "readings/1-chromium"


def attachment(name, extension):
    path, = files.glob(f"*-{name}.{extension}")
    return path.read_bytes()


def data(name):
    return json.loads(attachment(name, "json"))


def screenshot(name):
    image = attachment(name, "png")
    assert len(image) > 24 and image[:8] == b"\x89PNG\r\n\x1a\n"
    return hashlib.sha256(image).hexdigest()


word = "elevator floor indicator"
photo_hash = "0404f4a4fcfef1cba37b54231530085b708e498b1e21dd94e5585477f68652f9"
query = data("transit-query")
assert (query["scene"], query["photo"], query["sha256"], query["query"]) == (
    "transit-hub", "/scenes/transit-hub-premium-v2.jpg", photo_hash, word)
assert query["exactMatches"] == int(not before) and query["empty"] == before
screens = {"query": screenshot("transit-query-view")}
summary = {"variant": variant, "source": os.environ["BASELINE" if before else "PRODUCT"],
           "spec": hashlib.sha256(Path("tests/e2e/hosted-transit-reading.spec.ts").read_bytes()).hexdigest(),
           "photo": photo_hash, "query": query["query"], "matches": query["exactMatches"], "exit": int(code)}
if before:
    error, = json.loads((files / "errors.json").read_bytes())
    title = re.sub(r"\x1b\[[0-9;]*m", "", error["message"]).splitlines()[0].removeprefix("Error: ")
    assert title == "the transit index offers the photographed elevator floor indicator" and query["summary"].strip() == "0 个匹配"
    summary["confirmedMissing"] = True
else:
    prefix = word.replace(" ", "-")
    geometry = data(prefix + "-geometry")
    assert geometry["word"] == word and geometry["sha256"] == photo_hash and geometry["visible"] and geometry["inside"]
    assert 673 <= geometry["x"] < 693 and 458 <= geometry["y"] < 463
    assert data("transit-return") == {"scene": "city-street", "photo": "/scenes/city-street-bright-v4.jpg", "state": "idle"}
    for role, name in (("placement", prefix + "-view"), ("card", prefix + "-painted-card"), ("street", "transit-return-view")):
        screens[role] = screenshot(name)
    summary.update({"point": [geometry["x"], geometry["y"]], "card": True, "returned": "city-street"})
summary["screens"] = screens
(root / "evidence/transit.json").write_text(json.dumps(summary) + "\n")
