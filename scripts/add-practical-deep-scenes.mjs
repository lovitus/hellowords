import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { customsHallEntrance, customsHallEntranceDescription, customsInspectionEntrance, customsInspectionEntranceDescription } from "./data/airport-arrivals-portals.mjs";

const root = resolve(import.meta.dirname, "..");
const sceneRoot = resolve(root, "public/data/scenes");
const manifestPath = resolve(sceneRoot, "manifest.json");
const SOURCE_WIDTH = 1_672;
const SOURCE_HEIGHT = 941;
const WIDTH = 1_600;
const HEIGHT = 900;
const sx = WIDTH / SOURCE_WIDTH;
const sy = HEIGHT / SOURCE_HEIGHT;
const doIntegrate = !process.argv.includes("--no-integrate");

// Ordinary point coordinates use the 1672x941 source. A tuple ending in
// [width, height, description] uses the final 1600x900 photo and a box centred
// on its point. A word and translation alone keep the term in the index.
const configs = [
  {
    id: "hospital-inpatient-bedspace", title: "Hospital inpatient bedspace", translation: "医院住院床位区",
    subtitle: "Patient bed, bedhead services, bedside equipment, privacy fittings and room furniture",
    semanticRealmId: "body-daily-life",
    parentId: "emergency-department", source: "scripts/assets/hospital-inpatient-bedspace-v1.png",
    sourceSha256: "12545b36661cb09bd7a9c184a9ab2894dc5fb1bd414c0ba3a5e2f082a9ee489a",
    asset: "/scenes/hospital-inpatient-bedspace-premium-v1.jpg", assetSha256: "237730a426a5b8406f6b152f1fd719e98c619685e28616eac4731c71fb4df54f",
    overviewWords: ["Bedspace table support leg", "Bedspace foot-end caster", "Bedspace white pillow", "Bedspace blue blanket"],
    portraitCaptionOffsets: { "Bedspace foot-end caster": [-126, 19] },
    photoReview: "The finished photograph shows a separate overbed-table column, bed casters and a hanging blue blanket. The monitor has a black screen, a silver rim, a wall arm and a wire basket. The pole carries one pump and a clear bag. The cabinet top holds one handled pitcher and one blue-and-white cup. A tissue box, a separate diagnostic unit, concealed mechanisms and the gas identities of the wall fittings cannot be identified in this image and remain index terms.",
    removed: ["patient identity", "diagnosis", "vital signs", "medicine name", "treatment status", "device reading", "brand", "screen text"],
    zones: [
      { id: "bedhead-services", title: "Bedhead services", translation: "床头设备", description: "Explore the bedhead rail, medical gas fittings, patient call controls, lights and wall connections.", x: 650, y: 115, width: 760, height: 300, targetScale: 2.6, labels: [
        ["Bedspace headwall service rail", "床位区床头设备横轨", 1045, 240, 0, [54, 8, "Lower metal channel of the long headwall assembly beneath its service outlets."]],
        ["Bedspace horizontal utility rail", "床位区水平设备轨"],
        ["Bedspace upper wall light", "床位区上方壁灯", 1022, 114, 0, [104, 12, "Rectangular metal lamp housing high above the headboard."]],
        ["Bedspace light diffuser", "床位区灯具扩散罩", 1023, 127, 2, [92, 2, "Illuminated white strip along the underside of the wall lamp."]],
        ["Bedspace oxygen flowmeter", "床位区氧气流量计"],
        ["Bedspace oxygen outlet", "床位区氧气接口"],
        ["Bedspace suction regulator", "床位区负压调节器"],
        ["Bedspace suction canister", "床位区负压收集罐", 889, 270, 2, [18, 28, "Transparent collection canister beneath the blue lid to the left of the round gauge."]],
        ["Bedspace medical-gas outlet", "床位区医用气体接口", 879, 217, 3, [10, 10, "Unoccupied circular wall outlet with a black centre and green surround."]],
        ["Bedspace green gas fitting", "床位区绿色气体接头", 921, 215, 3, [9, 9, "Green face of the projecting fitting immediately below the round gauge."]],
        ["Bedspace yellow gas fitting", "床位区黄色气体接头", 952, 216, 3, [7, 10, "Yellow projecting coupling between the green and pale wall fittings."]],
        ["Bedspace blue gas fitting", "床位区蓝色气体接头"],
        ["Bedspace nurse-call handset", "床位区护士呼叫手柄", 1101, 235, 1, [12, 24, "White pendant with a multicoloured keypad and coiled cord."]],
        ["Bedspace call-cord socket", "床位区呼叫线插座"],
        ["Bedspace hanging call cord", "床位区垂挂呼叫线", 1149, 268, 2, [2, 38, "Vertical red pull cord between its wall plate and teardrop handle."]],
        ["Bedspace red call button", "床位区红色呼叫按钮"],
        ["Bedspace power outlet", "床位区电源插座", 780, 217, 2, [10, 14, "Unoccupied white electrical receptacle just left of the infusion pole."]],
        ["Bedspace data outlet", "床位区数据接口"],
        ["Bedspace wall switch", "床位区墙壁开关", 1004, 210, 2, [5, 4, "Left red rocker at the top of the paired wall outlet plate."]],
        ["Bedspace outlet faceplate", "床位区插座面板", 1211, 221, 3, [13, 20, "White rectangular faceplate of the rightmost electrical receptacle."]],
        ["Bedspace wall-mounted examination light", "床位区壁挂检查灯"],
        ["Bedspace rail end cap", "床位区横轨端盖"],
        ["Bedspace rail mounting bracket", "床位区横轨固定支架"],
        ["Bedspace tubing hook", "床位区管线挂钩"],
        ["Bedspace wall-panel seam", "床位区墙板接缝", 1170, 338, 4, [15, 2, "Horizontal joint behind the cabinet, left of the water pitcher."]],
      ] },
      { id: "mattress-and-linens", title: "Bed and linens", translation: "病床与床品", description: "Inspect the mattress, pillow, sheet, blanket, bed rails and the visible bed upholstery.", x: 800, y: 300, width: 720, height: 450, targetScale: 2.65, labels: [
        ["Inpatient bed mattress", "住院病床床垫"],
        ["Bedspace mattress seam", "床位区床垫缝线"],
        ["Bedspace white pillow", "床位区白色枕头", 1014, 363, 0, [64, 38, "White pillow face between the two raised rails."]],
        ["Bedspace pillowcase edge", "床位区枕套边缘", 992, 402, 3, [24, 2, "Thin lower lip of the pillowcase against the sheet."]],
        ["Bedspace fitted sheet", "床位区床笠"],
        ["Bedspace top sheet", "床位区床单", 1016, 416, 0, [60, 12, "Flat white sheet exposed between the pillow and overbed tabletop."]],
        ["Bedspace blue blanket", "床位区蓝色毯子", 991, 492, 0, [68, 22, "Pale blue blanket beneath the tabletop and left of the footboard."]],
        ["Bedspace blanket fold", "床位区毯子折边", 1017, 516, 2, [10, 8, "Raised fold where the blue blanket turns down over the near bed side."]],
        ["Bedspace blanket hem", "床位区毯子下摆"],
        ["Bedspace mattress corner", "床位区床垫角"],
        ["Bedspace mattress cover", "床位区床垫外罩"],
        ["Bedspace upper bed rail", "床位区上侧护栏", 915, 420, 0],
        ["Bedspace upper rail grip", "床位区上侧护栏握柄", 910, 400, 2],
        ["Bedspace upper rail release", "床位区上侧护栏释放扣"],
        ["Bedspace lower bed rail", "床位区下侧护栏", 949, 597, 0, [8, 14, "Pale near-side rail immediately left of the hanging blue blanket."]],
        ["Bedspace lower rail opening", "床位区下侧护栏开口", 944, 553, 2, [4, 6, "Narrow upper slot in the near-side rail beside the blanket."]],
        ["Bedspace headboard panel", "床位区床头板", 895, 336, 1, [8, 4, "Cream headboard above the rear handhold, between the left side rail and the pillow."]],
        ["Bedspace footboard panel", "床位区床尾板", 1244, 531, 2, [34, 12, "Solid footboard panel below the long opening and above the blue inset."]],
        ["Bedspace bedding tuck", "床位区床单收边"],
        ["Bedspace pillow crease", "床位区枕头褶痕", 1095, 380, 4],
        ["Bedspace sheet drape", "床位区床单垂边", 925, 485, 2, [12, 12, "White sheet hanging below the table and left of the blue blanket."]],
        ["Bedspace bed-corner protector", "床位区床角防护套", 1449, 644, 3, [8, 24, "Pale projecting bumper on the outside corner of the bed frame."]],
        ["Bedspace mattress piping", "床位区床垫滚边"],
        ["Bedspace blanket surface", "床位区毯面", 1250, 497, 1, [84, 12, "Exposed blue fabric inside the long opening across the footboard."]],
        ["Bedspace bed linen fold", "床位区床品折叠边", 1010, 440, 3],
      ] },
      { id: "frame-and-controls", title: "Bed frame and controls", translation: "床架与调节部件", description: "Follow the bed frame, lift mechanism, wheels, brake pedals and visible adjustment controls.", x: 850, y: 570, width: 700, height: 340, targetScale: 2.7, labels: [
        ["Inpatient bed frame", "住院病床床架", 1177, 655, 0, [40, 14, "Front frame rail immediately below the footboard."]],
        ["Bedspace frame side beam", "床位区床架侧梁", 960, 646, 1, [7, 6, "Near-side frame beam running diagonally beneath the side rail."]],
        ["Bedspace frame crossbar", "床位区床架横梁", 1260, 645, 2, [48, 12, "Light crossbar running between the two foot-end bumpers."]],
        ["Bedspace bed base", "床位区病床底座", 1211, 707, 1, [45, 12, "Lower grey base joining the caster uprights beneath the footboard and upper frame."]],
        ["Bedspace hydraulic lift column", "床位区液压升降柱"],
        ["Bedspace lift linkage", "床位区升降连杆"],
        ["Bedspace frame support", "床位区床架支撑杆", 1115, 718, 2, [12, 18, "Short upright bracket attached to the lower bed-frame rail."]],
        ["Bedspace head-end caster", "床位区床头脚轮", 905, 617, 0, [14, 26, "Small bed wheel below the head end of the near-side rail, behind the table column."]],
        ["Bedspace caster fork", "床位区脚轮叉架", 1024, 755, 3, [12, 12, "Light fork descending in front of the left foot-end wheel."]],
        ["Bedspace caster brake pedal", "床位区脚轮刹车踏板"],
        ["Bedspace foot-end caster", "床位区床尾脚轮", 1346, 755, 0, [24, 42, "Right foot-end caster below the lower chassis, including its fork and black wheel."]],
        ["Bedspace rear caster wheel", "床位区后侧脚轮"],
        ["Bedspace wheel hub", "床位区车轮轮毂", 1018, 780, 3, [6, 10, "Dark axle cap on the near face of the left foot-end caster."]],
        ["Bedspace brake linkage", "床位区制动连杆"],
        ["Bedspace bed-height control", "床位区床高调节器"],
        ["Bedspace hand control", "床位区手持调节器"],
        ["Bedspace control cable", "床位区控制线缆"],
        ["Bedspace frame end bracket", "床位区床架端支架", 1430, 647, 3, [10, 20, "Upright bracket where the front crossbar meets the right corner bumper."]],
        ["Bedspace lower chassis", "床位区底盘", 1197, 711, 1, [84, 14, "Long grey lower chassis spanning the two foot-end caster assemblies."]],
        ["Bedspace chassis guard", "床位区底盘护板"],
        ["Bedspace central brake bar", "床位区中央刹车杆"],
        ["Bedspace caster tread", "床位区脚轮胎面", 1050, 784, 3, [4, 12, "Outer black tread along the right edge of the left foot-end wheel."]],
        ["Bedspace bed-support foot", "床位区床架支脚"],
        ["Bedspace actuator housing", "床位区驱动器外壳"],
        ["Bedspace chassis tube joint", "床位区床架管接头", 1287, 709, 1, [12, 18, "Short metal sleeve joining the lower chassis rail to the right caster assembly."]],
      ] },
      { id: "monitor-and-infusion", title: "Monitor and infusion equipment", translation: "监护与输液设备", description: "Explore the silver-framed wall monitor, its wire basket, and the infusion pump and fluid bag on the wheeled stand.", x: 600, y: 50, width: 920, height: 560, targetScale: 2.6, labels: [
        ["Bedspace patient monitor", "床位区患者监护仪", 1283, 202, 0, [24, 5, "Lower housing of the wall-mounted patient monitor below its black screen."]],
        ["Bedspace monitor screen", "床位区监护仪屏幕", 1305, 162, 1, [62, 38, "Black display surface enclosed by the silver monitor housing."]],
        ["Bedspace monitor bezel", "床位区监护仪边框", 1354, 160, 2, [5, 46, "Thin silver vertical border immediately to the right of the black display."]],
        ["Bedspace monitor control knob", "床位区监护仪旋钮"],
        ["Bedspace monitor support arm", "床位区监护仪支臂", 1230, 161, 2, [6, 2, "Upper metal strut between the wall mounting plate and the left edge of the monitor."]],
        ["Bedspace monitor cable", "床位区监护仪线缆", 1256, 245, 3, [2, 15, "Black cable dropping from the left underside of the monitor toward the wire basket."]],
        ["Bedspace monitor equipment basket", "床位区监护设备篮", 1323, 282, 2, [17, 14, "Wire mesh of the basket holding coiled cables beneath the monitor."]],
        ["Bedspace monitor basket rail", "床位区监护设备篮边", 1329, 256, 3, [19, 2, "Upper horizontal rim on the right half of the monitor basket."]],
        ["Bedspace infusion pole", "床位区输液杆", 794, 140, 0, [3, 46, "Narrow chrome pole above the pump, to the left of the hanging bag."]],
        ["Bedspace pole hook", "床位区输液杆挂钩", 838, 90, 2, [2, 4, "Outer bend of the rightmost unused hanging hook on the pole."]],
        ["Bedspace clear fluid bag", "床位区透明输液袋", 816, 143, 1, [16, 31, "Clear rectangular fluid bag to the right of the vertical infusion pole."]],
        ["Bedspace fluid bag port", "床位区输液袋接口", 816, 174, 3, [4, 9, "Short outlet beneath the bag where its narrow line begins."]],
        ["Bedspace infusion tubing", "床位区输液管", 816.5, 208, 1, [2, 12, "Translucent line descending from the fluid bag toward the pump."]],
        ["Bedspace infusion pump", "床位区输液泵", 797, 267, 0, [24, 27, "Front display area of the white pump mounted halfway up the pole."]],
        ["Bedspace pump control panel", "床位区输液泵控制面板", 800, 295, 2, [23, 9, "Coloured keypad below the infusion pump display."]],
        ["Bedspace pump clamp", "床位区输液泵夹"],
        ["Bedspace pump pole bracket", "床位区输液泵杆支架"],
        ["Bedspace mobile equipment stand", "床位区移动设备支架", 793, 473, 0, [5, 70, "Lower upright of the mobile pump stand where it runs down to the wheeled base."]],
        ["Bedspace stand caster", "床位区支架脚轮", 724, 573, 3, [10, 12, "Black twin caster beneath the left leg of the infusion stand."]],
        ["Bedspace stand base", "床位区支架底座", 756, 550, 2, [22, 4, "Leftward black spoke connecting the stand column to the caster."]],
        ["Bedspace sensor lead", "床位区传感器导线"],
        ["Bedspace lead connector", "床位区导线接头"],
        ["Bedspace wall diagnostic unit", "床位区墙挂诊断设备"],
        ["Bedspace diagnostic display", "床位区诊断设备显示窗"],
        ["Bedspace equipment handle", "床位区设备提手"],
      ] },
      { id: "bedside-cabinet", title: "Bedside cabinet and supplies", translation: "床旁柜与用品", description: "Identify the bedside cabinet, drinking vessels and the single support column beneath the overbed table.", x: 875, y: 300, width: 775, height: 460, targetScale: 2.65, labels: [
        ["Bedspace bedside cabinet", "床位区床旁柜", 1270, 409, 0, [52, 15, "Middle wooden front of the freestanding bedside cabinet behind the bed."]],
        ["Bedspace cabinet top", "床位区床旁柜台面", 1265, 359, 1, [19, 4, "Exposed wooden top surface to the right of the pitcher and cup."]],
        ["Bedspace upper drawer", "床位区床旁柜上抽屉", 1235, 381, 1, [25, 12, "Face of the upper wooden drawer to the left of its silver pull."]],
        ["Bedspace lower drawer", "床位区床旁柜下抽屉", 1275, 447, 1, [42, 12, "Wooden lower drawer face below the metal pull and above the footboard."]],
        ["Bedspace drawer pull", "床位区抽屉拉手", 1264, 382, 3, [19, 2, "Horizontal silver handle across the upper drawer front."]],
        ["Bedspace cabinet side panel", "床位区床旁柜侧板", 1192, 398, 2, [17, 33, "Wooden left side of the cabinet between the bed rail and the front corner."]],
        ["Bedspace cabinet plinth", "床位区床旁柜底座"],
        ["Bedspace bedside water jug", "床位区床旁水壶", 1218, 332, 0, [16, 24, "Water-filled transparent pitcher on the left of the bedside cabinet top."]],
        ["Bedspace jug handle", "床位区水壶提手", 1201, 321, 2, [2, 6, "Leftmost vertical section of the clear loop handle on the pitcher."]],
        ["Bedspace drinking tumbler", "床位区饮水杯", 1245, 340, 0, [12, 18, "White body of the blue-topped drinking cup next to the pitcher."]],
        ["Bedspace tumbler rim", "床位区水杯杯口"],
        ["Bedspace bedside tray", "床位区床旁托盘"],
        ["Bedspace tissue box", "床位区纸巾盒"],
        ["Bedspace tissue opening", "床位区纸巾抽口"],
        ["Bedspace bedside carafe", "床位区床旁玻璃壶"],
        ["Bedspace bedside table edge", "床位区床旁台边", 1281, 365, 2, [38, 2, "Narrow front lip of the bedside cabinet top, above the upper drawer."]],
        ["Bedspace table support leg", "床位区床旁桌支腿", 864, 652, 0, [18, 118, "Single grey upright between the wooden overbed tabletop and its separate wheeled foot."]],
        ["Bedspace cabinet handle recess", "床位区柜门凹槽拉手"],
        ["Bedspace cupboard seam", "床位区床旁柜门缝"],
        ["Bedspace bedside wheel", "床位区床旁柜脚轮"],
        ["Bedspace wall shelf", "床位区墙面小搁板"],
        ["Bedspace shelf bracket", "床位区搁板托架"],
        ["Bedspace bedside cup base", "床位区床旁水杯杯底", 1244, 354, 4, [11, 2, "Bottom edge of the white cup where it rests on the cabinet top."]],
        ["Bedspace cabinet corner", "床位区床旁柜转角", 1210, 374, 3, [3, 10, "Left front wooden corner where the cabinet side meets the drawer fronts."]],
        ["Bedspace tabletop grain", "床位区柜台木纹"],
      ] },
      { id: "privacy-and-room", title: "Privacy and room fittings", translation: "隐私设施与病室环境", description: "Inspect the privacy curtain, visitor chair, window, ceiling fittings, door and nearby room surfaces.", x: 0, y: 0, width: 1_672, height: 941, targetScale: 2.5, labels: [
        ["Bedspace privacy curtain", "床位区隐私帘", 710, 420, 0],
        ["Bedspace curtain pleat", "床位区帘褶", 690, 300, 2],
        ["Bedspace curtain track", "床位区帘轨", 720, 17, 1, [8, 2, "Sloping metal track along the top of the blue curtain."]],
        ["Bedspace curtain runner", "床位区帘轨滑件", 724, 24, 3, [3, 3, "Small hanger between the metal track and the mesh curtain heading."]],
        ["Bedspace curtain hem", "床位区帘摆", 644, 574, 2, [10, 2, "Bottom stitched edge of the nearest blue curtain fold."]],
        ["Bedspace visitor chair", "床位区访客椅", 1477, 412, 0, [34, 16, "Blue visitor chair against the wall to the right of the patient bed."]],
        ["Bedspace chair back", "床位区访客椅靠背", 1480, 415, 1],
        ["Bedspace chair armrest", "床位区访客椅扶手", 1514, 429, 2, [12, 4, "Small dark arm pad above the chair's right front leg."]],
        ["Bedspace chair cushion", "床位区访客椅坐垫", 1479, 485, 1, [24, 12, "Exposed dark blue seat to the right of the bed footboard."]],
        ["Bedspace chair leg", "床位区访客椅椅腿", 1507, 567, 3, [3, 40, "Slim metal front leg below the right armrest."]],
        ["Bedspace right window", "床位区右侧窗户", 1600, 260, 0],
        ["Bedspace window glazing", "床位区窗玻璃", 1610, 245, 1],
        ["Bedspace window frame", "床位区窗框", 1560, 190, 2],
        ["Bedspace window sill", "床位区窗台", 1585, 365, 2],
        ["Bedspace ceiling light panel", "床位区天花灯板", 281, 62, 1, [28, 3, "Nearest illuminated rectangular panel above the corridor reception desk."]],
        ["Bedspace recessed ceiling light", "床位区嵌入式顶灯", 373, 101, 2, [14, 2, "Smaller illuminated ceiling fixture behind the foreground corridor light."]],
        ["Bedspace corridor doorway", "床位区走廊门口", 451, 192, 0, [6, 24, "Nearest wooden doorway along the right side of the corridor."]],
        ["Bedspace door handle", "床位区房门把手", 452, 282, 3, [8, 2, "Short horizontal silver lever on the nearest corridor door."]],
        ["Bedspace corridor counter", "床位区走廊接待台", 330, 350, 0],
        ["Bedspace corridor office chair", "床位区走廊办公椅"],
        ["Bedspace corridor monitor", "床位区走廊显示器", 275, 285, 1],
        ["Bedspace corridor plant", "床位区走廊盆栽", 361, 251, 1, [18, 14, "Foliage in the vase on the curved reception desk."]],
        ["Bedspace rolling linen trolley", "床位区移动布草车", 570, 430, 0],
        ["Bedspace trolley shelf", "床位区布草车层架", 580, 440, 2, [20, 3, "Metal shelf immediately below the stack of white folded linen."]],
        ["Bedspace floor tile", "床位区地砖", 980, 870, 1],
      ] },
    ],
  },
  {
    id: "office-reception-lobby", title: "Office reception lobby", translation: "写字楼接待大厅",
    subtitle: "Reception desk, visitor check-in, access gates, lifts and waiting furniture",
    workflow: [
      ["new hire", "新员工", "concept"],
      ["first day of work", "入职第一天", "concept"],
      ["employee orientation", "新员工培训", "concept"],
      ["onboarding checklist", "入职事项清单", "concept"],
      ["human resources", "人力资源部", "concept"],
      ["line manager", "直属主管", "concept"],
      ["employee number", "员工编号", "concept"],
      ["temporary access pass", "临时通行证", "concept"],
      ["badge photo", "工牌照片", "concept"],
      ["assigned desk", "指定工位", "concept"],
      ["collect my badge", "领取工牌", "process"],
      ["sign the attendance sheet", "在签到表上签名", "process"],
      ["meet the team", "认识团队成员", "process"],
      ["activate my access card", "激活门禁卡", "process"],
    ],
    semanticRealmId: "people-society",
    parentId: "office-building", source: "scripts/assets/office-reception-lobby-v1.png",
    sourceSha256: "9a255aeea385fd72b0d1b028d3918e4f76069d065293b07eae0328d80ff1f8ba",
    asset: "/scenes/office-reception-lobby-premium-v1.jpg", assetSha256: "f2db98876ee462b82b684d01308ea4250d5e1c9bc8a7abeb2cc2d13984025ad1",
    removed: ["visitor identity", "company name", "access permission", "meeting status", "screen content", "security status", "brand", "written signage"],
    zones: [
      { id: "reception-desk", title: "Reception desk", translation: "接待台", description: "Explore the curved reception counter, desktop equipment, drawer units, desk panels and visitor-facing edge.", x: 0, y: 330, width: 660, height: 600, targetScale: 2.55, labels: [
        ["Lobby curved reception desk", "大厅弧形接待台", 255, 560, 0], ["Lobby reception countertop", "大厅接待台台面", 250, 530, 0], ["Lobby counter front panel", "大厅柜台前板", 245, 675, 1], ["Lobby desk transaction edge", "大厅接待台交接边", 435, 520, 2], ["Lobby desk curved return", "大厅柜台弧形侧翼", 500, 590, 1], ["Lobby desk timber slats", "大厅柜台木饰条", 210, 690, 2], ["Reception-counter base trim", "大厅柜台踢脚底座", 260, 800, 2], ["Lobby receptionist monitor", "大厅前台显示器", 195, 405, 0], ["Lobby monitor screen", "大厅显示器屏幕", 195, 385, 1], ["Lobby monitor stand", "大厅显示器支架", 200, 435, 2], ["Lobby desk telephone", "大厅前台电话", 370, 430, 0], ["Lobby telephone handset", "大厅电话听筒", 365, 410, 2], ["Lobby telephone keypad", "大厅电话按键区", 382, 438, 3], ["Lobby visitor check-in tablet", "大厅访客登记平板", 465, 430, 0], ["Lobby tablet screen", "大厅登记平板屏幕", 465, 420, 2], ["Lobby tablet support stand", "大厅平板支架", 465, 455, 2], ["Lobby stationery cup", "大厅文具杯", 545, 440, 0], ["Lobby desk pens", "大厅桌面签字笔", 545, 425, 2], ["Lobby document tray", "大厅文件托盘", 75, 495, 0], ["Lobby stacked paper tray", "大厅叠层文件盘", 75, 475, 2], ["Lobby counter corner", "大厅柜台转角", 45, 590, 2], ["Lobby countertop stone edge", "大厅台面石材边", 310, 525, 3], ["Lobby drawer pedestal", "大厅抽屉柜", 90, 750, 1], ["Lobby drawer handle", "大厅抽屉拉手", 85, 765, 3], ["Lobby desk chair", "大厅前台办公椅", 245, 480, 1],
      ] },
      { id: "entry-and-check-in", title: "Entrance and visitor check-in", translation: "入口与访客登记", description: "Inspect the glass entry doors, mullions, floor mat, door hardware, check-in stand and entrance glazing.", x: 270, y: 40, width: 550, height: 520, targetScale: 2.6, labels: [
        ["Lobby glass entrance doors", "大厅玻璃入口门", 480, 260, 0], ["Lobby left entrance door", "大厅左侧入口门", 405, 285, 1], ["Lobby right entrance door", "大厅右侧入口门", 545, 285, 1], ["Lobby door pull handle", "大厅门拉手", 520, 290, 2], ["Lobby door pivot hinge", "大厅门轴铰链", 585, 260, 3], ["Lobby door frame", "大厅入口门框", 360, 240, 1], ["Lobby glazing mullion", "大厅玻璃竖框", 455, 220, 2], ["Lobby transom window", "大厅入口上亮窗", 480, 115, 1], ["Lobby door closer", "大厅闭门器", 480, 170, 3], ["Lobby glass panel", "大厅入口玻璃板", 620, 220, 1], ["Lobby check-in kiosk", "大厅访客登记机", 470, 390, 0], ["Lobby kiosk screen bezel", "大厅登记机屏幕边框", 470, 365, 2], ["Lobby kiosk pedestal", "大厅登记机立柱", 470, 430, 2], ["Lobby entry floor mat", "大厅入口地垫", 465, 460, 0], ["Lobby mat bound edge", "大厅地垫包边", 350, 480, 3], ["Lobby vestibule floor tile", "大厅门厅地砖", 670, 455, 1], ["Lobby entrance threshold", "大厅入口门槛", 480, 365, 3], ["Lobby door bottom rail", "大厅门底横档", 480, 345, 3], ["Lobby overhead entrance sensor", "大厅入口感应器", 470, 155, 2], ["Lobby metal door stile", "大厅金属门挺", 540, 230, 3], ["Lobby glazing gasket", "大厅玻璃密封条", 525, 245, 4], ["Lobby entrance wall panel", "大厅入口墙板", 315, 245, 2], ["Lobby check-in stand foot", "大厅登记台底脚", 470, 470, 3], ["Lobby visitor counter bell", "大厅访客柜台铃", 425, 450, 2], ["Lobby glass door reflection", "大厅玻璃门反光面", 600, 300, 4],
      ] },
      { id: "access-gates", title: "Access gates", translation: "门禁闸机", description: "Explore the lobby turnstiles, glass flaps, card readers, steel posts and lane floor markers.", x: 690, y: 275, width: 680, height: 430, targetScale: 2.65, labels: [
        ["Lobby access turnstile", "大厅门禁闸机", 980, 445, 0], ["Lobby stainless gate pedestal", "大厅不锈钢闸机柱", 940, 470, 1], ["Lobby glass swing flap", "大厅玻璃摆闸挡板", 1000, 405, 0], ["Lobby glass flap edge", "大厅玻璃挡板边", 1015, 405, 2], ["Lobby card reader", "大厅门禁读卡器", 960, 365, 0], ["Lobby reader display", "大厅读卡器显示窗", 960, 360, 2], ["Lobby reader housing", "大厅读卡器外壳", 960, 370, 2], ["Lobby gate top cover", "大厅闸机顶盖", 950, 340, 2], ["Lobby gate side panel", "大厅闸机侧板", 950, 450, 2], ["Lobby gate base plate", "大厅闸机底板", 945, 535, 3], ["Lobby gate lane divider", "大厅闸机通道隔板", 1110, 420, 1], ["Lobby gate lane glass", "大厅闸机通道玻璃", 1130, 410, 1], ["Lobby lane stainless post", "大厅通道不锈钢立柱", 850, 460, 0], ["Lobby lane post cap", "大厅通道立柱顶帽", 850, 355, 2], ["Lobby lane post foot", "大厅通道立柱底脚", 850, 515, 3], ["Lobby brushed steel post", "大厅拉带不锈钢柱", 760, 450, 0], ["Lobby post circular base", "大厅立柱圆形底座", 760, 500, 2], ["Lobby queue belt", "大厅排队隔离带", 805, 370, 1], ["Lobby queue belt cassette", "大厅隔离带卷盒", 850, 360, 2], ["Lobby access lane tile", "大厅门禁通道地砖", 1000, 585, 1], ["Lobby tactile floor strip", "大厅地面导向条", 915, 580, 2], ["Lobby gate control pedestal", "大厅闸机控制柱", 1260, 460, 1], ["Lobby control panel", "大厅闸机控制面板", 1260, 430, 2], ["Lobby gate hinge", "大厅闸机铰链", 1030, 415, 3], ["Lobby gate floor anchor", "大厅闸机地面固定件", 985, 540, 3],
      ] },
      { id: "lifts-and-wayfinding", title: "Lifts and service core", translation: "电梯与设备核心", description: "Inspect the lift doors, call panel, floor indicator, door track, lobby wall and surrounding finishes.", x: 1030, y: 40, width: 470, height: 525, targetScale: 2.6, labels: [
        ["Lobby passenger lift", "大厅客用电梯", 1230, 285, 0], ["Lobby left lift door", "大厅左侧电梯门", 1175, 285, 1], ["Lobby right lift door", "大厅右侧电梯门", 1280, 285, 1], ["Lobby lift door seam", "大厅电梯门缝", 1230, 290, 2], ["Lobby lift header", "大厅电梯门楣", 1230, 205, 2], ["Lobby lift call panel", "大厅电梯呼梯面板", 1345, 315, 0], ["Lobby call button", "大厅电梯呼叫按钮", 1345, 322, 2], ["Lobby floor indicator", "大厅电梯楼层指示器", 1345, 285, 2], ["Lobby lift sill", "大厅电梯门槛", 1230, 365, 2], ["Lobby lift reveal", "大厅电梯门洞侧壁", 1120, 285, 2], ["Lobby right passenger lift", "大厅右侧客梯", 1380, 285, 0], ["Lobby second lift door", "大厅第二部电梯门", 1400, 285, 1], ["Lobby second call button", "大厅第二部电梯按钮", 1440, 320, 2], ["Lobby lift wall cladding", "大厅电梯墙面饰板", 1090, 260, 1], ["Lobby stone wall joint", "大厅石材墙缝", 1100, 210, 3], ["Lobby vertical wall light", "大厅竖向墙灯", 1070, 235, 2], ["Lobby wall light diffuser", "大厅墙灯扩散罩", 1070, 235, 3], ["Lobby lift ceiling recess", "大厅电梯顶棚凹槽", 1240, 150, 3], ["Lobby ceiling downlight", "大厅天花筒灯", 1180, 80, 2], ["Lobby ceiling air diffuser", "大厅天花送风口", 1280, 70, 2], ["Lobby lift-door track", "大厅电梯门导轨", 1230, 195, 3], ["Lobby wall corner trim", "大厅墙角收边条", 1090, 320, 3], ["Lobby elevator cab edge", "大厅电梯轿厢边", 1230, 320, 4], ["Lobby service-core floor tile", "大厅设备核心区地砖", 1340, 470, 1], ["Lobby wall panel seam", "大厅墙面板接缝", 1460, 200, 4],
      ] },
      { id: "visitor-waiting", title: "Visitor waiting area", translation: "访客等候区", description: "Explore the visitor sofa, lounge chairs, coffee table, rug, indoor plant, coat stand and umbrella holder.", x: 1230, y: 150, width: 442, height: 780, targetScale: 2.55, labels: [
        ["Lobby visitor sofa", "大厅访客沙发", 1550, 650, 0], ["Lobby sofa back cushion", "大厅沙发靠垫", 1550, 605, 1], ["Lobby sofa seat cushion", "大厅沙发坐垫", 1550, 680, 1], ["Lobby sofa armrest", "大厅沙发扶手", 1640, 650, 2], ["Lobby sofa metal leg", "大厅沙发金属脚", 1560, 750, 3], ["Lobby lounge chair", "大厅休闲椅", 1490, 820, 0], ["Lobby chair arm", "大厅休闲椅扶手", 1530, 800, 2], ["Lobby chair cushion", "大厅休闲椅坐垫", 1490, 825, 1], ["Lobby coffee table", "大厅茶几", 1360, 730, 0], ["Lobby coffee-table top", "大厅茶几台面", 1360, 700, 1], ["Lobby table metal frame", "大厅茶几金属框", 1350, 760, 2], ["Lobby table leg", "大厅茶几桌腿", 1370, 785, 3], ["Lobby waiting-area rug", "大厅等候区地毯", 1430, 820, 0], ["Lobby rug border", "大厅地毯边缘", 1320, 800, 2], ["Lobby potted plant", "大厅盆栽", 1320, 585, 0], ["Lobby plant leaves", "大厅植物叶片", 1320, 555, 2], ["Lobby planter pot", "大厅花盆", 1320, 625, 1], ["Lobby coat stand", "大厅衣帽架", 1500, 300, 0], ["Lobby coat-stand hook", "大厅衣帽架挂钩", 1500, 205, 2], ["Lobby umbrella holder", "大厅雨伞筒", 1500, 405, 0], ["Lobby umbrella handle", "大厅雨伞把手", 1515, 355, 2], ["Lobby floor vase", "大厅落地花瓶", 1320, 625, 3], ["Lobby lounge chair leg", "大厅休闲椅椅腿", 1455, 880, 3], ["Lobby waiting-zone tile", "大厅等候区地砖", 1260, 860, 1], ["Lobby foreground chair arm pad", "大厅前景休闲椅扶手垫", 1530, 815, 2],
      ] },
      { id: "glazing-and-interior", title: "Glazing and interior details", translation: "玻璃与室内细节", description: "Inspect the glazed facade, interior plant, ceiling lights, floor joints, bench seating and architectural finishes.", x: 0, y: 0, width: 1_672, height: 941, targetScale: 2.5, labels: [
        ["Lobby glazed facade", "大厅玻璃幕墙", 700, 170, 0], ["Lobby facade transom", "大厅幕墙上横窗", 640, 100, 1], ["Lobby window mullion", "大厅窗户竖梃", 690, 225, 2], ["Lobby horizontal glazing bar", "大厅玻璃横档", 600, 205, 2], ["Lobby exterior planter", "大厅窗边花盆", 835, 310, 0], ["Lobby planter foliage", "大厅花盆枝叶", 835, 265, 1], ["Lobby interior palm", "大厅室内棕榈", 830, 280, 0], ["Lobby palm frond", "大厅棕榈叶", 800, 230, 2], ["Lobby palm planter", "大厅棕榈花盆", 830, 340, 1], ["Lobby ceiling strip light", "大厅天花线性灯", 1000, 35, 1], ["Lobby recessed spot light", "大厅嵌入式射灯", 720, 28, 2], ["Lobby ceiling air grille", "大厅天花回风格栅", 690, 35, 3], ["Lobby stone floor tile", "大厅石材地砖", 800, 710, 0], ["Lobby floor grout joint", "大厅地砖缝", 760, 775, 3], ["Lobby floor tile junction", "大厅地砖交汇点", 960, 720, 2], ["Lobby polished floor edge", "大厅抛光地面边缘", 680, 840, 2], ["Lobby window bench", "大厅窗边长椅", 960, 315, 0], ["Lobby bench seat", "大厅长椅坐面", 950, 330, 1], ["Lobby bench support", "大厅长椅支架", 950, 365, 3], ["Lobby wall stone panel", "大厅石材墙板", 1060, 340, 1], ["Lobby timber wall slat", "大厅木墙饰条", 90, 200, 2], ["Lobby ceiling timber slat", "大厅天花木饰条", 105, 25, 2], ["Lobby hanging pendant", "大厅吊灯", 790, 175, 1], ["Lobby pendant shade", "大厅吊灯灯罩", 790, 180, 2], ["Lobby interior glass partition", "大厅室内玻璃隔断", 700, 460, 0],
      ] },
    ],
  },
  {
    id: "airport-customs-hall", title: "Airport customs hall", translation: "机场海关大厅",
    subtitle: "Arrivals channels, inspection desks, screening equipment, queue barriers and exits",
    semanticRealmId: "objects-technology",
    parentId: "baggage-claim", source: "scripts/assets/airport-customs-hall-v1.png",
    sourceSha256: "8477fb962d93eeca3189af30ed02fa7013be11b248c37a9de293a42d600e0703",
    asset: "/scenes/airport-customs-hall-premium-v1.jpg", assetSha256: "123816c93796df56223b3e50aa3c1cd696fa9ca7747f5c904e4c04132d4c4e40",
    photoReview: "Reviewed against the 1600 × 900 arrivals hall. The foreground platform is a baggage scale. The trolleys are empty and the right-hand counter has no visible telephone or card terminal. Those terms remain in the index.",
    overviewWords: ["luggage scale platform", "Customs overhead green signal", "Customs X-ray scanner", "Customs inspection counter", "Customs rubber floor mat", "Customs nested luggage trolley", "Customs overhead red signal", "Customs arrivals exit doors", "Customs nested tray rack", "indoor ornamental tree"],
    removed: ["traveller identity", "declaration content", "inspection result", "legal status", "item contents", "staff action", "screen text", "brand"],
    zones: [
      { id: "arrival-channels", title: "Arrivals channels", translation: "入境通道", description: "Follow the painted floor routes to the matching green and red overhead signals.", x: 625, y: 70, width: 685, height: 855, targetScale: 2.6, labels: [
        ["Customs lane floor divider", "海关通道地面分界线"],
        ["Customs green channel", "海关绿色通道", 700, 583, 0, [14, 36]],
        ["Customs red channel", "海关红色通道", 1051, 651, 0, [14, 25]],
        ["Customs green floor stripe", "海关绿色地面引导线", 712, 730, 1, [22, 40]],
        ["Customs red floor stripe", "海关红色地面引导线", 1163, 817, 1, [22, 30]],
        ["Customs channel floor tile", "海关通道地砖", 819, 650, 1, [50, 36]],
        ["Customs channel tile joint", "海关通道地砖缝"],
        ["Customs overhead green signal", "海关顶部绿色信号灯", 733, 125, 0, [15, 15]],
        ["Customs green signal lens", "海关绿灯灯罩"],
        ["Customs overhead red signal", "海关顶部红色信号灯", 988, 126, 0, [15, 15]],
        ["Customs red signal lens", "海关红灯灯罩"],
        ["Customs lane header panel", "海关通道顶部面板", 1041, 122, 1, [45, 17]],
        ["Customs lane divider", "海关通道隔板"],
        ["Customs glass lane partition", "海关玻璃通道隔断"],
        ["Customs partition top rail", "海关隔断顶部横杆"],
        ["Customs partition metal post", "海关隔断金属立柱"],
        ["Customs channel gate", "海关通道闸门", 885, 360, 0, [18, 50]],
        ["Customs gate control box", "海关闸门控制盒"],
        ["Customs retractable belt", "海关伸缩隔离带", 944, 359, 1, [13, 4]],
        ["Customs queue post", "海关排队柱", 977, 458, 0, [6, 65]],
        ["Customs queue-post cap", "海关排队柱顶帽", 978, 369, 2, [7, 10]],
        ["Customs queue-post base", "海关排队柱底座", 979, 537, 2, [35, 7]],
        ["Customs lane floor marker", "海关通道地面标记"],
        ["Customs glass divider upright", "海关玻璃隔断立柱"],
        ["Customs floor tile corner", "海关地砖转角"],
        ["customs declaration", "海关申报"],
        ["goods to declare", "有物品申报"],
        ["nothing to declare", "无物品申报"],
        ["duty-free allowance", "免税额度"],
        ["personal effects", "个人物品"],
        ["customs duty", "关税"],
        ["declaration form", "申报单"],
        ["declare goods", "申报物品"],
        ["proof of purchase", "购买凭证"],
      ] },
      { id: "screening-conveyor", title: "Baggage screening conveyor", translation: "行李检查传送带", description: "Explore the scanner, its rollers, the worktable and the stacked trays.", x: 0, y: 235, width: 680, height: 600, targetScale: 2.65, labels: [
        ["Customs X-ray scanner", "海关X光检查机", 392, 308, 0, [13, 60]],
        ["Customs scanner tunnel", "海关检查机通道口", 432, 280, 1, [32, 20]],
        ["Customs tunnel curtain", "海关通道防护帘", 521, 337, 2, [22, 35]],
        ["Customs scanner housing", "海关检查机外壳", 498, 254, 1, [38, 8]],
        ["Customs conveyor belt", "海关传送带", 467, 392, 0, [25, 8]],
        ["Customs conveyor roller", "海关传送滚筒", 452, 425, 2, [36, 2]],
        ["Customs belt side rail", "海关传送带侧栏", 545, 394, 2, [5, 14]],
        ["Customs tray conveyor", "海关托盘传送带"],
        ["Customs grey inspection tray", "海关灰色检查托盘", 64, 349, 1, [60, 4]],
        ["Customs tray lip", "海关托盘边沿", 77, 380, 3, [40, 2]],
        ["Customs tray return track", "海关托盘回送轨道"],
        ["Customs steel conveyor frame", "海关传送机钢架", 514, 470, 2, [7, 13]],
        ["Customs conveyor leg", "海关传送机支腿", 522, 518, 3, [8, 27]],
        ["Customs equipment foot", "海关设备支脚", 521, 548, 3, [13, 3]],
        ["Customs scanner control housing", "海关检查机控制外壳"],
        ["Customs yellow scanner button", "海关检查机黄色按钮", 571, 316, 3, [8, 8]],
        ["Customs scanner side vent", "海关检查机侧面散热口"],
        ["Customs nested tray rack", "海关叠放托盘架", 48, 648, 0, [36, 5]],
        ["Customs tray-rack side rail", "海关托盘架侧栏", 119, 569, 1, [6, 60]],
        ["Customs tray-rack foot", "海关托盘架支脚", 123, 742, 2, [18, 5]],
        ["Customs inspection worktop", "海关检查工作台", 286, 451, 0, [70, 12]],
        ["Customs worktop edge", "海关工作台边缘", 340, 472, 2, [30, 4]],
        ["Customs worktable support", "海关工作台支架", 243, 530, 2, [7, 50]],
        ["Customs rubber floor mat", "海关橡胶地垫", 369, 705, 0, [75, 25]],
        ["Customs scanner cable", "海关检查机电缆"],
        ["inspection table shelf", "检查台下层搁板", 336, 623, 1, [40, 18]],
        ["tray trolley caster", "托盘车脚轮", 35, 740, 3, [12, 17]],
        ["scanner cabinet caster", "检查机柜脚轮", 633, 472, 4, [8, 8]],
      ] },
      { id: "inspection-desks", title: "Inspection desks", translation: "检查柜台", description: "Explore the steel counter, computer monitor, chair and glass screen.", x: 1080, y: 150, width: 410, height: 420, targetScale: 2.6, labels: [
        ["Customs inspection counter", "海关检查柜台", 1234, 441, 0, [40, 48]],
        ["Customs counter worktop", "海关柜台台面", 1101, 324, 1, [14, 3]],
        ["Customs counter front panel", "海关柜台前板", 1350, 465, 1, [24, 45]],
        ["Customs counter side return", "海关柜台侧翼", 1106, 435, 2, [19, 33]],
        ["Customs inspection workstation", "海关检查工作站"],
        ["Customs desk monitor", "海关柜台显示器", 1151, 288, 0, [24, 16]],
        ["Customs monitor frame", "海关显示器边框", 1181, 287, 2, [3, 12]],
        ["Customs monitor stand", "海关显示器支架", 1153, 321, 2, [6, 6]],
        ["Customs keyboard", "海关键盘"],
        ["Customs desk telephone", "海关柜台电话"],
        ["Customs telephone handset", "海关电话听筒"],
        ["Customs card terminal", "海关刷卡终端"],
        ["Customs terminal screen", "海关终端屏幕"],
        ["Customs document tray", "海关文件托盘"],
        ["Customs tray divider", "海关托盘隔片"],
        ["Customs empty inspection tray", "海关空检查盘"],
        ["Customs tray stack", "海关托盘叠"],
        ["Customs desk privacy screen", "海关柜台防护屏", 1354, 224, 0, [41, 36]],
        ["Customs clear counter shield", "海关柜台透明隔板"],
        ["Customs shield support foot", "海关隔板支脚"],
        ["Customs counter pedestal", "海关柜台支座"],
        ["Customs desk cable grommet", "海关桌面走线孔"],
        ["Customs counter corner guard", "海关柜台护角"],
        ["Customs visitor-side rail", "海关访客侧扶栏"],
        ["Customs counter base trim", "海关柜台底部饰条", 1301, 521, 3, [20, 5]],
        ["customs desk chair", "海关柜台座椅", 1230, 317, 0, [28, 12], "customs-officer-s-chair"],
        ["counter screen frame", "柜台隔板边框", 1394, 242, 2, [3, 25]],
      ] },
      { id: "trolleys-and-luggage", title: "Trolleys and baggage scale", translation: "行李车与行李秤", description: "Inspect the nested trolleys and the low weighing platform beside them.", x: 1360, y: 330, width: 312, height: 465, targetScale: 2.6, labels: [
        ["Customs nested luggage trolley", "海关叠放行李车", 1492, 469, 0, [20, 26]],
        ["Customs trolley basket", "海关行李车篮筐", 1551, 429, 1, [14, 15]],
        ["Customs trolley handle", "海关行李车把手", 1430, 367, 1, [18, 4]],
        ["Customs trolley grip", "海关行李车握把", 1464, 377, 2, [9, 5]],
        ["Customs trolley frame", "海关行李车车架", 1527, 493, 1, [4, 32]],
        ["Customs trolley front wheel", "海关行李车前轮"],
        ["Customs trolley rear wheel", "海关行李车后轮"],
        ["Customs trolley caster fork", "海关行李车脚轮叉架", 1505, 579, 3, [7, 11]],
        ["Customs trolley base platform", "海关行李车底板"],
        ["Customs trolley bumper", "海关行李车防撞条"],
        ["Customs black suitcase", "海关黑色行李箱"],
        ["Customs suitcase shell", "海关行李箱外壳"],
        ["Customs suitcase corner guard", "海关行李箱护角"],
        ["Customs suitcase wheel", "海关行李箱脚轮"],
        ["Customs suitcase pull handle", "海关行李箱拉杆把手"],
        ["Customs canvas duffel bag", "海关帆布旅行袋"],
        ["Customs duffel shoulder strap", "海关旅行袋肩带"],
        ["Customs duffel zipper", "海关旅行袋拉链"],
        ["Customs trolley bay rail", "海关行李车停放栏"],
        ["Customs trolley bay wheel stop", "海关行李车轮挡"],
        ["Customs trolley basket rim", "海关行李车篮筐边", 1467, 397, 2, [15, 2]],
        ["Customs basket wire grid", "海关车篮金属网格", 1481, 427, 3, [9, 12]],
        ["Customs trolley handlebar joint", "海关行李车把手接头", 1527, 388, 3, [6, 8]],
        ["Customs trolley side brace", "海关行李车侧撑杆", 1505, 555, 3, [14, 4]],
        ["Customs suitcase zipper pull", "海关行李箱拉链头"],
        ["luggage scale platform", "行李秤台面", 1450, 658, 0, [72, 20]],
        ["luggage scale display", "行李秤显示屏", 1390, 405, 1, [21, 8]],
        ["scale display post", "秤表立柱", 1390, 522, 2, [7, 60]],
        ["platform scale foot", "台秤支脚", 1551, 717, 4, [10, 4]],
        ["luggage trolley wheel", "行李车车轮", 1547, 609, 1, [9, 12]],
      ] },
      { id: "arrival-exit", title: "Arrivals exit and glazing", translation: "入境出口与玻璃门", description: "Look through the glass exit doors and find the planter, seats and ceiling camera.", x: 850, y: 0, width: 822, height: 460, targetScale: 2.55, labels: [
        ["Customs arrivals exit doors", "海关入境出口门", 948, 212, 0, [14, 39]],
        ["Customs exit left door", "海关出口左门", 925, 241, 1, [13, 26]],
        ["Customs exit right door", "海关出口右门", 1008, 246, 1, [14, 26]],
        ["Customs door pull handle", "海关出口门拉手"],
        ["Customs exit door frame", "海关出口门框", 1054, 211, 2, [4, 39]],
        ["Customs exit glass panel", "海关出口玻璃板", 1005, 211, 1, [21, 27]],
        ["Customs door horizontal rail", "海关出口门横档", 1009, 347, 2, [32, 3]],
        ["Customs door vertical stile", "海关出口门竖挺", 978, 233, 2, [4, 38]],
        ["Customs automatic door sensor", "海关自动门感应器", 973, 169, 3, [11, 3]],
        ["Customs overhead door track", "海关自动门导轨"],
        ["Customs door threshold", "海关出口门槛", 1001, 408, 2, [28, 3]],
        ["Customs lobby wall clock", "海关大厅挂钟"],
        ["Customs clock face", "海关时钟表盘"],
        ["Customs clock rim", "海关时钟外圈"],
        ["Customs security camera", "海关监控摄像头", 1407, 10, 0, [25, 9]],
        ["Customs camera dome", "海关摄像头半球罩", 1408, 22, 2, [11, 7, "Dark lens cover beneath the right-hand ceiling camera."]],
        ["Customs high clerestory window", "海关高侧窗", 1247, 151, 1, [28, 10]],
        ["Customs window mullion", "海关窗户竖框", 1247, 219, 2, [4, 35]],
        ["Customs upper glazing bar", "海关上窗横档", 1234, 161, 2, [25, 2]],
        ["Customs exit-side wall panel", "海关出口侧墙板", 1504, 154, 1, [50, 31]],
        ["Customs waiting bench", "海关等候长椅", 1531, 314, 0, [18, 18]],
        ["Customs bench seat", "海关长椅坐面", 1550, 338, 1, [14, 4]],
        ["Customs bench leg", "海关长椅椅腿", 1500, 355, 3, [4, 7]],
        ["Customs exit floor tile", "海关出口地砖", 996, 425, 1, [20, 10]],
        ["Customs fixed sidelight pane", "海关出口侧窗玻璃"],
        ["customs hall planter", "海关大厅花盆", 1442, 328, 1, [28, 40]],
        ["indoor ornamental tree", "室内观赏树", 1457, 254, 0, [45, 40]],
        ["exit door header", "出口门上框", 1003, 167, 3, [28, 4]],
        ["way out", "出口"],
        ["arrivals area", "抵达区"],
      ] },
      { id: "queue-and-room", title: "Queue and hall fittings", translation: "排队区与大厅设施", description: "Explore the queue posts, ceiling fixtures, glass partitions, side desk, wall panels and open circulation space.", x: 0, y: 0, width: 1_672, height: 941, targetScale: 2.5, labels: [
        ["Arrivals queue barrier", "海关排队隔离栏", 1264, 368, 0, [24, 5]],
        ["Customs barrier post", "海关隔离柱", 1327, 480, 1, [6, 48]],
        ["Customs barrier belt", "海关隔离带", 1214, 357, 1, [15, 4]],
        ["Customs barrier post base", "海关隔离柱底座", 1322, 623, 2, [30, 5]],
        ["Customs second queue post", "海关第二根排队柱", 1196, 447, 0, [5, 38]],
        ["Customs queue-post belt clip", "海关隔离带卡扣", 1196, 353, 3, [7, 7]],
        ["Customs side inspection desk", "海关侧边检查桌"],
        ["Customs side desk support", "海关侧桌支架", 433, 586, 2, [6, 35]],
        ["Customs metal chair", "海关金属椅"],
        ["Customs chair seat", "海关金属椅座面"],
        ["Customs chair backrest", "海关金属椅靠背"],
        ["Customs ceiling light panel", "海关天花灯板"],
        ["Customs recessed downlight", "海关嵌入式筒灯"],
        ["Customs ceiling air diffuser", "海关天花送风口"],
        ["Customs ceiling access panel", "海关天花检修板"],
        ["Customs structural column", "海关结构立柱", 95, 81, 0, [54, 80]],
        ["Customs column base", "海关立柱底座"],
        ["Customs glass partition wall", "海关玻璃隔断墙", 195, 237, 0, [50, 56]],
        ["Customs partition glazing", "海关隔断玻璃", 232, 298, 1, [27, 34]],
        ["Customs glass partition stile", "海关隔断竖框", 282, 211, 2, [4, 45]],
        ["Customs wall skirting", "海关墙脚线"],
        ["Customs stainless wall trim", "海关不锈钢墙边条"],
        ["Customs hall floor joint", "海关大厅地面接缝"],
        ["Customs open circulation floor", "海关大厅通行地面", 829, 821, 0, [70, 55]],
        ["Customs queue-lane carpet mat", "海关排队区地垫"],
        ["queue post base plate", "排队柱底板", 754, 568, 3, [32, 6]],
        ["linear ceiling light", "条形顶灯", 824, 67, 1, [65, 2]],
        ["ceiling ventilation grille", "天花板通风格栅", 192, 32, 4, [14, 3]],
        ["customs clearance", "清关"],
        ["arriving passenger", "入境旅客"],
      ] },
    ],
  },
];

