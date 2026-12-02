import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { photoReader, pinch } from "./photo-journey";

type Rect = { x: number; y: number; width: number; height: number };
type Word = { id: string; opacity: number; interactive: boolean; centerX: number; centerY: number;
  anchorX: number; anchorY: number; width: number; height: number; label: { x: number; y: number } };

async function attach(info: TestInfo, page: Page, name: string, value: unknown) {
  await info.attach(name, { body: JSON.stringify(value), contentType: "application/json" });
  await info.attach(name, { body: await page.screenshot(), contentType: "image/png" });
}

async function settledScene(page: Page, id: string) {
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-id", id);
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  const view = page.locator(".viewer-shell:not([data-phase])");
  await expect(view).toHaveAttribute("data-interaction-locked", "false");
  await expect(view.getByTestId("scene-interaction-layer")).toHaveAttribute("data-positioned", "true");
  await view.locator("img.scene-art").evaluate((img: HTMLImageElement) => img.decode());
  return view;
}

async function apartmentFrame(view: Locator, scale: string) {
  await expect(view.locator(".scene-surface")).toHaveAttribute("data-scene-scale", scale);
  await expect(view.getByTestId("scene-label-layer")).toHaveAttribute("data-motion-frozen", "false");
  const snapshot = () => view.evaluate(root => {
    const canvas = root.querySelector<HTMLCanvasElement & { paintedLabels?: Word[] }>(".label-canvas")!;
    const surface = root.querySelector<HTMLElement>(".scene-surface")!;
    const art = root.querySelector<HTMLImageElement>("img.scene-art")!;
    const photo = art.getBoundingClientRect(), layer = canvas.getBoundingClientRect();
    const rect = (r: DOMRect): Rect => ({ x: r.x, y: r.y, width: r.width, height: r.height });
    const words = (canvas.paintedLabels ?? []).filter(w => w.opacity > 0.025).map(w => ({
      id: w.id, readable: w.interactive && w.opacity >= 0.52, x: w.centerX, y: w.centerY,
      width: w.width, height: w.height, anchorX: w.anchorX, anchorY: w.anchorY,
      error: Math.hypot(photo.left - layer.left + w.label.x * photo.width / 1600 - w.anchorX,
        photo.top - layer.top + w.label.y * photo.height / 900 - w.anchorY),
    })).sort((a, b) => a.id.localeCompare(b.id));
    return { scale: surface.dataset.sceneScale, photo: new URL(art.currentSrc).pathname,
      photoRect: rect(photo), canvasRect: rect(layer), positioned: words.length,
      readable: words.filter(w => w.readable).length, reported: Number(canvas.dataset.readableCount), words };
  });
  let previous = "", start = 0;
  await expect.poll(async () => {
    const frame = await snapshot(), key = JSON.stringify(frame);
    if (key !== previous) { previous = key; start = Date.now(); }
    return frame.readable > 0 && Date.now() - start >= 450;
  }, { intervals: [150], timeout: 10_000 }).toBe(true);
  const frame = await snapshot();
  expect(frame.photo).toBe("/scenes/apartment-bright-v2.jpg");
  expect(frame.reported).toBe(frame.readable);
  expect(Math.max(...frame.words.map(w => w.error))).toBeLessThanOrEqual(1);
  return frame;
}

