const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { once } = require("node:events");
const { createHash } = require("node:crypto");
const { createServer } = require("node:http");
const { spawn } = require("node:child_process");
const { compileFunction } = require("node:vm");
const { gzipSync } = require("node:zlib");
const load = require("node:module").createRequire(path.resolve("package.json"));
const { chromium, expect } = load("@playwright/test");
const ts = load("typescript");
const { createInterface } = require("node:readline");
const { RUNNER_TEMP: temp, PRODUCT: candidate, BASELINE: baseline } = process.env;
const readings = path.join(temp, "readings");
const publicRoot = path.join(temp, "v2/public");
const live = "https://hellowords-explore.lilifenghao44444.chatgpt.site";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const write = (file, data) => fs.writeFile(path.join(readings, file), JSON.stringify(data));
const baselineChunks = {
  "/_next/static/chunks/index-COaPWX8A.js": "c898f3564886e095e01d0f6bf4a58fee99543d3ba517507be87050035a4ba17e",
  "/_next/static/chunks/WorldApp-yftlfI_k.js": "ce0ef7b4aa920da243fc7916123730ad00a5eaf5d1fcd3725f6e2196cb5bab17",
  "/_next/static/chunks/framework-BgSIrAUN.js": "a8e611453a742bf422100cc5f20f7f4139295740492196303a191d9f17033206",
  "/_next/static/chunks/layout-segment-context-Du57aDo-.js": "08fbf57314bfa162c913999aa640b544b72d85b8725e6eec7e129d96a477f91f",
  "/_next/static/chunks/rolldown-runtime-C60lm6uB.js": "5db5ba82eef00d1dee7e86e663098c9427d01183a88d357437daff295aec3e75",
  "/_next/static/css/WorldApp.XJAp6GiC.css": "5a514acb2c5bab598738f9eddc279bcce28dd791a0478bd3beab9622aeb70582",
  "/_next/static/css/index.DlkV7hhm.css": "a93ad8dcb64654c3390212d377718bb26c6998070146f4b79131efbbb01a43d6",
  "/_next/static/28165e8d-3ae3-42da-9a47-e3f1658dd960/_buildManifest.js": "47f02b34be6dc481257b6efce4c19e19111f37ef5c437f8ffed44f0da97fa9bb",
  "/_next/static/28165e8d-3ae3-42da-9a47-e3f1658dd960/_ssgManifest.js": "653f3e53e89b4f8548ff86c19e92bb3c6b84b6be7485a320b1e00893ed877479",
};
const mime = { ".js":"text/javascript", ".css":"text/css", ".json":"application/json",
  ".svg":"image/svg+xml", ".jpg":"image/jpeg", ".png":"image/png", ".webp":"image/webp", ".html":"text/html" };

async function body(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
  assert.equal(response.status, 200, url);
  return Buffer.from(await response.arrayBuffer());
}
async function originalAssets() {
  const paths = (await fs.readdir(publicRoot, { recursive:true, withFileTypes:true }))
    .filter(p => p.isFile()).map(p => path.relative(publicRoot, path.join(p.parentPath, p.name))).sort();
  const entries = new Map();
  const receipt = [];
  for (const file of paths) {
    const bytes = await fs.readFile(path.join(publicRoot, file));
    receipt.push(`${file} ${sha(bytes)}`);
    entries.set("/" + file, bytes);
  }
  assert.equal(paths.length, 380);
  assert.equal(sha(receipt.join("\n")), "edb2d29817e2167d05b741c3db19e75815c58969297c93302ae071ab1ad8588a");
  for (const [file,digest] of Object.entries(baselineChunks)) {
    const bytes = await body(live + file);
    assert.equal(sha(bytes), digest, file);
    entries.set(file, bytes);
  }
  return entries;
}

