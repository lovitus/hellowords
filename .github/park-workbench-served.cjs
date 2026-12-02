const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { readFile, writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const assert = require("node:assert/strict");

// Playwright starts its production webServer before invoking globalSetup.
module.exports = async function verifyServedFiles(config) {
  const { PHASE, BASELINE, PRODUCT, RUNNER_TEMP } = process.env;
  const revision = PHASE === "before" ? BASELINE : PRODUCT;
  const baseURL = config.projects[0].use.baseURL;
  const served = {};
  for (const scene of ["city-park", "potting-workbench", "community-garden", "greenhouse-interior", "tomato-plant"]) {
    const route = `/data/scenes/${scene}.json`;
    const root = PHASE === "before" ? "../reference" : ".";
    const expected = execFileSync("git", ["-C", root, "show", `${revision}:public${route}`]);
    const onDisk = await readFile(`dist/client${route}`);
    const response = await fetch(new URL(route, baseURL), { signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, 200, route);
    const received = Buffer.from(await response.arrayBuffer());
    assert(received.equals(expected) && received.equals(onDisk), `Unexpected served bytes for ${scene}`);
    served[scene] = createHash("sha256").update(received).digest("hex");
  }
  await writeFile(join(RUNNER_TEMP, "photo-proof", PHASE, "served.json"), JSON.stringify({ revision, served }));
};
