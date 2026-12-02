import { createHash } from "node:crypto";
import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";
import { paintedWordCount } from "./canvas-words";
import { photoReader } from "./photo-journey";

type Point = readonly [number, number];
type Outline = readonly Point[];

// Traced on the original 1600 × 900 photograph. The dark weighing surface
// sits inside the steel base. Each suitcase has its own visible silhouette.
const objects: { word: string; meaning: string; outline: Outline; assertion: string }[] = [
  {
    word: "left baggage scale", meaning: "左侧行李秤",
    outline: [[216, 677], [464, 642], [550, 735], [553, 801], [542, 817], [278, 866], [260, 860], [218, 718]],
    assertion: "left baggage scale leader must end on the photographed floor scale, clear of the cabinet door",
  },
  {
    word: "left scale platform", meaning: "左侧秤台",
    outline: [[245, 705], [469, 669], [531, 732], [277, 776]],
    assertion: "left scale platform leader must end on the dark weighing surface",
  },
  {
    word: "drop conveyor suitcase", meaning: "托运传送带行李箱",
    outline: [[450, 354], [470, 343], [513, 338], [542, 342], [601, 361], [616, 383], [621, 449],
      [618, 469], [602, 475], [495, 482], [485, 477], [485, 464], [498, 461], [497, 447],
      [469, 446], [469, 376]],
    assertion: "drop conveyor suitcase leader must end on the ribbed suitcase on the left belt",
  },
  {
    word: "second conveyor suitcase", meaning: "第二只传送带行李箱",
    outline: [[872, 355], [877, 345], [902, 338], [936, 334], [964, 338], [1039, 360], [1050, 376],
      [1055, 397], [1052, 449], [1047, 458], [1029, 465], [979, 471], [938, 461], [890, 445], [870, 431]],
    assertion: "second conveyor suitcase leader must end on the right suitcase shell",
  },
  {
    word: "right baggage scale", meaning: "右侧行李秤",
    outline: [[1276, 550], [1454, 520], [1556, 550], [1571, 565], [1571, 609], [1561, 618],
      [1400, 648], [1384, 640], [1276, 593]],
    assertion: "right baggage scale leader must end on the weighing unit to the right of the rollers",
  },
];

function containsPoint(outline: Outline, x: number, y: number) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[j];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

type PaintedLabel = {
  word: string; opacity: number; interactive: boolean;
  anchorX: number; anchorY: number; centerX: number; centerY: number;
  width: number; height: number;
};

function paintedPoint(viewer: Locator, word: string) {
  return viewer.evaluate((room, text) => {
    const canvas = room.querySelector<HTMLCanvasElement & { paintedLabels?: PaintedLabel[] }>(".label-canvas")!;
    const label = canvas.paintedLabels?.find((item) => item.word === text && item.interactive && item.opacity >= 0.52);
    if (!label) return null;
    const image = room.querySelector<HTMLImageElement>("img.scene-art")!;
    const photo = image.getBoundingClientRect();
    const frame = canvas.getBoundingClientRect();
    const x = frame.left + label.anchorX, y = frame.top + label.anchorY;
    return {
      anchorX: x, anchorY: y,
      photoX: (x - photo.left) * image.naturalWidth / photo.width,
      photoY: (y - photo.top) * image.naturalHeight / photo.height,
      anchorVisible: x >= frame.left && x < frame.right && y >= frame.top && y < frame.bottom,
      clickX: frame.left + label.centerX, clickY: frame.top + label.centerY,
      width: label.width, height: label.height,
    };
  }, word);
}

async function focusFromIndex(image: Locator, activate: (control: Locator) => Promise<void>, word: string, query = word) {
  const page = image.page();
  await activate(page.getByTestId("scene-word-index-toggle"));
  const index = page.getByTestId("scene-word-index");
  await index.getByRole("searchbox").fill(query);
  await activate(index.getByRole("button").filter({ has: page.getByText(word, { exact: true }) }));
  await expect(index).toBeHidden();
  const card = page.getByRole("complementary", { name: `${word} word details`, exact: true });
  await expect(card).toBeVisible();
  await (await image.elementHandle()).waitForElementState("stable");
  return card;
}

