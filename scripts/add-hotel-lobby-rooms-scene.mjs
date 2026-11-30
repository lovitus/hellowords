import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { hotelInteriorIndex, hotelInteriorZones } from "./data/hotel-lobby-rooms.mjs";

/**
 * Build two connected, pixel-audited hotel scenes from generated source
 * photographs. The exterior portal occupies the unused upper-floor portion
 * of the existing mixed-use brick facade; the cafe keeps its own lower-level
 * storefront portal.
 */

const projectRoot = resolve(import.meta.dirname, "..");
const sourceAssets = {
  exterior: resolve(projectRoot, "scripts/assets/hotel-exterior-v1.png"),
  rooms: resolve(projectRoot, "scripts/assets/hotel-lobby-rooms-v1.png"),
};
const publicAssets = {
  exterior: resolve(projectRoot, "public/scenes/hotel-exterior-premium-v1.jpg"),
  rooms: resolve(projectRoot, "public/scenes/hotel-lobby-rooms-premium-v1.jpg"),
};
const scenePaths = {
  exterior: resolve(projectRoot, "public/data/scenes/hotel-exterior.json"),
  rooms: resolve(projectRoot, "public/data/scenes/hotel-lobby-rooms.json"),
};
const cityStreetPath = resolve(projectRoot, "public/data/scenes/city-street.json");
const manifestPath = resolve(projectRoot, "public/data/scenes/manifest.json");

const WIDTH = 1_600;
const HEIGHT = 900;
const SOURCE_SHA256 = {
  exterior: "8cf87bfd956dca0ac1fc63dac3fa46bcaeaf277adc4a0d5a7e22f5cf9812170b",
  rooms: "36c413044f2b8f8ecf9899daa954549b02e43e2beeb58575f8ceeb4331449052",
};
const PUBLIC_ASSET_SHA256 = {
  exterior: "5d8658256347fe839abbca9c2d81f71a4dab5262b96c2c74a8b5547103707464",
  rooms: "7e3052ac5f4d31577fada2dd3d4bdeb863e467c8d3d8ae65243a2cd311225b49",
};

