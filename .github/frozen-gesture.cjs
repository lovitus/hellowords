const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { compileFunction } = require("node:vm");
const { gzipSync } = require("node:zlib");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { allocationSnapshots, productHomepage, serve } = require("./frozen-memory.cjs");
const load = require("node:module").createRequire(path.resolve("package.json"));
const { chromium, expect } = load("@playwright/test");
const ts = load("typescript");
const { RUNNER_TEMP: temp, PRODUCT: candidate } = process.env;
const out = path.join(temp, "readings");
const lastRound = 20;
const observed = new Set([lastRound]);
const save = (file, value) => fs.writeFile(path.join(out, file), JSON.stringify(value), {flag:"wx"});

async function compileRoute() {
  const source = await fs.readFile("tests/perf/world-performance.spec.ts", "utf8");
  const start = source.indexOf("async function preparePage(");
  const end = source.indexOf("function scenarioSummary(", start);
  assert.ok(start >= 0 && end > start);
  const burst = "await dispatchWheelBurstAtViewportCenter(page, 240, 4);";
  const parts = source.slice(start, end).split(burst);
  assert.equal(parts.length, 3, "expected the two official outward wheel bursts");
  const steps = parts[0] + "await beforeWheel(1);" + burst + "await afterFirstWheel();" +
    parts[1] + "await beforeWheel(2);" + burst + parts[2];
  return compileFunction(ts.transpile(steps, {target:ts.ScriptTarget.ES2022}) +
    "\nreturn { preparePage, waitForWorld, enterFirstChild, exitToParent, waitForFittedHandoff };",
    ["expect", "APP", "VIEWPORT", "beforeWheel", "afterFirstWheel"]);
}

// Keep events on the same page clock as the product's scene-transition measurements.
function observePage() {
  const tape = {wheels:[], settled:[]};
  window.__journeyGesture = tape;
  window.addEventListener("wheel", event => {
    tape.wheels.push({at:performance.now(), deltaY:event.deltaY});
  }, {capture:true, passive:true});
  window.addEventListener("world:scene-settled", event => {
    const {from,to} = event.detail;
    tape.settled.push({at:performance.now(), from, to});
  });
}

function readLandmark(root, mark) {
  const shell = root.querySelector(".viewer-shell:not([data-phase])");
  const surface = shell?.querySelector(".scene-surface");
  const canvas = shell?.querySelector("canvas.label-canvas");
  if (mark) performance.mark(mark);
  return {at:performance.now(), scene:root.dataset.sceneId, cache:root.dataset.transitionCache,
    scale:surface?.dataset.sceneScale == null ? null : Number(surface.dataset.sceneScale),
    readable:canvas?.dataset.readableCount == null ? null : Number(canvas.dataset.readableCount)};
}

async function readPss(session) {
  const {processInfo} = await session.send("SystemInfo.getProcessInfo");
  const processes = await Promise.all(processInfo.map(async ({id,type}) => {
    const rollup = await fs.readFile(`/proc/${id}/smaps_rollup`, "utf8");
    const match = rollup.match(/^Pss:\s*(\d+) kB$/m);
    assert.ok(match, `missing PSS for ${type}`);
    return {id,type,pssKiB:Number(match[1])};
  }));
  const renderers = processes.filter(p=>p.type === "renderer");
  assert.equal(renderers.length, 1, "one product tab and renderer required");
  return {processes, groupPssKiB:processes.reduce((total,p)=>total+p.pssKiB,0),
    rendererPssKiB:renderers[0].pssKiB};
}

