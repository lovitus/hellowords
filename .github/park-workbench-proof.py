"""Prove that the same build produces a specific failed or successful photo reading."""

import base64
import hashlib
import json
import math
import os
from pathlib import Path
import re
import struct
import subprocess
import sys


BASELINE = os.environ["BASELINE"]
PRODUCT = os.environ["PRODUCT"]
OUT = Path(os.environ["RUNNER_TEMP"]) / "photo-proof"
SPEC = "tests/e2e/park-workbench-photo-reading.spec.ts"
DEVICES = ("chromium", "mobile-chromium")
SCENES = {
    "city-park": {
        "attachment": "park", "xy": [242, 498], "object": ["swing seat", "秋千座椅"],
        "index": ["swing hook", "秋千挂钩"], "photo": "/scenes/city-park-bright-v2.jpg",
        "oldDigest": "5ca24071b23e9c7937c0de770fa0ff0ed718287454cf9c00dc5250d8cdcd8d7d",
    },
    "potting-workbench": {
        "attachment": "bench", "xy": [1073, 477], "object": ["spray nozzle", "喷水枪头"],
        "index": ["seed leaves", "子叶"], "photo": "/scenes/potting-workbench-premium-v1.jpg",
        "oldDigest": "614d46dd42ac702d4333fff88f769cbe049d469f8d0c5d5676b978f7668a024f",
    },
}


def git(root, *args):
    return subprocess.check_output(["git", "-C", root, *args])


def tree(root):
    files = {}
    for line in git(root, "ls-tree", "-rz", "HEAD").split(b"\0"):
        if line:
            mode_type_hash, name = line.split(b"\t", 1)
            files[name.decode()] = mode_type_hash
    return files


def check_sources():
    assert git("../reference", "rev-parse", "HEAD").decode().strip() == BASELINE
    assert git(".", "rev-parse", "HEAD").decode().strip() == PRODUCT
    old, new = tree("../reference"), tree(".")
    changes = {name for name in old.keys() | new.keys() if old.get(name) != new.get(name)}
    scene_files = {f"public/data/scenes/{scene}.json" for scene in SCENES}
    bookkeeping = {
        "postponed-tasks.md", "scripts/add-focused-detail-vocabulary.mjs",
        "scripts/data/model-anchor-reviews.json", "scripts/validate-scenes.ts",
        "tests/domain/worldContent.test.ts", SPEC,
    }
    assert changes <= scene_files | bookkeeping, f"Additional changes: {sorted(changes - scene_files - bookkeeping)}"
    assert scene_files | {SPEC} <= changes, "The two revised scenes and the journey must be in this candidate"
    for scene, contract in SCENES.items():
        name = f"public/data/scenes/{scene}.json"
        old_bytes = git("../reference", "show", "HEAD:" + name)
        assert hashlib.sha256(old_bytes).hexdigest() == contract["oldDigest"]
        assert (Path("dist/client/data/scenes") / (scene + ".json")).read_bytes() == old_bytes
        assert Path(name).read_bytes() == git(".", "show", "HEAD:" + name)
    print(json.dumps({"candidate": PRODUCT, "baseline": BASELINE, "changedFiles": sorted(changes)}))


def specs(suite):
    yield from suite.get("specs", [])
    for child in suite.get("suites", []):
        yield from specs(child)


def attachment(result, name, mime, folder):
    matches = [entry for entry in result["attachments"] if entry["name"] == name and entry["contentType"] == mime]
    assert len(matches) == 1, f"Missing or duplicate {name}"
    entry = matches[0]
    if "body" in entry:
        return base64.b64decode(entry["body"], validate=True)
    original = Path(entry["path"])
    assert ".." not in original.parts
    root = (folder / "test-results").resolve()
    if original.is_absolute():
        # Reports retain the hosted absolute path even after the authenticated archive is restored.
        marker = ("photo-proof", folder.name, "test-results")
        start, = [i + len(marker) for i in range(len(original.parts)) if original.parts[i:i + len(marker)] == marker]
        relative = Path(*original.parts[start:])
    else:
        relative = original.relative_to("test-results")
    path = (root / relative).resolve()
    assert root.is_relative_to(folder.resolve()) and path.is_relative_to(root), f"Unexpected attachment location for {name}"
    return path.read_bytes()


def reading(result, name, scene, folder):
    data = json.loads(attachment(result, name + "-result", "application/json", folder))
    png = attachment(result, name, "image/png", folder)
    assert png.startswith(b"\x89PNG\r\n\x1a\n") and len(png) > 512, f"Missing screenshot for {name}"
    assert data["scene"] == scene and data["photo"] == SCENES[scene]["photo"], f"Wrong scene or image for {name}"
    assert isinstance(data["scale"], (float, int)) and data["scale"] > 0
    return data


