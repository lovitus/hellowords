// Run against a served frozen build after the normal performance gate has stopped.
// Arguments: local URL, dist manifest, expected Git SHA, new output file.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { compileFunction } = require("node:vm");
const fromProject = require("node:module").createRequire(path.resolve("package.json"));
const { chromium, expect } = fromProject("@playwright/test");
const ts = fromProject("typescript");
const [url, manifestFile, sha, output] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(manifestFile));
assert.equal(manifest.gitSha, sha);
assert.equal(new URL(url).hostname, "127.0.0.1");
const chunk = manifest.files.find(file => file.path.includes("/chunks/WorldApp-"));
const chunkUrl = new URL(chunk.path.slice("client/".length), url).href;
const spec = fs.readFileSync("tests/perf/world-performance.spec.ts", "utf8");
const start = spec.indexOf("async function preparePage(");
const end = spec.indexOf("function scenarioSummary(");
assert(start >= 0 && end > start);
const burst = "await dispatchWheelBurstAtViewportCenter(page, 240, 4);";
const parts = spec.slice(start, end).split(burst);
assert.equal(parts.length, 3);
const helpers = parts[0] + 'await sample("firstOut");' + burst + parts[1] +
  'await sample("nextOut");' + burst + parts[2];
const loadRoute = compileFunction(ts.transpile(helpers, { target: ts.ScriptTarget.ES2022 }) +
  "\nreturn {preparePage, waitForWorld, enterFirstChild, exitToParent, waitForFittedHandoff};",
  ["expect", "APP", "VIEWPORT", "sample"]);
const metrics = ["TaskDuration", "ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "DevToolsCommandDuration"];
async function measure() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PHASE_CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block" });
    const cdp = await page.context().newCDPSession(page);
    let points = null;
    const sample = async name => {
      if (!points) return;
      const { metrics: all } = await cdp.send("Performance.getMetrics");
      points[name] = Object.fromEntries(metrics.map(key => [key, all.find(metric => metric.name === key).value * 1000]));
    };
    const route = loadRoute(expect, '[data-testid="world-app"]', '[data-testid="world-viewport"]', sample);
    await route.preparePage(page);
    const downloaded = page.waitForResponse(chunkUrl);
    await page.goto(url);
    assert.equal(createHash("sha256").update(await (await downloaded).body()).digest("hex"), chunk.sha256);
    const app = await route.waitForWorld(page);
    const enter = async () => {
      assert.equal((await route.enterFirstChild(page, app)).target, "apartment");
      await route.waitForFittedHandoff(app, "apartment");
    };
    await enter();
    await route.exitToParent(page, app, "world-map");
    await cdp.send("Performance.enable");
    const rows = [];
    for (let round = 0; round < 3; round++) {
      points = {};
      await sample("home");
      await enter();
      await sample("apartment");
      await route.exitToParent(page, app, "world-map");
      await sample("returned");
      const difference = (from, to) => Object.fromEntries(metrics.map(key => [key, +(points[to][key] - points[from][key]).toFixed(3)]));
      rows.push({
        enter: difference("home", "apartment"), beforeGesture: difference("apartment", "firstOut"),
        shrink: difference("firstOut", "nextOut"), returnHome: difference("nextOut", "returned"),
      });
    }
    fs.writeFileSync(output, JSON.stringify({ sha, chunk: chunk.sha256, browser: browser.version(), rows }, null, 2), { flag: "wx", mode: 0o600 });
    console.log(JSON.stringify(rows.map(record => Object.fromEntries(Object.entries(record).map(([name, value]) => [name, value.TaskDuration])))));
  } finally {
    await browser.close();
  }
}
measure().catch(error => { console.error(error); process.exitCode = 1; });