async function expectScene(page: Page, id: string) {
  const app = page.getByTestId("world-app");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  await expect(app).toHaveAttribute("data-scene-id", id);
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(viewer).toHaveAttribute("data-interaction-locked", "false");
  await expect(viewer.getByTestId("scene-interaction-layer")).toHaveAttribute("data-positioned", "true");
  await expect.poll(() => viewer.locator("img.scene-art").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
}

async function openAirportRoute(page: Page, isMobile: boolean, destination: "airport" | "baggage-drop-station") {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expectScene(page, "world-map");
  const minimap = page.getByRole("complementary", { name: "场景小地图" });
  for (const [id, title] of [
    ["city-street", "City street"], ["transit-hub", "Transit hub"], ["urban-services", "Urban services"],
    ["airport", "Airport"], ["check-in-counter", "Check-in counter"], ["baggage-drop-station", "Baggage-drop station"],
  ]) {
    const entrance = minimap.getByRole("button", { name: `进入 ${title}`, exact: true });
    await entrance.scrollIntoViewIfNeeded();
    await expect(entrance).toBeInViewport();
    if (isMobile) await entrance.tap();
    else await entrance.click();
    await expectScene(page, id);
    if (id === destination) return;
  }
}

function photoPoint(image: Locator, x: number, y: number) {
  return image.evaluate((img: HTMLImageElement, point) => {
    const photo = img.getBoundingClientRect();
    const frame = img.closest(".world-viewport")!.getBoundingClientRect();
    const screenX = photo.left + point.x * photo.width / img.naturalWidth;
    const screenY = photo.top + point.y * photo.height / img.naturalHeight;
    return { x: screenX, y: screenY, visible: screenX >= frame.left && screenX < frame.right && screenY >= frame.top && screenY < frame.bottom };
  }, { x, y });
}

// A single touch sequence. The center is computed before touchStart and
// stays fixed in screen coordinates even when the photograph hits a pan limit.
async function pinch(viewer: Locator, touch: CDPSession, center: { x: number; y: number }, factor: number, steps: number) {
  const fingers = await viewer.evaluate((room, { center, factor }) => {
    const viewport = room.querySelector(".world-viewport")!;
    const frame = viewport.getBoundingClientRect();
    for (const radius of [34, 48, 24, 60]) {
      for (const angle of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
        const dx = radius * Math.cos(angle), dy = radius * Math.sin(angle);
        if ([-1, 1].every((sign) => {
          const start = document.elementFromPoint(center.x + sign * dx, center.y + sign * dy);
          const x = center.x + sign * dx * factor, y = center.y + sign * dy * factor;
          return start && viewport.contains(start) && !start.closest("button")
            && x >= frame.left && x < frame.right && y >= frame.top && y < frame.bottom;
        })) return { dx, dy };
      }
    }
    return null;
  }, { center, factor });
  expect(fingers, "both fingers start on the scene and finish inside the viewport").not.toBeNull();
  const positions = (spread: number) => [-1, 1].map((sign, id) => ({
    id: id + 1, x: center.x + sign * fingers!.dx * spread, y: center.y + sign * fingers!.dy * spread,
  }));
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: positions(1) });
  const frames = [];
  try {
    for (let step = 1; step <= steps; step++) {
      const spread = 1 + (factor - 1) * step / steps;
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: positions(spread) });
      const frame = await viewer.page().evaluate(async (center) => {
        await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
        const room = document.querySelector(".viewer-shell:not([data-phase])");
        if (!room) return null;
        const img = room.querySelector<HTMLImageElement>("img.scene-art")!;
        const photo = img.getBoundingClientRect();
        return {
          scene: room.closest<HTMLElement>("[data-scene-id][data-transition-state]")?.dataset.sceneId,
          scale: Number(room.querySelector<HTMLElement>(".scene-surface")!.dataset.sceneScale),
          photoX: (center.x - photo.left) * img.naturalWidth / photo.width,
          photoY: (center.y - photo.top) * img.naturalHeight / photo.height,
          conveyorCue: room.querySelector<HTMLElement>('[data-target-scene="airport-baggage-conveyor"]')?.dataset.candidate,
        };
      }, center);
      if (frame) frames.push(frame);
    }
  } finally {
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  return { center, factor, fingers, frames };
}

