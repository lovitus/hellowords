import { expect, test, type Locator } from "@playwright/test";
import type { SceneManifest } from "../../app/lib/scene-repository";

async function expectPhoto(card: Locator, id: string) {
  const photo = card.locator("img");
  await photo.scrollIntoViewIfNeeded();
  await expect(photo).toBeInViewport();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => ({
    path: img.currentSrc && new URL(img.currentSrc).pathname,
    decoded: img.complete && img.naturalWidth > 0 && img.naturalHeight > 0,
  }))).toEqual({ path: `/scene-previews/${id}.webp`, decoded: true });
  const fillsCard = await photo.evaluate((image: HTMLImageElement) => {
    const frame = image.closest("button")!.getBoundingClientRect();
    const bounds = image.getBoundingClientRect();
    const covers = bounds.left <= frame.left + 2 && bounds.right >= frame.right - 2
      && bounds.top <= frame.top + 2 && bounds.bottom >= frame.bottom - 2;
    const sameShape = Math.abs(bounds.width / bounds.height - image.naturalWidth / image.naturalHeight) < 0.02;
    return covers && (sameShape || getComputedStyle(image).objectFit === "cover");
  });
  expect(fillsCard, `the photograph fills the ${id} destination card edge to edge`).toBe(true);
}

test("the folded minimap opens all photographed destinations and jumps directly to a deep scene", async ({ page, isMobile }, testInfo) => {
  await page.goto("/");
  const map = page.getByTestId("scene-minimap");
  const toggle = map.getByRole("button", { name: "展开小地图", exact: true });
  const open = map.getByRole("button", { name: /^浏览场景/ });
  const dialog = page.getByRole("dialog", { name: "浏览场景" });
  const search = dialog.getByRole("searchbox", { name: "搜索场景" });
  const app = page.getByTestId("world-app");
  const activate = (button: Locator) => isMobile ? button.tap() : button.click();
  await expect(app).toHaveAttribute("data-scene-id", "world-map");
  await expect(page.getByTestId("scene-interaction-layer")).toHaveAttribute("data-positioned", "true");
  await testInfo.attach("folded-entry", { body: await page.screenshot(), contentType: "image/png" });
  await expect(map.getByTestId("scene-minimap-toggle"), "the detailed minimap starts folded on the world photograph")
    .toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeVisible();
  await expect(open.getByText("浏览场景", { exact: true })).toBeVisible();
  await expect(toggle).toHaveText("小地图");
  await expect(map.getByRole("button", { name: "进入 Apartment", exact: true })).toBeHidden();
  await activate(open);
  await expect(dialog).toBeVisible();
  await expect(search).not.toBeFocused();

  const res = await page.request.get("/data/scenes/manifest.json");
  expect(res.ok()).toBe(true);
  const { scenes }: SceneManifest = await res.json();
  expect(scenes.length).toBeGreaterThanOrEqual(125);
  const cards = dialog.locator("button[data-scene-target]:visible");
  await expect(cards).toHaveCount(scenes.length);
  const rows = await cards.evaluateAll(buttons => buttons.map(button => {
    const photo = button.querySelector("img");
    return {
      id: button.getAttribute("data-scene-target"),
      parent: button.getAttribute("data-parent-scene-id"),
      photo: photo ? new URL(photo.src).pathname : null,
    };
  }));
  const byId = new Map(rows.map(row => [row.id, row]));
  expect(byId.size).toBe(scenes.length);
  for (const { id, parentId } of scenes) {
    expect(byId.get(id), `photo and direct parent of ${id}`)
      .toEqual({ id, parent: parentId, photo: `/scene-previews/${id}.webp` });
  }
  const destinations = (id: string) => dialog.locator(`button[data-scene-target="${id}"]`);
  const categories = dialog.getByRole("navigation", { name: "按场景分类" });
  await expect(categories.getByRole("button", { name: "全部场景", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expectPhoto(categories.getByRole("button", { name: "全部场景", exact: true }), "world-map");
  const current = destinations("world-map");
  await expect(current).toHaveAttribute("aria-current", "location");
  await expect(current.getByText(/当前/)).toBeVisible();
  await expectPhoto(current, "world-map");
  await testInfo.attach("directory-gallery", { body: await page.screenshot(), contentType: "image/png" });

  const scanner = destinations("carry-on-baggage-scanner");
  await expectPhoto(scanner, "carry-on-baggage-scanner");
  await expect(scanner.getByText(/机场安检区/)).toBeVisible();
  await expect(scanner).toHaveAccessibleName("随身行李扫描器 Carry-on baggage scanner");
  await activate(scanner);
  await expect(dialog).toBeHidden();
  await expect(app).toHaveAttribute("data-scene-id", "carry-on-baggage-scanner");
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await activate(page.getByRole("button", { name: /返回上一层/ }));
  await expect(app).toHaveAttribute("data-scene-id", "security-checkpoint");
  await expect(app).toHaveAttribute("data-transition-state", "idle");

  await activate(toggle);
  await expect(map.getByTestId("scene-minimap-toggle")).toHaveAttribute("aria-expanded", "true");
  await expect(open).toBeEnabled();
  await open.press("Enter");
  await expect(dialog).toBeVisible();
  const airport = categories.getByRole("button", { name: "机场", exact: true });
  await expectPhoto(airport, "airport");
  await activate(airport);
  await expect(airport).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("region", { name: "机场", exact: true }).locator('button[data-scene-target="carry-on-baggage-scanner"]')).toBeVisible();
  const office = destinations("office-building");
  await expect(office).toBeHidden();
  await search.fill("随身行李扫描器");
  await expect(cards).toHaveCount(1);
  await expect(scanner).toBeVisible();
  await search.fill("Office building");
  await expect(office.getByText(/城市服务区/)).toBeVisible();
  await expectPhoto(office, "office-building");
  await office.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(app).toHaveAttribute("data-scene-id", "office-building");
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(open).toBeEnabled();
  await open.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(office).toHaveAttribute("aria-current", "location");
  await expect(office.getByText(/当前/)).toBeVisible();
  await search.fill("Video-conferencing console");
  const consoleCard = cards.filter({ hasText: "Video-conferencing console" });
  await expect(consoleCard).toHaveCount(1);
  await expect(consoleCard.locator('[lang="en"]')).toHaveText("Video-conferencing console");
  expect(await consoleCard.evaluate(button => {
    const card = button.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(button.querySelector('[lang="en"]')!);
    return Array.from(range.getClientRects()).every(line =>
      line.left >= card.left - 1 && line.right <= card.right + 1 && line.bottom <= card.bottom + 1);
  })).toBe(true);
  await search.fill("Office building");
  await dialog.getByRole("button", { name: "清除搜索" }).press("Enter");
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await search.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});
