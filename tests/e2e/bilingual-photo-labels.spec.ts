import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { openPhotographedRoute, projectPhoto } from "./photo-journey";

declare global {
  interface Window {
    readBilingualSprite: ReturnType<typeof installPaintRecorder>;
  }
}

// Observe the native draws on each sprite and the sprites actually composited
// into the label canvas. Layout metadata cannot tell us if a glyph was cut off.
function installPaintRecorder() {
  type Box = { left: number; right: number; top: number; bottom: number };
  type Paint = { color: string; alpha: number };
  type Run = { text: string; font: string; x: number; y: number; ink: Box; paint: Paint; clippedByMaxWidth: boolean };
  type Sprite = { runs: Run[]; body?: Box; cornerRadius?: number; backing?: Paint };
  type Draw = {
    sprite: Sprite; pixelWidth: number; pixelHeight: number;
    x: number; y: number; w: number; h: number; opacity: number;
  };
  type SpriteContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const sprites = new WeakMap<HTMLCanvasElement | OffscreenCanvas | ImageBitmap, Sprite>();
  const frames = new WeakMap<HTMLCanvasElement, Draw[]>();
  const spriteFor = (canvas: HTMLCanvasElement | OffscreenCanvas) => {
    let sprite = sprites.get(canvas);
    if (!sprite) { sprite = { runs: [] }; sprites.set(canvas, sprite); }
    return sprite;
  };
  function observeSpriteDraws(proto: SpriteContext) {
    // The first corner of the rounded background connects the top and right
    // edges. Keep its bounds in the same bitmap pixel coordinates as the ink.
    const arcTo = proto.arcTo;
    proto.arcTo = function (this: SpriteContext, x1, y1, x2, y2, radius) {
      arcTo.call(this, x1, y1, x2, y2, radius);
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.isConnected) return;
      if (x1 !== x2 || y1 !== 0 || y2 <= 0) return;
      const sprite = spriteFor(this.canvas), m = this.getTransform();
      if (!sprite.body) {
        sprite.body = { left: m.e, top: m.f, right: m.e + x1 * m.a, bottom: m.f + y2 * m.d };
        sprite.cornerRadius = radius;
      }
    };
    proto.fill = new Proxy(proto.fill, {
      apply(fill, ctx: SpriteContext, args) {
        const result = Reflect.apply(fill, ctx, args);
        const sprite = sprites.get(ctx.canvas);
        if (sprite?.body && !sprite.backing) {
          sprite.backing = { color: String(ctx.fillStyle), alpha: ctx.globalAlpha };
        }
        return result;
      },
    });
    const fillText = proto.fillText;
    proto.fillText = function (this: SpriteContext, text, x, y, maxWidth) {
      if (maxWidth === undefined) fillText.call(this, text, x, y);
      else fillText.call(this, text, x, y, maxWidth);
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.isConnected) return;
      const metrics = this.measureText(text), m = this.getTransform(), outline = this.lineWidth / 2;
      spriteFor(this.canvas).runs.push({
        text, font: this.font, x, y, paint: { color: String(this.fillStyle), alpha: this.globalAlpha },
        clippedByMaxWidth: maxWidth !== undefined && maxWidth < metrics.width,
        ink: {
          left: m.e + (x - metrics.actualBoundingBoxLeft - outline) * m.a,
          right: m.e + (x + metrics.actualBoundingBoxRight + outline) * m.a,
          top: m.f + (y - metrics.actualBoundingBoxAscent - outline) * m.d,
          bottom: m.f + (y + metrics.actualBoundingBoxDescent + outline) * m.d,
        },
      });
    };
  }
  const proto = CanvasRenderingContext2D.prototype;
  observeSpriteDraws(proto);
  if (typeof OffscreenCanvasRenderingContext2D !== "undefined") {
    observeSpriteDraws(OffscreenCanvasRenderingContext2D.prototype);
  }
  if (typeof OffscreenCanvas !== "undefined" && typeof OffscreenCanvas.prototype.transferToImageBitmap === "function") {
    const transfer = OffscreenCanvas.prototype.transferToImageBitmap;
    OffscreenCanvas.prototype.transferToImageBitmap = function () {
      const bitmap = transfer.call(this);
      const sprite = sprites.get(this);
      if (sprite) {
        sprites.set(bitmap, sprite);
        sprites.delete(this);
      }
      return bitmap;
    };
  }
  const clearRect = proto.clearRect;
  proto.clearRect = function (x, y, w, h) {
    clearRect.call(this, x, y, w, h);
    if (this.canvas.matches(".label-canvas")) frames.set(this.canvas, []);
  };
  proto.drawImage = new Proxy(proto.drawImage, {
    apply(nativeDraw, ctx: CanvasRenderingContext2D, args) {
      const result = Reflect.apply(nativeDraw, ctx, args);
      const [source, x, y, w, h] = args;
      const sprite = sprites.get(source);
      if (ctx.canvas.matches(".label-canvas") && args.length === 5 && sprite) {
        let frame = frames.get(ctx.canvas);
        if (!frame) { frame = []; frames.set(ctx.canvas, frame); }
        const m = ctx.getTransform();
        // Eviction can close a bitmap before the test reads this frame.
        frame.push({
          sprite, pixelWidth: source.width, pixelHeight: source.height,
          x: x * m.a + m.e, y: y * m.d + m.f, w: w * m.a, h: h * m.d, opacity: ctx.globalAlpha,
        });
      }
      return result;
    },
  });
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const colorProbe = probe.getContext("2d", { willReadFrequently: true })!;
  const contrastCache = new Map<string, number>();
  // Composite the text and the actual sprite backing over both extremes of
  // a photo. Sampling a full pixel of ink avoids relying on antialiasing.
  function measureContrast(backing: Paint, text: Paint) {
    const key = `${backing.color}/${backing.alpha}/${text.color}/${text.alpha}`;
    const cached = contrastCache.get(key);
    if (cached !== undefined) return cached;
    function paint(p: Paint) {
      colorProbe.globalAlpha = p.alpha;
      colorProbe.fillStyle = p.color;
      colorProbe.fillRect(0, 0, 1, 1);
    }
    function luminance() {
      const rgb = colorProbe.getImageData(0, 0, 1, 1).data;
      const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      return 0.2126 * linear(rgb[0] / 255) + 0.7152 * linear(rgb[1] / 255) + 0.0722 * linear(rgb[2] / 255);
    }
    const ratios = ["#000", "#fff"].map(color => {
      paint({ color, alpha: 1 });
      paint(backing);
      const surface = luminance();
      paint(text);
      const ink = luminance();
      return (Math.max(surface, ink) + 0.05) / (Math.min(surface, ink) + 0.05);
    });
    const result = Math.min(...ratios);
    contrastCache.set(key, result);
    return result;
  }
  function read(word?: string) {
    const canvas = document.querySelector<HTMLCanvasElement>(".viewer-shell:not([data-phase]) .label-canvas");
    if (!canvas) return null;
    const frame = frames.get(canvas) ?? [], rect = canvas.getBoundingClientRect();
    const hasChinese = (text: string) => /[\u3400-\u9FFF]/.test(text);
    const englishOf = (runs: Run[]) => runs.filter(run => !hasChinese(run.text)).map(run => run.text).join(" ");
    const index = frame.findLastIndex(draw => draw.opacity >= 0.999
      && (word ? englishOf(draw.sprite.runs) === word : draw.sprite.runs.length > 0));
    if (index < 0) return null;
    const draw = frame[index], { runs, body, cornerRadius, backing } = draw.sprite;
    if (!body || !backing) return null;
    const screen = (d: Draw, box: Box): Box => {
      const x = (value: number) => rect.left + (d.x + value * d.w / d.pixelWidth) * rect.width / canvas!.width;
      const y = (value: number) => rect.top + (d.y + value * d.h / d.pixelHeight) * rect.height / canvas!.height;
      return { left: x(box.left), right: x(box.right), top: y(box.top), bottom: y(box.bottom) };
    };
    const pill = screen(draw, body);
    const intersect = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const later = frame.slice(index + 1).filter(other => other.opacity >= 0.52 && other.sprite.body);
    const overlays = [...document.querySelectorAll<HTMLElement>(
      'aside:not(.sr-only), [data-testid="scene-minimap"], .zoom-controls, .world-header',
    )].filter(el => el.checkVisibility({ checkOpacity: true }));
    const observed = runs.map(run => {
      const ink = screen(draw, run.ink);
      const overlaid = later.filter(other => intersect(ink, screen(other, other.sprite.body!)))
        .map(other => other.sprite.runs.map(item => item.text).join(" "));
      const coveredBy = overlays.filter(el => intersect(ink, el.getBoundingClientRect())).map(el => el.className);
      const clipped = ink.left < Math.max(rect.left, 0, pill.left) || ink.right > Math.min(rect.right, innerWidth, pill.right)
        || ink.top < Math.max(rect.top, 0) || ink.bottom > Math.min(rect.bottom, innerHeight)
        || run.ink.top < 0 || run.ink.bottom > draw.pixelHeight || run.clippedByMaxWidth;
      const fontPx = Number(run.font.match(/(?:^|\s)([\d.]+)px\b/)?.[1]);
      return { text: run.text, font: run.font, fontPx, contrast: measureContrast(backing, run.paint),
        baseline: run.y, ink, clipped, overlaid, coveredBy };
    });
    const overlappingRows = observed.some(a => observed.some(b => a.baseline !== b.baseline && intersect(a.ink, b.ink)));
    const frameContrasts = frame.filter(d => d.opacity >= 0.999 && d.sprite.backing)
      .flatMap(d => d.sprite.runs.map(run => measureContrast(d.sprite.backing!, run.paint)));
    return { pill, cornerRadius, runs: observed, rows: new Set(runs.map(run => run.y)).size,
      frameContrast: Math.min(...frameContrasts), overlappingRows,
      translation: runs.filter(run => hasChinese(run.text)).map(run => run.text).join(""),
      readable: observed.every(run => !run.clipped && !run.overlaid.length && !run.coveredBy.length),
    };
  }
  Object.assign(window, { readBilingualSprite: read });
  return read;
}

