import { expect, type Locator, type Page } from "@playwright/test";

export async function setMinimapExpanded(
  page: Page,
  expanded: boolean,
  activate: (button: Locator) => Promise<void> = button => button.click(),
) {
  const toggle = page.getByTestId("scene-minimap-toggle");
  await expect(toggle).toBeVisible();
  if (await toggle.getAttribute("aria-expanded") === String(expanded)) return;
  await expect(toggle).toHaveAccessibleName(expanded ? "展开小地图" : "收起小地图");
  await activate(toggle);
  await expect(toggle).toHaveAttribute("aria-expanded", String(expanded));
}
