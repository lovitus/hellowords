import { workflowPractice } from "./scene-workflow-practice.mjs";

// These dictionary headwords can be illustrated by a photographed object of the same name.
// Other words retain their text even if an incidental scene label shares their spelling.
export const pictureWords = new Set(`
aircraft airport almond ankle ant apartment apple aquarium arm armchair artwork asparagus backpack badge bag bagel
balcony ball balloon banana bandage barn barrel basin basket basketball bathroom bathtub battery
bean beanie bed bedroom bee beef beet bell belt bench berry bicycle bin binder bird blanket blender
blossom blueberry boat bone book bookmark bookshelf boot bottle bowl box bracelet branch bread brick
bridge broccoli broom brush bucket bud building bulb bun bus bush butter butterfly button cabbage
cabinet cable cactus cage cake calculator camera can candle cap cape car carpet carriage carrot cart
case cassette castle cat caterpillar cauliflower ceiling celery cell chair chalk charger cheese chef cherry
chest chicken chimney chocolate chopsticks church clamp clay clip clipboard clock cloth cloud coat
coffee coin collar column comb computer concrete cone cookie cooler cord corn corridor cotton couch
counter countertop cow crab cracker crate cream crib cucumber cup cupboard curb curtain cushion
cutlery daisy date desk dessert diagram dial dish dishwasher display dock dog doll dolphin door dough
drain drawer dress drill drum duck duct ear earth egg elbow elevator engine envelope eraser exit eye
fabric face faucet feather fern fence ferry field fig file filter finger fingers fir fish flag flashlight
flask floor flour flower flute foam folder food foot fork fountain frame freezer fridge frog fruit
funnel furnace furniture garlic gate gauge gazebo gear gel glass glasses globe glove gloves glue goat
goggles gown grain grape grass grater gravel greenhouse grill guitar gum gutter hair hall hammer hand
handbag handle hanger hat head headphones headset headrest heart hedge heel helmet herb hinge hip
holder hook horn hose hospital hotel house hub ice instrument iron ivy jacket jar jaw jeans
joystick jug juice kettle keyboard kidney kitchen knee knife knob label ladder lake lamp lantern
laptop latch leaf leather leek leg lemon lens lettuce lid lift light lime linen lip lizard lobby
lock locker log loop lounge luggage lung machine magazine magnet mango map marker mask mat match
mattress melon metal meter microphone microscope microwave milk mint mirror mitten monitor mop moss
motor motorcycle mouse mouth mug mushroom nail napkin neck needle nest net notebook nut oak oat
office oil olive onion orange orchid organ oven paddle padlock page paint palette pan pancake panel
paper park parsnip pasta pastry passport path pea peach peanut pear peeler peg pen pencil pepper
phone photograph piano picture pie pillow pin pineapple pipe pitcher pizza plant planter plate plates
platform playground plug plum pocket pod pole pond pool porch pork poster pot potato printer
projector puddle pumpkin purse rack radiator radio radish rail railing ramp raspberry receipt
refrigerator reed register remote restaurant ribbon rice rim ring road robe rock rod roller roof room
root rope rose router rug ruler salad salt sand sandal sandwich sauce saucer sausage saw scale scarf
scissors scoop screen screw screwdriver seat seed sensor shade shampoo sheet shelf shell shield shirt
shoe shop shorts shoulder shovel shower shutter sidewalk sieve sign sink skeleton skin skirt skull
slipper sloth snail sneaker snow soap sock socks socket soda sofa soil soup speaker spider
spinach spine sponge spoon spray spring sprout squirrel stack stadium stairs stamp stapler station
statue steak steam steel stem step sticker stool storm stove strap straw strawberry street string
stroller subway sugar suit suitcase supermarket sweater switch syringe syrup table tablet tag tail
tank tap tape tarp taxi tea teeth telephone telescope terminal thermometer thigh thread throat thumb
ticket tie tile timer tire toast toe toilet tomato tongue tongs tool toolbox toothbrush towel
tower track tractor train trap tray tree trolley trousers truck trunk tube tulip umbrella
uniform urn vacuum valve vase vein violin wallet wall wardrobe washer watch water watermelon wax
web wheel wheelchair window wine wing wire wood wool wrench wrist yarn yogurt yolk zipper
`.trim().split(/\s+/));