async function waitForPhotoToSettle(image: HTMLImageElement) {
  let previous = "";
  let stationarySince = performance.now();
  await new Promise<void>(done => {
    function observe(now: number) {
      const { x, y, width, height } = image.getBoundingClientRect();
      const current = `${x},${y},${width},${height}`;
      if (current !== previous) {
        previous = current;
        stationarySince = now;
      }
      if (now - stationarySince >= 300) done();
      else requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
  });
}

const targets = [
  { name: "long-button", word: "Elevator-car upper-middle raised center", meaning: "电梯轿厢上中排按钮凸面", x: 1305, y: 374, shared: true },
  { name: "short-button", word: "Elevator-car center button", meaning: "电梯轿厢中排按钮", x: 1305, y: 423 },
];

test("the elevator photograph keeps the full bilingual button labels readable when meanings change", async ({ page, isMobile }, testInfo) => {
  if (isMobile) await page.setViewportSize({ width: 385, height: 705 });
  await page.addInitScript(installPaintRecorder);
  await openPhotographedRoute(page, isMobile, [
    ["office-building", "Office building"], ["office-reception-lobby", "Office reception lobby"], ["office-elevator-car", "Office elevator car"],
  ], "/scenes/office-elevator-car-premium-v1.jpg", "991fbda7b0bd3bf0527cb65600655fda73cbbf9ec3865aec0a75718a1593cd3b");
  const image = page.locator(".viewer-shell:not([data-phase]) img.scene-art");
  const index = page.getByTestId("scene-word-index");
  const cards = page.getByRole("complementary", { name: / word details$/ });
  const toggle = page.getByTestId("meaning-toggle");
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const close = async () => {
    await activate(cards.getByRole("button", { name: "关闭单词卡" }));
    await expect(cards).toBeHidden();
  };
  if (await toggle.getAttribute("aria-pressed") !== "true") await activate(toggle);
  await setMinimapExpanded(page, false, activate);
  try {
    await expect.poll(() => page.evaluate(() => {
      const frame = window.readBilingualSprite();
      return frame && {
        fullSize: frame.runs.every(run => run.fontPx >= 14),
        adequateContrast: frame.frameContrast >= 4.5,
      };
    }), { message: "unselected elevator labels render at 14 CSS px or more with at least 4.5:1 contrast" })
      .toEqual({ fullSize: true, adequateContrast: true });
  } finally {
    const frame = await page.evaluate(() => window.readBilingualSprite());
    await testInfo.attach("unselected-labels", { body: JSON.stringify(frame), contentType: "application/json" });
  }

  for (const [i, target] of targets.entries()) {
    await activate(page.getByTestId("scene-word-index-toggle"));
    await index.getByRole("searchbox").fill(target.word);
    await activate(index.getByRole("button", { name: `${target.word}，${target.meaning}`, exact: true }));
    await expect(cards.locator("strong")).toHaveText(target.word);
    await expect(cards.locator("p").first()).toHaveText(target.meaning);
    await image.evaluate(waitForPhotoToSettle);
    const inspect = async (stage: string, translation: string) => {
      const snapshot = () => page.evaluate(word => window.readBilingualSprite(word), target.word);
      let last: Awaited<ReturnType<typeof snapshot>> = null;
      try {
        await expect.poll(async () => {
          last = await snapshot();
          if (!last) return null;
          return {
            translation: last.translation, readable: last.readable, overlappingRows: last.overlappingRows,
            fullSize: last.runs.every(run => run.fontPx >= 14), adequateContrast: last.frameContrast >= 4.5,
            // Each target fits in up to two English lines and one Chinese line.
            compact: last.rows <= (translation ? 3 : 2),
            cornersClearOfText: last.rows === 1 || last.cornerRadius === 5,
          };
        }, { message: `the composited ${stage} sprite contains complete, unobstructed ink` })
          .toEqual({ translation, readable: true, overlappingRows: false, fullSize: true, adequateContrast: true,
            compact: true, cornersClearOfText: true });
      } finally {
        await testInfo.attach(`${stage}-result`, { body: JSON.stringify(last), contentType: "application/json" });
        await testInfo.attach(stage, { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
      }
    };
    await inspect(target.name, target.meaning);
    if (i === 0) {
      await activate(toggle);
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await inspect("long-button-english", "");
      await activate(toggle);
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await inspect("long-button-restored", target.meaning);
    }
    if (await cards.isVisible()) await close();
    await image.evaluate(waitForPhotoToSettle);
    const point = await projectPhoto(image, target.x, target.y);
    expect(point.visible).toBe(true);
    if (isMobile) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    try {
      if (target.shared) {
        const choices = page.getByRole("complementary", { name: "此处有多个词" });
        await activate(choices.getByRole("button", { name: `${target.word}，${target.meaning}`, exact: true }));
      }
      await expect(cards.locator("strong"), `the photographed button opens ${target.word}`).toHaveText(target.word);
      await expect(cards.locator("p").first()).toHaveText(target.meaning);
    } finally {
      const actual = await cards.evaluateAll(elements => elements.map(el => ({
        word: el.querySelector("strong")?.textContent, meaning: el.querySelector("p")?.textContent,
      })));
      await testInfo.attach(`${target.name}-photo-result`, { body: JSON.stringify({ point, actual }), contentType: "application/json" });
      await testInfo.attach(`${target.name}-photo`, { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
    }
    await close();
  }
});
