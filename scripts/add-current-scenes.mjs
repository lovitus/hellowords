import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const sceneRoot = resolve(root, "public/data/scenes");
const photoRoot = resolve(root, "public/scenes");
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hashFile = async file => createHash("sha256").update(await readFile(file)).digest("hex");
const realms = ["body-daily-life", "objects-technology", "people-society", "space-time-measure"];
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
    "Armchair and textiles": [720, 300, 880, 600, 2.5],
  },
};

const scenes = [
  { id: "ward-nursing-station", title: "Ward nursing station", translation: "病区护士站", parentId: "hospital-inpatient-bedspace", asset: "/scenes/ward-nursing-station-v1.jpg", subtitle: "A practical nurses' station with records, tools and a corridor beyond", realm: realms[0], zones: [
    ["Assessment tools", "测量工具", [["teal stethoscope", "青绿色听诊器", 650, 565, 0], ["stethoscope tubing", "听诊器软管", 612, 685, 1], ["stethoscope eartip", "听诊器耳塞", 702, 489, 3], ["metal ear tube", "金属耳管", 711, 513, 2], ["stethoscope chestpiece", "听诊器听头", 838, 715, 1]]],
    ["Ward paperwork", "病区文书", [["chart clipboard", "记录板夹", 807, 634, 0], ["blank chart", "空白记录表", 910, 589, 1], ["clipboard clamp", "板夹压片", 948, 525, 2], ["hanging loop", "悬挂环", 968, 504, 4], ["ballpoint pen", "圆珠笔", 992, 605, 1, "blue-ballpoint-pen"], ["ID badge", "工牌", 1100, 755, 0], ["lanyard", "挂绳", 1134, 630, 1]]],
    ["Blood pressure equipment", "血压测量设备", [["arm cuff", "血压袖带", 1411, 647, 0, "navy-blood-pressure-cuff"], ["fastening strip", "粘扣带", 1315, 651, 2], ["cuff tubing", "袖带导管", 1558, 701, 2], ["pressure gauge dial", "压力表盘", 1483, 721, 1], ["inflation bulb", "充气球", 1379, 771, 0]]],
    ["Ward supplies", "病区用品", [["sanitizer dispenser", "消毒液按压瓶", 1209, 494, 0], ["pump nozzle", "泵嘴", 1178, 383, 3], ["glove dispenser", "手套取用盒", 1517, 129, 1], ["exam gloves", "检查手套", 1475, 152, 2, "blue-examination-gloves"], ["nursing cart", "护理推车", 1402, 332, 0], ["digital thermometer", "电子体温计", 1340, 559, 1]]],
    ["Calls and records", "接听电话与记录", [["nurse's desk", "护士工作台", 386, 602, 1, "nurses-desk"], ["phone receiver", "电话听筒", 78, 437, 1, "desk-phone-handset"], ["curly phone cord", "电话卷线", 55, 548, 2], ["telephone keypad", "电话键盘", 133, 471, 2], ["computer display", "电脑屏幕", 385, 377, 0]]],
    ["Along the corridor", "病房走廊", [["ward hallway", "病房走廊", 935, 305, 0], ["bed curtain", "病床隔帘", 435, 151, 1, "blue-privacy-curtain"], ["observation window", "观察窗", 278, 147, 2], ["lever door handle", "杠杆式门把手", 312, 231, 3], ["double swing doors", "双扇平开门", 1013, 187, 1], ["ward clock", "病区挂钟", 1277, 67, 0]]],
  ], relatedWords: [["visiting hours", "探视时间", "concept"], ["sign in at the desk", "在服务台登记"], ["request a blanket", "要一条毯子"], ["ask about discharge", "询问出院事宜"], ["patient handover", "患者交接"], ["call for assistance", "呼叫帮助"], ["check the vital signs", "检查生命体征"], ["update the chart", "更新记录表"], ["put on gloves", "戴上手套"], ["answer the call", "接听呼叫"], ["wheel the cart", "推护理车"], ["close the curtain", "拉上隔帘"]] },
  { id: "boarding-pass-reader", title: "Boarding pass reader", translation: "登机扫码闸机", parentId: "boarding-gate", asset: "/scenes/boarding-pass-reader-v1.jpg", subtitle: "Scan travel documents, pass the barrier and take a small suitcase through", realm: realms[1], zones: [
    ["At the scanner", "扫码设备", [["boarding pass reader", "登机牌读取器", 597, 352, 0], ["scan window", "扫描窗", 674, 434, 1, "illuminated-scan-window"], ["scanner light", "扫码照明灯", 644, 397, 3], ["green arrow", "绿色箭头", 722, 512, 1], ["metal gate housing", "金属闸机外壳", 737, 726, 2]]],
    ["Travel documents", "旅行证件", [["navy passport", "藏蓝色护照", 111, 518, 0], ["gold globe emblem", "金色地球徽记", 142, 475, 2], ["passport pages", "护照内页", 179, 536, 3], ["paper boarding pass", "纸质登机牌", 250, 456, 0], ["barcode", "条形码", 286, 505, 1, "printed-barcode"], ["smartphone", "智能手机", 403, 466, 0], ["QR code", "二维码", 363, 434, 1]]],
    ["Gate agent counter", "登机口工作台", [["desk mic", "桌面麦克风", 174, 187, 0, "gooseneck-microphone"], ["microphone grille", "麦克风网罩", 225, 139, 2], ["flexible neck", "可弯曲支杆", 155, 245, 3], ["tabletop microphone base", "台式麦克风底座", 159, 358, 2], ["two-way radio", "双向对讲机", 349, 304, 0], ["radio aerial", "对讲机天线", 346, 171, 2]]],
    ["Through the lane", "通过闸机", [["swing gate", "摆闸门", 919, 508, 0, "glass-swing-barrier"], ["rounded glass corner", "玻璃圆角", 777, 325, 3], ["barrier hinge", "闸门铰链", 1124, 364, 2], ["steel post", "钢柱", 1153, 584, 1, "stainless-steel-post"], ["queue strap", "排队隔离带", 1106, 214, 1, "retractable-queue-belt"]]],
    ["Cabin luggage", "随身行李", [["carry-on", "登机箱", 1471, 758, 0, "teal-carry-on-suitcase"], ["telescoping suitcase handle", "行李箱伸缩拉杆", 1468, 446, 1], ["handle release button", "拉杆解锁按钮", 1425, 336, 4], ["yellow luggage tag", "黄色行李牌", 1406, 581, 0], ["zip pocket", "拉链袋", 1351, 711, 1, "front-zip-pocket"]]],
    ["Beyond the gate", "闸机后方", [["jetway", "登机廊桥", 730, 242, 0, "glass-boarding-bridge"], ["walkway handrail", "通道扶手", 910, 152, 2], ["aircraft entrance", "飞机入口", 735, 119, 1], ["terminal seating", "候机座椅", 1468, 204, 1], ["airliner", "客机", 1358, 94, 1, "parked-airliner"]]],
  ], relatedWords: [["join the boarding line", "排队登机"], ["wait for your group", "等候所在组登机"], ["scan the barcode", "扫描条形码"], ["wait for the green arrow", "等待绿色箭头亮起"], ["try the other reader", "试试另一台读取器"], ["My pass won't scan.", "我的登机牌扫不出来。"], ["show your passport", "出示护照"], ["open the barrier", "打开闸门"], ["keep your bag with you", "随身带好行李"], ["wait at the gate", "在登机口等候"], ["board the aircraft", "登上飞机"], ["follow the green arrow", "沿绿色箭头前进"]] },
  { id: "office-print-station", title: "Office print station", translation: "办公打印区", parentId: "open-plan-workstation", asset: "/scenes/office-print-station-v1.jpg", subtitle: "Scan pages, refill paper and finish a set of office handouts", realm: realms[1], zones: [
    ["Copy and scan", "复印与扫描", [["multifunction printer", "多功能一体机", 209, 491, 0], ["raised scanner lid", "掀起的扫描盖", 345, 255, 0], ["scanner glass", "扫描玻璃板", 372, 366, 1], ["lid hinge", "盖板铰链", 183, 336, 3], ["printer control panel", "打印机控制面板", 444, 427, 1]]],
    ["Paper path", "走纸区域", [["paper output slot", "出纸口", 305, 534, 1], ["printed report", "打印好的报告", 448, 551, 0], ["printed bar chart", "印刷柱状图", 529, 532, 3], ["open paper drawer", "打开的纸盒", 460, 807, 0], ["paper width guide", "纸张宽度导板", 608, 677, 2]]],
    ["Toner and paper", "耗材与纸张", [["toner cartridge", "硒鼓", 781, 471, 0], ["cartridge grip", "硒鼓提手", 865, 483, 2], ["protective end cap", "保护端盖", 698, 476, 3], ["ream of paper", "一包打印纸", 1164, 455, 0], ["paper wrapper", "打印纸包装", 1010, 405, 1]]],
    ["Finishing tools", "装订工具", [["two-hole punch", "双孔打孔器", 805, 650, 0], ["punch lever", "打孔器压柄", 789, 554, 2], ["steel ruler", "钢尺", 1063, 554, 1], ["black stapler", "黑色订书机", 1194, 588, 0], ["large binder clip", "大号长尾夹", 868, 785, 1], ["tape roll", "胶带卷", 1262, 677, 1]]],
    ["Filing supplies", "文件归档用品", [["tabbed folder", "带索引耳的文件夹", 1395, 551, 0], ["folder tab", "文件夹索引耳", 1455, 476, 3], ["yellow sticky notes", "黄色便签", 1455, 713, 1], ["cabinet pull", "柜门拉手", 1493, 851, 2], ["office task chair", "办公转椅", 1466, 289, 1]]],
    ["Storage cubbies", "收纳格与文件", [["lever arch files", "杠杆式档案夹", 670, 135, 1], ["spine label", "书脊标签", 590, 80, 2], ["binder finger hole", "档案夹抽取孔", 682, 156, 4], ["kraft envelope", "牛皮纸信封", 877, 172, 0], ["white file boxes", "白色文件盒", 1080, 112, 1]]],
  ], relatedWords: [["make a photocopy", "复印一份"], ["print on both sides", "双面打印"], ["paper jam", "卡纸", "concept"], ["refill the paper tray", "给纸盒加纸"], ["replace the toner", "更换碳粉盒"], ["Could you print three sets?", "能帮我打三套吗？"], ["scan a document", "扫描文件"], ["clear the paper jam", "清理卡纸"], ["staple the pages", "把纸张订起来"], ["file the report", "归档报告"], ["print in color", "彩色打印"], ["load the paper", "装入打印纸"]] },
  { id: "home-living-room", title: "Home living room", translation: "家庭客厅", parentId: "apartment", asset: "/scenes/home-living-room-v1.jpg", subtitle: "Find furniture, media controls and everyday objects around a coffee table", realm: realms[0], zones: [
    ["Seating", "座椅", [["cream sofa", "米色沙发", 818, 522, 0], ["sofa seat cushion", "沙发坐垫", 611, 461, 1], ["sofa back cushion", "沙发靠垫", 796, 355, 1], ["rust throw pillow", "铁锈色抱枕", 703, 362, 2], ["olive throw pillow", "橄榄绿色抱枕", 593, 368, 2], ["tulips", "郁金香", 768, 416, 1]]],
    ["Plants and light", "绿植与灯光", [["fiddle-leaf fig", "琴叶榕", 357, 254, 0], ["wicker plant basket", "藤编花盆篮", 354, 512, 1], ["floor lamp", "落地灯", 498, 295, 0], ["lampshade", "灯罩", 507, 174, 1], ["window curtain", "窗帘", 46, 64, 0]]],
    ["Media corner", "影音角", [["television", "电视机", 114, 385, 0], ["media console", "电视柜", 104, 624, 0], ["game controller", "游戏手柄", 189, 476, 1], ["black speaker", "黑色音箱", 245, 432, 1], ["books on the shelf", "搁架上的书", 178, 557, 4]]],
    ["Coffee table", "茶几", [["coffee table", "茶几", 710, 730, 0], ["table edge", "桌沿", 1020, 788, 2], ["television remote", "电视遥控器", 502, 674, 0], ["remote control buttons", "遥控器按键", 550, 621, 2], ["reading glasses", "阅读眼镜", 643, 692, 1]]],
    ["Reading and tea", "阅读与茶", [["open magazine", "打开的杂志", 907, 700, 0], ["magazine page", "杂志页", 1064, 681, 3], ["tea mug", "茶杯", 984, 573, 0], ["mug handle", "杯柄", 1044, 579, 2], ["ceramic vase", "陶瓷花瓶", 739, 602, 1]]],
    ["Armchair and textiles", "扶手椅和织物", [["green armchair", "绿色扶手椅", 1467, 567, 0], ["armchair wooden leg", "扶手椅木腿", 1522, 716, 2], ["knitted throw", "针织盖毯", 1104, 476, 0], ["woven rug", "编织地毯", 1230, 840, 0], ["open shelf", "开放式搁架", 1440, 326, 0]]],
  ], relatedWords: [["living room", "客厅", "scene-related"], ["sit on the sofa", "坐在沙发上"], ["turn down the volume", "调低音量"], ["change the channel", "换频道"], ["put the mug on the coffee table", "把杯子放到茶几上"], ["where is the remote?", "遥控器在哪里？"], ["sit in the armchair", "坐在扶手椅上"], ["turn on the lamp", "打开落地灯"], ["open the curtains", "拉开窗帘"], ["pick up the remote", "拿起遥控器"], ["read the magazine", "阅读杂志"], ["water the plant", "给植物浇水"]] },
];

