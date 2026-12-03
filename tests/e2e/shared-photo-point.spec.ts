import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { magnify, openPhotographedRoute, photoReader, projectPhoto } from "./photo-journey";

const words = [
  { id: "upper-middle-button-6", word: "Elevator-car upper-middle button", meaning: "电梯轿厢上中排按钮" },
  { id: "upper-middle-raised-center-12", word: "Elevator-car upper-middle raised center", meaning: "电梯轿厢上中排按钮凸面" },
  { id: "button-center-23", word: "Elevator-car button center", meaning: "电梯轿厢上中排按钮中心" },
];
const choiceKeys = words.map(({ id }) => `label:office-elevator-car-elevator-car-${id}`);
const photo = "/scenes/office-elevator-car-premium-v1.jpg";
const photoHash = "991fbda7b0bd3bf0527cb65600655fda73cbbf9ec3865aec0a75718a1593cd3b";

test("a shared photo point offers the three elevator-button words before recording a choice", async ({ page, isMobile }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPhotographedRoute(page, isMobile, [
    ["office-building", "Office building"], ["office-reception-lobby", "Office reception lobby"], ["office-elevator-car", "Office elevator car"],
  ], photo, photoHash);
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const picker = page.getByRole("complementary", { name: "此处有多个词", exact: true });
  const card = page.getByRole("complementary", { name: / word details$/ });
  const chosen = words[1];
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const matrix = () => viewer.locator(".scene-surface").evaluate(el => getComputedStyle(el).transform);
  const discovered = () => page.evaluate(keys => {
    const entries: string[] = JSON.parse(localStorage.getItem("hellowords:encountered-labels:v2") ?? "[]");
    return keys.filter(key => entries.includes(key));
  }, choiceKeys);
  const reader = photoReader(page, isMobile, testInfo);
  await setMinimapExpanded(page, false, activate);

  // The circular button in the second row of the right-hand metal panel.
  // Determine whether a word pill covers it before clicking the photograph.
  async function frame() {
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    // Use the settled photo for both hit testing and the pre-tap camera reference.
    await (await image.elementHandle()).waitForElementState("stable");
    const point = await projectPhoto(image, 1305, 374);
    return viewer.locator(".label-canvas").evaluate((node, { point, names, chosen }) => {
      const canvas = node as HTMLCanvasElement & { paintedLabels: {
        id: string; word: string; centerX: number; centerY: number; width: number; height: number; opacity: number; interactive: boolean;
      }[] };
      const box = canvas.getBoundingClientRect();
      const drawn = canvas.paintedLabels.filter(word => word.interactive && word.opacity >= 0.52);
      const covering = drawn.filter(label => Math.abs(point.x - box.left - label.centerX) <= label.width / 2 + 1
        && Math.abs(point.y - box.top - label.centerY) <= label.height / 2 + 1);
      const hit = document.elementFromPoint(point.x, point.y);
      const neighbors = drawn.filter(label => label.word !== chosen)
        .map(({ id, centerX, centerY }) => ({ id, centerX, centerY })).sort((a, b) => a.id.localeCompare(b.id));
      return { point, covering: covering.map(label => label.word), groupPills: drawn.filter(label => names.includes(label.word)).map(label => label.word),
        neighbors, exposed: point.visible && !covering.length && !!hit?.closest(".world-viewport") && !hit.closest("button, a, input") };
    }, { point, names: words.map(({ word }) => word), chosen: chosen.word });
  }

  async function openPoint() {
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    await expect.poll(() => viewer.locator(".label-canvas").evaluate(el => "paintedLabels" in el)).toBe(true);
    if (!(await frame()).exposed) {
      // Locate the adjacent button face through the normal index to get a closer view.
      await activate(page.getByTestId("scene-word-index-toggle"));
      const index = page.getByTestId("scene-word-index");
      const face = "Elevator-car upper-middle button face";
      await index.getByRole("searchbox").fill(face);
      await activate(index.getByRole("button").filter({ has: page.getByText(face, { exact: true }) }));
      await activate(card.getByRole("button", { name: "关闭单词卡" }));
      const closeUp = await frame();
      if (!closeUp.exposed) await magnify(page, isMobile, closeUp.point, 2);
    }
    const origin = await frame();
    const before = await matrix();
    const touch = await reader.touchPhoto(1305, 374);
    return { origin, before, touch };
  }

  const first = await openPoint();
  async function evidence(stage: string) {
    await testInfo.attach(`${stage}-result`, { contentType: "application/json", body: JSON.stringify({
      photo, photoHash, ...first, camera: await matrix(), neighbors: (await frame()).neighbors,
      discovered: await discovered(), visiblePicker: await picker.isVisible(),
      choices: await picker.locator(".scene-word-index__result").evaluateAll(items => items.map(item => ({
        word: item.querySelector("strong")?.textContent, meaning: item.querySelector("span")?.textContent,
      }))),
      actualCard: await card.evaluateAll(items => items.map(item => ({
        word: item.querySelector("strong")?.textContent, meaning: item.querySelector("p")?.textContent,
      }))),
    }) });
    await testInfo.attach(stage, { contentType: "image/png", body: await page.screenshot() });
  }
  try {
    await expect(picker).toBeVisible();
    expect(first.origin.exposed).toBe(true);
    await expect(picker.locator(".scene-word-index__result")).toHaveCount(words.length);
    for (const { word, meaning } of words) {
      await expect(picker.getByRole("button", { name: `${word}，${meaning}`, exact: true })).toBeVisible();
    }
    await expect(card).toHaveCount(0);
    expect(await discovered()).toEqual([]);
    expect(await matrix()).toBe(first.before);
    expect(first.origin.neighbors.length).toBeGreaterThan(0);
    expect((await frame()).neighbors).toEqual(first.origin.neighbors);
  } finally {
    // Retain the actual result after the physical click even on the legacy build.
    await evidence("shared-button-click");
  }
  await activate(picker.getByRole("button", { name: `${chosen.word}，${chosen.meaning}`, exact: true }));
  try {
    await expect(card.locator("strong")).toHaveText(chosen.word);
    await expect(card.locator("p").first()).toHaveText(chosen.meaning);
    await expect(picker).toHaveCount(0);
    expect(await discovered()).toEqual([choiceKeys[1]]);
    expect(await matrix()).toBe(first.before);
    expect((await frame()).neighbors).toEqual(first.origin.neighbors);
  } finally {
    await evidence("shared-button-choice");
  }
  await activate(card.getByRole("button", { name: "关闭单词卡" }));
  await openPoint();
  await expect(picker).toBeVisible();
  await activate(page.getByRole("button", { name: /打开场景结构图/ }));
  const directory = page.getByRole("dialog", { name: "场景结构图" });
  await expect(directory).toBeVisible();
  await activate(directory.getByRole("button", { name: "关闭场景结构图" }));
  await expect(directory).toHaveCount(0);
  await expect(picker).toHaveCount(0);

  await openPoint();
  await expect(picker).toBeVisible();
  await activate(page.getByRole("button", { name: "展开小地图", exact: true }));
  const mirror = page.getByTestId("scene-minimap-zone").filter({ hasText: "Mirror and wall panels" });
  await activate(mirror);
  await expect(mirror).toHaveAttribute("data-active", "true");
  await expect(page.getByTestId("world-app")).toHaveAttribute("data-scene-id", "office-elevator-car");
  await expect(picker).toHaveCount(0);
  await setMinimapExpanded(page, false, activate);

  await openPoint();
  await expect(picker).toBeVisible();
  await activate(page.getByRole("button", { name: "← 返回上一层", exact: true }));
  await expect(page.getByTestId("world-app")).toHaveAttribute("data-scene-id", "office-reception-lobby");
  await expect(picker).toHaveCount(0);
  await expect(card).toHaveCount(0);
});
