"""Validate the intentionally failing baseline regressions for the active goal."""

import json
import os
from pathlib import Path
import re


ROOT = Path(os.environ["RUNNER_TEMP"])


def read_json(name):
    return json.loads((ROOT / name).read_text())


def assertion_title(error):
    message = re.sub(r"\x1b\[[0-9;]*m", "", error["message"])
    assert re.search(r"^expect\(.*\)\.to\w+\(", message, re.M), message
    return message.splitlines()[0].removeprefix("Error: ")


def flatten(suites):
    for suite in suites:
        for spec in suite.get("specs", []):
            for test in spec.get("tests", []):
                assert test["expectedStatus"] == "passed" and test["status"] == "unexpected"
                assert len(test["results"]) == 1
                for result in test.get("results", []):
                    yield {
                        "file": spec.get("file", suite.get("file", "")),
                        "title": spec.get("title", ""),
                        "device": test["projectName"],
                        "status": result.get("status"),
                        "retry": result.get("retry", 0),
                        "errors": result.get("errors", []),
                    }
        yield from flatten(suite.get("suites", []))


def main():
    report = read_json("baseline-browser.json")
    assert not report.get("errors") and report["stats"]["unexpected"] == 7
    units = (ROOT / "baseline-unit.log").read_text()
    title = "edge dots stay tappable but offscreen objects cannot reserve returning callouts"
    assert re.findall(r"^not ok \d+ - (.+)$", units, re.M) == [title]
    assert "a remembered caption must not point beyond the visible photo" in units
    for line in ("  code: 'ERR_ASSERTION'", "  operator: 'strictEqual'", "  expected: 0",
                 "  actual: 1", "# fail 1", "# cancelled 0"):
        assert line in units.splitlines(), line
    cases = list(flatten(report.get("suites", [])))
    assert len(cases) == 7, len(cases)
    home = {"chromium": {}, "mobile-chromium": {}}
    observed = {"label-zoom-retention.spec.ts": 0, "home-workflows.spec.ts": 0}
    for case in cases:
        assert case["status"] == "failed" and case["retry"] == 0, case
        file = Path(case["file"]).name
        observed[file] += 1
        errors = [assertion_title(error) for error in case["errors"]]
        if file == "label-zoom-retention.spec.ts":
            assert case["device"] == "mobile-chromium"
            assert case["title"] == "library photo zoom and return keep every leader on a visible object"
            # Each photo uses a soft assertion so both can supply evidence.
            assert errors in (["printed receipt leaders must end inside the viewport"],
                              ["printed receipt leaders must end inside the viewport",
                               "QR code leaders must end inside the viewport"]), errors
        else:
            device = home[case["device"]]
            assert case["title"] not in device and len(errors) == 1, case
            device[case["title"]] = errors[0]
    assert observed == {"label-zoom-retention.spec.ts": 1, "home-workflows.spec.ts": 6}, observed
    assert home["chromium"] == home["mobile-chromium"], home
    assert sorted(home["chromium"].values()) == [
        "the kitchen opens the requested work area",
        "the kitchen opens the requested work area",
        "the scene-specific expression is searchable",
    ], home
    (ROOT / "baseline-red.json").write_text(json.dumps({
        "source": os.environ["BASELINE"],
        "status": "accepted-red",
        "cases": len(cases),
        "files": observed,
    }, indent=2) + "\n")


if __name__ == "__main__":
    main()
