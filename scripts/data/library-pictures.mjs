import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { pictureAliases, pictureWords, reviewedCrops } from "./library-learning.mjs";

// Sixteen 4:3 crops share one WebP. A word list can show several objects without
// fetching the full 1600px scene or packaging a separate file per object.
const columns = 4;
const tileWidth = 216;
const tileHeight = 162;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function cropFor(scene, label, region, raster, selected) {
  // Some old regions enclose a whole room for many different labels. Center those
  // on the audited point rather than showing the same wide shot for every object.
  const overview = !selected && region.kind === "whole" && [scene.title, scene.translation]
    .some(name => name?.toLowerCase() === label.word.toLowerCase());
  const width = selected?.[2] ?? (overview ? scene.width : clamp(Math.max(region.width, region.height * 4 / 3) * 1.65, 72,
    region.kind === "part" || region.kind === "diagram" ? 190 : 380));
  const cropWidth = Math.min(raster.width, Math.round(width * raster.width / scene.width));
  const cropHeight = Math.min(raster.height, Math.round(cropWidth * tileHeight / tileWidth));
  const anchorX = (selected?.[0] ?? label.x) * raster.width / scene.width;
  const anchorY = (selected?.[1] ?? label.y) * raster.height / scene.height;
  const centerX = overview ? raster.width / 2 : anchorX;
  const centerY = overview ? raster.height / 2 : anchorY;
  const left = clamp(Math.round(centerX - cropWidth / 2), 0, raster.width - cropWidth);
  const top = clamp(Math.round(centerY - cropHeight / 2), 0, raster.height - cropHeight);
  const point = overview ? undefined : [Math.round(100 * (anchorX - left) / cropWidth),
    Math.round(100 * (anchorY - top) / cropHeight)];
  return { extract: { left, top, width: cropWidth, height: cropHeight }, point };
}

export async function writeLibraryPictures({ root, scenes, output, sceneBookIds, byWord, contexts }) {
  const publicRoot = new URL("../", root);
  const destination = new URL("pictures/", output);
  const registry = JSON.parse(await readFile(new URL("./model-anchor-reviews.json", import.meta.url), "utf8"));
  const receipts = new Map(registry.reviews.map(receipt => [receipt.sceneId, receipt]));
  const annotatedPhotos = new Map();
  await mkdir(destination, { recursive: true });
  // Visit the reviewed photo books first. Explicit aliases take priority over a secondary view.
  const ordered = [...scenes].sort((a, b) =>
    Number(sceneBookIds.has(b.id)) - Number(sceneBookIds.has(a.id)));
  for (const { id } of ordered) {
    if (id === "world-map") continue;
    const source = await readFile(new URL(`scenes/${id}.json`, root));
    const scene = JSON.parse(source);
    const audit = scene.anchorAudit;
    const receipt = receipts.get(id);
    if (audit?.reviewedAsset !== scene.asset || !audit.reviewedAssetSha256) continue;
    const manual = reviewedCrops[id];
    const reviewed = audit.status === "image-reviewed" && receipt?.sceneSha256 === sha(source) &&
      receipt.assetSha256 === audit.reviewedAssetSha256;
    if (manual && manual.sha !== audit.reviewedAssetSha256) throw new Error(`Cropped photo has changed: ${id}`);
    if (!manual && !reviewed && !(id === "office-building" && audit.status === "human-verified")) continue;
    const regions = new Map(scene.visualRegions.map(region => [region.id, region]));
    const candidates = [];
    for (const label of scene.labels) {
      const term = label.word.toLowerCase();
      const selected = manual?.points[term];
      if (manual && !selected) continue;
      const explicit = pictureAliases[id]?.[term];
      const entry = byWord.get(explicit ?? term);
      const targets = [];
      if (sceneBookIds.has(id)) targets.push(`${id}/${label.id}`);
      if (entry && (explicit || pictureWords.has(term)) && entry.partsOfSpeech.includes("noun")) {
        const seen = annotatedPhotos.get(entry.id) ?? new Set();
        if (seen.size < 3 && !seen.has(audit.reviewedAssetSha256)) {
          seen.add(audit.reviewedAssetSha256);
          annotatedPhotos.set(entry.id, seen);
          targets.push(entry.id);
        }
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
