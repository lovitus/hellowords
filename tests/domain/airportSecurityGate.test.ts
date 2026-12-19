import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import sharpModule from "sharp";

const projectRoot = resolve(import.meta.dirname, "../..");
const sceneRoot = resolve(projectRoot, "public/data/scenes");
const decodeImage = sharpModule as unknown as (input: string | Buffer) => {
  metadata(): Promise<{ format?: string; width?: number; height?: number }>;
};

interface Label {
  readonly id: string;
  readonly word: string;
  readonly lexemeId?: string;
  readonly x: number;
  readonly y: number;
  readonly minLevel: number;
  readonly sourceVisualRegion: string;
}

interface Scene {
  readonly id: string;
  readonly parentId: string;
  readonly asset: string;
  readonly width: number;
  readonly height: number;
  readonly labels: readonly Label[];
  readonly relatedWords?: readonly { readonly id: string; readonly word: string }[];
  readonly visualRegions: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }[];
  readonly detailZones: readonly { readonly id: string; readonly labelIds: readonly string[] }[];
  readonly portals: readonly {
    readonly id: string;
    readonly label: string;
    readonly translation: string;
    readonly childSceneId: string;
    readonly sourceVisualRegion: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly enterScale: number;
  }[];
  readonly anchorAudit: {
    readonly status: string;
    readonly policy: string;
    readonly reviewedAsset: string;
    readonly reviewedAssetSha256: string;
    readonly previousLabelCount: number;
    readonly retainedLabelCount: number;
    readonly removedLabelCount: number;
  };
}

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(resolve(sceneRoot, file), "utf8")) as T;
}

async function assertReviewedScene(scene: Scene, expected: {
  readonly id: string;
  readonly parentId: string;
  readonly asset: string;
  readonly sha256: string;
  readonly labelCount: number;
  readonly relatedCount: number;
  readonly removedLabelCount: number;
  readonly reviewStatuses: readonly string[];
  readonly zoneIds: readonly string[];
  readonly zoneSizes: readonly number[];
  readonly lodCounts: readonly number[];
  readonly sourceAsset: string;
  readonly sourceSha256: string;
  readonly sourceWidth: number;
  readonly sourceHeight: number;
}): Promise<void> {
  assert.equal(scene.id, expected.id);
  assert.equal(scene.parentId, expected.parentId);
  assert.equal(scene.asset, expected.asset);
  assert.deepEqual([scene.width, scene.height], [1_600, 900]);
  assert.equal(scene.labels.length, expected.labelCount);
  const relatedWords = scene.relatedWords ?? [];
  assert.equal(relatedWords.length, expected.relatedCount);
  const vocabulary = [...scene.labels, ...relatedWords];
  assert.equal(new Set(vocabulary.map(({ id }) => id)).size, vocabulary.length);
  assert.equal(new Set(vocabulary.map(({ word }) => word.toLowerCase())).size, vocabulary.length);
  assert.equal(scene.visualRegions.length, expected.labelCount + scene.portals.length);
  assert.deepEqual(scene.detailZones.map(({ id, labelIds }) => [id, labelIds.length]), expected.zoneIds.map((zoneId, index) => [
    `${scene.id}-zone-${zoneId}`,
    expected.zoneSizes[index],
  ]));
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((level) => scene.labels.filter(({ minLevel }) => minLevel === level).length),
    expected.lodCounts,
  );
  assert.ok(expected.reviewStatuses.includes(scene.anchorAudit.status), `unexpected review status for ${scene.id}`);
  assert.equal(scene.anchorAudit.policy, "visible-object-or-part-only");
  assert.equal(scene.anchorAudit.reviewedAsset, expected.asset);
  assert.equal(scene.anchorAudit.reviewedAssetSha256, expected.sha256);
  assert.equal(scene.anchorAudit.retainedLabelCount, expected.labelCount);
  // Travel vocabulary added to the index has never had a photo anchor.
  assert.equal(scene.anchorAudit.previousLabelCount, expected.labelCount + expected.removedLabelCount);
  assert.equal(scene.anchorAudit.removedLabelCount, expected.removedLabelCount);

  const regions = new Map(scene.visualRegions.map((region) => [region.id, region]));
  for (const label of scene.labels) {
    const region = regions.get(label.sourceVisualRegion);
    assert.ok(region, `${label.id} keeps a pixel-audit region`);
    assert.ok(label.x >= region.x && label.x <= region.x + region.width, `${label.id} x`);
    assert.ok(label.y >= region.y && label.y <= region.y + region.height, `${label.id} y`);
  }
  const zoneLabelIds = new Set(scene.detailZones.flatMap(({ labelIds }) => labelIds));
  assert.equal(zoneLabelIds.size, expected.labelCount);
  for (const label of scene.labels) assert.ok(zoneLabelIds.has(label.id), `${label.id} has a detail zone`);

  const assetPath = resolve(projectRoot, "public", scene.asset.slice(1));
  const assetBytes = await readFile(assetPath);
  assert.equal(createHash("sha256").update(assetBytes).digest("hex"), expected.sha256);
  const metadata = await decodeImage(assetBytes).metadata();
  assert.deepEqual(
    { format: metadata.format, width: metadata.width, height: metadata.height },
    { format: "jpeg", width: 1_600, height: 900 },
  );
  const sourceBytes = await readFile(resolve(projectRoot, expected.sourceAsset));
  assert.equal(createHash("sha256").update(sourceBytes).digest("hex"), expected.sourceSha256);
  const sourceMetadata = await decodeImage(sourceBytes).metadata();
  assert.deepEqual(
    { format: sourceMetadata.format, width: sourceMetadata.width, height: sourceMetadata.height },
    { format: "png", width: expected.sourceWidth, height: expected.sourceHeight },
  );
}

