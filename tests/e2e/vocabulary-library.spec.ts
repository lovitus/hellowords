import { expect, test, type Locator, type Page } from "@playwright/test";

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

async function decodedPhotoPath(photo: Locator) {
  await expect(photo).toBeVisible();
  return photo.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return image.naturalWidth && image.naturalHeight ? new URL(image.currentSrc).pathname : "";
  });
}

async function receiptPicture(container: Locator) {
  const photo = container.getByRole("img", { name: "超市收银台工位里的购物小票" });
  const frame = photo.locator("..");
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toBeInViewport();
  const path = await decodedPhotoPath(photo);
  const slot = await photo.evaluate(image => {
    const frame = image.parentElement!.getBoundingClientRect();
    const sheet = image.getBoundingClientRect();
    if (Math.abs(sheet.width - 4 * frame.width) > 2 || Math.abs(sheet.height - 4 * frame.height) > 2) return -1;
    const column = Math.round((frame.left - sheet.left) / frame.width);
    const row = Math.round((frame.top - sheet.top) / frame.height);
    return row * 4 + column;
  });
  return { path, slot };
}

async function readWindow(scroller: Locator) {
  return scroller.evaluate(element => {
    const viewport = element.getBoundingClientRect();
    const rows = Array.from(element.querySelectorAll<HTMLElement>(".wl-words li")).map(row => {
      const box = row.getBoundingClientRect();
      const visibleHeight = Math.min(box.bottom, viewport.bottom) - Math.max(box.top, viewport.top);
      return {
        word: row.querySelector<HTMLElement>("strong")?.innerText.trim() ?? "",
        text: row.innerText.replace(/\s+/g, " ").trim(),
        visible: visibleHeight >= Math.min(16, box.height / 2),
        below: box.top >= viewport.bottom,
      };
    });
    return { rows, offset: element.scrollTop, height: element.clientHeight, range: element.scrollHeight };
  });
}

async function scrollList(scroller: Locator, distance: number) {
  await scroller.evaluate(async (element, pixels) => {
    element.scrollBy({ top: pixels, behavior: "instant" });
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, distance);
}

async function swipeList(page: Page, x: number, y: number, distance: number) {
  const touch = await page.context().newCDPSession(page);
  const finger = (step: number) => [{ id: 1, x, y: y - distance * step / 8 }];
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: finger(0) });
  try {
    for (let step = 1; step <= 8; step++) {
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: finger(step) });
      await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => done())));
    }
    // Hold the finger in place before lifting so a fling cannot skip the next words.
    await page.waitForTimeout(200);
  } finally {
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touch.detach();
  }
}