const hotelExteriorZones = [
  {
    id: "upper-facade",
    title: "Upper hotel facade",
    translation: "酒店上层立面",
    description: "Inspect windows, balcony rails, stone trim and the blank sign structure.",
    x: 350,
    y: 0,
    width: 900,
    height: 180,
    labels: [
      ["hotel facade", "酒店立面", 1_000, 100],
      ["stone facade", "石材立面", 1_180, 130],
      ["blank sign panel", "空白招牌面板", 550, 95],
      ["sign frame", "招牌框", 550, 95],
      ["upper window bay", "上层窗格", 900, 120],
      ["balcony railing", "阳台栏杆", 1_020, 160],
      ["balcony door", "阳台门", 900, 145],
      ["facade cornice", "立面檐口", 1_100, 65],
      ["pilaster capital", "壁柱柱头", 720, 80],
      ["rain gutter", "雨水槽", 1_180, 20],
      ["facade ledge", "立面挑台", 1_150, 175],
      ["window transom", "窗上横梁", 900, 175],
    ],
  },
  {
    id: "entrance-canopy",
    title: "Hotel entrance canopy",
    translation: "酒店入口雨棚",
    description: "Follow the canopy, glass vestibule, revolving door and visible lobby entrance.",
    x: 350,
    y: 180,
    width: 900,
    height: 420,
    labels: [
      ["canopy soffit", "雨棚底面", 700, 295],
      ["canopy edge", "雨棚边缘", 800, 265],
      ["revolving door", "旋转门", 930, 430],
      ["glass vestibule", "玻璃门厅", 850, 380],
      ["hotel entrance door", "酒店入口门", 780, 420],
      ["door pull", "门拉手", 815, 430],
      ["lobby chandelier", "大堂吊灯", 900, 315],
      ["lobby wall panel", "大堂墙面板", 860, 350],
      ["canopy downlight", "雨棚筒灯", 700, 305],
      ["hotel entry threshold", "酒店入口门槛", 920, 540],
      ["glass door rail", "玻璃门轨", 930, 450],
      ["revolving door frame", "旋转门框", 950, 430],
      ["vestibule mullion", "门厅竖框", 840, 380],
      ["lobby floor tile", "大堂地砖", 700, 500],
      ["chandelier chain", "吊灯链", 900, 280],
      ["front desk plinth", "前台底座", 730, 410],
      ["hotel key reader", "酒店钥匙读卡器", 780, 420],
      ["bell desk", "行李服务台", 760, 410],
      ["concierge desk", "礼宾台", 780, 410],
      ["guest entrance", "客用入口", 900, 430],
      ["door mat", "门垫", 920, 560],
    ],
  },
  {
    id: "east-facade",
    title: "East hotel facade",
    translation: "酒店东侧立面",
    description: "Study the stone panels, upper windows, balcony posts and plaque mount.",
    x: 1_250,
    y: 0,
    width: 350,
    height: 600,
    labels: [
      ["stone panel", "石材面板", 1_300, 250],
      ["stone seam", "石材接缝", 1_300, 300],
      ["entry column", "入口立柱", 1_270, 340],
      ["window bay", "窗格", 1_500, 150],
      ["window trim", "窗框饰条", 1_500, 115],
      ["balcony post", "阳台立柱", 1_320, 160],
      ["railing post", "栏杆立柱", 1_325, 160],
      ["balcony post cap", "阳台柱帽", 1_325, 145],
      ["stone trim", "石材饰条", 1_280, 115],
      ["stone coping", "压顶石", 1_300, 220],
      ["plaque frame", "牌匾框", 1_290, 430],
      ["plaque mount", "牌匾底座", 1_290, 440],
    ],
  },
  {
    id: "arrival-drive",
    title: "Hotel arrival drive",
    translation: "酒店落客车道",
    description: "Trace the drop-off lane, paving joints, bollards and curb details.",
    x: 350,
    y: 600,
    width: 900,
    height: 300,
    labels: [
      ["drop-off lane", "落客车道", 700, 700],
      ["loading curb", "装卸路缘", 600, 650],
      ["wheel stop", "车轮挡块", 450, 650],
      ["driveway paving", "车道铺装", 700, 750],
      ["curb ramp edge", "路缘坡道边", 450, 840],
      ["pavement joint", "铺面接缝", 600, 780],
      ["crosswalk stripe", "斑马线条", 380, 850],
      ["taxi curb", "出租车路缘", 600, 760],
      ["entry bollard", "入口防撞柱", 500, 620],
      ["driveway drain", "车道排水口", 400, 870],
      ["canopy shadow edge", "雨棚阴影边", 700, 620],
      ["driveway paver", "车道铺砖", 760, 820],
      ["curb stone joint", "路缘石接缝", 620, 820],
      ["arrival paving", "落客区铺面", 850, 720],
      ["drop-off stone", "落客区石材", 950, 680],
    ],
  },
  {
    id: "street-west",
    title: "West sidewalk arrival",
    translation: "西侧人行道入口",
    description: "Inspect the street lamp, planted tree pit and crossing-side curb.",
    x: 0,
    y: 0,
    width: 350,
    height: 900,
    labels: [
      ["street lamp", "街灯", 50, 480],
      ["pedestrian crossing edge", "人行横道边", 20, 830],
      ["tree pit", "树池", 120, 650],
      ["sidewalk curb", "人行道路缘", 300, 740],
      ["drop-off curb", "落客路缘", 340, 700],
    ],
  },
  {
    id: "landscape-east",
    title: "East planted frontage",
    translation: "东侧花箱前沿",
    description: "Follow the planted wall, shrub bed and flower planter at the facade edge.",
    x: 1_250,
    y: 600,
    width: 350,
    height: 300,
    labels: [
      ["planter wall", "花箱围墙", 1_450, 650],
      ["shrub bed", "灌木花坛", 1_450, 620],
      ["flower planter", "花卉花箱", 1_350, 620],
      ["planter border", "花箱边框", 1_470, 700],
    ],
  },
];

const hotelExteriorPortal = {
  id: "enter-hotel-lobby-rooms",
  label: "Enter the hotel lobby and rooms",
  translation: "进入酒店大堂与客房",
  childSceneId: "hotel-lobby-rooms",
  sourceVisualRegion: "portal-hotel-lobby-rooms",
  x: 760,
  y: 320,
  width: 400,
  height: 250,
  enterScale: 3.4,
};

const hotelExteriorPortalRegion = {
  id: hotelExteriorPortal.sourceVisualRegion,
  description: "Large unobstructed revolving-door and glass-vestibule entrance on the hotel exterior",
  kind: "object",
  x: hotelExteriorPortal.x,
  y: hotelExteriorPortal.y,
  width: hotelExteriorPortal.width,
  height: hotelExteriorPortal.height,
};

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function slug(value) {
  return value.replace(/[^a-z]+/gu, "-").replace(/^-|-$/gu, "");
}

