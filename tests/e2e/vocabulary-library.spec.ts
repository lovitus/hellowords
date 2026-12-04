import { expect, test, type Locator } from "@playwright/test";

async function expectWholeText(text: Locator) {
  await expect(text).toBeVisible();
  await text.scrollIntoViewIfNeeded();
  const clipped = await text.evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = Array.from(range.getClientRects()).filter(box => box.width && box.height);
    if (!lines.length) return true;
    if (lines.some(line => line.left < -1 || line.right > document.documentElement.clientWidth + 1)) return true;
    let scrollsVertically = false;
    for (let parent: Element | null = element; parent; parent = parent.parentElement) {
      const css = getComputedStyle(parent);
      const box = parent.getBoundingClientRect();
      if (["hidden", "clip"].includes(css.overflowX)
        && lines.some(line => line.left < box.left - 1 || line.right > box.right + 1)) return true;
      if (!scrollsVertically && ["hidden", "clip"].includes(css.overflowY)
        && lines.some(line => line.top < box.top - 1 || line.bottom > box.bottom + 1)) return true;
      // Text past a scroll port is reachable. Text cropped by an inner card is not.
      if (["auto", "scroll"].includes(css.overflowY) && parent.scrollHeight > parent.clientHeight) {
        scrollsVertically = true;
      }
    }
    return false;
  });
  expect(clipped, "every line of the word and definition can be read").toBe(false);
}

async function expectFoodPhoto(photo: Locator) {
  await expect(photo).toBeVisible();
  const path = await photo.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return image.naturalWidth > 0 ? new URL(image.currentSrc).pathname : "";
  });
  expect(path, "Food & cooking shows the catering kitchen").toBe("/scene-previews/school-catering-kitchen.webp");
}

