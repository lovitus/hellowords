import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile


mode = sys.argv[1]
report = json.loads(Path(sys.argv[2]).read_bytes())
temp = Path(os.environ["RUNNER_TEMP"])
evidence = temp / "evidence"
observations = temp / "hotel-observations"
observations.mkdir()
cases = []
old_devices = set()
if report.get("errors"):
    (observations / "harness-errors.json").write_text(json.dumps(report["errors"]))

ROOM = "hotel-guest-room"
LOBBY = "hotel-lobby-rooms"
LOBBY_IMAGE = "/scenes/hotel-lobby-rooms-premium-v1.jpg"
BATH = "hotel-guest-bathroom"
checkpoints = {
    "enter-hotel-lobby-rooms": {"scene": LOBBY, "hitTarget": LOBBY, "x": 960, "y": 445},
    "enter-hotel-guest-room": {"scene": ROOM, "hitTarget": ROOM, "x": 712, "y": 681},
    "guest-room-runner": {"scene": ROOM, "word": "bed runner", "meaning": "床尾巾", "x": 677, "y": 678},
    "enter-hotel-guest-bathroom": {"scene": BATH, "hitTarget": BATH, "x": 1317, "y": 508},
    "bathroom-basin": {"scene": BATH, "word": "washbasin", "meaning": "洗面盆", "x": 1000, "y": 505},
    "bathroom-basin-magnified": {"scene": BATH, "word": "washbasin", "meaning": "洗面盆", "x": 1000, "y": 505},
    "bathroom-service": {"scene": BATH, "word": "housekeeping", "meaning": "客房清洁服务", "markerCount": 0},
    "returned-bed-runner": {"scene": ROOM, "word": "bed runner", "meaning": "床尾巾", "x": 677, "y": 678},
    "returned-hotel-desk": {"scene": LOBBY, "photo": LOBBY_IMAGE, "word": "hotel reception desk", "meaning": "酒店前台", "x": 351, "y": 298},
}


def visit(suite):
    for spec in suite.get("specs", []):
        for case in spec["tests"]:
            for result in case["results"]:
                device = case["projectName"]
                row = {"title": spec["title"], "device": device, "status": result["status"]}
                cases.append(row)
                if result.get("errors"):
                    target = observations / f"{len(cases)}-errors.json"
                    target.write_text(json.dumps(result["errors"]))
                if (Path(spec["file"]).name != "hotel-guest-room.spec.ts"
                        or "explore the hotel guest room" not in spec["title"]):
                    continue
                row["hotel"] = True
                received = {a["name"] for a in result["attachments"] if a["contentType"] == "image/png"}
                readings = {}
                for attachment in result["attachments"]:
                    mime = attachment["contentType"]
                    if mime not in ("application/json", "image/png"):
                        continue
                    body = (base64.b64decode(attachment["body"], validate=True)
                            if "body" in attachment else Path(attachment["path"]).read_bytes())
                    name = Path(attachment["name"]).name
                    ext = "json" if mime == "application/json" else "png"
                    (observations / f"{device}-{name}.{ext}").write_bytes(body)
                    if mime != "application/json" or not name.endswith("-result") or name[:-7] not in received:
                        continue
                    reading = json.loads(body)
                    if "scene" not in reading:
                        continue
                    readings[name[:-7]] = reading
                    if mode == "before" and name == "enter-hotel-guest-room-result":
                        if (result["status"] == "failed"
                                and reading["from"] == reading["scene"] == LOBBY
                                and (reading["x"], reading["y"]) == (712, 681)
                                and reading["photo"] == LOBBY_IMAGE
                                and reading["point"]["visible"]
                                and any("touching the photograph at (712, 681) in hotel-lobby-rooms opens hotel-guest-room" in error.get("message", "")
                                        for error in result["errors"])
                                and reading["hitTarget"] is None):
                            old_devices.add(device)
                index = readings.get("bathroom-service", {})
                row["complete"] = (all(
                    name in readings and all(readings[name].get(k) == v for k, v in values.items())
                    for name, values in checkpoints.items())
                    and readings["bathroom-basin-magnified"]["scale"] >= 3.4
                    and bool(index.get("before")) and index["before"] == index.get("after"))
    for child in suite.get("suites", []):
        visit(child)


visit(report)
(evidence / "browser.json").write_text(json.dumps({"cases": cases, "stats": report["stats"],
                                                   "observedOldDoorway": sorted(old_devices)}))
with tarfile.open(temp / "observations.tgz", "w:gz") as archive:
    archive.add(observations, arcname="observations")
subprocess.run(["openssl", "cms", "-encrypt", "-binary", "-aes-256-cbc", "-outform", "DER",
                "-in", str(temp / "observations.tgz"), "-out", str(evidence / "observations.cms"),
                str(Path(__file__).with_name("evidence-recipient.crt"))], check=True)
if report.get("errors") or not cases or (mode == "before" and (len(cases) != 2 or old_devices != {"chromium", "mobile-chromium"})):
    raise SystemExit(1)
