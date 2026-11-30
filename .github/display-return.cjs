const fs = require("node:fs");
const path = require("node:path");
const {stripVTControlCharacters} = require("node:util");

const targets = new Map(require("./return-window.json").map(entry => [entry.title, entry]));
const paintedWords = [require("./soap-overview.json"), require("./ceiling-overview.json")];
const photographedWords = require("./photo-object-reading.json");
const work = process.env.RUNNER_TEMP;

function attachmentBytes(result, name, type) {
  const found = result.attachments.filter(a => a.name === name && a.contentType === type);
  if (found.length !== 1) return null;
  return found[0].body ?? (found[0].path && fs.existsSync(found[0].path) ? fs.readFileSync(found[0].path) : null);
}

function objectTap(result, spec, firstError) {
  const json = attachmentBytes(result, `${spec.attachment}-result`, "application/json");
  const image = attachmentBytes(result, spec.attachment, "image/png");
  const r = json && JSON.parse(json);
  const atPoint = Boolean(image?.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
    && r?.scene === spec.scene && r.photo === spec.photo && r.x === spec.x && r.y === spec.y
    && r.scale === 1 && r.point?.visible === true && Number.isFinite(r.point.x) && Number.isFinite(r.point.y)
    && r.hitTarget === null);
  return {
    photoObject: true,
    photoRed: atPoint && result.status === "failed" && result.errors.length === 1
      && firstError === `the photographed ${spec.word} opens its own card`
      && r.word === spec.beforeWord && r.meaning === spec.beforeMeaning,
    photoGreen: atPoint && result.status === "passed" && !result.errors.length
      && r.word === spec.word && r.meaning === spec.meaning,
  };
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
    const returning = file === "label-zoom-retention.spec.ts" ? targets.get(test.title) : undefined;
    const contract = object ?? painted ?? returning;
    const target = Boolean(contract);
    const failures = returning ? result.errors.map(error => classifyReturnError(error, returning.wordId)).filter(Boolean) : [];
    const firstError = stripVTControlCharacters(result.errors[0]?.message ?? "").split(/\r?\n/, 1)[0];
    const tap = object && objectTap(result, object, firstError.replace(/^Error: /, ""));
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
      plannedMobileSkip: Boolean(painted) && result.status === "skipped" && result.annotations.some(
        ({ type, description }) => type === "skip" && description === painted.mobileSkip),
      returnWindowFailed: result.status === "failed" && failures.length > 0,
      returnWindowFailures: failures,
      ...tap,
      gardenFrameCount: returning?.scene === "community-garden" && device === "chromium" ? gardenFrameCount(result) : undefined,
      otherErrorCount: result.errors.length - failures.length - Number(missingAtClick) - Number(tap?.photoRed === true),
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
