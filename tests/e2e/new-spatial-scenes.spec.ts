import { setMinimapExpanded } from "./minimap";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";

const APP = '[data-testid="world-app"]';
const INTERACTION_LAYER = '[data-testid="scene-interaction-layer"]';
const HOTSPOT = '[data-testid="scene-hotspot"]';
const VIEWPORT = '[data-testid="world-viewport"]';
const AUTHORED_CUE = '[data-testid="scene-vocabulary-cue"][data-cue-source="authored-zone"]';
const DIALOG_NAME = "一万个词的分层探索世界";
const INDEPENDENT_WHEEL_GESTURE_GAP_MS = 240;
const projectRoot = process.cwd();

interface SceneFile {
  id: string;
  title: string;
  asset: string;
  labels: Array<{ id: string; x: number; y: number; minLevel?: number }>;
  portals: Array<{ x: number; y: number; width: number; height: number }>;
  detailZones?: Array<{ id: string; labelIds: string[] }>;
}

interface ManifestFile {
  scenes: Array<{ id: string }>;
}

interface NewSceneContract {
  target: string;
  path: string[];
  parent: string;
  asset: string;
  title: string;
  authoredZoneCount: number;
  eligibleAuthoredZoneCount: number;
  desktopMinimumWords: number;
  mobileMinimumWords: number;
  runOnMobile: boolean;
  terminal?: boolean;
}

interface ReturnTrace {
  loaderAppeared: boolean;
  settled: Array<{ from: string; to: string; cache: "warm" | "cold" }>;
}

function readScene(sceneId: string): SceneFile {
  return JSON.parse(
    readFileSync(resolve(projectRoot, `public/data/scenes/${sceneId}.json`), "utf8"),
  ) as SceneFile;
}

function contract(
  target: string,
  parent: string,
  path: string[],
  options: Pick<NewSceneContract, "desktopMinimumWords" | "mobileMinimumWords" | "runOnMobile" | "terminal">,
): NewSceneContract {
  const scene = readScene(target);
  const labelById = new Map(scene.labels.map((label) => [label.id, label]));
  const insidePortal = (label: SceneFile["labels"][number]) => scene.portals.some((portal) => (
    label.x >= portal.x
    && label.x <= portal.x + portal.width
    && label.y >= portal.y
    && label.y <= portal.y + portal.height
  ));
  const eligibleAuthoredZoneCount = (scene.detailZones ?? []).filter((zone) => (
    zone.labelIds.some((labelId) => {
      const label = labelById.get(labelId);
      return Boolean(label && (label.minLevel ?? 0) >= 2 && !insidePortal(label));
    })
  )).length;
  return {
    target,
    parent,
    path,
    asset: scene.asset,
    title: scene.title,
    authoredZoneCount: scene.detailZones?.length ?? 0,
    eligibleAuthoredZoneCount,
    ...options,
  };
}

const manifest = JSON.parse(
  readFileSync(resolve(projectRoot, "public/data/scenes/manifest.json"), "utf8"),
) as ManifestFile;
const manifestSceneIds = new Set(manifest.scenes.map(({ id }) => id));

