import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { checkPaintedWords, openFromHome } from "./photo-journey";

test("read the floor indicator above the transit elevator and return to the street", async ({ page }, info) => {
  const word = "elevator floor indicator";
  const meaning = "电梯楼层指示器";
  const photo = "/scenes/transit-hub-premium-v2.jpg";
  const response = page.waitForResponse(r => r.ok() && new URL(r.url()).pathname === photo);
  await openFromHome(page, false, [["city-street", "City street"], ["transit-hub", "Transit hub"]]);
  const sha256 = createHash("sha256").update(await (await response).body()).digest("hex");
  expect(sha256).toBe("0404f4a4fcfef1cba37b54231530085b708e498b1e21dd94e5585477f68652f9");
  const app = page.getByTestId("world-app");
  const image = page.locator(".viewer-shell:not([data-phase]) img.scene-art");
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => [
    img.currentSrc && new URL(img.currentSrc).pathname, img.naturalWidth, img.naturalHeight,
  ])).toEqual([photo, 1600, 900]);
  const index = page.getByTestId("scene-word-index");
  await page.getByTestId("scene-word-index-toggle").click();
  const input = index.getByRole("searchbox");
  await input.fill(word);
  const summary = index.getByTestId("scene-word-index-summary");
  await expect(summary).toHaveText(/^[0-9]+ 个匹配/);
  const result = index.getByRole("button").filter({ has: page.getByText(word, { exact: true }) });
  await info.attach("transit-query", { contentType: "application/json", body: JSON.stringify({
    scene: await app.getAttribute("data-scene-id"), photo: await image.getAttribute("src"), sha256,
    query: await input.inputValue(), exactMatches: await result.count(), summary: await summary.innerText(),
    empty: await index.getByText("没有匹配的场景词", { exact: true }).isVisible(),
  }) });
  await info.attach("transit-query-view", { contentType: "image/png", body: await page.screenshot() });
  await expect(result, "the transit index offers the photographed elevator floor indicator").toBeVisible();
  await index.getByTestId("scene-word-index-close").click();
  // The unmarked 70 × 50 crop at (650,435) shows the display's dark interior above the door frame.
  await checkPaintedWords(page, false, info, [{
    word, meaning, outlines: [[[673, 458], [693, 458], [693, 463], [673, 463]]],
  }], sha256);
  await page.getByRole("button", { name: "← 返回上一层", exact: true }).click();
  await expect(app).toHaveAttribute("data-scene-id", "city-street");
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(image).toHaveAttribute("src", "/scenes/city-street-bright-v4.jpg");
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await info.attach("transit-return", { contentType: "application/json", body: JSON.stringify({
    scene: await app.getAttribute("data-scene-id"), photo: await image.getAttribute("src"),
    state: await app.getAttribute("data-transition-state"),
  }) });
  await info.attach("transit-return-view", { contentType: "image/png", body: await page.screenshot() });
});
