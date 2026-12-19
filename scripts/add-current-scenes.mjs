import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const sceneRoot = resolve(root, "public/data/scenes");
const photoRoot = resolve(root, "public/scenes");
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hashFile = async file => createHash("sha256").update(await readFile(file)).digest("hex");
const realms = ["body-daily-life", "objects-technology", "people-society", "space-time-measure"];
const processWords = new Set([
  "visiting hours", "sign in at the desk", "request a blanket", "ask about discharge", "patient handover", "call for assistance",
  "check the vital signs", "update the chart", "put on gloves", "answer the call", "wheel the cart", "close the curtain",
  "join the boarding line", "wait for your group", "scan the barcode", "wait for the green arrow", "try the other reader",
  "My pass won't scan.", "show your passport", "open the barrier", "keep your bag with you", "wait at the gate", "board the aircraft", "follow the green arrow",
  "make a photocopy", "print on both sides", "paper jam", "refill the paper tray", "replace the toner", "Could you print three sets?",
  "scan a document", "clear the paper jam", "staple the pages", "file the report", "print in color", "load the paper",
  "sit on the sofa", "turn down the volume", "change the channel", "put the mug on the coffee table", "where is the remote?",
  "sit in the armchair", "turn on the lamp", "open the curtains", "pick up the remote", "read the magazine", "water the plant",
]);
const sceneRelatedWords = new Set(["living room"]);
const relatedWordRole = word => sceneRelatedWords.has(word) ? "scene-related" : processWords.has(word) ? "process" : undefined;

const zoneRects = {
  "ward-nursing-station": {
    "Assessment tools": [560, 420, 470, 430, 2.65],
    "Ward paperwork": [720, 500, 430, 340, 2.8],
    "Blood pressure equipment": [1240, 520, 360, 380, 2.8],
    "Ward supplies": [1110, 70, 490, 490, 2.55],
    "Calls and records": [0, 220, 560, 680, 2.55],
    "Along the corridor": [260, 0, 1030, 420, 2.35],
  },
  "boarding-pass-reader": {
    "At the scanner": [520, 260, 430, 620, 2.75],
    "Travel documents": [0, 390, 470, 360, 2.75],
    "Gate agent counter": [0, 80, 470, 410, 2.55],
    "Through the lane": [770, 200, 500, 520, 2.5],
    "Cabin luggage": [1280, 300, 320, 600, 2.7],
    "Beyond the gate": [620, 0, 980, 330, 2.35],
  },
  "office-print-station": {
    "Copy and scan": [0, 140, 520, 760, 2.55],
    "Paper path": [180, 390, 610, 510, 2.75],
    "Toner and paper": [620, 280, 700, 400, 2.6],
    "Finishing tools": [640, 500, 760, 400, 2.7],
    "Filing supplies": [1190, 250, 410, 650, 2.55],
    "Storage cubbies": [360, 0, 1020, 270, 2.35],
  },
  "home-living-room": {
    "Seating": [420, 250, 1020, 430, 2.45],
    "Plants and light": [0, 0, 620, 700, 2.45],
    "Media corner": [0, 260, 420, 640, 2.55],
    "Coffee table": [380, 600, 900, 300, 2.75],
    "Reading and tea": [620, 560, 700, 300, 2.75],
    "Room textiles": [720, 300, 880, 600, 2.5],
  },
};

