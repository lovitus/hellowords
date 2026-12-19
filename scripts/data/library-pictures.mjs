import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { pictureAliases, pictureFrames, pictureWords, reviewedCrops } from "./library-learning.mjs";

// Sixteen 4:3 crops share one WebP. A word list can show several objects without
// fetching the full 1600px scene or packaging a separate file per object.
const columns = 4;
const tileWidth = 216;
const tileHeight = 162;
// In these photos every region traces the actual object, including small parts.
// Older regions can describe a whole room or a fixed-size point marker.
const objectBounds = new Set(["meal-prep", "under-sink-cabinet"]);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function cropFor(scene, label, region, raster, selected) {
  // Some old regions enclose a whole room for many different labels. Center those
  // on the audited point rather than showing the same wide shot for every object.
  const frame = pictureFrames[scene.id]?.views[label.word.toLowerCase()] ??
    (objectBounds.has(scene.id) ? [
      region.x + region.width / 2, region.y + region.height / 2,
      Math.max(94, 1.18 * Math.max(region.width, region.height * tileWidth / tileHeight)),
    ] : undefined);
  const overview = !selected && !frame && [scene.title, scene.translation]
    .some(name => name?.toLowerCase() === label.word.toLowerCase());
  const minimum = label.minLevel === 0 ? 240 : label.minLevel === 1 ? 144 : 86;
  const width = frame?.[2] ?? selected?.[2] ?? (overview ? scene.width : clamp(Math.max(region.width, region.height * 4 / 3) * 1.65, minimum,
    region.kind === "part" || region.kind === "diagram" ? Math.max(minimum, 190) : 380));
  const cropWidth = Math.min(raster.width, Math.round(width * raster.width / scene.width));
  const cropHeight = Math.min(raster.height, Math.round(cropWidth * tileHeight / tileWidth));
  const anchorX = (selected?.[0] ?? label.x) * raster.width / scene.width;
  const anchorY = (selected?.[1] ?? label.y) * raster.height / scene.height;
  const centerX = frame ? frame[0] * raster.width / scene.width : overview ? raster.width / 2 : anchorX;
  const centerY = frame ? frame[1] * raster.height / scene.height : overview ? raster.height / 2 : anchorY;
  const left = clamp(Math.round(centerX - cropWidth / 2), 0, raster.width - cropWidth);
  const top = clamp(Math.round(centerY - cropHeight / 2), 0, raster.height - cropHeight);
  const point = overview ? undefined : [Math.round(100 * (anchorX - left) / cropWidth),
    Math.round(100 * (anchorY - top) / cropHeight)];
  if (point?.some(value => value < 0 || value > 100)) throw new Error(`Photo excludes anchor: ${scene.id}/${label.id}`);
  return { extract: { left, top, width: cropWidth, height: cropHeight }, point };
}

