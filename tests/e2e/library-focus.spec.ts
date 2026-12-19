import { expect, test } from "@playwright/test";

test("library cards focus the pictured object, return to the same search and refocus on the same photo", async ({ page }, testInfo) => {
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  await page.getByRole("button", { name: "打开词汇大全", exact: true }).click();
  const library = page.getByRole("dialog", { name: "词汇大全", exact: true });
  const search = library.getByRole("searchbox", { name: "搜索词汇" });
  const scene = "supermarket-checkout-station";
  const canvas = page.locator(".label-canvas");

  for (const [word, suffix] of [
    ["printed receipt", "printed-receipt"],
    ["checkout conveyor access panel", "checkout-conveyor-access-panel"],
  ]) {
    await search.fill(word);
    const row = library.locator(".wl-words li").filter({ has: page.getByText(word, { exact: true }) })
      .filter({ has: page.getByText("超市收银台工位", { exact: true }) });
    await row.getByRole("button").click();
    const detail = page.getByRole("dialog", { name: `${word} 词汇详情`, exact: true });
    await expect(detail.getByRole("img")).toBeVisible();
    // Exercise the existing scene entry first, then the photo itself.
    // Both the published and current buttons open the source photograph.
    await detail.getByRole("button", { name: suffix === "printed-receipt" ? /^(进入|回到原图并定位：)超市收银台工位$/ : /原图中定位/ }).click();
    await expect(library).toBeHidden();
    await expect(app).toHaveAttribute("data-scene-id", scene);
    await expect(app).toHaveAttribute("data-scene-loading", "false");
    await expect(page.locator(".word-dock strong"), "the matching card opens on the photograph").toHaveText(word);
    await expect.poll(() => canvas.evaluate((node, id) => {
      const words = (node as HTMLCanvasElement & { paintedLabels?: {
        id: string; interactive: boolean; opacity: number; anchorX: number; anchorY: number;
      }[] }).paintedLabels;
      const target = words?.find(label => label.id === id);
      if (!target?.interactive || target.opacity <= 0) return false;
      return Math.abs(target.anchorX / node.clientWidth - 0.5) < 0.12
        && Math.abs(target.anchorY / node.clientHeight - 0.5) < 0.2;
    }, `${scene}-${suffix}`), { message: "the interactive label points to the object near the center" }).toBe(true);
    await testInfo.attach(suffix, { body: await page.screenshot(), contentType: "image/png" });
    await page.getByRole("button", { name: "返回词库", exact: true }).click();
    await expect(detail).toBeVisible();
    await detail.getByRole("button", { name: "关闭词汇详情" }).click();
    await expect(search).toHaveValue(word);
    await expect(row).toBeInViewport();
  }
  await search.fill("split the payment");
  await library.getByText("split the payment", { exact: true }).click();
  const phrase = page.getByRole("dialog", { name: "split the payment 词汇详情" });
  await expect(phrase.getByRole("button", { name: /定位/ })).toHaveCount(0);
  await phrase.getByRole("button", { name: /^打开场景：超市收银台工位$/ }).click();
  await expect(app).toHaveAttribute("data-scene-id", scene);
  await expect(page.locator(".word-dock")).toHaveCount(0);
  await page.getByRole("button", { name: "返回词库", exact: true }).click();
  await expect(phrase).toBeVisible();
  await phrase.getByRole("button", { name: "关闭词汇详情" }).click();
  await expect(search).toHaveValue("split the payment");
});