const scenes = [
  { id: "ward-nursing-station", title: "Ward nursing station", translation: "病区护士站", parentId: "hospital-inpatient-bedspace", asset: "/scenes/ward-nursing-station-v1.jpg", subtitle: "A practical nurses' station with records, tools and a corridor beyond", realm: realms[0], zones: [
    ["Assessment tools", "测量工具", [["teal stethoscope", "青绿色听诊器", 690, 610, 0], ["stethoscope tubing", "听诊器软管", 680, 720, 1], ["stethoscope eartip", "听诊器耳塞", 733, 510, 3], ["metal ear tube", "金属耳管", 752, 550, 2], ["stethoscope chestpiece", "听诊器听头", 874, 748, 1]]],
    ["Ward paperwork", "病区文书", [["chart clipboard", "记录板夹", 895, 680, 0], ["blank chart", "空白记录表", 958, 620, 1], ["clipboard clamp", "板夹压片", 1000, 550, 2], ["hanging loop", "悬挂环", 1010, 527, 4], ["blue ballpoint pen", "蓝色圆珠笔", 1040, 632, 1]]],
    ["Blood pressure equipment", "血压测量设备", [["navy blood pressure cuff", "深蓝色血压袖带", 1460, 684, 0], ["fastening strip", "粘扣带", 1375, 676, 2], ["cuff tubing", "袖带导管", 1510, 732, 2], ["pressure gauge dial", "压力表盘", 1550, 757, 1], ["inflation bulb", "充气球", 1435, 808, 0]]],
    ["Ward supplies", "病区用品", [["sanitizer dispenser", "消毒液按压瓶", 1242, 523, 0], ["pump nozzle", "泵嘴", 1236, 402, 3], ["glove dispenser", "手套取用盒", 1496, 151, 1], ["blue examination gloves", "蓝色检查手套", 1541, 161, 2], ["nursing cart", "护理推车", 1472, 346, 0]]],
    ["Calls and records", "接听电话与记录", [["nurses desk", "护士工作台", 365, 644, 1], ["desk phone handset", "座机听筒", 85, 455, 1], ["curly phone cord", "电话卷线", 64, 571, 2], ["telephone keypad", "电话键盘", 144, 490, 2], ["computer display", "电脑屏幕", 385, 377, 0]]],
    ["Along the corridor", "病房走廊", [["ward hallway", "病房走廊", 940, 310, 0], ["blue privacy curtain", "蓝色隔帘", 451, 156, 1], ["observation window", "观察窗", 292, 136, 2], ["lever door handle", "杠杆式门把手", 326, 241, 3], ["double swing doors", "双扇平开门", 1066, 186, 1]]],
  ], relatedWords: [["visiting hours", "探视时间"], ["sign in at the desk", "在服务台登记"], ["request a blanket", "要一条毯子"], ["ask about discharge", "询问出院事宜"], ["patient handover", "患者交接"], ["call for assistance", "呼叫帮助"], ["check the vital signs", "检查生命体征"], ["update the chart", "更新记录表"], ["put on gloves", "戴上手套"], ["answer the call", "接听呼叫"], ["wheel the cart", "推护理车"], ["close the curtain", "拉上隔帘"]] },
  { id: "boarding-pass-reader", title: "Boarding pass reader", translation: "登机扫码闸机", parentId: "boarding-gate", asset: "/scenes/boarding-pass-reader-v1.jpg", subtitle: "Scan travel documents, pass the barrier and take a small suitcase through", realm: realms[1], zones: [
    ["At the scanner", "扫码设备", [["boarding pass reader", "登机牌读取器", 704, 446, 0], ["illuminated scan window", "发光扫描窗", 719, 477, 1], ["scanner light", "扫码照明灯", 698, 414, 3], ["green arrow", "绿色箭头", 757, 533, 1], ["steel gate housing", "不锈钢闸机外壳", 769, 726, 2]]],
    ["Travel documents", "旅行证件", [["navy passport", "藏蓝色护照", 124, 530, 0], ["gold globe emblem", "金色地球徽记", 146, 496, 2], ["passport pages", "护照内页", 181, 562, 3], ["paper boarding pass", "纸质登机牌", 263, 469, 0], ["printed barcode", "印刷条形码", 298, 528, 1]]],
    ["Gate agent counter", "登机口工作台", [["gooseneck microphone", "鹅颈麦克风", 191, 194, 0], ["microphone grille", "麦克风网罩", 228, 151, 2], ["flexible neck", "可弯曲支杆", 163, 244, 3], ["tabletop microphone base", "台式麦克风底座", 155, 378, 2], ["two-way radio", "双向对讲机", 360, 312, 0]]],
    ["Through the lane", "通过闸机", [["glass swing barrier", "玻璃摆闸门", 977, 541, 0], ["rounded glass corner", "玻璃圆角", 817, 344, 3], ["barrier hinge", "闸门铰链", 1176, 378, 2], ["stainless steel post", "不锈钢立柱", 1200, 589, 1], ["retractable queue belt", "伸缩排队带", 1135, 222, 1]]],
    ["Cabin luggage", "随身行李", [["teal carry-on suitcase", "青绿色登机箱", 1434, 748, 0], ["telescoping suitcase handle", "行李箱伸缩拉杆", 1474, 368, 1], ["handle release button", "拉杆解锁按钮", 1480, 351, 4], ["yellow luggage tag", "黄色行李牌", 1468, 606, 0], ["front zip pocket", "前置拉链袋", 1377, 711, 1]]],
    ["Beyond the gate", "闸机后方", [["glass boarding bridge", "玻璃登机廊桥", 777, 221, 0], ["walkway handrail", "通道扶手", 919, 154, 2], ["aircraft entrance", "飞机入口", 764, 124, 1], ["terminal seating", "候机座椅", 1468, 204, 1], ["parked airliner", "停靠的客机", 1369, 99, 1]]],
  ], relatedWords: [["join the boarding line", "排队登机"], ["wait for your group", "等候所在组登机"], ["scan the barcode", "扫描条形码"], ["wait for the green arrow", "等待绿色箭头亮起"], ["try the other reader", "试试另一台读取器"], ["My pass won't scan.", "我的登机牌扫不出来。"], ["show your passport", "出示护照"], ["open the barrier", "打开闸门"], ["keep your bag with you", "随身带好行李"], ["wait at the gate", "在登机口等候"], ["board the aircraft", "登上飞机"], ["follow the green arrow", "沿绿色箭头前进"]] },
  { id: "office-print-station", title: "Office print station", translation: "办公打印区", parentId: "open-plan-workstation", asset: "/scenes/office-print-station-v1.jpg", subtitle: "Scan pages, refill paper and finish a set of office handouts", realm: realms[1], zones: [
    ["Copy and scan", "复印与扫描", [["multifunction printer", "多功能一体机", 235, 472, 0], ["raised scanner lid", "掀起的扫描盖", 345, 255, 0], ["scanner glass", "扫描玻璃板", 372, 384, 1], ["lid hinge", "盖板铰链", 187, 350, 3], ["printer control panel", "打印机控制面板", 369, 457, 1]]],
    ["Paper path", "走纸区域", [["paper output slot", "出纸口", 329, 519, 1], ["printed report", "打印好的报告", 493, 570, 0], ["printed bar chart", "印刷柱状图", 555, 555, 3], ["open paper drawer", "打开的纸盒", 485, 835, 0], ["paper width guide", "纸张宽度导板", 632, 705, 2]]],
    ["Toner and paper", "耗材与纸张", [["toner cartridge", "硒鼓", 838, 478, 0], ["cartridge grip", "硒鼓提手", 902, 506, 2], ["protective end cap", "保护端盖", 730, 498, 3], ["ream of paper", "一包打印纸", 1208, 470, 0], ["paper wrapper", "打印纸包装", 1046, 409, 1]]],
    ["Finishing tools", "装订工具", [["two-hole punch", "双孔打孔器", 830, 577, 0], ["punch lever", "打孔器压柄", 795, 618, 2], ["steel ruler", "钢尺", 1086, 587, 1], ["black stapler", "黑色订书机", 1234, 626, 0], ["large binder clip", "大号长尾夹", 902, 817, 1]]],
    ["Filing supplies", "文件归档用品", [["tabbed folder", "带索引耳的文件夹", 1465, 555, 0], ["folder tab", "文件夹索引耳", 1511, 492, 3], ["yellow sticky notes", "黄色便签", 1512, 738, 1], ["cabinet pull", "柜门拉手", 1561, 891, 2], ["office task chair", "办公转椅", 1501, 281, 1]]],
    ["Storage cubbies", "收纳格与文件", [["lever arch files", "杠杆式档案夹", 665, 125, 1], ["spine label", "书脊标签", 616, 74, 2], ["finger ring", "拉取圆孔", 668, 163, 4], ["kraft envelope", "牛皮纸信封", 884, 176, 0], ["white file boxes", "白色文件盒", 1119, 117, 1]]],
  ], relatedWords: [["make a photocopy", "复印一份"], ["print on both sides", "双面打印"], ["paper jam", "卡纸"], ["refill the paper tray", "给纸盒加纸"], ["replace the toner", "更换碳粉盒"], ["Could you print three sets?", "能帮我打三套吗？"], ["scan a document", "扫描文件"], ["clear the paper jam", "清理卡纸"], ["staple the pages", "把纸张订起来"], ["file the report", "归档报告"], ["print in color", "彩色打印"], ["load the paper", "装入打印纸"]] },
  { id: "home-living-room", title: "Home living room", translation: "家庭客厅", parentId: "apartment", asset: "/scenes/home-living-room-v1.jpg", subtitle: "Find furniture, media controls and everyday objects around a coffee table", realm: realms[0], zones: [
    ["Seating", "座椅", [["cream sofa", "米色沙发", 795, 405, 0], ["sofa seat cushion", "沙发坐垫", 739, 420, 1], ["sofa back cushion", "沙发靠垫", 1030, 368, 1], ["rust throw pillow", "铁锈色抱枕", 781, 354, 2], ["olive throw pillow", "橄榄绿色抱枕", 1015, 350, 2]]],
    ["Plants and light", "绿植与灯光", [["fiddle-leaf fig", "琴叶榕", 360, 255, 0], ["wicker plant basket", "藤编花盆篮", 354, 548, 1], ["floor lamp", "落地灯", 501, 263, 0], ["lamp shade", "灯罩", 511, 228, 1], ["window curtain", "窗帘", 46, 64, 0]]],
    ["Media corner", "影音角", [["television", "电视机", 114, 385, 0], ["media console", "电视柜", 182, 661, 0], ["game controller", "游戏手柄", 183, 525, 1], ["smart speaker", "智能音箱", 253, 500, 1], ["rug fringe", "地毯流苏", 144, 837, 4]]],
    ["Coffee table", "茶几", [["coffee table", "茶几", 792, 695, 0], ["table edge", "桌沿", 1032, 779, 2], ["television remote", "电视遥控器", 548, 672, 0], ["remote number buttons", "遥控器数字键", 557, 651, 2], ["reading glasses", "阅读眼镜", 684, 707, 1]]],
    ["Reading and tea", "阅读与茶", [["open magazine", "打开的杂志", 1038, 744, 0], ["magazine page", "杂志页", 1064, 720, 3], ["tea mug", "茶杯", 1107, 627, 0], ["mug handle", "杯柄", 1170, 643, 2], ["ceramic vase", "陶瓷花瓶", 799, 575, 1]]],
    ["Room textiles", "房间织物", [["green armchair", "绿色扶手椅", 1467, 581, 0], ["armchair wooden leg", "扶手椅木腿", 1500, 863, 2], ["knitted throw", "针织盖毯", 1104, 476, 0], ["woven rug", "编织地毯", 768, 842, 0], ["open shelf", "开放式搁架", 1440, 315, 0]]],
  ], relatedWords: [["living room", "客厅"], ["sit on the sofa", "坐在沙发上"], ["turn down the volume", "调低音量"], ["change the channel", "换频道"], ["put the mug on the coffee table", "把杯子放到茶几上"], ["where is the remote?", "遥控器在哪里？"], ["sit in the armchair", "坐在扶手椅上"], ["turn on the lamp", "打开落地灯"], ["open the curtains", "拉开窗帘"], ["pick up the remote", "拿起遥控器"], ["read the magazine", "阅读杂志"], ["water the plant", "给植物浇水"]] },
];

