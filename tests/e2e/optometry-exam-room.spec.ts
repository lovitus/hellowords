import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { checkMagnifiedObject, openPhotographedRoute, photoReader, zoomBack } from "./photo-journey";

const hospital = { id: "hospital", photo: "/scenes/hospital-atrium-premium-v1.jpg" };
const reception = { id: "hospital-reception", photo: "/scenes/hospital-reception-v1.jpg" };
const optometry = { id: "optometry-exam-room", photo: "/scenes/optometry-exam-room-v1.jpg" };
const occluder = { word: "eye occluder", meaning: "遮眼板", x: 1237, y: 666 };

test("patients open the optometry exam room from reception and read the exam equipment before returning", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const app = page.getByTestId("world-app");
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const image = viewer.locator("img.scene-art");
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const { enter, read, readIndex } = photoReader(page, isMobile, testInfo);

  await openPhotographedRoute(page, isMobile, [["hospital", "Hospital"]], hospital.photo,
    "027bfd9596fe551b513c8cd68ebe487553c1d75f21609c7519b88296460116a8");
  await setMinimapExpanded(page, false, activate);
  const bilingual = page.getByTestId("meaning-toggle");
  if (await bilingual.getAttribute("aria-pressed") !== "true") await activate(bilingual);
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await enter(reception, 123, 651);
  // Upper menu row on the patient-facing touchscreen, left of the existing touchscreen word dot.
  await enter(optometry, 1114, 336);

  await read("optometry-occluder-arrival", occluder);
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "optometry-occluder", x: occluder.x, y: occluder.y,
    scene: optometry.id, asset: optometry.photo, destination: optometry.id, destinationAsset: optometry.photo, threshold: 3.4,
  });
  await read("optometry-occluder-magnified", occluder);

  await readIndex("optometry-myopia-index", "myopia", "近视");

  await zoomBack(page, isMobile, optometry.id, reception.id, reception.photo);
  await read("returned-reception-bell", { word: "service bell", meaning: "服务铃", x: 134, y: 664 });
  await activate(page.getByRole("button", { name: "← 返回上一层", exact: true }));
  await expect(app).toHaveAttribute("data-scene-id", hospital.id);
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(image).toHaveAttribute("src", hospital.photo);
  await read("returned-hospital-counter", { word: "reception desk", meaning: "接待台", x: 81, y: 614 });
});
