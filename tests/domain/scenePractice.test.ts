import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { workflowPractice } from "../../scripts/data/scene-workflow-practice.mjs";

test("workflow examples resolve against the authored scene vocabulary after normalization", async () => {
  for (const [sceneId, examples] of Object.entries(workflowPractice)) {
    const scene = JSON.parse(await readFile(new URL(`../../public/data/scenes/${sceneId}.json`, import.meta.url), "utf8")) as {
      labels: readonly { word: string }[];
      relatedWords?: readonly { word: string }[];
    };
    const authoredTerms = new Set([
      ...scene.labels,
      ...(scene.relatedWords ?? []),
    ].map(({ word }) => word.trim().toLocaleLowerCase()));
    for (const term of Object.keys(examples)) {
      assert.ok(
        authoredTerms.has(term.trim().toLocaleLowerCase()),
        `${sceneId} workflow example does not resolve to an authored term: ${term}`,
      );
    }
  }
});
