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
observations = temp / "optometry-observations"
observations.mkdir()
cases = []
old_devices = set()
if report.get("errors"):
    (observations / "harness-errors.json").write_text(json.dumps(report["errors"]))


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
                if Path(spec["file"]).name != "optometry-exam-room.spec.ts":
                    continue
                row["optometry"] = True
                received = {a["name"] for a in result["attachments"] if a["contentType"] == "image/png"}
                required = {"enter-optometry-exam-room", "optometry-occluder-arrival",
                            "optometry-occluder-magnified", "optometry-myopia-index",
                            "returned-reception-bell", "returned-hospital-counter"}
                reads = {a["name"] for a in result["attachments"] if a["contentType"] == "application/json"}
                row["complete"] = required <= received and {name + "-result" for name in required} <= reads
                for attachment in result["attachments"]:
                    mime = attachment["contentType"]
                    if mime not in ("application/json", "image/png"):
                        continue
                    body = (base64.b64decode(attachment["body"], validate=True)
                            if "body" in attachment else Path(attachment["path"]).read_bytes())
                    name = Path(attachment["name"]).name
                    ext = "json" if mime == "application/json" else "png"
                    (observations / f"{device}-{name}.{ext}").write_bytes(body)
                    if mode == "before" and name == "enter-optometry-exam-room-result":
                        reading = json.loads(body)
                        if (result["status"] == "failed"
                                and reading["from"] == reading["scene"] == "hospital-reception"
                                and (reading["x"], reading["y"]) == (1114, 336)
                                and reading["photo"] == "/scenes/hospital-reception-v1.jpg"
                                and reading["point"]["visible"]
                                and "enter-optometry-exam-room" in received
                                and any("in hospital-reception opens optometry-exam-room" in error.get("message", "")
                                        for error in result["errors"])
                                and reading["hitTarget"] != "optometry-exam-room"):
                            old_devices.add(device)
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
if not cases or (mode == "before" and (len(cases) != 2 or old_devices != {"chromium", "mobile-chromium"})):
    raise SystemExit(1)
