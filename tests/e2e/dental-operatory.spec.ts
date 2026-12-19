import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { checkMagnifiedObject, openPhotographedRoute, photoReader, zoomBack } from "./photo-journey";

const reception = { id: "hospital-reception", photo: "/scenes/hospital-reception-v1.jpg" };
const operatory = { id: "dental-operatory", photo: "/scenes/dental-operatory-v1.jpg" };
const tray = { id: "dental-instrument-tray", photo: "/scenes/dental-instrument-tray-v1.jpg" };
const chair = { word: "dental chair", meaning: "牙椅", x: 514, y: 390 };
const mirror = { word: "mouth mirror", meaning: "口镜", x: 946, y: 188 };

test("explore the dental operatory and magnify the mouth mirror before returning to reception", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  const { enter, read, readIndex } = photoReader(page, isMobile, testInfo);

  await openPhotographedRoute(page, isMobile, [["hospital", "Hospital"]], "/scenes/hospital-atrium-premium-v1.jpg",
    "027bfd9596fe551b513c8cd68ebe487553c1d75f21609c7519b88296460116a8");
  await setMinimapExpanded(page, false, activate);
  const bilingual = page.getByTestId("meaning-toggle");
  if (await bilingual.getAttribute("aria-pressed") !== "true") await activate(bilingual);
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  await enter(reception, 123, 651);
  await enter(operatory, 927, 331);
  await read("dental-chairside-object", chair);
  await enter(tray, 1293, 513);
  const legend = viewer.getByTestId("scene-cue-legend");
  await expect(legend).toContainText("放大显示更多词");
  await expect(legend).not.toContainText("进入细节");

  await read("tray-object", mirror);
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "mouth-mirror", x: mirror.x, y: mirror.y, scene: tray.id, asset: tray.photo,
    destination: tray.id, destinationAsset: tray.photo, threshold: 3.4,
  });
  await read("tray-object-magnified", mirror);
  await readIndex("tray-index", "tooth sensitivity", "牙齿敏感");

  await zoomBack(page, isMobile, tray.id, operatory.id, operatory.photo);
  await read("returned-chairside-object", chair);
  await activate(page.getByRole("button", { name: "← 返回上一层", exact: true }));
  await expect(page.getByTestId("world-app")).toHaveAttribute("data-scene-id", reception.id);
  await expect(page.getByTestId("world-app")).toHaveAttribute("data-transition-state", "idle");
  await expect(viewer.locator("img.scene-art")).toHaveAttribute("src", reception.photo);
  await read("returned-reception-bell", { word: "service bell", meaning: "服务铃", x: 134, y: 664 });
});
