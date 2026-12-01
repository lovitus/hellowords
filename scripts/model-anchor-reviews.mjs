import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const digest = /^[0-9a-f]{64}$/;

/** Classify current scene bytes using the same receipts in strict validation and release preflight. */
export function summarizeAnchorReviews(sceneFiles) {
  let registry;
  try {
    registry = JSON.parse(readFileSync(new URL("./data/model-anchor-reviews.json", import.meta.url), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    registry = { schemaVersion: 1, reviews: [] };
  }
  if (registry?.schemaVersion !== 1 || !Array.isArray(registry.reviews)) {
    throw new Error("Invalid visual-model review registry");
  }
  const byId = new Map();
  const imageReviewed = new Set(sceneFiles.filter(({ scene }) => scene.anchorAudit?.status === "image-reviewed")
    .map(({ scene }) => scene.id));
  for (const record of registry.reviews) {
    if (!record || !imageReviewed.has(record.sceneId) || byId.has(record.sceneId)
        || typeof record.model !== "string" || !record.model.trim()
        || ![record.sceneSha256, record.assetSha256, record.evidenceSha256].every(
          value => typeof value === "string" && digest.test(value))
        || ![record.labelCount, record.portalCount].every(value => Number.isSafeInteger(value) && value >= 0)) {
      throw new Error(`Invalid or duplicate visual-model review for scene ${record?.sceneId ?? "(missing ID)"}`);
    }
    byId.set(record.sceneId, record);
  }

  let humanVerifiedAnchorCount = 0;
  let modelReviewedAnchorCount = 0;
  const modelReviewedScenes = [];
  const pendingAnchorReview = [];
  for (const { scene, source, assetSha256 } of sceneFiles) {
    if (scene.anchorAudit?.status === "human-verified") {
      humanVerifiedAnchorCount += scene.labels.length;
      continue;
    }
    const review = byId.get(scene.id);
    if (scene.anchorAudit?.status === "image-reviewed" && review
        && review.sceneSha256 === createHash("sha256").update(source).digest("hex")
        && review.assetSha256 === assetSha256 && scene.anchorAudit.reviewedAsset === scene.asset
        && (!scene.anchorAudit.reviewedAssetSha256 || scene.anchorAudit.reviewedAssetSha256 === assetSha256)
        && review.labelCount === scene.labels.length && review.portalCount === scene.portals.length) {
      modelReviewedAnchorCount += scene.labels.length;
      modelReviewedScenes.push(scene.id);
    } else {
      pendingAnchorReview.push(scene.id);
    }
  }
  return { humanVerifiedAnchorCount, modelReviewedAnchorCount, modelReviewedScenes, pendingAnchorReview,
    anchorVerifiedCount: humanVerifiedAnchorCount + modelReviewedAnchorCount };
}

export function requireCurrentAnchorReviews({ pendingAnchorReview }) {
  if (pendingAnchorReview.length) {
    throw new Error(`Anchor review required before release: ${pendingAnchorReview.join(", ")}`);
  }
}
