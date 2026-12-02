"""Read the browser's attachments from the archived pump and the full candidate matrix."""
import json
import math
import os
from pathlib import Path
import sys

temp = Path(os.environ["RUNNER_TEMP"])
devices = {"chromium", "mobile-chromium"}
pump = "the infusion pump rack opens the photographed suction canister and keeps the oxygen outlet in the index"
garden = "returning to the garden overview restores each readable word without pressing Fit"
apartment = "zooming back out in the apartment keeps readable words in their clear slots"
photo_digest = "5396395e45e4a1721f5bfa949e68bd9d3289d59cbb87941deae54e5b408ec724"


def attachment(folder, name, kind="json"):
    path, = folder.glob(f"*-{name}.{kind}")
    if kind == "json":
        return json.loads(path.read_bytes())
    assert path.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"), name


def check_pump(folder, before):
    name = "Transparent-suction-canister"
    geo = attachment(folder, name + "-geometry")
    attachment(folder, name + "-view", "png")
    assert geo["word"] == "Transparent suction canister" and geo["sha256"] == photo_digest
    assert geo["visible"] and geo["inside"] == (not before), geo
    if before:
        # These are the measured photograph coordinates of the untouched archive.
        assert math.dist((geo["x"], geo["y"]), (593.301435, 602.550478)) < 1, geo
        error, = json.loads((folder / "errors.json").read_bytes())
        assert "the exposed anchor is on the clear jar body below the green lid" in error["message"]
    else:
        dot = attachment(folder, name + "-dot-geometry")
        assert dot["dotExposed"] and dot["visible"] and math.dist((dot["x"], dot["y"]), (1150, 686)) < 1, dot
        for shot in [name + "-painted-card", name + "-dot-card", "headwall-oxygen"]:
            attachment(folder, shot, "png")
        row = attachment(folder, "headwall-oxygen-result")
        assert (row["scene"], row["word"], row["meaning"]) == (
            "infusion-pump-rack", "Headwall oxygen outlet", "床头墙氧气接口")
        assert row["before"] and row["before"] == row["after"] and row["markerCount"] == 0, row
    return {"x": geo["x"], "y": geo["y"], "insideCanister": geo["inside"]}


def check_garden(folder):
    frames = attachment(folder, "garden-return-frames")
    joint, vent = "greenhouse-frame-joint-pro-2", "greenhouse-vent-frame"
    assert frames[0]["scale"] > frames[-1]["scale"] and abs(frames[-1]["scale"] - 1) < 0.001
    joint_scales, vent_scales, shared = [], [], []
    for frame in frames:
        assert frame["sceneId"] == "community-garden"
        ids = {word["id"] for word in frame["labels"] if word["interactive"] and word["opacity"] >= 0.52}
        if joint in ids:
            joint_scales.append(frame["scale"])
        if vent in ids:
            vent_scales.append(frame["scale"])
        if {joint, vent} <= ids:
            shared.append(frame["scale"])
    evidence = {"frames": len(frames), "jointScales": joint_scales, "ventScales": vent_scales, "sharedScales": shared}
    print(json.dumps(evidence))
    assert shared, "The greenhouse joint and the vent frame never appeared together during the recorded return"
    return evidence


def inspect(before):
    evidence = temp / "evidence"
    report = json.loads((evidence / "browser.json").read_bytes())
    assert not report["globalErrors"] and sorted(report["planned"]) == sorted(case["id"] for case in report["cases"])
    readings = {}
    for number, case in enumerate(report["cases"], 1):
        title, device = case["title"], case["device"]
        if title not in {pump, garden, apartment} or (device != "chromium" and title != pump):
            assert not before, case
            continue
        assert device in devices and not case["retry"]
        assert case["status"] == ("failed" if before else "passed"), case
        folder = temp / "readings" / f"{number}-{device}"
        if title == pump:
            key, data = f"pump/{device}", check_pump(folder, before)
        elif title == garden:
            key, data = "garden/chromium", check_garden(folder)
        else:
            frame = attachment(folder, "apartment-outward-slot-changes")
            assert frame["frames"] and not frame["changes"] and min(frame["clearFrameCounts"].values()) > 1
            key, data = "apartment/chromium", {"frames": len(frame["frames"]), "clearFrames": frame["clearFrameCounts"]}
        assert key not in readings
        readings[key] = data
    if before:
        assert report["status"] == "failed" and set(readings) == {f"pump/{d}" for d in devices}
    revision = os.environ["BASELINE" if before else "PRODUCT"]
    (evidence / "garden-infusion.json").write_text(json.dumps({"revision": revision, "readings": readings}, indent=2) + "\n")


def coverage():
    shards = list(Path("shards").glob("motion-journeys-*/garden-infusion.json"))
    assert len(shards) == 8, shards
    names = []
    for path in shards:
        proof = json.loads(path.read_bytes())
        assert proof["revision"] == os.environ["PRODUCT"]
        names.extend(proof["readings"])
    assert sorted(names) == ["apartment/chromium", "garden/chromium", "pump/chromium", "pump/mobile-chromium"], names


if sys.argv[1:] == ["coverage"]:
    coverage()
elif sys.argv[1:] in (["baseline"], ["candidate"]):
    inspect(sys.argv[1] == "baseline")
else:
    raise SystemExit("Expected baseline, candidate or coverage")