test("folded airport minimap leaves the conveyor words readable after a pan", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "The overlap was observed in the desktop conveyor view.");
  await openAirportRoute(page, false, "baggage-drop-station");
  const map = page.getByTestId("scene-minimap");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  for (const [title, id] of [
    ["Airport baggage conveyor", "airport-baggage-conveyor"],
    ["Airport conveyor drive unit", "airport-conveyor-drive-unit"],
  ]) {
    await map.getByRole("button", { name: `进入 ${title}`, exact: true }).click();
    await expectScene(page, id);
  }
  await map.getByRole("button", { name: "收起小地图" }).click();
  const viewport = (await viewer.getByTestId("world-viewport").boundingBox())!;
  const x = viewport.x + viewport.width * 0.6;
  const y = viewport.y + viewport.height * 0.73;
  const image = viewer.locator("img.scene-art");
  const before = (await image.boundingBox())!;
  const drag = async (dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
  };
  await drag(80, -106);
  await expect.poll(async () => (await image.boundingBox())!.y).toBeCloseTo(before.y - 106, 0);
  await (await image.elementHandle()).waitForElementState("stable");

  const word = "Airport far belt edge";
  await expect.poll(() => paintedPoint(viewer, word)).not.toBeNull();
  const label = (await paintedPoint(viewer, word))!;
  const title = (await map.boundingBox())!;
  const overlapWidth = Math.min(label.clickX + label.width / 2, title.x + title.width)
    - Math.max(label.clickX - label.width / 2, title.x);
  const overlapHeight = Math.min(label.clickY + label.height / 2, title.y + title.height)
    - Math.max(label.clickY - label.height / 2, title.y);
  await testInfo.attach("folded-conveyor-label", {
    body: JSON.stringify({ word, label, title, overlapWidth, overlapHeight }), contentType: "application/json",
  });
  expect(Math.min(overlapWidth, overlapHeight), "the folded minimap must leave the entire far belt edge caption visible").toBeLessThanOrEqual(0);
  await page.mouse.click(label.clickX, label.clickY);
  const card = page.getByRole("complementary", { name: `${word} word details`, exact: true });
  await expect(card.getByText("机场远侧带边", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "关闭单词卡" }).click();
  await expect(card).toBeHidden();
  // The splice caption fits into the narrow space above the inner sidewall caption.
  await drag(60, -20);
  await drag(-35, 12);
  await expect.poll(async () => (await image.boundingBox())!.y).toBeCloseTo(before.y - 114, 0);
  const splice = "Airport belt splice line";
  await expect.poll(() => paintedPoint(viewer, splice)).not.toBeNull();
  const point = (await paintedPoint(viewer, splice))!;
  await page.mouse.click(point.clickX, point.clickY);
  const spliceCard = page.getByRole("complementary", { name: `${splice} word details`, exact: true });
  await expect(spliceCard.getByText("机场输送带接合线", { exact: true })).toBeVisible();
  await spliceCard.getByRole("button", { name: "关闭单词卡" }).click();
  await map.getByRole("button", { name: "展开小地图" }).click();
  await page.getByRole("button", { name: /返回上一层/ }).click();
  await expectScene(page, "airport-baggage-conveyor");
});

test("airport check-in opens the nearest self-service kiosk from its dot and reads the card reader without moving the photograph", async ({ page, isMobile }, testInfo) => {
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const stable = async () => (await image.elementHandle()).waitForElementState("stable");
  await openAirportRoute(page, isMobile, "airport");
  await activate(page.getByTestId("scene-minimap").getByRole("button", { name: "收起小地图" }));
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await stable();
  await activate(viewer.getByRole("button", { name: /^进入 Check-in counter\b/ }));
  await expectScene(page, "check-in-counter");
  await expect(image).toHaveAttribute("src", "/scenes/check-in-counter-premium-v1.jpg");

  const kiosk = "check-in self-service kiosk";
  const card = await focusFromIndex(image, activate, kiosk);
  await expect(card.getByText("值机自助机", { exact: true })).toBeVisible();
  const close = card.getByRole("button", { name: "关闭单词卡" });
  await activate(close);
  await expect(card).toBeHidden();
  await stable();
  await expect.poll(() => paintedPoint(viewer, kiosk)).toMatchObject({ anchorVisible: true });
  // Front of the nearest machine in the 1600 × 900 photograph. The narrow
  // strip of floor to its right separates this machine from the next kiosk.
  const front: Outline = [[669, 568], [681, 561], [779, 542], [789, 544], [795, 552],
    [836, 701], [838, 715], [837, 899], [713, 899], [712, 782], [666, 592], [664, 580]];
  await testInfo.attach("check-in-kiosk-before-tap", { body: await page.screenshot(), contentType: "image/png" });
  const dot = (await paintedPoint(viewer, kiosk))!;
  const onFront = containsPoint(front, dot.photoX, dot.photoY);
  await testInfo.attach("check-in-kiosk-dot-geometry", { body: JSON.stringify({ ...dot, front, onFront }), contentType: "application/json" });
  expect(onFront, "the check-in self-service kiosk dot must land on the photographed front of the nearest kiosk").toBe(true);
  if (isMobile) await page.touchscreen.tap(dot.anchorX, dot.anchorY);
  else await page.mouse.click(dot.anchorX, dot.anchorY);
  await expect(card.getByText("值机自助机", { exact: true })).toBeVisible();
  await testInfo.attach("check-in-kiosk-dot-card", { body: await page.screenshot(), contentType: "image/png" });
  await activate(close);
  await expect(card).toBeHidden();

  await stable();
  const camera = () => viewer.locator(".scene-surface").evaluate(el => getComputedStyle(el).transform);
  const before = await camera();
  const reader = "check-in kiosk card reader";
  const related = await focusFromIndex(image, activate, reader);
  await expect(related.getByText("值机自助机读卡器", { exact: true })).toBeVisible();
  await expect(related.getByText("相关词 · 图中未标注", { exact: true })).toBeVisible();
  await testInfo.attach("check-in-related-card-reader", { body: await page.screenshot(), contentType: "image/png" });
  await stable();
  expect(await camera(), "reading the related card reader keeps the same view of the kiosk").toBe(before);
  expect(await paintedWordCount(page, reader), "the card reader has no painted anchor on this photograph").toBe(0);
  await expectScene(page, "check-in-counter");
});