test("the vocabulary library opens by default, pages through a whole topic and keeps a saved word", async ({ page, isMobile }, testInfo) => {
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  const app = page.getByTestId("world-app");
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  const originalScene = await app.getAttribute("data-scene-id");
  expect(originalScene).toBeTruthy();
  const entry = page.locator(".atlas-button");
  await entry.click();
  const food = page.getByRole("button", { name: /食物与烹饪/ }).first();
  await expect(food, "the default vocabulary library offers Food & cooking directly").toBeVisible();
  const library = page.getByRole("dialog", { name: "词汇大全", exact: true });
  const map = page.getByRole("dialog", { name: "一万个词的分层探索世界" });
  await expect(library).toBeVisible();
  await expect(map).toBeHidden();
  expect(await decodedPhotoPath(food.locator("img")), "Food & cooking shows the catering kitchen")
    .toBe("/scene-previews/school-catering-kitchen.webp");
  const emotions = library.getByRole("button", { name: /情绪与感受/ });
  await expect(emotions).toBeVisible();
  await expect(emotions.locator("img")).toHaveCount(0);
  await expect(emotions.locator('[data-testid="wl-topic-preview"] em').filter({ hasText: /^joy$/i })).toBeVisible();
  await food.click();
  const rows = library.locator(".wl-words li");
  const wordRow = (word: string) => rows.filter({ has: page.getByText(word, { exact: true }) });
  const scroller = library.getByRole("region", { name: "浏览词条" });
  await expect(wordRow("food").getByText("/fu:d/", { exact: true }),
    "the list shows the dictionary pronunciation before opening a word").toBeVisible();
  await expect(wordRow("bread").getByRole("img").first()).toBeVisible();
  await scroller.evaluate(async element => {
    const viewport = element.getBoundingClientRect();
    const photographs = [...element.querySelectorAll<HTMLImageElement>(".wl-object-crop > img")].filter(image => {
      const crop = image.parentElement!.getBoundingClientRect();
      return crop.top < viewport.bottom && crop.bottom > viewport.top;
    });
    await Promise.all(photographs.map(image => image.decode()));
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
  await testInfo.attach("library-browse", { body: await page.screenshot(), contentType: "image/png" });

  const [source, dictionary] = await Promise.all([
    page.request.get("/data/word-library/food.json"),
    page.request.get("/data/vocabulary/rank-01001-02000.json"),
  ]);
  expect(source.ok() && dictionary.ok()).toBe(true);
  const entries: [string, string, string, string, ...unknown[]][] = await source.json();
  const expected = new Map(entries.map(([, word, meaning]) => [word, meaning]));
  expect(expected.size).toBe(entries.length);
  for (const staple of ["food", "bread", "cook", "taste"]) expect(expected.has(staple)).toBe(true);
  const target = "taste";
  const raw: { entries: { displayWord: string; meaning: string; phonetic: string }[] } = await dictionary.json();
  const original = raw.entries.find(entry => entry.displayWord === target)!;
  expect(expected.get(target)).toBe(original.meaning);
  const meaningLines = original.meaning.split("\n");
  expect(meaningLines.length).toBeGreaterThan(1);
  const seen = new Set<string>();
  const firstWindow = await readWindow(scroller);
  const originalOrder = entries.map(([, word]) => word);
  const remember = (snapshot: typeof firstWindow) => {
    const order = snapshot.rows.map(row => originalOrder.indexOf(row.word));
    expect(order.every((index, i) => index >= 0 && (i === 0 || index === order[i - 1] + 1)),
      "each rendered window contains consecutive, distinct topic words").toBe(true);
    for (const { word, text, visible } of snapshot.rows) {
      if (!visible) continue;
      seen.add(word);
      expect(text, `${word} has its complete definition`).toContain(expected.get(word)!.replace(/\s+/g, " ").trim());
    }
  };
  remember(firstWindow);
  const box = (await scroller.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.75;
  if (isMobile) {
    await swipeList(page, x, y, Math.min(120, box.height / 4));
  } else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, Math.round(box.height / 3));
  }
  await expect.poll(() => scroller.evaluate(element => element.scrollTop)).toBeGreaterThan(firstWindow.offset);
  let current = await readWindow(scroller);
  for (let step = 0; step <= entries.length * 2; step++) {
    remember(current);
    if (seen.size === expected.size || current.offset + current.height >= current.range - 1) break;
    const distance = Math.max(1, Math.floor(current.height * 0.6));
    if (isMobile) {
      await swipeList(page, x, y, distance);
      await expect.poll(() => scroller.evaluate(element => element.scrollTop)).toBeGreaterThan(current.offset);
    } else {
      await scrollList(scroller, distance);
    }
    current = await readWindow(scroller);
  }
  await testInfo.attach("library-scroll-observation", {
    body: JSON.stringify({ visibleWords: [...seen], boundaryWord: originalOrder[24], scrollTop: current.offset,
      scrollHeight: current.range, viewportHeight: current.height }), contentType: "application/json",
  });
  expect(seen.has(originalOrder[24]), "scrolling the food list reveals its 25th word without a page action").toBe(true);
  expect([...seen]).toEqual(originalOrder);
  expect(firstWindow.rows.some(row => row.below), "nearby words are already rendered below the visible screen").toBe(true);
  await expect(wordRow(originalOrder[0]), "distant words leave the rendered list").toHaveCount(0);

  const row = wordRow(target);
  await row.scrollIntoViewIfNeeded();
  await expectWholeText(row.getByText(target, { exact: true }));
  await expect(row, "list entries show pronunciation before opening a detail").toContainText(original.phonetic);
  for (const line of meaningLines) await expect(row.locator(".wl-entry-definition")).toContainText(line);
  await expectWholeText(row.locator(".wl-entry-definition"));
  const term = row.getByText(target, { exact: true });
  await term.scrollIntoViewIfNeeded();
  const beforeReading = await term.boundingBox();
  const listOffset = await scroller.evaluate(element => element.scrollTop);
  await term.click();
  const detail = page.getByRole("dialog", { name: `${target} 词汇详情` });
  await expectWholeText(detail.getByRole("heading", { name: target, exact: true }));
  for (const line of meaningLines) await expect(detail.locator(".wl-definition")).toContainText(line);
  await expectWholeText(detail.locator(".wl-definition"));
  await detail.getByRole("button", { name: "收藏", exact: true }).click();
  await expect(detail.getByRole("button", { name: "取消收藏", exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "关闭词汇详情" }).click();
  await expect(term).toBeInViewport();
  expect(Math.abs((await term.boundingBox())!.y - beforeReading!.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(await scroller.evaluate(element => element.scrollTop) - listOffset)).toBeLessThanOrEqual(2);
  await library.getByRole("button", { name: /收藏夹/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(wordRow(target)).toBeVisible();

  await library.getByRole("button", { name: /全部词条/ }).click();
  const fullSource = await page.request.get("/data/word-library/words.json");
  expect(fullSource.ok()).toBe(true);
  const allEntries: [string, string, string, string, string[], number][] = await fullSource.json();
  const ranked = allEntries.filter(entry => entry[5] > 0);
  expect(ranked).toHaveLength(10_000);
  const pageStart = (page: number) => wordRow(ranked[(page - 1) * 24][1]);
  const pages = library.locator(".wl-filters").getByRole("navigation", { name: "词条分页" });
  const number = pages.getByRole("spinbutton", { name: "页码，按回车跳转" });
  await expect(pages).toBeInViewport();
  await expect(pageStart(1)).toBeInViewport();
  await pages.getByRole("button", { name: "下一页" }).click();
  await expect(pageStart(2)).toBeInViewport();
  await expect(number).toHaveValue("2");
  await number.fill("101");
  await number.press("Enter");
  await expect(pageStart(101)).toBeInViewport();
  await expect(number).toHaveValue("101");
  await expect(pageStart(1), "the first dictionary word is released after a distant jump").toHaveCount(0);
  await pages.getByRole("button", { name: "上一页" }).click();
  await expect(pageStart(100)).toBeInViewport();
  await expect(number).toHaveValue("100");
  await number.fill("1");
  await number.press("Enter");
  await expect(pageStart(1)).toBeInViewport();
  await expect(pages.getByRole("button", { name: "上一页" })).toBeDisabled();

  const search = library.getByRole("searchbox", { name: "搜索词汇" });
  await search.fill("printed receipt");
  const receipt = wordRow("printed receipt").filter({ has: page.getByText("超市收银台工位", { exact: true }) });
  await expect(receipt).toBeInViewport();
  const contextSource = await page.request.get("/data/word-library/context.json");
  expect(contextSource.ok()).toBe(true);
  const photoContexts = await contextSource.json() as Record<string, {
    pictures?: { scene: string; label: string; sheet: string; slot: number }[];
  }>;
  const scene = "supermarket-checkout-station";
  const label = `${scene}-printed-receipt`;
  const photo = photoContexts[`${scene}/${label}`]?.pictures?.find(item => item.scene === scene && item.label === label);
  expect(photo, "the object photograph is registered against the audited receipt on the printer").toBeDefined();
  expect(photo!.sheet).toMatch(/^supermarket-checkout-station-\d+\.webp$/);
  const expectedPhoto = { path: `/data/word-library/pictures/${photo!.sheet}`, slot: photo!.slot };
  expect(await receiptPicture(receipt), "the list shows only the receipt tile").toEqual(expectedPhoto);
  await receipt.getByRole("button").click();
  const receiptDetail = page.getByRole("dialog", { name: "printed receipt 词汇详情", exact: true });
  expect(await receiptPicture(receiptDetail), "the detail shows the same receipt tile").toEqual(expectedPhoto);
  await testInfo.attach("library-reading", { body: await page.screenshot(), contentType: "image/png" });
  await expect(receiptDetail.locator(".wl-definition")).toHaveText("购物小票");
  await expect(receiptDetail.locator(".wl-phonetic")).toHaveText("/ˈprɪntɪd rɪˈsiːt/");
  await expectWholeText(receiptDetail.getByText("Would you like a printed receipt?", { exact: true }));
  await expectWholeText(receiptDetail.getByText("您需要纸质小票吗？", { exact: true }));
  await receiptDetail.getByRole("button", { name: "关闭词汇详情" }).click();
  await expect(receipt).toBeInViewport();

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
    await detail.getByRole("button", { name: /^打开场景：/ }).click();
    await expect(library).toBeHidden();
    await expect(app).toHaveAttribute("data-scene-id", scene);
    await expect(app).toHaveAttribute("data-scene-loading", "false");
    await page.getByRole("button", { name: "返回词库", exact: true }).click();
    await expect(detail).toBeVisible();
    await detail.getByRole("button", { name: "关闭词汇详情" }).click();
    await expect(search).toHaveValue(term);
    await library.getByRole("button", { name: "关闭词汇大全" }).click();
  }
  await entry.click();
  await food.click();
  await library.getByRole("button", { name: "进入学校餐饮后厨" }).click();
  await expect(app).toHaveAttribute("data-scene-id", "school-catering-kitchen");
  await page.getByRole("button", { name: /返回上一层/ }).click();
  await expect(app).toHaveAttribute("data-scene-id", "school-dining-hall");
});

test("a scene topic keeps shared words tied to its own scene imagery", async ({ page }) => {
  await page.goto("/#world", { waitUntil: "domcontentloaded" });
  await page.getByTestId("world-app").locator(".atlas-button").click();
  const library = page.getByRole("dialog", { name: "词汇大全", exact: true });
  await library.getByRole("button", { name: /病理与诊断/ }).click();
  const row = library.locator(".wl-words li").filter({ has: page.getByText("glass", { exact: true }) });
  await expect(row).toBeVisible();
  await expect(row.locator(".wl-object-picture").first()).toHaveAttribute("data-scene", "pathology-lab");
  await row.getByRole("button").click();
  const detail = page.getByRole("dialog", { name: "glass 词汇详情", exact: true });
  await expect(detail.locator(".wl-object-picture").first()).toHaveAttribute("data-scene", "pathology-lab");
});
