import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { photoReader as productReader } from "./photo-journey";
import { paintedWordCount } from "./canvas-words";

// Keep the normal focus, real photo click and search. Only the old package
// can open an incorrect card or mark the related word as a photo location.
export function photoReader(page: Page, isMobile: boolean, info: TestInfo) {
  const original = productReader(page, isMobile, info);
  const app = page.getByTestId("world-app");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const surface = viewer.locator(".scene-surface");
  const card = page.locator('aside[aria-label$="word details"]');
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();

  async function record(name: string, details: object) {
    const values = {
      ...details, scene: await app.getAttribute("data-scene-id"),
      photo: await viewer.locator("img.scene-art").getAttribute("src"),
      scale: Number(await surface.getAttribute("data-scene-scale")),
      word: (await card.locator("strong").allTextContents())[0] ?? null,
      meaning: (await card.locator("p").first().allTextContents())[0] ?? null,
    };
    await info.attach(`${name}-result`, { body: JSON.stringify(values), contentType: "application/json" });
    await info.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  }

  async function closeCard() {
    if (await card.isVisible()) {
      await activate(card.getByRole("button", { name: "关闭单词卡" }));
      await expect(card).toBeHidden();
    }
  }

  async function camera() {
    let previous = "";
    await expect.poll(async () => {
      const current = await surface.evaluate(el => getComputedStyle(el).transform);
      const stable = previous === current;
      previous = current;
      return stable;
    }, { intervals: [300] }).toBe(true);
    return previous;
  }

  return {
    async read(name: string, target: { word: string; meaning: string; x: number; y: number }) {
      const touch = await original.touchPhoto(target.x, target.y);
      await expect.soft(card.locator("strong"), "historical photo reading").toHaveText(target.word);
      if ((await card.locator("strong").allTextContents())[0] === target.word) {
        await expect(card.locator("p").first()).toHaveText(target.meaning);
      }
      await record(name, touch);
      await closeCard();
    },
    async readIndex(name: string, word: string, meaning: string) {
      const before = await camera();
      await activate(page.getByTestId("scene-word-index-toggle"));
      const index = page.getByTestId("scene-word-index");
      await index.getByRole("searchbox").fill(word);
      const entry = index.getByRole("button").filter({ has: page.getByText(word, { exact: true }) });
      await expect(entry).toHaveCount(1);
      const row = await entry.getAttribute("aria-label");
      expect([`${word}，${meaning}`, `${word}，${meaning}，图中未标注`]).toContain(row);
      await activate(entry);
      await expect(card.locator("strong")).toHaveText(word);
      await expect(card.locator("p").first()).toHaveText(meaning);
      const badge = await card.getByText("相关词 · 图中未标注", { exact: true }).isVisible();
      const after = await camera();
      const markerCount = await paintedWordCount(page, word);
      await record(name, { row, badge, before, after, markerCount });
      expect.soft({ row, badge, after, markerCount }, "historical index reading")
        .toEqual({ row: `${word}，${meaning}，图中未标注`, badge: true, after: before, markerCount: 0 });
      await closeCard();
    },
  };
}