// Explicit equivalences for photographs whose authored label is more specific than the headword.
// Each key names one exact scene label. No substring search, object recognition or inferred category.
export const pictureAliases = {
  "meal-prep": {
    "chef's knife": "knife", "red onion": "onion", "cherry tomatoes": "tomato", "oil bottle": "bottle",
    "potato peel": "peel", "mixing bowl": "bowl", "pepper seeds": "seed", "cucumber slices": "slice",
    "bowl rim": "rim", "halved bell pepper": "pepper", blade: "blade", salt: "salt",
  },
  "under-sink-cabinet": {
    "water droplet": "drop", "slip nut": "nut", "scrub brush": "brush", "cleaning cloth": "cloth",
    "thread seal tape": "tape", "wire handle": "handle", "cleaning basket": "basket", grip: "grip",
    "sink underside": "sink", valve: "valve",
  },
  "home-laundry": {
    "folded towels": "towel", "striped sock": "sock", "metal bucket": "bucket",
    "clothes hanger": "hanger", "button-front shirt": "shirt", "detergent jug": "jug",
  },
  "grocery-bagging": {
    "bunch of bananas": "banana", "frozen peas": "pea", "red bell pepper": "pepper",
    "paper grocery bag": "bag", "jar of jam": "jam", "tin can": "can", "glass milk bottle": "milk",
    "head of broccoli": "broccoli", "whole lemon": "lemon", "yellow onion": "onion",
    "carton of brown eggs": "carton",
  },
  "ironing-station": {
    "wooden hanger": "hanger", "black skirt": "skirt", "white shirt": "shirt", "shirt collar": "collar",
    "steam iron": "iron", "shirt sleeve": "sleeve", "cuff button": "button", "folded trousers": "trousers",
    "dressmaking scissors": "scissors", "spool of thread": "thread", "folded towel": "towel",
  },
  "supermarket-grocery": {
    "apple produce": "apple", "orange produce": "orange", "loose carrot": "carrot",
    "leaf lettuce cluster": "lettuce", "cheese block": "cheese", "handbasket": "basket",
    "paper produce bag": "bag", "white button mushroom": "mushroom",
  },
  "supermarket-produce-department": {
    "produce left banana bunch": "banana", "produce red grape cluster": "grape", "produce pear row": "pear",
    "produce red apple cluster": "apple", "produce lemon cluster": "lemon", "produce lime cluster": "lime",
    "produce carrot bunch": "carrot", "produce broccoli crown": "broccoli", "produce cauliflower head": "cauliflower",
    "produce red cabbage head": "cabbage", "produce potato cluster": "potato", "produce red onion cluster": "onion",
    "produce asparagus bundle": "asparagus", "produce orange mound": "orange", "produce white mushroom cluster": "mushroom",
    "produce cherry tomato cluster": "tomato", "produce eggplant cluster": "eggplant",
  },
  "supermarket-checkout-station": {
    "printed receipt": "receipt", "checkout keyboard": "keyboard", "plain reusable bag": "bag",
  },
  "office-refrigerator-interior": { "red bell pepper": "pepper", "lemon half": "lemon", "halved tomato": "tomato" },
  "boarding-gate": { "lounge seat": "seat", "gate wall clock": "clock" },
  "baggage-drop-station": { "drop conveyor suitcase": "suitcase" },
  "office-building": { "office chair": "chair", "meeting table": "table" },
  "hospital": {
    "patient bed": "bed", "privacy curtain": "curtain", "bedside monitor": "monitor",
    "pathology laboratory": "laboratory", "reception desk": "reception", "pharmacy": "pharmacy",
    "white triangle": "triangle",
  },
  "hospital-pharmacy": {
    "medicine shelf": "shelf", "medicine bottle": "bottle",
    "computer terminal": "terminal", "cabinet screen": "screen", "rolling cart": "cart",
  },
  "pathology-lab": {
    "glass-fronted cabinet": "cabinet", "glass bench": "glass",
  },
  "security-checkpoint": {
    "computer monitor": "monitor", keyboard: "keyboard", "passenger bin stack": "bin",
    "plastic bin": "bin", "gate seating": "seat", "charging shelf": "shelf", glass: "glass",
  },
  "conference-room": {
    "conference table": "table", "meeting-room chair": "chair", "meeting-room wall display": "screen",
    "conference camera": "camera", "meeting speaker bar": "speaker", "whiteboard marker": "marker",
  },
  "desktop-workstation-equipment": {
    "desktop station primary monitor": "monitor", "desktop station laptop keyboard": "keyboard",
    "desktop station full-size keyboard": "keyboard", "desktop station desktop mouse": "mouse",
    "desktop station usb-c docking station": "dock", "desktop station task lamp": "lamp",
    "desktop station desk surface": "desk", "desktop station ergonomic task chair": "chair",
    "desktop station plant pot": "pot", "desktop station recycling bin": "bin",
  },
  "office-network-rack": {
    "network cabinet shell": "cabinet", "network upper fiber patch panel": "panel",
    "network blue fiber trunk": "cable", "network blue patch cord group": "cable",
    "network upper ethernet switch": "switch", "network lower ethernet switch": "switch",
    "network upper server chassis": "server", "network lower server chassis": "server",
  },
  "microscope-workstation": { "microscope glass slide": "slide" },
};