async function readMobileWardrobe(page: Page, info: TestInfo) {
  await page.getByRole("button", { name: /打开场景结构图/ }).tap();
  const tree = page.getByRole("dialog", { name: "场景结构图" });
  await tree.getByRole("searchbox", { name: "搜索场景" }).fill("卧室");
  await tree.getByRole("button", { name: "卧室 Bedroom", exact: true }).tap();
  const view = await settledScene(page, "bedroom");
  const collapse = page.getByRole("button", { name: "收起小地图", exact: true });
  if (await collapse.isVisible()) await collapse.tap();
  await page.getByTestId("scene-word-index-toggle").tap();
  const index = page.getByTestId("scene-word-index");
  await index.getByRole("searchbox").fill("tissue box");
  await index.getByRole("button").filter({ has: page.getByText("tissue box", { exact: true }) }).tap();
  const tissues = page.getByRole("complementary", { name: "tissue box word details", exact: true });
  await expect(tissues).toBeVisible();
  await (await view.locator("img.scene-art").elementHandle())!.waitForElementState("stable");
  await tissues.getByRole("button", { name: "关闭单词卡" }).tap();
  await expect(tissues).toBeHidden();
  await photoReader(page, true, info).touchPhoto(787, 484);
  const word = page.getByRole("complementary", { name: "alarm clock word details", exact: true });
  await expect(word.getByText("闹钟", { exact: true })).toBeVisible();
  await view.locator('[data-testid="scene-hotspot"][data-target-scene="wardrobe-interior"]').focus();
  const door = view.getByTestId("scene-portal-preview");
  await expect(door).toHaveAttribute("data-target-scene", "wardrobe-interior");
  await expect(door).toBeVisible();
  await expect(word).toBeVisible();
  await (await door.elementHandle())!.waitForElementState("stable");
  await (await word.elementHandle())!.waitForElementState("stable");
  const measurement = await door.evaluate(el => {
    const word = document.querySelector<HTMLElement>('aside[aria-label="alarm clock word details"]')!;
    const r = el.getBoundingClientRect(), w = word.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const rect = (b: DOMRect) => ({ x: b.x, y: b.y, width: b.width, height: b.height });
    const identify = (target: EventTarget | null) => target instanceof Node && el.contains(target) ? "entrance"
      : target instanceof Node && word.contains(target) ? "word" : "other";
    document.addEventListener("pointerdown", event => {
      (window as Window & { photographedDoorReceiver?: string }).photographedDoorReceiver = identify(event.target);
    }, { capture: true, once: true });
    return { x, y, door: rect(r), word: rect(w), gapAboveEntrance: r.top - w.bottom,
      top: identify(document.elementFromPoint(x, y)),
      overlap: Math.max(0, Math.min(r.right, w.right) - Math.max(r.left, w.left)) *
        Math.max(0, Math.min(r.bottom, w.bottom) - Math.max(r.top, w.top)) };
  });
  await attach(info, page, "wardrobe-before-tap", measurement);
  await page.touchscreen.tap(measurement.x, measurement.y);
  const receiver = await page.evaluate(() => (window as Window & { photographedDoorReceiver?: string }).photographedDoorReceiver);
  if (receiver === "entrance") await settledScene(page, "wardrobe-interior");
  const scene = await page.getByTestId("world-app").getAttribute("data-scene-id");
  await attach(info, page, "wardrobe-after-tap", { receiver, scene });
  return { ...measurement, receiver, scene };
}

