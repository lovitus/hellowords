// Run against a served frozen build after the normal performance gate has stopped.
// Arguments: local URL, dist manifest, expected Git SHA, new output file.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { gzipSync } = require("node:zlib");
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
    let traceRound = 0;
    const sample = async name => {
      if (traceRound) await page.evaluate(mark => { performance.mark(mark); }, `pair-${traceRound}-${name}`);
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
    // The official 20 cycles and these three timing rounds are already complete.
    // Profile separate trips so tracing and stack capture cannot inflate the gate.
    points = null;
    const events = [];
    cdp.on("Tracing.dataCollected", ({ value }) => { for (const event of value) events.push(event); });
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.start");
    await cdp.send("Tracing.start", { traceConfig: { recordMode: "recordAsMuchAsPossible", includedCategories: [
      "toplevel", "devtools.timeline", "blink.user_timing", "v8", "disabled-by-default-devtools.timeline",
      "disabled-by-default-devtools.timeline.stack", "disabled-by-default-devtools.timeline.invalidationTracking",
    ] } });
    for (traceRound = 1; traceRound <= 2; traceRound++) {
      await sample("home");
      await enter();
      await sample("apartment");
      await route.exitToParent(page, app, "world-map");
      await sample("returned");
    }
    const done = new Promise(resolve => cdp.once("Tracing.tracingComplete", resolve));
    await cdp.send("Tracing.end");
    await done;
    const {profile} = await cdp.send("Profiler.stop");
    const identity = { sha, chunk: chunk.sha256, browser: browser.version() };
    fs.writeFileSync(output + ".trace.json.gz", gzipSync(JSON.stringify({ ...identity, traceEvents: events })), {flag:"wx", mode:0o600});
    fs.writeFileSync(output + ".cpuprofile.gz", gzipSync(JSON.stringify(profile)), {flag:"wx", mode:0o600});
    fs.writeFileSync(output, JSON.stringify({ ...identity, rows }, null, 2), { flag: "wx", mode: 0o600 });
    const markers = events.filter(e => /^pair-[12]-(home|apartment|firstOut|nextOut|returned)$/.test(e.name) && e.ph === "I");
    assert.equal(new Set(markers.map(e => e.name)).size, 10, "profiled round trips must include all ten user-timing marks");
    assert(profile.samples.length > 0 && profile.nodes.some(n => n.callFrame.url === chunkUrl), "the profile must include production application code");
    console.log(JSON.stringify(rows.map(record => Object.fromEntries(Object.entries(record).map(([name, value]) => [name, value.TaskDuration])))));
  } finally {
    await browser.close();
  }
}
measure().catch(error => { console.error(error); process.exitCode = 1; });
