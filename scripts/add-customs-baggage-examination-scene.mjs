import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { customsInspectionEntrance as parentPortal, customsInspectionEntranceDescription } from "./data/airport-arrivals-portals.mjs";

/**
 * Author the terminal customs baggage-examination scene in the coordinates
 * of its 1600x900 public photograph. Rows without a point are index entries.
 */

const projectRoot = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(projectRoot, "scripts/assets/customs-baggage-examination-v1.png");
const publicAsset = resolve(projectRoot, "public/scenes/customs-baggage-examination-premium-v1.jpg");
const scenePath = resolve(projectRoot, "public/data/scenes/customs-baggage-examination.json");
const parentPath = resolve(projectRoot, "public/data/scenes/airport-customs-hall.json");
const manifestPath = resolve(projectRoot, "public/data/scenes/manifest.json");

const WIDTH = 1_600;
const HEIGHT = 900;
const SOURCE_SHA256 = "3756ff420c338f76d80300a106b74309d18f76bc203bf8ea464a007e4636f1e2";
const PUBLIC_ASSET_SHA256 = "14415cb0597bdd93dcda2448a9c05b2aaf41e341a466a2f238ecdc0a9e611688";

const zones = [
  {
    id: "tool-bench",
    title: "Inspection tool bench",
    translation: "检查工具台",
    description: "Find the lamp above the pegboard, the gloves and flashlight on the bench, and the stool below.",
    x: 0,
    y: 78,
    width: 430,
    height: 500,
    targetScale: 3.15,
    labels: [
      ["gloves", "手套", 214, 307, 31, 7, "en-0e376c13c26b9a46"],
      ["lamp", "灯", 247, 132, 24, 12, "en-c98e85f249002f03"],
      ["swivel stool", "转凳", 218, 383, 40, 11],
      ["flashlight", "手电筒", 317, 259, 6, 38],
      ["Customs inspection workbench", "海关检查工作台", 363, 307, 37, 6],
      ["Perforated tool board", "多孔工具板", 141, 218, 58, 34],
      ["Gray parts tray", "灰色零件托盘", 108, 300, 46, 13],
      ["Bench tool cup", "工作台工具杯", 252, 279, 23, 21],
      ["Underbench storage tub", "工作台下储物箱", 305, 439, 66, 38],
      ["Task-lamp arm", "工作灯灯臂", 185, 123, 11, 2],
      ["Task-lamp pivot", "工作灯转轴", 140, 134, 5, 5],
      ["Parts-tray lip", "零件托盘边沿", 112, 287, 13, 2],
      ["Workbench front rail", "工作台前横梁", 181, 334, 20, 3],
      ["Workbench right support", "工作台右支撑", 393, 422, 5, 43],
      ["Upper tool drawer", "上层工具抽屉", 109, 375, 20, 4],
      ["Lower tool drawer", "下层工具抽屉", 91, 479, 38, 15],
      ["Upper drawer pull", "上层抽屉拉手", 80, 364, 22, 3],
      ["Lower drawer pull", "下层抽屉拉手", 92, 455, 18, 3],
      ["Tool-board peg", "工具板挂钩"],
      ["Articulated task lamp", "可调节工作灯"],
      ["Task-lamp shade", "工作灯灯罩"],
      ["Lamp base clamp", "灯座夹具"],
      ["Upright inspection tool", "竖放的检查工具"],
      ["Yellow-handled marker", "黄色笔杆记号笔"],
      ["Black work mat", "黑色工作垫"],
      ["Workbench left edge", "工作台左边缘"],
      ["Drawer cabinet body", "抽屉柜体"],
      ["Middle tool drawer", "中层工具抽屉"],
      ["Middle drawer pull", "中层抽屉拉手"],
    ],
  },
  {
    id: "scanner-conveyor",
    title: "Baggage X-ray conveyor",
    translation: "行李 X 光传送带",
    description: "Follow the black scanner curtain to the silver rollers. The separate platform scale stands to the left.",
    x: 390,
    y: 35,
    width: 638,
    height: 450,
    targetScale: 3.15,
    labels: [
      ["scale", "秤", 482, 451, 43, 11, "en-f469802a31447f90"],
      ["scanner", "扫描仪", 583, 195, 35, 44],
      ["roller", "滚筒", 866, 332, 21, 2, "en-f2475e0873148217"],
      ["Curtain-lined scanner tunnel", "带软帘的扫描通道", 754, 210, 40, 42],
      ["X-ray scanner gantry", "X 光扫描器机架", 714, 134, 39, 20],
      ["Upper scanner housing", "扫描器上部外壳", 698, 84, 76, 22],
      ["Baggage-unit tunnel curtain", "行李设备通道软帘", 675, 236, 15, 35],
      ["Lower curtain hem", "软帘下摆", 714, 279, 9, 3],
      ["Conveyor side guide", "传送带侧导向条", 926, 310, 10, 2],
      ["Scanner frame crosspiece", "扫描器框架横梁", 883, 362, 40, 11],
      ["Conveyor support leg", "传送带支腿", 976, 393, 4, 24],
      ["Opposite scanner pushbutton", "扫描器另一侧按钮", 858, 149, 6, 6],
      ["Operator display screen", "操作员显示屏", 909, 157, 24, 35],
      ["Scanner housing seam", "扫描器外壳接缝", 615, 208, 2, 35],
      ["Baggage examination X-ray unit", "行李检查 X 光设备"],
      ["Scanner side shell", "扫描器侧面外壳"],
      ["Tunnel-curtain fold", "通道软帘褶皱"],
      ["X-ray conveyor roller lane", "X 光传送滚筒通道"],
      ["Outfeed conveyor roller", "出口传送滚筒"],
      ["Scanner conveyor belt", "扫描器传送带"],
      ["Outfeed belt guard", "出口传送带护板"],
      ["Roller transition plate", "滚筒过渡板"],
      ["Scanner-side yellow button", "扫描器侧黄色按钮"],
      ["Baggage-kiosk display bezel", "行李操作台显示屏边框"],
      ["Display kiosk column", "显示器立柱"],
      ["Display kiosk floor base", "显示器落地底座"],
      ["Lower scanner plinth", "扫描器下底座"],
      ["Conveyor leg foot", "传送带支脚"],
    ],
  },
  {
    id: "open-case-table",
    title: "Open baggage and examination table",
    translation: "打开的行李与检查台",
    description: "Look inside the empty suitcase, then find its handle, the examination table and the storage on the shelf below.",
    x: 410,
    y: 300,
    width: 885,
    height: 600,
    targetScale: 3.15,
    labels: [
      ["empty suitcase", "空行李箱", 680, 407, 47, 26],
      ["work table", "工作台", 914, 586, 84, 36],
      ["luggage handle", "行李箱提手", 769, 500, 41, 4],
      ["Black equipment case", "黑色设备箱", 709, 791, 40, 24],
      ["Lid fabric lining", "箱盖织物内衬", 627, 380, 27, 19],
      ["Lining edge seam", "内衬边缘缝线", 721, 403, 2, 12],
      ["Case zipper track", "箱体拉链轨", 559, 378, 3, 10],
      ["Open-case sidewall", "打开箱体侧壁", 813, 488, 18, 10],
      ["Left swivel caster", "左侧万向脚轮", 576, 506, 10, 12],
      ["Right swivel caster", "右侧万向脚轮", 662, 526, 9, 14],
      ["Table front apron", "检查台前裙板", 825, 696, 32, 9],
      ["Left square-tube table leg", "左侧方管桌腿", 453, 656, 9, 41],
      ["Right square-tube table leg", "右侧方管桌腿", 1246, 804, 13, 45],
      ["Adjustable table glide", "可调桌脚垫", 455, 827, 10, 4],
      ["Workbench lower shelf", "工作台下层搁板", 995, 811, 47, 22],
      ["Under-table gray bin", "台下灰色储物箱", 551, 715, 37, 27],
      ["Equipment-case latch", "设备箱搭扣", 654, 779, 4, 10],
      ["Open carry-on case", "打开的随身行李箱"],
      ["Raised suitcase lid", "抬起的行李箱盖"],
      ["Zipper slider", "拉链滑块"],
      ["Molded case shell", "模压箱壳"],
      ["Front carry handle", "前侧提手"],
      ["Case-corner bumper", "箱角护块"],
      ["Left caster hub", "左侧脚轮轮毂"],
      ["Manual examination table", "人工检查台"],
      ["Stainless tabletop surface", "不锈钢台面"],
      ["Rolled tabletop edge", "卷边台面边缘"],
      ["Examination-table crossbar", "检查台横撑"],
    ],
  },
  {
    id: "closed-bag-table",
    title: "Closed baggage and tray table",
    translation: "封闭行李与托盘台",
    description: "Compare the closed blue suitcase with the empty tray on the steel table. Look for the suitcase wheels and the table frame.",
    x: 925,
    y: 329,
    width: 675,
    height: 510,
    targetScale: 3.15,
    labels: [
      ["wheeled suitcase", "带轮行李箱", 1193, 373, 35, 12],
      ["tray", "托盘", 1428, 443, 42, 11],
      ["wheels", "轮子", 1255, 398, 10, 12, "en-864a2a8463c9d595"],
      ["Carry-on top shell", "随身箱上部外壳", 1218, 356, 46, 5],
      ["Carry-on side panel", "随身箱侧面板", 1173, 408, 27, 8],
      ["Case zipper seam", "箱体拉链缝", 1187, 393, 12, 2],
      ["Right spinner wheel", "右侧万向轮", 1254, 431, 9, 12],
      ["Inspection-tub basin", "检查箱内盆", 1385, 383, 24, 6],
      ["Tub far rim", "储物箱后沿", 1444, 378, 9, 2],
      ["Secondary-table worktop", "第二检查台台面", 1039, 426, 43, 6],
      ["Right worktop edge", "右侧台面边缘", 1536, 486, 16, 3],
      ["Front table edge", "前侧桌沿", 1300, 496, 15, 3],
      ["Table lower stretcher", "桌腿下横档", 1493, 728, 14, 5],
      ["Table leg end cap", "桌腿端盖", 1380, 809, 10, 4],
      ["Right-side floor tile", "右侧地砖", 1518, 627, 35, 18],
      ["Navy roller carry-on", "海军蓝滚轮随身箱"],
      ["Zipper slider tab", "拉链滑片"],
      ["Side carry grip", "侧面提手"],
      ["Rear wheel housing", "后侧轮罩"],
      ["Left spinner wheel", "左侧万向轮"],
      ["Lower corner bumper", "下角护块"],
      ["Top-mounted case handle", "箱体顶部提手"],
      ["Empty gray inspection tub", "空灰色检查箱"],
      ["Tub front wall", "储物箱前壁"],
      ["Secondary examination table", "第二张检查台"],
      ["Near tubular table leg", "近侧管状桌腿"],
      ["Far tubular table leg", "远侧管状桌腿"],
      ["Floor-tile grout line", "地砖填缝线"],
    ],
  },
  {
    id: "staff-workstation",
    title: "Inspection staff workstation",
    translation: "检查工作人员操作台",
    description: "Find the desk phone next to the monitor, the compact keyboard, and the black office chair tucked beneath the desk.",
    x: 1134,
    y: 180,
    width: 304,
    height: 193,
    targetScale: 3.15,
    labels: [
      ["phone", "电话", 1395, 266, 9, 11, "en-45569da57f4b7bf4"],
      ["Adjustable desk chair", "可调节办公椅", 1244, 304, 39, 29],
      ["Blank staff monitor", "未显示内容的工作人员显示器", 1325, 223, 38, 22],
      ["Desk keyboard", "桌面键盘", 1307, 275, 23, 3],
      ["Baggage-inspection workstation", "行李检查工作站", 1197, 275, 14, 4],
      ["Monitor outer bezel", "显示器外框", 1369, 225, 2, 9],
      ["Monitor stand neck", "显示器支架颈部", 1328, 262, 7, 8],
      ["Telephone base keypad", "电话底座按键", 1402, 265, 3, 4],
      ["Staff desk worktop", "工作人员桌面", 1365, 283, 9, 3],
      ["Drawer pedestal", "抽屉柜", 1398, 343, 27, 17],
      ["Upper pedestal-drawer pull", "抽屉柜上层拉手", 1389, 304, 15, 2],
      ["Staff-chair armrest", "工作人员椅扶手", 1310, 307, 9, 3],
      ["Monitor display panel", "显示器面板"],
      ["Monitor stand base", "显示器支架底座"],
      ["Keyboard key field", "键盘按键区"],
      ["Workstation telephone", "工作站电话"],
      ["Telephone handset", "电话听筒"],
      ["Handset cradle", "听筒座"],
      ["Staff desk front panel", "工作人员桌前挡板"],
      ["Upper pedestal drawer", "抽屉柜上层抽屉"],
      ["Lower pedestal drawer", "抽屉柜下层抽屉"],
      ["Lower pedestal-drawer pull", "抽屉柜下层拉手"],
      ["Staff-chair backrest", "工作人员椅背"],
      ["Staff-chair seat", "工作人员椅座"],
      ["Chair gas-lift column", "椅子气压升降柱"],
      ["Five-star chair base", "五星椅脚"],
    ],
  },
  {
    id: "tray-storage-room",
    title: "Tray storage and room fittings",
    translation: "托盘储存与房间设施",
    description: "Find the trays stacked in the metal rack and the handle on the glass door behind the scanner.",
    x: 1007,
    y: 0,
    width: 593,
    height: 470,
    targetScale: 3.15,
    labels: [
      ["rack", "架子", 1448, 167, 4, 42, "en-8e9d1a8d5b1863f1"],
      ["Door pull handle", "门拉手", 1144, 213, 3, 18],
      ["stacked trays", "叠放的托盘", 1511, 262, 31, 14],
      ["Glazed room partition", "玻璃隔断", 1211, 134, 18, 39],
      ["Upper rack shelf", "储物架上层", 1519, 216, 39, 3],
      ["Lower rack shelf", "储物架下层", 1512, 362, 27, 3],
      ["Right rack upright", "储物架右立柱", 1574, 184, 4, 26],
      ["Tray stack upper rim", "托盘堆上沿", 1513, 130, 20, 2],
      ["Tray stack side edge", "托盘堆侧边", 1558, 179, 8, 12],
      ["Aluminum vertical stile", "铝制竖框", 1231, 106, 4, 34],
      ["Partition horizontal rail", "隔断横梁", 1394, 231, 14, 2],
      ["Overhead door closer", "顶部闭门器", 1092, 59, 18, 3],
      ["Door-frame header", "门框上横档", 1135, 39, 17, 3],
      ["Inspection-room wall panel", "检查室墙板", 1018, 134, 12, 22],
      ["Customs tray-storage rack", "海关托盘储物架"],
      ["Middle rack shelf", "储物架中层"],
      ["Left rack upright", "储物架左立柱"],
      ["Shelf support crossbar", "搁板支撑横梁"],
      ["Stacked gray inspection trays", "叠放的灰色检查托盘"],
      ["Top tray interior", "顶层托盘内部"],
      ["Lower tray stack", "下层托盘堆"],
      ["Rack base shelf", "储物架底层搁板"],
      ["Storage-rack foot", "储物架支脚"],
      ["Partition glass pane", "隔断玻璃板"],
      ["Inspection-room ceiling light panel", "检查室天花照明板"],
      ["Room recessed light", "房间嵌入式顶灯"],
      ["Partition doorway transition strip", "隔断门口地面过渡条"],
    ],
  },
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function slugify(value) {
  return value.toLocaleLowerCase("en-US").replace(/[^a-z]+/gu, "-").replace(/^-|-$/gu, "");
}

export function makeCustomsBaggageExaminationScene() {
  const labels = [];
  const relatedWords = [];
  const visualRegions = [];
  const detailZones = [];
  let priorityIndex = 0;

  for (const zone of zones) {
    const labelIds = [];
    for (const [word, translation, x, y, width, height, lexemeId] of zone.labels) {
      const idSuffix = slugify(word);
      const entry = { id: `customs-baggage-examination-${idSuffix}`, word, translation };
      if (x === undefined) {
        relatedWords.push(entry);
        continue;
      }
      if (x < zone.x || x > zone.x + zone.width || y < zone.y || y > zone.y + zone.height) {
        throw new Error(`${zone.id}/${word} anchor falls outside its focus zone`);
      }
      const region = {
        id: `customs-baggage-examination-region-${idSuffix}`,
        description: `Pixel-audited “${word}” in the ${zone.title} area of the final examination-room photograph`,
        kind: "part",
        x: x - Math.floor(width / 2),
        y: y - Math.floor(height / 2),
        width,
        height,
      };
      const localIndex = labelIds.length;
      labels.push({
        ...entry,
        x,
        y,
        priority: Number((1 + priorityIndex / 1000).toFixed(6)),
        minLevel: localIndex < 2 ? 0 : localIndex < 4 ? 1 : 2 + ((priorityIndex + 1) % 3),
        sourceVisualRegion: region.id,
        ...(lexemeId && { lexemeId }),
        semanticRealmId: "objects-technology",
      });
      visualRegions.push(region);
      labelIds.push(entry.id);
      priorityIndex += 1;
    }
    detailZones.push({
      id: `customs-baggage-examination-zone-${zone.id}`,
      title: zone.title,
      translation: zone.translation,
      description: zone.description,
      x: zone.x,
      y: zone.y,
      width: zone.width,
      height: zone.height,
      targetScale: zone.targetScale,
      labelIds,
    });
  }

  return {
    id: "customs-baggage-examination",
    title: "Customs baggage examination",
    translation: "海关行李检查",
    subtitle: "Explore an empty suitcase, the weighing scale, the scanner and the tray beside a closed bag",
    asset: "/scenes/customs-baggage-examination-premium-v1.jpg",
    width: WIDTH,
    height: HEIGHT,
    parentId: "airport-customs-hall",
    visualRegions,
    detailZones,
    anchorAudit: {
      status: "image-reviewed",
      policy: "visible-object-or-part-only",
      reviewedAsset: "/scenes/customs-baggage-examination-premium-v1.jpg",
      reviewedAssetSha256: PUBLIC_ASSET_SHA256,
      rationale: "Points and individual region sizes were reviewed on the finished photograph, including the gloves, scale, empty suitcase, wheeled suitcase and tray. All original bilingual entries remain available. Unseen parts, uncertain functions and alternate names for the same visible object are in the index.",
      previousLabelCount: labels.length + relatedWords.length,
      retainedLabelCount: labels.length,
      removedLabelCount: relatedWords.length,
      removedExamples: ["Black work mat", "Zipper slider", "Top-mounted case handle", "Top tray interior"],
    },
    labels,
    relatedWords,
    portals: [],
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
  if (sha256(source) !== SOURCE_SHA256) throw new Error("examination-room source bytes changed; rerun the pixel audit");
  const output = await sharp(source, { failOn: "error", sequentialRead: true })
    .resize({ width: WIDTH, height: HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: false, mozjpeg: true })
    .toBuffer();
  if (sha256(output) !== PUBLIC_ASSET_SHA256) throw new Error("examination-room JPEG is not reproducible");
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
  const wordSources = new Map();
  for (const label of [...scene.labels, ...scene.relatedWords]) {
    const word = label.word.toLocaleLowerCase("en-US");
    const sources = wordSources.get(word) ?? [];
    sources.push(label.id);
    wordSources.set(word, sources);
  }
  const duplicates = [...wordSources.entries()]
    .filter(([, sources]) => sources.length > 1)
    .map(([word, sources]) => `${word} (${sources.join(", ")})`);
  if (duplicates.length > 0) throw new Error(`scene contains repeated display words: ${duplicates.join("; ")}`);

  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const existingWords = new Set();
  for (const entry of manifest.scenes) {
    if (entry.id === scene.id) continue;
    const otherPath = resolve(projectRoot, "public/data/scenes", `${entry.id}.json`);
    let other;
    try {
      other = JSON.parse(await readFile(otherPath, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      continue;
    }
    for (const label of other.labels) existingWords.add(label.word.toLocaleLowerCase("en-US"));
  }
  const collisions = scene.labels.map(({ word }) => word.toLocaleLowerCase("en-US"))
    .filter((word) => existingWords.has(word));
  if (collisions.length > 0) throw new Error(`scene duplicates existing display words: ${collisions.join(", ")}`);
}

async function updateParent() {
  const parent = JSON.parse(await readFile(parentPath, "utf8"));
  const { x, y, width, height, sourceVisualRegion } = parentPortal;
  const region = { id: sourceVisualRegion, description: customsInspectionEntranceDescription, kind: "object", x, y, width, height };
  const portalIndex = parent.portals.findIndex(({ id }) => id === parentPortal.id);
  const regionIndex = parent.visualRegions.findIndex(({ id }) => id === sourceVisualRegion);
  if (portalIndex < 0) parent.portals.push(parentPortal);
  else parent.portals[portalIndex] = parentPortal;
  if (regionIndex < 0) parent.visualRegions.push(region);
  else parent.visualRegions[regionIndex] = region;
  return writeIfChanged(parentPath, parent);
}

async function updateManifest() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.scenes.some(({ id }) => id === parentPortal.childSceneId)) return false;
  const parentIndex = manifest.scenes.findIndex(({ id }) => id === "airport-customs-hall");
  if (parentIndex < 0) throw new Error("airport-customs-hall is missing from the scene manifest");
  manifest.scenes.splice(parentIndex + 1, 0, {
    id: parentPortal.childSceneId,
    title: "Customs baggage examination",
    parentId: "airport-customs-hall",
  });
  return writeIfChanged(manifestPath, manifest);
}

export async function buildCustomsBaggageExaminationScene() {
  const assetChanged = await ensureAsset();
  const scene = makeCustomsBaggageExaminationScene();
  await assertUniqueWords(scene);
  const sceneChanged = await writeIfChanged(scenePath, scene);
  const result = {
    assetChanged,
    sceneChanged,
    labels: scene.labels.length,
    relatedWords: scene.relatedWords.length,
    zones: scene.detailZones.length,
  };
  if (process.argv.includes("--integrate")) {
    result.parentChanged = await updateParent();
    result.manifestChanged = await updateManifest();
  }
  return result;
}

const isDirectInvocation = process.argv[1]
  && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isDirectInvocation) {
  buildCustomsBaggageExaminationScene()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(`add-customs-baggage-examination-scene: ${error.message}`);
      process.exitCode = 1;
    });
}
