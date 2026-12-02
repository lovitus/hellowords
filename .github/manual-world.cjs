const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { stripVTControlCharacters } = require("node:util");

const cases = [
  {
    file: "scene-directory.spec.ts",
    title: "the minimap opens the whole scene tree and jumps across branches with the correct parent",
    observe(message) {
      assert.equal(firstLine(message), "clicking the map title should open the full scene hierarchy");
      assert.match(message, /element\(s\) not found/);
      return { directoryOpened: false };
    },
  },
  {
    file: "bilingual-photo-labels.spec.ts",
    title: "the elevator photograph keeps the full bilingual button labels readable when meanings change",
    observe(message, dir) {
      assert.equal(firstLine(message), "unselected elevator labels render at 14 CSS px or more with at least 4.5:1 contrast");
      const label = attachment(dir, "unselected-labels");
      assert.ok(label?.runs.length > 0);
      assert.ok(label.runs.every(run => run.fontPx === 10.5));
      assert.ok(Number.isFinite(label.frameContrast) && label.frameContrast >= 1 && label.frameContrast < 4.5);
      return { fontPx: label.runs[0].fontPx, contrast: label.frameContrast };
    },
  },
  {
    file: "scene-transition.spec.ts",
    title: "zooming past the old limit keeps the photograph until the entrance is clicked",
    observe(message, dir) {
      assert.match(message, /Expected(?: string)?:\s*"idle"/);
      assert.match(message, /Received(?: string)?:\s*"loading"/);
      assert.match(message, /world-app/);
      const context = fs.readFileSync(attachmentPath(dir, "error-context", "bin"), "utf8");
      const snapshots = [...context.matchAll(/^```yaml\r?\n([\s\S]*?)^```$/gm)].map(match => match[1]);
      assert.ok(snapshots.some(snapshot => snapshot.includes("City street")
        && snapshot.includes("正在展开 Science museum 的细节")));
      return { scene: "city-street", loadingSceneAfterWheel: "science-museum" };
    },
  },
  {
    file: "scene-anchor-grounding.spec.ts",
    title: "museum words keep unlocated anatomy in the index and point to the photographed rib",
    observe(message, dir) {
      assert.match(message, /Expected:\s*<\s*172\b/);
      const ribX = Number(message.match(/Received:\s*(\d+(?:\.\d+)?)/)?.[1]);
      // v2's point is at 187.5 source pixels, above the pictured skeleton.
      assert.ok(Math.abs(ribX - 187.5) < 1, `unexpected projected rib coordinate ${ribX}`);
      assertPng(dir, "museum-rib");
      return { ribX };
    },
  },
];

function firstLine(message) {
  return message.split(/\r?\n/, 1)[0].replace(/^Error: /, "");
}

function attachmentPath(directory, name, extension) {
  const entries = fs.readdirSync(directory).filter(file => file.replace(/^\d+-/, "") === `${name}.${extension}`);
  assert.equal(entries.length, 1, `${name} must have one recording`);
  return path.join(directory, entries[0]);
}

function attachment(directory, name) {
  return JSON.parse(fs.readFileSync(attachmentPath(directory, name, "json"), "utf8"));
}

function assertPng(directory, name) {
  assert.equal(fs.readFileSync(attachmentPath(directory, name, "png")).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
}

function target(file, title) {
  return cases.find(entry => entry.file === file && entry.title === title);
}

function verifyBefore(work) {
  const report = JSON.parse(fs.readFileSync(path.join(work, "evidence", "browser.json"), "utf8"));
  assert.equal(report.status, "failed");
  assert.equal(report.globalErrors, 0);
  assert.equal(report.cases.length, cases.length);
  assert.deepEqual(report.planned.toSorted(), report.cases.map(test => test.id).toSorted());
  assert.equal(new Set(report.planned).size, cases.length);
  const readings = cases.map(spec => {
    const matches = report.cases.filter(test => target(test.file, test.title) === spec);
    assert.equal(matches.length, 1, spec.title);
    const test = matches[0];
    assert.equal(test.retry, 0);
    assert.equal(test.device, "chromium");
    assert.equal(test.status, "failed");
    const dir = path.join(work, "readings", `${report.cases.indexOf(test) + 1}-${test.device}`);
    const errors = JSON.parse(fs.readFileSync(path.join(dir, "errors.json"), "utf8"));
    assert.equal(errors.length, 1, spec.title);
    assertPng(dir, "screenshot");
    const reading = spec.observe(stripVTControlCharacters(errors[0].message), dir);
    return { id: test.id, file: spec.file, title: spec.title, ...reading };
  });
  fs.writeFileSync(path.join(work, "evidence", "manual-before.json"), JSON.stringify(readings));
}

module.exports = { target };
if (require.main === module) {
  if (process.argv[2] === "list") {
    for (const spec of cases) console.log(`e2e/${spec.file} > ${spec.title}`);
  } else if (process.argv[2] === "before") {
    verifyBefore(process.env.RUNNER_TEMP);
  } else {
    throw Error("Expected list or before");
  }
}
