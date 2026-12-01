"""Replay the candidate's behavior test with the original preflight executable and real inputs."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

temp = Path(os.environ["RUNNER_TEMP"])
baseline = os.environ["BASELINE"]
original = temp / "original-review-preflight"
test_file = Path("tests/domain/anchorReviewRelease.test.ts")
subprocess.run(["git", "worktree", "add", "--detach", str(original), baseline], check=True)
assert subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=original, text=True).strip() == baseline
assert not subprocess.check_output(["git", "status", "--porcelain"], cwd=original).strip()
old_code = original / "scripts/check-public-release.mjs"
assert not (original / "scripts/data/model-anchor-reviews.json").exists()
with (temp / "original-milestone.log").open("xb") as log:
    milestone = subprocess.run(["npm", "run", "release:check", "--", "--milestone"], cwd=original, stdout=log, stderr=subprocess.STDOUT)
milestone_before_receipts = milestone.returncode == 0 and "Release preflight authorized (10k milestone)" in (temp / "original-milestone.log").read_text()
shutil.copyfile(test_file, original / test_file)
with (temp / "original-regression.log").open("xb") as log:
    run = subprocess.run([str(Path("node_modules/.bin/tsx").resolve()), "--test", "--test-reporter=tap", str(test_file)],
                         cwd=original, stdout=log, stderr=subprocess.STDOUT)
text = (temp / "original-regression.log").read_text()
red = (run.returncode == 1 and re.search(r"(?m)^not ok 1 - public preflight accepts current visual evidence", text)
       and re.search(r"(?m)^[ \t]+(?:error: ['\"]?)?missing model review['\"]?[ \t]*$", text) and "ERR_ASSERTION" in text
       and re.search(r"(?m)^\s+expected: 1$", text) and re.search(r"(?m)^\s+actual: 0$", text)
       and re.search(r"(?m)^# tests 1$", text) and re.search(r"(?m)^# fail 1$", text))
stamp = {"source": baseline, "candidate": os.environ["PRODUCT"], "oldMilestoneWithoutReceipts": milestone_before_receipts,
         "preflightSha256": hashlib.sha256(old_code.read_bytes()).hexdigest(),
         "testSha256": hashlib.sha256(test_file.read_bytes()).hexdigest(),
         "oldRegressionExit": run.returncode, "missingReviewWasAccepted": bool(red)}
(temp / "evidence").mkdir(exist_ok=True)
(temp / "evidence/before.json").write_text(json.dumps(stamp))
if not (milestone_before_receipts and red):
    raise SystemExit("The exact old preflight defect was not reproduced")
