const fs = require("node:fs");
const path = require("node:path");

const evidence = path.join(process.env.RUNNER_TEMP, "evidence");
const readings = path.join(process.env.RUNNER_TEMP, "photo-readings");
const cafe = "cafe-pastry-case";
const hotel = "hotel-guest-room";
const arrivals = "arrivals-customs";
const dialysis = "hospital-reception-dialysis";
const registration = "outpatient-registration";
const registrationPhoto = "/scenes/outpatient-registration-v1.jpg";
const receptionPhoto = "/scenes/hospital-reception-v1.jpg";
const lab = "lab-patient-services";
const kiosk = "lab-report-kiosk";
const labPhoto = "/scenes/lab-patient-services-v1.jpg";
const kioskPhoto = "/scenes/lab-report-kiosk-v1.jpg";
const departures = "airport-flight-information";
const departuresPhoto = "/scenes/airport-flight-information-v1.jpg";
const checkIn = "check-in-counter";
const checkInPhoto = "/scenes/check-in-counter-premium-v1.jpg";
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
    const core = isCampus || [arrivals, dialysis, registration, lab, departures].includes(story);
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
    if (story === departures) {
      const entrance = words[`enter-${departures}`];
      const tap = photos.has(`enter-${departures}`) && entrance?.from === checkIn
        && entrance.x === 800 && entrance.y === 107 && entrance.point?.visible === true;
      record.oldEntranceMissing = result.status === "failed" && tap && entrance.hitTarget !== departures
        && entrance.scene === checkIn && entrance.photo === checkInPhoto
        && result.errors.some(e => e.message?.includes(`in ${checkIn} opens ${departures}`));
      const boardRead = name => {
        const row = words[name];
        return photos.has(name) && row?.scene === departures && row.photo === departuresPhoto && row.point?.visible === true
          && row.x === 1135 && row.y === 335 && row.word === "gate change notice" && row.meaning === "登机口变更提示";
      };
      const gesture = words["gate-change-notice-gesture"];
      const index = words["missed-announcement-index"];
      const returned = words["returned-counter-word"];
      record.complete = result.status === "passed" && tap && entrance.scene === departures
        && entrance.photo === departuresPhoto && entrance.hitTarget === departures
        && boardRead("flight-status-arrival") && boardRead("flight-status-magnified")
        && words["flight-status-magnified"].scale >= 3.4 && photos.has("gate-change-notice-end")
        && gesture?.scene === departures && gesture.asset === departuresPhoto && gesture.x === 1135 && gesture.y === 335
        && gesture.scale >= 3.4 && photos.has("missed-announcement-index") && index?.scene === departures
        && index.photo === departuresPhoto && index.word === "missed boarding announcement" && index.meaning === "错过登机广播"
        && index.markerCount === 0 && Boolean(index.before) && index.before === index.after
        && photos.has("returned-counter-word") && returned?.scene === checkIn && returned.photo === checkInPhoto
        && returned.point?.visible === true && returned.x === 572 && returned.y === 90
        && returned.word === "blank information screen" && returned.meaning === "空白信息屏";
      return;
    }
    if (story === lab) {
      const entrance = words["enter-lab-patient-services"];
      const tap = photos.has("enter-lab-patient-services") && entrance?.from === "hospital-reception"
        && entrance.x === 647 && entrance.y === 549 && entrance.point?.visible === true;
      record.oldEntranceMissing = result.status === "failed" && tap && entrance.hitTarget !== lab
        && entrance.scene === "hospital-reception" && entrance.photo === receptionPhoto
        && result.errors.some(e => e.message?.includes("in hospital-reception opens lab-patient-services"));
      const machine = words["enter-lab-report-kiosk"];
      const arrival = words["kiosk-detail-arrival"];
      const close = words["kiosk-detail-magnified"];
      const index = words["results-pending-index"];
      const bell = words["returned-service-bell"];
      const checkpoints = Object.keys(words);
      const returnedBelt = checkpoints.slice(checkpoints.indexOf("results-pending-index") + 1,
        checkpoints.indexOf("returned-service-bell")).some(name => {
        const row = words[name];
        return photos.has(name) && row?.scene === lab && row.photo === labPhoto && row.point?.visible === true
          && row.word === "queue barrier belt" && row.meaning === "排队隔离带" && row.x === 563 && row.y === 503;
      });
      record.complete = result.status === "passed" && tap && entrance.scene === lab
        && entrance.photo === labPhoto && entrance.hitTarget === lab
        && photos.has("enter-lab-report-kiosk") && machine?.from === lab && machine.scene === kiosk
        && machine.photo === kioskPhoto && machine.hitTarget === kiosk && machine.point?.visible === true
        && machine.x === 1211 && machine.y === 633
        && photos.has("kiosk-detail-arrival") && arrival?.scene === kiosk && arrival.photo === kioskPhoto
        && arrival.point?.visible === true && arrival.word === "barcode reader window" && arrival.meaning === "条码读取窗"
        && arrival.x === 801 && arrival.y === 332
        && photos.has("kiosk-detail-magnified") && close?.scene === kiosk && close.photo === kioskPhoto
        && close.word === arrival.word && close.meaning === arrival.meaning && close.scale >= 3.4
        && close.point?.visible === true && close.x === arrival.x && close.y === arrival.y
        && photos.has("results-pending-index") && index?.scene === kiosk && index.photo === kioskPhoto
        && index.word === "results pending" && index.meaning === "报告待出" && index.markerCount === 0
        && Boolean(index.before) && index.before === index.after && returnedBelt
        && photos.has("returned-service-bell") && bell?.scene === "hospital-reception" && bell.photo === receptionPhoto
        && bell.word === "service bell" && bell.meaning === "服务铃" && bell.x === 134 && bell.y === 664
        && bell.point?.visible === true;
      return;
    }
    if (story === registration) {
      const enter = words["enter-outpatient-registration"];
      const first = words["scanner-window-arrival"];
      const magnified = words["scanner-window-magnified"];
      const index = words["itemized-bill-index"];
      const bell = words["returned-reception-bell"];
      const entranceTap = photos.has("enter-outpatient-registration") && enter?.from === "hospital-reception"
        && enter?.x === 860 && enter.y === 487 && enter.point.visible === true;
      record.oldEntranceMissing = result.status === "failed" && entranceTap && enter.hitTarget !== registration
        && enter.scene === "hospital-reception" && enter.photo === receptionPhoto
        && result.errors.some(e => e.message?.includes("in hospital-reception opens outpatient-registration"));
      const camera = words["scanner-window-gesture"];
      const scannerRead = (key, row) => photos.has(key) && row?.photo === registrationPhoto
        && row.scene === registration && row.word === "scanner window" && row.meaning === "扫描窗"
        && row.x === 886 && row.y === 319 && row.point.visible === true;
      record.complete = result.status === "passed" && entranceTap && enter.scene === registration
        && enter.photo === registrationPhoto && enter.hitTarget === registration
        && scannerRead("scanner-window-arrival", first) && scannerRead("scanner-window-magnified", magnified)
        && magnified.scale >= 3.4 && photos.has("scanner-window-end") && camera?.scene === registration
        && camera.asset === registrationPhoto && camera.x === 886 && camera.y === 319 && camera.scale >= 3.4
        && photos.has("itemized-bill-index") && index?.scene === registration && index.photo === registrationPhoto
        && index.word === "itemized bill" && index.meaning === "费用明细单" && index.markerCount === 0
        && Boolean(index.before) && index.before === index.after && photos.has("returned-reception-bell")
        && bell?.scene === "hospital-reception" && bell.photo === receptionPhoto && bell.word === "service bell"
        && bell.meaning === "服务铃" && bell.x === 134 && bell.y === 664 && bell.point.visible === true;
      return;
    }
    if (isCampus) {
      const index = words["campus-class-timetable"];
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
