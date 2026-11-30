import { expect, test, type Locator } from "@playwright/test";
import { paintedWordCount } from "./canvas-words";
import { checkMagnifiedObject, openPhotographedRoute, projectPhoto, zoomBack } from "./photo-journey";

const hospital = { id: "hospital", photo: "/scenes/hospital-atrium-premium-v1.jpg" };
const reception = { id: "hospital-reception", photo: "/scenes/hospital-reception-v1.jpg" };
const optometry = { id: "optometry-exam-room", photo: "/scenes/optometry-exam-room-v1.jpg" };
const occluder = { word: "eye occluder", meaning: "遮眼板", x: 1237, y: 666 };

test("patients open the optometry exam room from reception and read the exam equipment before returning", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const app = page.getByTestId("world-app");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const surface = viewer.locator(".scene-surface");
  const card = page.locator('aside[aria-label$="word details"]');
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();

  async function settledPhoto() {
    let previous = "";
    await expect.poll(async () => {
      const current = await surface.evaluate(el => getComputedStyle(el).transform);
      const settled = current === previous;
      previous = current;
      return settled;
    }, { intervals: [300] }).toBe(true);
  }

  async function touchPhoto(x: number, y: number) {
    await settledPhoto();
    const point = await projectPhoto(image, x, y);
    expect(point.visible, `photo pixel (${x}, ${y}) is visible`).toBe(true);
    const hitTarget = await page.evaluate(p => document.elementFromPoint(p.x, p.y)
      ?.closest('[data-testid="scene-hotspot"]')?.getAttribute("data-target-scene") ?? null, point);
    if (isMobile) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    return { x, y, point, hitTarget };
  }

  async function record(name: string, action: object = {}) {
    await testInfo.attach(`${name}-result`, {
      body: JSON.stringify({
        ...action, scene: await app.getAttribute("data-scene-id"), photo: await image.getAttribute("src"),
        scale: Number(await surface.getAttribute("data-scene-scale")),
        word: (await card.locator("strong").allTextContents())[0] ?? null,
        meaning: (await card.locator("p").first().allTextContents())[0] ?? null,
      }),
      contentType: "application/json",
    });
    await testInfo.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  }

  async function enter(destination: typeof hospital, x: number, y: number) {
    const from = await app.getAttribute("data-scene-id");
    const touch = await touchPhoto(x, y);
    try {
      await expect.poll(() => app.getAttribute("data-scene-id"), {
        message: `touching the photograph at (${x}, ${y}) in ${from} opens ${destination.id}`,
      }).toBe(destination.id);
      await expect(app).toHaveAttribute("data-transition-state", "idle");
      await expect(viewer).toHaveAttribute("data-interaction-locked", "false");
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => [
        new URL(img.currentSrc).pathname, img.naturalWidth, img.naturalHeight,
      ])).toEqual([destination.photo, 1600, 900]);
      expect(touch.hitTarget).toBe(destination.id);
    } finally {
      await record(`enter-${destination.id}`, { from, ...touch });
    }
  }

  async function read(name: string, target: typeof occluder) {
    const touch = await touchPhoto(target.x, target.y);
    try {
      await expect(card.locator("strong"), `the photographed ${target.word} opens its own card`).toHaveText(target.word);
      await expect(card.locator("p").first()).toHaveText(target.meaning);
    } finally {
      await record(name, touch);
    }
    await activate(card.getByRole("button", { name: "关闭单词卡" }));
    await expect(card).toBeHidden();
  }

  await openPhotographedRoute(page, isMobile, [["hospital", "Hospital"]], hospital.photo,
    "027bfd9596fe551b513c8cd68ebe487553c1d75f21609c7519b88296460116a8");
  await activate(page.getByRole("button", { name: "收起小地图", exact: true }));
  const bilingual = page.getByTestId("meaning-toggle");
  if (await bilingual.getAttribute("aria-pressed") !== "true") await activate(bilingual);
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await enter(reception, 123, 651);
  // Upper menu row on the patient-facing touchscreen, left of the existing touchscreen word dot.
  await enter(optometry, 1114, 336);

  await read("optometry-occluder-arrival", occluder);
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "optometry-occluder", x: occluder.x, y: occluder.y,
    scene: optometry.id, asset: optometry.photo, destination: optometry.id, destinationAsset: optometry.photo, threshold: 3.4,
  });
  await read("optometry-occluder-magnified", occluder);

  await settledPhoto();
  const before = await surface.evaluate(el => getComputedStyle(el).transform);
  await activate(page.getByTestId("scene-word-index-toggle"));
  const index = page.getByTestId("scene-word-index");
  await index.getByRole("searchbox").fill("myopia");
  await activate(index.getByRole("button", { name: "myopia，近视，图中未标注", exact: true }));
  await expect(card.locator("strong")).toHaveText("myopia");
  await expect(card.locator("p").first()).toHaveText("近视");
  await expect(card.getByText("相关词 · 图中未标注", { exact: true })).toBeVisible();
  await settledPhoto();
  const after = await surface.evaluate(el => getComputedStyle(el).transform);
  const markerCount = await paintedWordCount(page, "myopia");
  await record("optometry-myopia-index", { before, after, markerCount });
  expect(after).toBe(before);
  expect(markerCount).toBe(0);
  await activate(card.getByRole("button", { name: "关闭单词卡" }));
  await expect(card).toBeHidden();
  if (await index.isVisible()) await activate(index.getByTestId("scene-word-index-close"));

  await zoomBack(page, isMobile, optometry.id, reception.id, reception.photo);
  await read("returned-reception-bell", { word: "service bell", meaning: "服务铃", x: 134, y: 664 });
  await activate(page.getByRole("button", { name: "← 返回上一层", exact: true }));
  await expect(app).toHaveAttribute("data-scene-id", hospital.id);
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(image).toHaveAttribute("src", hospital.photo);
  await read("returned-hospital-counter", { word: "reception desk", meaning: "接待台", x: 81, y: 614 });
});