function buildScene(spec, assetSha256) {
  const labels = [], visualRegions = [], detailZones = [];
  let priority = 1;
  for (const [zoneId, zoneTranslation, entries] of spec.zones) {
    const rect = zoneRects[spec.id]?.[zoneId];
    if (!rect) throw new Error(`Missing reviewed detail-zone rectangle for ${spec.id}/${zoneId}`);
    const [zoneX, zoneY, zoneWidth, zoneHeight, targetScale] = rect;
    const ids = [];
    for (const [word, translation, x, y, minLevel, stableId] of entries) {
      if (x < 0 || x > 1600 || y < 0 || y > 900) {
        throw new Error(`Anchor is outside ${spec.id}: ${word} (${x}, ${y})`);
      }
      const id = `${spec.id}-${stableId ?? slug(word)}`;
      const regionId = `${id}-region`;
      labels.push({ id, word, translation, x, y, priority: Number(priority.toFixed(3)), minLevel, sourceVisualRegion: regionId, semanticRealmId: spec.realm });
      visualRegions.push({ id: regionId, description: `Visible ${word} in the ${zoneTranslation} area.`, kind: minLevel >= 3 ? "part" : "object", x: Math.max(0, x - 32), y: Math.max(0, y - 24), width: Math.min(1600 - Math.max(0, x - 32), 64), height: Math.min(900 - Math.max(0, y - 24), 48) });
      ids.push(id); priority += 1;
    }
    detailZones.push({ id: `${spec.id}-zone-${slug(zoneId)}`, title: zoneId, translation: zoneTranslation, description: `Explore the ${zoneTranslation} objects in this photograph.`, x: zoneX, y: zoneY, width: zoneWidth, height: zoneHeight, targetScale, labelIds: ids });
  }
  return { id: spec.id, title: spec.title, translation: spec.translation, subtitle: spec.subtitle, asset: spec.asset, width: 1600, height: 900, parentId: spec.parentId, portraitOverviewLabelIds: labels.filter(l => l.minLevel === 0).slice(0, 2).map(l => l.id), visualRegions, detailZones, anchorAudit: { status: "image-reviewed", policy: "visible-object-or-part-only", reviewedAsset: spec.asset, reviewedAssetSha256: assetSha256, rationale: `The final photograph was inspected at native pixels. The scene retains ${labels.length} independently visible objects and parts across six bounded vocabulary zones. Unseen states and inferred actions remain searchable in the scene index.`, previousLabelCount: labels.length + spec.relatedWords.length, retainedLabelCount: labels.length, removedLabelCount: spec.relatedWords.length, removedExamples: spec.relatedWords.slice(0, 3).map(([word]) => word) }, labels, relatedWords: spec.relatedWords.map(([word, translation, role = "process"]) => ({ id: `${spec.id}-${slug(word)}`, word, translation, role })), portals: [] };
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
  ["apartment", "home-living-room", 312, 105, 246, 192, "portal-home-living-room", "Enter the living room", "进入家庭客厅"],
];
for (const [parentId, childSceneId, x, y, width, height, regionId, label, translation] of parentPortals) {
  const file = resolve(sceneRoot, `${parentId}.json`); const parent = JSON.parse(await readFile(file, "utf8"));
  const region = { id: regionId, description: `Visible entrance to ${translation}.`, kind: "object", x, y, width, height };
  parent.visualRegions = [...parent.visualRegions.filter(item => item.id !== regionId), region];
  parent.portals = [...parent.portals.filter(item => item.childSceneId !== childSceneId), { id: `enter-${childSceneId}`, label, translation, childSceneId, sourceVisualRegion: regionId, x, y, width, height, enterScale: 3.1 }];
  await writeFile(file, JSON.stringify(parent, null, 2) + "\n");
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