async function serve(entries, html, root) {
  const requests = new Set(), bad = [];
  const server = createServer(async (req,res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    requests.add(pathname);
    try {
      const bytes = pathname === "/" ? html : root
        ? await fs.readFile(path.join(root, pathname)) : entries.get(pathname);
      if (!bytes) throw Error("missing asset");
      const cacheControl = pathname.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "public, max-age=3600";
      res.writeHead(200, { "content-type": pathname === "/" ? mime[".html"] : mime[path.extname(pathname)] || "application/octet-stream",
        "cache-control": pathname === "/" ? "no-cache" : cacheControl });
      res.end(bytes);
    } catch {
      bad.push(pathname);
      res.writeHead(404);res.end();
    }
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  return { url:`http://127.0.0.1:${server.address().port}`, server, requests, bad };
}
async function productHomepage() {
  const url = "http://127.0.0.1:4177";
  const child = spawn("node_modules/.bin/vinext", ["start","--hostname","127.0.0.1","--port","4177"],
    { stdio:["ignore","pipe","inherit"] });
  const ended = once(child,"exit");
  const lines = createInterface({input:child.stdout});
  try {
    for await (const line of lines) {
      if (line.includes("Production server running at " + url)) return await body(url + "/");
    }
    throw Error("Candidate server did not become ready");
  } finally {
    lines.close();child.kill();await ended;
  }
}

async function collect(build, origin, trace, group, route) {
  const browser = await chromium.launch({headless:true});
  const report = {build, group, trace, browser:browser.version(), stages:[]};
  const snapshots = [], events = [];
  const session = await browser.newBrowserCDPSession();
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:"block"});
    const cdp = await page.context().newCDPSession(page);
    const failures = [];
    page.on("pageerror",e=>failures.push(e.message));
    await route.preparePage(page);
    await page.goto(origin.url);
    const app = await route.waitForWorld(page);
    const enter = async () => {
      assert.equal((await route.enterFirstChild(page,app)).target,"apartment");
      await route.waitForFittedHandoff(app,"apartment");
    };
    const back = () => route.exitToParent(page,app,"world-map");
    await enter();await back();
    if (trace) {
      cdp.on("Tracing.dataCollected",({value})=>{for(const item of value) events.push(item);});
      await cdp.send("Tracing.start",{traceConfig:{recordMode:"recordAsMuchAsPossible",
        includedCategories:["disabled-by-default-memory-infra","blink.user_timing"],memoryDumpConfig:{triggers:[]}}});
    }
    async function sample(stage) {
      const {processInfo} = await session.send("SystemInfo.getProcessInfo");
      const processes = await Promise.all(processInfo.map(async proc => {
        const stat = await fs.readFile(`/proc/${proc.id}/smaps_rollup`,"utf8");
        return {id:proc.id,type:proc.type,pssKiB:Number(stat.match(/^Pss:\s*(\d+) kB$/m)[1])};
      }));
      const landmark = await app.evaluate((el,name)=>{
        const active = el.querySelector(".viewer-shell:not([data-phase])");
        if (name) performance.mark(name);
        return {scene:el.dataset.sceneId,scale:active.querySelector(".scene-surface").dataset.sceneScale,
          canvases:[...el.querySelectorAll("canvas")].map(c=>[c.className,c.width,c.height])};
      },trace ? stage : null);
      assert.equal(landmark.scale,"1.000");
      assert.equal(landmark.scene,stage.endsWith("apt") ? "apartment" : "world-map");
      const {usedSize} = await cdp.send("Runtime.getHeapUsage");
      const dom = await cdp.send("Memory.getDOMCounters");
      report.stages.push({stage,processes,landmark,heap:usedSize,dom});
      if (trace) {
        const dump = await cdp.send("Tracing.requestMemoryDump",{levelOfDetail:"detailed",deterministic:false});
        assert.ok(dump.success, stage);
        snapshots.push({stage,guid:dump.dumpGuid});
      }
    }
    await sample("start-home");
    for (let i=1;i<=20;i++) {
      await enter();
      if (i===10 || i===20) await sample(`${i}-apt`);
      await back();
      if (i===10 || i===20) await sample(`${i}-home`);
    }
    if (trace) {
      const done = new Promise(resolve=>cdp.once("Tracing.tracingComplete",resolve));
      await cdp.send("Tracing.end");await done;
      await fs.writeFile(path.join(readings,`${group}-trace.json.gz`),gzipSync(JSON.stringify(events)));
      report.snapshots = allocationSnapshots(events, snapshots);
      assert.equal(report.snapshots.length,5);
      assert.ok(report.snapshots.some(s=>Number.isFinite(s.allocations.canvas?.size)),`${group} has no measured canvas provider`);
    }
    assert.deepEqual(failures,[]);
    await write(`${group}.json`,report);
  } finally {
    await browser.close();
  }
}

