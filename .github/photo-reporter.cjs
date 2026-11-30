const fs = require("node:fs");
const path = require("node:path");

const evidence = path.join(process.env.RUNNER_TEMP, "evidence");
const readings = path.join(process.env.RUNNER_TEMP, "photo-readings");
const cafe = "cafe-pastry-case";
const hotel = "hotel-guest-room";
const required = {
  [cafe]: ["enter-cafe-pastry-case", "pastry-in-case", "pastry-magnified", "case-index", "returned-cafe-object", "cafe-index",
    "magnified-fruit-tart", "magnified-cake-slice", "magnified-bread-roll"],
  [hotel]: ["enter-hotel-lobby-rooms", "enter-hotel-guest-room", "guest-room-runner", "enter-hotel-guest-bathroom", "bathroom-basin", "bathroom-basin-magnified", "bathroom-service", "returned-bed-runner", "returned-hotel-desk"],
};

module.exports = class PhotoReporter {
  constructor() {
    this.cases = [];
  }
  onTestEnd(test, result) {
    const story = path.basename(test.location.file, ".spec.ts");
    const device = test.parent.project().name;
    const record = { story, title: test.title, device, status: result.status };
    this.cases.push(record);
    if (!required[story] && ["passed", "skipped"].includes(result.status)) return;
    const dest = path.join(readings, `${this.cases.length}-${device}`);
    fs.mkdirSync(dest, { recursive: true });
    if (result.errors.length) fs.writeFileSync(path.join(dest, "errors.json"), JSON.stringify(result.errors));
    const photos = new Set();
    const words = {};
    for (const a of result.attachments) {
      if (!["image/png", "application/json"].includes(a.contentType)) continue;
      const buffer = a.body ?? (a.path && fs.readFileSync(a.path));
      if (!buffer) continue;
      const name = path.basename(a.name);
      const image = a.contentType === "image/png";
      fs.writeFileSync(path.join(dest, `${name}.${image ? "png" : "json"}`), buffer);
      if (image) photos.add(name);
      else if (name.endsWith("-result")) words[name.slice(0, -7)] = JSON.parse(buffer);
    }
    if (!required[story]) return;
    const entry = words["enter-cafe-pastry-case"];
    record.oldCaseObserved = story === cafe && result.status === "failed" && entry?.from === "city-cafe"
      && entry.scene === "city-cafe" && entry.photo === "/scenes/city-cafe-premium-v2.jpg"
      && entry.point.visible && entry.hitTarget === null && photos.has("enter-cafe-pastry-case")
      && result.errors.some(e => e.message?.includes("in city-cafe opens cafe-pastry-case"));
    const indices = story === cafe ? ["case-index", "cafe-index"] : ["bathroom-service"];
    const magnified = story === cafe ? words["pastry-magnified"] : words["bathroom-basin-magnified"];
    record.complete = result.status === "passed" && required[story].every(k => photos.has(k) && words[k]?.scene)
      && indices.every(k => words[k].markerCount === 0 && words[k].before && words[k].before === words[k].after)
      && magnified.scale >= 3.4;
  }
  onEnd(result) {
    fs.mkdirSync(evidence, { recursive: true });
    fs.writeFileSync(path.join(evidence, "browser.json"), JSON.stringify({ status: result.status, cases: this.cases }));
  }
};