// These are framing windows, not replacement points. The pin stays at the
// authored label position even for a large room entered via an overhead sign.
// Each triple is [centre x, centre y, width] on the verified 1600 × 900 photo.
export const pictureFrames = {
  "ward-nursing-station": { sha: "eab5131de2343602da9a37e11b18513c0da4d3ab0a3b902b216a8360b89f5116", views: {
    "teal stethoscope": [732, 608, 418],
    "chart clipboard": [918, 593, 340],
    "arm cuff": [1409, 681, 354],
    "nursing cart": [1430, 325, 377],
    "nurse's desk": [432, 547, 806],
    "computer display": [370, 378, 406],
    "ward hallway": [909, 185, 527],
    "bed curtain": [425, 136, 328],
    "phone receiver": [107, 457, 224],
    "digital thermometer": [1320, 565, 180],
    "glove dispenser": [1473, 148, 158],
    "lanyard": [1112, 658, 214],
    "sanitizer dispenser": [1194, 470, 266],
  } },
  "boarding-pass-reader": { sha: "86785d231d0ee739fbb2335bfd652210204b288de0d153b1fa03243791314888", views: {
    "boarding pass reader": [676, 422, 454],
    "desk mic": [186, 257, 389],
    "two-way radio": [341, 248, 319],
    "smartphone": [374, 441, 186],
    "qr code": [365, 435, 113],
    "swing gate": [951, 518, 635],
    "steel post": [1148, 526, 726],
    "queue strap": [1118, 229, 397],
    "carry-on": [1390, 682, 568],
    "telescoping suitcase handle": [1420, 438, 330],
    "zip pocket": [1353, 716, 368],
    "jetway": [740, 179, 571],
    "airliner": [1328, 83, 320],
    "terminal seating": [1413, 229, 404],
    "scan window": [680, 431, 186],
  } },
  "office-print-station": { sha: "da4a9fa88dcf0c35f44dbb1ea9304a70c028037facf8679a7d1658c6f5c7820e", views: {
    "multifunction printer": [382, 482, 1040],
    "raised scanner lid": [314, 252, 539],
    "scanner glass": [363, 362, 506],
    "printer control panel": [462, 423, 398],
    "open paper drawer": [490, 736, 497],
    "toner cartridge": [835, 470, 342],
    "two-hole punch": [805, 601, 232],
    "office task chair": [1464, 312, 374],
    "lever arch files": [618, 114, 317],
    "kraft envelope": [854, 148, 210],
    "white file boxes": [1068, 133, 263],
    "large binder clip": [860, 749, 216],
    "tape roll": [1263, 721, 218],
  } },
  "home-living-room": { sha: "b2dd374939381d7dcbbb99d8e8e776c182d13de4b22f36dab3e34c2ce9bb2c20", views: {
    "cream sofa": [861, 421, 893],
    "sofa seat cushion": [647, 467, 315],
    "sofa back cushion": [824, 366, 231],
    "fiddle-leaf fig": [361, 304, 754],
    "floor lamp": [508, 318, 596],
    "window curtain": [267, 189, 461],
    "television": [125, 357, 397],
    "media console": [163, 593, 474],
    "coffee table": [803, 693, 914],
    "open magazine": [983, 693, 460],
    "green armchair": [1457, 549, 611],
    "knitted throw": [1141, 472, 377],
    "woven rug": [1338, 790, 555],
    "open shelf": [1411, 299, 655],
    "tulips": [736, 473, 252],
  } },
  "office-building": { sha: "9403fc42abf40af87d59f9a12401e5dcff76256fc13870a7780e79ae8e3a7cdf", views: {
    "directory wall": [220, 448, 282], "reception counter": [240, 698, 512],
    planter: [60, 580, 190], "open plan office": [486, 484, 320], workstation: [410, 505, 155],
    desk: [505, 525, 230], monitor: [475, 499, 88], "office chair": [508, 542, 110],
    "conference room": [760, 470, 470], "meeting table": [760, 536, 208],
    "conference chair": [838, 549, 130], "glass wall": [740, 480, 448],
    "break room": [1021, 506, 450], kitchenette: [1007, 473, 272],
    refrigerator: [1125, 501, 197], "dining table": [1042, 604, 186],
    elevator: [1256, 467, 705], "elevator door": [1254, 465, 622],
    stairwell: [1410, 449, 436], "service core": [1383, 466, 827],
    "server rack": [1430, 705, 284], "air duct": [1452, 161, 143],
  } },
  hospital: { sha: "027bfd9596fe551b513c8cd68ebe487553c1d75f21609c7519b88296460116a8", views: {
    "emergency department": [166, 410, 559], "patient bed": [223, 536, 220],
    "reception desk": [91, 616, 306], "privacy curtain": [249, 450, 210],
    "pathology laboratory": [531, 449, 446], microscope: [448, 483, 119],
    "lab bench": [509, 533, 255], "bore opening": [905, 483, 148],
    "scanner bed": [841, 534, 207], "gantry ring": [898, 483, 244],
    monitor: [763, 451, 87], pharmacy: [1188, 488, 388], counter: [1145, 582, 236],
    "medication shelf": [1187, 466, 239], "surgical light": [1522, 411, 203],
    "operating table": [1519, 552, 214], "white triangle": [839, 263, 126],
    sign: [838, 266, 170], bench: [234, 865, 319],
  } },
  airport: { sha: "428e5f9dbcca0f19e8fcedc540a9715362bc55b9b2e51e31d39a4659133f31e1", views: {
    terminal: [375, 323, 730], "check-in counter": [128, 450, 340],
    "self-service check-in kiosk": [142, 718, 327], "departure hall": [380, 410, 837],
    "security screening": [555, 448, 357], "security lane": [501, 466, 251],
    "conveyor scanner": [598, 474, 214], "metal detector": [473, 448, 228],
    "X-ray machine": [603, 455, 186], "departure concourse": [905, 473, 462],
    "gate lounge": [1078, 532, 378], "jet bridge": [951, 425, 396],
    "waiting seats": [834, 495, 250], "baggage claim": [1240, 730, 685],
    "baggage carousel": [1157, 678, 482], suitcase: [1143, 698, 162],
    luggage: [1464, 822, 269], aircraft: [1217, 438, 382],
    engine: [1261, 464, 95], "control tower": [1180, 314, 150],
    "ground vehicle": [1032, 477, 113], "aircraft wing": [1316, 433, 206],
  } },
  apartment: { sha: "90b90990ed24ec4324aa0b9345a0db650baf1a8bd03267ab6f53d5984d8c5ff2", views: {
    "living room": [350, 254, 675], kitchen: [1250, 250, 666],
    bedroom: [350, 698, 681], bathroom: [1258, 700, 630],
    sofa: [441, 361, 346], bed: [334, 735, 427], stove: [1186, 311, 177],
    bathtub: [1465, 795, 276], wardrobe: [605, 651, 356], island: [1246, 397, 392],
    refrigerator: [995, 312, 349], "coffee table": [394, 405, 204],
  } },
  "conference-room": { sha: "d12438f3e95d9d580d0beb21b18baa7547d921ce18f205a61b279219a82533e1", views: {
    "conference room entry": [382, 458, 745], "conference glass door handle": [274, 510, 226],
    "conference table": [772, 560, 812], "conference tabletop": [787, 524, 780],
    "meeting-room chair": [494, 586, 537], "meeting-room wall display": [941, 282, 348],
    "conference credenza": [341, 494, 685], "conference room carpet": [1327, 714, 408],
  } },
  "emergency-department": { sha: "0d5878b4fa27bb1cff5c82d21e8e28aa4e22c8d1885160bd9f2dc3191d94ec47", views: {
    "triage bay": [181, 352, 536], "triage counter": [166, 378, 375],
    "waiting wheelchair": [108, 584, 329], "ed resuscitation bay": [659, 507, 654],
    "resuscitation stretcher": [613, 567, 363], "examination bay": [1288, 534, 737],
    "ed nurse station": [732, 177, 428], "operating theatre doorway": [1368, 166, 440],
  } },
  "baggage-service-desk": { sha: "e6960ee5da74727d72647a1483f2ccc58794a636778c82ba316b7df30c987f13", views: {
    key: [418, 246, 102], "computer keyboard": [370, 248, 210],
    "upright suitcase": [406, 624, 617], "open suitcase": [1183, 577, 855],
    "luggage tag": [927, 219, 174], "desk telephone": [546, 226, 175],
  } },
  "customs-baggage-examination": { sha: "14415cb0597bdd93dcda2448a9c05b2aaf41e341a466a2f238ecdc0a9e611688", views: {
    scale: [438, 342, 426], gloves: [217, 305, 111], scanner: [734, 228, 583],
    "empty suitcase": [701, 425, 345],
  } },
  "microscope-workstation": { sha: "c2d5ff3cb6db3262a4adba64367f320280abb11c95cbb762f727c052492e274a", views: {
    "microscope glass slide": [553, 448, 260],
  } },
};

