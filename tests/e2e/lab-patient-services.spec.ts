import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { checkMagnifiedObject, openPhotographedRoute, photoReader, zoomBack } from "./photo-journey";

const reception = { id: "hospital-reception", photo: "/scenes/hospital-reception-v1.jpg" };
const hall = { id: "lab-patient-services", photo: "/scenes/lab-patient-services-v1.jpg" };
const kiosk = { id: "lab-report-kiosk", photo: "/scenes/lab-report-kiosk-v1.jpg" };
const belt = { word: "queue barrier belt", meaning: "排队隔离带", x: 563, y: 503 };
const reader = { word: "barcode reader window", meaning: "条码读取窗", x: 801, y: 332 };

test("patients collect a lab report and zoom back to the ticket dispenser", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(120_000);
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const { enter, read, readIndex } = photoReader(page, isMobile, testInfo);
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const checkDialogues = async (titles: string[]) => {
    await activate(page.getByRole("button", { name: "情景会话", exact: true }));
    const panel = page.getByRole("dialog", { name: "在这里怎么说" });
    for (const title of titles) await expect(panel.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(panel.locator('p[lang="en"]')).toHaveCount(12);
    await expect(panel.locator(".scene-conversation-translation")).toHaveCount(12);
    await activate(panel.getByRole("button", { name: "关闭情景会话" }));
  };

  await openPhotographedRoute(page, isMobile, [["hospital", "Hospital"]], "/scenes/hospital-atrium-premium-v1.jpg",
    "027bfd9596fe551b513c8cd68ebe487553c1d75f21609c7519b88296460116a8");
  await setMinimapExpanded(page, false, activate);
  const bilingual = page.getByTestId("meaning-toggle");
  if (await bilingual.getAttribute("aria-pressed") !== "true") await activate(bilingual);
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await enter(reception, 123, 651);
  await enter(hall, 647, 549);
  await read("queue-belt-arrival", belt);
  await checkDialogues(["取号候办", "询问取报告地点"]);
  await enter(kiosk, 1211, 633);
  await read("kiosk-detail-arrival", reader);
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "barcode-window", ...reader, scene: kiosk.id, asset: kiosk.photo,
    destination: kiosk.id, destinationAsset: kiosk.photo, threshold: 3.4,
  });
  await read("kiosk-detail-magnified", reader);
  await readIndex("results-pending-index", "results pending", "报告待出");
  await checkDialogues(["打印检验报告", "找不到报告"]);
  await zoomBack(page, isMobile, kiosk.id, hall.id, hall.photo, reader);
  await read("returned-queue-belt", belt);
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "queue-belt", ...belt, scene: hall.id, asset: hall.photo,
    destination: hall.id, destinationAsset: hall.photo, threshold: 3.4,
  });
  await zoomBack(page, isMobile, hall.id, reception.id, reception.photo, belt);
  await read("returned-service-bell", { word: "service bell", meaning: "服务铃", x: 134, y: 664 });
});
