import { mkdir, readFile, writeFile } from "node:fs/promises";
import { libraryTopics, topicCoreWords, topicLearningGuidance, topicPreviewWords, topicRoleWords, topicWorkflows } from "./data/library-topics.mjs";
import { picturePractice, practice, scenePractice, scenePronunciations } from "./data/library-learning.mjs";
import { writeLibraryPictures } from "./data/library-pictures.mjs";

const root = new URL("../public/data/", import.meta.url);
const output = new URL("word-library/", root);
const read = async path => JSON.parse(await readFile(new URL(path, root), "utf8"));
const supplement = JSON.parse(await readFile(new URL("./data/library-dictionary.json", import.meta.url), "utf8"));
const phonetics = new Map(Object.entries(supplement.phonetics));
const contexts = Object.create(null);
const manifest = await read("vocabulary/manifest.json");
const bands = await Promise.all(manifest.shards.map(({ path }) => read(`vocabulary/${path}`)));
const entries = bands.flatMap(band => band.entries);
const byWord = new Map(entries.map(entry => [entry.displayWord.toLowerCase(), entry]));
const rows = entries.map(entry => [entry.id, entry.displayWord, entry.meaning, entry.phonetic ?? "", entry.partsOfSpeech, entry.rank]);
const scenes = (await read("scenes/manifest.json")).scenes;
const byScene = new Map(scenes.map(scene => [scene.id, scene]));
const scenePathCache = new Map();
const practicalSceneGroups = [
  { id: "hospital", title: "医院", english: "Hospital" },
  { id: "airport", title: "机场", english: "Airport" },
  { id: "office-building", title: "写字楼", english: "Office building" },
  { id: "apartment", title: "家庭", english: "Home" },
];

const sceneBookWorkflowScenes = {
  hospital: [
    ["服务台", "hospital-reception"], ["分诊 / 急诊", "emergency-department"],
    ["检查", "radiology-suite"], ["病房", "hospital-inpatient-bedspace"], ["药房", "hospital-pharmacy"],
  ],
  airport: [
    ["值机", "check-in-counter"], ["托运", "baggage-drop-station"],
    ["安检", "security-checkpoint"], ["登机口", "boarding-gate"],
    ["廊桥", "passenger-boarding-bridge"], ["客舱", "aircraft-cabin"], ["行李提取", "baggage-claim"],
  ],
  "office-building": [
    ["大厅", "office-reception-lobby"], ["电梯", "office-elevator-car"], ["工位", "open-plan-workstation"],
    ["会议室", "conference-room"], ["茶水间", "office-break-room"], ["服务核心", "service-core"],
  ],
  apartment: [
    ["客厅", "home-living-room"], ["厨房", "kitchen"], ["备菜", "meal-prep"],
    ["水槽下柜", "under-sink-cabinet"], ["卧室", "bedroom"], ["浴室", "bathroom"], ["家务", "home-laundry"],
  ],
};

// Scene books contain more than pictured objects. These compact authored
// groups let the library expose the same learning distinction as semantic
// topics without pretending that every related word is a map anchor.
const sceneBookRoleWords = {
  hospital: {
    process: ["triage desk", "specimen tray", "sample label", "MRI scanner", "CT scanner", "prescription bag"],
    concept: ["diagnosis", "symptom", "infection", "medical record", "clinical care", "patient history"],
  },
  airport: {
    process: ["baggage scale", "baggage tag", "passport scanner", "boarding scanner", "customs lane", "bag drop"],
    concept: ["flight", "terminal", "security screening", "boarding pass", "baggage claim", "delay", "transfer"],
  },
  "office-building": {
    process: ["visitor kiosk", "badge scanner", "lift button", "document tray", "presentation clicker", "access gate"],
    concept: ["visitor badge", "access card", "meeting agenda", "meeting minutes", "network", "server room", "support ticket"],
  },
  apartment: {
    process: ["remote control", "lamp switch", "door latch", "shower drain", "oven", "washing machine"],
    concept: ["living room", "kitchen", "bedroom", "bathroom", "privacy", "storage"],
  },
};

