const fs = require("node:fs");
const path = require("node:path");
const {stripVTControlCharacters} = require("node:util");
const manualWorld = require("./manual-world.cjs");

const targets = new Map(require("./return-window.json").map(entry => [entry.title, entry]));
const paintedWords = [require("./soap-overview.json"), require("./ceiling-overview.json")];
const photographedWords = require("./photo-object-reading.json");
const indexCase = require("./scene-index-case.json");
const baggageCase = require("./baggage-claim-case.json");
const foldedMapCase = require("./folded-map-case.json");
const work = process.env.RUNNER_TEMP;

function attachmentBytes(result, name, type) {
  const found = result.attachments.filter(a => a.name === name && a.contentType === type);
  if (found.length !== 1) return null;
  return found[0].body ?? (found[0].path && fs.existsSync(found[0].path) ? fs.readFileSync(found[0].path) : null);
}

function observed(result, name) {
  const json = attachmentBytes(result, `${name}-result`, "application/json");
  const image = attachmentBytes(result, name, "image/png");
  return json && image?.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ? JSON.parse(json) : null;
}

function foldedMapReading(result, errors) {
  const attachment = attachmentBytes(result, foldedMapCase.attachment, "application/json");
  const data = attachment && JSON.parse(attachment);
  const {label, title} = data ?? {};
  if (data?.word !== foldedMapCase.word ||
      ![label?.clickX, label?.clickY, title?.x, title?.y].every(Number.isFinite) ||
      ![label?.width, label?.height, title?.width, title?.height].every(v => Number.isFinite(v) && v > 0)) {
    return {foldedMapReading: true, foldedMapGreen: false, foldedMapRed: false};
  }
  const overlapWidth = Math.min(label.clickX + label.width / 2, title.x + title.width)
    - Math.max(label.clickX - label.width / 2, title.x);
  const overlapHeight = Math.min(label.clickY + label.height / 2, title.y + title.height)
    - Math.max(label.clickY - label.height / 2, title.y);
  const measured = overlapWidth === data.overlapWidth && overlapHeight === data.overlapHeight;
  const covered = overlapWidth > 0 && overlapHeight > 0;
  const screenshot = attachmentBytes(result, "screenshot", "image/png");
  const foldedMapRed = measured && covered && result.status === "failed" && errors.length === 1
    && errors[0] === foldedMapCase.error && screenshot?.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  return {foldedMapReading: true, foldedMapRed: Boolean(foldedMapRed),
    foldedMapGreen: measured && !covered && result.status === "passed" && !errors.length, overlapWidth, overlapHeight};
}

function baggageReading(result, errors) {
  function png(name) {
    return attachmentBytes(result, name, "image/png")?.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  }
  // Use only the recorded accessibility tree. The failure report also includes
  // a code frame that mentions the query even if the search never happened.
  const markdown = attachmentBytes(result, "error-context", "text/markdown")?.toString() ?? "";
  const snapshots = [...markdown.matchAll(/^```yaml\r?\n([\s\S]*?)^```$/gm)].map(match => match[1]);
  const emptyIndex = snapshots.some(snapshot => snapshot.includes(baggageCase.dialog)
    && snapshot.includes(baggageCase.query) && snapshot.includes("没有匹配的场景词")
    && /(?:^|\D)0 个匹配/u.test(snapshot));
  const baggageRed = result.status === "failed" && errors.length === 1 && errors[0] === baggageCase.error
    && png("screenshot") && emptyIndex;
  const objects = baggageCase.objects.map(({word}) => {
    const key = word.replaceAll(" ", "-");
    const raw = attachmentBytes(result, `${key}-geometry`, "application/json");
    const geometry = raw && JSON.parse(raw);
    return {word, x: geometry?.x, y: geometry?.y, valid: Boolean(geometry?.sha256 === baggageCase.sha256 && geometry.word === word
      && geometry.visible === true && geometry.inside === true && Number.isFinite(geometry.x) && Number.isFinite(geometry.y)
      && png(`${key}-view`) && png(`${key}-painted-card`))};
  });
  return {baggageReading: true, baggageRed, baggageGreen: result.status === "passed" && !errors.length && objects.every(o => o.valid),
    objects, indexQuery: emptyIndex ? baggageCase.query : undefined, indexMatches: emptyIndex ? 0 : undefined};
}

