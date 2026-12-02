import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";

interface Raster {
  src: string;
  width: number;
  height: number;
}

const photoSelector = ".viewer-shell:not([data-phase]) img.scene-art";
const apartmentCenter = { x: 1600 / 2604, y: 695 / 989 };

async function waitForScene(page: Page, id: string) {
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-id", id);
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  await expect(page.getByTestId("scene-interaction-layer")).toHaveAttribute("data-positioned", "true");
  const photo = page.locator(photoSelector);
  await expect(photo).toBeVisible();
  await photo.evaluate((image: HTMLImageElement) => image.decode());
  return photo;
}

function sample(photo: Locator) {
  return photo.evaluate((image: HTMLImageElement, center) => {
    const { left, top, width, height } = image.getBoundingClientRect();
    const viewport = image.closest(".world-viewport")!.getBoundingClientRect();
    const marker = image.closest(".viewer-shell")!
      .querySelector<HTMLElement>('.scene-hotspot-region[data-portal-id="enter-home"]')!.getBoundingClientRect();
    const canvas = document.createElement("canvas");
    canvas.width = 12;
    canvas.height = 8;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    // Compare the actual pixels surrounding the illustrated apartment at both resolutions.
    ctx.drawImage(image, image.naturalWidth * (center.x - 0.04), image.naturalHeight * (center.y - 0.07),
      image.naturalWidth * 0.08, image.naturalHeight * 0.14, 0, 0, canvas.width, canvas.height);
    const pixels = [...ctx.getImageData(0, 0, canvas.width, canvas.height).data].filter((_, i) => i % 4 !== 3);
    return {
      src: new URL(image.currentSrc).pathname, decoded: [image.naturalWidth, image.naturalHeight],
      rect: { left, top, width, height }, dpr: window.devicePixelRatio,
      visible: image.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        && Math.min(left + width, viewport.right) > Math.max(left, viewport.left)
        && Math.min(top + height, viewport.bottom) > Math.max(top, viewport.top),
      paintedCenter: { x: left + width * center.x, y: top + height * center.y },
      portalCenter: { x: marker.left + marker.width / 2, y: marker.top + marker.height / 2 }, pixels,
    };
  }, apartmentCenter);
}

async function record(info: TestInfo, page: Page, phase: string, observation: object) {
  await info.attach(phase, { body: JSON.stringify(observation), contentType: "application/json" });
  await info.attach(phase, { body: await page.screenshot(), contentType: "image/png" });
}

test("the atlas photograph survives an apartment round trip and sharpens in place on zoom", async ({
  page, request, isMobile,
}, info) => {
  const response = await request.get("/data/scenes/world-map.json");
  expect(response.ok()).toBe(true);
  const { assets: { base, high } } = await response.json() as { assets: { base: Raster; high: Raster } };
  const fullSize = (url: URL) => url.pathname === base.src || url.pathname === high.src;
  const fullRequests: string[] = [];
  page.on("request", req => {
    const url = new URL(req.url());
    if (fullSize(url)) fullRequests.push(url.pathname);
  });
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  const photo = await waitForScene(page, "world-map");
  const first = await sample(photo);
  await record(info, page, "atlas-first", { ...first, fullRequests });
  expect(first.visible).toBe(true);
  expect(first.decoded[0] + 1).toBeGreaterThanOrEqual(first.rect.width * first.dpr);
  expect(first.decoded[1] + 1).toBeGreaterThanOrEqual(first.rect.height * first.dpr);
  if (isMobile) {
    expect(first.src).toBe(base.src);
    expect(first.decoded).toEqual([base.width, base.height]);
  } else {
    expect(first.decoded[0], "desktop atlas overview decodes fewer pixels than the full base photograph").toBeLessThan(base.width);
    expect(fullRequests).toEqual([]);
  }

  const entrance = page.locator('[data-testid="scene-hotspot"][data-target-scene="apartment"]');
  if (isMobile) await entrance.tap();
  else await entrance.click();
  const child = await waitForScene(page, "apartment");
  const apartment = await child.evaluate((img: HTMLImageElement) => new URL(img.currentSrc).pathname);
  expect(apartment).not.toBe(first.src);
  if (!isMobile) expect(fullRequests).toEqual([]);
  const back = page.getByRole("button", { name: /返回上一层/u });
  if (isMobile) await back.tap();
  else await back.click();
  await waitForScene(page, "world-map");
  const returned = await sample(photo);
  await record(info, page, "atlas-return", { ...returned, apartment, fullRequests });
  expect(returned.src).toBe(first.src);
  expect(returned.decoded).toEqual(first.decoded);
  if (isMobile) return;
  expect(fullRequests).toEqual([]);

  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(fullSize, async route => {
    await pending;
    await route.continue();
  });
  try {
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect.poll(() => fullRequests.length).toBeGreaterThan(0);
    // Compare the raster swap at one settled camera, after the reader's zoom.
    await expect.poll(async () => (await photo.boundingBox())!.width).toBeGreaterThan(returned.rect.width);
    await (await photo.elementHandle()).waitForElementState("stable", { timeout: 8_000 });
    const held = await sample(photo);
    await record(info, page, "atlas-zoom-waiting", { ...held, fullRequests });
    expect(held.visible).toBe(true);
    expect(held.src).toBe(first.src);
    expect(held.decoded).toEqual(first.decoded);
    release();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => (
      img.complete && img.naturalWidth >= 1 ? new URL(img.currentSrc).pathname : ""
    ))).toBe(base.src);
    await photo.evaluate((img: HTMLImageElement) => img.decode());
    const sharp = await sample(photo);
    await record(info, page, "atlas-zoom-decoded", { ...sharp, fullRequests });
    expect(sharp.visible).toBe(true);
    expect(sharp.decoded).toEqual([base.width, base.height]);
    for (const key of ["left", "top", "width", "height"] as const) {
      expect(Math.abs(held.rect[key] - sharp.rect[key])).toBeLessThan(1);
    }
    for (const frame of [held, sharp]) {
      for (const axis of ["x", "y"] as const) {
        expect(Math.abs(frame.paintedCenter[axis] - frame.portalCenter[axis])).toBeLessThanOrEqual(1);
      }
    }
    expect(Math.max(...sharp.pixels) - Math.min(...sharp.pixels)).toBeGreaterThan(32);
    const difference = sharp.pixels.reduce((sum, v, i) => sum + Math.abs(v - held.pixels[i]), 0);
    expect(difference / sharp.pixels.length, "the same photograph surrounds the apartment entrance").toBeLessThan(8);
  } finally {
    release();
  }
});
