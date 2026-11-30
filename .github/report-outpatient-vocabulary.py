import hashlib
import json
import os
from pathlib import Path
import re
import sys

titles = [
    "baggage-drop station keeps all 155 terms and maps the photograph's visible objects",
    "check-in counter retains its 153 words and maps distinguishable parts of the photograph",
    "conference room keeps its 143 terms across photographed objects and related vocabulary",
]
work = Path(os.environ["RUNNER_TEMP"])
tap = (work / "tests.log").read_text(errors="replace")
exit_code = int(sys.argv[1])
counts = {name: int(value) for name, value in re.findall(
    r"^# (tests|pass|fail|cancelled|skipped|todo) ([0-9]+)$", tap, re.MULTILINE)}
passed_titles = re.findall(r"^ok [0-9]+ - (.+)$", tap, re.MULTILINE)
targeted = {title: passed_titles.count(title) == 1 for title in titles}
digest = hashlib.sha256(Path(os.environ["SCENE"]).read_bytes()).hexdigest()
report = {"base": os.environ["PRODUCT"], "fileSha256": digest, "exitCode": exit_code,
          "counts": counts, "targetedCases": targeted}
(work / "evidence/summary.json").write_text(json.dumps(report, indent=2) + "\n")
expected_counts = {"tests": 6, "pass": 6, "fail": 0, "cancelled": 0, "skipped": 0, "todo": 0}
sys.exit(0 if exit_code == 0 and digest == os.environ["EXPECTED_SHA256"]
         and counts == expected_counts and all(targeted.values()) else 1)