// Centers and view widths on the original 1600×900 photographs. These supersede unreliable
// legacy anchors in the dictionary only. The two produce scenes share the same published pixels.
const producePhoto = "c09efe1e2eccde845e097be6000e691d63e7baa934f2c0aa1eda524725803475";
export const reviewedCrops = {
  "baggage-drop-station": { sha: "ae99367a4eadff96cac480b88e6dcc41f585b2078615786283116bd8bd117e90", points: {
    "left baggage scale": [365, 727, 310], "left blank screen": [283, 173, 224],
    "left bag conveyor": [600, 547, 285], "left scanner housing": [553, 96, 84],
    "left tag roll": [412, 330, 92], "center conveyor roller": [1070, 546, 157],
    "right blank screen": [1348, 166, 127], "right scale platform": [1419, 550, 223],
    "right tag roll": [1360, 348, 76], "handheld tag scanner": [318, 280, 82],
    "drop control tablet": [225, 307, 120], "drop conveyor suitcase": [548, 411, 203],
    "second conveyor suitcase": [967, 398, 219], "drop suitcase wheel": [492, 481, 57],
    "platform guardrail": [362, 627, 212], "access door handle": [353, 518, 60],
  } },
  "supermarket-produce-department": { sha: producePhoto, points: {
    "produce left banana bunch": [47, 160, 142], "produce red grape cluster": [240, 199, 104],
    "produce green grape cluster": [148, 170, 94], "produce pear row": [380, 184, 130],
    "produce red apple cluster": [96, 314, 141], "produce green apple cluster": [290, 370, 164],
    "produce orange mound": [564, 170, 138], "produce lemon cluster": [651, 298, 71],
    "produce lime cluster": [720, 306, 60], "produce carrot bunch": [951, 393, 131],
    "produce broccoli crown": [1083, 260, 91], "produce cauliflower head": [1205, 300, 75],
    "produce red cabbage head": [1368, 365, 76], "produce potato cluster": [1401, 485, 109],
    "produce white mushroom cluster": [1009, 341, 78], "produce brown mushroom cluster": [1077, 404, 85],
    "produce red onion cluster": [253, 626, 104], "produce asparagus bundle": [1156, 577, 106],
    "produce cherry tomato cluster": [953, 296, 71], "produce eggplant cluster": [1254, 264, 69],
    "produce digital scale": [600, 453, 166], "produce stainless bowl": [611, 377, 189],
    "produce handbasket rim": [254, 751, 175], "produce anti-fatigue mat": [1383, 774, 298],
  } },
  "produce-weighing-station": { sha: producePhoto, points: {
    "weighing station digital scale": [603, 462, 198], "weighing station stainless bowl": [612, 378, 214],
    "weighing station bowl rim": [620, 349, 140], "weighing station bowl interior": [617, 362, 114],
    "weighing station touch display": [579, 458, 112], "weighing station display bezel": [625, 464, 74],
    "weighing station bag roll": [792, 417, 131], "weighing station bag roll core": [751, 430, 59],
    "weighing station dispenser base": [792, 532, 117], "weighing station hanging bag": [857, 546, 102],
    "weighing station counter front panel": [636, 572, 189], "weighing station black corner guard": [804, 603, 69],
  } },
  "refrigerated-display-case": { sha: "80f2242e79d3edd8ac7bf10739a821c09a2c4f37e8abbc56e961f96be942b1a4", points: {
    "merchandiser canopy": [809, 43, 436], "left door handle": [202, 367, 99],
    "center door handle": [821, 402, 121], "right door handle": [1365, 450, 118],
    "center milk jug": [701, 349, 99], "center milk cap": [698, 277, 60],
    "upper egg carton": [1174, 184, 134], "lower egg carton": [1164, 329, 119],
    "egg carton cup": [1137, 204, 55], "right shelf rail": [1235, 490, 107],
    "black kickplate": [350, 737, 195], "condenser grille": [1219, 854, 176],
    "bottom grille slat": [339, 705, 100], "right side panel": [1448, 380, 164],
  } },
};

// Full phrase pronunciations reviewed in context. In particular, produce is a noun in these phrases.
export const scenePronunciations = {
  "emergency department": "ɪˈmɜːdʒənsi dɪˈpɑːtmənt", "reception desk": "rɪˈsepʃən desk",
  "privacy curtain": "ˈprɪvəsi ˌkɜːtən", "patient bed": "ˈpeɪʃənt bed",
  "departure hall": "dɪˈpɑːtʃə hɔːl", "check-in counter": "ˈtʃek ɪn ˌkaʊntə",
  "self-service check-in kiosk": "ˌself ˈsɜːvɪs ˌtʃek ɪn ˈkiːɒsk", "boarding time": "ˈbɔːdɪŋ taɪm",
  "conference room": "ˈkɒnfərəns ruːm", "office chair": "ˈɒfɪs tʃeə",
  "server rack": "ˈsɜːvə ræk", "living room": "ˈlɪvɪŋ ruːm", "bathtub": "ˈbɑːθtʌb",
  "kitchen island": "ˈkɪtʃɪn ˌaɪlənd", "coffee table": "ˈkɒfi ˌteɪbəl",
  "steam iron": "stiːm ˈaɪən", "ironing board": "ˈaɪənɪŋ bɔːd", "tape measure": "ˈteɪp meʒə",
  "shirt collar": "ʃɜːt ˈkɒlə", "soleplate": "ˈsəʊlpleɪt", "pincushion": "ˈpɪnkʊʃən",
  "spool of thread": "spuːl əv θred", "sew on a button": "səʊ ɒn ə ˈbʌtən",
  "washing machine": "ˈwɒʃɪŋ məˌʃiːn", "laundry basket": "ˈlɔːndri ˌbɑːskɪt",
  "shopping bag": "ˈʃɒpɪŋ bæɡ", "paper bag": "ˈpeɪpə bæɡ",
  "red bell pepper": "red bel ˈpepə", "paper grocery bag": "ˈpeɪpə ˈɡrəʊsəri bæɡ",
  "frozen peas": "ˌfrəʊzən ˈpiːz", "tumble dryer": "ˈtʌmbəl ˌdraɪə",
  "gentle cycle": "ˈdʒentəl ˌsaɪkəl", "drum perforations": "drʌm ˌpɜːfəˈreɪʃənz",
  "produce aisle": "ˈprəʊdjuːs aɪl", "produce crate": "ˈprəʊdjuːs kreɪt",
  "boarding pass": "ˈbɔːdɪŋ pɑːs", "printed receipt": "ˈprɪntɪd rɪˈsiːt",
  "sold by weight": "səʊld baɪ weɪt", "split the payment": "splɪt ðə ˈpeɪmənt",
  "payment keypad": "ˈpeɪmənt ˈkiːpæd", "checkout counter": "ˈtʃekaʊt ˈkaʊntə",
  "baggage claim": "ˈbæɡɪdʒ kleɪm", "boarding gate": "ˈbɔːdɪŋ ɡeɪt",
  "cash drawer": "kæʃ drɔː", "lounge seat": "laʊndʒ siːt",
  "bok choy": "bɒk ˈtʃɔɪ", "orange payment key": "ˈɒrɪndʒ ˈpeɪmənt kiː",
};