test("airport security checkpoint reads the front stanchion pole, looks up its collar and returns from both child scenes", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const stable = async () => (await image.elementHandle()).waitForElementState("stable");
  const camera = () => viewer.locator(".scene-surface").evaluate(el => getComputedStyle(el).transform);
  const fit = async () => {
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    await stable();
  };
  const pole = "stanchion pole";
  // Visible silver shaft on the 1600 × 900 photograph, from below the belt
  // fitting to the bottom edge. The signpost immediately to its right is separate.
  const shaft: Outline = [[377, 737], [391, 737], [399, 899], [384, 899]];

  async function readPole(visit: string) {
    await expectScene(page, "security-checkpoint");
    await expect(image).toHaveAttribute("src", "/scenes/airport-security-checkpoint-premium-v1.jpg");
    const card = await focusFromIndex(image, activate, pole);
    const close = card.getByRole("button", { name: "关闭单词卡" });
    await activate(close);
    await expect(card).toBeHidden();
    await stable();
    await expect.poll(() => paintedPoint(viewer, pole)).toMatchObject({ anchorVisible: true });
    const dot = (await paintedPoint(viewer, pole))!;
    await testInfo.attach(`${visit}-pole-geometry`, { body: JSON.stringify({ shaft, ...dot }), contentType: "application/json" });
    await testInfo.attach(`${visit}-pole-before-tap`, { body: await page.screenshot(), contentType: "image/png" });
    expect(containsPoint(shaft, dot.photoX, dot.photoY),
      "the stanchion pole dot must land on the visible shaft of the front queue post").toBe(true);
    if (isMobile) await page.touchscreen.tap(dot.anchorX, dot.anchorY);
    else await page.mouse.click(dot.anchorX, dot.anchorY);
    await expect(card.locator("strong")).toHaveText(pole);
    await expect(card.getByText("隔离柱杆", { exact: true })).toBeVisible();
    await activate(close);
    await expect(card).toBeHidden();
    await stable();
  }

  await openAirportRoute(page, isMobile, "airport");
  await activate(page.getByTestId("scene-minimap").getByRole("button", { name: "收起小地图" }));
  await fit();
  await activate(viewer.getByRole("button", { name: /^进入 Security checkpoint\b/ }));
  await readPole("checkpoint-arrival");

  const before = await camera();
  const collar = "queue post collar";
  const related = await focusFromIndex(image, activate, collar, "隔离柱环");
  await expect(related.getByText("隔离柱环", { exact: true })).toBeVisible();
  await expect(related.getByText("相关词 · 图中未标注", { exact: true })).toBeVisible();
  expect(await camera(), "looking up the collar keeps the same view of the front post").toBe(before);
  expect(await paintedWordCount(page, collar), "the collar has no painted word on this photograph").toBe(0);
  await activate(related.getByRole("button", { name: "关闭单词卡" }));
  await expect(related).toBeHidden();

  const housing = "baggage scanner housing";
  const housingCard = await focusFromIndex(image, activate, housing);
  const closeHousing = housingCard.getByRole("button", { name: "关闭单词卡" });
  await activate(closeHousing);
  await expect(housingCard).toBeHidden();
  await stable();
  await expect.poll(() => paintedPoint(viewer, housing)).toMatchObject({ anchorVisible: true });
  const housingDot = (await paintedPoint(viewer, housing))!;
  if (isMobile) await page.touchscreen.tap(housingDot.anchorX, housingDot.anchorY);
  else await page.mouse.click(housingDot.anchorX, housingDot.anchorY);
  await expect(housingCard.locator("strong")).toHaveText(housing);
  await expectScene(page, "security-checkpoint");
  await activate(closeHousing);
  await expect(housingCard).toBeHidden();

  for (const [id, entrance] of [
    ["carry-on-baggage-scanner", /^进入 Carry-on baggage scanner\b/],
    ["boarding-gate", /^进入 Boarding gate\b/],
  ] as const) {
    await test.step(`enter ${id} and read the checkpoint post on return`, async () => {
      await fit();
      await activate(viewer.getByRole("button", { name: entrance }));
      await expectScene(page, id);
      if (id === "boarding-gate") {
        await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1600, height: 950 });
        const meanings = page.getByTestId("meaning-toggle");
        if (await meanings.getAttribute("aria-pressed") !== "true") await activate(meanings);
        await fit();
        const { read, readIndex } = photoReader(page, isMobile, testInfo);
        await read("boarding-seatback-overview", { word: "seatback", meaning: "座椅靠背", x: 1308, y: 367 });
        await readIndex("boarding-gate-checked-bag", "Where do I pick up my gate-checked bag?", "我在哪里领取在登机口托运的行李？");
      }
      await activate(page.getByRole("button", { name: /返回上一层/ }));
      await readPole(`return-from-${id}`);
    });
  }
});

