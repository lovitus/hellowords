import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

/**
 * Author the school-science-preparation-room scene from its reviewed
 * source raster. The default command writes only this scene JSON and verifies
 * both image tiers; school-campus integration stays on the main branch.
 */

const projectRoot = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(projectRoot, "scripts/assets/school-science-preparation-room-v1.png");
const publicAsset = resolve(projectRoot, "public/scenes/school-science-preparation-room-premium-v1.jpg");
const scenePath = resolve(projectRoot, "public/data/scenes/school-science-preparation-room.json");
const manifestPath = resolve(projectRoot, "public/data/scenes/manifest.json");
const parentPath = resolve(projectRoot, "public/data/scenes/school-campus.json");
const integrate = process.argv.includes("--integrate");

const SOURCE_WIDTH = 1_672;
const SOURCE_HEIGHT = 941;
const SCENE_WIDTH = 1_600;
const SCENE_HEIGHT = 900;
const SOURCE_SHA256 = "8422fe16b9891f6ec4b6c3e9d0c1739e842e39188379cb8d65c2e94ff8db5601";
const PUBLIC_ASSET_SHA256 = "d779047bc8c5bdfc3ffcd4d0a638d55d2abdcf50ff78d6a14c1c2f19c9a2131c";
const SCALE_X = SCENE_WIDTH / SOURCE_WIDTH;
const SCALE_Y = SCENE_HEIGHT / SOURCE_HEIGHT;