const integrations = [
  { parentId: "airport-customs-hall", childId: customsInspectionEntrance.childSceneId, title: "Customs baggage examination", description: customsInspectionEntranceDescription, portal: customsInspectionEntrance },
  { parentId: "emergency-department", childId: "hospital-inpatient-bedspace", title: "Hospital inpatient bedspace", description: "A clear patch over the visible examination couch in the right-hand emergency-department bay", portal: { id: "enter-hospital-inpatient-bedspace", label: "Explore the inpatient bedspace", translation: "探索住院床位区", childSceneId: "hospital-inpatient-bedspace", sourceVisualRegion: "portal-hospital-inpatient-bedspace", x: 1_220, y: 660, width: 70, height: 70, enterScale: 3.35 } },
  { parentId: "office-building", childId: "office-reception-lobby", title: "Office reception lobby", description: "The fluted wood face of the curved reception counter in the left foreground.", portal: { id: "enter-office-reception-lobby", label: "Explore the reception lobby", translation: "探索接待大厅", childSceneId: "office-reception-lobby", sourceVisualRegion: "portal-office-reception-lobby", portraitMarker: { x: 254, y: 731 }, x: 170, y: 663, width: 180, height: 70, enterScale: 3.3 } },
  { parentId: "office-reception-lobby", childId: "office-elevator-car", title: "Office elevator car", description: "Passenger-lift doors and adjacent call panel in the office reception lobby", portal: { id: "enter-office-elevator-car", label: "Enter the office elevator", translation: "进入写字楼电梯", childSceneId: "office-elevator-car", sourceVisualRegion: "portal-office-elevator-car", x: 1_044, y: 183, width: 152, height: 180, enterScale: 3.3 } },
  { parentId: "baggage-claim", childId: customsHallEntrance.childSceneId, title: "Airport customs hall", description: customsHallEntranceDescription, portal: customsHallEntrance },
];

