import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { checkMagnifiedObject, openPhotographedRoute, photoReader, zoomBack } from "./photo-journey";

const counter = { id: "check-in-counter", photo: "/scenes/check-in-counter-premium-v1.jpg" };
const board = { id: "airport-flight-information", photo: "/scenes/airport-flight-information-v1.jpg" };
const notice = { word: "gate change notice", meaning: "登机口变更提示", x: 1135, y: 335 };

test("travelers read the departures board and return to their check-in counter", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(120_000);
  const activate = (button: Locator) => isMobile ? button.tap() : button.click();
  const { enter, read, readIndex } = photoReader(page, isMobile, testInfo);
  await openPhotographedRoute(page, isMobile, [["airport", "Airport"]], "/scenes/airport-terminal-premium-v1.jpg",
    "428e5f9dbcca0f19e8fcedc540a9715362bc55b9b2e51e31d39a4659133f31e1");
  await setMinimapExpanded(page, false, activate);
  const bilingual = page.getByTestId("meaning-toggle");
  if (await bilingual.getAttribute("aria-pressed") !== "true") await activate(bilingual);
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await enter(counter, 135, 450);
  await enter(board, 800, 107);
  await read("flight-status-arrival", notice);
  await activate(page.getByTestId("scene-word-index-toggle"));
  const index = page.getByTestId("scene-word-index");
  await index.getByRole("searchbox").fill("NX 308");
  await activate(index.getByRole("button", { name: "NX 308，NX 308 航班", exact: true }));
  const flight = page.getByRole("complementary", { name: "NX 308 word details", exact: true });
  await expect(flight.locator("strong")).toHaveText("NX 308");
  await activate(flight.getByRole("button", { name: "关闭单词卡" }));
  if (await index.isVisible()) await activate(index.getByTestId("scene-word-index-close"));
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "gate-change-notice", ...notice, scene: board.id, asset: board.photo,
    destination: board.id, destinationAsset: board.photo, threshold: 3.4,
  });
  await read("flight-status-magnified", notice);
  await readIndex("missed-announcement-index", "missed boarding announcement", "错过登机广播");
  await activate(page.getByRole("button", { name: "情景会话", exact: true }));
  const dialog = page.getByRole("dialog", { name: "在这里怎么说" });
  await expect(dialog.getByRole("heading", { name: "看懂出发航班屏" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "确认登机口变更" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "延误后改签转机航班" })).toBeVisible();
  await expect(dialog.locator('p[lang="en"]')).toHaveCount(18);
  await expect(dialog.locator(".scene-conversation-translation")).toHaveCount(18);
  await expect(dialog.getByText("Find NX 308, then read across that row. It shows gate C06.", { exact: true })).toBeVisible();
  await activate(dialog.getByRole("button", { name: "关闭情景会话" }));
  await zoomBack(page, isMobile, board.id, counter.id, counter.photo, notice);
  await read("returned-counter-word", { word: "blank information screen", meaning: "空白信息屏", x: 572, y: 90 });
  await read("returned-desk-monitor", { word: "desk monitor", meaning: "工作位显示器", x: 309, y: 309 });
  await enter({ id: "baggage-drop-station", photo: "/scenes/baggage-drop-station-premium-v1.jpg" }, 544, 468);
});