// Zone bounds use the archived source size. Label coordinates use the published JPEG.
// A two-field row preserves an index word that has no identifiable picture anchor.
const sourceZones = [
  {
    id: "bench-and-sink",
    title: "Preparation bench and sink",
    translation: "准备台与水槽",
    description: "Inspect the preparation bench, stainless sink, faucet, cabinets, drawers, refrigerator and counter edges.",
    x: 0,
    y: 350,
    width: 1_470,
    height: 591,
    targetScale: 2.55,
    labels: [
      ["Prep workbench", "准备实验台", 794, 808, 0],
      ["Prep countertop", "准备台面", 754, 672, 0],
      ["Prep stainless sink", "准备台不锈钢水槽", 1221, 755, 0],
      ["Prep sink basin", "准备台水槽盆", 1067, 710, 1],
      ["Prep faucet", "准备台水龙头", 1063, 463, 1],
      ["Prep faucet handle", "准备台水龙头把手", 1134, 595, 3],
      ["Prep drain", "准备台排水口"],
      ["Prep splashback", "准备台挡水板", 227, 422, 2],
      ["Science prep counter edge", "准备台面边缘", 767, 755, 2],
      ["Prep left cabinet", "准备台左柜", 78, 501, 0],
      ["Prep cabinet door", "准备台柜门", 106, 539, 2],
      ["Prep cabinet handle", "准备台柜门把手", 117, 522, 3],
      ["Prep drawer unit", "准备台抽屉柜", 721, 823, 0],
      ["Prep drawer front", "准备台抽屉面", 689, 785, 2],
      ["Prep drawer handle", "准备台抽屉拉手", 636, 798, 3],
      ["Prep underbench shelf", "准备台下层搁板", 367, 824, 0],
      ["Prep storage bin", "准备台储物箱", 409, 790, 1],
      ["Prep blue bin", "准备台蓝色箱", 372, 893, 1],
      ["Prep refrigerator", "准备台冰箱", 243, 762, 0],
      ["Prep refrigerator door", "准备台冰箱门", 161, 776, 2],
      ["Prep refrigerator handle", "准备台冰箱把手", 173, 686, 3],
      ["Prep bench corner", "准备台角", 1270, 853, 3],
      ["Prep bench side", "准备台侧面", 1354, 749, 1],
      ["Prep countertop seam", "准备台面接缝"],
      ["Prep sink drainer", "准备台沥水板", 862, 677, 2],
    ],
  },
  {
    id: "glassware-and-drying",
    title: "Glassware and drying rack",
    translation: "玻璃器皿与晾架",
    description: "Follow the drying rack, beakers, flasks, cylinders, tubes, funnels, droppers and glass bench tray.",
    x: 350,
    y: 350,
    width: 1_050,
    height: 400,
    targetScale: 2.55,
    labels: [
      ["Prep drying rack", "准备台玻璃器皿晾架", 1225, 605, 0],
      ["Glassware drying frame", "晾架框架", 1106, 443, 1],
      ["Glassware drying shelf", "晾架搁板"],
      ["Drying rack rail", "晾架横杆", 1222, 469, 3],
      ["Prep glass beaker", "准备台玻璃烧杯", 807, 505, 0],
      ["Prep tall beaker", "准备台高玻璃烧杯"],
      ["Prep Erlenmeyer flask", "准备台锥形瓶", 803, 612, 0],
      ["Prep volumetric flask", "准备台容量瓶", 559, 517, 1],
      ["Prep graduated cylinder", "准备台量筒", 630, 482, 0],
      ["Prep measuring cylinder", "准备台测量量筒"],
      ["Prep test-tube row", "准备台试管列", 645, 565, 0],
      ["Prep test tube", "准备台试管", 615, 579, 2],
      ["Prep test-tube rack", "准备台试管架", 665, 608, 0],
      ["Test-tube rack rail", "试管架横杆", 638, 577, 3],
      ["Prep funnel", "准备台漏斗", 797, 562, 0],
      ["Glass funnel stem", "玻璃漏斗管", 804, 597, 3],
      ["Prep dropper", "准备台滴管", 884, 487, 1],
      ["Glass dropper", "玻璃滴管"],
      ["Prep pipette", "准备台移液管"],
      ["Prep glass stirring rod", "玻璃搅拌棒", 990, 509, 2],
      ["Stirring-rod bundle", "搅拌棒束", 971, 543, 3],
      ["Prep glassware tray", "准备台器皿托盘", 715, 653, 0],
      ["Glassware tray divider", "器皿托盘隔板"],
      ["Drying glassware shelf", "玻璃器皿搁板"],
      ["Prep flask neck", "准备台烧瓶瓶颈", 486, 427, 4],
    ],
  },
  {
    id: "microscope-and-instruments",
    title: "Microscope and bench instruments",
    translation: "显微镜与台面仪器",
    description: "Inspect the microscope objectives, weighing pan, ceramic hot plate and metal clamp stand on the island.",
    x: 0,
    y: 350,
    width: 800,
    height: 450,
    targetScale: 2.6,
    labels: [
      ["Prep microscope", "准备台显微镜", 207, 455, 0],
      ["Prep microscope eyepiece", "显微镜目镜", 114, 391, 1],
      ["Prep microscope objective", "显微镜物镜", 158, 465, 2],
      ["Prep microscope nosepiece", "显微镜转换器", 178, 451, 2],
      ["Prep microscope stage", "显微镜载物台", 141, 491, 0],
      ["Prep stage clip", "载物台压片夹"],
      ["Prep focus knob", "调焦旋钮", 235, 516, 2],
      ["Prep microscope arm", "显微镜支臂", 228, 480, 1],
      ["Prep microscope base", "显微镜底座", 195, 573, 0],
      ["Microscope illuminator", "显微镜光源", 173, 542, 2],
      ["Digital balance", "电子天平", 375, 595, 0],
      ["Balance pan", "天平秤盘", 343, 565, 2],
      ["Prep balance display", "天平显示屏", 285, 592, 1],
      ["Balance housing", "天平外壳", 352, 603, 2],
      ["Prep hot plate", "加热板", 515, 604, 0],
      ["Hot-plate control knob", "加热板控制旋钮", 480, 612, 3],
      ["Hot-plate surface", "加热板表面", 490, 580, 1],
      ["Clamp stand", "夹具支架", 432, 535, 0],
      ["Stand rod", "支架立杆", 420, 430, 1],
      ["Bosshead clamp", "万向夹", 430, 399, 2],
      ["Utility clamp", "通用夹具", 404, 469, 2],
      ["Clamp base", "夹具底座", 411, 545, 0],
      ["Instrument power cable", "仪器电源线"],
      ["Bench instrument mat", "台面仪器垫"],
      ["Balance foot", "天平脚垫", 271, 610, 4],
    ],
  },
  {
    id: "storage-and-safety-wall",
    title: "Storage and safety wall",
    translation: "储藏与安全墙",
    description: "Explore the lockable cupboard, shelf bins, white coat, eyewash and overhead shower pull.",
    x: 500,
    y: 0,
    width: 1_172,
    height: 600,
    targetScale: 2.55,
    labels: [
      ["Chemical cabinet", "化学品柜", 950, 269, 0],
      ["Chemical cabinet door", "化学品柜门", 911, 253, 1],
      ["Cabinet lock", "化学品柜锁", 849, 420, 3],
      ["Chemical cabinet handle", "化学品柜把手", 1023, 387, 2],
      ["Prep upper storage shelf", "上层储物架", 623, 220, 0],
      ["Prep lower storage shelf", "下层储物架", 703, 348, 0],
      ["Prep glassware shelf", "器皿储物架", 704, 426, 1],
      ["Prep blue storage bin", "蓝色储物箱", 691, 202, 1],
      ["Prep green storage bin", "绿色储物箱", 643, 272, 1],
      ["Clear storage box", "透明储物盒", 693, 335, 0],
      ["Prep reagent bottle", "试剂瓶"],
      ["Prep reagent bottle cap", "试剂瓶盖"],
      ["Prep bottle shoulder", "试剂瓶肩"],
      ["Lab safety goggles", "护目镜"],
      ["Goggles lens", "护目镜镜片"],
      ["Nitrile gloves", "丁腈手套"],
      ["Lab coat", "实验服", 1511, 423, 0],
      ["Lab apron hook", "围裙挂钩", 1567, 231, 3],
      ["Fire blanket cabinet", "灭火毯柜"],
      ["Fire blanket latch", "灭火毯柜扣"],
      ["Prep eyewash station", "洗眼装置", 1393, 449, 0],
      ["Prep eyewash bowl", "洗眼盆", 1400, 408, 1],
      ["Eyewash spray head", "洗眼喷头", 1374, 382, 2],
      ["Safety shower pull", "安全淋浴拉环", 1335, 180, 2],
      ["Wall dispenser", "墙面分配器", 533, 298, 0],
    ],
  },
  {
    id: "utility-cart-and-cabinet",
    title: "Utility cart and waste bin",
    translation: "物资车与废物桶",
    description: "The open metal cart carries a blue tray beside a pale waste bin with a thick molded rim.",
    x: 1_390,
    y: 525,
    width: 282,
    height: 416,
    targetScale: 2.55,
    labels: [
      ["Mobile supply cart", "移动物资车", 1454, 614, 0],
      ["Cart top", "物资车顶板", 1509, 553, 1],
      ["Cart top tray", "物资车顶盘"],
      ["Cart upper drawer", "物资车上抽屉"],
      ["Cart middle drawer", "物资车中抽屉"],
      ["Cart lower drawer", "物资车下抽屉"],
      ["Science prep cart drawer handle", "科学准备车抽屉拉手"],
      ["Science prep cart side rail", "科学准备车侧护栏", 1458, 542, 3],
      ["Cart front caster", "物资车前脚轮", 1446, 696, 4],
      ["Cart rear caster", "物资车后脚轮"],
      ["Red waste bin", "红色废物桶"],
      ["Red bin lid", "红色废物桶盖"],
      ["White waste bin", "白色废物桶", 1413, 887, 0],
      ["Waste-bin rim", "废物桶边缘", 1449, 783, 2],
      ["Waste-bin liner", "废物桶内衬"],
      ["Utility sink counter", "物资水槽台面"],
      ["Utility sink faucet", "物资水槽龙头"],
      ["Science prep utility sink basin", "科学准备室物资水槽盆"],
      ["Utility sink drain", "物资水槽排水口"],
      ["Utility backsplash", "物资挡水板"],
      ["Lower utility cabinet", "物资下柜"],
      ["Utility cabinet door", "物资下柜门"],
      ["Utility cabinet handle", "物资下柜把手"],
      ["Science prep utility shelf", "科学准备室物资搁板", 1467, 673, 1],
      ["Utility supply tray", "物资托盘", 1536, 617, 2],
    ],
  },
  {
    id: "room-fittings-and-prep-supplies",
    title: "Room fittings and preparation supplies",
    translation: "房间设施与准备用品",
    description: "Find the glazed laboratory door, window frame, ceiling light, wall outlets and safety fittings.",
    x: 0,
    y: 0,
    width: 1_672,
    height: 941,
    targetScale: 2.4,
    labels: [
      ["Lab entry door", "实验室入口门", 376, 256, 0],
      ["Science room door window", "科学准备室门上窗", 336, 251, 1],
      ["Science room door handle", "科学准备室门把手", 325, 403, 3],
      ["Science room door closer", "科学准备室闭门器", 393, 162, 2],
      ["Science preparation window wall", "科学准备室窗墙", 106, 194, 0],
      ["Science preparation window frame", "科学准备室窗框", 190, 250, 2],
      ["Science preparation window sill", "科学准备室窗台", 88, 385, 1],
      ["Science preparation ceiling panel", "科学准备室顶板", 756, 35, 1],
      ["Science preparation ceiling light panel", "科学准备室顶灯面板", 592, 33, 0],
      ["Extraction grille", "排风格栅"],
      ["Ceiling air diffuser", "顶棚散流器"],
      ["Wall baseboard", "墙脚线", 1420, 644, 2],
      ["Lab floor tile", "实验室地砖"],
      ["Lab floor seam", "实验室地面接缝"],
      ["Science preparation glass partition", "科学准备室玻璃隔断"],
      ["Partition frame", "隔断框"],
      ["Science preparation wall outlet", "科学准备室墙面插座", 47, 430, 1],
      ["Science preparation outlet faceplate", "科学准备室插座面板", 60, 421, 3],
      ["Prep counter support leg", "准备台支腿"],
      ["Prep counter front panel", "准备台前面板", 882, 830, 1],
      ["Prep bench backsplash", "准备台后挡板"],
      ["Storage alcove lintel", "储藏壁龛门楣"],
      ["Storage alcove threshold", "储藏壁龛门槛"],
      ["Emergency wall box", "墙面应急箱", 1307, 291, 0],
      ["Wall-mounted rail", "墙面安装轨", 1505, 237, 2],
    ],
  },
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function slugify(word) {
  return word.toLocaleLowerCase("en-US").replace(/[^a-z]+/gu, "-").replace(/^-|-$/gu, "");
}

function scenePoint(value, axis) {
  return Number((value * (axis === "x" ? SCALE_X : SCALE_Y)).toFixed(6));
}

function sceneRectangle(rectangle) {
  return {
    x: scenePoint(rectangle.x, "x"),
    y: scenePoint(rectangle.y, "y"),
    width: scenePoint(rectangle.width, "x"),
    height: scenePoint(rectangle.height, "y"),
  };
}

function visualRegionFor(word, x, y, zoneTitle) {
  const size = 44;
  const left = Math.max(0, Math.min(SOURCE_WIDTH - size, x - size / 2));
  const top = Math.max(0, Math.min(SOURCE_HEIGHT - size, y - size / 2));
  return {
    id: `school-science-preparation-room-region-${slugify(word)}`,
    description: `Pixel-audited “${word}” inside the ${zoneTitle} crop of the school science preparation-room photograph`,
    kind: "part",
    ...sceneRectangle({ x: left, y: top, width: size, height: size }),
  };
}

function buildScene() {
  const labels = [];
  const relatedWords = [];
  const visualRegions = [];
  const detailZones = [];
  let priorityIndex = 0;
  for (const zone of sourceZones) {
    const labelIds = [];
    for (const [word, translation, x, y, minLevel] of zone.labels) {
      const id = `school-science-preparation-room-${slugify(word)}`;
      if (x === undefined) {
        relatedWords.push({ id, word, translation });
        continue;
      }
      const region = visualRegionFor(word, x / SCALE_X, y / SCALE_Y, zone.title);
      labels.push({
        id,
        word,
        translation,
        x,
        y,
        priority: Number((1 + priorityIndex / 1000).toFixed(6)),
        minLevel,
        sourceVisualRegion: region.id,
        semanticRealmId: "body-daily-life",
      });
      visualRegions.push(region);
      labelIds.push(id);
      priorityIndex += 1;
    }
    detailZones.push({
      id: `school-science-preparation-room-zone-${zone.id}`,
      title: zone.title,
      translation: zone.translation,
      description: zone.description,
      ...sceneRectangle(zone),
      targetScale: zone.targetScale,
      labelIds,
    });
  }
  return {
    id: "school-science-preparation-room",
    title: "School science preparation room",
    translation: "学校科学准备室",
    subtitle: "Bench, glassware, microscope, storage and safety equipment",
    asset: "/scenes/school-science-preparation-room-premium-v1.jpg",
    width: SCENE_WIDTH,
    height: SCENE_HEIGHT,
    parentId: "school-campus",
    visualRegions: [...visualRegions, {
      id: scienceLaboratoryEntrance.portal.sourceVisualRegion,
      description: scienceLaboratoryEntrance.description,
      kind: "object",
      x: scienceLaboratoryEntrance.portal.x,
      y: scienceLaboratoryEntrance.portal.y,
      width: scienceLaboratoryEntrance.portal.width,
      height: scienceLaboratoryEntrance.portal.height,
    }],
    detailZones,
    anchorAudit: {
      status: "image-reviewed",
      policy: "visible-object-or-part-only",
      reviewedAsset: "/scenes/school-science-preparation-room-premium-v1.jpg",
      reviewedAssetSha256: PUBLIC_ASSET_SHA256,
      rationale: `A visual model checked all 150 former labels on the published preparation-room photograph. The ${labels.length} visible anchors identify glassware, instruments, cabinets, safety equipment and the open utility cart. The other ${relatedWords.length} terms remain in the scene index. The wood-and-glass laboratory door remains the child entrance.`,
      previousLabelCount: labels.length + relatedWords.length + 8,
      retainedLabelCount: labels.length,
      removedLabelCount: relatedWords.length + 8,
      removedExamples: [
        "student identity",
        "experiment",
        "chemical reaction",
        "hazardous contents",
        "readable label",
        "measurement reading",
        "brand name",
        "hidden equipment function",
      ],
    },
    labels,
    portals: [scienceLaboratoryEntrance.portal],
    relatedWords,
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

async function ensureAsset() {
  const source = await readFile(sourceAsset);
  if (sha256(source) !== SOURCE_SHA256) throw new Error("science-preparation source bytes changed; rerun the pixel audit");
  const output = await sharp(source, { failOn: "error", sequentialRead: true })
    .resize({ width: SCENE_WIDTH, height: SCENE_HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: true, mozjpeg: true })
    .toBuffer();
  if (sha256(output) !== PUBLIC_ASSET_SHA256) throw new Error(`science-preparation JPEG is not reproducible; got ${sha256(output)}`);
  try {
    const current = await readFile(publicAsset);
    if (Buffer.compare(current, output) === 0) return false;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(publicAsset, output);
  return true;
}

async function assertUniqueWords(scene) {
  const localWords = new Set();
  for (const label of scene.labels) {
    const word = label.word.toLocaleLowerCase();
    if (localWords.has(word)) throw new Error(`school-science-preparation-room contains duplicate display word: ${word}`);
    localWords.add(word);
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const existingWords = new Set();
  for (const entry of manifest.scenes) {
    if (entry.id === scene.id) continue;
    const otherPath = resolve(projectRoot, "public/data/scenes", `${entry.id}.json`);
    let other;
    try {
      other = JSON.parse(await readFile(otherPath, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    for (const label of other.labels) existingWords.add(label.word.toLocaleLowerCase());
  }
  const duplicates = [...localWords].filter((word) => existingWords.has(word));
  if (duplicates.length > 0) throw new Error(`school-science-preparation-room term duplicates existing words: ${duplicates.join(", ")}`);
}

export const scienceLaboratoryEntrance = {
  parentId: "school-science-preparation-room", childId: "school-science-laboratory", title: "School science laboratory",
  portal: { id: "enter-school-science-laboratory", label: "Enter the science laboratory", translation: "进入学校科学实验室", childSceneId: "school-science-laboratory", sourceVisualRegion: "portal-school-science-laboratory", x: 285, y: 110, width: 155, height: 330, enterScale: 3.2 },
  description: "Complete glazed preparation-room doorway leading into the teaching laboratory",
};

const parentPortal = {
  id: "enter-school-science-preparation-room",
  label: "Enter the science preparation room",
  translation: "进入学校科学准备室",
  childSceneId: "school-science-preparation-room",
  sourceVisualRegion: "portal-school-science-preparation-room",
  x: 1_050,
  y: 545,
  width: 500,
  height: 220,
  enterScale: 3.4,
};

const parentRegion = {
  id: parentPortal.sourceVisualRegion,
  description: "Complete science preparation room visible in the lower-right school wing",
  kind: "object",
  x: parentPortal.x,
  y: parentPortal.y,
  width: parentPortal.width,
  height: parentPortal.height,
};

async function updateParent() {
  const parent = JSON.parse(await readFile(parentPath, "utf8"));
  const portalIndex = parent.portals.findIndex(({ id }) => id === parentPortal.id);
  if (portalIndex >= 0) parent.portals[portalIndex] = parentPortal;
  else parent.portals.push(parentPortal);
  const regionIndex = parent.visualRegions.findIndex(({ id }) => id === parentRegion.id);
  if (regionIndex >= 0) parent.visualRegions[regionIndex] = parentRegion;
  else parent.visualRegions.push(parentRegion);
  return writeIfChanged(parentPath, parent);
}

async function updateManifest() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (!manifest.scenes.some(({ id }) => id === "school-science-preparation-room")) {
    const infirmaryIndex = manifest.scenes.findIndex(({ id }) => id === "school-infirmary");
    const parentIndex = manifest.scenes.findIndex(({ id }) => id === "school-campus");
    if (parentIndex < 0) throw new Error("school-campus is missing from the scene manifest");
    manifest.scenes.splice(infirmaryIndex >= 0 ? infirmaryIndex + 1 : parentIndex + 1, 0, {
      id: "school-science-preparation-room",
      title: "School science preparation room",
      parentId: "school-campus",
    });
  }
  return writeIfChanged(manifestPath, manifest);
}

export async function buildSchoolSciencePreparationRoomScene() {
  const scene = buildScene();
  if (scene.labels.length + scene.relatedWords.length !== 150) {
    throw new Error("The preparation-room scene must retain all 150 vocabulary entries");
  }
  if (scene.detailZones.length !== 6) throw new Error(`science-preparation zone count ${scene.detailZones.length} is not 6`);
  await assertUniqueWords(scene);
  const result = {
    assetChanged: await ensureAsset(),
    sceneChanged: await writeIfChanged(scenePath, scene),
    labels: scene.labels.length,
    zones: scene.detailZones.length,
    parentId: scene.parentId,
  };
  if (integrate) {
    result.parentChanged = await updateParent();
    result.manifestChanged = await updateManifest();
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  buildSchoolSciencePreparationRoomScene()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(`add-school-science-preparation-room-scene: ${error.message}`);
      process.exitCode = 1;
    });
}