function objectTap(result, spec, errors) {
  function card(name, x, y, word, meaning) {
    const r = observed(result, name);
    return Boolean(r?.scene === spec.scene && r.photo === spec.photo && r.scale === 1
      && r.x === x && r.y === y && r.point?.visible === true && Number.isFinite(r.point.x)
      && Number.isFinite(r.point.y) && r.hitTarget === null && r.word === word && r.meaning === meaning);
  }
  const primaryCard = card(spec.attachment, spec.x, spec.y, spec.word, spec.meaning);
  const passed = result.status === "passed" && !errors.length;
  if (spec.scene === "boarding-gate") {
    const actual = observed(result, spec.attachment);
    const index = observed(result, spec.indexAttachment);
    const indexedPhrase = Boolean(index?.scene === spec.scene && index.photo === spec.photo && index.scale === 1
      && index.word === spec.indexWord && index.meaning === spec.indexMeaning && index.markerCount === 0
      && typeof index.before === "string" && index.before.length > 0 && index.before === index.after);
    const photoRed = result.status === "failed" && errors.length === 1
      && errors[0] === `the photographed ${spec.word} opens its own card`
      && card(spec.attachment, spec.x, spec.y, spec.beforeWord, spec.beforeMeaning);
    return {photoObject: true, photoRed, photoGreen: passed && primaryCard && indexedPhrase,
      photoErrors: photoRed ? 1 : 0, primaryCard, indexedPhrase, observedWord: actual?.word, observedMeaning: actual?.meaning};
  }
  if (spec.scene !== "security-checkpoint") return {photoObject: true, photoGreen: passed && primaryCard};
  const hover = observed(result, "checkpoint-hover");
  const cursors = hover?.scene === spec.scene && hover.photo === spec.photo && hover.scale === 1
    ? [hover.clockCursor, hover.indexCursor, hover.afterCloseCursor] : [];
  const sameCursors = (...expected) => expected.length === cursors.length && expected.every((v, i) => v === cursors[i]);
  const drawer = observed(result, "scanner-drawer-handle-index");
  const indexOnly = drawer?.note === true && drawer.painted === 0 && drawer.sameCamera === true;
  const monitor = (word, meaning) => card("checkpoint-monitor-overview", 442, 341, word, meaning);
  const oldFailures = ["the clock signals reading only while the photo is interactive",
    "the photographed computer monitor opens its own card"];
  const photoRed = result.status === "failed" && primaryCard && indexOnly && sameCursors("grab", "grab", "grab")
    && monitor("security queue rail", "安检排队栏杆") && errors.length === oldFailures.length
    && oldFailures.every((message, i) => errors[i] === message);
  const photoGreen = passed && primaryCard && indexOnly && sameCursors("pointer", "grab", "pointer")
    && monitor("computer monitor", "电脑显示器") && card("checkpoint-queue-rail-overview", 252, 402, "security queue rail", "安检排队栏杆");
  return {photoObject: true, photoRed, photoGreen, photoErrors: photoRed ? 2 : 0, cursors, primaryCard, indexOnly};
}

function gardenFrameCount(result) {
  const data = attachmentBytes(result, "garden-return-frames", "application/json");
  if (!data) return 0;
  const frames = JSON.parse(data);
  if (!Array.isArray(frames) || !frames.every(f => f.sceneId === "community-garden" &&
    [f.camera?.x, f.camera?.y, f.camera?.scale, f.viewport?.right, f.viewport?.bottom].every(Number.isFinite) &&
    Array.isArray(f.labels) && f.labels.every(l => [l.anchorX, l.anchorY, l.centerX, l.centerY].every(Number.isFinite)))) return 0;
  return new Set(frames.map(f => f.camera.scale)).size >= 2 ? frames.length : 0;
}