// The four large scene books need a deliberate first pass of concrete words.
// These are resolved against the actual scene vocabulary below, so a route
// cannot advertise a term that the photograph or its related index does not
// contain.
const sceneBookCoreWords = {
  hospital: ["reception desk", "triage desk", "treatment bay", "bedside monitor", "microscope", "sample tube", "MRI scanner", "pharmacy", "prescription bag", "privacy curtain"],
  airport: ["check-in counter", "baggage scale", "baggage tag", "passport scanner", "security screening", "conveyor scanner", "boarding pass", "boarding scanner", "gate lounge", "baggage claim", "baggage carousel", "luggage"],
  "office-building": ["reception counter", "visitor badge", "elevator", "workstation", "monitor", "meeting table", "presentation clicker", "water dispenser", "server room"],
  apartment: ["living room", "kitchen", "sofa", "stove", "bed", "shower", "toilet", "laundry basket", "remote control", "lamp switch", "door latch"],
  "hospital-reception": ["service bell", "reception counter", "telephone", "clipboard", "form", "pen", "queue ticket", "receipt printer", "payment terminal", "touchscreen"],
  "emergency-department": ["triage bay", "triage counter", "triage workstation", "waiting wheelchair", "hand sanitizer dispenser", "resuscitation stretcher", "resuscitation monitor", "defibrillator cart", "ventilator console", "ED IV pole"],
  "radiology-suite": ["CT gantry housing", "CT patient couch", "CT bay", "MRI magnet housing", "MRI patient couch", "mammography machine", "radiographic table", "control workstation", "ultrasound machine", "exam couch cushion"],
  "hospital-inpatient-bedspace": ["Inpatient bed frame", "Bedspace headwall service rail", "Bedspace nurse-call handset", "Bedspace white pillow", "Bedspace top sheet", "Bedspace blue blanket", "Bedspace upper bed rail", "Bedspace patient monitor"],
  "hospital-pharmacy": ["medicine shelf", "medicine carton", "medicine bottle", "medicine vial", "pill counting tray", "supply basket", "tablet", "mortar bowl", "pestle", "computer terminal"],
  "pathology-lab": ["microscope", "sample tray", "eyepiece", "objective lens", "stage", "pipette", "pipette rack", "lab bottle", "control panel", "storage shelf"],
  "automated-dispensing-cabinet": ["pharmacy automated dispensing cabinet", "adc touchscreen", "adc screen bezel", "adc lower drawer", "medication matrix drawer", "matrix drawer front", "medication cubby", "cubby divider", "medication refrigerator", "refrigerator glass door"],
  "dental-operatory": ["dental chair", "headrest", "chair armrest", "operator stool", "dental light", "light handle", "handwashing sink", "faucet", "countertop", "wall cabinet"],
  "emergency-triage-reception": ["Triage-left registration desk", "Triage-left registration monitor", "Triage-left computer keyboard", "Triage-left computer mouse", "Triage-left document scanner", "Triage-left pen cup", "Triage-left document tray", "Triage-left blank paper stack", "Triage-left acrylic screen", "Triage-left hand-sanitizer bottle"],
  "hemodialysis-unit": ["reclining dialysis chair", "head cushion", "seat cushion", "foot pedal", "bedside monitor", "blood pressure cuff", "dialysis machine", "control panel", "left pump module", "left pump window"],
  "intensive-care-unit": ["ICU foreground hospital bed", "ICU bed mattress", "ICU bed headboard", "ICU near side rail", "ICU overbed table", "ICU bedside cabinet", "ICU bed lift column", "ICU rear-left bedside monitor", "ICU rear-left monitor screen", "ICU front caster"],
  "lab-patient-services": ["queue barrier belt", "queue barrier post", "patient service counter", "transaction window", "speaking grille", "chained pen", "clinic brochure", "linked seating", "wooden clinic door", "corridor sign"],
  "microscope-workstation": ["Microscope binocular head", "Microscope left eyepiece", "Microscope camera housing", "Microscope upper arm", "Microscope revolving nosepiece", "Microscope blue objective lens", "Microscope white objective lens", "Microscope mechanical stage", "Microscope focus shaft", "Microscope support column"],
  "operating-theatre": ["operating room", "theatre operating table", "table mattress", "theatre sterile drape", "theatre overhead surgical light", "theatre patient monitor", "theatre anesthesia machine", "anesthesia breathing circuit", "theatre equipment cart", "theatre instrument tray"],
  "optometry-exam-room": ["eye chart", "phoropter", "exam chair", "headrest", "tissue box", "wall clock", "slit lamp", "binocular eyepieces", "chin rest", "slit lamp joystick"],
  "outpatient-registration": ["barcode scanner", "payment terminal", "terminal screen", "keypad", "card slot", "receipt printer", "printer paper", "stapler", "file folder", "clipboard"],
  "tablet-counting-bench": ["amber bottle", "plastic bottle", "mortar", "measuring cup", "pestle", "paper bag", "storage basket", "pill counting tray", "tablet", "transparent cover"],
  "ultrasound-exam-room": ["monitor", "sonogram", "control panel", "keypad", "rotary knob", "linear probe", "convex probe", "gel bottle", "coupling gel", "scanner cabinet"],
  "lab-report-kiosk": ["kiosk display", "barcode reader window", "reader hood", "printout slot", "recessed tray", "paper report", "printed table", "document envelope"],
  "dental-instrument-tray": ["mouth mirror", "periodontal probe", "cotton pliers", "saliva ejector", "suction tip", "cotton roll", "gauze pad", "instrument tray"],
  "emergency-assessment-bay": ["Assessment couch", "Assessment-bay pillow", "Assessment-bay mattress", "Assessment-bay fitted sheet", "Assessment-couch head section", "Assessment-couch near-side rail", "Assessment-couch side panel", "Assessment-couch mattress platform"],
  "bedside-monitor-station": ["Monitor station primary patient monitor", "Monitor station blank display", "Monitor station display bezel", "Monitor station side control strip", "Monitor station mounting arm", "Monitor station vertical post", "Monitor station cable bundle", "Monitor station accessory shelf"],
  "infusion-pump-rack": ["Pump rack upper frame", "Top infusion pump", "Second infusion pump", "Third infusion pump", "Fourth infusion pump", "Pump carrier rail", "Pump-rack vertical rail", "Pump mounting clamp"],
  "ward-nursing-station": ["teal stethoscope", "chart clipboard", "ID badge", "lanyard", "arm cuff", "sanitizer dispenser", "glove dispenser", "nursing cart", "digital thermometer", "nurse's desk"],
  "post-anesthesia-care-unit": ["PACU foreground bed", "PACU bed mattress", "PACU bed side rail", "PACU bedside table", "PACU bedside monitor", "PACU IV pole", "PACU infusion pump", "PACU oxygen outlet", "PACU pulse oximeter probe", "PACU privacy curtain"],
  "histology-sectioning-workstation": ["Rotary microtome", "Microtome main housing", "Microtome upper cover", "Microtome base frame", "Rotary handwheel", "Specimen holder", "Microtome specimen head", "Mounted block", "Block-holder jaw", "Visible cutting blade"],
  "check-in-counter": ["check-in counter", "agent workstation", "desk monitor", "check-in belt conveyor", "conveyor belt surface", "check-in self-service kiosk", "check-in kiosk screen", "overhead display panel"],
  "baggage-drop-station": ["left baggage scale", "left bag-drop station", "left bag conveyor", "center conveyor roller", "center conveyor belt", "right baggage scale", "right bag-drop station", "handheld tag scanner"],
  "security-checkpoint": ["queue lane", "security queue rail", "identity-check podium", "monitor housing", "inspection counter shelf", "conveyor side guard", "gray tray", "secondary inspection table", "privacy screen panel"],
  "boarding-gate": ["lounge seat", "gate boarding reader", "boarding gate podium", "passenger boarding bridge", "bridge support column", "aircraft doorway", "aircraft door frame", "aircraft door handle"],
  "passenger-boarding-bridge": ["left-side windows", "right-side windows", "ceiling panel", "recessed light", "operator console", "control cabinet", "joystick", "left handrail", "right handrail"],
  "aircraft-cabin": ["cabin entry door", "galley coffee pot", "galley service cart", "upper galley cabinet", "left overhead bin", "cabin ceiling light", "forward cabin seat", "cabin center aisle"],
  "baggage-claim": ["reclaim carousel", "reclaim chute", "reclaim conveyor", "hard-shell suitcase", "fabric suitcase", "luggage duffel", "travel backpack", "arrival foyer"],
  "airport-apron": ["passenger jet", "fuselage", "tail fin", "cabin window", "forward passenger door", "cockpit windows", "airplane wing", "jet engine", "main landing gear", "cargo hold", "loading belt", "belt loader"],
  "airport-baggage-cart": ["hard-shell spinner", "telescopic handle", "handle grip", "combination lock", "baggage tag", "printed barcode", "swivel caster", "soft-sided suitcase", "pocket", "zipper teeth", "duffel bag", "shoulder strap"],
  "airport-customs-hall": ["Customs green channel", "Customs red channel", "Customs overhead green signal", "Customs overhead red signal", "Customs X-ray scanner", "Customs scanner tunnel", "Customs conveyor belt", "Customs grey inspection tray", "Customs inspection worktop", "Customs nested tray rack"],
  "airport-flight-information": ["Departures", "departure time column", "flight number column", "destination column", "gate column", "flight status column", "departure screen casing", "boarding in progress", "gate change notice", "delay notice", "departure lounge clock"],
  "baggage-service-desk": ["desk telephone", "desktop monitor", "computer keyboard", "potted plant", "clipboard", "pen", "in tray", "ring binder", "form", "desktop tape dispenser"],
  "carry-on-baggage-scanner": ["scanner tunnel curtain", "gantry housing", "scanner gantry", "conveyor suitcase", "carry-on belt surface", "infeed roller", "carry-on infeed conveyor", "operator monitor", "operator keyboard", "screening monitor"],
  "airport-baggage-conveyor": ["Airport incline belt", "Airport incline steel skirt", "Airport yellow guardrail top bar", "Airport guardrail corner joint", "Airport green hard-shell suitcase", "Airport green suitcase wheel", "Airport upper conveyor backdrop belt", "Airport main dark belt surface", "Airport main conveyor frame", "Airport blue ribbed suitcase"],
  "boarding-pass-reader": ["boarding pass reader", "scan window", "green arrow", "metal gate housing", "navy passport", "paper boarding pass", "barcode", "smartphone", "QR code", "swing gate", "jetway"],
  "customs-baggage-examination": ["gloves", "lamp", "swivel stool", "flashlight", "Customs inspection workbench", "Gray parts tray", "task-lamp arm", "scale", "scanner", "roller", "X-ray scanner gantry", "operator display screen"],
  "suitcase-packing-table": ["socks", "scarf", "mesh divider", "shirt", "trousers", "T-shirt", "collar", "pocket", "belt loop", "button", "zipper", "cloth"],
  "airport-conveyor-drive-unit": ["Airport gearmotor", "Airport electric motor casing", "Airport motor cooling-fin row", "Airport drive terminal box", "Airport gear reducer housing", "Airport coupling sleeve", "Airport drive drum", "Airport drive-shaft stub", "Airport drive bearing support", "Airport bearing housing"],
  "aircraft-galley-equipment": ["galley upper cabinet", "galley cabinet door", "galley cabinet handle", "galley storage bay", "galley shelf", "galley ceiling panel", "galley light", "galley oven bank", "upper galley oven", "galley beverage maker", "galley coffee maker"],
  "aircraft-lavatory": ["lavatory entrance", "entrance door jamb", "doorway threshold", "cabin-side curtain", "lavatory entry grab handle", "cabin-side seatback", "cabin-side carpet", "ceiling light fixture", "ceiling vent grille", "mirror cabinet", "open storage shelf"],
  "passenger-seat-row": ["seatback screen", "magazine", "seat pocket", "screen bezel", "airplane window", "window surround", "fold-down table", "meal tray", "support arm", "cabin wall"],
  "inflight-meal-tray": ["pasta", "broccoli floret", "cherry tomato", "sauce", "foil container", "salad", "cucumber", "lettuce", "carrot", "salad bowl", "strawberry", "sponge cake"],
  "office-reception-lobby": ["Lobby curved reception desk", "Lobby receptionist monitor", "Lobby desk telephone", "Lobby visitor check-in tablet", "Lobby document tray", "Lobby desk chair", "Lobby glass entrance doors", "Lobby door frame"],
  "office-elevator-car": ["Elevator-car operating panel", "Elevator-car indicator window", "Elevator-car entrance opening", "Elevator-car left door leaf", "Elevator-car right door leaf", "Elevator-car full-height mirror", "Elevator-car left handrail", "Elevator-car ceiling"],
  "open-plan-workstation": ["Open-plan left workstation", "Open-plan left desk top", "Open-plan left monitor", "Open-plan left keyboard", "Open-plan left desk phone", "Open-plan left headset", "Open-plan left desk lamp", "Open-plan left task chair"],
  "conference-room": ["conference room entry", "glass entry door", "conference credenza", "conference table", "meeting-room chair", "meeting-room wall display", "conference camera", "meeting display bezel"],
  "office-break-room": ["open refrigerator", "bottled orange drink", "clear food jar", "green produce container", "drip coffee maker", "coffee carafe", "kitchenette sink", "countertop microwave"],
  "service-core": ["switchboard door", "breaker handle", "filter access door", "condensate drain", "valve wheel", "alarm strobe", "utility sink basin", "dock plate"],
  "desktop-workstation-equipment": ["Desktop station primary monitor", "Desktop station laptop", "Desktop station laptop keyboard", "Desktop station USB-C docking station", "Desktop station full-size keyboard", "Desktop station separate numeric keypad", "Desktop station desktop mouse", "Desktop station notebook", "Desktop station document holder", "Desktop station pencil cup", "Desktop station task lamp", "Desktop station desk surface"],
  "office-network-rack": ["Network cabinet shell", "Network open mesh front door", "Network door pull handle", "Network rack top crosspiece", "Network upper fiber patch panel", "Network fiber-panel chassis", "Network yellow fiber jumper one", "Network blue fiber trunk", "Network upper Ethernet jack row", "Network upper Ethernet switch", "Network upper server chassis"],
  "office-print-station": ["multifunction printer", "raised scanner lid", "scanner glass", "printer control panel", "paper output slot", "printed report", "open paper drawer", "toner cartridge", "two-hole punch", "black stapler", "tabbed folder", "paper jam"],
  "office-coffee-station": ["coffee pot", "coffee", "pouring spout", "carafe handle", "drip coffee maker", "brew basket housing", "warming plate", "coffee bean", "jar", "roasted beans", "glass lid", "power button"],
  "office-refrigerator-interior": ["red bell pepper", "cucumber", "lemon half", "plate", "salad", "sandwich", "bread", "egg", "yogurt", "open egg carton", "carrot sticks", "lunchbox lid"],
  "office-tea-station": ["glass teapot", "tea", "glass spout", "teapot handle", "tea infuser", "steel kettle", "kettle water gauge", "kettle lid button", "kettle spout opening", "kettle power base", "tea chest"],
  "video-conferencing-console": ["video conferencing display", "room camera", "conference video bar", "meeting camera housing", "video camera lens", "room touch console", "meeting console screen", "microphone pod housing", "video room power hub", "meeting whiteboard", "meeting glass partition", "video room table"],
  "warehouse-loading-dock": ["warehouse forklift", "forklift overhead guard", "warehouse forklift mast", "forklift fork tine", "hydraulic hose", "forklift operator seat", "forklift steering wheel", "pallet rack", "warehouse pallet", "shipping case", "handheld barcode scanner", "shipping label printer"],
  "home-living-room": ["cream sofa", "floor lamp", "window curtain", "television", "media console", "game controller", "coffee table", "television remote"],
  kitchen: ["kitchen", "sink", "refrigerator", "cabinet", "kitchen island", "coffee machine", "oven", "cooktop", "faucet", "range hood"],
  "meal-prep": ["carrot", "cucumber", "chef's knife", "chopping board", "colander", "cherry tomatoes", "vegetable peeler", "mixing bowl", "lemon"],
  "under-sink-cabinet": ["water droplet", "drain trap", "pipe", "catch basin", "valve", "cleaning basket", "spray bottle", "scrub brush", "bucket"],
  bedroom: ["bedroom", "bed", "window", "wardrobe", "dresser", "desk", "rug", "ceiling light", "nightstand", "bedside lamp"],
  bathroom: ["bathroom", "bathtub", "vanity", "sink", "mirror", "toilet", "shower", "towel", "bath mat", "glass door"],
  "home-laundry": ["washing machine", "detergent drawer", "laundry basket", "tumble dryer", "dryer door", "detergent jug", "utility sink", "drying rack", "clothes hanger"],
  "coffee-machine": ["coffee machine", "water tank", "bean hopper", "control panel", "pressure gauge", "group head", "portafilter", "steam wand", "drip tray", "boiler", "water pump", "coffee beans"],
  "wardrobe-interior": ["wardrobe", "shirt", "window", "shelf", "drawer", "storage box", "shoe", "dress", "jacket", "trousers", "clothes rail", "clothes hanger"],
  "ironing-station": ["wooden hanger", "black skirt", "green sweater", "ironing board", "white shirt", "shirt collar", "shirt sleeve", "steam iron", "soleplate", "temperature dial", "spray bottle"],
  "water-tank": ["water tank", "lid", "tank body", "clear plastic wall", "waterline", "outlet valve", "filter screen", "tank base", "fill opening", "pouring lip"],
  polymer: ["polymer specimen", "polymer film", "crystalline region", "amorphous region", "pigment particle", "polymer chain", "material cross section", "fiber mat", "plastic pellet", "film roll"],
  "cotton-shirt": ["cotton shirt", "fabric", "collar", "sleeve", "cuff", "front placket", "chest pocket", "fabric sample", "collar button", "buttonhole"],
};
function scenePathFor(id) {
  const cached = scenePathCache.get(id);
  if (cached) return cached;
  const path = [];
  const visited = new Set();
  let cursor = id;
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const scene = byScene.get(cursor);
    if (!scene) break;
    path.unshift(scene);
    cursor = scene.parentId;
  }
  scenePathCache.set(id, path);
  return path;
}
function sceneGroupFor(id) {
  const path = scenePathFor(id);
  return [...practicalSceneGroups].reverse().find(group => path.some(scene => scene.id === group.id))
    ?? { id: path.at(-1)?.id ?? id, title: path.at(-1)?.translation ?? path.at(-1)?.title ?? id,
      english: path.at(-1)?.title ?? id };
}