function hash(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function slug(value) { return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function point(value, axis) { return Number((value * (axis === "x" ? sx : sy)).toFixed(6)); }
function rect(value) { return { x: point(value.x, "x"), y: point(value.y, "y"), width: point(value.width, "x"), height: point(value.height, "y") }; }

function buildScene(config) {
  const labels = []; const visualRegions = []; const detailZones = []; const relatedWords = []; let sequence = 0;
  const overviewWords = config.overviewWords ?? [];
  for (const zone of config.zones) {
    const labelIds = [];
    for (const [word, translation, x, y, minLevel, photoBox, stableSlug = slug(word)] of zone.labels) {
      const id = `${config.id}-${stableSlug}`;
      const originalPriority = Number((1 + sequence / 1000).toFixed(6));
      sequence += 1;
      if (x === undefined) {
        relatedWords.push({ id, word, translation });
        continue;
      }
      const regionId = `${config.id}-region-${stableSlug}`;
      const overviewIndex = overviewWords.indexOf(word);
      const priority = overviewIndex < 0 ? originalPriority : (overviewIndex + 1) / 10;
      const center = photoBox ? { x, y } : { x: point(x, "x"), y: point(y, "y") };
      const portraitCaptionOffset = config.portraitCaptionOffsets?.[word];
      labels.push({ id, ...(portraitCaptionOffset && { portraitCaptionOffset }), word, translation, ...center, priority, minLevel, sourceVisualRegion: regionId, semanticRealmId: config.semanticRealmId });
      if (photoBox) {
        const [width, height, description] = photoBox;
        visualRegions.push({ id: regionId, description: description ?? `${word} in ${zone.title}`, kind: "object", x: x - width / 2, y: y - height / 2, width, height });
      } else {
        const sourceX = Math.max(0, Math.min(SOURCE_WIDTH - 44, x - 22));
        const sourceY = Math.max(0, Math.min(SOURCE_HEIGHT - 44, y - 22));
        visualRegions.push({ id: regionId, description: `${word} visible in ${zone.title}`, kind: "object", x: point(sourceX, "x"), y: point(sourceY, "y"), width: point(44, "x"), height: point(44, "y") });
      }
      labelIds.push(id);
    }
    detailZones.push({ id: `${config.id}-zone-${zone.id}`, title: zone.title, translation: zone.translation, description: zone.description, ...rect(zone), targetScale: zone.targetScale, labelIds });
  }
  const removedLabelCount = config.removed.length + relatedWords.length;
  const removedExamples = [...relatedWords.slice(0, 3).map(entry => entry.word), ...config.removed];
  for (const [word, translation, role] of config.workflow ?? []) {
    relatedWords.push({ id: `${config.id}-${slug(word)}`, word, translation, role });
  }
  return {
    id: config.id, title: config.title, translation: config.translation, subtitle: config.subtitle, asset: config.asset,
    width: WIDTH, height: HEIGHT, parentId: config.parentId, visualRegions, detailZones,
    ...(overviewWords.length ? { portraitOverviewLabelIds: overviewWords.map(word => `${config.id}-${slug(word)}`) } : {}),
    anchorAudit: { status: config.photoReview ? "image-reviewed" : "human-verified", policy: "visible-object-or-part-only", reviewedAsset: config.asset, reviewedAssetSha256: config.assetSha256, rationale: config.photoReview ?? `The generated source and final JPEG were inspected at native and final pixels. This scene retains ${labels.length} independently pointable objects and visible parts across ${detailZones.length} bounded zones. People, identity, readable text, brands, hidden contents, inferred processes and unsupported states were excluded.`, previousLabelCount: labels.length + removedLabelCount, retainedLabelCount: labels.length, removedLabelCount, removedExamples },
    labels, ...(relatedWords.length ? { relatedWords } : {}), portals: [],
  };
}

async function writeIfChanged(path, value) {
  const next = Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
  try { if (Buffer.compare(await readFile(path), next) === 0) return false; } catch (error) { if (error.code !== "ENOENT") throw error; }
  await writeFile(path, next); return true;
}

async function renderAsset(config) {
  const source = await readFile(resolve(root, config.source));
  if (hash(source) !== config.sourceSha256) throw new Error(`${config.id} source bytes changed; rerun the pixel audit`);
  return sharp(source, { failOn: "error", sequentialRead: true }).resize({ width: WIDTH, height: HEIGHT, fit: "fill", kernel: sharp.kernel.lanczos3 }).jpeg({ quality: 88, chromaSubsampling: "4:4:4", progressive: true, mozjpeg: true }).toBuffer();
}

async function assertUniqueWords(built) {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")); const owners = new Map(); const collisions = [];
  for (const entry of manifest.scenes) {
    if (built.some(({ id }) => id === entry.id)) continue;
    const scene = JSON.parse(await readFile(resolve(sceneRoot, `${entry.id}.json`), "utf8"));
    for (const label of scene.labels) owners.set(label.word.toLocaleLowerCase(), entry.id);
  }
  for (const scene of built) for (const label of [...scene.labels, ...(scene.relatedWords ?? [])]) {
    const key = label.word.toLocaleLowerCase();
    if (owners.has(key)) collisions.push(`${scene.id} duplicates ${owners.get(key)}: ${label.word}`);
    owners.set(key, scene.id);
  }
  if (collisions.length) throw new Error(`display-word collisions:\n${collisions.join("\n")}`);
}

async function integrateScenes() {
  const changes = {};
  for (const item of integrations) {
    const path = resolve(sceneRoot, `${item.parentId}.json`); const parent = JSON.parse(await readFile(path, "utf8"));
    const region = { id: item.portal.sourceVisualRegion, description: item.description, kind: "object", x: item.portal.x, y: item.portal.y, width: item.portal.width, height: item.portal.height };
    const portalIndex = parent.portals.findIndex(({ id }) => id === item.portal.id);
    if (portalIndex >= 0) parent.portals[portalIndex] = item.portal; else parent.portals.push(item.portal);
    const regionIndex = parent.visualRegions.findIndex(({ id }) => id === region.id);
    if (regionIndex >= 0) parent.visualRegions[regionIndex] = region; else parent.visualRegions.push(region);
    changes[`${item.parentId}Changed`] = await writeIfChanged(path, parent);
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  for (const item of integrations) if (!manifest.scenes.some(({ id }) => id === item.childId)) {
    const parentIndex = manifest.scenes.findIndex(({ id }) => id === item.parentId);
    if (parentIndex < 0) throw new Error(`${item.parentId} missing from manifest`);
    let insertion = parentIndex + 1;
    while (insertion < manifest.scenes.length && manifest.scenes[insertion].parentId === item.parentId) insertion += 1;
    manifest.scenes.splice(insertion, 0, { id: item.childId, title: item.title, parentId: item.parentId });
  }
  changes.manifestChanged = await writeIfChanged(manifestPath, manifest);
  return changes;
}

function addPortalsToBuiltScenes(built) {
  for (const item of integrations) {
    const parent = built.find(({ id }) => id === item.parentId);
    if (!parent) continue;
    parent.portals.push(item.portal);
    parent.visualRegions.push({ id: item.portal.sourceVisualRegion, description: item.description, kind: "object", x: item.portal.x, y: item.portal.y, width: item.portal.width, height: item.portal.height });
  }
}

export async function buildPracticalDeepScenes() {
  if (process.argv.includes("--bedspace-data-only") || process.argv.includes("--customs-hall-data-only")) {
    const id = process.argv.includes("--customs-hall-data-only") ? "airport-customs-hall" : "hospital-inpatient-bedspace";
    const config = configs.find(scene => scene.id === id);
    const image = await readFile(resolve(root, `public${config.asset}`));
    if (hash(image) !== config.assetSha256) throw new Error(`${id} photograph changed; review the label positions again`);
    const scene = buildScene(config);
    addPortalsToBuiltScenes([scene]);
    await writeIfChanged(resolve(sceneRoot, `${config.id}.json`), scene);
    return;
  }
  const built = configs.map(buildScene);
  // Each generated scene owns its outgoing portals. The integration switch
  // controls writes to parent files and the manifest outside this set.
  addPortalsToBuiltScenes(built);
  for (const config of configs) {
    if (config.zones.length !== 6 || config.zones.some(({ labels }) => config.id === "airport-customs-hall" ? labels.length < 25 : labels.length !== 25)) throw new Error(`${config.id} has incomplete vocabulary groups`);
  }
  await assertUniqueWords(built);
  const rendered = await Promise.all(configs.map(renderAsset));
  if (process.argv.includes("--print-asset-hashes")) {
    console.log(JSON.stringify(Object.fromEntries(configs.map((config, index) => [config.id, hash(rendered[index])])), null, 2));
    return;
  }
  const result = { scenes: [] };
  for (let index = 0; index < configs.length; index += 1) {
    const config = configs[index]; const bytes = rendered[index]; const actualHash = hash(bytes);
    if (actualHash !== config.assetSha256) throw new Error(`${config.id} JPEG hash mismatch: ${actualHash}`);
    const assetPath = resolve(root, `public${config.asset}`);
    let assetChanged = true;
    try { assetChanged = Buffer.compare(await readFile(assetPath), bytes) !== 0; } catch (error) { if (error.code !== "ENOENT") throw error; }
    if (assetChanged) await writeFile(assetPath, bytes);
    result.scenes.push({ id: config.id, labels: built[index].labels.length, assetChanged, sceneChanged: await writeIfChanged(resolve(sceneRoot, `${config.id}.json`), built[index]) });
  }
  if (doIntegrate) Object.assign(result, await integrateScenes());
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  buildPracticalDeepScenes().catch((error) => { console.error(`add-practical-deep-scenes: ${error.message}`); process.exitCode = 1; });
}
