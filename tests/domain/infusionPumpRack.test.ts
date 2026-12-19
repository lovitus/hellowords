import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import sharpModule from "sharp";

const projectRoot = resolve(import.meta.dirname, "../..");
const sceneRoot = resolve(projectRoot, "public/data/scenes");
const readJson = async <T>(name: string): Promise<T> => JSON.parse(await readFile(resolve(sceneRoot, name), "utf8")) as T;
const decodeImage = sharpModule as unknown as (input: string | Buffer) => {
  metadata(): Promise<{ format?: string; width?: number; height?: number; channels?: number }>;
  removeAlpha(): { raw(): { toBuffer(options: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }> } };
};

interface Region {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface PumpRackScene {
  readonly id: string;
  readonly parentId: string;
  readonly asset: string;
  readonly width: number;
  readonly height: number;
  readonly labels: readonly { id: string; word: string; x: number; y: number; minLevel: number; sourceVisualRegion: string }[];
  readonly relatedWords: readonly { id: string; word: string }[];
  readonly visualRegions: readonly Region[];
  readonly detailZones: readonly { id: string; x: number; y: number; width: number; height: number; labelIds: readonly string[] }[];
  readonly portals: readonly unknown[];
  readonly anchorAudit: { status: string; policy: string; reviewedAsset: string; reviewedAssetSha256: string; retainedLabelCount: number };
}

test("the infusion pump rack keeps all 150 terms and anchors the 109 visible features", async () => {
  const scene = await readJson<PumpRackScene>("infusion-pump-rack.json");
  assert.deepEqual(
    [scene.id, scene.parentId, scene.asset],
    ["infusion-pump-rack", "bedside-monitor-station", "/scenes/infusion-pump-rack-premium-v1.jpg"],
  );
  assert.deepEqual([scene.width, scene.height], [1600, 900]);
  const allTerms = [...scene.labels, ...scene.relatedWords];
  assert.deepEqual([scene.labels.length, scene.relatedWords.length], [109, 41]);
  assert.equal(new Set(allTerms.map(({ word }) => word)).size, 150);
  assert.equal(new Set(allTerms.map(({ id }) => id)).size, 150);
  assert.equal(new Set(scene.labels.map(({ x, y }) => `${x},${y}`)).size, scene.labels.length);
  assert.equal(scene.visualRegions.length, scene.labels.length);
  for (const [word, x, y] of [
    ["Syringe pump barrel cradle", 799, 657],
    ["Ventilator blank screen", 1345, 485],
    ["Suction canister lid", 1143, 624],
  ] as const) {
    const label = scene.labels.find((entry) => entry.word === word);
    assert.ok(label, word);
    assert.deepEqual([label.x, label.y], [x, y], word);
  }
  const indexed = new Set(scene.relatedWords.map(({ word }) => word));
  for (const word of ["Headwall oxygen outlet", "Top pump access door", "Ventilator green control panel"]) {
    assert.ok(indexed.has(word), `${word} remains in the scene index`);
  }
  assert.deepEqual(scene.detailZones.map(({ id, labelIds }) => [id, labelIds.length]), [
    ["infusion-pump-rack-zone-upper-pump-modules", 21],
    ["infusion-pump-rack-zone-lower-pump-and-carrier", 18],
    ["infusion-pump-rack-zone-carrier-and-tubing", 17],
    ["infusion-pump-rack-zone-headwall-and-bedside", 27],
    ["infusion-pump-rack-zone-airway-and-suction", 15],
    ["infusion-pump-rack-zone-rear-bay-and-clinical-cart", 11],
  ]);
  assert.deepEqual([0, 1, 2, 3, 4].map((level) => scene.labels.filter(({ minLevel }) => minLevel === level).length), [29, 22, 29, 23, 6]);
  assert.equal(new Set(scene.detailZones.flatMap(({ labelIds }) => labelIds)).size, scene.labels.length);
  assert.deepEqual(scene.portals, []);
  assert.equal(scene.anchorAudit.status, "image-reviewed");
  assert.equal(scene.anchorAudit.policy, "visible-object-or-part-only");
  assert.equal(scene.anchorAudit.reviewedAsset, scene.asset);
  assert.equal(scene.anchorAudit.retainedLabelCount, scene.labels.length);

  const regions = new Map(scene.visualRegions.map((region) => [region.id, region]));
  for (const label of scene.labels) {
    const region = regions.get(label.sourceVisualRegion);
    assert.ok(region, `${label.word} keeps a pixel-audit region`);
    assert.ok(label.x >= region.x && label.x <= region.x + region.width, `${label.word} x`);
    assert.ok(label.y >= region.y && label.y <= region.y + region.height, `${label.word} y`);
    const zone = scene.detailZones.find(({ labelIds }) => labelIds.includes(label.id));
    assert.ok(zone, `${label.word} belongs to a detail zone`);
    assert.ok(label.x >= zone.x && label.x <= zone.x + zone.width, `${label.word} zone x`);
    assert.ok(label.y >= zone.y && label.y <= zone.y + zone.height, `${label.word} zone y`);
  }

  const sceneWords = new Set(allTerms.map(({ word }) => word.trim().toLocaleLowerCase("en-US")));
  const existingWords = new Set<string>();
  for (const file of (await readdir(sceneRoot)).filter((name) => name.endsWith(".json") && name !== "infusion-pump-rack.json")) {
    const other = JSON.parse(await readFile(resolve(sceneRoot, file), "utf8")) as { labels?: readonly { word: string }[] };
    for (const label of other.labels ?? []) existingWords.add(label.word.trim().toLocaleLowerCase("en-US"));
  }
  assert.deepEqual([...sceneWords].filter((word) => existingWords.has(word)), []);

  const assetBytes = await readFile(resolve(projectRoot, "public", scene.asset.slice(1)));
  assert.equal(createHash("sha256").update(assetBytes).digest("hex"), scene.anchorAudit.reviewedAssetSha256);
  const assetMetadata = await decodeImage(assetBytes).metadata();
  assert.deepEqual(
    { format: assetMetadata.format, width: assetMetadata.width, height: assetMetadata.height, channels: assetMetadata.channels },
    { format: "jpeg", width: 1600, height: 900, channels: 3 },
  );

  const sourceBytes = await readFile(resolve(projectRoot, "scripts/assets/infusion-pump-rack-v1.png"));
  assert.equal(createHash("sha256").update(sourceBytes).digest("hex"), "58e10b6cf62ecfd358804fb61d0f96be73f3e74e69a376e73e77e46834847f80");
  const sourceMetadata = await decodeImage(sourceBytes).metadata();
  assert.deepEqual(
    { format: sourceMetadata.format, width: sourceMetadata.width, height: sourceMetadata.height, channels: sourceMetadata.channels },
    { format: "png", width: 1672, height: 941, channels: 3 },
  );
});

async function measure(file: string) {
  const { data, info } = await decodeImage(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 3);
  const pixels = info.width * info.height;
  let luminance = 0;
  let dark = 0;
  let deepDark = 0;
  let chroma = 0;
  const channelSums = [0, 0, 0];
  for (let index = 0; index < data.length; index += 3) {
    const red = data[index];
    const green = data[index + 1];
    const blue = data[index + 2];
    const y = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    luminance += y;
    if (y < 64) dark += 1;
    if (y < 32) deepDark += 1;
    chroma += (Math.max(red, green, blue) - Math.min(red, green, blue)) / 255;
    channelSums[0] += red;
    channelSums[1] += green;
    channelSums[2] += blue;
  }
  const channelMeans = channelSums.map((sum) => sum / pixels);
  return {
    meanLuminance: luminance / pixels,
    darkFraction: dark / pixels,
    deepDarkFraction: deepDark / pixels,
    meanChroma: chroma / pixels,
    channelMeanSpread: Math.max(...channelMeans) - Math.min(...channelMeans),
  };
}

test("the infusion-pump raster stays bright and readable for dense labels", async () => {
  const metrics = await measure(resolve(projectRoot, "public/scenes/infusion-pump-rack-premium-v1.jpg"));
  assert.ok(metrics.meanLuminance >= 130, `infusion pump mean luminance is ${metrics.meanLuminance.toFixed(2)}`);
  assert.ok(metrics.meanLuminance <= 180, `infusion pump mean luminance is ${metrics.meanLuminance.toFixed(2)}`);
  assert.ok(metrics.darkFraction <= 0.12, `infusion pump dark fraction is ${metrics.darkFraction.toFixed(4)}`);
  assert.ok(metrics.deepDarkFraction <= 0.05, `infusion pump deep-dark fraction is ${metrics.deepDarkFraction.toFixed(4)}`);
  assert.ok(metrics.meanChroma >= 0.05, `infusion pump mean chroma is ${metrics.meanChroma.toFixed(4)}`);
  assert.ok(metrics.meanChroma <= 0.16, `infusion pump mean chroma is ${metrics.meanChroma.toFixed(4)}`);
  assert.ok(metrics.channelMeanSpread <= 20, `infusion pump channel spread is ${metrics.channelMeanSpread.toFixed(2)}`);
});

test("the bedside monitor station exposes one bounded pump-rack entrance", async () => {
  const parent = await readJson<{
    readonly portals: readonly { childSceneId: string; sourceVisualRegion: string; x: number; y: number; width: number; height: number }[];
    readonly visualRegions: readonly Region[];
  }>("bedside-monitor-station.json");
  const portal = parent.portals.find(({ childSceneId }) => childSceneId === "infusion-pump-rack");
  assert.ok(portal);
  assert.deepEqual([portal.x, portal.y, portal.width, portal.height], [803, 124, 220, 296]);
  const region = parent.visualRegions.find(({ id }) => id === portal.sourceVisualRegion);
  assert.ok(region);
  assert.deepEqual([region.x, region.y, region.width, region.height], [portal.x, portal.y, portal.width, portal.height]);
});