test("the checkpoint and carry-on scanner read their photographed equipment and keep the drawer handle in the index", async ({ page, isMobile }, testInfo) => {
  if (isMobile) await page.setViewportSize({ width: 385, height: 705 });
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const surface = viewer.locator(".scene-surface");
  const cards = page.getByRole("complementary", { name: / word details$/ });
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const camera = () => surface.evaluate(el => getComputedStyle(el).transform);
  const settledCamera = async () => {
    let previous: string | undefined;
    await expect.poll(async () => {
      const current = await camera();
      const unchanged = previous === current;
      previous = current;
      return unchanged;
    }, { intervals: [300], message: "the photograph has finished moving to the searched object" }).toBe(true);
  };
  const save = async (name: string, evidence: object) => {
    await testInfo.attach(`${name}-result`, { body: JSON.stringify(evidence), contentType: "application/json" });
    await testInfo.attach(name, { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
  };
  const close = async () => {
    await activate(cards.getByRole("button", { name: "关闭单词卡" }));
    await expect(cards).toBeHidden();
  };
  const openScene = async (name: RegExp, id: string, photo: string) => {
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    await settledCamera();
    await activate(viewer.getByRole("button", { name }));
    await expectScene(page, id);
    await expect(image).toHaveAttribute("src", photo);
  };
  const readObject = async (stage: string, word: string, meaning: string, point: Point, outline: Outline) => {
    const detail = await focusFromIndex(image, activate, word);
    await expect(detail.locator("p").first()).toHaveText(meaning);
    await settledCamera();
    await close();
    await settledCamera();
    await expect.poll(() => paintedPoint(viewer, word)).toMatchObject({ anchorVisible: true });
    const dot = (await paintedPoint(viewer, word))!;
    const inside = containsPoint(outline, dot.photoX, dot.photoY);
    await save(`${stage}-anchor`, { word, meaning, outline, dot, inside });
    expect.soft(inside, `${stage}: the painted dot is on the photographed ${word}`).toBe(true);

    const pixel = await photoPoint(image, ...point);
    expect(pixel.visible, `the photographed ${word} is in view`).toBe(true);
    if (isMobile) await page.touchscreen.tap(pixel.x, pixel.y);
    else await page.mouse.click(pixel.x, pixel.y);
    const actualCards = () => cards.evaluateAll(elements => elements.map(node => ({
      word: node.querySelector("strong")?.textContent, meaning: node.querySelector("p")?.textContent,
    })));
    await expect.soft.poll(actualCards, { timeout: 2500, message: `${stage}: a tap on the photograph opens ${word}` })
      .toEqual([{ word, meaning }]);
    const scene = await page.getByTestId("world-app").getAttribute("data-scene-id");
    await save(`${stage}-photo`, { point, pixel, scene, expected: { word, meaning }, actual: await actualCards() });
    if (await cards.isVisible()) await close();
  };

  await openAirportRoute(page, isMobile, "airport");
  const meaning = page.getByTestId("meaning-toggle");
  if (await meaning.getAttribute("aria-pressed") !== "true") await activate(meaning);
  await activate(page.getByTestId("scene-minimap").getByRole("button", { name: "收起小地图" }));
  await openScene(/^进入 Security checkpoint\b/, "security-checkpoint", "/scenes/airport-security-checkpoint-premium-v1.jpg");
  await openScene(/^进入 Carry-on baggage scanner\b/, "carry-on-baggage-scanner", "/scenes/carry-on-baggage-scanner-premium-v1.jpg");
  // The screen's four inner corners exclude the pale workstation behind it.
  await readObject("scanner-operator-monitor", "operator monitor", "操作员显示器", [232, 438],
    [[185, 401], [329, 385], [333, 478], [190, 499]]);

  const before = await camera();
  const handle = "viewing drawer handle";
  const related = await focusFromIndex(image, activate, handle);
  await expect(related.locator("p").first()).toHaveText("观察台抽屉把手");
  await settledCamera();
  const indexOnly = {
    note: await related.getByText("相关词 · 图中未标注", { exact: true }).isVisible(),
    painted: await paintedWordCount(page, handle), sameCamera: await camera() === before,
  };
  await save("scanner-drawer-handle-index", indexOnly);
  expect.soft(indexOnly, "the drawer handle is available from the index without a photographic anchor")
    .toEqual({ note: true, painted: 0, sameCamera: true });
  await close();
  await activate(page.getByRole("button", { name: /返回上一层/ }));
  await expectScene(page, "security-checkpoint");
  await expect(image).toHaveAttribute("src", "/scenes/airport-security-checkpoint-premium-v1.jpg");
  // The left grille sits below the silver lip and above a narrow trim strip.
  await readObject("checkpoint-scanner-vent", "scanner vent", "扫描器通风口", [626, 228],
    [[618, 222], [635, 225], [635, 233], [618, 230]]);
  if (!isMobile) {
    await page.setViewportSize({ width: 1600, height: 950 });
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    await expect(surface).toHaveAttribute("data-scene-scale", "1.000");
    const { read } = photoReader(page, isMobile, testInfo);
    const clock = await photoPoint(image, 1563, 201);
    const viewport = viewer.getByTestId("world-viewport");
    const cursor = () => viewport.evaluate(element => getComputedStyle(element).cursor);
    await page.getByTestId("scene-word-index-toggle").focus();
    await page.mouse.move(clock.x, clock.y);
    const clockCursor = await cursor();
    await page.keyboard.press("Enter");
    const index = page.getByTestId("scene-word-index");
    await expect(index).toBeVisible();
    const indexCursor = await cursor();
    await index.getByTestId("scene-word-index-close").click();
    await expect(index).toBeHidden();
    await page.mouse.move(clock.x, clock.y);
    const afterCloseCursor = await cursor();
    await save("checkpoint-hover", {
      scene: await page.getByTestId("world-app").getAttribute("data-scene-id"),
      photo: await image.getAttribute("src"), scale: Number(await surface.getAttribute("data-scene-scale")),
      clockCursor, indexCursor, afterCloseCursor,
    });
    expect.soft([clockCursor, indexCursor, afterCloseCursor], "the clock signals reading only while the photo is interactive")
      .toEqual(["pointer", "grab", "pointer"]);
    await read("checkpoint-wall-clock-overview", { word: "checkpoint wall clock", meaning: "安检区挂钟", x: 1563, y: 201 });
    await read("checkpoint-monitor-overview", { word: "computer monitor", meaning: "电脑显示器", x: 442, y: 341 });
    await read("checkpoint-queue-rail-overview", { word: "security queue rail", meaning: "安检排队栏杆", x: 252, y: 402 });
    // The top edge of the actual rail caption should still read the rail.
    const rail = await paintedPoint(viewer, "security queue rail");
    if (!rail) throw new Error("The checkpoint overview did not paint the security queue rail caption");
    const monitor = await photoPoint(image, 442, 341);
    const straightEdge = (rail.width - rail.height) / 2;
    const x = Math.max(rail.clickX - straightEdge, Math.min(rail.clickX + straightEdge, monitor.x));
    await page.mouse.click(x, Math.round(rail.clickY - rail.height / 2));
    await expect(cards.locator("strong")).toHaveText("security queue rail");
    await expect(cards.locator("p").first()).toHaveText("安检排队栏杆");
    await close();
  }
  await expect(page.getByTestId("world-app")).toHaveAttribute("data-scene-id", "security-checkpoint");
});

test("airport bag drop keeps photographed scale, platform and suitcase words on their objects and zooms back to check-in", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const app = page.getByTestId("world-app");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const photoWidth = () => image.evaluate((node) => node.getBoundingClientRect().width);
  const minimap = page.getByRole("complementary", { name: "场景小地图" });
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const screenshot = async (name: string) => testInfo.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  const original = "/scenes/baggage-drop-station-premium-v1.jpg";
  const station = "baggage-drop-station";
  const conveyor = "airport-baggage-conveyor";
  const touch = isMobile ? await page.context().newCDPSession(page) : null;

  async function zoomIn() {
    const before = await photoWidth();
    await activate(viewer.getByRole("button", { name: "Zoom in", exact: true }));
    await expect.poll(photoWidth, { message: "zoom in magnifies the baggage-drop photograph" }).toBeGreaterThan(before * 1.1);
    await (await image.elementHandle()).waitForElementState("stable");
    await expectScene(page, station);
  }

  async function fitScene() {
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    await (await image.elementHandle()).waitForElementState("stable");
  }

  async function magnifyAt(x: number, y: number) {
    const point = await photoPoint(image, x, y);
    expect(point.visible, `photographed target (${x}, ${y}) is in view`).toBe(true);
    if (!touch) {
      await page.mouse.move(point.x, point.y);
      await page.mouse.wheel(0, -260);
      return;
    }
    await pinch(viewer, touch, point, 1.48, 4);
  }

  async function zoomBack(from: string, to: string) {
    await fitScene();
    const outward = viewer.getByRole("button", { name: "Zoom out", exact: true });
    await expect.poll(async () => {
      if (await app.getAttribute("data-scene-id") === from && await viewer.getAttribute("data-interaction-locked") === "false") {
        await activate(outward);
      }
      return app.getAttribute("data-scene-id");
    }, { intervals: [400], timeout: 8_000, message: `zooming out of ${from} returns to ${to}` }).toBe(to);
    await expectScene(page, to);
  }

  const [response] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === original && r.ok()),
    openAirportRoute(page, isMobile, station),
  ]);
  const sha256 = createHash("sha256").update(await response.body()).digest("hex");
  expect(sha256).toBe("ae99367a4eadff96cac480b88e6dcc41f585b2078615786283116bd8bd117e90");
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => [
    new URL(img.currentSrc).pathname, img.naturalWidth, img.naturalHeight,
  ])).toEqual([original, 1600, 900]);
  await activate(minimap.getByRole("button", { name: "收起小地图" }));
  const fittedPlatforms = {
    left: await photoPoint(image, 381, 726), right: await photoPoint(image, 1400, 565),
  };
  await screenshot("baggage-drop-fit-both-platforms");

  for (const [i, target] of objects.entries()) {
    await test.step(target.word, async () => {
      const card = await focusFromIndex(image, activate, target.word);
      const close = card.getByRole("button", { name: "关闭单词卡" });
      const name = target.word.replaceAll(" ", "-");

      // Keep both pieces of evidence even on the first failing baseline.
      await expect.poll(() => paintedPoint(viewer, target.word)).toMatchObject({ anchorVisible: true });
      const point = (await paintedPoint(viewer, target.word))!;
      const onObject = (p: typeof point) => containsPoint(target.outline, p.photoX, p.photoY);
      await testInfo.attach(`${name}-geometry`, {
        body: JSON.stringify({ word: target.word, original, sha256, outline: target.outline, ...point, onObject: onObject(point) }),
        contentType: "application/json",
      });
      await screenshot(`${name}-view`);
      expect(onObject(point), target.assertion).toBe(true);
      if (i === 0) {
        expect(fittedPlatforms, "arrival shows both photographed weighing platforms before any camera control").toMatchObject({
          left: { visible: true }, right: { visible: true },
        });
      }

      await activate(close);
      await expect(card).toBeHidden();
      await (await image.elementHandle()).waitForElementState("stable");
      // On a phone the close-up separates nearby labels that share space in
      // the overview. Re-center the chosen object after magnifying the view.
      for (let step = 0; step < 3 && !(await paintedPoint(viewer, target.word))?.anchorVisible; step++) {
        await zoomIn();
        await focusFromIndex(image, activate, target.word);
        await activate(close);
        await expect(card).toBeHidden();
      }
      await expect.poll(() => paintedPoint(viewer, target.word)).toMatchObject({ anchorVisible: true });
      const pill = (await paintedPoint(viewer, target.word))!;
      expect(onObject(pill), target.assertion).toBe(true);
      if (isMobile) await page.touchscreen.tap(pill.clickX, pill.clickY);
      else await page.mouse.click(pill.clickX, pill.clickY);
      await expect(card).toBeVisible();
      await expect(card.locator("strong")).toHaveText(target.word);
      await expect(card.locator("p").first()).toHaveText(target.meaning);
      await expectScene(page, station);
      await screenshot(`${name}-painted-card`);
      await activate(close);
      await expect(card).toBeHidden();
    });
  }

  // The right suitcase shell and the silver rollers belong to different
  // objects. Aim the two gestures at those pixels in the same original image.
  await fitScene();
  const surface = viewer.locator(".scene-surface");
  await expect.poll(async () => {
    await expect(app, "inspecting the right suitcase stays at baggage drop").toHaveAttribute("data-scene-id", station, { timeout: 500 });
    await magnifyAt(955, 407);
    return Number(await surface.getAttribute("data-scene-scale"));
  }, { intervals: [400], timeout: 8_000, message: "the right suitcase magnifies past the conveyor entry scale" }).toBeGreaterThan(3.5);
  await (await image.elementHandle()).waitForElementState("stable");
  await expectScene(page, station);
  expect((await photoPoint(image, 955, 407)).visible, "the same right suitcase stays in the magnified frame").toBe(true);
  await screenshot("right-suitcase-magnified");
  const suitcaseCamera = await surface.evaluate((node) => getComputedStyle(node).transform);
  const related = await focusFromIndex(image, activate, "bag-drop queue belt", "行李托运隔离带");
  await expect(related.getByText("行李托运隔离带", { exact: true })).toBeVisible();
  await expect(surface).toHaveCSS("transform", suitcaseCamera);
  await activate(related.getByRole("button", { name: "关闭单词卡" }));
  await expect(related).toBeHidden();
  await fitScene();
  await expectScene(page, station);
  await expect.poll(async () => {
    await expect(app).toHaveAttribute("data-scene-id", station);
    await magnifyAt(1080, 551);
    return Number(await surface.getAttribute("data-scene-scale"));
  }, { intervals: [400], timeout: 8_000, message: "the photographed silver rollers magnify past their old entry threshold" }).toBeGreaterThan(3.5);
  await (await image.elementHandle()).waitForElementState("stable");
  await expectScene(page, station);
  await expect(image).toHaveAttribute("src", original);
  expect((await photoPoint(image, 1080, 551)).visible).toBe(true);
  const entrance = viewer.getByTestId("scene-portal-preview");
  await expect(entrance).toHaveAttribute("data-target-scene", conveyor);
  await activate(entrance);
  await expectScene(page, conveyor);
  await expect(image).toHaveAttribute("src", "/scenes/airport-baggage-conveyor-premium-v1.jpg");
  await screenshot("silver-rollers-conveyor-entry");
  await zoomBack(conveyor, station);
  await expect(image).toHaveAttribute("src", original);
  await screenshot("baggage-drop-return");
  await zoomBack(station, "check-in-counter");
  await expect(minimap.getByRole("heading", { name: /^Check-in counter\b/ })).toBeVisible();
  await expect(image).toHaveAttribute("src", "/scenes/check-in-counter-premium-v1.jpg");
  await screenshot("check-in-counter-return");
  await touch?.detach();
});

