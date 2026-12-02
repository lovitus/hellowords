import { expect, test } from "@playwright/test";
import type { SceneManifest } from "../../app/lib/scene-repository";

test("the minimap opens the whole scene tree and jumps across branches with the correct parent", async ({ page }) => {
  await page.goto("/");
  const openMap = page.getByRole("button", { name: /打开场景结构图/ });
  const dialog = page.getByRole("dialog", { name: "场景结构图" });
  const title = page.getByTestId("scene-minimap-title");
  await expect(title).toHaveText("World atlas");
  const bounds = await title.boundingBox();
  if (!bounds) throw new Error("World atlas has no visible title");
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(dialog, "clicking the map title should open the full scene hierarchy").toBeVisible();

  const response = await page.request.get("/data/scenes/manifest.json");
  expect(response.ok()).toBe(true);
  const manifest: SceneManifest = await response.json();
  expect(manifest.scenes.length).toBeGreaterThanOrEqual(125);
  const branches = dialog.getByRole("button", { name: /^展开/ });
  while (await branches.count()) await branches.first().click();
  const targets = dialog.locator("[data-scene-target]");
  const rows = await targets.evaluateAll(buttons => buttons.map(button => ({
    id: button.getAttribute("data-scene-target"),
    parentId: button.closest("li")?.parentElement?.closest("li")
      ?.querySelector(":scope > div [data-scene-target]")?.getAttribute("data-scene-target") ?? null,
  })));
  expect(rows.sort((a, b) => a.id!.localeCompare(b.id!))).toEqual(
    manifest.scenes.map(({ id, parentId }) => ({ id, parentId })).sort((a, b) => a.id.localeCompare(b.id)),
  );
  const search = dialog.getByRole("searchbox", { name: "搜索场景" });
  await search.fill("随身行李扫描器");
  await dialog.getByRole("button", { name: "随身行李扫描器 Carry-on baggage scanner" }).click();
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-id", "carry-on-baggage-scanner");
  await page.getByRole("button", { name: /返回上一层/ }).click();
  await expect(app).toHaveAttribute("data-scene-id", "security-checkpoint");

  await openMap.click();
  await search.fill("Office building");
  await dialog.getByRole("button", { name: "写字楼 Office building" }).press("Enter");
  await expect(app).toHaveAttribute("data-scene-id", "office-building");
  await expect(page.getByTestId("scene-minimap-breadcrumb").last()).toHaveText("Office building");
  await expect(openMap).toBeEnabled();
  await openMap.click();
  await expect(dialog.getByRole("button", { name: /写字楼 Office building 当前/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(openMap).toBeFocused();
});