function makeScene(id, title, translation, subtitle, zones, portal) {
  const labels = [];
  const visualRegions = [];
  const detailZones = [];
  let priority = 0;
  for (const zone of zones) {
    const labelIds = [];
    for (const [word, labelTranslation, x, y] of zone.labels) {
      const idSuffix = slug(word);
      const region = {
        id: `${id}-region-${idSuffix}`,
        description: `Pixel-audited “${word}” inside the ${zone.title} crop of the hotel photograph`,
        kind: "part",
        x: Math.min(WIDTH - 40, Math.max(0, x - 20)),
        y: Math.min(HEIGHT - 40, Math.max(0, y - 20)),
        width: 40,
        height: 40,
      };
      labels.push({
        id: `${id}-${idSuffix}`,
        word,
        translation: labelTranslation,
        x,
        y,
        priority: Number((1 + priority / 1000).toFixed(6)),
        minLevel: zone.labels.indexOf(zone.labels.find((row) => row[0] === word)) < 2
          ? 0
          : zone.labels.indexOf(zone.labels.find((row) => row[0] === word)) < 4
            ? 1
            : 2 + ((priority + 1) % 3),
        sourceVisualRegion: region.id,
      });
      visualRegions.push(region);
      labelIds.push(`${id}-${idSuffix}`);
      priority += 1;
    }
    detailZones.push({
      id: `${id}-zone-${zone.id}`,
      title: zone.title,
      translation: zone.translation,
      description: zone.description,
      x: zone.x,
      y: zone.y,
      width: zone.width,
      height: zone.height,
      targetScale: 3.15,
      labelIds,
    });
  }
  if (portal?.region) visualRegions.push(portal.region);
  return {
    id,
    title,
    translation,
    subtitle,
    asset: portal?.asset ?? "",
    width: WIDTH,
    height: HEIGHT,
    parentId: portal?.parentId,
    visualRegions,
    detailZones,
    anchorAudit: {
      status: "human-verified",
      policy: "visible-object-or-part-only",
      reviewedAsset: portal?.asset ?? "",
      reviewedAssetSha256: portal?.assetSha256,
      rationale: portal?.rationale,
      previousLabelCount: labels.length + 6,
      retainedLabelCount: labels.length,
      removedLabelCount: 6,
      removedExamples: portal?.removedExamples,
    },
    labels,
    portals: portal?.value ? [portal.value] : [],
  };
}