test("airport security separates photographed objects from searchable equipment and procedure terms", async () => {
  const scene = await readJson<Scene>("security-checkpoint.json");
  await assertReviewedScene(scene, {
    id: "security-checkpoint",
    parentId: "airport",
    asset: "/scenes/airport-security-checkpoint-premium-v1.jpg",
    sha256: "8a12c6f335b1107d676112bf52033cc30d51aa352e9fbacf0bde609a3ef85e20",
    labelCount: 77,
    relatedCount: 92,
    removedLabelCount: 66,
    reviewStatuses: ["image-reviewed", "human-verified"],
    zoneIds: ["queue-divestiture", "document-check", "ct-screening", "secondary-inspection", "sterile-exit"],
    zoneSizes: [18, 11, 13, 15, 20],
    lodCounts: [10, 10, 16, 21, 20],
    sourceAsset: "scripts/assets/airport-security-checkpoint-v1.png",
    sourceSha256: "adaa3e827861232004337543ba3880a8c93dbcf3d474842876bcaa4abdf7f022",
    sourceWidth: 1_672,
    sourceHeight: 941,
  });
  assert.deepEqual(scene.labels.filter(({ lexemeId }) => lexemeId).map(({ word }) => word).sort(),
    ["blue", "frame", "glass", "keyboard", "mat", "rim", "stack", "yellow"]);
  assert.deepEqual(scene.portals, [
    {
      id: "enter-carry-on-baggage-scanner",
      label: "Inspect the carry-on baggage scanner",
      translation: "查看随身行李扫描器",
      childSceneId: "carry-on-baggage-scanner",
      sourceVisualRegion: "portal-carry-on-baggage-scanner",
      x: 667,
      y: 263,
      width: 38,
      height: 32,
      portraitMarker: { x: 704, y: 284 },
      enterScale: 3.35,
    },
    {
      id: "enter-boarding-gate",
      label: "Enter the boarding gate",
      translation: "进入登机口",
      childSceneId: "boarding-gate",
      sourceVisualRegion: "portal-boarding-gate",
      x: 1_366,
      y: 338,
      width: 56,
      height: 30,
      enterScale: 3.4,
    },
  ]);
});

test("boarding gate separates photographed lounge and airside objects from index-only terms", async () => {
  const scene = await readJson<Scene>("boarding-gate.json");
  await assertReviewedScene(scene, {
    id: "boarding-gate",
    parentId: "security-checkpoint",
    asset: "/scenes/airport-boarding-gate-premium-v1.jpg",
    sha256: "12c9298681df0b7fa1f282fab91ba9af5f05f5a9ddcc16a3b51a5b9e9765436b",
    labelCount: 82,
    relatedCount: 75,
    removedLabelCount: 49,
    reviewStatuses: ["image-reviewed", "human-verified"],
    zoneIds: ["lounge", "boarding-podium", "podium-floor", "boarding-bridge", "aircraft-cabin", "airside-service"],
    zoneSizes: [21, 14, 4, 16, 17, 10],
    lodCounts: [10, 9, 22, 25, 16],
    sourceAsset: "scripts/assets/airport-boarding-gate-v1.png",
    sourceSha256: "18fc652ba8bc9a697d9afa6ca85b21f0728d0e20286484fa5902925d3f85ffc8",
    sourceWidth: 1_672,
    sourceHeight: 941,
  });
  assert.deepEqual(scene.portals.map(({ childSceneId }) => childSceneId), ["passenger-boarding-bridge", "boarding-pass-reader"]);
});

test("airport branch exposes a truthful security-to-boarding path", async () => {
  const airport = await readJson<{
    readonly portals: readonly Record<string, unknown>[];
    readonly visualRegions: readonly { readonly id: string }[];
  }>("airport.json");
  assert.deepEqual(airport.portals.find(({ childSceneId }) => childSceneId === "security-checkpoint"), {
    id: "enter-security-checkpoint",
    label: "Enter the security checkpoint",
    translation: "进入安检区",
    childSceneId: "security-checkpoint",
    sourceVisualRegion: "security-screening",
    x: 280,
    y: 250,
    width: 500,
    height: 430,
    enterScale: 3.4,
  });
  assert.ok(airport.visualRegions.some(({ id }) => id === "security-screening"));

  const manifest = await readJson<{ readonly scenes: readonly { readonly id: string; readonly title: string; readonly parentId: string | null }[] }>("manifest.json");
  assert.deepEqual(manifest.scenes.filter(({ id }) => ["security-checkpoint", "boarding-gate", "passenger-boarding-bridge"].includes(id)), [
    { id: "security-checkpoint", title: "Security checkpoint", translation: "机场安检区", parentId: "airport" },
    { id: "boarding-gate", title: "Boarding gate", translation: "登机口", parentId: "security-checkpoint" },
    { id: "passenger-boarding-bridge", title: "Passenger boarding bridge", translation: "旅客登机廊桥", parentId: "boarding-gate" },
  ]);
});