test("the vocabulary library opens by default, pages through a whole topic and keeps a saved word", async ({ page }, testInfo) => {
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  const originalScene = await app.getAttribute("data-scene-id");
  expect(originalScene).toBeTruthy();
  // Use the deployed v5 button as well so the baseline fails at the missing
  // default library, even though this release also updates its accessible name.
  const entry = page.locator(".atlas-button");
  await entry.click();
  const food = page.getByRole("button", { name: /食物与烹饪/ }).first();
  await expect(food, "the default vocabulary library offers Food & cooking directly").toBeVisible();
  const library = page.getByRole("dialog", { name: "词汇大全", exact: true });
  const map = page.getByRole("dialog", { name: "一万个词的分层探索世界" });
  await expect(library).toBeVisible();
  await expect(map).toBeHidden();
  await expectFoodPhoto(food.locator("img"));
  const emotions = library.getByRole("button", { name: /情绪与感受/ });
  await expect(emotions).toBeVisible();
  await expect(emotions.locator("img")).toHaveCount(0);
  await expect(emotions.getByText(/\bjoy\b/i)).toBeVisible();
  await food.click();
  const rows = library.getByRole("list", { name: "词条列表" }).getByRole("listitem");
  const wordRow = (word: string) => rows.filter({ has: page.getByText(word, { exact: true }) });
  await expect(rows.first()).toBeVisible();
  await testInfo.attach("library-browse", { body: await page.screenshot(), contentType: "image/png" });

  const [source, dictionary] = await Promise.all([
    page.request.get("/data/word-library/food.json"),
    page.request.get("/data/vocabulary/rank-01001-02000.json"),
  ]);
  expect(source.ok() && dictionary.ok()).toBe(true);
  const entries: [string, string, string, ...unknown[]][] = await source.json();
  const expected = new Map(entries.map(([, word, meaning]) => [word, meaning]));
  expect(expected.size).toBe(entries.length);
  for (const staple of ["food", "bread", "cook", "taste"]) expect(expected.has(staple)).toBe(true);
  const target = "taste";
  const raw: { entries: { displayWord: string; meaning: string }[] } = await dictionary.json();
  const meaning = raw.entries.find(entry => entry.displayWord === target)!.meaning;
  expect(expected.get(target)).toBe(meaning);
  const meaningLines = meaning.split("\n");
  expect(meaningLines.length).toBeGreaterThan(1);
  const next = library.getByRole("button", { name: "下一页" });
  const seen = new Set<string>();
  let pages = 0;
  for (;;) {
    const current = await rows.evaluateAll(elements => elements.map(element => ({
      word: element.querySelector<HTMLElement>("[lang=en]")?.innerText.trim() ?? "",
      text: (element as HTMLElement).innerText.replace(/\s+/g, " ").trim(),
    })));
    expect(current.length).toBeGreaterThan(0);
    for (const { word, text } of current) {
      expect(expected.has(word), `topic row has a recognizable English term: ${text}`).toBe(true);
      expect(seen.has(word), `${word} appears once across all pages`).toBe(false);
      seen.add(word);
      expect(text, `${word} has its complete definition`).toContain(expected.get(word)!.replace(/\s+/g, " ").trim());
    }
    pages++;
    if (current.some(row => row.word === target)) {
      const row = wordRow(target);
      await expectWholeText(row.getByText(target, { exact: true }));
      for (const line of meaningLines) await expectWholeText(row.getByText(line, { exact: false }));
      await row.getByRole("button").click();
      const detail = page.getByRole("dialog", { name: `${target} 词汇详情` });
      await expectWholeText(detail.getByRole("heading", { name: target, exact: true }));
      for (const line of meaningLines) await expectWholeText(detail.getByText(line, { exact: false }));
      await testInfo.attach("library-reading", { body: await page.screenshot(), contentType: "image/png" });
      await detail.getByRole("button", { name: "收藏", exact: true }).click();
      await expect(detail.getByRole("button", { name: "取消收藏", exact: true })).toBeVisible();
      await detail.getByRole("button", { name: "关闭词汇详情" }).click();
      await expect(row).toBeVisible();
    }
    if (seen.size === expected.size) break;
    const oldFirst = wordRow(current[0].word);
    await next.click();
    await expect(oldFirst).toHaveCount(0);
    await expect(rows.first()).toBeVisible();
  }
  expect([...seen].sort()).toEqual([...expected.keys()].sort());
  expect(pages).toBeGreaterThan(1);
  await expect(next).toBeDisabled();
  await library.getByRole("button", { name: /收藏夹/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(wordRow(target)).toBeVisible();

  await library.getByRole("button", { name: /全部词条/ }).click();
  const search = library.getByRole("searchbox", { name: "搜索词汇" });
  for (const query of ["justice", "正义"]) {
    await search.fill(query);
    await wordRow("justice").getByRole("button").click();
    const detail = page.getByRole("dialog", { name: "justice 词汇详情" });
    await expect(detail).toContainText("正义");
    await expect(detail.locator("img"), "the abstract concept justice has no object photograph").toHaveCount(0);
    await detail.getByRole("button", { name: "关闭词汇详情" }).click();
    await expect(search).toHaveValue(query);
    await expect(wordRow("justice")).toBeVisible();
  }
  await library.getByRole("button", { name: "清空搜索" }).click();
  await expect(search).toHaveValue("");
  await library.getByRole("button", { name: "语义地图", exact: true }).click();
  await expect(map.getByTestId("semantic-zoom-field")).toHaveAttribute("data-level", "realm");
  await map.getByRole("button", { name: "词汇大全", exact: true }).click();
  await expect(map).toBeHidden();
  await expect(library).toBeVisible();
  await library.getByRole("button", { name: "关闭词汇大全" }).click();
  await expect(library).toBeHidden();
  await expect(app).toHaveAttribute("data-scene-id", originalScene!);
  await expect(app).toHaveAttribute("data-semantic-transition-state", "idle");
  await expect(entry).toHaveAccessibleName("打开词汇大全");
  await entry.click();
  await library.getByRole("button", { name: /收藏夹/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(wordRow(target)).toBeVisible();
  await library.getByRole("button", { name: "关闭词汇大全" }).click();
  await expect(app).toHaveAttribute("data-scene-id", originalScene!);

  for (const [scene, term, meaning] of [
    ["supermarket-grocery", "sold by weight", "按重量出售"],
    ["supermarket-checkout-station", "split the payment", "分开使用两种方式付款"],
    ["security-checkpoint", "Where can I repack my bag?", "我可以在哪里重新整理行李？"],
    ["boarding-gate", "My boarding pass won't scan.", "我的登机牌扫不出来。"],
  ]) {
    await entry.click();
    await search.fill(term);
    await wordRow(term).getByRole("button").click();
    const detail = page.getByRole("dialog", { name: `${term} 词汇详情`, exact: true });
    await expect(detail).toContainText(meaning);
    await detail.getByRole("button", { name: /^进入/ }).click();
    await expect(library).toBeHidden();
    await expect(app).toHaveAttribute("data-scene-id", scene);
    await expect(app).toHaveAttribute("data-scene-loading", "false");
  }
  await entry.click();
  await food.click();
  await library.getByRole("button", { name: "进入学校餐饮后厨" }).click();
  await expect(app).toHaveAttribute("data-scene-id", "school-catering-kitchen");
  await page.getByRole("button", { name: /返回上一层/ }).click();
  await expect(app).toHaveAttribute("data-scene-id", "school-dining-hall");
});
