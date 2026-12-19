import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { loadReviewedPhotoScene } from "./reviewed-photo-scene.mjs";

const root = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(root, "scripts/assets/supermarket-walk-in-cooler-v1.png");
const publicAsset = resolve(root, "public/scenes/supermarket-walk-in-cooler-premium-v1.jpg");
const scenePath = resolve(root, "public/data/scenes/supermarket-walk-in-cooler.json");
const parentPath = resolve(root, "public/data/scenes/supermarket-backroom.json");
const manifestPath = resolve(root, "public/data/scenes/manifest.json");
const WIDTH = 1600;
const HEIGHT = 900;
const SOURCE_SHA256 = "c559a638ec3396b26cc926c495d7c3a71c6e4befd00358b230feb655ba933b8a";
const PUBLIC_SHA256 = "efa6b81519ae88ad40713303792d610212c6b3faa5b4bc61fa7bea3fe9b2d34a";

function sha(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
async function writeJson(path, value) { const bytes = Buffer.from(`${JSON.stringify(value, null, 2)}\n`); try { if (Buffer.compare(await readFile(path), bytes) === 0) return false; } catch (error) { if (error.code !== "ENOENT") throw error; } await writeFile(path, bytes); return true; }
async function ensureAsset() { const source = await readFile(sourceAsset); if (sha(source) !== SOURCE_SHA256) throw new Error("cooler source changed; repeat pixel audit"); const output = await sharp(source).resize(WIDTH, HEIGHT, { fit: "cover", position: "centre" }).jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: true }).toBuffer(); if (sha(output) !== PUBLIC_SHA256) throw new Error(`cooler JPEG changed: ${sha(output)}`); await writeFile(publicAsset, output); }

const parentPortal = { id: "enter-supermarket-walk-in-cooler", label: "Enter the supermarket walk-in cooler", translation: "进入超市步入式冷库", childSceneId: "supermarket-walk-in-cooler", sourceVisualRegion: "portal-supermarket-walk-in-cooler-doorway", x: 1040, y: 155, width: 280, height: 465, enterScale: 3.2 };
const parentRegion = { id: parentPortal.sourceVisualRegion, description: "Complete visible open walk-in cooler doorway in the supermarket backroom photograph", kind: "object", x: parentPortal.x, y: parentPortal.y, width: parentPortal.width, height: parentPortal.height };

async function updateParent() { const parent = JSON.parse(await readFile(parentPath, "utf8")); const portal = parent.portals.findIndex(({ id }) => id === parentPortal.id); if (portal >= 0) parent.portals[portal] = parentPortal; else parent.portals.push(parentPortal); const visual = parent.visualRegions.findIndex(({ id }) => id === parentRegion.id); if (visual >= 0) parent.visualRegions[visual] = parentRegion; else parent.visualRegions.push(parentRegion); return writeJson(parentPath, parent); }
async function updateManifest() { const manifest = JSON.parse(await readFile(manifestPath, "utf8")); if (!manifest.scenes.some(({ id }) => id === "supermarket-walk-in-cooler")) { const index = manifest.scenes.findIndex(({ id }) => id === "supermarket-backroom"); if (index < 0) throw new Error("supermarket-backroom missing"); manifest.scenes.splice(index + 1, 0, { id: "supermarket-walk-in-cooler", title: "Supermarket walk-in cooler", parentId: "supermarket-backroom" }); } return writeJson(manifestPath, manifest); }

export async function buildSupermarketWalkInCoolerScene() {
  await ensureAsset();
  const scene = await loadReviewedPhotoScene("supermarket-walk-in-cooler");
  return {
    sceneChanged: await writeJson(scenePath, scene),
    parentChanged: await updateParent(),
    manifestChanged: await updateManifest(),
    labels: scene.labels.length,
    zones: scene.detailZones.length,
  };
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) buildSupermarketWalkInCoolerScene().then((result) => console.log(JSON.stringify(result, null, 2))).catch((error) => { console.error(error); process.exitCode = 1; });
