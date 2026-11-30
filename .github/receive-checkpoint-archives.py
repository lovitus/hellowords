"""Read each pinned Actions ZIP once on the hosted runner and verify its exact shipped files."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import sys
import zipfile


HERE = Path(__file__).resolve().parent
MANIFEST = "artifacts/build/dist-manifest.json"
EXPECTED = json.loads((HERE / "checkpoint-archives.json").read_bytes())
API = "repos/lovitus/hellowords/actions/artifacts"


def require(value, message):
    if not value:
        raise ValueError(message)


def verify_metadata(row, spec):
    run = row["workflow_run"]
    require(row["expired"] is False and row["id"] == spec["artifact"]
            and row["name"] == "production-dist-" + spec["source"]
            and row["size_in_bytes"] == spec["bytes"] and row["digest"] == "sha256:" + spec["zip"]
            and run["id"] == spec["run"] and run["head_sha"] == spec["control"]
            and run["repository_id"] == run["head_repository_id"] == 1380975018,
            "Archive receipt differs or artifact has expired")


def verify_zip(archive, spec, dest=None):
    with archive.open("rb") as src:
        require(archive.stat().st_size == spec["bytes"] and hashlib.file_digest(src, "sha256").hexdigest() == spec["zip"],
                "Archive size or SHA-256 differs")
    with zipfile.ZipFile(archive) as zipped:
        raw = zipped.read(MANIFEST)
        require(hashlib.sha256(raw).hexdigest() == spec["manifest"], "Manifest digest differs")
        manifest = json.loads(raw)
        expected = {"dist/" + r["path"]: (r["bytes"], r["sha256"]) for r in manifest["files"]}
        require(manifest["gitSha"] == spec["source"] and len(expected) == len(manifest["files"]) == 436,
                "Source or number of production files differs")
        expected[MANIFEST] = (len(raw), spec["manifest"])
        require(len(zipped.namelist()) == len(expected) and set(zipped.namelist()) == expected.keys(),
                "Unexpected, duplicate or missing archive file")
        for member in zipped.infolist():
            name = member.filename
            path = PurePosixPath(name)
            size, sha = expected[name]
            require(not path.is_absolute() and path.as_posix() == name and ".." not in path.parts
                    and "\\" not in name and member.file_size == size
                    and stat.S_IFMT(member.external_attr >> 16) in (0, stat.S_IFREG), "Unsafe archive member")
            with zipped.open(member) as src:
                require(hashlib.file_digest(src, "sha256").hexdigest() == sha, "Archive member content differs")
            if dest is not None:
                item = dest / name
                item.parent.mkdir(parents=True, exist_ok=True)
                with zipped.open(member) as src, item.open("xb") as out:
                    shutil.copyfileobj(src, out)
    return {**spec, "files": 436}


def main():
    require(os.environ["GITHUB_REPOSITORY"] == "lovitus/hellowords", "Unexpected repository")
    temp = Path(os.environ["RUNNER_TEMP"])
    evidence = temp / "evidence"
    evidence.mkdir(exist_ok=True)
    endpoints = {kind: f"{API}/{spec['artifact']}" for kind, spec in EXPECTED.items()}
    # Verify both metadata records before requesting either ZIP.
    for kind, endpoint in endpoints.items():
        payload = subprocess.check_output(["gh", "api", endpoint], timeout=35)
        verify_metadata(json.loads(payload), EXPECTED[kind])
    for kind, spec in EXPECTED.items():
        archive = temp / f"original-{kind}.zip"
        with archive.open("xb") as out:
            subprocess.run(["gh", "api", endpoints[kind] + "/zip"], check=True, stdout=out, timeout=150)
        dest = Path("product" if kind == "baseline" else "original-candidate")
        receipt = verify_zip(archive, spec, dest)
        (evidence / (kind + "-archive.json")).write_text(json.dumps(receipt) + "\n")
    with (evidence / "baseline-reference.json").open("x") as out:
        subprocess.run([sys.executable, str(HERE / "check-checkpoint-content.py"), "baseline"],
                       cwd="product", stdout=out, check=True)


if __name__ == "__main__":
    main()
