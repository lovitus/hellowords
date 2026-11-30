const fs = require("node:fs");
const path = require("node:path");
const {stripVTControlCharacters} = require("node:util");

const targets = new Map(require("./return-window.json").map(entry => [entry.title, entry]));
const soap = require("./soap-overview.json");
const work = process.env.RUNNER_TEMP;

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
    const isSoap = file === soap.file && test.title === soap.title;
    const contract = isSoap ? soap : file === "label-zoom-retention.spec.ts" ? targets.get(test.title) : undefined;
    const target = Boolean(contract);
    const failures = contract && !isSoap ? result.errors.map(error => classifyReturnError(error, contract.wordId)).filter(Boolean) : [];
    const firstError = stripVTControlCharacters(result.errors[0]?.message ?? "").split(/\r?\n/, 1)[0];
    const exactMissingSoap = isSoap && result.status === "failed" && result.errors.length === 1
      && firstError.replace(/^Error: /, "") === `word ${soap.wordId} must be painted on the label canvas`;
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
      soapMissingAtClick: exactMissingSoap,
      soapWheelOnlySkip: isSoap && result.status === "skipped" && result.annotations.some(
        ({ type, description }) => type === "skip" && description === soap.mobileSkip),
      returnWindowFailed: result.status === "failed" && failures.length > 0,
      returnWindowFailures: failures,
      otherErrorCount: result.errors.length - failures.length - Number(exactMissingSoap),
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