test("the photographed entrance is legible and preserves the fitted apartment", async ({ page, isMobile }, info) => {
  const press = (button: Locator) => isMobile ? button.tap() : button.click();
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  const view = await settledScene(page, "world-map");
  const toggle = page.getByTestId("meaning-toggle");
  if (await toggle.getAttribute("aria-pressed") !== "true") await press(toggle);

  // Check the styles actually loaded by this browser and the two photographs' scene contracts.
  const links = await page.evaluate(() => [...document.styleSheets].map(sheet => sheet.href)
    .filter((href): href is string => Boolean(href)).map(href => new URL(href))
    .filter(url => url.origin === location.origin).map(url => url.pathname));
  expect(links.length).toBeGreaterThan(0);
  const assets: Record<string, string> = {};
  for (const path of [...new Set([...links, "/data/scenes/world-map.json", "/data/scenes/apartment.json"])]) {
    const resource = await page.request.get(path);
    expect(resource.ok()).toBe(true);
    const received = await resource.body();
    expect(received.equals(await readFile(`dist/client${path}`)), path).toBe(true);
    assets[path] = createHash("sha256").update(received).digest("hex");
  }
  await info.attach("served", { body: JSON.stringify(assets), contentType: "application/json" });

  // Keyboard focus exposes the same real card without entering a destination on touch.
  await page.keyboard.press("Tab");
  const door = (id: string) => view.locator(`[data-testid="scene-hotspot"][data-target-scene="${id}"]`);
  const preview = view.getByTestId("scene-portal-preview");
  const longDoor = door("supermarket-grocery");
  await longDoor.focus();
  await expect(preview).toHaveAttribute("data-target-scene", "supermarket-grocery");
  await expect(preview.locator("small")).toHaveText("点击进入");
  await expect(preview.locator("strong")).toHaveText("Supermarket grocery");
  await expect(preview.locator("em")).toBeVisible();
  const caption = longDoor.locator(".scene-hotspot-caption");
  await expect(caption).toBeVisible();
  await expect.poll(() => caption.evaluate(el => Number(getComputedStyle(el).opacity))).toBe(1);
  await (await preview.elementHandle())!.waitForElementState("stable");
  const measure = (node: Locator) => node.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = el.getBoundingClientRect();
    const lines = [...range.getClientRects()].filter(line => line.width && line.height);
    return { text: el.textContent, font: parseFloat(getComputedStyle(el).fontSize), lines: lines.length,
      rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      fits: lines.every(line => line.left >= r.left - 1 && line.right <= r.right + 1 &&
        line.top >= r.top - 1 && line.bottom <= r.bottom + 1) };
  });
  const layers = await view.locator(".world-viewport").evaluate(room => {
    const backdrop = (el: Element | null) => el ? getComputedStyle(el).backdropFilter : null;
    const edge = room.querySelector(".viewport-vignette");
    return { mapBackdrop: backdrop(document.querySelector('[data-testid="scene-minimap"]')),
      headerBackdrop: backdrop(document.querySelector("header")), edgeShadow: edge ? getComputedStyle(edge).boxShadow : null };
  });
  const card = { hint: await measure(preview.locator("small")), title: await measure(preview.locator("strong")), layers,
    translation: await measure(preview.locator("em")), caption: await measure(caption),
    door: await longDoor.boundingBox(), preview: await preview.boundingBox() };
  await attach(info, page, "entrance", card);

  await door("apartment").focus();
  await expect(preview).toHaveAttribute("data-target-scene", "apartment");
  await press(preview);
  await settledScene(page, "apartment");
  if (await toggle.getAttribute("aria-pressed") === "true") await press(toggle);
  if (!isMobile) await page.mouse.move(1, 1);
  const overview = await apartmentFrame(view, "1.000");
  await attach(info, page, "apartment-fit", overview);
  // Reach the minimum in one gesture. A new outward gesture after pausing at 0.74
  // is intentionally allowed to exit the apartment.
  if (isMobile) {
    const fingers = await view.getByTestId("world-viewport").evaluate(room => {
      const r = room.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      for (const [dx, dy] of [[64, 0], [0, 64], [45, 45], [45, -45]]) {
        const points = [{ x: x - dx, y: y - dy }, { x: x + dx, y: y + dy }];
        if (points.every(p => {
          const target = document.elementFromPoint(p.x, p.y);
          return target && room.contains(target) && !target.closest("button");
        })) return points;
      }
      return null;
    });
    expect(fingers).not.toBeNull();
    await pinch(page, fingers![0], fingers![1], 0.52);
  } else {
    await page.getByRole("button", { name: "Zoom out", exact: true }).dblclick();
  }
  const minimum = await apartmentFrame(view, "0.680");
  await attach(info, page, "apartment-minimum", minimum);
  await press(page.getByRole("button", { name: /返回上一层/ }));
  await settledScene(page, "world-map");
  await info.attach("returned", { body: await page.screenshot(), contentType: "image/png" });
  const wardrobe = isMobile ? await readMobileWardrobe(page, info) : null;

  // Keep geometry, both readable apartment views and the manual return even on the original UI.
  expect(card.hint.font, "readable click-to-enter hint").toBeGreaterThanOrEqual(13);
  expect(card.title.font).toBeGreaterThanOrEqual(17);
  expect(card.translation.font).toBeGreaterThanOrEqual(13);
  expect(card.caption.font).toBeGreaterThanOrEqual(13);
  expect(card.caption.fits, "the visible caption contains the complete destination name").toBe(true);
  if (wardrobe) {
    expect(wardrobe.overlap, "open word card leaves the wardrobe prompt uncovered").toBe(0);
    expect(wardrobe.top).toBe("entrance");
    expect(wardrobe.receiver).toBe("entrance");
    expect(wardrobe.scene).toBe("wardrobe-interior");
  }
});
