const fs = require("node:fs");
const path = require("node:path");

const targets = new Set([process.env.RETURN_TEST, process.env.GARDEN_TEST, process.env.PANNED_TEST]);
const work = process.env.RUNNER_TEMP;

module.exports = class DisplayReturnReporter {
  constructor() {
    this.cases = [];
    this.globalErrors = [];
  }
  onError(error) {
    this.globalErrors.push(error);
  }
  onTestEnd(test, result) {
    const device = test.parent.project().name;
    const directory = path.join(work, "readings", `${this.cases.length + 1}-${device}`);
    fs.mkdirSync(directory, {recursive: true});
    const assertion = result.errors.map(error => error.message ?? "").find(message =>
      message.includes("visible words after returning without pressing Fit") ||
      /distance from .+'s original object-relative position/.test(message));
    const target = targets.has(test.title);
    this.cases.push({
      title: test.title,
      device,
      status: result.status,
      retry: result.retry,
      target,
      newReturnAssertionFailed: target && result.status === "failed" && Boolean(assertion),
      failureKind: assertion?.includes("visible words after returning") ? "word-set"
        : assertion ? "word-position" : null,
    });
    if (result.errors.length) fs.writeFileSync(path.join(directory, "errors.json"), JSON.stringify(result.errors));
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
      status: result.status, globalErrors: this.globalErrors.length, cases: this.cases,
    }));
  }
};
