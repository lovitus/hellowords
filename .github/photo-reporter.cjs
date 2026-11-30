const fs = require("node:fs");
const path = require("node:path");

const evidence = path.join(process.env.RUNNER_TEMP, "evidence");
const readings = path.join(process.env.RUNNER_TEMP, "photo-readings");
const cafe = "cafe-pastry-case";
const hotel = "hotel-guest-room";
const arrivals = "arrivals-customs";
const dialysis = "hospital-reception-dialysis";
const campusTitle = "school arrivals can look up the class timetable and practise pickup before returning home";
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
    const isCampus = story === "scene-conversations" && test.title === campusTitle;
    const core = isCampus || story === arrivals || story === dialysis;
    const record = { story, title: test.title, device, status: result.status, durationMs: result.duration };
    this.cases.push(record);
    if (!core && !required[story] && ["passed", "skipped"].includes(result.status)) return;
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
      else words[name.endsWith("-result") ? name.slice(0, -7) : name] = JSON.parse(buffer);
    }
    if (isCampus) {
      const index = words["campus-class-timetable"];
      const errors = result.errors.map(e => e.message ?? "").join("\n");
      record.oldTimetableMissing = ["failed", "timedOut"].includes(result.status)
        && /class timetable[，,]课程表[，,]图中未标注/.test(errors)
        && photos.has("screenshot");
      record.complete = result.status === "passed" && photos.has("campus-class-timetable")
        && index?.scene === "school-campus" && index.photo === "/scenes/school-campus-premium-v1.jpg"
        && index.word === "class timetable" && index.meaning === "课程表"
        && index.markerCount === 0 && Boolean(index.before) && index.before === index.after;
      return;
    }
    if (story === arrivals) {
      const reading = words["customs-scale-return-reading"];
      record.complete = result.status === "passed" && photos.has("customs-scale-return-result")
        && photos.has("airport-return") && reading?.photo === "/scenes/airport-customs-hall-premium-v1.jpg"
        && reading.x === 1450 && reading.y === 658 && reading.screen.visible
        && reading.card?.[0] === "luggage scale platform" && reading.meaning?.[0] === "行李秤台面";
      return;
    }
    if (story === dialysis) {
      const reading = words["hospital-reception-desk-after-return"];
      record.complete = result.status === "passed" && photos.has("hospital-reception-desk-after-return")
        && reading?.scene === "hospital" && reading.photo === "/scenes/hospital-atrium-premium-v1.jpg"
        && reading.x === 81 && reading.y === 614 && reading.point.visible
        && reading.cards?.[0]?.word === "reception desk" && reading.cards[0].meaning === "接待台";
      return;
    }
    if (!required[story]) return;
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
