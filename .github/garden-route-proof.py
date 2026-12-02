"""Validate the frozen inputs and the two independent photographed garden readings."""
import json
import math
import os
from pathlib import Path
import runpy
import sys

shared = runpy.run_path(str(Path(__file__).with_name("park-workbench-proof.py")))
out, git, tree, specs, attachment = (shared[k] for k in ("OUT", "git", "tree", "specs", "attachment"))
devices = {"chromium", "mobile-chromium"}
scenes = {
    "community-garden": ("garden", (1323, 578), ("tap", "水龙头"), ("spray nozzle", "喷水枪头")),
    "greenhouse-interior": ("greenhouse", (193, 504), ("watering can", "洒水壶"), ("door threshold", "门槛")),
    "tomato-plant": ("tomato", (811, 475), ("ladybird", "瓢虫"), ("bamboo tip", "竹竿尖端")),
}
preserved = {"city-park", "potting-workbench"}
spec = "tests/e2e/park-workbench-photo-reading.spec.ts"
bookkeeping = {"postponed-tasks.md", "scripts/add-focused-detail-vocabulary.mjs", "scripts/data/model-anchor-reviews.json",
               "scripts/validate-scenes.ts", "tests/domain/worldContent.test.ts", spec}


def data_files(names):
    return {f"public/data/scenes/{name}.json" for name in names}


def sources():
    trees = []
    for root, kind in [("../frozen-source", "FROZEN"), ("../reference", "BASELINE"), (".", "PRODUCT")]:
        assert git(root, "rev-parse", "HEAD").decode().strip() == os.environ[kind]
        trees.append(tree(root))
    records = {}
    for left, right, names, revision in [(trees[0], trees[1], preserved, "BASELINE"),
                                         (trees[1], trees[2], scenes, "PRODUCT")]:
        changed = {k for k in left.keys() | right.keys() if left.get(k) != right.get(k)}
        allowed = data_files(names) | bookkeeping
        assert data_files(names) | {spec} <= changed <= allowed, sorted(changed)
        records[revision] = sorted(changed)
    for name in data_files(set(scenes) | preserved):
        archived = Path("dist/client") / Path(name).relative_to("public")
        assert archived.read_bytes() == git("../frozen-source", "show", "HEAD:" + name)
        for root in ["../reference", "."]:
            assert (Path(root) / name).read_bytes() == git(root, "show", "HEAD:" + name)
    print(json.dumps(records))


def read(result, name, folder, scene):
    data = json.loads(attachment(result, name + "-result", "application/json", folder))
    image = attachment(result, name, "image/png", folder)
    assert image.startswith(b"\x89PNG\r\n\x1a\n") and len(image) > 512
    assert data["scene"] == scene and data["photo"] == f"/scenes/{scene}-premium-v1.jpg" and data["scale"] > 0
    return data


def check(phase, code):
    folder = out / phase
    before = phase == "before"
    assert phase in {"before", "after", "return"}
    assert code == (1 if before else 0), (phase, code)
    served = json.loads((folder / "served.json").read_bytes())
    assert served["revision"] == os.environ["BASELINE" if before else "PRODUCT"]
    assert set(served["served"]) == set(scenes) | preserved
    report = json.loads((folder / "report.json").read_bytes())
    assert not report.get("errors")
    entries = list(specs(report))
    outcomes = []
    if phase == "return":
        assert len(entries) == 1 and entries[0]["title"] == "returning to the garden overview restores each readable word without pressing Fit"
        test, = entries[0]["tests"]
        result, = test["results"]
        assert test["projectName"] == "chromium" and test["status"] == "expected"
        assert result["status"] == "passed" and result["retry"] == 0 and not result["errors"]
        frames = json.loads(attachment(result, "garden-return-frames", "application/json", folder))
        assert len(frames) >= 2 and any(frame["sceneId"] == "community-garden" and frame["labels"] for frame in frames)
        outcomes.append({"test": entries[0]["title"], "frames": len(frames)})
    else:
        found = set()
        for entry in entries:
            scene = entry["title"].split(" ", 1)[0]
            prefix, xy, target, related = scenes[scene]
            assert entry["title"] == f"{scene} reads the photographed {target[0]} and keeps {related[0]} in the index"
            for test in entry["tests"]:
                device = test["projectName"]
                assert (scene, device) not in found and device in devices and test["expectedStatus"] == "passed"
                found.add((scene, device))
                result, = test["results"]
                assert result["retry"] == 0
                photo = read(result, prefix + "-object", folder, scene)
                index = read(result, prefix + "-index", folder, scene)
                card = (photo["word"], photo["meaning"])
                assert (photo["x"], photo["y"]) == xy and photo["point"]["visible"] is True
                assert all(math.isfinite(photo["point"][k]) for k in ("x", "y")) and photo["hitTarget"] is None
                assert card == (None, None) or all(isinstance(k, str) and k for k in card)
                assert (index["word"], index["meaning"]) == related and index["before"] and index["after"]
                if before:
                    row = "，".join(related)
                    assert index["row"] in {row, row + "，图中未标注"} and index["badge"] == (index["row"] != row)
                    wrong_photo = card != target
                    spatial = index["row"] == row
                    assert wrong_photo or spatial, f"No historical issue for {scene} on {device}"
                    assert result["status"] == "failed" and test["status"] == "unexpected"
                    assert all(any(s in err["message"] for s in ["historical photo reading", "historical index reading"])
                               for err in result["errors"]) and result["errors"]
                else:
                    assert result["status"] == "passed" and test["status"] == "expected" and not result["errors"]
                    assert card == target and index["before"] == index["after"] and index["markerCount"] == 0
                outcomes.append({"scene": scene, "device": device, "photo": card, "index": index})
        assert found == {(s, d) for s in scenes for d in devices}
    (folder / "verdict.json").write_text(json.dumps({"phase": phase, "revision": served["revision"], "trials": outcomes},
                                                    indent=2, ensure_ascii=False) + "\n")


if sys.argv[1:] == ["sources"]:
    sources()
else:
    assert sys.argv[1] == "results" and len(sys.argv) == 4
    check(sys.argv[2], int(sys.argv[3]))
