import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { checkMagnifiedObject, magnify, openFromHome, photoReader, projectPhoto, zoomBack } from "./photo-journey";

const cafe = { id: "city-cafe", photo: "/scenes/city-cafe-premium-v2.jpg" };
const cabinet = { id: "cafe-pastry-case", photo: "/scenes/cafe-pastry-case-v1.jpg" };
const pastry = { word: "cinnamon roll", meaning: "肉桂卷", x: 679, y: 193 };

test("explore the cafe pastry case, order a pastry and return to the cafe photograph", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const { enter, read, readIndex } = photoReader(page, isMobile, testInfo);

  await openFromHome(page, isMobile, [["city-street", "City street"]]);
  await setMinimapExpanded(page, false, activate);
  const bilingual = page.getByTestId("meaning-toggle");
  if (await bilingual.getAttribute("aria-pressed") !== "true") await activate(bilingual);
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await enter(cafe, 865, 490);
  await enter(cabinet, 933, 402);
  await read("pastry-in-case", pastry);

  await activate(page.getByRole("button", { name: "情景会话", exact: true }));
  const practice = page.getByRole("dialog", { name: "在这里怎么说" });
  await expect(practice.getByText("分开打包", { exact: true })).toBeVisible();
  await expect(practice.locator('p[lang="en"]')).toHaveCount(12);
  await activate(practice.getByRole("button", { name: "关闭情景会话" }));

  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: pastry.word, x: pastry.x, y: pastry.y, scene: cabinet.id, asset: cabinet.photo,
    destination: cabinet.id, destinationAsset: cabinet.photo, threshold: 3.4,
  });
  await read("pastry-magnified", pastry);
  await readIndex("case-index", "takeaway order", "外带订单");
  await zoomBack(page, isMobile, cabinet.id, cafe.id, cafe.photo);
  await read("returned-cafe-object", { word: "croissant", meaning: "牛角面包", x: 795, y: 490 });
  await readIndex("cafe-index", "grinder burr", "研磨刀盘");

  const image = viewer.locator("img.scene-art");
  for (const food of [
    { word: "fruit tart", meaning: "水果挞", x: 913, y: 506 },
    { word: "cake slice", meaning: "蛋糕切块", x: 985, y: 513 },
    { word: "bread roll", meaning: "圆面包", x: 1062, y: 525 },
  ]) {
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    await (await image.elementHandle()).waitForElementState("stable");
    await read(`overview-${food.word.replaceAll(" ", "-")}`, food);
    await magnify(page, isMobile, await projectPhoto(image, food.x, food.y), 4);
    await expect.poll(async () => Number(await viewer.locator(".scene-surface").getAttribute("data-scene-scale")))
      .toBeGreaterThanOrEqual(3.4);
    await read(`magnified-${food.word.replaceAll(" ", "-")}`, food);
  }
});