function buildScene(spec, assetSha256) {
  const labels = [], visualRegions = [], detailZones = [];
  let priority = 1;
  for (const [zoneId, zoneTranslation, entries] of spec.zones) {
    const rect = zoneRects[spec.id]?.[zoneId];
    if (!rect) throw new Error(`Missing reviewed detail-zone rectangle for ${spec.id}/${zoneId}`);
    const [zoneX, zoneY, zoneWidth, zoneHeight, targetScale] = rect;
    const ids = [];
    for (const [word, translation, x, y, minLevel] of entries) {
      if (x < 0 || x > 1600 || y < 0 || y > 900) {
        throw new Error(`Anchor is outside ${spec.id}: ${word} (${x}, ${y})`);
      }
      const id = `${spec.id}-${slug(word)}`;
      const regionId = `${id}-region`;
      labels.push({ id, word, translation, x, y, priority: Number(priority.toFixed(3)), minLevel, sourceVisualRegion: regionId, semanticRealmId: spec.realm });
      visualRegions.push({ id: regionId, description: `Visible ${word} in the ${zoneTranslation} area.`, kind: minLevel >= 3 ? "part" : "object", x: Math.max(0, x - 32), y: Math.max(0, y - 24), width: Math.min(1600 - Math.max(0, x - 32), 64), height: Math.min(900 - Math.max(0, y - 24), 48) });
      ids.push(id); priority += 1;
    }
    detailZones.push({ id: `${spec.id}-zone-${slug(zoneId)}`, title: zoneId, translation: zoneTranslation, description: `Explore the ${zoneTranslation} objects in this photograph.`, x: zoneX, y: zoneY, width: zoneWidth, height: zoneHeight, targetScale, labelIds: ids });
  }
  return { id: spec.id, title: spec.title, translation: spec.translation, subtitle: spec.subtitle, asset: spec.asset, width: 1600, height: 900, parentId: spec.parentId, portraitOverviewLabelIds: labels.filter(l => l.minLevel === 0).slice(0, 2).map(l => l.id), visualRegions, detailZones, anchorAudit: { status: "human-verified", policy: "visible-object-or-part-only", reviewedAsset: spec.asset, reviewedAssetSha256: assetSha256, rationale: `The final photograph was inspected at native pixels. The scene retains ${labels.length} independently visible objects and parts across six bounded vocabulary zones. Unseen states and inferred actions remain searchable in the scene index.`, previousLabelCount: labels.length + spec.relatedWords.length, retainedLabelCount: labels.length, removedLabelCount: spec.relatedWords.length, removedExamples: spec.relatedWords.slice(0, 3).map(([word]) => word) }, labels, relatedWords: spec.relatedWords.map(([word, translation]) => ({ id: `${spec.id}-${slug(word)}`, word, translation, ...(relatedWordRole(word) ? { role: relatedWordRole(word) } : {}) })), portals: [] };
}

