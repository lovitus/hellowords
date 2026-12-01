"""Seal the actual content delta and prove every shipped photo and data file matches candidate Git."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
BASE = json.loads((HERE / "zoom-baseline.json").read_bytes())["source"]
PUBLIC = ("public/data", "public/scenes")


def git(*args):
    return subprocess.check_output(["git", *args])


def scene_files(sha):
    rows = {}
    for line in git("ls-tree", "-rz", sha, "--", *PUBLIC).split(b"\0"):
        if not line:
            continue
        info, path = line.split(b"\t", 1)
        mode, kind, blob = info.split()
        if kind != b"blob" or mode not in {b"100644", b"100755"}:
            raise ValueError("Unexpected file type in shipped source")
        rows[path.decode()] = blob.decode()
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("candidate")
    parser.add_argument("--shipped", action="store_true")
    args = parser.parse_args()
    candidate = args.candidate
    if git("show", "-s", "--format=%P", candidate).decode().strip() != BASE:
        raise ValueError("Wrong parent for the frozen product")
    subprocess.run(["git","diff","--quiet",BASE,candidate,"--","tests/perf","playwright.config.ts",
                    "package.json","package-lock.json"],check=True)
    if not git("diff","--name-only",BASE,candidate,"--","app/components/SceneViewport.tsx").strip():
        raise ValueError("The candidate has no scene viewport change")
    old, new = (scene_files(sha) for sha in (BASE, candidate))
    changed = {p: [old.get(p), new.get(p)] for p in sorted(old.keys() | new.keys()) if old.get(p) != new.get(p)}
    changed_paths = [p.decode() for p in git("diff", "--name-only", "--no-renames", "-z", BASE, candidate).split(b"\0") if p]
    folded_map = json.loads((HERE / "folded-map-case.json").read_bytes())
    if "tests/e2e/" + folded_map["file"] not in changed_paths:
        raise ValueError("The candidate does not contain the folded minimap regression")
    def blobs(sha):
        entries = git("ls-tree", "-rz", sha, "--", *changed_paths).split(b"\0")
        return {p.decode(): head.split()[2].decode() for entry in entries if entry for head, p in [entry.split(b"\t", 1)]}
    old_blobs, new_blobs = blobs(BASE), blobs(candidate)
    result = {"base": BASE, "candidate": candidate, "changedPublicAssets": changed,
              "changedSource": {p: [old_blobs.get(p), new_blobs.get(p)] for p in changed_paths},
              "contentCount": len(new), "frozenPerformanceHarness": True,
              "publicTreeSha256": hashlib.sha256(json.dumps(new, sort_keys=True,separators=(",",":")).encode()).hexdigest()}
    if args.shipped:
        manifest = json.loads(Path("artifacts/build/dist-manifest.json").read_bytes())
        if manifest["gitSha"] != candidate:
            raise ValueError("Mismatched candidate in the production manifest")
        shipped = {f["path"].removeprefix("client/"): f for f in manifest["files"]
                   if f["path"].startswith(("client/data/","client/scenes/"))}
        if {"public/" + name for name in shipped} != new.keys():
            raise ValueError("Missing or unexpected shipped scene or data file")
        algo = git("rev-parse","--show-object-format").decode().strip()
        for name in shipped:
            data = (Path("dist/client") / name).read_bytes()
            if hashlib.new(algo, f"blob {len(data)}\0".encode() + data).hexdigest() != new["public/" + name]:
                raise ValueError(f"Shipped file differs from frozen source: {name}")
        result["shippedCount"] = len(shipped)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
