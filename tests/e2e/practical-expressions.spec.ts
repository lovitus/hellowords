import { expect, test } from "@playwright/test";

test("practice routes keep each bilingual expression with its scene on the round trip", async ({ page }, info) => {
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  await page.getByRole("button", { name: "打开词汇大全", exact: true }).click();
  const library = page.getByRole("dialog", { name: "词汇大全", exact: true });
  await expect(library.getByRole("button", { name: /食物与烹饪/ })).toBeVisible();
  const section = library.getByRole("button", { name: "实用表达", exact: true });
  await expect(section, "the library offers practical expressions by task").toBeVisible();
  await section.click();
  for (const [route, count, id, word, en, zh] of [
    ["从挂号到取药", 50, "outpatient-registration", "check in for my appointment",
      "Where do I check in for my appointment?", "我在哪里办理预约报到？"],
    ["从值机到入座", 54, "check-in-counter", "check in for my flight",
      "I'd like to check in for my flight to Seattle.", "我想办理去西雅图的航班值机手续。"],
    ["从工位到会议室", 48, "open-plan-workstation", "reserve a desk",
      "Do I need to reserve a desk for tomorrow?", "明天我需要提前订工位吗？"],
    ["做饭、清洁与洗衣", 60, "kitchen", "put the kettle on",
      "Could you put the kettle on while I get the mugs?", "我去拿杯子，你能烧壶水吗？"],
  ] as const) {
    await library.getByRole("button", { name: new RegExp(route) }).click();
    await expect(library.locator(".wl-count")).toHaveText(`${count} 个词条`);
    if (id === "kitchen") {
      await library.getByRole("searchbox").fill("potato");
      await library.getByLabel("图片筛选").selectOption("locatable");
      await library.getByRole("button", { name: "清空搜索" }).click();
      await expect(library.locator(".wl-count")).toHaveText(`${count} 个词条`);
    }
    await library.getByText(word, { exact: true }).click();
    const card = page.getByRole("dialog", { name: word + " 词汇详情", exact: true });
    await expect(card.getByText(en, { exact: true })).toBeVisible();
    await expect(card.getByText(zh, { exact: true })).toBeVisible();
    await expect(card.getByRole("button", { name: /定位/ })).toHaveCount(0);
    await expect(card.locator(".wl-scene-preview img")).toHaveAttribute("src", `/scene-previews/${id}.webp`);
    await card.getByRole("button", { name: /^打开场景：/ }).click();
    await expect(app).toHaveAttribute("data-scene-id", id);
    await expect(app).toHaveAttribute("data-transition-state", "idle");
    await expect(page.locator(".word-dock")).toHaveCount(0);
    await page.getByTestId("scene-word-index-toggle").click();
    const index = page.getByTestId("scene-word-index");
    await index.getByTestId("scene-word-index-filter-process").click();
    const result = index.getByText(word, { exact: true });
    await result.click();
    const dock = page.getByRole("complementary", { name: word + " word details" });
    await expect(dock.getByText(en, { exact: true })).toBeVisible();
    await expect(dock.getByText(zh, { exact: true })).toBeVisible();
    await expect(dock.getByText("相关词 · 图中未标注")).toBeVisible();
    await info.attach(id, { body: await page.screenshot(), contentType: "image/png" });
    await page.getByRole("button", { name: "返回词库", exact: true }).click();
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "关闭词汇详情" }).click();
    await library.getByRole("button", { name: "返回主题分类" }).click();
  }
});
