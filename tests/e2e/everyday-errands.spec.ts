import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { clickPaintedWord, paintedWordState } from "./canvas-words";
import { magnify, photoReader, projectPhoto } from "./photo-journey";

const bedroom = { id: "bedroom", en: "Bedroom", zh: "卧室" };
const laundry = { id: "home-laundry", en: "Home laundry", zh: "家庭洗衣区" };
const ironing = { id: "ironing-station", en: "Ironing station", zh: "熨烫台" };
const checkout = { id: "supermarket-checkout-station", en: "Supermarket checkout station", zh: "超市收银台工位" };
const bagging = { id: "grocery-bagging", en: "Grocery bagging counter", zh: "超市装袋台" };
type Destination = typeof laundry;

function journey(page: Page, mobile: boolean, info: TestInfo) {
  const app = page.getByTestId("world-app");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const art = viewer.locator("img.scene-art");
  const photograph = photoReader(page, mobile, info);
  const activate = (button: Locator) => mobile ? button.tap() : button.click();
  const capture = async (name: string) => info.attach(name, { body: await page.screenshot(), contentType: "image/png" });

  async function expectRoom(room: Destination) {
    await expect(app).toHaveAttribute("data-scene-id", room.id);
    await expect(app).toHaveAttribute("data-transition-state", "idle");
    await expect(app).toHaveAttribute("data-scene-loading", "false");
    await expect(viewer).toHaveAttribute("data-interaction-locked", "false");
    const response = await page.request.get(`/data/scenes/${room.id}.json`);
    expect(response.ok()).toBe(true);
    const { asset } = await response.json() as { asset: string };
    await expect.poll(() => art.evaluate((image: HTMLImageElement) =>
      image.complete && image.naturalWidth && image.currentSrc ? new URL(image.currentSrc).pathname : "")).toBe(asset);
  }

  async function directory(room: Destination) {
    await page.goto("/#world", { waitUntil: "domcontentloaded" });
    await expect(app).toHaveAttribute("data-scene-id", "world-map");
    await activate(page.getByTestId("scene-minimap").getByRole("button", { name: /^(?:浏览场景|打开场景结构图)/ }));
    const directory = page.getByRole("dialog");
    await directory.getByRole("searchbox", { name: "搜索场景" }).fill(room.en);
    const card = directory.getByRole("button", { name: `${room.zh} ${room.en}`, exact: true });
    await expect(card, `the photo directory offers ${room.en}`).toBeVisible();
    await expect.poll(() => card.locator("img").evaluate((image: HTMLImageElement) =>
      image.complete && image.naturalWidth && image.currentSrc ? new URL(image.currentSrc).pathname : ""))
      .toBe(`/scene-previews/${room.id}.webp`);
    await activate(card);
    await expect(directory).toBeHidden();
    await expectRoom(room);
  }

  async function entrance(room: Destination, x: number, y: number) {
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    const door = viewer.getByTestId("scene-interaction-layer")
      .getByRole("button", { name: new RegExp(`^进入 ${room.en}(?:，|$)`) });
    await expect(door, `the parent photograph offers the ${room.en} entrance`).toBeVisible();
    await expect(door).toHaveAttribute("data-target-scene", room.id);
    await (await art.elementHandle()).waitForElementState("stable");
    if (mobile && !(await projectPhoto(art, x, y)).visible) {
      await activate(viewer.getByRole("button", { name: "Zoom out", exact: true }));
      await expect.poll(async () => (await projectPhoto(art, x, y)).visible).toBe(true);
    }
    await photograph.enter({ id: room.id, photo: `/scenes/${room.id}-v1.jpg` }, x, y);
    await expectRoom(room);
  }

  async function readPhotograph(word: string, meaning: string, photoName: string) {
    const meanings = page.getByTestId("meaning-toggle");
    if (await meanings.getAttribute("aria-pressed") !== "true") await activate(meanings);
    await activate(page.getByTestId("scene-word-index-toggle"));
    const index = page.getByTestId("scene-word-index");
    await index.getByRole("searchbox").fill(word);
    const result = index.getByRole("button", { name: `${word}，${meaning}`, exact: true });
    await expect(result).toBeVisible();
    const id = await result.getAttribute("data-label-id");
    expect(id, `${word} is anchored to this photograph`).toBeTruthy();
    await activate(result);
    const card = page.getByRole("complementary", { name: `${word} word details`, exact: true });
    const close = card.getByRole("button", { name: "关闭单词卡" });
    await expect(card.locator("strong")).toHaveText(word);
    await (await art.elementHandle()).waitForElementState("stable");
    await activate(close);
    await expect(card).toBeHidden();
    await (await art.elementHandle()).waitForElementState("stable");
    if (!(await paintedWordState(page, id!))?.interactive) {
      await activate(viewer.getByRole("button", { name: "Zoom in", exact: true }));
      await (await art.elementHandle()).waitForElementState("stable");
    }
    await expect.poll(() => paintedWordState(page, id!)).toMatchObject({ interactive: true });
    await clickPaintedWord(page, id!, mobile ? "touch" : "mouse");
    await expect(card.locator("strong")).toHaveText(word);
    await expect(card.locator("p").first()).toHaveText(meaning);
    await expect(card).toHaveCSS("opacity", "1");
    await capture(photoName);
    await activate(close);
    await expect(card).toBeHidden();
  }

  async function back(room: Destination) {
    await activate(page.getByRole("button", { name: /返回上一层/ }));
    await expectRoom(room);
  }

  return { app, viewer, activate, capture, directory, entrance, readPhotograph, back, expectRoom };
}

