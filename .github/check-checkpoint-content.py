"""Validate the candidate's photo/data boundary or the recreated 4254 browser assets."""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

BASE = "2ccc785465cf7062216b70e7c735c1fa6f8729b1"
scenes = ("security-checkpoint", "boarding-gate")
if sys.argv[1] == "candidate":
    candidate = sys.argv[2]
    names = subprocess.check_output(["git", "diff", "--name-only", BASE, candidate, "--",
                                     "public/scenes", "public/data/scenes"],text=True).splitlines()
    allowed = {f"public/data/scenes/{scene}.json" for scene in scenes}
    if set(names)-allowed or "public/data/scenes/security-checkpoint.json" not in names:
        sys.exit("Unexpected scene data changes, or missing corrected checkpoint")
    for filename in names:
        old, new = (json.loads(subprocess.check_output(["git", "show", f"{sha}:{filename}"])) for sha in (BASE,candidate))
        for field in ("id","asset","width","height","parentId","portals"):
            if old.get(field)!=new.get(field):
                sys.exit(f"Scene identity, photograph or entrance changed: {filename}, {field}")
    unchanged = ["tests/perf","playwright.config.ts","package-lock.json","package.json"]
    subprocess.run(["git","diff","--exit-code",BASE,candidate,"--",*unchanged],check=True,stdout=subprocess.DEVNULL)
    details = {"changedSceneData":names,"photosPreserved":True,"frozenPerformanceHarness":True}
    if sys.argv[3:] == ["--shipped"]:
        subprocess.run(["git","diff","--quiet",candidate,"--","public/scenes","public/data/scenes"], check=True)
        manifest = json.loads(Path("artifacts/build/dist-manifest.json").read_bytes())
        if manifest["gitSha"] != candidate:
            sys.exit("Unexpected candidate build")
        tracked = subprocess.check_output(["git","ls-tree","-r","--name-only",candidate,"--",
                                           "public/scenes","public/data/scenes"],text=True).splitlines()
        frozen = {"public/" + f["path"][len("client/"):]: f["sha256"] for f in manifest["files"]
                  if f["path"].startswith(("client/scenes/","client/data/scenes/"))}
        if len(tracked) != 263 or set(tracked) != set(frozen):
            sys.exit("Shipped scene file inventory differs from the frozen source")
        for name in tracked:
            if hashlib.sha256(Path(name).read_bytes()).hexdigest() != frozen[name]:
                sys.exit(f"Frozen source differs from shipped scene file: {name}")
        details["verifiedShippedSceneFiles"] = len(frozen)
    print(json.dumps(details))
elif sys.argv[1] == "baseline":
    data = json.loads(Path("artifacts/build/dist-manifest.json").read_bytes())
    expected = {
        "scriptsAndStyles": (7,"1f93ec575df69497be84f8ef8b8029747334944b9171841c321b06d6df38012f"),
        "photos": (137,"e1b8493e919b734ef65c9c3b8ff5351c5ede5a12411ba452bf55043886fcdc1b"),
        "sceneData": (126,"20d64b0012960bf20fafd4148ad1974a46f73daa3c8522ecb4f8a96e2e585de5"),
    }
    groups = {"scriptsAndStyles":("client/_next/static/chunks/","client/_next/static/css/"),
              "photos":("client/scenes/",),"sceneData":("client/data/scenes/",)}
    assert data["gitSha"] == BASE
    actual = {}
    for key,prefixes in groups.items():
        rows=sorted([f["path"],f["sha256"]] for f in data["files"] if f["path"].startswith(prefixes))
        digest=hashlib.sha256(json.dumps(rows,separators=(",",":")).encode()).hexdigest()
        if (len(rows),digest)!=expected[key]:
            sys.exit(f"Rebuilt 4254 {key} differ from the archived product")
        actual[key]={"count":len(rows),"sha256":digest}
    # The framework generates a fresh UUID directory for these two small client manifests.
    manifests = sorted((r["path"].rsplit("/",1)[1],r["sha256"]) for r in data["files"]
                       if re.fullmatch(r"client/_next/static/[0-9a-f-]+/_(build|ssg)Manifest\.js",r["path"]))
    reference=[
        ["_buildManifest.js","47f02b34be6dc481257b6efce4c19e19111f37ef5c437f8ffed44f0da97fa9bb"],
        ["_ssgManifest.js","653f3e53e89b4f8548ff86c19e92bb3c6b84b6be7485a320b1e00893ed877479"],
    ]
    if [list(r) for r in manifests]!=reference:
        sys.exit("Rebuilt browser entry manifests differ")
    print(json.dumps({"gitSha":BASE,**actual,"frameworkManifests":2}))
else:
    sys.exit("Expected baseline or candidate")
