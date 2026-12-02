"""Read the old and candidate browser observations for this release."""
import json
import os
from pathlib import Path
import sys

temp = Path(os.environ["RUNNER_TEMP"])
devices = ("chromium", "mobile-chromium")
scenes = {
    "automated-dispensing-cabinet": ("cabinet", "adc touchscreen", "adc blank screen"),
    "school-gymnasium-equipment": ("gym", "Blue wall pad", "Hoop anchor bolt"),
    "supermarket-walk-in-cooler": ("cooler", "blank shelf card", "cooler cucumber"),
}
elevator_words = {
    "Elevator-car upper-middle button": "电梯轿厢上中排按钮",
    "Elevator-car upper-middle raised center": "电梯轿厢上中排按钮凸面",
    "Elevator-car button center": "电梯轿厢上中排按钮中心",
}


def attachment(folder, name):
    path, = folder.glob(f"*-{name}-result.json")
    picture, = folder.glob(f"*-{name}.png")
    assert picture.read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
    return json.loads(path.read_bytes())


def inspect(before):
    evidence = temp / "evidence"
    report = json.loads((evidence / "browser.json").read_bytes())
    assert report["globalErrors"] == 0 and sorted(report["planned"]) == sorted(row["id"] for row in report["cases"])
    observations = {}
    for index, row in enumerate(report["cases"], 1):
        scene = row["title"].split(" ", 1)[0]
        shared = row["file"] == "shared-photo-point.spec.ts"
        if not shared and (row["file"] != "park-workbench-photo-reading.spec.ts" or scene not in scenes):
            assert not before
            continue
        device = row["device"]
        folder = temp / "readings" / f"{index}-{device}"
        assert device in devices and row["retry"] == 0
        assert row["status"] == ("failed" if before else "passed"), row
        if shared:
            observed = attachment(folder, "shared-button-click")
            assert observed["photoHash"] == "991fbda7b0bd3bf0527cb65600655fda73cbbf9ec3865aec0a75718a1593cd3b"
            assert observed["origin"]["exposed"] and observed["touch"]["point"]["visible"]
            assert (observed["touch"]["x"], observed["touch"]["y"]) == (1305, 374)
            assert observed["touch"]["hitTarget"] is None
            if before:
                assert not observed["visiblePicker"] and not observed["choices"]
                assert "此处有多个词" in (folder / "errors.json").read_text()
            else:
                assert observed["visiblePicker"] and not observed["actualCard"] and not observed["discovered"]
                assert len(observed["choices"]) == len(elevator_words)
                assert {item["word"]: item["meaning"] for item in observed["choices"]} == elevator_words
                selected = attachment(folder, "shared-button-choice")
                word = "Elevator-car upper-middle raised center"
                assert selected["actualCard"] == [{"word": word, "meaning": elevator_words[word]}]
                assert not selected["visiblePicker"]
                assert selected["discovered"] == ["label:office-elevator-car-elevator-car-upper-middle-raised-center-12"]
                assert selected["camera"] == observed["camera"] == observed["before"]
            key = f"shared/{device}"
        else:
            prefix, word, related = scenes[scene]
            observed = attachment(folder, prefix + "-object")
            assert observed["scene"] == scene and observed["point"]["visible"] is True
            if before:
                if observed["word"] == word:
                    error = (folder / "errors.json").read_text()
                    assert related in error and "图中未标注" in error
            else:
                assert observed["word"] == word
                result = attachment(folder, prefix + "-index")
                assert result["word"] == related and result["scene"] == scene
                assert result["before"] and result["before"] == result["after"] and result["markerCount"] == 0
            key = f"{scene}/{device}"
        assert key not in observations, key
        observations[key] = observed
    if before:
        assert set(observations) == expected and report["status"] == "failed"
    (evidence / "reviewed-photos.json").write_text(json.dumps(observations, ensure_ascii=False))


expected = {f"{name}/{device}" for name in [*scenes, "shared"] for device in devices}
if sys.argv[1] == "coverage":
    receipts = list(Path("shards").glob("motion-journeys-*/reviewed-photos.json"))
    keys = [key for receipt in receipts for key in json.loads(receipt.read_bytes())]
    assert len(receipts) == 8 and sorted(keys) == sorted(expected)
else:
    inspect(sys.argv[1] == "baseline")