// A dictionary card can use a picture with a more specific sense than the
// lexical graph. Keep its bilingual example tied to that pictured meaning.
export const picturePractice = {
  blade: workflowPractice["meal-prep"].blade,
  salt: workflowPractice["meal-prep"].salt,
  garlic: workflowPractice["meal-prep"].garlic,
  peel: workflowPractice["meal-prep"]["potato peel"],
  slice: ["Add a slice of cucumber to the sandwich.", "在三明治里加一片黄瓜。"],
  seed: ["I found a seed inside the pepper.", "我在甜椒里面发现了一粒籽。"],
  rim: ["Wipe the rim of the bowl.", "擦一下碗沿。"],
  valve: workflowPractice["under-sink-cabinet"].valve,
  grip: workflowPractice["under-sink-cabinet"].grip,
  drop: ["A drop of water fell into the basin.", "一滴水落进了盆里。"],
  nut: ["The plumber tightened the nut on the pipe.", "水管工拧紧了管子上的螺母。"],
  tape: ["The plumber used tape to seal the threads.", "水管工用密封带密封了螺纹。"],
  bucket: workflowPractice["under-sink-cabinet"].bucket,
  brush: workflowPractice["under-sink-cabinet"]["scrub brush"],
  iron: ["Could I borrow your iron to press this shirt?", "能借你的熨斗熨一下这件衬衫吗？"],
  scale: ["Put your suitcase on the scale, please.", "请把行李箱放在秤上。"],
  step: ["Watch your step as you get off the bus.", "下车时注意脚下的台阶。"],
  sign: ["Follow the sign to the pharmacy.", "跟着标志牌去药房。"],
  table: ["Could you put the papers on the table?", "能把文件放到桌上吗？"],
  monitor: ["The monitor is on, but the screen is blank.", "显示器开着，屏幕却没有画面。"],
  path: ["This path leads to the pond.", "这条小径通往池塘。"],
  branch: ["A bird landed on the lowest branch.", "一只鸟落在了最低的树枝上。"],
  frame: ["The door won't close because the frame is bent.", "门框变形了，门关不上。"],
  plate: ["Can you put the sandwich on a plate?", "可以把三明治放在盘子里吗？"],
  plates: ["The clean plates are in the cupboard.", "洗好的盘子在橱柜里。"],
  cable: ["Is the cable long enough to reach the socket?", "线缆够长，能接到插座吗？"],
  belt: ["I need a belt for these trousers.", "穿这条裤子我得系腰带。"],
  rail: ["Each wheel rests on a steel rail.", "每个车轮都压在一根钢轨上。"],
  hook: ["Hang your coat on the hook by the door.", "把外套挂在门边的挂钩上。"],
  sheet: ["I put a clean sheet on the bed.", "我给床铺了张干净的床单。"],
  toilet: ["The toilet won't flush.", "马桶冲不了水。"],
  globe: ["Can you find Japan on this globe?", "你能在这个地球仪上找到日本吗？"],
  tap: ["Turn off the tap when the bucket is full.", "水桶接满后就关上水龙头。"],
  pipe: ["There's a leak in the pipe.", "水管漏了。"],
  pepper: ["I sliced a red pepper for the salad.", "我切了一个红甜椒做沙拉。"],
  keyboard: ["The keyboard is plugged into the computer.", "键盘已连接到电脑。"],
  tablet: ["Does this medicine come in tablet form?", "这种药有片剂吗？"],
  gloves: ["The inspector put on a pair of gloves.", "检查员戴上了一副手套。"],
  banana: ["I'll take a banana for the trip.", "我带根香蕉路上吃。"],
  roller: ["One roller on the conveyor has stopped turning.", "传送带上有个滚筒不转了。"],
  receipt: ["Could I have a receipt, please?", "请给我一张小票，好吗？"],
  lime: ["Squeeze half a lime over the salad.", "把半个青柠的汁挤到沙拉上。"],
  lid: ["Close the lid before you carry the case.", "提箱子前先把盖子合上。"],
};

