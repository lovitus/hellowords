const fs = require("node:fs");
const path = require("node:path");
const {stripVTControlCharacters} = require("node:util");

const targets = new Set([process.env.RETURN_TEST, process.env.GARDEN_TEST]);
const work = process.env.RUNNER_TEMP;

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
    const assertion = result.errors.some(error =>
      /^(?:Error: )?last zoom frame must not relocate a readable word\r?$/m.test(
        stripVTControlCharacters(error.message ?? "")
      ));
    const file = path.basename(test.location.file);
    const target = file === "label-zoom-retention.spec.ts" && targets.has(test.title);
    this.cases.push({
      id: test.id,
      file,
      title: test.title,
      device,
      status: result.status,
      retry: result.retry,
      target,
      lastFrameFailed: target && result.status === "failed" && assertion,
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
