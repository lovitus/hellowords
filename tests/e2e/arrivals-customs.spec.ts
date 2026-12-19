import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { paintedWordCount } from "./canvas-words";
import { checkMagnifiedObject, openPhotographedRoute, projectPhoto, zoomBack } from "./photo-journey";

const claim = "baggage-claim";
const hall = "airport-customs-hall";
const examination = "customs-baggage-examination";
const claimPhoto = "/scenes/baggage-claim-premium-v1.jpg";
const hallPhoto = "/scenes/airport-customs-hall-premium-v1.jpg";
const examinationPhoto = "/scenes/customs-baggage-examination-premium-v1.jpg";

// Interior pixels on the actual 1600 × 900 photographs, independent of the label data.
const silverCase = { x: 420, y: 377, word: "silver suitcase", meaning: "银色行李箱" };
const scalePlatform = { x: 1450, y: 658, word: "luggage scale platform", meaning: "行李秤台面" };
const emptyCase = { x: 680, y: 407, word: "empty suitcase", meaning: "空行李箱" };
const greenFloorStripe = { x: 707, y: 648 };

test("travelers read photographed objects from baggage claim to customs inspection and back", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(100_000);
  const app = page.getByTestId("world-app");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const surface = viewer.locator(".scene-surface");
  const card = page.locator('aside[aria-label$="word details"]');
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const shot = async (name: string) => testInfo.attach(name, { body: await page.screenshot(), contentType: "image/png" });

  async function settledPhoto() {
    let previous = "";
    await expect.poll(async () => {
      const current = await surface.evaluate(el => getComputedStyle(el).transform);
      const settled = current === previous;
      previous = current;
      return settled;
    }, { intervals: [300], message: "the photograph has finished moving" }).toBe(true);
  }

  async function readPhoto(target: typeof silverCase, attachment: string) {
    await settledPhoto();
    const point = await projectPhoto(image, target.x, target.y);
    expect(point.visible, `${target.word} is in the photograph viewport`).toBe(true);
    await shot(`${attachment}-before`);
    if (isMobile) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await shot(`${attachment}-result`);
    await testInfo.attach(`${attachment}-reading`, { body: JSON.stringify({
      photo: await image.getAttribute("src"), x: target.x, y: target.y, scale: await surface.getAttribute("data-scene-scale"),
      screen: point, card: await card.locator("strong").allTextContents(), meaning: await card.locator("p").first().allTextContents(),
    }), contentType: "application/json" });
    await expect(card.locator("strong"), `clicking the photographed ${target.word} at (${target.x}, ${target.y}) opens its word card`).toHaveText(target.word);
    await expect(card.locator("p").first()).toHaveText(target.meaning);
    await activate(card.getByRole("button", { name: "关闭单词卡" }));
    await expect(card).toBeHidden();
  }

  await openPhotographedRoute(page, isMobile, [["airport", "Airport"], [claim, "Baggage claim"]], claimPhoto,
    "867f17349b32d7c2802e2710a9b765117e50480301c30e0dea5ee7a4f10457c0");
  await setMinimapExpanded(page, false, activate);
  await activate(page.getByTestId("meaning-toggle"));
  await test.step("read the silver suitcase on the rear belt before opening the word index", () =>
    readPhoto(silverCase, "silver-suitcase-arrival"));

  await test.step("follow the glazed arrivals doors and then the scanner into baggage examination", async () => {
    await checkMagnifiedObject(page, isMobile, testInfo, {
      object: "claim-arrivals-doors", x: 1311, y: 222,
      scene: claim, asset: claimPhoto, destination: hall, destinationAsset: hallPhoto, threshold: 3.3,
    });
    await checkMagnifiedObject(page, isMobile, testInfo, {
      object: "customs-scanner-panel", x: 616, y: 373,
      scene: hall, asset: hallPhoto, destination: examination, destinationAsset: examinationPhoto, threshold: 3.15,
    });
  });

  await test.step("read the open suitcase before and after magnifying the lining", async () => {
    await readPhoto(emptyCase, "empty-suitcase-arrival");
    await checkMagnifiedObject(page, isMobile, testInfo, {
      object: "empty-suitcase-lining", x: emptyCase.x, y: emptyCase.y,
      scene: examination, asset: examinationPhoto, destination: examination, destinationAsset: examinationPhoto, threshold: 3.15,
    });
    await readPhoto(emptyCase, "empty-suitcase-magnified");
  });

  await test.step("look up the zipper slider without moving the magnified photograph", async () => {
    await settledPhoto();
    const before = await surface.evaluate(el => getComputedStyle(el).transform);
    await activate(page.getByTestId("scene-word-index-toggle"));
    const index = page.getByTestId("scene-word-index");
    await index.getByRole("searchbox").fill("Zipper slider");
    await activate(index.getByRole("button", { name: "Zipper slider，拉链滑块，图中未标注", exact: true }));
    await expect(card.locator("strong")).toHaveText("Zipper slider");
    await expect(card.locator("p").first()).toHaveText("拉链滑块");
    await expect(card.getByText("相关词 · 图中未标注", { exact: true })).toBeVisible();
    expect(await paintedWordCount(page, "Zipper slider")).toBe(0);
    await settledPhoto();
    await expect(surface).toHaveCSS("transform", before);
    await shot("examination-zipper-slider-index");
    await activate(card.getByRole("button", { name: "关闭单词卡" }));
    await expect(card).toBeHidden();
  });

  await test.step("return through the hall and baggage claim to the airport", async () => {
    await zoomBack(page, isMobile, examination, hall, hallPhoto, emptyCase);
    await readPhoto(scalePlatform, "customs-scale-return");
    await checkMagnifiedObject(page, isMobile, testInfo, {
      object: "customs-green-floor-stripe", ...greenFloorStripe,
      scene: hall, asset: hallPhoto, destination: hall, destinationAsset: hallPhoto, threshold: 3.15,
    });
    await zoomBack(page, isMobile, hall, claim, claimPhoto, greenFloorStripe);
    await readPhoto(silverCase, "silver-suitcase-return");
    await activate(page.getByRole("button", { name: "← 返回上一层", exact: true }));
    await expect(app).toHaveAttribute("data-scene-id", "airport");
    await expect(app).toHaveAttribute("data-transition-state", "idle");
    await expect(image).toHaveAttribute("src", "/scenes/airport-terminal-premium-v1.jpg");
    await shot("airport-return");
  });
});
