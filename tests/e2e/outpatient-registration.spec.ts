import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { checkMagnifiedObject, openPhotographedRoute, photoReader, zoomBack } from "./photo-journey";

const reception = { id: "hospital-reception", photo: "/scenes/hospital-reception-v1.jpg" };
const registration = { id: "outpatient-registration", photo: "/scenes/outpatient-registration-v1.jpg" };
const scannerWindow = { x: 886, y: 319, word: "scanner window", meaning: "扫描窗" };

test("patients check in and read their payment equipment before returning to reception", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const { enter, read, readIndex } = photoReader(page, isMobile, testInfo);

  await openPhotographedRoute(page, isMobile, [["hospital", "Hospital"]], "/scenes/hospital-atrium-premium-v1.jpg",
    "027bfd9596fe551b513c8cd68ebe487553c1d75f21609c7519b88296460116a8");
  await setMinimapExpanded(page, false, activate);
  const bilingual = page.getByTestId("meaning-toggle");
  if (await bilingual.getAttribute("aria-pressed") !== "true") await activate(bilingual);
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await enter(reception, 123, 651);
  await enter(registration, 860, 487);
  await read("scanner-window-arrival", scannerWindow);
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "scanner-window", x: scannerWindow.x, y: scannerWindow.y,
    scene: registration.id, asset: registration.photo, destination: registration.id, destinationAsset: registration.photo, threshold: 3.4,
  });
  await read("scanner-window-magnified", scannerWindow);
  await readIndex("itemized-bill-index", "itemized bill", "费用明细单");

  await activate(page.getByRole("button", { name: "情景会话", exact: true }));
  const conversation = page.getByRole("dialog", { name: "在这里怎么说" });
  await expect(conversation.getByRole("heading", { name: "门诊报到" })).toBeVisible();
  await expect(conversation.getByRole("heading", { name: "核对收费明细" })).toBeVisible();
  await expect(conversation.locator('p[lang="en"]')).toHaveCount(12);
  await expect(conversation.locator(".scene-conversation-translation")).toHaveCount(12);
  await activate(conversation.getByRole("button", { name: "关闭情景会话" }));
  await zoomBack(page, isMobile, registration.id, reception.id, reception.photo, scannerWindow);
  if (isMobile) {
    await page.setViewportSize({ width: 390, height: 844 });
    await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
    await expect(viewer.locator(".scene-surface")).toHaveAttribute("data-scene-scale", "1.000");
    const outlet = await read("returned-reception-paper-outlet", { word: "paper outlet", meaning: "出纸口", x: 844, y: 459 });
    expect(outlet.hitTarget, "the paper outlet is outside the registration entrance").toBeNull();
    await expect(page.getByTestId("world-app")).toHaveAttribute("data-scene-id", reception.id);
  }
  await read("returned-reception-bell", { word: "service bell", meaning: "服务铃", x: 134, y: 664 });
});
