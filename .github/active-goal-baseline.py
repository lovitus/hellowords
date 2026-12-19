"""Validate the intentionally failing baseline regressions for the active goal."""

import json
import os
from pathlib import Path
import re


ROOT = Path(os.environ["RUNNER_TEMP"])


def read_json(name):
    return json.loads((ROOT / name).read_text())


def first_error(case):
    message = case.get("errors", [{}])[0].get("message", "")
    return re.sub(r"\x1b\[[0-9;]*m", "", message).splitlines()[0].removeprefix("Error: ")


def flatten(suites):
    for suite in suites:
        for spec in suite.get("specs", []):
            for test in spec.get("tests", []):
                for result in test.get("results", []):
                    yield {
                        "file": spec.get("file", suite.get("file", "")),
                        "title": spec.get("title", ""),
                        "status": result.get("status"),
                        "retry": result.get("retry", 0),
                        "errors": result.get("errors", []),
                    }
        yield from flatten(suite.get("suites", []))


def main():
    report = read_json("baseline-browser.json")
    assert not report.get("errors") and report["stats"]["unexpected"] == 12
    units = (ROOT / "baseline-unit.log").read_text()
    for message in ("the label should follow its anchor without flipping to the other side",
                    "looking at the aircraft or seats must not open baggage claim",
                    "terminal status keeps the central bottom label clear"):
        assert message in units, message
    assert "# fail 3" in units, "expected exactly three failed unit cases"
    cases = list(flatten(report.get("suites", [])))
    assert len(cases) == 12, len(cases)
    expected_files = {"library-focus.spec.ts", "four-scenes.spec.ts"}
    observed = {name: 0 for name in expected_files}
    for case in cases:
        assert case["status"] == "failed" and case["retry"] == 0, case
        file = Path(case["file"]).name
        assert file in expected_files, case
        observed[file] += 1
        if file == "four-scenes.spec.ts":
            assert first_error(case) == "the new scene is available in the photo directory", case
        else:
            assert first_error(case) == "the matching card opens on the photograph", case
    assert observed == {"library-focus.spec.ts": 2, "four-scenes.spec.ts": 10}, observed
    (ROOT / "baseline-red.json").write_text(json.dumps({
        "source": os.environ["BASELINE"],
        "status": "accepted-red",
        "cases": len(cases),
        "files": observed,
    }, indent=2) + "\n")


if __name__ == "__main__":
    main()
