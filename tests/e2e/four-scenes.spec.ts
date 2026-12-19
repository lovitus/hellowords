import { expect, test } from "@playwright/test";

const scenes = [
  ["ward-nursing-station", "病区护士站", "Ward nursing station"],
  ["boarding-pass-reader", "登机扫码闸机", "Boarding pass reader"],
  ["office-print-station", "办公打印区", "Office print station"],
  ["home-living-room", "家庭客厅", "Home living room"],
] as const;

test.describe("new practical scene directory entries", () => {
  for (const [id, zh, en] of scenes) {
    test(`${en} opens the reviewed photograph from the directory`, async ({ page }, testInfo) => {
      await page.goto("/#world", { waitUntil: "domcontentloaded" });
      const app = page.getByTestId("world-app");
      await page.getByTestId("scene-minimap").getByRole("button", { name: /浏览场景|打开场景结构图/ }).click();
      const directory = page.getByRole("dialog");
      await directory.getByRole("searchbox", { name: "搜索场景" }).fill(en);
      const card = directory.getByRole("button", { name: `${zh} ${en}`, exact: true });
      await expect(card, "the new scene is available in the photo directory").toBeVisible();
      await expect(card.locator("img")).toHaveAttribute("src", `/scene-previews/${id}.webp`);
      await card.click();
      await expect(directory).toBeHidden();
      await expect(app).toHaveAttribute("data-scene-id", id);
      await expect(app).toHaveAttribute("data-transition-state", "idle");
      const photo = page.locator("img.scene-art");
      await expect.poll(() => photo.evaluate((image: HTMLImageElement) =>
        image.complete && image.naturalWidth ? new URL(image.currentSrc).pathname : ""),
      ).toBe(`/scenes/${id}-v1.jpg`);
      await expect(page.getByTestId("scene-word-index-toggle")).toBeVisible();
      await testInfo.attach(id, { body: await page.screenshot(), contentType: "image/png" });
    });
  }
});

test("the scene word finder separates mapped anchors from related vocabulary", async ({ page }) => {
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  const app = page.getByTestId("world-app");
  await page.getByTestId("scene-minimap").getByRole("button", { name: /浏览场景|打开场景结构图/ }).click();
  const directory = page.getByRole("dialog");
  await directory.getByRole("searchbox", { name: "搜索场景" }).fill("Office print station");
  const printStation = directory.getByRole("button", { name: "办公打印区 Office print station", exact: true });
  await expect(printStation, "the new scene is available in the photo directory").toBeVisible();
  await printStation.click();
  await expect(app).toHaveAttribute("data-scene-id", "office-print-station");

  await page.getByTestId("scene-word-index-toggle").click();
  const index = page.getByTestId("scene-word-index");
  await expect(index.getByTestId("scene-word-index-filter-all")).toBeVisible();
  await expect(index.getByTestId("scene-word-index-filter-spatial")).toBeVisible();
  await expect(index.getByTestId("scene-word-index-filter-related")).toBeVisible();

  await index.getByTestId("scene-word-index-filter-related").click();
  const relatedResults = index.getByTestId("scene-word-index-result");
  await expect(relatedResults.first()).toBeVisible();
  await expect(relatedResults.first()).toContainText("图中未标注");
  await index.getByRole("searchbox").fill("paper");
  await expect(index.getByTestId("scene-word-index-filter-related")).toHaveAttribute("aria-pressed", "true");
  await expect(index.locator('[data-word="paper jam"]')).toHaveAttribute("data-word-role", "concept");
  await expect(index.locator('[data-word="clear the paper jam"]')).toHaveAttribute("data-word-role", "process");
  await expect(index.locator('[data-word-role="anchor"]')).toHaveCount(0);

  await index.getByTestId("scene-word-index-filter-spatial").click();
  const spatialResults = index.getByTestId("scene-word-index-result");
  await expect(spatialResults.first()).toBeVisible();
  await expect(spatialResults.first()).not.toContainText("图中未标注");
});
