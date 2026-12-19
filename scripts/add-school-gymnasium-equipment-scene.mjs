import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { loadReviewedPhotoScene } from "./reviewed-photo-scene.mjs";

/**
 * Author the school-gymnasium-equipment terminal scene from its reviewed
 * source raster. Pass --integrate after review to connect the visible
 * gymnasium in the school campus and update the manifest.
 */

const projectRoot = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(projectRoot, "scripts/assets/school-gymnasium-equipment-v1.png");
const publicAsset = resolve(projectRoot, "public/scenes/school-gymnasium-equipment-premium-v1.jpg");
const scenePath = resolve(projectRoot, "public/data/scenes/school-gymnasium-equipment.json");
const manifestPath = resolve(projectRoot, "public/data/scenes/manifest.json");
const parentPath = resolve(projectRoot, "public/data/scenes/school-campus.json");
const integrate = process.argv.includes("--integrate");

const SCENE_WIDTH = 1_600;
const SCENE_HEIGHT = 900;
const SOURCE_SHA256 = "6f2c55bdc79578875ed93856a5a8ff162a3d72128051fe8107ad6c4c1a9efe21";
const PUBLIC_ASSET_SHA256 = "406402409959fbbdd3b1b5cb2283d3b43506802de99cf7a6f307ecdbfd31a053";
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
  if (sha256(source) !== SOURCE_SHA256) throw new Error("gym source bytes changed; rerun the pixel audit");
  const output = await sharp(source, { failOn: "error", sequentialRead: true })
    .resize({ width: SCENE_WIDTH, height: SCENE_HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: true, mozjpeg: true })
    .toBuffer();
  if (sha256(output) !== PUBLIC_ASSET_SHA256) throw new Error(`gym JPEG is not reproducible; got ${sha256(output)}`);
  try {
    const current = await readFile(publicAsset);
    if (Buffer.compare(current, output) === 0) return false;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(publicAsset, output);
  return true;
}

const parentPortal = {
  id: "enter-school-gymnasium-equipment",
  label: "Enter the school gymnasium",
  translation: "进入学校体育馆",
  childSceneId: "school-gymnasium-equipment",
  sourceVisualRegion: "portal-school-gymnasium-equipment",
  x: 930,
  y: 306,
  width: 410,
  height: 239,
  enterScale: 3.4,
};

const parentRegion = {
  id: parentPortal.sourceVisualRegion,
  description: "Complete gymnasium visible in the lower-right school wing, excluding the washroom",
  kind: "object",
  x: parentPortal.x,
  y: parentPortal.y,
  width: parentPortal.width,
  height: parentPortal.height,
};

async function updateParent() {
  const parent = JSON.parse(await readFile(parentPath, "utf8"));
  const portalIndex = parent.portals.findIndex(({ id }) => id === parentPortal.id);
  if (portalIndex >= 0) parent.portals[portalIndex] = parentPortal;
  else parent.portals.push(parentPortal);
  const regionIndex = parent.visualRegions.findIndex(({ id }) => id === parentRegion.id);
  if (regionIndex >= 0) parent.visualRegions[regionIndex] = parentRegion;
  else parent.visualRegions.push(parentRegion);
  return writeIfChanged(parentPath, parent);
}

async function updateManifest() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (!manifest.scenes.some(({ id }) => id === "school-gymnasium-equipment")) {
    const classroomIndex = manifest.scenes.findIndex(({ id }) => id === "primary-classroom");
    const parentIndex = manifest.scenes.findIndex(({ id }) => id === "school-campus");
    const insertionIndex = classroomIndex >= 0 ? classroomIndex + 1 : parentIndex + 1;
    if (parentIndex < 0) throw new Error("school-campus is missing from the scene manifest");
    manifest.scenes.splice(insertionIndex, 0, {
      id: "school-gymnasium-equipment",
      title: "School gymnasium equipment",
      parentId: "school-campus",
    });
  }
  return writeIfChanged(manifestPath, manifest);
}

export async function buildSchoolGymnasiumEquipmentScene() {
  const scene = await loadReviewedPhotoScene("school-gymnasium-equipment");
  if (scene.labels.length !== scene.anchorAudit.retainedLabelCount) {
    throw new Error(`gym label count ${scene.labels.length} differs from the visual review`);
  }
  if (scene.detailZones.length !== 6) throw new Error(`gym zone count ${scene.detailZones.length} is not 6`);
  const result = {
    assetChanged: await ensureAsset(),
    sceneChanged: await writeIfChanged(scenePath, scene),
    labels: scene.labels.length,
    zones: scene.detailZones.length,
    parentId: scene.parentId,
  };
  if (integrate) {
    result.parentChanged = await updateParent();
    result.manifestChanged = await updateManifest();
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  buildSchoolGymnasiumEquipmentScene()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(`add-school-gymnasium-equipment-scene: ${error.message}`);
      process.exitCode = 1;
    });
}
