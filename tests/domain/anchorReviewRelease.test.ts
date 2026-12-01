import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("public preflight accepts current visual evidence and rejects missing, stale or incomplete scene reviews", (t) => {
  const root = mkdtempSync(join(tmpdir(), "hellowords-anchor-review-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["scripts/data", "public/data/scenes", "public/scenes"]) mkdirSync(join(root, folder), { recursive: true });
  const scripts = resolve(import.meta.dirname, "../../scripts");
  for (const name of readdirSync(scripts).filter(f => ["check-public-release.mjs", "model-anchor-reviews.mjs"].includes(f))) {
    copyFileSync(join(scripts, name), join(root, "scripts", name));
  }
  const write = (path: string, body: string) => writeFileSync(join(root, path), body);
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
    "-c", "commit.gpgsign=false", ...args], { cwd: root });
  git("init", "--quiet");
  const asset = "/scenes/control.svg";
  const photo = '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="6"/></svg>';
  const scene = {
    id: "controls", asset, anchorAudit: { status: "image-reviewed", reviewedAsset: asset },
    labels: [{ id: "knob", word: "knob", translation: "旋钮", x: 12, y: 12 }],
    portals: [{ id: "child", childSceneId: "panel", x: 10, y: 10, width: 4, height: 4 }],
  };
  const human = { ...scene, id: "panel", labels: [{ ...scene.labels[0], word: "panel" }], portals: [],
    anchorAudit: { ...scene.anchorAudit, status: "human-verified" } };
  write("public/data/scenes/manifest.json", JSON.stringify({ scenes: [{ id: scene.id }, { id: human.id }] }));
  write("public/data/scenes/panel.json", JSON.stringify(human));
  const hash = (bytes: string) => createHash("sha256").update(bytes).digest("hex");
  const review = { sceneId: scene.id, model: "fixture-vision", sceneSha256: hash(JSON.stringify(scene)), assetSha256: hash(photo),
    labelCount: 1, portalCount: 1, evidenceSha256: hash("Fixture reviewed the knob and the opening to the panel.") };
  const pending = "Anchor review required before release: controls";
  const invalid = "Invalid or duplicate visual-model review for scene controls";
  const cases: { name: string; source?: typeof scene; photo?: string; reviews?: (typeof review)[]; expected?: string }[] = [
    { name: "complete model coverage alongside a historical human review" },
    { name: "missing model review", reviews: [], expected: pending },
    { name: "new translation", source: { ...scene, labels: [{ ...scene.labels[0], translation: "按钮" }] }, expected: pending },
    { name: "moved anchor", source: { ...scene, labels: [{ ...scene.labels[0], x: 18 }] }, expected: pending },
    { name: "moved entrance", source: { ...scene, portals: [{ ...scene.portals[0], y: 23 }] }, expected: pending },
    { name: "changed photograph", photo: photo.replace('r="6"', 'r="9"'), expected: pending },
    { name: "partial label coverage", reviews: [{ ...review, labelCount: 0 }], expected: pending },
    { name: "partial portal coverage", reviews: [{ ...review, portalCount: 0 }], expected: pending },
    { name: "missing review evidence", reviews: [{ ...review, evidenceSha256: "" }], expected: invalid },
    { name: "duplicate scene receipt", reviews: [review, review], expected: invalid },
    { name: "cannot assign a model receipt to a human-reviewed scene", reviews: [review, { ...review, sceneId: human.id }],
      expected: "Invalid or duplicate visual-model review for scene panel" },
  ];
  for (const row of cases) {
    write("public/data/scenes/controls.json", JSON.stringify(row.source ?? scene));
    write("public/scenes/control.svg", row.photo ?? photo);
    write("scripts/data/model-anchor-reviews.json", JSON.stringify({ schemaVersion: 1, reviews: row.reviews ?? [review] }));
    git("add", ".");
    git("commit", "--quiet", "-m", row.name);
    const run = spawnSync(process.execPath, ["scripts/check-public-release.mjs", "--explicit-user-preview"], {
      cwd: root, encoding: "utf8", env: { ...process.env, HELLOWORDS_EXPLICIT_PREVIEW_APPROVAL: "YES" },
    });
    if (row.expected) {
      assert.equal(run.status, 1, row.name);
      assert.ok(run.stderr.includes(row.expected), `${row.name}: ${run.stderr}`);
    } else {
      assert.equal(run.status, 0, `${row.name}: ${run.stderr}`);
    }
  }
});