async function measure(origin, buildRoute, group, extraDelay, traced) {
  const browser = await chromium.launch({headless:true});
  const report = {candidate,group,extraDelay,traced,browser:browser.version(),samples:[],rounds:[]};
  const snapshots = [], events = [], errors = [];
  try {
    const session = await browser.newBrowserCDPSession();
    const page = await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:"block"});
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable", {timeDomain:"threadTicks"});
    page.on("pageerror", error=>errors.push(error.message));
    let app, round, plannedWheelAt;
    async function snapshot(name) {
      const before = await app.evaluate(readLandmark,name);
      const dump = await cdp.send("Tracing.requestMemoryDump",{levelOfDetail:"detailed",deterministic:false});
      assert.ok(dump.success,name);
      const after = await app.evaluate(readLandmark,null);
      snapshots.push({stage:name,guid:dump.dumpGuid,before,after});
    }
    const route = buildRoute(expect,'[data-testid="world-app"]','[data-testid="world-viewport"]',
      async wheel => {
        if (round !== lastRound) return;
        if (wheel === 1) {
          plannedWheelAt = await page.evaluate(()=>performance.now());
          if (extraDelay) await delay(extraDelay);
          if (traced) await snapshot("before-first-wheel");
        } else if (traced) await snapshot("before-return-wheel");
      },
      async () => {
        if (!traced || round !== lastRound) return;
        await page.waitForFunction(() => {
          const scale = document.querySelector(".viewer-shell:not([data-phase]) .scene-surface")?.dataset.sceneScale;
          return scale && Number(scale) < 1;
        }, null, {timeout:4000});
        await snapshot("first-observed-shrink");
      });
    await page.addInitScript(observePage);
    await route.preparePage(page);
    await page.goto(origin.url,{waitUntil:"domcontentloaded"});
    app = await route.waitForWorld(page);
    // The formal cold sampler does this once before the unmeasured warm-up.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await cdp.send("HeapProfiler.collectGarbage");
    for (round = 0; round <= lastRound; round++) {
      if (traced && round === lastRound) {
        cdp.on("Tracing.dataCollected",({value})=>{for (const event of value) events.push(event);});
        await cdp.send("Tracing.start",{traceConfig:{recordMode:"recordAsMuchAsPossible",
          includedCategories:["disabled-by-default-memory-infra","blink.user_timing"],memoryDumpConfig:{triggers:[]}}});
        await snapshot("home-before-final-entry");
      }
      const entered = await route.enterFirstChild(page,app);
      assert.equal(entered.target,"apartment");
      await route.waitForFittedHandoff(app,"apartment");
      const clip = observed.has(round);
      const current = round;
      let finished = false, sampleError;
      const sample = async () => {
        const start = performance.now();
        const [landmark,pss,metrics] = await Promise.all([app.evaluate(readLandmark,null),
          readPss(session),cdp.send("Performance.getMetrics")]);
        const values = Object.fromEntries(metrics.metrics.map(m=>[m.name,m.value]));
        report.samples.push({round:current,...landmark,...pss,nodes:values.Nodes,layoutObjects:values.LayoutObjects,
          jsUsedBytes:values.JSHeapUsedSize,jsCapacityBytes:values.JSHeapTotalSize,
          collectionMs:performance.now()-start});
      };
      // One sampler per chosen trip, without screenshots, tracing or forced GC during ABBA.
      const stop = new AbortController();
      const collecting = clip ? (async () => {
        while (!finished) {
          await sample();
          if (!finished) await delay(60, undefined, {signal:stop.signal});
        }
      })().catch(error=>{if (error.name!=="AbortError") sampleError=error;}) : null;
      try {
        await route.exitToParent(page,app,"world-map");
      } finally {
        finished = true;
        stop.abort();
        await collecting;
      }
      if (sampleError) throw sampleError;
      if (clip) await sample();
      if (round === 0) await page.evaluate(()=>{
        window.__WORLD_PERF__.longTasks = [];
        window.__WORLD_PERF__.sceneTransitions = [];
      });
      if (traced && round === lastRound) {
        await route.waitForFittedHandoff(app,"world-map");
        await snapshot("home-after-final-return");
        const done = new Promise(resolve=>cdp.once("Tracing.tracingComplete",resolve));
        await cdp.send("Tracing.end");
        await done;
        await fs.writeFile(path.join(out,`${group}-trace.json.gz`),gzipSync(JSON.stringify(events)),{flag:"wx"});
        report.allocations = allocationSnapshots(events,snapshots);
        assert.equal(report.allocations.length,5);
      }
    }
    await route.waitForFittedHandoff(app,"world-map");
    const timeline = await page.evaluate(()=>({
      ...window.__journeyGesture,
      transitions:performance.getEntriesByName("scene-transition","measure")
        .map(({startTime,duration})=>({startTime,duration})),
    }));
    report.timeline = timeline;
    assert.equal(timeline.wheels.length,168);
    assert.ok(timeline.wheels.every(event=>event.deltaY===240));
    assert.equal(timeline.settled.length,42);
    assert.equal(timeline.transitions.length,42);
    for (let i=0;i<=20;i++) {
      const enter = timeline.transitions[i*2], back = timeline.transitions[i*2+1];
      const entered = timeline.settled[i*2], returned = timeline.settled[i*2+1];
      const first = timeline.wheels[i*8], second = timeline.wheels[i*8+4];
      assert.deepEqual([entered.from,entered.to,returned.from,returned.to],["world-map","apartment","apartment","world-map"]);
      assert.ok(enter.startTime < entered.at && entered.at < first.at && first.at < second.at &&
        second.at <= back.startTime && back.startTime < returned.at);
      const stages = {round:i,enterAt:enter.startTime,apartmentSettledAt:entered.at,
        firstWheelAt:first.at,secondWheelAt:second.at,returnAt:back.startTime,homeSettledAt:returned.at};
      if (i===lastRound) {
        stages.firstWheelDueAt = plannedWheelAt;
        assert.ok(first.at-plannedWheelAt >= extraDelay-2);
      }
      report.rounds.push(stages);
      if (observed.has(i)) {
        const tripSamples = report.samples.filter(s=>s.round===i);
        for (const sample of tripSamples) {
          sample.msFromFirstWheel = sample.at-first.at;
          if (sample.at >= returned.at) sample.phase = "home-settled";
          else if (sample.at >= second.at) sample.phase = "return-gesture";
          else if (sample.at >= first.at) sample.phase = "overview-gesture";
          else if (i===lastRound && sample.at >= plannedWheelAt) sample.phase = "wheel-due";
          else sample.phase = "apartment-fitted";
        }
        const samples = tripSamples.filter(s=>s.scene==="apartment" && Number.isFinite(s.readable));
        assert.ok(samples.some(s=>s.at<first.at && s.scale===1),`round ${i} missing pre-wheel reading`);
        assert.ok(samples.some(s=>s.at>first.at && s.at<second.at && s.scale<1),`round ${i} missing shrinking reading`);
        if (i===lastRound && extraDelay) assert.ok(samples.some(s=>s.at>plannedWheelAt && s.at<first.at && s.scale===1),
          "delayed group must record the apartment while the extra hold is in effect");
      }
    }
    assert.deepEqual(errors,[]);
    report.complete = true;
  } catch(error) {
    report.error = String(error);
    throw error;
  } finally {
    try { await save(`${group}.json`,report); } finally { await browser.close(); }
  }
}