function allocationSnapshots(events, snapshots) {
  const result = snapshots.map((s,index)=>{
    const mark = events.find(e=>e.name===s.stage && e.cat?.includes("blink.user_timing"));
    assert.ok(mark,s.stage);
    const next = snapshots[index + 1];
    const end = next ? events.find(e=>e.name===next.stage && e.cat?.includes("blink.user_timing")).ts : Infinity;
    const matches = events.filter(e=>e.ts>=mark.ts && e.ts<end && e.pid===mark.pid && e.ph==="v" && e.args.dumps?.allocators?.["v8/main/heap"]);
    assert.equal(new Set(matches.map(e=>e.id)).size,1,s.stage);
    const first = matches[0];
    const chunks = events.filter(e=>e.pid===mark.pid && e.ph==="v" && e.id===first.id);
    const allocators = Object.assign({},...chunks.map(e=>e.args.dumps.allocators));
    const fields = ["size","allocated_objects_size","committed_size","resident_size","effective_size"];
    const groups = ["cc/image_memory","cc/tile_memory","canvas","skia","gpu/transfer_buffer_memory",
      "blink_gc/main/heap","v8/main/heap","malloc","partition_alloc"];
    const allocations = Object.fromEntries(groups.map(name=>{
      const bytes = Object.entries(allocators[name]?.attrs || {}).filter(([k,v])=>fields.includes(k)&&v.units==="bytes")
        .map(([k,v])=>[k,parseInt(v.value,16)]);
      return [name,bytes.length ? Object.fromEntries(bytes) : null];
    }));
    // Chromium omits the canvas provider entirely at some settled home paints.
    // Preserve that observation as null, distinct from a measured zero.
    for (const name of ["cc/image_memory","cc/tile_memory","v8/main/heap","blink_gc/main/heap"])
      assert.ok(Number.isFinite(allocations[name]?.size),`${s.stage} missing ${name}`);
    return {...s,event:first.id,pid:mark.pid,markToDumpMs:(first.ts-mark.ts)/1000,allocations};
  });
  assert.equal(new Set(result.map(s=>s.event)).size,snapshots.length);
  return result;
}
async function main() {
  const manifest = JSON.parse(await fs.readFile("artifacts/build/dist-manifest.json"));
  assert.equal(manifest.gitSha,candidate);
  const entries = await originalAssets();
  const origHtml = await body(live+"/"), newHtml = await productHomepage();
  assert.ok(origHtml.includes("/_next/static/chunks/index-COaPWX8A.js"));
  const before = await serve(entries,origHtml);
  const after = await serve(null,newHtml,path.resolve("dist/client"));
  try {
    const source = await fs.readFile("tests/perf/world-performance.spec.ts","utf8");
    const start = source.indexOf("async function preparePage("), end = source.indexOf("function scenarioSummary(");
    assert.ok(start>=0 && end>start);
    const helpers = ts.transpile(source.slice(start,end),{target:ts.ScriptTarget.ES2022});
    const route = compileFunction(helpers+"\nreturn {preparePage,waitForWorld,enterFirstChild,exitToParent,waitForFittedHandoff};",
      ["expect","APP","VIEWPORT"])(expect,'[data-testid="world-app"]','[data-testid="world-viewport"]');
    // The complete uninstrumented ABBA results are retained in run 46883870088.
    for (const [i,version] of ["v2","candidate","candidate","v2"].entries()) {
      await collect(version,version==="v2"?before:after,true,`dump-${i}-${version}`,route);
    }
    for (const [i,origin] of [before,after].entries()) {
      assert.deepEqual(origin.bad,[]);
      for (const file of ["/data/scenes/apartment.json","/data/scenes/world-map.json"]) assert.ok(origin.requests.has(file),file);
      const appChunk = i === 0 ? "/_next/static/chunks/WorldApp-yftlfI_k.js"
        : manifest.files.find(f=>f.path.includes("/chunks/WorldApp-")).path.slice("client".length);
      assert.ok(origin.requests.has(appChunk),appChunk);
    }
    await write("identity.json",{candidate,baseline,oldHtml:sha(origHtml),candidateHtml:sha(newHtml),
      requests:{v2:[...before.requests],candidate:[...after.requests]}});
    await fs.writeFile(path.join(temp,"evidence","outcome.json"),JSON.stringify({candidate,baseline,runs:4,roundTrips:80,plainRun:"46883870088"}));
  } finally {
    before.server.close();after.server.close();
  }
}
module.exports = { serve, productHomepage, allocationSnapshots };
if (require.main === module) main().catch(error=>{console.error(error);process.exitCode=1;});