// A literal match alone is insufficient for these scene-specific examples.
export const scenePractice = {
  ...workflowPractice,
  apartment: {
    island: ["We eat breakfast at the kitchen island.", "我们在厨房中岛旁吃早餐。"],
    "living room": ["We usually read in the living room after dinner.", "我们通常晚饭后在客厅阅读。"],
    kitchen: ["The kitchen is bright in the morning.", "厨房早上很明亮。"],
    bedroom: ["The bedroom window faces the courtyard.", "卧室的窗户朝向内院。"],
    bathroom: ["The bathroom door is beside the bedroom.", "浴室门在卧室旁边。"],
    sofa: ["Leave the cushions on the sofa after you tidy up.", "整理好以后把靠垫放回沙发上。"],
    bed: ["Please make the bed before the guests arrive.", "客人到达前请把床铺整理好。"],
    refrigerator: ["The fruit is on the top shelf of the refrigerator.", "水果在冰箱的上层搁板上。"],
    shower: ["The shower is in the bathroom next to the bathtub.", "淋浴在浴室里，位于浴缸旁边。"],
  },
  "outpatient-registration": {
    ...workflowPractice["outpatient-registration"],
    "printed receipt": ["Can I get a printed receipt for my registration fee?", "能给我一张挂号费的纸质收据吗？"],
  },
  "ward-nursing-station": {
    "visiting hours": ["What are the visiting hours today?", "今天的探视时间是什么时候？"],
    "sign in at the desk": ["Please sign in at the desk before entering the ward.", "进入病区前请先在服务台登记。"],
    "request a blanket": ["You can request a blanket at the nurses' station.", "你可以在护士站要一条毯子。"],
    "ask about discharge": ["I need to ask about discharge before I leave.", "我离开前需要询问出院事宜。"],
    "patient handover": ["The nurses discussed the patient handover at the station.", "护士们在护士站讨论患者交接。"],
    "call for assistance": ["Press the call button if you need assistance.", "如果需要帮助，请按呼叫按钮。"],
    "check the vital signs": ["The nurse will check the vital signs again.", "护士会再次检查生命体征。"],
    "update the chart": ["Please update the chart after the examination.", "检查后请更新记录表。"],
    "put on gloves": ["Put on gloves before you change the dressing.", "更换敷料前请戴上手套。"],
    "answer the call": ["A nurse came over in response to the call.", "护士听到呼叫后过来了。"],
    "wheel the cart": ["Please wheel the cart to the next room.", "请把护理车推到下一个房间。"],
    "close the curtain": ["Close the curtain to give the patient some privacy.", "拉上隔帘，让患者有一点隐私。"],
  },
  "boarding-pass-reader": {
    "join the boarding line": ["Please join the boarding line when your group is called.", "叫到你的登机组别后请加入登机队伍。"],
    "wait for your group": ["Wait near the gate until your group is called.", "在登机口附近等到叫到你的组别。"],
    "scan the barcode": ["Scan the barcode on your phone at the reader.", "在读取器上扫描手机上的条形码。"],
    "wait for the green arrow": ["Wait for the green arrow before you move forward.", "等绿色箭头亮起后再向前走。"],
    "try the other reader": ["If it does not work, try the other reader.", "如果不行，就试试另一台读取器。"],
    "my pass won't scan.": ["My pass won't scan, so I need some help.", "我的登机牌扫不出来，所以我需要帮忙。"],
    "show your passport": ["Please show your passport to the gate agent.", "请把护照出示给登机口工作人员。"],
    "open the barrier": ["The barrier will open once your pass is accepted.", "登机牌通过后闸门就会打开。"],
    "keep your bag with you": ["Keep your bag with you as you pass through the barrier.", "通过闸机时请随身带好行李。"],
    "wait at the gate": ["We can wait at the gate until boarding starts.", "我们可以在登机口等到开始登机。"],
    "board the aircraft": ["Passengers in group three may board the aircraft now.", "第三组乘客现在可以登上飞机了。"],
    "follow the green arrow": ["Follow the green arrow to the open lane.", "沿绿色箭头走向开放通道。"],
  },
  "office-print-station": {
    ...workflowPractice["office-print-station"],
    "make a photocopy": ["I need to make a photocopy of this contract.", "我需要把这份合同复印一份。"],
    "print on both sides": ["Please print on both sides to save paper.", "请双面打印以节省纸张。"],
    "paper jam": ["The printer stopped because of a paper jam.", "打印机因为卡纸停了。"],
    "refill the paper tray": ["Could you refill the paper tray before the meeting?", "你能在会议前给纸盒加纸吗？"],
    "replace the toner": ["The pages are pale, so we need to replace the toner cartridge.", "打印页颜色很淡，我们需要更换碳粉盒。"],
    "could you print three sets?": ["Could you print three sets for the workshop?", "能帮我为培训打印三套吗？"],
    "scan a document": ["I need to scan a document and email it.", "我需要扫描一份文件并发邮件。"],
    "clear the paper jam": ["Follow the printer’s instructions to clear the paper jam.", "按照打印机的提示清理卡纸。"],
    "staple the pages": ["Please staple the pages in the top-left corner.", "请把纸张订在左上角。"],
    "file the report": ["After the meeting, file the report in the blue folder.", "会议结束后把报告归档到蓝色文件夹里。"],
    "print in color": ["We need to print in color for the presentation.", "演示文稿需要彩色打印。"],
    "load the paper": ["Load the paper according to the direction shown on the tray.", "按照纸盒上的方向提示装入纸张。"],
  },
  "home-living-room": {
    "living room": ["The family is relaxing in the living room.", "一家人在客厅里放松。"],
    "sit on the sofa": ["Come and sit on the sofa while we talk.", "过来坐在沙发上，我们聊一会儿。"],
    "turn down the volume": ["Please turn down the volume during the phone call.", "打电话时请把音量调低。"],
    "change the channel": ["Can you change the channel to the news?", "你能把频道换到新闻台吗？"],
    "put the mug on the coffee table": ["Put the mug on the coffee table so it is easy to reach.", "把杯子放到茶几上，拿起来更方便。"],
    "where is the remote?": ["Where is the remote? I want to pause the film.", "遥控器在哪里？我想暂停电影。"],
    "sit in the armchair": ["Grandpa likes to sit in the armchair by the lamp.", "爷爷喜欢坐在灯旁的扶手椅上。"],
    "turn on the lamp": ["Turn on the lamp when the room gets dark.", "房间变暗时打开落地灯。"],
    "open the curtains": ["Open the curtains and let in some morning light.", "拉开窗帘，让早晨的阳光进来。"],
    "pick up the remote": ["Pick up the remote from the coffee table.", "从茶几上拿起遥控器。"],
    "read the magazine": ["I like to read the magazine in this chair.", "我喜欢坐在这把椅子上看杂志。"],
    "water the plant": ["Please water the plant once a week.", "请每周给植物浇一次水。"],
  },
  "baggage-service-desk": { ...workflowPractice["baggage-service-desk"], key: ["Press the Enter key on the keyboard.", "按一下键盘上的回车键。"] },
  "customs-baggage-examination": { scale: picturePractice.scale, gloves: picturePractice.gloves },
  "hospital-pharmacy": { ...workflowPractice["hospital-pharmacy"], tablet: picturePractice.tablet },
  "tablet-counting-bench": { tablet: picturePractice.tablet },
  "office-building": { monitor: picturePractice.monitor },
  "office-refrigerator-interior": { plate: picturePractice.plate },
  "security-checkpoint": { ...workflowPractice["security-checkpoint"], frame: picturePractice.frame },
  "microscope-workstation": { "microscope glass slide": ["The sample is on a microscope glass slide.", "样本在一片显微镜载玻片上。"] },
};