async function writeIfChanged(path, value) {
  const next = Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
  try {
    const current = await readFile(path);
    if (Buffer.compare(current, next) === 0) return false;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(path, next);
  return true;
}

async function ensureAsset(kind) {
  const source = await readFile(sourceAssets[kind]);
  if (sha256(source) !== SOURCE_SHA256[kind]) throw new Error(`${kind} hotel source bytes changed; rerun pixel audit`);
  const output = await sharp(source, { failOn: "error", sequentialRead: true })
    .resize({ width: WIDTH, height: HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: false, mozjpeg: true })
    .toBuffer();
  if (sha256(output) !== PUBLIC_ASSET_SHA256[kind]) throw new Error(`${kind} hotel JPEG is not reproducible`);
  try {
    const current = await readFile(publicAssets[kind]);
    if (Buffer.compare(current, output) === 0) return false;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(publicAssets[kind], output);
  return true;
}

async function buildScenes() {
  const exterior = makeScene(
    "hotel-exterior",
    "Hotel exterior",
    "酒店外立面",
    "Arrival canopy, entrance and city-side hotel details",
    hotelExteriorZones,
    {
      asset: "/scenes/hotel-exterior-premium-v1.jpg",
      assetSha256: PUBLIC_ASSET_SHA256.exterior,
      value: hotelExteriorPortal,
      region: hotelExteriorPortalRegion,
      parentId: "city-street",
      rationale: "The final 1600 by 900 hotel exterior photograph was inspected at source and output resolution. It retains 69 independently pointable facade, entrance, arrival, sidewalk and planted-frontage details; the upper-floor mixed-use brick building portal on city street is separate from the cafe storefront below. Text, brand identity, occupancy, traffic states and unsupported hotel operations were excluded.",
      removedExamples: ["hotel name", "room number", "taxi passenger", "check-in action", "building ownership", "service schedule"],
    },
  );
  const rooms = hotelRoomsScene();
  await writeIfChanged(scenePaths.exterior, exterior);
  await writeIfChanged(scenePaths.rooms, rooms);
  return { exterior, rooms };
}

export function hotelRoomsScene() {
  const entrance = {
    id: "enter-hotel-guest-room", childSceneId: "hotel-guest-room",
    label: "Enter the hotel guest room", translation: "进入酒店客房",
    sourceVisualRegion: "hotel-lobby-rooms-portal-blue-runner",
    x: 697, y: 670, width: 30, height: 22, enterScale: 3.4,
    portraitMarker: { x: 712, y: 681, scaleToObject: true },
  };
  const rooms = makeScene(
    "hotel-lobby-rooms",
    "Hotel lobby and rooms",
    "酒店大堂与客房",
    "Guest rooms, bathrooms, lobby services and housekeeping",
    hotelInteriorZones,
    {
      asset: "/scenes/hotel-lobby-rooms-premium-v1.jpg",
      assetSha256: PUBLIC_ASSET_SHA256.rooms,
      value: entrance,
      region: {
        id: entrance.sourceVisualRegion, kind: "part",
        description: "The blue-gray runner at the foot of the foreground bed.",
        x: entrance.x, y: entrance.y, width: entrance.width, height: entrance.height,
      },
      parentId: "hotel-exterior",
      rationale: "The reception desk, foreground guest bed and showers are separate in the unchanged overview. The new room entrance sits on the blue-gray runner; the tile and vanity points belong inside the tiled bathroom. Unseen fittings and names that duplicate the same object are searchable in the scene index.",
      removedExamples: ["conditioner bottle", "hairdryer", "toilet roll spring", "guest key packet"],
    },
  );
  rooms.relatedWords = hotelInteriorIndex.map(([word, translation]) => ({
    id: `${rooms.id}-${slug(word)}`, word, translation,
  }));
  rooms.anchorAudit.status = "image-reviewed";
  rooms.anchorAudit.removedLabelCount = rooms.relatedWords.length;
  rooms.anchorAudit.previousLabelCount = rooms.labels.length + rooms.relatedWords.length;
  rooms.portraitOverviewLabelIds = [
    "hotel reception desk", "guest bed", "vacuum cleaner", "hotel luggage trolley",
    "guest vanity", "elevator door panel", "guest room door", "open wardrobe",
  ].map(word => `${rooms.id}-${slug(word)}`);
  return rooms;
}

async function updateCityStreet() {
  const city = JSON.parse(await readFile(cityStreetPath, "utf8"));
  const cafe = city.portals.find((portal) => portal.id === "enter-city-cafe");
  if (!cafe) throw new Error("city-street cafe portal is required");
  Object.assign(cafe, {
    x: 740,
    y: 340,
    width: 250,
    height: 300,
  });
  const existingHotelIndex = city.portals.findIndex((portal) => portal.id === "enter-hotel-exterior");
  const hotelPortal = {
    id: "enter-hotel-exterior",
    label: "Enter the hotel exterior",
    translation: "进入酒店外立面",
    childSceneId: "hotel-exterior",
    sourceVisualRegion: "portal-hotel-exterior",
    x: 650,
    y: 155,
    width: 300,
    height: 180,
    enterScale: 3.4,
  };
  if (existingHotelIndex === -1) city.portals.push(hotelPortal);
  else city.portals[existingHotelIndex] = hotelPortal;
  const hotelRegion = {
    id: "portal-hotel-exterior",
    description: "Upper-floor windows and facade of the mixed-use brick building above the cafe storefront",
    kind: "object",
    x: 650,
    y: 155,
    width: 300,
    height: 180,
  };
  const existingRegionIndex = city.visualRegions.findIndex(({ id }) => id === hotelRegion.id);
  if (existingRegionIndex === -1) city.visualRegions.push(hotelRegion);
  else city.visualRegions[existingRegionIndex] = hotelRegion;
  return writeIfChanged(cityStreetPath, city);
}

async function updateManifest() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  for (const [id, title, parentId] of [
    ["hotel-exterior", "Hotel exterior", "city-street"],
    ["hotel-lobby-rooms", "Hotel lobby and rooms", "hotel-exterior"],
  ]) {
    const existing = manifest.scenes.find((entry) => entry.id === id);
    if (!existing) manifest.scenes.push({ id, title, parentId });
    else if (existing.title !== title || existing.parentId !== parentId) throw new Error(`${id} manifest entry has a different parent or title`);
  }
  return writeIfChanged(manifestPath, manifest);
}

export async function buildHotelScenes() {
  const exteriorAssetChanged = await ensureAsset("exterior");
  const roomsAssetChanged = await ensureAsset("rooms");
  const { exterior, rooms } = await buildScenes();
  const cityChanged = await updateCityStreet();
  const manifestChanged = await updateManifest();
  return {
    exteriorAssetChanged,
    roomsAssetChanged,
    cityChanged,
    manifestChanged,
    exteriorLabels: exterior.labels.length,
    roomsLabels: rooms.labels.length,
  };
}

const isDirectInvocation = process.argv[1]
  && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isDirectInvocation) {
  buildHotelScenes()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(`add-hotel-lobby-rooms-scene: ${error.message}`);
      process.exitCode = 1;
    });
}
