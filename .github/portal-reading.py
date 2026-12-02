"""Check source identity, real browser readings and overlays without rebuilding the baseline."""
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys


temp = Path(os.environ["RUNNER_TEMP"])
devices = {"chromium", "mobile-chromium"}


def git(cwd, *args):
    return subprocess.check_output(["git", "-C", cwd, *args])


def sources():
    baseline, frozen, candidate = (os.environ[k] for k in ("BASELINE", "FROZEN", "EXPECTED_PRODUCT"))
    assert os.environ["PRODUCT"] == candidate == git("product", "rev-parse", "HEAD").decode().strip()
    assert baseline == git("old-source", "rev-parse", "HEAD").decode().strip()
    changed = git("old-source", "diff", "--name-only", frozen, baseline).decode().splitlines()
    assert set(changed) == {
        "public/data/scenes/rail-bogie.json", "public/data/scenes/pond-edge.json",
        "postponed-tasks.md", "scripts/data/model-anchor-reviews.json",
        "scripts/validate-scenes.ts", "tests/domain/worldContent.test.ts",
        "tests/e2e/atlas-overview.spec.ts", "tests/e2e/world.spec.ts", "tests/e2e/park-workbench-photo-reading.spec.ts",
    }, changed
    for scene in ["world-map", "apartment", "bedroom", "wardrobe-interior"]:
        name = f"data/scenes/{scene}.json"
        old = git("old-source", "show", f"{baseline}:public/{name}")
        assert (Path("old-package/dist/client") / name).read_bytes() == old
        assert (Path("new-package/dist/client") / name).read_bytes() == old == (Path("product/public") / name).read_bytes()
    print(json.dumps({"candidate": candidate, "publishedSource": baseline, "reusedBuild": frozen, "archivedDelta": changed}))


def entries(suite):
    yield from suite.get("specs", [])
    for child in suite.get("suites", []):
        yield from entries(child)


def capture(result, name, mime):
    item, = [a for a in result["attachments"] if a["name"] == name and a["contentType"] == mime]
    data = base64.b64decode(item["body"], validate=True)
    if mime == "application/json":
        return json.loads(data)
    assert data.startswith(b"\x89PNG\r\n\x1a\n") and len(data) > 512


def phase_readings(phase):
    folder = temp / "readings" / phase
    old = phase == "before"
    assert int((folder / "exit").read_text()) == int(old)
    report = json.loads((folder / "report.json").read_bytes())
    assert not report["errors"]
    items = {}
    for spec in entries(report):
        assert spec["title"] == "the photographed entrance is legible and preserves the fitted apartment"
        for test in spec["tests"]:
            device = test["projectName"]
            assert device in devices - items.keys() and test["expectedStatus"] == "passed"
            result, = test["results"]
            assert result["retry"] == 0
            served = capture(result, "served", "application/json")
            assert all(hashlib.sha256((Path("old-package" if old else "new-package") / "dist/client" / path.lstrip("/"))
                                     .read_bytes()).hexdigest() == digest for path, digest in served.items())
            capture(result, "returned", "image/png")
            rows = {}
            for name in ["entrance", "apartment-fit", "apartment-minimum"]:
                capture(result, name, "image/png")
                rows[name] = capture(result, name, "application/json")
            if device == "mobile-chromium":
                for name in ["wardrobe-before-tap", "wardrobe-after-tap"]:
                    capture(result, name, "image/png")
                    rows[name] = capture(result, name, "application/json")
                observed = rows["wardrobe-after-tap"]
                assert observed["receiver"] == rows["wardrobe-before-tap"]["top"]
                assert ((observed == {"receiver": "entrance", "scene": "wardrobe-interior"}) or
                        (old and observed == {"receiver": "word", "scene": "bedroom"})), observed
            hint = rows["entrance"]["hint"]
            assert hint["text"] == "点击进入" and hint["font"] > 0
            if old:
                assert test["status"] == "unexpected" and result["status"] == "failed"
                err, = result["errors"]
                assert "readable click-to-enter hint" in err["message"] and hint["font"] < 13
            else:
                assert test["status"] == "expected" and result["status"] == "passed" and not result["errors"]
                assert hint["font"] >= 13
            items[device] = rows
    assert set(items) == devices
    return items


def compare():
    before, after = (phase_readings(phase) for phase in ["before", "after"])
    output = {}
    issues = []
    for device in sorted(devices):
        old, new = before[device], after[device]
        old_door, new_door = old["entrance"]["door"], new["entrance"]["door"]
        door_delta = max(abs(old_door[k] - new_door[k]) for k in ["x", "y", "width", "height"])
        door_copy = {field: [old["entrance"][field]["font"], new["entrance"][field]["font"]]
                     for field in ["hint", "title", "translation", "caption"]}
        summaries = {}
        if door_delta > 1:
            issues.append(f"{device}: entrance button geometry changed by {door_delta} CSS px")
        for key, scale in [("apartment-fit", "1.000"), ("apartment-minimum", "0.680")]:
            left, right = old[key], new[key]
            assert left["scale"] == right["scale"] == scale
            before_words, after_words = ({w["id"]: w for w in frame["words"]} for frame in [left, right])
            common = before_words.keys() & after_words.keys()
            assert common and left["readable"] > 0 and right["readable"] > 0
            anchor_delta = max(abs(before_words[i][k] - after_words[i][k]) for i in common for k in ["anchorX", "anchorY"])
            label_delta = max(abs(before_words[i][k] - after_words[i][k]) for i in common for k in ["x", "y"])
            summaries[scale] = {"readable": [left["readable"], right["readable"]],
                                "positioned": [left["positioned"], right["positioned"]], "common": len(common),
                                "maxAnchorDelta": anchor_delta, "maxLabelCenterDelta": label_delta}
            if anchor_delta > 1:
                issues.append(f"{device}/{scale}: photographed anchor positions changed by {anchor_delta} CSS px")
            if right["readable"] < left["readable"] or right["positioned"] < left["positioned"]:
                issues.append(f"{device}/{scale}: fewer words after the change")
        output[device] = {"fontPxBeforeAfter": door_copy, "doorRectMaxDelta": door_delta, "apartment": summaries,
                          "homeLayersBeforeAfter": [old["entrance"]["layers"], new["entrance"]["layers"]]}
        if device == "mobile-chromium":
            output[device]["wardrobe"] = [{"overlapArea": side["wardrobe-before-tap"]["overlap"],
                                          "gapAboveEntrance": side["wardrobe-before-tap"]["gapAboveEntrance"],
                                          **side["wardrobe-after-tap"]} for side in (old, new)]
    evidence = temp / "evidence"
    evidence.mkdir(exist_ok=True)
    (evidence / "portal-reading.json").write_text(json.dumps({"candidate": os.environ["PRODUCT"],
        "baselineSource": os.environ["BASELINE"], "frozenBuild": os.environ["FROZEN"],
        "devices": output, "issues": issues}, indent=2) + "\n")
    assert not issues, issues


if sys.argv[1:] == ["sources"]:
    sources()
elif sys.argv[1:] == ["comparison"]:
    compare()
else:
    raise SystemExit("Expected sources or comparison")