test("a learner returns from City cafe to the world map using the HelloWords home link", async ({ page, isMobile }, info) => {
  const visit = journey(page, isMobile, info);
  await visit.directory({ id: "city-cafe", en: "City cafe", zh: "城市咖啡馆" });
  await visit.activate(page.getByRole("link", { name: "HelloWords home", exact: true }));
  await expect(visit.app, "the HelloWords home link returns to the world map").toHaveAttribute("data-scene-id", "world-map");
  await expect(visit.app).toHaveAttribute("data-transition-state", "idle");
  await expect(page.getByTestId("scene-minimap-toggle")).toBeVisible();
  await expect(page.getByTestId("scene-minimap").getByRole("button", { name: /当前位置 World atlas/ })).toBeVisible();
  await visit.capture("home-link-world-map");
});

test("a learner follows the bedroom basket into Home laundry, reads the iron and returns through both photographs", async ({ page, isMobile }, info) => {
  const visit = journey(page, isMobile, info);
  await visit.directory(bedroom);
  await visit.entrance(laundry, 1510, 770);
  await visit.entrance(ironing, 1479, 402);
  await visit.readPhotograph("steam iron", "蒸汽熨斗", "ironing-station-steam-iron");
  await visit.back(laundry);
  await expect(visit.viewer.getByTestId("scene-hotspot").filter({ hasText: ironing.en })).toBeVisible();
  await visit.back(bedroom);
  await visit.capture("bedroom-after-laundry-return");
});

test("a learner enters the bagging counter from the checkout and vocabulary library and keeps the photograph when zooming", async ({ page, isMobile }, info) => {
  const visit = journey(page, isMobile, info);
  await visit.directory(checkout);
  await visit.entrance(bagging, 1338, 600);
  await visit.readPhotograph("red bell pepper", "红甜椒", "grocery-bagging-red-bell-pepper");
  await visit.back(checkout);

  await visit.activate(page.getByRole("button", { name: "打开词汇大全", exact: true }));
  const library = page.getByRole("dialog", { name: "词汇大全", exact: true });
  await library.getByRole("searchbox", { name: "搜索词汇" }).fill("red bell pepper");
  const row = library.getByRole("listitem").filter({ has: page.getByText("red bell pepper", { exact: true }) })
    .filter({ has: page.getByText(bagging.zh, { exact: true }) });
  await visit.activate(row.getByRole("button"));
  const detail = page.getByRole("dialog", { name: "red bell pepper 词汇详情", exact: true });
  await expect(detail.locator(".wl-definition")).toHaveText("红甜椒");
  await visit.capture("grocery-bagging-library-word");
  await visit.activate(detail.getByRole("button", { name: `回到原图并定位：${bagging.zh}`, exact: true }));
  await expect(library).toBeHidden();
  await visit.expectRoom(bagging);

  await expect(page.getByTestId("scene-minimap")).toHaveAttribute("data-terminal", "true");
  const surface = visit.viewer.locator(".scene-surface");
  const scale = async () => Number(await surface.getAttribute("data-scene-scale"));
  await expect(surface).toHaveAttribute("data-detail-scale", /\d/);
  const detailScale = Number(await surface.getAttribute("data-detail-scale"));
  const bounds = (await visit.viewer.locator(".world-viewport").boundingBox())!;
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, visible: true };
  for (let i = 0; i < 6 && await scale() < detailScale - 0.02; i++) {
    const before = await scale();
    await magnify(page, isMobile, center, 2);
    await expect.poll(scale).toBeGreaterThan(before);
    await (await surface.elementHandle()).waitForElementState("stable");
  }
  expect(await scale()).toBeGreaterThanOrEqual(detailScale - 0.02);
  const before = await scale();
  await magnify(page, isMobile, center, 2);
  await expect.poll(scale).toBeGreaterThan(before);
  await (await surface.elementHandle()).waitForElementState("stable");
  await expect(visit.app).toHaveAttribute("data-semantic-transition-state", "idle");
  await expect(page.getByRole("dialog", { name: "一万个词的分层探索世界" })).toBeHidden();
  await expect(library).toBeHidden();
  await visit.expectRoom(bagging);
  await visit.capture("grocery-bagging-terminal-zoom");
  await visit.back(checkout);
});
