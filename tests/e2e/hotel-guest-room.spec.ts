import { setMinimapExpanded } from "./minimap";
import { expect, test, type Locator } from "@playwright/test";
import { checkMagnifiedObject, openFromHome, photoReader, zoomBack } from "./photo-journey";

const lobby = { id: "hotel-lobby-rooms", photo: "/scenes/hotel-lobby-rooms-premium-v1.jpg" };
const room = { id: "hotel-guest-room", photo: "/scenes/hotel-guest-room-v1.jpg" };
const bath = { id: "hotel-guest-bathroom", photo: "/scenes/hotel-guest-bathroom-v1.jpg" };
const runner = { word: "bed runner", meaning: "床尾巾", x: 677, y: 678 };
const basin = { word: "washbasin", meaning: "洗面盆", x: 1000, y: 505 };

test("explore the hotel guest room and bathroom and return to the photographed reception desk", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  await openFromHome(page, isMobile, [["city-street", "City street"], ["hotel-exterior", "Hotel exterior"]]);
  const activate = (control: Locator) => isMobile ? control.tap() : control.click();
  await setMinimapExpanded(page, false, activate);
  const toggle = page.getByTestId("meaning-toggle");
  if (await toggle.getAttribute("aria-pressed") !== "true") await activate(toggle);
  const viewer = page.locator(".viewer-shell:not([data-phase])");
  await activate(viewer.getByRole("button", { name: "Fit scene", exact: true }));
  const { enter, read, readIndex } = photoReader(page, isMobile, testInfo);
  await enter(lobby, 960, 445);
  await enter(room, 712, 681);
  await read("guest-room-runner", runner);
  await enter(bath, 1317, 508);
  await read("bathroom-basin", basin);
  await checkMagnifiedObject(page, isMobile, testInfo, {
    object: "washbasin", x: basin.x, y: basin.y, scene: bath.id, asset: bath.photo,
    destination: bath.id, destinationAsset: bath.photo, threshold: 3.4,
  });
  await read("bathroom-basin-magnified", basin);
  await readIndex("bathroom-service", "housekeeping", "客房清洁服务");
  await zoomBack(page, isMobile, bath.id, room.id, room.photo);
  await read("returned-bed-runner", runner);
  await activate(page.getByRole("button", { name: "← 返回上一层", exact: true }));
  await expect(page.getByTestId("world-app")).toHaveAttribute("data-scene-id", lobby.id);
  await expect(page.getByTestId("world-app")).toHaveAttribute("data-transition-state", "idle");
  await expect(viewer.locator("img.scene-art")).toHaveAttribute("src", lobby.photo);
  await read("returned-hotel-desk", { word: "hotel reception desk", meaning: "酒店前台", x: 351, y: 298 });
});