const newSceneContracts: NewSceneContract[] = [
  contract("community-garden", "world-map", [], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-campus", "world-map", [], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("library-reading-room", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("primary-classroom", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-gymnasium-equipment", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-art-studio", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-music-room", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-infirmary", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-science-preparation-room", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-corridor", "school-campus", ["school-campus"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-science-laboratory", "school-science-preparation-room", ["school-campus", "school-science-preparation-room"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-dining-hall", "school-corridor", ["school-campus", "school-corridor"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-catering-kitchen", "school-dining-hall", ["school-campus", "school-corridor", "school-dining-hall"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("school-locker-bank", "school-corridor", ["school-campus", "school-corridor"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("hospital-inpatient-bedspace", "emergency-department", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("office-reception-lobby", "office-building", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("office-elevator-car", "office-reception-lobby", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
    "office-reception-lobby",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
    terminal: true,
  }),
  contract("office-break-room", "office-building", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  ...["office-refrigerator-interior", "office-coffee-station", "office-tea-station"].map(target => contract(target, "office-break-room", [
    "city-street", "transit-hub", "urban-services", "office-building", "office-break-room",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
    terminal: true,
  })),
  contract("airport-customs-hall", "baggage-claim", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "baggage-claim",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("customs-baggage-examination", "airport-customs-hall", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "baggage-claim",
    "airport-customs-hall",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("supermarket-grocery", "world-map", [], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("supermarket-backroom", "supermarket-grocery", ["supermarket-grocery"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("supermarket-checkout-station", "supermarket-grocery", ["supermarket-grocery"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("refrigerated-display-case", "supermarket-grocery", ["supermarket-grocery"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("supermarket-produce-department", "supermarket-grocery", ["supermarket-grocery"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("produce-weighing-station", "supermarket-produce-department", ["supermarket-grocery", "supermarket-produce-department"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("supermarket-walk-in-cooler", "supermarket-backroom", ["supermarket-grocery", "supermarket-backroom"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("service-core", "office-building", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("conference-room", "office-building", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("open-plan-workstation", "office-building", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("aircraft-galley-equipment", "aircraft-cabin", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "security-checkpoint",
    "boarding-gate",
    "passenger-boarding-bridge",
    "aircraft-cabin",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("carry-on-baggage-scanner", "security-checkpoint", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "security-checkpoint",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("desktop-workstation-equipment", "open-plan-workstation", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
    "open-plan-workstation",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("microscope-workstation", "pathology-lab", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "pathology-lab",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("histology-sectioning-workstation", "pathology-lab", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "pathology-lab",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
    terminal: true,
  }),
  contract("automated-dispensing-cabinet", "hospital-pharmacy", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "hospital-pharmacy",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("video-conferencing-console", "conference-room", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
    "conference-room",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("warehouse-loading-dock", "service-core", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
    "service-core",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("office-network-rack", "service-core", [
    "city-street",
    "transit-hub",
    "urban-services",
    "office-building",
    "service-core",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
    terminal: true,
  }),
  contract("greenhouse-interior", "community-garden", ["community-garden"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("tomato-plant", "greenhouse-interior", ["community-garden", "greenhouse-interior"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: false,
  }),
  contract("potting-workbench", "community-garden", ["community-garden"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: false,
  }),
  contract("city-cafe", "city-street", ["city-street"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("hotel-exterior", "city-street", ["city-street"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("hotel-lobby-rooms", "hotel-exterior", ["city-street", "hotel-exterior"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("radiology-suite", "hospital", ["city-street", "transit-hub", "urban-services", "hospital"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("emergency-department", "hospital", ["city-street", "transit-hub", "urban-services", "hospital"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("emergency-triage-reception", "emergency-department", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("emergency-assessment-bay", "emergency-triage-reception", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
    "emergency-triage-reception",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
    terminal: true,
  }),
  contract("operating-theatre", "emergency-department", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("post-anesthesia-care-unit", "operating-theatre", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
    "operating-theatre",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("intensive-care-unit", "emergency-department", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("bedside-monitor-station", "intensive-care-unit", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
    "intensive-care-unit",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("infusion-pump-rack", "bedside-monitor-station", [
    "city-street",
    "transit-hub",
    "urban-services",
    "hospital",
    "emergency-department",
    "intensive-care-unit",
    "bedside-monitor-station",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("baggage-claim", "airport", ["city-street", "transit-hub", "urban-services", "airport"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("check-in-counter", "airport", ["city-street", "transit-hub", "urban-services", "airport"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("baggage-drop-station", "check-in-counter", ["city-street", "transit-hub", "urban-services", "airport", "check-in-counter"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("airport-baggage-conveyor", "baggage-drop-station", ["city-street", "transit-hub", "urban-services", "airport", "check-in-counter", "baggage-drop-station"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("airport-conveyor-drive-unit", "airport-baggage-conveyor", ["city-street", "transit-hub", "urban-services", "airport", "check-in-counter", "baggage-drop-station", "airport-baggage-conveyor"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
    terminal: true,
  }),
  contract("security-checkpoint", "airport", ["city-street", "transit-hub", "urban-services", "airport"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("boarding-gate", "security-checkpoint", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "security-checkpoint",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("passenger-boarding-bridge", "boarding-gate", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "security-checkpoint",
    "boarding-gate",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("aircraft-cabin", "passenger-boarding-bridge", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "security-checkpoint",
    "boarding-gate",
    "passenger-boarding-bridge",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("aircraft-lavatory", "aircraft-cabin", [
    "city-street",
    "transit-hub",
    "urban-services",
    "airport",
    "security-checkpoint",
    "boarding-gate",
    "passenger-boarding-bridge",
    "aircraft-cabin",
  ], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: true,
  }),
  contract("dinosaur-hall", "science-museum", ["city-street", "science-museum"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: false,
  }),
  contract("bathroom", "apartment", ["apartment"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: false,
  }),
  contract("train-carriage", "railway-platform", ["city-street", "transit-hub", "railway-platform"], {
    desktopMinimumWords: 12,
    mobileMinimumWords: 7,
    runOnMobile: false,
  }),
];

for (const { target } of newSceneContracts) {
  if (!manifestSceneIds.has(target)) {
    throw new Error(`New spatial scene ${target} is missing from the runtime manifest`);
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function openWorld(page: Page): Promise<Locator> {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const app = page.locator(APP);
  await expect(app).toBeVisible();
  await expect(app).not.toHaveAttribute("data-scene-id", /^(?:|loading)$/);
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  await expect(page.locator(INTERACTION_LAYER)).toHaveAttribute("data-positioned", "true");
  return app;
}

async function enterScene(page: Page, app: Locator, target: string): Promise<void> {
  const portal = page.locator(`${HOTSPOT}[data-target-scene="${target}"]`);
  await expect(portal).toBeVisible();
  await portal.click();
  await expect(app).toHaveAttribute("data-scene-id", target);
  await expect(app).toHaveAttribute("data-scene-loading", "false");
  await expect(app).toHaveAttribute("data-transition-state", "idle");
  await expect(page.locator(INTERACTION_LAYER)).toHaveAttribute("data-positioned", "true");
}

async function wheelSceneAt(page: Page, point: { x: number; y: number }, deltaY: number): Promise<void> {
  await page.locator(VIEWPORT).dispatchEvent("wheel", {
    clientX: point.x,
    clientY: point.y,
    deltaY,
    deltaMode: 0,
    bubbles: true,
    cancelable: true,
  });
}

async function assertTerminalSceneDoesNotOpenSemanticWorld(
  page: Page,
  app: Locator,
  sceneId: string,
): Promise<void> {
  await expect(page.getByTestId("scene-minimap")).toHaveAttribute("data-terminal", "true");
  const surface = page.locator(".viewer-shell:not([data-phase]) .scene-surface");
  await expect(surface).toHaveAttribute("data-detail-scale", /\d/u);
  const detailScale = Number(await surface.getAttribute("data-detail-scale"));
  const bounds = await page.locator(VIEWPORT).boundingBox();
  expect(bounds).not.toBeNull();
  const point = { x: bounds!.x + bounds!.width / 2, y: bounds!.y + bounds!.height / 2 };
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(INDEPENDENT_WHEEL_GESTURE_GAP_MS);
  const requiredScale = detailScale - 0.021;
  await expect.poll(async () => {
    const scale = Number(await surface.getAttribute("data-scene-scale"));
    if (Number.isFinite(scale) && scale < requiredScale) await wheelSceneAt(page, point, -480);
    return Number(await surface.getAttribute("data-scene-scale"));
  }, { intervals: [45], timeout: 8_000 }).toBeGreaterThanOrEqual(requiredScale);

  const progress = page.getByTestId("scene-word-progress");
  await expect(progress).toHaveAttribute("data-next-plane", "spatial");
  const dialog = page.getByRole("dialog", { name: DIALOG_NAME });
  await expect(dialog).toHaveCount(0);
  await expect(app).toHaveAttribute("data-scene-id", sceneId);
  await expect(app).toHaveAttribute("data-semantic-transition-state", "idle");

  const beforeExtraZoom = Number(await surface.getAttribute("data-scene-scale"));
  for (let index = 0; index < 3; index += 1) await wheelSceneAt(page, point, -240);
  await expect.poll(async () => Number(await surface.getAttribute("data-scene-scale"))).toBeGreaterThan(beforeExtraZoom);
  await expect(dialog).toHaveCount(0);
  await expect(app).toHaveAttribute("data-scene-id", sceneId);
  await expect(progress).toHaveAttribute("data-next-plane", "spatial");
}

async function navigateToParent(
  page: Page,
  app: Locator,
  path: readonly string[],
): Promise<void> {
  for (const sceneId of path) await enterScene(page, app, sceneId);
}

async function readableWordCount(page: Page): Promise<number> {
  // Words are painted by the label canvas; its readable count is the number of
  // words actually drawn at full strength and hit-testable.
  return page.locator(".label-canvas").evaluate((canvas) => (
    Number((canvas as HTMLCanvasElement).dataset.readableCount ?? "0")
  ));
}

async function startReturnTrace(page: Page): Promise<void> {
  await page.evaluate(() => {
    const trace: ReturnTrace = { loaderAppeared: Boolean(document.querySelector(".loading-pill")), settled: [] };
    const observer = new MutationObserver((records) => {
      for (const node of records.flatMap((record) => [...record.addedNodes])) {
        if (
          node instanceof Element
          && (node.matches(".loading-pill") || node.querySelector(".loading-pill"))
        ) {
          trace.loaderAppeared = true;
        }
      }
    });
    const onSettled = (event: Event) => {
      const detail = (event as CustomEvent<ReturnTrace["settled"][number]>).detail;
      trace.settled.push({ from: detail.from, to: detail.to, cache: detail.cache });
    };
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener("world:scene-settled", onSettled);
    Reflect.set(window, "__newSpatialSceneReturnTrace", { trace, observer, onSettled });
  });
}

async function finishReturnTrace(page: Page): Promise<ReturnTrace> {
  await expect.poll(() => page.evaluate(() => (
    (Reflect.get(window, "__newSpatialSceneReturnTrace") as { trace: ReturnTrace })
      .trace.settled.length
  ))).toBeGreaterThan(0);
  return page.evaluate(() => {
    const probe = Reflect.get(window, "__newSpatialSceneReturnTrace") as {
      trace: ReturnTrace;
      observer: MutationObserver;
      onSettled: (event: Event) => void;
    };
    probe.observer.disconnect();
    window.removeEventListener("world:scene-settled", probe.onSettled);
    return probe.trace;
  });
}

for (const sceneContract of newSceneContracts) {
  test(`${sceneContract.parent} enters grounded ${sceneContract.target} and returns warm`, async ({
    page,
    request,
    isMobile,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "mobile-chromium" && !sceneContract.runOnMobile,
      "one new scene owns the focused mobile navigation contract",
    );

    const app = await openWorld(page);
    if (isMobile && (sceneContract.path[0] ?? sceneContract.target) === "school-campus") {
      // The phone's initial atlas crop leaves the photographed school gate offscreen.
      await setMinimapExpanded(page, true);
      const minimap = page.getByTestId("scene-minimap");
      await minimap.locator('[data-testid="scene-minimap-district"][data-district-id="school"]').tap();
      const schoolGate = minimap.locator('[data-testid="scene-minimap-zone"][data-zone-id="school-entry-classroom"]');
      const scale = Number(await schoolGate.getAttribute("data-target-scale"));
      await schoolGate.tap();
      await expect(page.locator(".scene-surface")).toHaveAttribute("data-scene-scale", scale.toFixed(3));
    }
    await navigateToParent(page, app, sceneContract.path);
    await expect(app).toHaveAttribute("data-scene-id", sceneContract.parent);

    const portal = page.locator(`${HOTSPOT}[data-target-scene="${sceneContract.target}"]`);
    await expect(portal).toBeVisible();
    await expect(portal).toHaveAttribute(
      "aria-label",
      new RegExp(`进入 ${escapeRegExp(sceneContract.title)}`),
    );

    await portal.click();
    await expect(app).toHaveAttribute("data-scene-id", sceneContract.target);
    await expect(app).toHaveAttribute("data-scene-loading", "false");
    await expect(app).toHaveAttribute("data-transition-state", "idle");
    const activeArt = page.locator(".viewer-shell:not([data-phase]) .scene-art");
    await expect(activeArt).toHaveAttribute(
      "src",
      sceneContract.asset,
    );
    await expect.poll(() => activeArt.evaluate((image) => (
      (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0
    ))).toBe(true);
    const assetResponse = await request.get(sceneContract.asset);
    expect(assetResponse.status()).toBe(200);

    const sceneResponse = await request.get(`/data/scenes/${sceneContract.target}.json`);
    expect(sceneResponse.status()).toBe(200);
    const scenePayload = await sceneResponse.json() as SceneFile;
    expect(scenePayload.detailZones?.length ?? 0).toBe(sceneContract.authoredZoneCount);
    expect(sceneContract.authoredZoneCount).toBeGreaterThanOrEqual(5);
    if (sceneContract.terminal) expect(scenePayload.portals).toHaveLength(0);
    const authoredCues = page.locator(AUTHORED_CUE);
    expect(sceneContract.eligibleAuthoredZoneCount).toBeGreaterThanOrEqual(4);
    // SceneViewport intentionally mounts at most eight navigation cues. Every
    // mounted cue must still map to a real eligible authored zone; larger
    // scenes retain their remaining zones in scene data for later zoom states.
    await expect.poll(() => authoredCues.count()).toBe(
      Math.min(8, sceneContract.eligibleAuthoredZoneCount),
    );
    const renderedZoneIds = await authoredCues.evaluateAll((cues) => cues.map((cue) => (
      (cue as HTMLElement).dataset.detailZoneId ?? ""
    )));
    const configuredZoneIds = new Set(
      (scenePayload.detailZones ?? []).map(({ id }) => id),
    );
    expect(new Set(renderedZoneIds).size).toBe(renderedZoneIds.length);
    expect(renderedZoneIds.every((zoneId) => configuredZoneIds.has(zoneId))).toBe(true);
    expect(renderedZoneIds.length).toBeLessThanOrEqual(sceneContract.authoredZoneCount);

    const minimumWords = testInfo.project.name === "mobile-chromium"
      ? sceneContract.mobileMinimumWords
      : sceneContract.desktopMinimumWords;
    await expect.poll(() => readableWordCount(page)).toBeGreaterThanOrEqual(minimumWords);
    if (sceneContract.terminal) {
      await assertTerminalSceneDoesNotOpenSemanticWorld(page, app, sceneContract.target);
    }

    await expect(app).toHaveAttribute("data-transition-cache", "idle");
    await startReturnTrace(page);
    await page.getByRole("button", { name: /返回上一层/ }).click();
    await expect(app).toHaveAttribute("data-scene-id", sceneContract.parent);
    await expect(app).toHaveAttribute("data-scene-loading", "false");
    const returnTrace = await finishReturnTrace(page);
    expect(returnTrace.loaderAppeared, "returning to the retained parent never mounts the cold loader").toBe(false);
    expect(returnTrace.settled.at(-1)).toMatchObject({
      from: sceneContract.target,
      to: sceneContract.parent,
      cache: "warm",
    });
  });
}
