import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { requireCurrentAnchorReviews, summarizeAnchorReviews } from "./model-anchor-reviews.mjs";

const projectRoot = resolve(import.meta.dirname, "..");
const publicRoot = resolve(projectRoot, "public");
const args = new Set(process.argv.slice(2));
const milestone = args.has("--milestone");
const explicitPreview = args.has("--explicit-user-preview");

if (milestone === explicitPreview) {
  throw new Error(
    "Choose exactly one release preflight: --milestone or --explicit-user-preview.",
  );
}

if (explicitPreview && process.env.HELLOWORDS_EXPLICIT_PREVIEW_APPROVAL !== "YES") {
  throw new Error(
    "For an authorized preview, set HELLOWORDS_EXPLICIT_PREVIEW_APPROVAL=YES. See AGENTS.md for the project owner's standing authorization.",
  );
}

const manifest = JSON.parse(
  readFileSync(resolve(projectRoot, "public/data/scenes/manifest.json"), "utf8"),
);
const scenes = manifest.scenes.map(({ id }) => {
  const source = readFileSync(resolve(projectRoot, `public/data/scenes/${id}.json`));
  const scene = JSON.parse(source.toString("utf8"));
  if (scene.id !== id) throw new Error(`Scene file ID mismatch: ${id}`);
  let assetSha256;
  if (scene.anchorAudit?.status === "image-reviewed") {
    const assetPath = resolve(publicRoot, "." + scene.asset);
    if (!assetPath.startsWith(publicRoot + sep)) throw new Error(`Scene ${id} image is outside the public directory`);
    assetSha256 = createHash("sha256").update(readFileSync(assetPath)).digest("hex");
  }
  return { scene, source, assetSha256 };
});
const review = summarizeAnchorReviews(scenes);
requireCurrentAnchorReviews(review);
const uniqueDisplayWords = new Set(
  scenes.flatMap(({ scene }) => scene.labels.map(({ word }) => word.trim().toLocaleLowerCase())),
).size;

if (milestone && uniqueDisplayWords < 10_000) {
  throw new Error(
    `Milestone release blocked: ${uniqueDisplayWords.toLocaleString()} grounded display terms; 10,000 required.`,
  );
}

const status = execFileSync("git", ["status", "--porcelain"], {
  cwd: projectRoot,
  encoding: "utf8",
});
if (status.trim()) {
  throw new Error("Public release blocked: the validated source must be committed and the worktree clean.");
}

console.log(
  `Release preflight authorized (${milestone ? "10k milestone" : "explicit user preview"}): ${uniqueDisplayWords.toLocaleString()} grounded display terms.`,
);
console.log(`${review.humanVerifiedAnchorCount} anchors have human verification and ${review.modelReviewedAnchorCount} have visual-model verification.`);
console.log("Run npm run verify:full against this exact clean commit before creating one public version.");
