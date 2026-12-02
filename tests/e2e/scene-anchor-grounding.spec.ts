import { expect, test } from "@playwright/test";
import { openFromHome, photoReader } from "./photo-journey";

test("museum words keep unlocated anatomy in the index and point to the photographed rib", async ({ page, isMobile }, testInfo) => {
  await openFromHome(page, isMobile, [
    ["city-street", "City street"],
    ["science-museum", "Science museum"],
  ]);
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const photo = viewer.locator("img.scene-art");
  await expect(photo).toHaveAttribute("src", /\/scenes\/science-museum-bright-v3\.jpg/);
  const index = page.getByTestId("scene-word-index");
  await page.getByTestId("scene-word-index-toggle").click();
  await index.getByRole("searchbox").fill("rib shaft");
  await index.getByRole("button", { name: "rib shaft，肋骨骨干", exact: true }).click();
  const card = page.getByRole("complementary", { name: "rib shaft word details" });
  await expect(card).toBeVisible();

  // Read the actual drawn leader through the current camera, in source-photo pixels.
  const dot = () => viewer.evaluate(room => {
    const image = room.querySelector<HTMLImageElement>("img.scene-art")!;
    const canvas = room.querySelector<HTMLCanvasElement & {
      paintedLabels?: Array<{ id: string; anchorX: number; anchorY: number; opacity: number }>;
    }>(".label-canvas")!;
    const rib = canvas.paintedLabels?.find(label => label.id === "rib-shaft-pro-1" && label.opacity >= 0.52);
    if (!rib) return null;
    const frame = canvas.getBoundingClientRect();
    const rect = image.getBoundingClientRect();
    return {
      x: (frame.left + rib.anchorX - rect.left) * image.naturalWidth / rect.width,
      y: (frame.top + rib.anchorY - rect.top) * image.naturalHeight / rect.height,
    };
  });
  await expect.poll(dot).not.toBeNull();
  const point = (await dot())!;
  await testInfo.attach("museum-rib", { body: await page.screenshot(), contentType: "image/png" });
  // This shaft crosses the lower half of the exposed rib cage. Its former
  // grid point was on the wall above the skeleton, at (187.5, 136).
  expect(point.x).toBeGreaterThan(162);
  expect(point.x).toBeLessThan(172);
  expect(point.y).toBeGreaterThan(259);
  expect(point.y).toBeLessThan(271);
  await card.getByRole("button", { name: "关闭单词卡" }).click();
  await photoReader(page, isMobile, testInfo).readIndex("osteoderm-index", "osteoderm", "骨甲");
});
