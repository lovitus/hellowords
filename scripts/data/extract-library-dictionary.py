"""Refresh the shipped dictionary supplement from the project's two pinned upstream files."""

import argparse
import csv
import hashlib
import json
import re
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public/data"
ECDICT = "1a6947e04785db63613a92e14903cdae7954f7e84860b10e68e5c7cbb3f9c3cf"
WORDNET = "cbda5ea6eef7f36a97a43d4a75f85e07fccbb4f23657d27b4ccbc93e2646ab59"


def pinned(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected upstream digest: {path.name}")
    return path


def json_data(path):
    return json.loads((DATA / path).read_text())


def pronunciations(path):
    wanted = set()
    for entry in json_data("scenes/manifest.json")["scenes"]:
        scene = json_data(f"scenes/{entry['id']}.json")
        for term in [*scene["labels"], *scene.get("relatedWords", [])]:
            word = term["word"].lower()
            wanted.add(word)
            wanted.update(re.findall(r"[a-z]+(?:'[a-z]+)?", word))
    with path.open(encoding="utf-8-sig", newline="") as source:
        return {row["word"]: row["phonetic"].strip() for row in csv.DictReader(source)
                if row["word"] in wanted and row["phonetic"].strip()}


def dictionary_senses(path):
    atlas = runpy.run_path(str(ROOT / "scripts/semantic-generate.py"))
    _, synsets, _ = atlas["parse_wordnet"](path)
    senses = {}
    for shard in json_data("semantic/manifest.json")["shards"]:
        for node in json_data(f"semantic/{shard['path']}")["nodes"]:
            if not node.get("wordnetSynset") or node["relation"] not in ("concept", "inflection"):
                continue
            offset, pos = node["wordnetSynset"].split("-")
            synset = synsets.get((pos, offset))
            if not synset:
                continue
            names = {name.replace("_", " ") for name in synset["words"]}
            lookup = {node["word"].lower(), node["lemma"].lower()}
            if not lookup.intersection(names):
                continue
            # A quoted usage belongs to this sense only if it contains this actual display word.
            gloss = synset["gloss"].strip()
            definition = re.split(r';\s*"', gloss, maxsplit=1)[0].strip()
            if not definition or len(definition) > 350:
                continue
            examples = re.findall(r'"([^"]+)"', gloss)
            word = re.compile(r"\b" + re.escape(node["word"]) + r"\b", re.I)
            example = next((text for text in examples if len(text) <= 160 and word.search(text)), "")
            senses[node["id"]] = [definition, example] if example else [definition]
    return senses


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("ecdict", type=Path)
    args.add_argument("wordnet", type=Path)
    options = args.parse_args()
    data = {
        "sources": {"ecdictSha256": ECDICT, "wordnetSha256": WORDNET},
        "phonetics": pronunciations(pinned(options.ecdict, ECDICT)),
        "senses": dictionary_senses(pinned(options.wordnet, WORDNET)),
    }
    output = Path(__file__).with_name("library-dictionary.json")
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n")