function classifyReturnError(error, wordId) {
  const [firstLine] = stripVTControlCharacters(error.message ?? "").split(/\r?\n/);
  const title = firstLine.replace(/^Error: /, "");
  if (title === `${wordId} must stay readable while its object is in the viewport`) return "became-unreadable";
  const prefix = `${wordId}'s largest object-relative jump, at `;
  if (title.startsWith(prefix) && /^(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?×$/.test(title.slice(prefix.length))) {
    return "jumped";
  }
  return null;
}

module.exports = class DisplayReturnReporter {
  constructor() {
    this.cases = [];
    this.globalErrors = [];
  }
  onError(error) {
    this.globalErrors.push(error);
  }
  onBegin(config, suite) {
    this.planned = suite.allTests().map(test => test.id);
  }
  onTestEnd(test, result) {
    const device = test.parent.project().name;
    const directory = path.join(work, "readings", `${this.cases.length + 1}-${device}`);
    fs.mkdirSync(directory, {recursive: true});
    const file = path.basename(test.location.file);
    const painted = paintedWords.find(spec => file === spec.file && test.title === spec.title);
    const object = photographedWords.find(spec => file === spec.file && test.title === spec.title && device === spec.device);
    const indexPagination = file === indexCase.file && test.title === indexCase.title && device === indexCase.device;
    const baggage = file === baggageCase.file && test.title === baggageCase.title;
    const foldedMap = file === foldedMapCase.file && test.title === foldedMapCase.title;
    const returning = file === "label-zoom-retention.spec.ts" ? targets.get(test.title) : undefined;
    const contract = object ?? painted ?? returning ?? (baggage ? baggageCase : undefined) ?? (foldedMap ? foldedMapCase : undefined);
    const officeReturn = file === "office-conference.spec.ts" &&
      test.title === "returning to the office restores the atrium photograph and its own object labels";
    const infusionPump = file === "hospital-bedspace.spec.ts"
      && test.title === "the infusion pump rack opens the photographed suction canister and keeps the oxygen outlet in the index";
    const reviewedLocation = file === "shared-photo-point.spec.ts" || (file === "park-workbench-photo-reading.spec.ts"
      && /^(automated-dispensing-cabinet|school-gymnasium-equipment|supermarket-walk-in-cooler) reads/.test(test.title));
    const target = Boolean(contract || indexPagination || officeReturn || infusionPump || reviewedLocation || file === "scene-directory.spec.ts" || file === "hosted-transit-reading.spec.ts"
      || file === "home-workflows.spec.ts" || file === "practical-expressions.spec.ts"
      || (file === "label-zoom-retention.spec.ts" && test.title === "library photo zoom and return keep every leader on a visible object")
      || ["four-scenes.spec.ts", "library-focus.spec.ts", "atlas-overview.spec.ts", "bedroom-photo-reading.spec.ts", "vocabulary-library.spec.ts", "everyday-errands.spec.ts"].includes(file) || manualWorld.target(file, test.title));
    const failures = returning ? result.errors.map(error => classifyReturnError(error, returning.wordId)).filter(Boolean) : [];
    const errors = result.errors.map(e => stripVTControlCharacters(e.message ?? "").split(/\r?\n/, 1)[0].replace(/^Error: /, ""));
    const firstError = errors[0] ?? "";
    const tap = object && objectTap(result, object, errors);
    const luggage = baggage && baggageReading(result, errors);
    const conveyor = foldedMap && device === foldedMapCase.device && foldedMapReading(result, errors);
    const paginationRed = indexPagination && result.status === "failed" && errors.length === 1 && firstError === indexCase.error;
    const missingAtClick = Boolean(painted) && result.status === "failed" && result.errors.length === 1
      && firstError.replace(/^Error: /, "") === `word ${painted.wordId} must be painted on the label canvas`;
    this.cases.push({
      id: test.id,
      file,
      title: test.title,
      device,
      status: result.status,
      retry: result.retry,
      target,
      scene: contract?.scene,
      wordId: contract?.wordId,
      missingAtClick,
      plannedMobileSkip: Boolean(contract?.mobileSkip) && device === "mobile-chromium" && result.status === "skipped"
        && result.annotations.some(({ type, description }) => type === "skip" && description === contract.mobileSkip),
      returnWindowFailed: result.status === "failed" && failures.length > 0,
      returnWindowFailures: failures,
      ...tap,
      ...luggage,
      ...conveyor,
      indexPagination,
      paginationRed,
      gardenFrameCount: returning?.scene === "community-garden" && device === "chromium" ? gardenFrameCount(result) : undefined,
      otherErrorCount: result.errors.length - failures.length - Number(missingAtClick) - (tap?.photoErrors ?? 0) - Number(paginationRed)
        - Number(Boolean(luggage?.baggageRed)) - Number(Boolean(conveyor?.foldedMapRed)),
    });
    if (result.errors.length) fs.writeFileSync(path.join(directory, "errors.json"), JSON.stringify(result.errors));
    if (!target && !result.errors.length) return;
    result.attachments.forEach((attachment, index) => {
      const data = attachment.body ?? (attachment.path && fs.existsSync(attachment.path) && fs.readFileSync(attachment.path));
      if (!data) return;
      const ext = attachment.contentType === "image/png" ? "png" : attachment.contentType === "application/json" ? "json" : "bin";
      fs.writeFileSync(path.join(directory, `${index}-${path.basename(attachment.name)}.${ext}`), data);
    });
  }
  onEnd(result) {
    const dir = path.join(work, "evidence");
    fs.mkdirSync(dir, {recursive: true});
    if (this.globalErrors.length) {
      fs.mkdirSync(path.join(work, "readings"), {recursive: true});
      fs.writeFileSync(path.join(work, "readings", "global-errors.json"), JSON.stringify(this.globalErrors));
    }
    fs.writeFileSync(path.join(dir, "browser.json"), JSON.stringify({
      status: result.status, globalErrors: this.globalErrors.length, planned: this.planned, cases: this.cases,
    }));
  }
};
