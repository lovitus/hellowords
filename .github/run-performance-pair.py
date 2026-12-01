"""Hosted-only comparison. Both official runs finish before either phase probe starts."""
import asyncio
from contextlib import contextmanager, ExitStack
import json
import math
import os
from pathlib import Path
import re
import shutil
import signal
import statistics
import subprocess
import sys
import traceback


CONTROL = Path(__file__).resolve().parent
PRODUCT = Path.cwd()
ORIGINAL = PRODUCT.parent / "original-baseline"
STAGING = PRODUCT.parent / "performance-pair-staging"
TEMP = Path(os.environ["RUNNER_TEMP"])
READINGS = TEMP / "readings"
EVIDENCE = TEMP / "evidence"
VERSIONS = (("baseline", os.environ["BASELINE"]), ("candidate", os.environ["PRODUCT"]))
PHASES = ("enter", "beforeGesture", "shrink", "returnHome")
METRICS = ("TaskDuration", "ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "DevToolsCommandDuration")
MANIFEST = Path("artifacts/build/dist-manifest.json")


def save(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n")


def old_renderer_budget_failure(report, nav):
    if not report.is_file():
        return False
    payload = json.loads(report.read_bytes())
    def cases(suite):
        for spec in suite.get("specs", []):
            yield from (test for test in spec["tests"] if test["projectName"] == "performance")
        for child in suite.get("suites", []):
            yield from cases(child)
    results = [r for s in payload.get("suites", []) for test in cases(s) for r in test["results"]]
    if payload.get("errors") or len(results) != 1 or results[0]["status"] != "failed" or results[0]["retry"] != 0:
        return False
    result = results[0]
    if len(result.get("errors", [])) != 1:
        return False
    message = re.sub(r"\x1b\[[0-9;]*m", "", result.get("error", {}).get("message", ""))
    bounds = re.search(r"Expected:\s*<=\s*([0-9.]+)\s+Received:\s*([0-9.]+)", message)
    return bool(bounds and float(bounds[1]) == nav["budgets"]["rendererTaskMsPerTransition"]
                and float(bounds[2]) == nav["result"]["rendererTaskMsPerTransition"] and float(bounds[2]) > float(bounds[1]))


@contextmanager
def installed(version):
    with ExitStack() as restore:
        if version == "baseline":
            for name in (Path("dist"), MANIFEST):
                saved = STAGING / name
                saved.parent.mkdir(exist_ok=True, parents=True)
                (PRODUCT / name).rename(saved)
                restore.callback(saved.rename, PRODUCT / name)
                (ORIGINAL / name).rename(PRODUCT / name)
                restore.callback((PRODUCT / name).rename, ORIGINAL / name)
        yield


def formal(version, sha, prefix):
    outcomes = {}
    for gate, title, summary in (
        ("navigation", "scene slices stay within CPU and memory budgets", "summary.json"),
        ("lexical", "the lexical world searches 44 shards", "semantic-summary.json"),
    ):
        produced = PRODUCT / "artifacts/perf"
        if produced.exists():
            raise ValueError("Performance output existed before this measurement")
        with (TEMP / f"{version}-{gate}.log").open("xb") as log:
            result = subprocess.run(["npm", "run", "test:perf", "--", "--grep", title], env={
                **os.environ, "PERF_SOURCE_SHA": sha,
            }, stdout=log, stderr=subprocess.STDOUT)
        outcomes[gate] = result.returncode
        if produced.exists():
            if (produced / summary).is_file():
                shutil.copyfile(produced / summary, EVIDENCE / (prefix + summary))
                if version == "baseline" and gate == "navigation":
                    outcomes["rendererBudgetFailure"] = result.returncode == 1 and old_renderer_budget_failure(
                        produced / "results.json", json.loads((produced / summary).read_bytes()))
            if (produced / "samples.ndjson").is_file():
                shutil.copyfile(produced / "samples.ndjson", READINGS / (prefix + "samples.ndjson"))
            shutil.move(str(produced), str(READINGS / f"formal-{version}-{gate}"))
    save(EVIDENCE / (prefix + "outcomes.json"), outcomes)
    return outcomes


async def phase(version, sha):
    # Wait for vinext's ready event. No readiness requests reach the measured server.
    host, port = "127.0.0.1", "4177"
    url = f"http://{host}:{port}"
    server = await asyncio.create_subprocess_exec(
        str(PRODUCT / "node_modules/.bin/vinext"), "start", "--hostname", host, "--port", port,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, start_new_session=True,
    )
    ready = asyncio.Event()
    with (TEMP / f"phase-server-{version}.log").open("xb") as log:
        async def drain():
            while line := await server.stdout.readline():
                log.write(line)
                if f"[vinext] Production server running at {url}".encode() in line:
                    ready.set()
            ready.set()

        drain_task = asyncio.create_task(drain())
        try:
            await asyncio.wait_for(ready.wait(), timeout=60)
            if server.stdout.at_eof():
                raise RuntimeError("Phase server stopped before probe")
            out = READINGS / f"{version}-phase-metrics.json"
            with (TEMP / f"phase-{version}.log").open("xb") as phase_log:
                probe = await asyncio.create_subprocess_exec("node", str(CONTROL / "measure-render-phases.cjs"),
                    url, str(MANIFEST), sha, str(out), stdout=phase_log, stderr=asyncio.subprocess.STDOUT,
                    start_new_session=True)
                try:
                    code = await asyncio.wait_for(probe.wait(), timeout=180)
                finally:
                    if probe.returncode is None:
                        os.killpg(probe.pid, signal.SIGKILL)
                        await probe.wait()
            if code != 0:
                raise RuntimeError("Phase probe exited unsuccessfully")
        finally:
            if server.returncode is None:
                try:
                    os.killpg(server.pid, signal.SIGTERM)
                    await asyncio.wait_for(server.wait(), timeout=10)
                except TimeoutError:
                    os.killpg(server.pid, signal.SIGKILL)
                    await server.wait()
                except ProcessLookupError:
                    await server.wait()
            await drain_task
    record = json.loads(out.read_bytes())
    chunk, = [f["sha256"] for f in json.loads(MANIFEST.read_bytes())["files"] if "/chunks/WorldApp-" in f["path"]]
    rows = record["rows"]
    if (record["sha"] != sha or record["chunk"] != chunk or not record["browser"] or len(rows) != 3
            or any(set(row) != set(PHASES) or any(set(row[p]) != set(METRICS)
                or any(not math.isfinite(v) or v < 0 for v in row[p].values()) for p in PHASES) for row in rows)):
        raise ValueError("Phase probe output has unexpected identity, rows or metrics")
    return {"sha": sha, "chunk": chunk, "browser": record["browser"], "rounds": len(rows),
            "medianMs": {p: {k: statistics.median(r[p][k] for r in rows) for k in METRICS} for p in PHASES}}


def main():
    READINGS.mkdir(exist_ok=True)
    EVIDENCE.mkdir(exist_ok=True)
    STAGING.mkdir()
    versions = VERSIONS if os.environ["COMPARE_ORIGINAL"] == "true" else VERSIONS[1:]
    for version, sha in versions:
        cwd = ORIGINAL if version == "baseline" else PRODUCT
        with (TEMP / f"inventory-{version}.log").open("xb") as log:
            subprocess.run([sys.executable, str(CONTROL / "check-product-inventory.py"), sha], cwd=cwd,
                           check=True, stdout=log, stderr=subprocess.STDOUT)
    results = {}
    for version, sha in versions:
        with installed(version):
            results[version] = formal(version, sha, "baseline-" if version == "baseline" else "")
    phases = {}
    for version, sha in versions:
        try:
            with installed(version):
                phases[version] = asyncio.run(phase(version, sha))
        except Exception:
            traceback.print_exc()
    save(EVIDENCE / "phase-pair.json", {"cpuTimeDomain": "Chromium default timeTicks", "phases": phases})
    prefixes = ["baseline-" if version == "baseline" else "" for version, _ in versions]
    summaries = [json.loads((EVIDENCE / (prefix + "summary.json")).read_bytes()) for prefix in prefixes]
    lexical = [json.loads((EVIDENCE / (prefix + "semantic-summary.json")).read_bytes()) for prefix in prefixes]
    same_runner = all(nav["environment"] == summaries[0]["environment"] for nav in summaries)
    complete = all(nav["gitSha"] == sha and nav["scenario"]["cycles"] == 20 and nav["result"]["transitions"] == 40
                   and lex["requestedTopicShards"] == 44 and version in phases
                   and phases[version]["browser"] == nav["environment"]["browser"]
                   for (version, sha), nav, lex in zip(versions, summaries, lexical))
    baseline = results.get("baseline")
    old_completed = baseline is None or (baseline["lexical"] == 0 and (baseline["navigation"] == 0
                    or (baseline["navigation"] == 1 and baseline.get("rendererBudgetFailure") is True)))
    return int(not (same_runner and complete and old_completed and results["candidate"] == {"navigation": 0, "lexical": 0}))


if __name__ == "__main__":
    sys.exit(main())