test.describe("portrait airport route", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test.skip(({ isMobile }) => !isMobile, "These regressions use a 390 × 778 touch exploration area.");

  test("airport Fit keeps the entire left check-in entrance tappable", async ({ page }, testInfo) => {
    await openAirportRoute(page, true, "airport");
    const viewer = page.locator(".viewer-shell:not([data-phase])");
    const image = viewer.locator("img.scene-art");
    const width = () => image.evaluate((img) => img.getBoundingClientRect().width);
    const originalWidth = await width();
    await viewer.getByRole("button", { name: "Zoom in", exact: true }).tap();
    await expect.poll(width).toBeGreaterThan(originalWidth * 1.1);
    await viewer.getByRole("button", { name: "Fit scene", exact: true }).tap();
    await (await image.elementHandle()).waitForElementState("stable");
    const entrance = viewer.getByRole("button", { name: /^进入 Check-in counter\b/ });
    await testInfo.attach("airport-fit-left-entrance", { body: await page.screenshot(), contentType: "image/png" });
    await expect(entrance, "airport Fit keeps the whole left check-in button inside the phone viewport").toBeInViewport({ ratio: 1 });
    const hit = await entrance.evaluate((button) => {
      const box = button.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      const reachable = [[0, 0], [-0.4, 0], [0.4, 0], [0, -0.4], [0, 0.4]].every(([dx, dy]) => (
        button.contains(document.elementFromPoint(x + dx * box.width, y + dy * box.height))
      ));
      return { x, y, reachable };
    });
    expect(hit.reachable, "the center and edges of the left check-in button receive touch input").toBe(true);
    // A raw tap cannot scroll an off-screen control into view.
    await page.touchscreen.tap(hit.x, hit.y);
    await expectScene(page, "check-in-counter");
  });

  test("pinching the photographed rollers keeps baggage drop until its entrance is tapped", async ({ page }, testInfo) => {
    const station = "baggage-drop-station";
    await openAirportRoute(page, true, station);
    await page.getByRole("button", { name: "收起小地图" }).tap();
    const viewer = page.locator(".viewer-shell:not([data-phase])");
    const image = viewer.locator("img.scene-art");
    const frame = await viewer.locator(".world-viewport").boundingBox();
    expect(frame).toMatchObject({ width: 390, height: 778 });
    const touch = await page.context().newCDPSession(page);
    const fit = async () => {
      await viewer.getByRole("button", { name: "Fit scene", exact: true }).tap();
      await (await image.elementHandle()).waitForElementState("stable");
    };
    const gesture = async (name: string, x: number, y: number, spread: number, steps: number) => {
      const center = await photoPoint(image, x, y);
      expect(center.visible, `${name} begins on the photograph`).toBe(true);
      const trace = await pinch(viewer, touch, center, spread, steps);
      await testInfo.attach(name, { body: JSON.stringify(trace), contentType: "application/json" });
      return trace.frames;
    };
    try {
      await fit();
      await gesture("fixed-midpoint-rollers", 1080, 551, 3.65, 24);
      await testInfo.attach("fixed-midpoint-rollers-end", { body: await page.screenshot(), contentType: "image/png" });
      await expectScene(page, station);
      const entrance = viewer.getByTestId("scene-portal-preview");
      await expect(entrance).toHaveAttribute("data-target-scene", "airport-baggage-conveyor");
      await entrance.tap();
      await expectScene(page, "airport-baggage-conveyor");
      await page.getByRole("button", { name: /返回上一层/ }).tap();
      await expectScene(page, station);
      await fit();

      // End a roller pinch below the entry threshold while the same scene
      // still owns both objects. Start the next gesture without a camera reset.
      const seed = await gesture("rollers-before-lift", 1080, 551, 1.36, 6);
      expect(seed.some((frame) => frame.conveyorCue === "true"), "the first gesture nominated the photographed rollers").toBe(true);
      expect(Math.max(...seed.map((frame) => frame.scale))).toBeLessThan(3.25);
      const suitcase = await gesture("fresh-right-suitcase-pinch", 955, 407, 3.65, 24);
      expect(suitcase.some((frame) => frame.scene === station && frame.scale >= 3.25),
        "the fresh suitcase gesture reached conveyor-entry magnification").toBe(true);
      await (await image.elementHandle()).waitForElementState("stable");
      await expectScene(page, station);
      expect((await photoPoint(image, 955, 407)).visible, "the right suitcase remains in the photograph").toBe(true);
      await testInfo.attach("fresh-right-suitcase-end", { body: await page.screenshot(), contentType: "image/png" });
    } finally {
      await touch.detach();
    }
  });
});