def check_old_mobile_index(test, result, folder):
    assert result["status"] == "timedOut" and test["status"] == "unexpected"
    timeout = f"Test timeout of {test['timeout']}ms exceeded."
    timeout_error, tap_error = [re.sub(r"\x1b\[[0-9;]*m", "", error["message"]) for error in result["errors"]]
    assert timeout_error == timeout
    locator = "getByTestId('scene-word-index').getByRole('button', { name: 'seed leaves，子叶，图中未标注', exact: true })"
    assert tap_error.split("\n\n", 1)[0].splitlines() == [
        "Error: locator.tap: " + timeout, "Call log:", "  - waiting for " + locator,
    ], "A different locator or timeout caused the failure"

    png = attachment(result, "screenshot", "image/png", folder)
    object_png = attachment(result, "bench-object", "image/png", folder)
    assert png.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR") and png.endswith(b"IEND\xaeB`\x82")
    width, height = struct.unpack(">II", png[16:24])
    assert 0 < width < height and png[16:24] == object_png[16:24] and png != object_png

    context = attachment(result, "error-context", "text/markdown", folder)
    snapshot, = re.findall(r"^# Page snapshot\n\n```yaml\n(.*?)^```$", context.decode(), re.MULTILINE | re.DOTALL)
    rows = [re.sub(r" \[(?:ref=e\d+|cursor=pointer|active)\]", "", s) for s in snapshot.splitlines()]
    dialog, = [i for i, s in enumerate(rows) if s.strip() == '- dialog "搜索 Potting workbench 的场景词":']
    indent = len(rows[dialog]) - len(rows[dialog].lstrip())
    children = []
    for row in rows[dialog + 1:]:
        if row.strip() and len(row) - len(row.lstrip()) <= indent:
            break
        children.append(row.strip())
    search, = [i for i, s in enumerate(children) if s == '- searchbox "搜索当前场景的英文单词或中文释义": seed leaves']
    assert children[search + 1:] == [
        '- button "seed leaves，子叶":', "- strong: seed leaves", "- generic: 子叶", "- paragraph: 1 个匹配",
    ], "The snapshot does not show exactly one marked seed leaves result"
    return {"symptom": "seed leaves remained marked", "errorContextSha256": hashlib.sha256(context).hexdigest(),
            "indexScreenshotSha256": hashlib.sha256(png).hexdigest()}


def check_results(phase, code, stdout=False):
    assert phase in {"before", "after"}
    before = phase == "before"
    assert code == (1 if before else 0), f"Unexpected exit {code} for {phase}"
    folder = OUT / phase
    report = json.loads((folder / "report.json").read_bytes())
    served = json.loads((folder / "served.json").read_bytes())
    assert served["revision"] == (BASELINE if before else PRODUCT)
    assert set(served["served"]) == set(SCENES)
    assert not report.get("errors"), "Global Playwright errors"
    titles = {
        f"{scene} reads the photographed {c['object'][0]} and keeps {c['index'][0]} in the index": scene
        for scene, c in SCENES.items()
    }
    outcomes = {}
    for spec in specs(report):
        assert Path(spec["file"]).name == Path(SPEC).name, f"Unexpected spec file {spec['file']}"
        scene = titles[spec["title"]]
        c = SCENES[scene]
        for test in spec["tests"]:
            device = test["projectName"]
            key = (scene, device)
            assert device in DEVICES and key not in outcomes
            assert test["expectedStatus"] == "passed" and len(test["results"]) == 1
            result = test["results"][0]
            assert result["retry"] == 0
            value = reading(result, c["attachment"] + "-object", scene, folder)
            assert [value["x"], value["y"]] == c["xy"] and value["point"]["visible"] is True
            assert all(math.isfinite(value["point"][k]) for k in ("x", "y")) and value["hitTarget"] is None
            observed = [value["word"], value["meaning"]]
            symptom = {}
            if before:
                if key == ("potting-workbench", "mobile-chromium") and observed == c["object"]:
                    symptom = check_old_mobile_index(test, result, folder)
                else:
                    assert result["status"] == "failed" and test["status"] == "unexpected"
                    assert len(result["errors"]) == 1
                    expected_error = f"the photographed {c['object'][0]} opens its own card"
                    assert expected_error in result["errors"][0]["message"], "Failure occurred outside the expected photo assertion"
                    assert observed[0] != c["object"][0], "Original product returned the correct word"
                    assert observed == [None, None] or all(isinstance(v, str) and v.strip() for v in observed)
            else:
                assert result["status"] == "passed" and test["status"] == "expected" and not result["errors"]
                assert observed == c["object"]
                index = reading(result, c["attachment"] + "-index", scene, folder)
                assert [index["word"], index["meaning"]] == c["index"]
                assert index["markerCount"] == 0 and index["before"] and index["before"] == index["after"]
            outcomes[key] = {"device": device, "scene": scene, "point": c["xy"], "card": observed, **symptom}
    assert set(outcomes) == {(scene, device) for scene in SCENES for device in DEVICES}
    verdict = json.dumps({
        "phase": phase, "revision": served["revision"], "accepted": True, "trials": list(outcomes.values()),
    }, ensure_ascii=False, indent=2)
    if stdout:
        print(verdict)
    else:
        (folder / "verdict.json").write_text(verdict + "\n")


if __name__ == "__main__":
    if sys.argv[1] == "sources":
        check_sources()
    elif sys.argv[1] == "results":
        if sys.argv[4:] not in ([], ["--stdout"]):
            raise SystemExit("Expected results PHASE EXIT_CODE [--stdout]")
        check_results(sys.argv[2], int(sys.argv[3]), stdout=sys.argv[4:] == ["--stdout"])
    else:
        raise SystemExit("Expected sources or results")
