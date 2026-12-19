import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import sharpModule from "sharp";

interface ImagePipeline {
  metadata(): Promise<{ readonly format?: string; readonly width?: number; readonly height?: number }>;
}

const decodeImage = sharpModule as unknown as (input: string | Buffer) => ImagePipeline;
const projectRoot = resolve(import.meta.dirname, "../..");
const sceneRoot = resolve(projectRoot, "public/data/scenes");

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(resolve(sceneRoot, file), "utf8")) as T;
}

test("baggage claim pairs 84 photographed objects and parts with 48 index entries", async () => {
  const scene = await readJson<{
    id: string;
    parentId: string;
    asset: string;
    width: number;
    height: number;
    labels: Array<{ id: string; word: string; minLevel: number; sourceVisualRegion: string; lexemeId?: string }>;
    relatedWords: Array<{ id: string; word: string }>;
    visualRegions: Array<{ id: string }>;
    detailZones: Array<{ id: string; labelIds: string[] }>;
    portals: Array<{ childSceneId: string }>;
    anchorAudit: {
      status: string;
      policy: string;
      reviewedAssetSha256: string;
      previousLabelCount: number;
      retainedLabelCount: number;
      removedLabelCount: number;
    };
  }>("baggage-claim.json");
  assert.equal(scene.id, "baggage-claim");
  assert.equal(scene.parentId, "airport");
  assert.deepEqual([scene.width, scene.height], [1_600, 900]);
  assert.equal(scene.labels.length, 84);
  assert.equal(scene.relatedWords.length, 48);
  assert.ok(scene.labels.some(label => label.word === "arrival wall display"));
  assert.ok(scene.relatedWords.some(term => term.word === "reclaim display screen"));
  assert.ok(scene.relatedWords.every(word => !("x" in word) && !("y" in word)));
  assert.equal(new Set([...scene.labels, ...scene.relatedWords].map(word => word.id)).size, 132);
  assert.equal(scene.visualRegions.length, scene.labels.length + scene.portals.length);
  assert.deepEqual(scene.detailZones.map((zone) => [zone.id, zone.labelIds.length]), [
    ["baggage-claim-zone-reclaim-carousel", 13],
    ["baggage-claim-zone-luggage-detail", 26],
    ["baggage-claim-zone-arrival-facilities", 21],
    ["baggage-claim-zone-customs-inspection", 15],
    ["baggage-claim-zone-reception-and-architecture", 9],
  ]);
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((level) => scene.labels.filter((label) => label.minLevel === level).length),
    [18, 21, 24, 14, 7],
  );
  assert.deepEqual(
    scene.portals.map(({ childSceneId }) => childSceneId),
    ["airport-customs-hall", "baggage-service-desk"],
  );
  assert.ok(["image-reviewed", "human-verified"].includes(scene.anchorAudit.status));
  assert.equal(scene.anchorAudit.policy, "visible-object-or-part-only");
  // Twenty searchable terms and six historical removals once had anchors.
  assert.equal(scene.anchorAudit.retainedLabelCount, scene.labels.length);
  assert.equal(scene.anchorAudit.previousLabelCount - scene.anchorAudit.retainedLabelCount, 26);
  assert.equal(scene.anchorAudit.removedLabelCount, 26);

  const assetPath = resolve(projectRoot, "public", scene.asset.replace(/^\//u, ""));
  const bytes = await readFile(assetPath);
  const metadata = await decodeImage(bytes).metadata();
  assert.equal(metadata.format, "jpeg");
  assert.deepEqual([metadata.width, metadata.height], [1_600, 900]);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), scene.anchorAudit.reviewedAssetSha256);

  const manifest = await readJson<{ scenes: Array<{ id: string }> }>("manifest.json");
  const existingWords = new Set<string>();
  for (const entry of manifest.scenes.filter(({ id }) => id !== scene.id)) {
    const other = await readJson<{ labels: Array<{ word: string }> }>(`${entry.id}.json`);
    for (const label of other.labels) existingWords.add(label.word.toLocaleLowerCase());
  }
  const words = new Set([...scene.labels, ...scene.relatedWords].map((label) => label.word.toLocaleLowerCase()));
  assert.equal(words.size, 132);
  const repeatedWords = [...words].filter(word => existingWords.has(word)).sort();
  assert.deepEqual(repeatedWords, ["pocket", "window"]);
  assert.deepEqual(
    scene.labels.filter(label => repeatedWords.includes(label.word)).map(label => label.lexemeId),
    ["en-62f5d588fd39c2bb", "en-44ff7b02c80d38b2"],
  );
  const zoneIds = new Set(scene.detailZones.flatMap((zone) => zone.labelIds));
  assert.equal(zoneIds.size, scene.labels.length);
  for (const label of scene.labels) assert.ok(zoneIds.has(label.id), `${label.id} has a detail zone`);
});

test("airport exposes baggage claim through one reviewed arrival-side portal", async () => {
  type Rect = { x: number; y: number; width: number; height: number };
  const airport = await readJson<{
    portals: Array<Rect & { childSceneId: string; sourceVisualRegion: string }>;
    visualRegions: Array<Rect & { id: string }>;
  }>("airport.json");
  const entrances = airport.portals.filter(portal => portal.childSceneId === "baggage-claim");
  assert.equal(entrances.length, 1);
  const [entrance] = entrances;
  const contains = (r: Rect, x: number, y: number) =>
    x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
  for (const [x, y] of [[1188, 476], [1269, 459], [1199, 533]]) {
    assert.ok(!contains(entrance, x, y), "looking at the aircraft or seats must not open baggage claim");
  }
  for (const [x, y] of [[1216, 739], [1450, 789], [1505, 856]]) {
    assert.ok(contains(entrance, x, y), "the foreground cases and belt lead to baggage claim");
  }
  const region = airport.visualRegions.find(item => item.id === entrance.sourceVisualRegion);
  assert.ok(region && contains(region, entrance.x, entrance.y)
    && contains(region, entrance.x + entrance.width, entrance.y + entrance.height));
  assert.deepEqual(entrance, {
    id: "enter-baggage-claim",
    label: "Enter baggage claim",
    translation: "进入行李提取区",
    childSceneId: "baggage-claim",
    sourceVisualRegion: "baggage-claim",
    x: 1130,
    y: 646,
    width: 430,
    height: 214,
    enterScale: 3.4,
  });
});