// Original bilingual lines. The key is the full headword, including the complete phrase where applicable.
export const practice = {
  // Core workflow sentences for the hospital, airport and office themes.
  // Keep these short and operational so a learner can reuse them immediately.
  clinic: ["This clinic accepts appointments in the morning.", "这家诊所上午接诊预约。"],
  department: ["Which department should I visit for this appointment?", "这次预约应该去哪个科室？"],
  ward: ["The nurse showed us the way to the ward.", "护士带我们找到了病房。"],
  specialist: ["The clinic referred me to a specialist.", "诊所把我转诊给了一位专科医生。"],
  consultation: ["The consultation starts after the records are checked.", "核对病历后开始问诊。"],
  prescription: ["Please bring the prescription to the pharmacy counter.", "请把处方拿到药房柜台。"],
  tablet: ["The pharmacist checked the tablet name on the label.", "药师核对了标签上的药片名称。"],
  "blood sample": ["The technician labeled the blood sample before testing it.", "技术人员在检测前给血样贴好了标签。"],
  sample: ["The sample is ready for the next test.", "样本已经准备好进行下一项检测。"],
  tissue: ["The tissue is placed in a labeled container.", "组织被放入贴好标签的容器中。"],
  slide: ["Place the prepared slide under the microscope.", "把制好的载玻片放到显微镜下。"],
  analysis: ["The analysis compares the new result with the previous record.", "分析会把新结果与之前的记录进行比较。"],
  observe: ["Observe the sample before you record the result.", "记录结果前先观察样本。"],
  examine: ["The technician will examine the slide carefully.", "技术人员会仔细检查载玻片。"],
  symptom: ["Tell the nurse when the symptom first appeared.", "告诉护士症状最早是什么时候出现的。"],
  pain: ["Please describe where you feel the pain.", "请描述你感到疼痛的位置。"],
  fever: ["The nurse asked whether I had a fever.", "护士询问我是否发烧。"],
  cough: ["The form asks how long the cough has lasted.", "表格询问咳嗽持续了多久。"],
  diagnosis: ["The doctor explained the diagnosis in simple terms.", "医生用简单的话解释了诊断结果。"],
  recovery: ["The nurse explained what to expect during recovery.", "护士解释了恢复期间可能出现的情况。"],
  infection: ["The doctor asked about signs of infection.", "医生询问是否有感染迹象。"],
  terminal: ["The terminal map shows the way to the security checkpoint.", "航站楼地图标出了前往安检处的路线。"],
  luggage: ["Please keep your luggage with you in the queue.", "排队时请把行李放在身边。"],
  boarding: ["Boarding begins when the gate announcement is made.", "登机在登机口广播后开始。"],
  delay: ["The display shows a delay for the next flight.", "显示屏显示下一趟航班延误。"],
  "boarding pass": ["Keep your boarding pass ready at the gate.", "在登机口准备好登机牌。"],
  agenda: ["I sent the meeting agenda before lunch.", "我在午餐前发出了会议议程。"],
  minutes: ["Please add that decision to the meeting minutes.", "请把那个决定写进会议纪要。"],
  deadline: ["Can we confirm the deadline before we start?", "我们开始前能确认截止日期吗？"],
  task: ["I assigned the next task to the design team.", "我把下一项任务分配给了设计团队。"],
  presentation: ["The presentation is ready on the shared screen.", "演示文稿已经显示在共享屏幕上。"],
  document: ["Please attach the document to the email.", "请把文件附在邮件里。"],
  network: ["The office network is slow this morning.", "今天早上的办公网络很慢。"],
  connection: ["Check the connection before restarting the device.", "重启设备前先检查连接。"],
  browser: ["Open the browser and sign in to the work account.", "打开浏览器并登录工作账户。"],
  password: ["Do not share your work password in a message.", "不要在消息里分享工作密码。"],
  "patient bed": ["Is there room for a chair beside the patient’s bed?", "病床旁边能放一把椅子吗？"],
  "emergency department": ["Which entrance leads to the emergency department?", "去急诊科走哪个入口？"],
  "reception desk": ["Please check in at the reception desk.", "请在接待台登记。"],
  "privacy curtain": ["Could you draw the privacy curtain?", "可以把隔帘拉上吗？"],
  "bedside monitor": ["The nurse checked the bedside monitor.", "护士查看了床旁监护仪。"],
  "queue ticket dispenser": ["Take a number from the queue ticket dispenser.", "请在取号机上取号。"],
  "blood test": ["When will I get my blood test results?", "我什么时候能拿到验血结果？"],
  "medicine bottle": ["The label on this medicine bottle is hard to read.", "这个药瓶的标签看不清楚。"],
  "pill counting tray": ["The pharmacist placed the tablets on a pill counting tray.", "药师把药片放在数药盘上。"],
  "microscope": ["Can I look at the sample under the microscope?", "我能用显微镜看一下样本吗？"],
  "check-in counter": ["When does the check-in counter close?", "值机柜台什么时候关闭？"],
  "self-service check-in kiosk": ["I printed my boarding pass at a self-service check-in kiosk.", "我在自助值机设备上打印了登机牌。"],
  "departure hall": ["Let's meet in the departure hall at six.", "我们六点在出发大厅见。"],
  "security screening": ["How long does security screening usually take?", "过安检通常要多久？"],
  "carry-on bag": ["Will this carry-on bag fit under the seat?", "这个随身包能放到座位下面吗？"],
  "gate change": ["Did you hear the announcement about the gate change?", "你听到更换登机口的广播了吗？"],
  "gate number": ["Is the gate number on my boarding pass?", "我的登机牌上有登机口编号吗？"],
  "boarding time": ["Has the boarding time changed?", "登机时间变了吗？"],
  "jet bridge": ["We walked down the jet bridge to the plane.", "我们沿着登机桥走上飞机。"],
  "aisle seat": ["Could I have an aisle seat, please?", "能给我一个靠过道的座位吗？"],
  "baggage claim": ["Follow the signs to baggage claim.", "跟着指示牌去行李提取处。"],
  "checked baggage": ["My checked baggage hasn't arrived.", "我的托运行李还没到。"],
  "luggage tag": ["Is that your name on the luggage tag?", "行李牌上写的是你的名字吗？"],
  "suitcase": ["My suitcase is the blue one with a yellow strap.", "我的行李箱是系着黄色带子的那个蓝箱子。"],
  "reception counter": ["I'll meet you by the reception counter.", "我在接待柜台旁等你。"],
  "office chair": ["How do I adjust the height of this office chair?", "这把办公椅怎么调高度？"],
  "conference room": ["I've booked the conference room for two o'clock.", "我订了两点的会议室。"],
  "meeting table": ["There are six chairs around the meeting table.", "会议桌旁有六把椅子。"],
  "conference table": ["The microphones are in the middle of the conference table.", "麦克风在会议桌中央。"],
  "break room": ["There's fresh coffee in the break room.", "休息室里有刚煮好的咖啡。"],
  "server rack": ["Which server rack holds the new switches?", "新交换机装在哪个服务器机架上？"],
  "living room": ["I left my phone in the living room.", "我把手机落在客厅了。"],
  "coffee table": ["Your keys are on the coffee table.", "你的钥匙在茶几上。"],
  "kitchen island": ["There's space to chop vegetables on the kitchen island.", "厨房岛台上有地方切菜。"],
  "stove": ["Did you turn off the stove?", "你关炉灶了吗？"],
  "coffee machine": ["The coffee machine needs more water.", "咖啡机需要加水了。"],
  "bathtub": ["The bathtub is almost full.", "浴缸里的水快满了。"],
  "bath mat": ["Hang the bath mat up to dry.", "把浴室垫挂起来晾干。"],
  "wardrobe": ["There's a spare hanger in the wardrobe.", "衣柜里有个多余的衣架。"],
  "steam iron": ["Let the steam iron cool before putting it away.", "等蒸汽熨斗冷却后再收好。"],
  "ironing board": ["Could you set up the ironing board by the window?", "你能把熨衣板支在窗边吗？"],
  "shirt cuff": ["Unbutton the shirt cuff and lay it flat.", "把袖口的纽扣解开，再把袖口铺平。"],
  "sew on a button": ["Can you show me how to sew on a button?", "你能教我怎么缝纽扣吗？"],
  "tape measure": ["Use the tape measure to check the length of the trousers.", "用软尺量一下裤长。"],
  "laundry basket": ["Put the dirty towels in the laundry basket.", "把脏毛巾放进洗衣篮。"],
  "washing machine": ["Could you take the sheets out of the washing machine?", "你能把床单从洗衣机里拿出来吗？"],
  "shopping bag": ["Would you like a shopping bag for those?", "这些东西需要购物袋吗？"],
  "paper bag": ["The bread is in the paper bag.", "面包在纸袋里。"],
  "red bell pepper": ["Put the red bell pepper on top so it doesn't get crushed.", "把红甜椒放在上面，免得压坏。"],
  "insulated shopping bag": ["I put the frozen peas in the insulated shopping bag.", "我把冷冻豌豆放进了保冷购物袋。"],
  "gentle cycle": ["Wash this sweater on the gentle cycle.", "这件毛衣要用轻柔档洗。"],
  "drying rack": ["There's room for the shirt on the drying rack.", "晾衣架上还有地方晾这件衬衫。"],
  food: ["Is there any food left in the fridge?", "冰箱里还有吃的吗？"],
  meal: ["We shared a meal after work.", "下班后，我们一起吃了顿饭。"],
  breakfast: ["What do you usually have for breakfast?", "你早餐通常吃什么？"],
  lunch: ["I brought my lunch from home.", "我的午餐是从家里带来的。"],
  dinner: ["Shall we make dinner together?", "我们一起做晚饭好吗？"],
  bread: ["Could I have another slice of bread?", "可以再给我一片面包吗？"],
  rice: ["Would you like rice with your soup?", "喝汤时要配点米饭吗？"],
  pasta: ["I tossed the pasta with some fresh tomatoes.", "我把意大利面和一些新鲜番茄拌在了一起。"],
  potato: ["Cut the potato into small pieces.", "把土豆切成小块。"],
  tomato: ["Slice the tomato for the sandwich.", "把番茄切成片，夹在三明治里。"],
  onion: ["Chop the onion while the pan heats up.", "趁锅加热时把洋葱切碎。"],
  garlic: ["This sauce only needs one clove of garlic.", "这份酱只需要一瓣大蒜。"],
  carrot: ["Peel the carrot before you grate it.", "先把胡萝卜削皮，再擦成丝。"],
  apple: ["She cut the apple into four pieces.", "她把苹果切成四块。"],
  orange: ["I peeled an orange for my lunch.", "我剥了个橙子，留到午餐时吃。"],
  milk: ["Would you like some milk in your tea?", "你的茶里要加点牛奶吗？"],
  cheese: ["There's a piece of cheese in my sandwich.", "我的三明治里有一片奶酪。"],
  airport: ["How long does it take to get to the airport?", "到机场要多久？"],
  flight: ["Our flight leaves at seven this evening.", "我们的航班今晚七点起飞。"],
  passport: ["Keep your passport handy at the gate.", "在登机口把护照放在方便拿取的地方。"],
  queue: ["Is this the queue for the checkout?", "这是排队结账的队伍吗？"],
  receipt: ["Could I have a receipt, please?", "请给我一张小票，好吗？"],
  appointment: ["I have an appointment at ten.", "我约的是十点。"],
  meeting: ["Could we move the meeting to Thursday?", "我们可以把会议改到星期四吗？"],
  anxious: ["I felt anxious while I waited for the result.", "等结果的时候，我心里很不安。"],
  joy: ["Her face lit up with joy.", "她高兴得满脸笑容。"],
  hope: ["I hope the weather clears up soon.", "我希望天气快点放晴。"],
  usually: ["I usually walk to the office.", "我通常步行上班。"],
  because: ["We took the bus because it was raining.", "因为下雨，我们坐了公交车。"],
  the: ["Could you close the door behind you?", "请随手把门关上，好吗？"],
  "sold by weight": ["These apples are sold by weight.", "这些苹果是按重量卖的。"],
  "split the payment": ["Could I split the payment between two cards?", "我可以用两张卡分开付款吗？"],
  "printed receipt": ["Would you like a printed receipt?", "您需要纸质小票吗？"],
  "produce aisle": ["You can find fresh herbs in the produce aisle.", "果蔬区可以买到新鲜香草。"],
  "bok choy": ["Rinse the bok choy before you add it to the soup.", "把小白菜洗净，再放进汤里。"],
};
