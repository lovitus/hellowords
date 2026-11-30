import hashlib
import json
from pathlib import Path
import sys


manifest = Path("artifacts/build/dist-manifest.json").read_bytes()
manifest_digest = hashlib.sha256(manifest).hexdigest()
if len(sys.argv) == 3:
    assert manifest_digest == sys.argv[2], "archived manifest digest differs"
data = json.loads(manifest)
assert data["gitSha"] == sys.argv[1], "product commit differs"
root = Path("dist")
inventory = {entry["path"]: entry for entry in data["files"]}
assert len(inventory) == len(data["files"]) > 0, "empty inventory or duplicate manifest entry"
actual = set()
for item in root.rglob("*"):
    assert not item.is_symlink(), "unexpected symbolic link in production"
    if item.is_dir():
        continue
    assert item.is_file(), "unexpected file type in production"
    name = item.relative_to(root).as_posix()
    actual.add(name)
    assert name in inventory, "unlisted production file"
    assert item.stat().st_size == inventory[name]["bytes"], "production file length differs"
    with item.open("rb") as stream:
        assert hashlib.file_digest(stream, "sha256").hexdigest() == inventory[name]["sha256"], "production file digest differs"
assert actual == inventory.keys(), "missing production file"
print(json.dumps({"files": len(actual), "manifestSha256": manifest_digest, "gitSha": data["gitSha"]}))