async function main() {
  const manifest = JSON.parse(await fs.readFile("artifacts/build/dist-manifest.json"));
  assert.equal(manifest.gitSha,candidate);
  const html = await productHomepage();
  const origin = await serve(null,html,path.resolve("dist/client"));
  try {
    const route = await compileRoute();
    const order = [0];
    const failures = [];
    const groups = order.map((ms,index)=>({name:`plain-${index}-${ms}`,ms,traced:false}));
    groups.push({name:"allocation-plain-timing",ms:0,traced:true});
    for (const {name,ms,traced} of groups) {
      try {
        await measure(origin,route,name,ms,traced);
      } catch (error) {
        failures.push({name,error:String(error)});
      }
    }
    assert.deepEqual(origin.bad,[]);
    const chunk = manifest.files.find(f=>f.path.includes("/chunks/WorldApp-"));
    for (const name of [chunk.path.slice("client".length),"/data/scenes/world-map.json","/data/scenes/apartment.json"])
      assert.ok(origin.requests.has(name),name);
    await save("identity.json",{candidate,chunk:chunk.sha256,html:createHash("sha256").update(html).digest("hex")});
    assert.deepEqual(failures,[]);
    await fs.writeFile(path.join(temp,"evidence","outcome.json"),JSON.stringify({
      candidate,orderMs:order,ordinaryGroups:1,diagnosticTraceGroups:1,roundTripsPerGroup:lastRound,warmupTripsPerGroup:1,
      purpose:"resource allocation during the final apartment visit",
    }));
  } finally {
    origin.server.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
