import { expect, test, type Locator, type Page } from "@playwright/test";
import { paintedWordState } from "./canvas-words";

function libraryRow(page: Page, scene: string, word: string) {
  return page.locator(".wl-words li").filter({ has: page.getByText(word, { exact: true }) })
    .filter({ has: page.getByText(scene, { exact: true }) });
}

for (const area of [
  { id: "meal-prep", place: "家庭备菜台", object: "potato", action: "rinse the vegetables",
    talk: "分工切配蔬菜", line: "Sure. How thick should I slice the cucumber?" },
  { id: "under-sink-cabinet", place: "水槽下柜", object: "adjustable wrench", action: "report a leak",
    talk: "给房东报修", line: "I’ve found a leak under the kitchen sink." },
]) {
  test(`from home to ${area.id}, practice, locate the object and return to the kitchen`, async ({ page, isMobile }, info) => {
    const activate = (control: Locator) => isMobile ? control.tap() : control.click();
    const app = page.getByTestId("world-app");
    const viewer = page.locator(".viewer-shell:not([data-phase])");
    const layer = viewer.getByTestId("scene-interaction-layer");
    const capture = async (name: string) => info.attach(area.id + "-" + name,
      { body: await page.screenshot(), contentType: "image/png" });
    async function at(id: string) {
      await expect(app).toHaveAttribute("data-scene-id", id);
      await expect(app).toHaveAttribute("data-transition-state", "idle");
      await expect(layer).toHaveAttribute("data-positioned", "true");
    }
    await page.goto("/#world", { waitUntil: "domcontentloaded" });
    await at("world-map");
    for (const id of ["apartment", "kitchen", area.id]) {
      const door = layer.locator(`[data-testid="scene-hotspot"][data-target-scene="${id}"]`);
      if (id === area.id) {
        if (isMobile) await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
        await expect(door, "the kitchen opens the requested work area").toBeVisible();
        await expect(door).toBeInViewport();
      }
      await activate(door);
      await at(id);
    }
    await expect.poll(() => viewer.locator("img.scene-art").evaluate((img: HTMLImageElement) =>
      [new URL(img.currentSrc).pathname, img.naturalWidth, img.naturalHeight])).toEqual([`/scenes/${area.id}-v1.jpg`, 1600, 900]);
    await capture("overview");
    await activate(page.getByTestId("scene-word-index-toggle"));
    const index = page.getByTestId("scene-word-index");
    await index.getByRole("searchbox").fill(area.action);
    await expect(index.getByTestId("scene-word-index-result").filter({ hasText: area.action }))
      .toHaveAttribute("data-word-role", "process");
    await activate(page.getByTestId("scene-word-index-close"));
    await activate(page.getByRole("button", { name: "情景会话", exact: true }));
    const dialog = page.getByRole("dialog", { name: "在这里怎么说" });
    await expect(dialog.getByRole("heading", { name: area.talk })).toBeVisible();
    await expect(dialog.getByText(area.line, { exact: true })).toBeVisible();
    await activate(dialog.getByRole("button", { name: "关闭情景会话" }));
    await activate(page.getByRole("button", { name: "打开词汇大全", exact: true }));
    const search = page.getByRole("searchbox", { name: "搜索词汇" });
    await search.fill(area.object);
    await activate(libraryRow(page, area.place, area.object).getByRole("button"));
    const detail = page.getByRole("dialog", { name: area.object + " 词汇详情", exact: true });
    const image = detail.locator(".wl-object-picture");
    await expect(image).toHaveAttribute("data-scene", area.id);
    const anchor = area.id + "-" + area.object.replaceAll(" ", "-");
    await expect(image).toHaveAttribute("data-label", anchor);
    await expect.poll(() => image.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await capture("card");
    await activate(detail.getByRole("button", { name: /原图中定位/ }));
    await at(area.id);
    await expect(page.locator(".word-dock strong")).toHaveText(area.object);
    await expect(page.locator(".word-dock")).toHaveCSS("opacity", "1");
    await (await viewer.locator("img.scene-art").elementHandle()).waitForElementState("stable");
    await expect.poll(() => paintedWordState(page, anchor)).toMatchObject({ interactive: true });
    await capture("located");
    await activate(page.getByRole("button", { name: "返回词库", exact: true }));
    await activate(detail.getByRole("button", { name: "关闭词汇详情" }));
    await expect(search).toHaveValue(area.object);
    await activate(page.getByRole("button", { name: "关闭词汇大全" }));
    await activate(page.getByRole("button", { name: /返回上一层/ }));
    await at("kitchen");
    await expect.poll(() => paintedWordState(page, anchor)).toBeNull();
    await expect(page.locator(".word-dock")).toHaveCount(0);
    await capture("return");
  });
}

test("hospital, airport and office expressions have bilingual examples without false photo targets", async ({ page, isMobile }, info) => {
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  await activate(page.getByRole("button", { name: "打开词汇大全", exact: true }));
  const search = page.getByRole("searchbox", { name: "搜索词汇" });
  for (const [place, word, english, chinese] of [
    ["医院服务台", "specialist referral", "Has the hospital received my specialist referral?", "医院收到我的专科转诊单了吗？"],
    ["医院药房", "acetaminophen", "Could you point out the word acetaminophen on the label?", "能指给我看标签上哪里写着对乙酰氨基酚吗？"],
    ["出发航班信息屏", "minimum connection time", "What's the minimum connection time between these terminals?", "这两个航站楼之间最少要留多久转机？"],
    ["行李服务台", "broken wheel", "The broken wheel makes the suitcase hard to pull.", "行李箱有个轮子坏了，拉起来很费劲。"],
    ["写字楼接待大厅", "onboarding checklist", "I have two items left on my onboarding checklist.", "我的入职清单上还有两项没完成。"],
    ["桌面工位设备", "print queue", "There are three documents in the print queue.", "打印队列里有三份文档。"],
  ]) {
    await search.fill(word);
    const row = libraryRow(page, place, word);
    await expect(row, "the scene-specific expression is searchable").toBeVisible();
    await activate(row.getByRole("button"));
    const detail = page.getByRole("dialog", { name: word + " 词汇详情", exact: true });
    await expect(detail.getByText(english, { exact: true })).toBeVisible();
    await expect(detail.getByText(chinese, { exact: true })).toBeVisible();
    await expect(detail.getByRole("button", { name: /定位/ })).toHaveCount(0);
    await expect(detail.getByRole("button", { name: "打开场景：" + place })).toBeVisible();
    if (word === "specialist referral") await info.attach("referral",
      { body: await page.screenshot(), contentType: "image/png" });
    await activate(detail.getByRole("button", { name: "关闭词汇详情" }));
  }
});
