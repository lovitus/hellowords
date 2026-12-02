"""Verify the frozen overlay, both photograph journeys, and the selected regressions."""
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
    "pond-edge": ("pond", (643, 508), ("surface bubble", "水面气泡"), ("snail foot", "蜗牛足")),
    "rail-bogie": ("bogie", (560, 708), ("bearing cover", "轴承端盖"), ("gear tooth", "齿轮齿")),
}
photos = {"pond-edge": "/scenes/pond-edge-premium-v1.jpg", "rail-bogie": "/scenes/rail-bogie-premium-v2.jpg"}
journeys = {"tests/e2e/park-workbench-photo-reading.spec.ts", "tests/e2e/atlas-overview.spec.ts", "tests/e2e/world.spec.ts"}
bookkeeping = {"postponed-tasks.md", "scripts/data/model-anchor-reviews.json",
               "scripts/validate-scenes.ts", "tests/domain/worldContent.test.ts"}
atlas_title = "the atlas photograph survives an apartment round trip and sharpens in place on zoom"
park_title = "city park exposes its expanded nature and fixture vocabulary without losing both child portals"
lexical_title = "the lexical world searches 44 shards without duplicate requests or an unbounded DOM"


def data_files(names):
    return {f"public/data/scenes/{name}.json" for name in names}


def sources():
    baseline, product = os.environ["BASELINE"], os.environ["PRODUCT"]
    assert git("../reference", "rev-parse", "HEAD").decode().strip() == baseline == os.environ["FROZEN"]
    assert git(".", "rev-parse", "HEAD").decode().strip() == product
    assert git(".", "show", "-s", "--format=%P", "HEAD").decode().strip() == baseline
    old, new = tree("../reference"), tree(".")
    changed = {k for k in old.keys() | new.keys() if old.get(k) != new.get(k)}
    required = data_files(scenes) | journeys
    assert required <= changed <= required | bookkeeping, sorted(changed)
    for name in data_files(scenes):
        archived = Path("dist/client") / Path(name).relative_to("public")
        assert archived.read_bytes() == git("../reference", "show", "HEAD:" + name)
        for root in ["../reference", "."]:
            assert (Path(root) / name).read_bytes() == git(root, "show", "HEAD:" + name)
    print(json.dumps({"baseline": baseline, "product": product, "changedFiles": sorted(changed)}))


def read(result, name, folder, scene):
    data = json.loads(attachment(result, name + "-result", "application/json", folder))
    image = attachment(result, name, "image/png", folder)
    assert image.startswith(b"\x89PNG\r\n\x1a\n") and len(image) > 512
    assert data["scene"] == scene and data["photo"] == photos[scene] and data["scale"] > 0
    return data


def check(phase, code):
    folder = out / phase
    before = phase == "before"
    assert phase in {"before", "after", "atlas-park", "lexical"}
    assert code == (1 if before else 0), (phase, code)
    served = json.loads((folder / "served.json").read_bytes())
    assert served["revision"] == os.environ["BASELINE" if before else "PRODUCT"]
    assert set(served["served"]) == set(scenes)
    report = json.loads((folder / "report.json").read_bytes())
    assert not report.get("errors")
    entries = list(specs(report))
    outcomes = []
    if phase in {"atlas-park", "lexical"}:
        expected = ({(atlas_title, d) for d in devices} | {(park_title, d) for d in devices}
                    if phase == "atlas-park" else {(lexical_title, "performance")})
        observed = set()
        for entry in entries:
            title = entry["title"]
            for test in entry["tests"]:
                device = test["projectName"]
                assert (title, device) in expected - observed, (title, device)
                observed.add((title, device))
                result, = test["results"]
                assert test["expectedStatus"] == "passed" and test["status"] == "expected"
                assert result["status"] == "passed" and result["retry"] == 0 and not result["errors"]
                screen = attachment(result, "screenshot", "image/png", folder)
                assert screen.startswith(b"\x89PNG\r\n\x1a\n") and len(screen) > 512
                outcomes.append({"test": title, "device": device})
        assert observed == expected, observed
        if phase == "lexical":
            reading = json.loads((folder / "semantic-summary.json").read_bytes())
            assert reading["requestedTopicShards"] == 44 and reading["duplicateRequests"] == 0
            outcomes[0]["metrics"] = reading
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