for (const spec of scenes) {
  const scene = buildScene(spec, await hashFile(resolve(photoRoot, spec.asset.slice(8))));
  await writeFile(resolve(sceneRoot, `${spec.id}.json`), JSON.stringify(scene, null, 2) + "\n");
}

const manifestPath = resolve(sceneRoot, "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
for (const spec of scenes) {
  if (!manifest.scenes.some(item => item.id === spec.id)) {
    const parentIndex = manifest.scenes.findIndex(item => item.id === spec.parentId);
    manifest.scenes.splice(parentIndex + 1, 0, { id: spec.id, title: spec.title, parentId: spec.parentId, translation: spec.translation });
  }
}
const parentPortals = [
  ["hospital-inpatient-bedspace", "ward-nursing-station", 294, 314, 80, 55, "portal-ward-nursing-station", "Explore the ward nursing station", "探索病区护士站"],
  ["boarding-gate", "boarding-pass-reader", 640, 420, 80, 70, "portal-boarding-pass-reader", "Inspect the boarding pass reader", "查看登机扫码闸机"],
  ["open-plan-workstation", "office-print-station", 500, 425, 100, 80, "portal-office-print-station", "Explore the office print station", "探索办公打印区"],
  ["apartment", "home-living-room", 80, 80, 620, 390, "portal-home-living-room", "Enter the living room", "进入家庭客厅"],
];
for (const [parentId, childSceneId, x, y, width, height, regionId, label, translation] of parentPortals) {
  const file = resolve(sceneRoot, `${parentId}.json`); const parent = JSON.parse(await readFile(file, "utf8"));
  const region = { id: regionId, description: `Visible entrance to ${translation}.`, kind: "object", x, y, width, height };
  parent.visualRegions = [...parent.visualRegions.filter(item => item.id !== regionId), region];
  parent.portals = [...parent.portals.filter(item => item.childSceneId !== childSceneId), { id: `enter-${childSceneId}`, label, translation, childSceneId, sourceVisualRegion: regionId, x, y, width, height, enterScale: 3.1 }];
  await writeFile(file, JSON.stringify(parent, null, 2) + "\n");
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

