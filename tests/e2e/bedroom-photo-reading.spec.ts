import { expect, test } from "@playwright/test";
import { photoReader } from "./photo-journey";

test("bedroom reads the twin-bell clock and keeps the closed laptop screen in the index", async ({ page, isMobile }, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: /打开场景结构图/ }).click();
  const tree = page.getByRole("dialog", { name: "场景结构图" });
  await tree.getByRole("searchbox", { name: "搜索场景" }).fill("卧室");
  await tree.getByRole("button", { name: "卧室 Bedroom", exact: true }).click();
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-id", "bedroom");
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  await expect(viewer).toHaveAttribute("data-interaction-locked", "false");
  const image = viewer.locator("img.scene-art");
  await expect(image).toHaveAttribute("src", "/scenes/bedroom-premium-v2.jpg");
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1600, 900]);
  const collapse = page.getByRole("button", { name: "收起小地图", exact: true });
  if (await collapse.isVisible()) await collapse.click();

  // Both versions can locate this neighboring object on the same nightstand.
  // The subsequent tap uses the photographed clock face independently of the index.
  await page.getByTestId("scene-word-index-toggle").click();
  const index = page.getByTestId("scene-word-index");
  await index.getByRole("searchbox").fill("tissue box");
  await index.getByRole("button").filter({ has: page.getByText("tissue box", { exact: true }) }).click();
  const card = page.getByRole("complementary", { name: "tissue box word details", exact: true });
  await expect(card.getByText("纸巾盒", { exact: true })).toBeVisible();
  await (await image.elementHandle()).waitForElementState("stable");
  await card.getByRole("button", { name: "关闭单词卡" }).click();
  await expect(card).toBeHidden();

  const reader = photoReader(page, isMobile, testInfo);
  await reader.read("bedroom-clock", { word: "alarm clock", meaning: "闹钟", x: 787, y: 484 });
  await reader.readIndex("bedroom-screen", "laptop screen", "笔记本屏幕");
  await expect(app).toHaveAttribute("data-scene-id", "bedroom");
});