// Scene books are authored from precise object anchors, so their first labels
// often contain tiny parts that are useful after zooming but poor as a topic
// preview. Keep the preview anchored to the real scene while favouring the
// first overview objects and avoiding repeated part-level wording.
function scenePreviewWords(scene, words) {
  const preferred = {
    hospital: ["patient bed", "emergency department", "reception desk"],
    airport: ["airport", "terminal", "check-in counter"],
    "office-building": ["reception counter", "workstation", "conference room"],
    "pathology-lab": ["pipette", "microscope", "sample tray"],
    "security-checkpoint": ["queue lane", "tray cart", "baggage scanner housing"],
    "conference-room": ["conference table", "meeting-room chair", "conference binder"],
    "office-network-rack": ["Network cabinet shell", "Network upper fiber patch panel", "Network UPS chassis"],
    apartment: ["apartment", "living room", "kitchen"],
  }[scene.id];
  if (preferred) {
    const byWord = new Map(words.map(word => [word.word.toLocaleLowerCase(), word.word]));
    const resolved = preferred.map(word => byWord.get(word.toLocaleLowerCase())).filter(Boolean);
    if (resolved.length === preferred.length) return resolved;
  }
  const labels = scene.labels ?? [];
  const overview = labels.filter(label => (label.minLevel ?? 0) <= 1).map(label => label.word);
  const candidates = [...overview, ...words.map(word => word.word)];
  const seen = new Set();
  return candidates.filter(word => {
    const key = word.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}
const semantic = await read("semantic/manifest.json");
for (const topic of semantic.topics) {
  const { nodes } = await read(`semantic/${topic.shard.path}`);
  for (const { id } of nodes) {
    const context = contexts[id] = { topic: topic.labelZh };
    const sense = supplement.senses[id];
    if (sense) context.sense = sense;
  }
}

function relatedWords(id, topic, words, index) {
  const context = contexts[id] ??= {};
  context.topic = topic;
  const nearby = [words[index + 1], words[index - 1], words[index + 2], words[index - 2]];
  context.related = [...new Set(nearby.filter(Boolean))].slice(0, 3);
}

const topics = libraryTopics.map(([id, section, title, english, scene, vocabulary]) => {
  if (scene && !byScene.has(scene)) throw new Error(`Missing photograph for ${id}`);
  // A theme selects from the published dictionary, which may omit less frequent variants.
  const words = [...new Set(vocabulary.split(" "))].map(term => byWord.get(term)).filter(Boolean);
  if (words.length < 20) throw new Error(`Insufficient dictionary coverage of ${title}`);
  const coreTerms = topicCoreWords[id] ?? words.slice(0, 20).map(word => word.displayWord.toLowerCase());
  const themeTerms = new Set(words.map(word => word.displayWord.toLowerCase()));
  for (const term of coreTerms) {
    if (!themeTerms.has(term)) throw new Error(`Core word is outside topic ${id}/${term}`);
  }
  const coreEntries = coreTerms.map(term => byWord.get(term));
  if (coreEntries.some(entry => !entry)) throw new Error(`Unknown core word ${id}`);
  const roleConfig = topicRoleWords[id] ?? {};
  const roleSets = new Map(Object.entries(roleConfig).map(([role, terms]) => {
    for (const term of terms) {
      if (!byWord.has(term)) throw new Error(`Unknown role word ${id}/${role}/${term}`);
    }
    return [role, new Set(terms)];
  }));
  const display = words.map(word => word.displayWord);
  words.forEach((entry, index) => {
    const term = entry.displayWord.toLowerCase();
    const context = contexts[entry.id] ??= {};
    if (roleSets.get("process")?.has(term)) context.role = "process";
    else if (roleSets.get("concept")?.has(term) && context.role !== "process") context.role = "concept";
    if (!contexts[entry.id]?.related) relatedWords(entry.id, title, display, index);
  });
  const preferredPreview = topicPreviewWords[id]?.map(term => byWord.get(term))
    .filter(Boolean).map(entry => entry.displayWord);
  const preview = [...new Set([...(preferredPreview ?? []), ...words.map(entry => entry.displayWord)])].slice(0, 4);
  return { id, section, title, english, scene, preview, coreIds: coreEntries.map(entry => entry.id), coreWords: coreEntries.map(entry => entry.displayWord),
    learningGoal: topicLearningGuidance[id] ?? `围绕${title}建立词汇联系`,
    workflow: topicWorkflows[id] ?? [],
    ids: words.map(entry => entry.id) };
});
// Retain the original books and their order. Follow the manifest, including
// children registered before their parent, when extending the four branches.
const originalBooks = new Set(["security-checkpoint", "carry-on-baggage-scanner", "boarding-gate", "supermarket-grocery", "supermarket-checkout-station",
  "supermarket-produce-department", "produce-weighing-station", "refrigerated-display-case", "baggage-drop-station",
  "hospital-reception", "office-building", "home-laundry", "ironing-station", "grocery-bagging"]);
const sceneIds = new Set(originalBooks);
const children = new Map();
for (const { id, parentId } of scenes) {
  if (!children.has(parentId)) children.set(parentId, []);
  children.get(parentId).push(id);
}
function includeBranch(id) {
  sceneIds.add(id);
  for (const child of children.get(id) ?? []) includeBranch(child);
}
for (const rootId of ["hospital", "airport", "office-building", "apartment"]) includeBranch(rootId);

const heteronyms = new Set("bass bow close conduct conflict content contract desert entrance house invalid lead live minute object permit present produce read record refuse separate tear use wind wound".split(" "));
const ipa = value => value?.replaceAll("ә", "ə").replaceAll(":", "ː").replaceAll("'", "ˈ") ?? "";
function scenePracticeFor(sceneId, term) {
  const source = scenePractice[sceneId];
  if (!source) return undefined;
  if (Object.hasOwn(source, term)) return source[term];
  const authoredKey = Object.keys(source).find(key => key.toLocaleLowerCase() === term);
  return authoredKey ? source[authoredKey] : undefined;
}
function pronunciation(word, sceneId) {
  const term = word.toLowerCase();
  const authored = Object.hasOwn(scenePronunciations, term) && scenePronunciations[term];
  if (authored) return { phonetic: authored };
  const dictionary = phonetics.get(term);
  if (dictionary && !heteronyms.has(term)) return { phonetic: ipa(dictionary) };
  if (!/^[a-z]+(?:[ -][a-z]+)+$/i.test(word)) return {};
  const reading = [];
  for (const part of word.split(/[ -]/)) {
    const key = part.toLowerCase();
    let sound;
    if (key === "produce" && /^(supermarket-|produce-)/.test(sceneId)) sound = "ˈprəʊdjuːs";
    else if (!heteronyms.has(key) && !/^[A-Z]{2,}$/.test(part)) sound = ipa(phonetics.get(key));
    if (!sound) return {};
    reading.push([part, sound]);
  }
  return { reading };
}

for (const id of sceneIds) {
  const scene = await read(`scenes/${id}.json`);
  // A repeated translation in an index must not obscure an actual object.
  // Keep distinct senses, and keep separate IDs for the same word in different
  // places so that a saved card can always reopen the correct photograph.
  const seen = new Set();
  const words = [...scene.labels, ...(scene.relatedWords ?? [])].filter(word => {
    const key = `${word.word.trim().toLowerCase()}\n${word.translation.trim()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const ids = words.map(word => `${id}/${word.id}`);
  const labelById = new Map(scene.labels.map(label => [label.id, label]));
  const sceneRoles = sceneBookRoleWords[id] ?? {};
  const sceneRoleSets = new Map(Object.entries(sceneRoles).map(([role, terms]) => [role, new Set(terms.map(term => term.toLowerCase()))]));
  for (const zone of scene.detailZones ?? []) {
    const labels = zone.labelIds.map(labelId => labelById.get(labelId));
    const terms = labels.map(label => label.word);
    labels.forEach((label, index) => relatedWords(`${id}/${label.id}`, zone.translation, terms, index));
  }
  for (const [index, word] of words.entries()) {
    const info = pronunciation(word.word, id);
    const context = contexts[ids[index]] ??= { topic: scene.translation || scene.title };
    if (labelById.has(word.id)) context.anchorId = word.id;
    else if (word.role) context.role = word.role;
    else {
      const term = word.word.trim().toLowerCase();
      if (sceneRoleSets.get("process")?.has(term)) context.role = "process";
      else if (sceneRoleSets.get("concept")?.has(term)) context.role = "concept";
    }
    if (info.reading) context.reading = info.reading;
    rows.push([ids[index], word.word, word.translation, info.phonetic ?? "", [], 0, id]);
  }
  const group = sceneGroupFor(id);
  const coreTerms = sceneBookCoreWords[id] ?? [];
  const wordsByTerm = new Map(words.map(word => [word.word.trim().toLocaleLowerCase(), word]));
  for (const term of coreTerms) {
    if (!wordsByTerm.has(term.toLocaleLowerCase())) throw new Error(`Scene core word is missing ${id}/${term}`);
  }
  const coreEntries = coreTerms.map(term => wordsByTerm.get(term.toLocaleLowerCase()));
  const workflowScenes = sceneBookWorkflowScenes[group.id]?.filter(([, sceneId]) => byScene.has(sceneId))
    .map(([label, sceneId]) => ({ label, sceneId }));
  const workflow = workflowScenes?.map(({ label }) => label) ?? [];
  const workflowIndex = workflowScenes?.findIndex(({ sceneId }) => sceneId === id) ?? -1;
  const workflowCurrent = workflowIndex >= 0 ? workflowScenes?.[workflowIndex]?.label : undefined;
  const workflowNext = workflowScenes?.[workflowIndex >= 0 ? workflowIndex + 1 : 0];
  topics.push({ id, section: "实景词册", title: scene.translation || byScene.get(id).translation,
    english: scene.title, scene: id, preview: scenePreviewWords(scene, words), ids,
    coreIds: coreEntries.map(word => `${id}/${word.id}`),
    coreWords: coreEntries.map(word => word.word),
    learningGoal: `在${scene.translation || scene.title}中识别真实物体、部件和常用表达`,
    workflow,
    workflowScenes,
    workflowIndex: workflowIndex >= 0 ? workflowIndex : undefined,
    workflowTotal: workflow.length || undefined,
    workflowCurrent,
    workflowNext,
    sceneGroupId: group.id, sceneGroupTitle: group.title, sceneGroupEnglish: group.english,
    scenePath: scenePathFor(id).map(item => item.translation || item.title) });
}
if (new Set(rows.map(row => row[0])).size !== rows.length || entries.length !== manifest.entryCount
  || new Set(topics.map(topic => topic.id)).size !== topics.length) {
  throw new Error("Inconsistent word-library entries");
}
await mkdir(output, { recursive: true });
await writeLibraryPictures({ root, scenes, output, sceneBookIds: sceneIds, originalBooks, byWord, contexts });
for (const [id, word, , , , rank, sceneId] of rows) {
  const term = word.toLowerCase();
  const context = contexts[id];
  if (rank && context.pictures?.length && Object.hasOwn(picturePractice, term)) {
    // WordNet's default synset can denote a different sense. The authored
    // sentence is a usage example, never presented as a WordNet definition.
    delete context.sense;
    context.practice = picturePractice[term];
  } else {
    const authoredPractice = scenePracticeFor(sceneId, term);
    if (authoredPractice) context.practice = authoredPractice;
    else if (Object.hasOwn(practice, term)) context.practice = practice[term];
  }
}
const byId = new Map(rows.map(row => [row[0], row]));
const summaries = topics.map(({ ids, ...topic }) => {
  const contextRows = ids.map(id => contexts[id]).filter(Boolean);
  const locatableCount = contextRows.filter(context => context.anchorId).length;
  const picturedCount = contextRows.filter(context => context.pictures?.length).length;
  const roleCounts = contextRows.reduce((counts, context) => {
    const role = context.role ?? (context.anchorId ? "locatable" : "scene-related");
    counts[role] = (counts[role] ?? 0) + 1;
    return counts;
  }, {});
  const practiceCount = contextRows.filter(context => context.practice).length;
  return { ...topic, count: ids.length, locatableCount, picturedCount, practiceCount, roleCounts,
    sceneTitle: byScene.get(topic.scene)?.translation ?? null };
});
await Promise.all([
  writeFile(new URL("context.json", output), JSON.stringify(contexts)),
  writeFile(new URL("topics.json", output), JSON.stringify({ count: entries.length, topics: summaries })),
  writeFile(new URL("words.json", output), JSON.stringify(rows)),
  ...topics.map(topic => writeFile(new URL(`${topic.id}.json`, output),
    JSON.stringify(topic.ids.map(id => byId.get(id))))),
]);