export async function writeLibraryPictures({ root, scenes, output, sceneBookIds, originalBooks, byWord, contexts }) {
  const publicRoot = new URL("../", root);
  const destination = new URL("pictures/", output);
  const registry = JSON.parse(await readFile(new URL("./model-anchor-reviews.json", import.meta.url), "utf8"));
  const receipts = new Map(registry.reviews.map(receipt => [receipt.sceneId, receipt]));
  const annotatedPhotos = new Map();
  await mkdir(destination, { recursive: true });
  // Visit the reviewed photo books first. Explicit aliases take priority over a secondary view.
  const ordered = [...scenes].sort((a, b) =>
    Number(originalBooks.has(b.id)) - Number(originalBooks.has(a.id)));
  for (const { id } of ordered) {
    if (id === "world-map") continue;
    const source = await readFile(new URL(`scenes/${id}.json`, root));
    const scene = JSON.parse(source);
    const audit = scene.anchorAudit;
    const receipt = receipts.get(id);
    if (audit?.reviewedAsset !== scene.asset || !audit.reviewedAssetSha256) continue;
    const manual = reviewedCrops[id];
    const frames = pictureFrames[id];
    const reviewed = audit.status === "image-reviewed" && receipt?.sceneSha256 === sha(source) &&
      receipt.assetSha256 === audit.reviewedAssetSha256;
    if (manual && manual.sha !== audit.reviewedAssetSha256) throw new Error(`Cropped photo has changed: ${id}`);
    if (frames && frames.sha !== audit.reviewedAssetSha256) throw new Error(`Reframed photo has changed: ${id}`);
    if (!manual && !reviewed && audit.status !== "human-verified") continue;
    const regions = new Map(scene.visualRegions.map(region => [region.id, region]));
    const candidates = [];
    const pointCounts = new Map();
    for (const label of scene.labels) {
      const point = `${label.x}/${label.y}`;
      pointCounts.set(point, (pointCounts.get(point) ?? 0) + 1);
    }
    for (const label of scene.labels) {
      const term = label.word.toLowerCase();
      const selected = manual?.points[term];
      if (manual && !selected) continue;
      // A shared point can be selected by label ID in the scene but does not
      // identify one object reliably enough for an automatic close-up.
      if (!selected && pointCounts.get(`${label.x}/${label.y}`) > 1) continue;
      const explicit = pictureAliases[id]?.[term];
      const entry = byWord.get(explicit ?? term);
      const targets = [];
      // Keep the existing dictionary allowlist independent of the number of
      // new scene books. A homograph in a new book is not semantic evidence.
      const dictionaryPhoto = explicit || ((reviewed || originalBooks.has(id)) && pictureWords.has(term));
      if (entry && dictionaryPhoto && entry.partsOfSpeech.includes("noun")) {
        const seen = annotatedPhotos.get(entry.id) ?? new Set();
        if (seen.size < 3 && !seen.has(audit.reviewedAssetSha256)) {
          seen.add(audit.reviewedAssetSha256);
          annotatedPhotos.set(entry.id, seen);
          targets.push(entry.id);
        }
      }
      // New books get overview objects, reviewed custom frames and dictionary
      // images. Small part labels remain reachable by their exact anchor ID.
      if (sceneBookIds.has(id) && (originalBooks.has(id) || objectBounds.has(id) || label.minLevel <= 1 || frames?.views[term] || targets.length)) {
        targets.push(`${id}/${label.id}`);
      }
      if (!targets.length) continue;
      const region = regions.get(label.sourceVisualRegion);
      if (!region || label.x < region.x || label.x > region.x + region.width ||
        label.y < region.y || label.y > region.y + region.height) throw new Error(`Missing photo point for ${id}/${label.id}`);
      candidates.push({ label, region, targets, selected });
    }
    if (!candidates.length) continue;
    const bytes = await readFile(new URL(scene.asset.slice(1), publicRoot));
    if (sha(bytes) !== audit.reviewedAssetSha256) throw new Error(`Photo changed since review: ${id}`);
    const raster = await sharp(bytes).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
    const { width, height, channels } = raster.info;
    const raw = { width, height, channels };
    for (let start = 0; start < candidates.length; start += columns ** 2) {
      const group = candidates.slice(start, start + columns ** 2);
      const name = `${id}-${start / columns ** 2}.webp`;
      const tiles = await Promise.all(group.map(async ({ label, region, targets, selected }, slot) => {
        const { extract, point } = cropFor(scene, label, region, raw, selected);
        const pixel = await sharp(raster.data, { raw }).extract(extract)
          .resize(tileWidth, tileHeight, { fit: "contain", background: "#eceee9" }).raw().toBuffer();
        const photo = { sheet: name, slot, scene: id, label: label.id, caption: label.translation,
          place: scene.translation || scene.title, ...(point && { point }) };
        for (const target of targets) {
          const context = contexts[target] ??= {};
          (context.pictures ??= []).push(photo);
        }
        return { input: pixel, raw: { width: tileWidth, height: tileHeight, channels },
          left: (slot % columns) * tileWidth, top: Math.floor(slot / columns) * tileHeight };
      }));
      await sharp({ create: { width: columns * tileWidth, height: columns * tileHeight,
        channels: 3, background: "#eceee9" } }).composite(tiles).webp({ quality: 81 })
        .toFile(fileURLToPath(new URL(name, destination)));
    }
  }
}
