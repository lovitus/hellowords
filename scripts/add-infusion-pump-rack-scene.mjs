import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

/**
 * Author the infusion-pump-rack terminal scene from its reviewed source
 * raster. The default command writes only this scene JSON and verifies both
 * image tiers; bedside-monitor-station integration stays on the main branch.
 */

const projectRoot = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(projectRoot, "scripts/assets/infusion-pump-rack-v1.png");
const publicAsset = resolve(projectRoot, "public/scenes/infusion-pump-rack-premium-v1.jpg");
const scenePath = resolve(projectRoot, "public/data/scenes/infusion-pump-rack.json");
const parentPath = resolve(projectRoot, "public/data/scenes/bedside-monitor-station.json");
const manifestPath = resolve(projectRoot, "public/data/scenes/manifest.json");
const integrate = process.argv.includes("--integrate");

const SCENE_WIDTH = 1_600;
const SCENE_HEIGHT = 900;
const SOURCE_SHA256 = "58e10b6cf62ecfd358804fb61d0f96be73f3e74e69a376e73e77e46834847f80";
const PUBLIC_ASSET_SHA256 = "5396395e45e4a1721f5bfa949e68bd9d3289d59cbb87941deae54e5b408ec724";

// Points and zone bounds are pixels on the published 1600 × 900 photograph.
// Rows without a point remain searchable in this scene.
const sourceZones = [
  {
    id: "upper-pump-modules",
    title: "Upper pump modules",
    translation: "上层输液泵模块",
    description: "Inspect the four upper pumps, their separate screens and buttons, and the rails supporting them.",
    x: 590,
    y: 0,
    width: 320,
    height: 462,
    targetScale: 2.65,
    labels: [
      ["Pump rack upper frame", "泵架上部框架", 804, 24, 0],
      ["Top infusion pump", "顶部输液泵", 822, 67, 0],
      ["Top pump blank display", "顶部泵空白显示屏", 727, 80, 1],
      ["Top pump display bezel", "顶部泵显示屏边框", 680, 89, 2],
      ["Top pump control-button cluster", "顶部泵控制按钮组", 780, 74, 3],
      ["Top pump access door", "顶部泵门"],
      ["Second infusion pump", "第二层输液泵", 809, 213, 0],
      ["Second pump blank display", "第二层泵空白显示屏", 715, 195, 1],
      ["Second pump display bezel", "第二层泵显示屏边框", 699, 229, 2],
      ["Second pump control-button cluster", "第二层泵控制按钮组", 770, 200, 3],
      ["Second pump access door", "第二层泵门"],
      ["Third infusion pump", "第三层输液泵", 813, 303, 0],
      ["Third pump blank display", "第三层泵空白显示屏", 729, 310, 1],
      ["Third pump display bezel", "第三层泵显示屏边框", 703, 338, 2],
      ["Third pump control-button cluster", "第三层泵控制按钮组", 774, 309, 3],
      ["Third pump access door", "第三层泵门"],
      ["Fourth infusion pump", "第四层输液泵", 820, 420, 0],
      ["Fourth pump blank display", "第四层泵空白显示屏", 718, 401, 1],
      ["Fourth pump display bezel", "第四层泵显示屏边框", 698, 377, 2],
      ["Fourth pump control-button cluster", "第四层泵控制按钮组", 765, 403, 3],
      ["Fourth pump access door", "第四层泵门"],
      ["Pump carrier rail", "输液泵承载轨", 830, 263, 1],
      ["Pump-rack vertical rail", "输液泵架竖轨", 628, 151, 2],
      ["Pump-rack horizontal crossbar", "输液泵架横杆", 661, 354, 2],
      ["Pump mounting clamp", "输液泵安装夹", 625, 209, 3],
    ],
  },
  {
    id: "lower-pump-and-carrier",
    title: "Lower pump and carrier",
    translation: "下层输液泵与底架",
    description: "Look below the fourth pump for the syringe cradle, power leads, carrier plates and wheeled rack base.",
    x: 548,
    y: 450,
    width: 402,
    height: 450,
    targetScale: 2.6,
    labels: [
      ["Fifth pump module", "第五层泵模块", 814, 537, 0],
      ["Fifth pump display", "第五层泵显示屏", 721, 510, 1],
      ["Fifth pump display bezel", "第五层泵显示屏边框", 703, 541, 2],
      ["Fifth pump button cluster", "第五层泵按钮组", 768, 516, 3],
      ["Fifth pump access door", "第五层泵门"],
      ["Syringe pump barrel cradle", "注射泵针筒托架", 799, 657, 0],
      ["Syringe pump barrel roller", "注射泵针筒滚轮"],
      ["Syringe pump front rail", "注射泵前护条"],
      ["Sixth pump module", "第六层泵模块", 651, 619, 0],
      ["Sixth pump display", "第六层泵显示屏", 732, 603, 1],
      ["Sixth pump display bezel", "第六层泵显示屏边框", 740, 621, 2],
      ["Sixth pump button cluster", "第六层泵按钮组"],
      ["Sixth pump access door", "第六层泵门"],
      ["Lower pump carrier plate", "下层泵承载板", 784, 796, 1],
      ["Lower rack vertical rail", "下层泵架竖轨", 629, 694, 2],
      ["Lower rack crossbar", "下层泵架横杆", 643, 658, 2],
      ["Rack base left caster", "泵架底座左脚轮", 585, 876, 4],
      ["Rack base right caster", "泵架底座右脚轮", 921, 838, 4],
      ["Rack base platform", "泵架底座平台", 734, 823, 0],
      ["Rack base front edge", "泵架底座前沿", 751, 855, 2],
      ["Rack base side brace", "泵架底座侧撑"],
      ["Pump power socket", "输液泵电源插口"],
      ["Pump power cable", "输液泵电源线", 881, 479, 2],
      ["Lower pump cable loop", "下层泵线缆环", 887, 713, 3],
      ["Lower pump rack clamp", "下层泵架夹具", 625, 613, 3],
    ],
  },
  {
    id: "carrier-and-tubing",
    title: "Carrier and tubing support",
    translation: "承载杆与管路支撑",
    description: "Follow the chrome carrier pole from its hanging hook down to its casters, beside the clear shelves and pump leads.",
    x: 825,
    y: 20,
    width: 398,
    height: 880,
    targetScale: 2.55,
    labels: [
      ["Auxiliary carrier pole", "辅助承载杆", 1086, 305, 0],
      ["Carrier pole hook", "承载杆挂钩", 1157, 66, 2],
      ["Carrier pole clamp", "承载杆夹具", 1089, 361, 2],
      ["Top clear supply shelf", "顶部透明物资架", 925, 168, 0],
      ["Middle clear supply shelf", "中部透明物资架", 977, 450, 0],
      ["Lower clear supply shelf", "下部透明物资架", 916, 592, 0],
      ["Bottom clear supply shelf", "底部透明物资架", 974, 743, 0],
      ["Top shelf support collar", "顶部搁板支环", 947, 173, 3],
      ["Middle shelf support collar", "中部搁板支环", 946, 452, 3],
      ["Lower shelf support collar", "下部搁板支环", 946, 599, 3],
      ["Carrier pole base", "承载杆底座", 1080, 815, 0],
      ["Carrier base caster left", "承载底座左脚轮", 959, 880, 4],
      ["Carrier base caster right", "承载底座右脚轮", 1196, 880, 4],
      ["Pump tubing guide", "输液泵管路导向"],
      ["Clear infusion tube", "透明输液管"],
      ["Black power cable bundle", "黑色电源线束", 895, 339, 1],
      ["Power lead connector", "电源线连接头", 850, 206, 3],
      ["Cable hook", "线缆挂钩"],
      ["Tube support clip", "管路支撑夹"],
      ["Airway tube hanger", "气道管挂架"],
      ["Service pole crossbar", "服务杆横杆", 1120, 57, 1],
      ["Service pole clamp knob", "服务杆夹具旋钮", 1072, 356, 4],
      ["Tube guide ring", "管路导向环"],
      ["Cable tray loop", "线缆托环"],
      ["Carrier base front brace", "承载底座前撑"],
    ],
  },
  {
    id: "headwall-and-bedside",
    title: "Headwall and bedside bay",
    translation: "床头墙与床旁区",
    description: "Inspect the wall rails, colored outlets, monitor, bed controls and privacy curtain. A drawer cart stands behind the bed.",
    x: 0,
    y: 47,
    width: 600,
    height: 853,
    targetScale: 2.55,
    labels: [
      ["Monitor station headwall panel", "监护台床头墙面板", 214, 322, 0],
      ["Upper wall service rail", "上层墙面服务轨", 154, 159, 1],
      ["Lower wall service rail", "下层墙面服务轨", 123, 256, 1],
      ["Headwall oxygen outlet", "床头墙氧气接口"],
      ["Headwall green gas outlet", "床头墙绿色气体接口", 71, 190, 2],
      ["Headwall yellow gas outlet", "床头墙黄色气体接口", 168, 196, 2],
      ["Headwall red outlet", "床头墙红色接口", 443, 218, 2],
      ["Headwall electrical socket row", "床头墙电源插座列", 101, 301, 0],
      ["Headwall left socket faceplate", "床头墙左插座面板", 79, 282, 3],
      ["Headwall center socket faceplate", "床头墙中插座面板", 148, 308, 3],
      ["Headwall right socket faceplate", "床头墙右插座面板", 198, 310, 3],
      ["Bedside small monitor", "床旁小监视器", 438, 126, 0],
      ["Bedside small blank screen", "床旁小空白屏幕", 354, 163, 1],
      ["Bedside small monitor bezel", "床旁小监视器边框", 310, 153, 2],
      ["Bedside monitor handle", "床旁监视器把手", 384, 259, 3],
      ["Bedside monitor support arm", "床旁监视器支臂", 303, 76, 1],
      ["Bedside monitor cable", "床旁监视器线缆"],
      ["Pump rack bedside bed headboard", "泵架旁病床头板", 441, 521, 0],
      ["Pump rack bedside bed mattress", "泵架旁病床床垫", 100, 509, 1],
      ["Monitor station bed side rail", "监护台病床护栏", 349, 588, 2],
      ["Pump rack bedside bed control handset", "泵架旁病床控制器", 202, 540, 0],
      ["Handset button panel", "控制器按钮面板", 244, 540, 3],
      ["Bed handset coiled cable", "病床控制器螺旋线", 204, 779, 3],
      ["Monitor station privacy curtain", "监护台隐私帘", 549, 353, 0],
      ["Monitor station curtain hem", "监护台隐私帘下摆", 554, 699, 3],
      ["Pump rack clinical drawer cart", "泵架临床抽屉车", 478, 590, 0],
      ["Pump rack cart top tray", "泵架设备车顶盘", 378, 421, 1],
      ["Pump rack cart upper drawer", "泵架设备车上抽屉", 456, 479, 2],
      ["Pump rack cart drawer handle", "泵架设备车抽屉把手", 438, 468, 4],
    ],
  },
  {
    id: "airway-and-suction",
    title: "Airway and suction equipment",
    translation: "气道与吸引设备",
    description: "Follow the ventilator screen down to its breathing circuit and base. The green lid belongs to the transparent suction canister on the left.",
    x: 1_090,
    y: 421,
    width: 370,
    height: 479,
    targetScale: 2.6,
    labels: [
      ["Pump rack bedside ventilator", "泵架旁床旁呼吸机", 1414, 484, 0],
      ["Ventilator blank screen", "呼吸机空白屏幕", 1345, 485, 1],
      ["Ventilator screen bezel", "呼吸机屏幕边框", 1284, 485, 2],
      ["Ventilator green control panel", "呼吸机绿色控制面板"],
      ["Ventilator side handle", "呼吸机侧把手"],
      ["Ventilator lower housing", "呼吸机下壳", 1401, 562, 0],
      ["Left corrugated breathing tube", "左侧波纹呼吸管", 1239, 611, 1],
      ["Right corrugated breathing tube", "右侧波纹呼吸管", 1341, 596, 1],
      ["Blue airway tube", "蓝色气道管"],
      ["White airway tube", "白色气道管", 1248, 765, 2],
      ["Left airway connector", "左侧气道接头", 1271, 558, 3],
      ["Right airway connector", "右侧气道接头", 1355, 564, 3],
      ["Humidifier chamber", "加湿罐"],
      ["Humidifier chamber lid", "加湿罐盖"],
      ["Humidifier water reservoir", "加湿罐水仓"],
      ["Transparent suction canister", "透明吸引罐", 1150, 686, 0],
      ["Suction canister lid", "吸引罐盖", 1143, 624, 2],
      ["Suction canister outlet", "吸引罐接口"],
      ["Pump rack suction tubing", "泵架旁吸引管路", 1143, 559, 2],
      ["Suction canister hanger", "吸引罐挂架", 1191, 766, 1],
      ["Ventilator wheel base", "呼吸机轮座", 1350, 884, 0],
      ["Ventilator caster left", "呼吸机左脚轮"],
      ["Ventilator caster right", "呼吸机右脚轮"],
      ["Ventilator base front", "呼吸机底座前沿", 1396, 893, 2],
      ["Ventilator power cable", "呼吸机电源线"],
    ],
  },
  {
    id: "rear-bay-and-clinical-cart",
    title: "Rear bay behind glass",
    translation: "玻璃隔断后的病区",
    description: "Look through the glass partition to the rear beds and monitor, the ceiling lights, air diffuser and corridor floor.",
    x: 965,
    y: 0,
    width: 635,
    height: 590,
    targetScale: 2.45,
    labels: [
      ["Pump rack rear glass partition", "泵架后方玻璃隔断", 1265, 232, 0],
      ["Pump rack partition mullion", "泵架隔断竖框", 982, 262, 2],
      ["Pump rack rear ICU bed", "泵架后方 ICU 病床", 1169, 438, 0],
      ["Pump rack rear bed headboard", "泵架后方病床头板"],
      ["Pump rack rear bed mattress", "泵架后方床垫", 1208, 451, 1],
      ["Pump rack rear bed side rail", "泵架后方床护栏", 1472, 399, 2],
      ["Pump rack rear bedside monitor", "泵架后方床旁监视器", 1199, 286, 0],
      ["Pump rack rear monitor screen", "泵架后方监视器屏幕", 1228, 307, 1],
      ["Pump rack rear monitor mount", "泵架后方监视器支架", 1208, 264, 3],
      ["Pump rack rear service column", "泵架后方服务柱"],
      ["Pump rack rear oxygen outlet", "泵架后方氧气接口"],
      ["Pump rack rear ceiling boom", "泵架后方顶部吊臂"],
      ["Pump rack rear boom light", "泵架后方吊臂灯"],
      ["Pump rack rear ceiling light", "泵架后方顶灯", 1297, 91, 2],
      ["Pump rack rear air diffuser", "泵架后方送风散流器", 1391, 110, 3],
      ["Pump rack rear corridor floor", "泵架后方走廊地面", 1128, 533, 2],
      ["Pump rack cart middle drawer", "泵架设备车中抽屉"],
      ["Pump rack cart lower drawer", "泵架设备车下抽屉"],
      ["Pump rack cart side rail", "泵架设备车侧护栏"],
      ["Pump rack cart front caster", "泵架设备车前脚轮"],
      ["Pump rack cart bumper", "泵架设备车防撞条"],
    ],
  },
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function slugify(word) {
  return word.toLocaleLowerCase("en-US").replace(/[^a-z]+/gu, "-").replace(/^-|-$/gu, "");
}

function visualRegionFor(word, x, y, zoneTitle) {
  const size = 42;
  return {
    id: `infusion-pump-rack-region-${slugify(word)}`,
    description: `Pixel-audited “${word}” inside the ${zoneTitle} crop of the infusion-pump-rack photograph`,
    kind: "part",
    x: Math.max(0, Math.min(SCENE_WIDTH - size, x - size / 2)),
    y: Math.max(0, Math.min(SCENE_HEIGHT - size, y - size / 2)),
    width: size,
    height: size,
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
      const id = `infusion-pump-rack-${slugify(word)}`;
      const priority = Number((1 + priorityIndex / 1000).toFixed(6));
      priorityIndex += 1;
      if (x === undefined) {
        relatedWords.push({ id, word, translation });
        continue;
      }
      const region = visualRegionFor(word, x, y, zone.title);
      labels.push({
        id,
        word,
        translation,
        x,
        y,
        priority,
        minLevel,
        sourceVisualRegion: region.id,
        semanticRealmId: "body-daily-life",
      });
      visualRegions.push(region);
      labelIds.push(id);
    }
    detailZones.push({
      id: `infusion-pump-rack-zone-${zone.id}`,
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
    id: "infusion-pump-rack",
    title: "Infusion pump rack",
    translation: "输液泵架",
    subtitle: "Pump modules, carrier rails, tubing and bedside support",
    asset: "/scenes/infusion-pump-rack-premium-v1.jpg",
    width: SCENE_WIDTH,
    height: SCENE_HEIGHT,
    parentId: "bedside-monitor-station",
    visualRegions,
    detailZones,
    anchorAudit: {
      status: "image-reviewed",
      policy: "visible-object-or-part-only",
      reviewedAsset: "/scenes/infusion-pump-rack-premium-v1.jpg",
      reviewedAssetSha256: PUBLIC_ASSET_SHA256,
      rationale: `A visual model checked all 150 former label positions on the published photograph. The ${labels.length} visible anchors include separate pump screens and controls, the sixth module's syringe cradle, and the ventilator and green-lidded suction canister on the right. The ${relatedWords.length} terms for features such as unmarked gas identities, obscured casters and indistinct pump doors remain searchable in the scene index.`,
      previousLabelCount: labels.length + relatedWords.length + 8,
      retainedLabelCount: labels.length,
      removedLabelCount: relatedWords.length + 8,
      removedExamples: [
        "Top pump access door",
        "Headwall oxygen outlet",
        "Ventilator green control panel",
        "medication name",
        "dose",
        "flow rate",
        "physiological reading",
        "alarm state",
        "treatment advice",
        "brand name",
        "hidden pump function",
      ],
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
  if (sha256(source) !== SOURCE_SHA256) throw new Error("infusion-pump source bytes changed; rerun the pixel audit");
  const output = await sharp(source, { failOn: "error", sequentialRead: true })
    .resize({ width: SCENE_WIDTH, height: SCENE_HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: true, mozjpeg: true })
    .toBuffer();
  if (sha256(output) !== PUBLIC_ASSET_SHA256) throw new Error(`infusion-pump JPEG is not reproducible; got ${sha256(output)}`);
  try {
    const current = await readFile(publicAsset);
    if (Buffer.compare(current, output) === 0) return false;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(publicAsset, output);
  return true;
}

const parentPortal = {
  id: "enter-infusion-pump-rack",
  label: "Enter the infusion pump rack",
  translation: "进入输液泵架",
  childSceneId: "infusion-pump-rack",
  sourceVisualRegion: "portal-infusion-pump-rack-right-pump-stack",
  x: 803,
  y: 124,
  width: 220,
  height: 296,
  enterScale: 3.55,
};

const parentRegion = {
  id: parentPortal.sourceVisualRegion,
  description: "Complete visible right-hand stacked pump modules and carrier rail in the bedside-monitor photograph",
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
  if (!manifest.scenes.some(({ id }) => id === "infusion-pump-rack")) {
    const index = manifest.scenes.findIndex(({ id }) => id === "bedside-monitor-station");
    if (index < 0) throw new Error("bedside-monitor-station is missing from the scene manifest");
    manifest.scenes.splice(index + 1, 0, {
      id: "infusion-pump-rack",
      title: "Infusion pump rack",
      parentId: "bedside-monitor-station",
    });
  }
  return writeIfChanged(manifestPath, manifest);
}

export async function buildInfusionPumpRackScene() {
  const scene = buildScene();
  if (scene.labels.length + scene.relatedWords.length !== 150) {
    throw new Error("The infusion-pump rack must retain all 150 scene terms");
  }
  if (scene.detailZones.length !== 6) throw new Error(`infusion-pump zone count ${scene.detailZones.length} is not 6`);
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
  buildInfusionPumpRackScene()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(`add-infusion-pump-rack-scene: ${error.message}`);
      process.exitCode = 1;
    });
}
