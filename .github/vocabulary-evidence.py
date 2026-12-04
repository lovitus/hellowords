"""Check the old default map and receive both candidate library views on both devices."""
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import sys


DEVICES = {"chromium", "mobile-chromium"}
SCREENS = {"library-browse", "library-reading"}
FILE = "vocabulary-library.spec.ts"
TITLE = "the vocabulary library opens by default, pages through a whole topic and keeps a saved word"
MISSING = "the list shows the dictionary pronunciation before opening a word"
RECEIPT = "vocabulary-library.json"


def picture(directory, name, device):
    path, = directory.glob(f"*-{name}.png")
    raw = path.read_bytes()
    assert raw.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"), path
    assert raw.endswith(b"\x00\x00\x00\x00IEND\xaeB`\x82"), path
    width, height = struct.unpack(">II", raw[16:24])
    assert min(width, height) > 0 and (width > height) == (device == "chromium"), path
    return {"sha256": hashlib.sha256(raw).hexdigest(), "width": width, "height": height}


def inspect(baseline):
    temp = Path(os.environ["RUNNER_TEMP"])
    evidence = temp / "evidence"
    report = json.loads((evidence / "browser.json").read_bytes())
    assert report["status"] == ("failed" if baseline else "passed") and report["globalErrors"] == 0
    assert sorted(report["planned"]) == sorted(case["id"] for case in report["cases"])
    source = os.environ["BASELINE" if baseline else "PRODUCT"]
    build = json.loads((evidence / "build.json").read_bytes())
    assert build["gitSha"] == source
    if baseline:
        assert build["manifestSha256"] == os.environ["OLD_MANIFEST"]
    devices = {}
    for index, case in enumerate(report["cases"], 1):
        if case["file"] != FILE or case["title"] != TITLE:
            assert not baseline, "Unexpected test in baseline selection"
            continue
        device = case["device"]
        assert device in DEVICES and device not in devices and case["retry"] == 0 and case["target"]
        directory = temp / "readings" / f"{index}-{device}"
        if baseline:
            assert case["status"] == "failed", device
            error, = json.loads((directory / "errors.json").read_bytes())
            message = re.sub(r"\x1b\[[0-9;]*m", "", error["message"])
            assert message.splitlines()[0].removeprefix("Error: ") == MISSING, device
            context, = directory.glob("*-error-context.bin")
            snapshots = re.findall(r"^```yaml\r?\n([\s\S]*?)^```", context.read_text(), re.MULTILINE)
            assert any('dialog "词汇大全"' in snapshot and "食物与烹饪" in snapshot for snapshot in snapshots), device
            devices[device] = {"expectedFailure": MISSING, "list": picture(directory, "screenshot", device)}
        else:
            assert case["status"] == "passed" and case["otherErrorCount"] == 0, device
            devices[device] = {name: picture(directory, name, device) for name in sorted(SCREENS)}
    if baseline:
        assert devices.keys() == DEVICES
    (evidence / RECEIPT).write_text(json.dumps({"source": source, "manifest": build["manifestSha256"],
                                                "devices": devices}, indent=2) + "\n")


def coverage():
    combined = {}
    manifests = set()
    for device in DEVICES:
        for shard in range(1, 5):
            folder = Path("shards", f"motion-journeys-{device}-{shard}")
            receipt = json.loads((folder / RECEIPT).read_bytes())
            assert receipt["source"] == os.environ["PRODUCT"]
            manifests.add(receipt["manifest"])
            for actual_device, photos in receipt["devices"].items():
                assert actual_device == device and device not in combined and photos.keys() == SCREENS
                assert (folder / "readings.cms").stat().st_size > 0
                combined[device] = photos
    assert combined.keys() == DEVICES and len(manifests) == 1
    assert len({photo["sha256"] for views in combined.values() for photo in views.values()}) == 4
    print(json.dumps(combined, indent=2))


if sys.argv[1:] == ["coverage"]:
    coverage()
elif sys.argv[1:] in (["candidate"], ["baseline"]):
    inspect(sys.argv[1] == "baseline")
else:
    raise SystemExit("Expected baseline, candidate or coverage")
