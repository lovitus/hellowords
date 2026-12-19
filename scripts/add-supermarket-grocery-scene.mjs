import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { loadReviewedPhotoScene } from "./reviewed-photo-scene.mjs";

const projectRoot = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(projectRoot, "scripts/assets/supermarket-grocery-v1.png");
const publicAsset = resolve(projectRoot, "public/scenes/supermarket-grocery-premium-v1.jpg");
const scenePath = resolve(projectRoot, "public/data/scenes/supermarket-grocery.json");
const worldMapPath = resolve(projectRoot, "public/data/scenes/world-map.json");
const configPath = resolve(projectRoot, "scripts/data/mega-atlas-v21/scene-config.json");
const manifestPath = resolve(projectRoot, "public/data/scenes/manifest.json");

const SCENE_WIDTH = 1_600;
const SCENE_HEIGHT = 900;
const SOURCE_SHA256 = "14c8a91258539f6851144a1ac1bca3b43356ffe14226845734d9338ba6b579c9";
const PUBLIC_ASSET_SHA256 = "c5a6278b87a0b851263b6befff437ef3e54269bf4cdd980d043ab8a4e3f65414";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function writeIfChanged(path, value) {
  const next = Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
  try {
    const current = await readFile(path);
    if (Buffer.compare(current, next) === 0) return false;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(path, next);
  return true;
}

async function ensureAsset() {
  const source = await readFile(sourceAsset);
  if (sha256(source) !== SOURCE_SHA256) {
    throw new Error("supermarket source bytes changed; rerun the pixel audit before rebuilding");
  }
  const output = await sharp(source, { failOn: "error", sequentialRead: true })
    .resize({ width: SCENE_WIDTH, height: SCENE_HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: true, mozjpeg: true })
    .toBuffer();
  if (sha256(output) !== PUBLIC_ASSET_SHA256) {
    throw new Error(`supermarket JPEG is not reproducible; got ${sha256(output)}`);
  }
  try {
    const current = await readFile(publicAsset);
    if (Buffer.compare(current, output) === 0) return false;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(publicAsset, output);
  return true;
}

const supermarketPortal = {
  id: "enter-supermarket-grocery",
  label: "Explore the supermarket",
  translation: "探索超市",
  childSceneId: "supermarket-grocery",
  sourceVisualRegion: "portal-enter-supermarket-grocery",
  x: 1_045,
  y: 785,
  width: 200,
  height: 119,
  enterScale: 3.75,
};

const supermarketPortalRegion = {
  id: supermarketPortal.sourceVisualRegion,
  description: "Complete visible retail counter and produce display in the market atlas panel",
  kind: "object",
  x: supermarketPortal.x,
  y: supermarketPortal.y,
  width: supermarketPortal.width,
  height: supermarketPortal.height,
};

const supermarketConfigPortal = {
  id: supermarketPortal.id,
  label: supermarketPortal.label,
  translation: supermarketPortal.translation,
  childSceneId: supermarketPortal.childSceneId,
  x: supermarketPortal.x * 2,
  y: supermarketPortal.y * 2,
  width: supermarketPortal.width * 2,
  height: supermarketPortal.height * 2,
  enterScale: supermarketPortal.enterScale,
  description: supermarketPortalRegion.description,
};

async function updateWorldMap() {
  const worldMap = JSON.parse(await readFile(worldMapPath, "utf8"));
  const existingPortalIndex = worldMap.portals.findIndex(({ id }) => id === supermarketPortal.id);
  if (existingPortalIndex >= 0) worldMap.portals[existingPortalIndex] = supermarketPortal;
  else worldMap.portals.push(supermarketPortal);
  const existingRegionIndex = worldMap.visualRegions.findIndex(
    ({ id }) => id === supermarketPortalRegion.id,
  );
  if (existingRegionIndex >= 0) worldMap.visualRegions[existingRegionIndex] = supermarketPortalRegion;
  else {
    const firstAnchorIndex = worldMap.visualRegions.findIndex(({ id }) => id.startsWith("anchor-"));
    worldMap.visualRegions.splice(
      firstAnchorIndex >= 0 ? firstAnchorIndex : worldMap.visualRegions.length,
      0,
      supermarketPortalRegion,
    );
  }
  return writeIfChanged(worldMapPath, worldMap);
}

async function updateConfig() {
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const portals = config.scene.portals;
  const existingIndex = portals.findIndex(({ id }) => id === supermarketConfigPortal.id);
  if (existingIndex >= 0) portals[existingIndex] = supermarketConfigPortal;
  else portals.push(supermarketConfigPortal);
  return writeIfChanged(configPath, config);
}

async function updateManifest() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const existing = manifest.scenes.find(({ id }) => id === "supermarket-grocery");
  if (!existing) {
    const worldMapIndex = manifest.scenes.findIndex(({ id }) => id === "world-map");
    if (worldMapIndex < 0) throw new Error("world-map is missing from the scene manifest");
    manifest.scenes.splice(worldMapIndex + 1, 0, {
      id: "supermarket-grocery",
      title: "Supermarket grocery",
      parentId: "world-map",
    });
  } else if (existing.title !== "Supermarket grocery" || existing.parentId !== "world-map") {
    throw new Error("supermarket-grocery already exists with a different title or parent");
  }
  return writeIfChanged(manifestPath, manifest);
}

export async function buildSupermarketGroceryScene() {
  const assetChanged = await ensureAsset();
  const scene = await loadReviewedPhotoScene("supermarket-grocery");
  const sceneChanged = await writeIfChanged(scenePath, scene);
  const worldMapChanged = await updateWorldMap();
  const configChanged = await updateConfig();
  const manifestChanged = await updateManifest();
  return {
    assetChanged,
    sceneChanged,
    worldMapChanged,
    configChanged,
    manifestChanged,
    labels: scene.labels.length,
    zones: scene.detailZones.length,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  buildSupermarketGroceryScene()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(`add-supermarket-grocery-scene: ${error.message}`);
      process.exitCode = 1;
    });
}
