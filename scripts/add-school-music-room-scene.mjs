import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

/**
 * Author the school-music-room terminal scene from its reviewed source
 * raster. The default command writes only this scene JSON and verifies both
 * image tiers; school-campus integration stays on the main branch.
 */

const projectRoot = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(projectRoot, "scripts/assets/school-music-room-v1.png");
const publicAsset = resolve(projectRoot, "public/scenes/school-music-room-premium-v1.jpg");
const scenePath = resolve(projectRoot, "public/data/scenes/school-music-room.json");
const manifestPath = resolve(projectRoot, "public/data/scenes/manifest.json");
const parentPath = resolve(projectRoot, "public/data/scenes/school-campus.json");
const integrate = process.argv.includes("--integrate");

const SCENE_WIDTH = 1_600;
const SCENE_HEIGHT = 900;
const SOURCE_SHA256 = "e70747cb22b3fcbbc7674f6b6e18c6e791ac901b13a9b4568dfcb271a821d5f8";
const PUBLIC_ASSET_SHA256 = "1503d02240eaf3534d2df3bde51c2b7ca62e60477f932a4f80fff1a60ee2095b";
// Coordinates are pixels on the 1600 × 900 photograph served to the reader.
const sceneZones = [
  {
    id: "piano-and-bench",
    title: "Piano and bench",
    translation: "钢琴与琴凳",
    description: "Inspect the piano, keyboard, pedals, music desk, casters and padded bench.",
    x: 0,
    y: 250,
    width: 600,
    height: 650,
    targetScale: 2.55,
    labels: [
      ["School music room piano", "学校音乐教室钢琴", 128, 451, 0],
      ["Music room piano lid", "音乐教室钢琴琴盖", 82, 358, 1],
      ["Music room piano keyboard", "音乐教室钢琴键盘", 340, 485, 0],
      ["Piano white keys", "钢琴白键", 210, 519, 2],
      ["Piano black keys", "钢琴黑键", 157, 518, 2],
      ["Piano keybed", "钢琴键床", 353, 505, 1],
      ["Piano music desk", "钢琴乐谱架", 265, 346, 0],
      ["Piano music ledge", "钢琴乐谱托沿", 275, 399, 3],
      ["Piano fallboard", "钢琴键盖", 304, 448, 1],
      ["Fallboard edge", "键盖边缘", 399, 409, 3],
      ["Piano pedal box", "钢琴踏板盒", 266, 688, 0],
      ["Piano pedal tip", "钢琴踏板尖端", 320, 697, 2],
      ["Soft pedal", "弱音踏板", 300, 704, 2],
      ["Pedal rod", "踏板连杆", 304, 606, 3],
      ["Music room piano leg", "音乐教室钢琴琴腿", 80, 696, 0],
      ["Piano caster", "钢琴脚轮", 68, 781, 2],
      ["Piano caster wheel", "钢琴脚轮轮子", 42, 807, 4],
      ["Piano side panel", "钢琴侧板", 47, 474, 1],
      ["Piano front rail", "钢琴前横梁", 221, 541, 2],
      ["Music room piano bench", "音乐教室钢琴琴凳", 496, 638, 0],
      ["Piano bench cushion", "钢琴琴凳软垫", 383, 624, 1],
      ["Bench tuft", "琴凳绗缝扣", 448, 582, 4],
      ["Piano bench leg", "钢琴琴凳腿", 412, 742, 2],
      ["Piano bench foot", "钢琴琴凳脚垫", 411, 806, 3],
      ["Piano rear caster", "钢琴后脚轮", 24, 648, 4],
    ],
  },
  {
    id: "drum-kit",
    title: "Drum kit",
    translation: "架子鼓",
    description: "Follow the bass drum, snare, toms, cymbals, pedals, stands, throne and drum rug.",
    x: 500,
    y: 250,
    width: 450,
    height: 400,
    targetScale: 2.55,
    labels: [
      ["Classroom drum kit", "教室架子鼓", 602, 421, 0],
      ["Drum kit bass drum", "架子鼓底鼓", 607, 453, 0],
      ["Bass drum head", "底鼓鼓面", 655, 430, 1],
      ["Bass drum rim", "底鼓鼓圈", 643, 400, 3],
      ["Bass drum sound port", "底鼓鼓面透音孔", 681, 450, 2],
      ["Drum kit snare drum", "架子鼓小鼓", 725, 383, 0],
      ["Snare drum head", "小鼓鼓面", 716, 371, 1],
      ["Snare drum rim", "小鼓鼓圈", 714, 394, 3],
      ["Rack tom", "悬挂式通鼓", 610, 353, 0],
      ["Floor tom", "落地通鼓", 548, 401, 0],
      ["Tom drum head", "通鼓鼓面", 678, 372, 1],
      ["Tom lug", "通鼓调音螺栓", 623, 356, 4],
      ["Hi-hat", "踩镲", 742, 337, 0],
      ["Hi-hat cymbal pair", "踩镲双片", 728, 339, 1],
      ["Hi-hat rod", "踩镲拉杆", 739, 325, 2],
      ["Crash cymbal", "碎音镲", 525, 313, 0],
      ["Ride cymbal", "叮叮镲", 643, 293, 0],
      ["Cymbal felt", "镲片毡垫", 632, 289, 4],
      ["Drum cymbal stand", "架子鼓镲架", 506, 345, 1],
      ["Drum throne", "架子鼓鼓凳", 773, 411, 0],
      ["Throne seat", "鼓凳座面", 779, 397, 1],
      ["Snare stand", "小鼓架", 715, 411, 2],
      ["Tom stand", "通鼓架", 647, 365, 2],
      ["Bass drum hoop", "底鼓鼓圈环", 667, 496, 3],
      ["Drum rug", "架子鼓地毯", 626, 519, 0],
    ],
  },
  {
    id: "guitars-and-music-stands",
    title: "Guitars and music stands",
    translation: "吉他与乐谱架",
    description: "Inspect the two acoustic guitars, their stands and the nearby blank music stands.",
    x: 790,
    y: 300,
    width: 450,
    height: 450,
    targetScale: 2.55,
    labels: [
      ["Classroom acoustic guitar", "教室木吉他", 885, 495, 0],
      ["Classroom guitar neck", "教室吉他琴颈", 921, 382, 1],
      ["Guitar headstock", "吉他琴头", 935, 328, 2],
      ["Guitar tuning pegs", "吉他弦钮", 941, 320, 3],
      ["Guitar fretboard", "吉他指板", 913, 410, 1],
      ["Guitar fret", "吉他品丝", 915, 398, 3],
      ["Guitar strings", "吉他琴弦", 904, 451, 2],
      ["Guitar bridge", "吉他琴桥", 891, 485, 2],
      ["Guitar saddle", "吉他弦枕", 898, 484, 4],
      ["Guitar body", "吉他琴身", 910, 510, 0],
      ["Guitar rosette", "吉他音孔饰圈", 896, 451, 3],
      ["Guitar pickguard", "吉他护板", 916, 464, 2],
      ["Guitar waist", "吉他琴腰", 873, 465, 3],
      ["Guitar stand", "吉他支架", 890, 545, 0],
      ["Guitar sound hole", "吉他音孔", 975, 473, 1],
      ["Second guitar", "第二把吉他", 965, 535, 0],
      ["Second guitar neck", "第二把吉他琴颈", 989, 395, 1],
      ["Second guitar headstock", "第二把吉他琴头", 1003, 341, 2],
      ["Second guitar strings", "第二把吉他琴弦", 979, 451, 2],
      ["Second guitar stand", "第二把吉他支架", 985, 565, 0],
      ["Music stand", "乐谱架", 854, 440, 0],
      ["Music stand tray", "乐谱架托盘", 842, 353, 2],
      ["Music stand lip", "乐谱架托边", 841, 388, 3],
      ["Music stand base", "乐谱架底座", 851, 519, 1],
      ["Music stand foot", "乐谱架底脚", 824, 533, 4],
    ],
  },
  {
    id: "percussion-table",
    title: "Mallets and hand percussion",
    translation: "键盘打击乐与手鼓",
    description: "Explore the xylophone, glockenspiel, hand drums, tambourine, maracas, triangle and wood block.",
    x: 1_020,
    y: 430,
    width: 580,
    height: 470,
    targetScale: 2.55,
    labels: [
      ["Xylophone", "木琴", 1281, 499, 0],
      ["Xylophone bar", "木琴音条", 1376, 505, 1],
      ["Xylophone frame", "木琴框架", 1475, 549, 0],
      ["Xylophone bar pin", "木琴音条固定钉", 1473, 529, 2],
      ["Xylophone mallet", "木琴琴槌", 1082, 584, 3],
      ["Glockenspiel", "钟琴", 1264, 570, 0],
      ["Glockenspiel bar", "钟琴音条", 1387, 594, 1],
      ["Glockenspiel frame", "钟琴框架", 1465, 614, 2],
      ["Glockenspiel mallet", "钟琴琴槌", 1329, 557, 3],
      ["Classroom hand drum", "教室手鼓", 1398, 752, 0],
      ["Hand drum skin", "手鼓鼓皮", 1394, 695, 2],
      ["Classroom conga drum", "教室康加鼓", 1089, 692, 0],
      ["Conga drum head", "康加鼓鼓面", 1108, 616, 1],
      ["Conga shell", "康加鼓鼓身", 1091, 731, 2],
      ["Djembe", "非洲鼓", 1197, 697, 0],
      ["Djembe head", "非洲鼓鼓面", 1195, 634, 1],
      ["Djembe shell", "非洲鼓鼓身", 1196, 742, 2],
      ["Tambourine", "铃鼓", 1147, 775, 0],
      ["Tambourine ring", "铃鼓环", 1155, 837, 2],
      ["Tambourine jingles", "铃鼓铜片", 1220, 815, 3],
      ["Maraca pair", "沙锤一对", 1347, 801, 0],
      ["Shaker", "沙锤", 1281, 806, 1],
      ["Triangle", "三角铁", 1465, 773, 0],
      ["Triangle beater", "三角铁击棒", 1504, 860, 3],
      ["Wood block", "木鱼块", 1393, 863, 0],
    ],
  },
  {
    id: "instrument-storage",
    title: "Instrument storage and audio",
    translation: "乐器储藏与音响",
    description: "Inspect the instrument cabinet, cases, keyboard, speaker, microphone, headphones and metronome.",
    x: 740,
    y: 70,
    width: 860,
    height: 650,
    targetScale: 2.5,
    labels: [
      ["Music instrument cabinet", "音乐教室乐器柜", 1289, 362, 0],
      ["Instrument cabinet glass door", "乐器柜玻璃门", 1260, 138, 2],
      ["Instrument cabinet shelf", "乐器柜搁板", 1358, 270, 1],
      ["Instrument cabinet divider", "乐器柜隔板", 1415, 220, 3],
      ["Instrument cabinet handle", "乐器柜把手", 1412, 369, 3],
      ["Storage guitar case", "储藏吉他琴盒", 1276, 270, 0],
      ["Case latch", "琴盒搭扣", 1181, 310, 1],
      ["Instrument cabinet plinth", "乐器柜底座", 1138, 443, 2],
      ["Electronic keyboard", "电子键盘", 1215, 400, 0],
      ["Keyboard stand", "键盘支架", 1274, 442, 1],
      ["Keyboard key row", "键盘琴键列", 1183, 413, 2],
      ["Keyboard stand brace", "键盘支架斜撑", 1204, 441, 3],
      ["Audio speaker", "音响", 772, 254, 0],
      ["Classroom speaker grille", "教室音响网罩", 1527, 427, 2],
      ["Speaker stand", "音响支架", 770, 361, 1],
      ["Microphone", "麦克风", 1473, 302, 0],
      ["Microphone head", "麦克风头", 1492, 283, 2],
      ["Classroom microphone grille", "教室麦克风网罩", 1499, 274, 3],
      ["Microphone stand", "麦克风支架", 1443, 432, 0],
      ["Microphone boom arm", "麦克风悬臂", 1457, 351, 2],
      ["Microphone cable", "麦克风线", 1464, 407, 3],
      ["Headphone rack", "耳机架", 1563, 194, 0],
      ["Headphone pair", "耳机一对", 1547, 220, 1],
      ["Classroom headphone earcup", "教室耳机罩", 1576, 310, 3],
      ["Metronome", "节拍器", 1539, 642, 0],
    ],
  },
  {
    id: "room-acoustics-and-support",
    title: "Room acoustics and support",
    translation: "房间声学与设施",
    description: "Follow the acoustic panels, windows, lights, door, floor box, drum rug and stool.",
    x: 0,
    y: 0,
    width: 1_600,
    height: 900,
    targetScale: 2.4,
    labels: [
      ["Acoustic wall panel", "吸音墙板", 100, 171, 0],
      ["Acoustic panel edge", "吸音板边缘", 187, 268, 3],
      ["Music room whiteboard", "音乐教室白板", 1_000, 250, 0],
      ["Whiteboard ledge", "白板托沿", 985, 311, 2],
      ["Music room door", "音乐教室门", 720, 202, 0],
      ["Music room door window", "音乐教室门窗", 694, 250, 1],
      ["Music room door jamb", "音乐教室门框", 672, 224, 3],
      ["Music room window wall", "音乐教室窗墙", 451, 205, 0],
      ["Music room window mullion", "音乐教室窗竖框", 304, 150, 2],
      ["Music room ceiling light", "音乐教室顶灯", 693, 30, 0],
      ["Music room ceiling air diffuser", "音乐教室送风口", 806, 33, 2],
      ["Music room ceiling panel", "音乐教室顶板", 881, 18, 1],
      ["Music room floor", "音乐教室地面", 900, 850, 0],
      ["Music room floor box cover", "音乐教室地面线盒盖", 704, 674, 3],
      ["Music room floor cable box", "音乐教室地面线盒", 691, 687, 2],
      ["Music room drum carpet", "音乐教室架子鼓地毯", 570, 518, 0],
      ["Music room carpet edge", "音乐教室地毯边", 556, 536, 3],
      ["Music room audio cable", "音乐教室音频线", 1432, 450, 2],
      ["Music room whiteboard marker", "音乐教室白板笔", 1061, 311, 1],
      ["Whiteboard frame corner", "白板边框角", 1106, 152, 3],
      ["Instrument stool", "乐器凳", 1347, 444, 0],
      ["Music stool seat", "乐器凳座面", 1335, 431, 1],
      ["Music stool leg", "乐器凳凳腿", 1344, 462, 2],
      ["Music room window sill", "音乐教室窗台", 445, 344, 0],
      ["Classroom window crossbar", "教室窗横框", 270, 96, 1],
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
  const size = 44;
  return {
    id: `school-music-room-region-${slugify(word)}`,
    description: `${word} in the ${zoneTitle} area of the music-room photograph`,
    kind: "part",
    x: Math.max(0, Math.min(SCENE_WIDTH - size, x - size / 2)),
    y: Math.max(0, Math.min(SCENE_HEIGHT - size, y - size / 2)),
    width: size,
    height: size,
  };
}

function buildScene() {
  const labels = [];
  const visualRegions = [];
  const detailZones = [];
  let priorityIndex = 0;
  for (const zone of sceneZones) {
    const labelIds = [];
    for (const [word, translation, x, y, minLevel] of zone.labels) {
      const id = `school-music-room-${slugify(word)}`;
      const region = visualRegionFor(word, x, y, zone.title);
      labels.push({
        id,
        word,
        translation,
        x,
        y,
        priority: Number((1 + priorityIndex / 1000).toFixed(6)),
        minLevel,
        sourceVisualRegion: region.id,
        semanticRealmId: "people-society",
      });
      visualRegions.push(region);
      labelIds.push(id);
      priorityIndex += 1;
    }
    detailZones.push({
      id: `school-music-room-zone-${zone.id}`,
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
  const relatedWords = [
    ["School music upright piano", "学校音乐教室立式钢琴"], ["Upright piano lid", "立式钢琴琴盖"],
    ["Music desk hinge", "乐谱架铰链"], ["Sustain pedal", "延音踏板"],
    ["Bass drum pedal", "底鼓踏板"], ["Hi-hat pedal", "踩镲踏板"],
    ["Guitar strap", "吉他背带"], ["Guitar case", "吉他琴盒"], ["Music stand hinge", "乐谱架铰链"],
    ["Xylophone resonator", "木琴共鸣管"], ["Instrument cabinet hinge", "乐器柜铰链"],
    ["Storage drum case", "储藏鼓盒"], ["Storage cymbal case", "储藏镲片盒"],
    ["Keyboard power cable", "键盘电源线"], ["Acoustic panel seam", "吸音板接缝"],
    ["Music room door handle", "音乐教室门把手"], ["Music room bench carpet", "音乐教室琴凳地毯"],
    ["Music room power outlet", "音乐教室电源插座"], ["Music room outlet cover", "音乐教室插座盖"],
    ["Room plant pot", "教室植物盆"], ["Room plant leaf", "教室植物叶片"],
  ].map(([word, translation]) => ({ id: `school-music-room-${slugify(word)}`, word, translation }));
  return {
    id: "school-music-room",
    title: "School music room",
    translation: "学校音乐教室",
    subtitle: "Piano, drums, guitars, percussion and instrument storage",
    asset: "/scenes/school-music-room-premium-v1.jpg",
    width: SCENE_WIDTH,
    height: SCENE_HEIGHT,
    parentId: "school-campus",
    visualRegions,
    detailZones,
    anchorAudit: {
      status: "image-reviewed",
      policy: "visible-object-or-part-only",
      reviewedAsset: "/scenes/school-music-room-premium-v1.jpg",
      reviewedAssetSha256: PUBLIC_ASSET_SHA256,
      rationale: `Reviewed the 1600 × 900 display photograph and enlarged instrument crops. Each of the ${labels.length} picture words has a distinct point on a visible part. ${relatedWords.length} terms without a distinct visible referent remain in the scene index.`,
      previousLabelCount: labels.length + relatedWords.length + 8,
      retainedLabelCount: labels.length,
      removedLabelCount: relatedWords.length + 8,
      removedExamples: [
        "student identity",
        "teacher identity",
        "readable music notation",
        "lyrics",
        "score",
        "lesson state",
        "brand name",
        "hidden instrument function",
        ...relatedWords.map(({ word }) => word),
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
  if (sha256(source) !== SOURCE_SHA256) throw new Error("music-room source bytes changed; rerun the pixel audit");
  const output = await sharp(source, { failOn: "error", sequentialRead: true })
    .resize({ width: SCENE_WIDTH, height: SCENE_HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: true, mozjpeg: true })
    .toBuffer();
  if (sha256(output) !== PUBLIC_ASSET_SHA256) throw new Error(`music-room JPEG is not reproducible; got ${sha256(output)}`);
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
    if (localWords.has(word)) throw new Error(`school-music-room contains duplicate display word: ${word}`);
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
  if (duplicates.length > 0) throw new Error(`school-music-room term duplicates existing words: ${duplicates.join(", ")}`);
}

const parentPortal = {
  id: "enter-school-music-room",
  label: "Enter the school music room",
  translation: "进入学校音乐教室",
  childSceneId: "school-music-room",
  sourceVisualRegion: "portal-school-music-room",
  x: 598,
  y: 306,
  width: 330,
  height: 239,
  enterScale: 3.4,
};

const parentRegion = {
  id: parentPortal.sourceVisualRegion,
  description: "Complete music room visible in the central school wing",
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
  else {
    const gymIndex = parent.portals.findIndex(({ childSceneId }) => childSceneId === "school-gymnasium-equipment");
    parent.portals.splice(gymIndex >= 0 ? gymIndex : parent.portals.length, 0, parentPortal);
  }
  const regionIndex = parent.visualRegions.findIndex(({ id }) => id === parentRegion.id);
  if (regionIndex >= 0) parent.visualRegions[regionIndex] = parentRegion;
  else parent.visualRegions.push(parentRegion);
  return writeIfChanged(parentPath, parent);
}

async function updateManifest() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (!manifest.scenes.some(({ id }) => id === "school-music-room")) {
    const artIndex = manifest.scenes.findIndex(({ id }) => id === "school-art-studio");
    const parentIndex = manifest.scenes.findIndex(({ id }) => id === "school-campus");
    if (parentIndex < 0) throw new Error("school-campus is missing from the scene manifest");
    manifest.scenes.splice(artIndex >= 0 ? artIndex + 1 : parentIndex + 1, 0, {
      id: "school-music-room",
      title: "School music room",
      parentId: "school-campus",
    });
  }
  return writeIfChanged(manifestPath, manifest);
}

export async function buildSchoolMusicRoomScene() {
  const scene = buildScene();
  if (scene.labels.length < 145 || scene.labels.length > 155) {
    throw new Error(`music-room label count ${scene.labels.length} is outside 145–155`);
  }
  if (scene.detailZones.length !== 6) throw new Error(`music-room zone count ${scene.detailZones.length} is not 6`);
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
  buildSchoolMusicRoomScene()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(`add-school-music-room-scene: ${error.message}`);
      process.exitCode = 1;
    });
}
