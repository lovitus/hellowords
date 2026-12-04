// These dictionary headwords can be illustrated by a photographed object of the same name.
// Other words retain their text even if an incidental scene label shares their spelling.
export const pictureWords = new Set(`
almond ankle ant apartment apple apron aquarium arm armchair artwork asparagus backpack badge bag bagel
balcony ball balloon banana bandage barn barrel basin basket basketball bathroom bathtub battery
bean beanie bed bedroom bee beef beet bell belt bench berry bicycle bin binder bird blanket blender
blossom blueberry boat bone book bookmark bookshelf boot bottle bowl box bracelet branch bread brick
bridge broccoli broom brush bucket bud building bulb bun bus bush butter butterfly button cabbage
cabinet cable cactus cage cake calculator camera can candle cap cape car carpet carriage carrot cart
case cassette castle cat caterpillar cauliflower ceiling celery cell chair chalk charger cheese chef cherry
chest chicken chimney chocolate chopsticks church clamp clay clip clipboard clock cloth cloud coat
coffee coin collar column comb computer concrete cone cookie cooler cord corn corridor cotton couch
counter countertop cover cow crab cracker crate cream crib cucumber cup cupboard curb curtain cushion
cutlery daisy date desk dessert diagram dial dish dishwasher display dock dog doll dolphin door dough
drain drawer dress drill drum duck duct ear earth egg elbow elevator engine envelope eraser exit eye
fabric face faucet feather fern fence ferry field fig file filter finger fingers fir fish flag flashlight
flask floor flour flower flute foam folder food foot fork fountain frame freezer fridge frog fruit
funnel furnace furniture garlic gate gauge gazebo gear gel glass glasses globe glove gloves glue goat
goggles gown grain grape grass grater gravel greenhouse grill guitar gum gutter hair hall hammer hand
handbag handle hanger hat head headphones headset headrest heart hedge heel helmet herb hinge hip
holder hook horn hose hospital hotel house hub ice instrument iron island ivy jacket jar jaw jeans
joystick jug juice kettle key keyboard kidney kitchen knee knife knob label ladder lake lamp lantern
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
slide slipper sloth snail sneaker snow soap sock socks socket soda sofa soil soup speaker spider
spinach spine sponge spoon spray spring sprout squirrel stack stadium stairs stamp stapler station
statue steak steam steel stem step sticker stool storm stove strap straw strawberry street string
stroller subway sugar suit suitcase supermarket sweater switch syringe syrup table tablet tag tail
tank tap tape tarp taxi tea teeth telephone telescope terminal thermometer thigh thread throat thumb
ticket tie tile timer tire tissue toast toe toilet tomato tongue tongs tool toolbox toothbrush towel
tower track tractor train trap tray tree triangle trolley trousers truck trunk tube tulip umbrella
uniform urn vacuum valve vase vein violin wallet wall wardrobe washer watch water watermelon wax
web wheel wheelchair window wine wing wire wood wool wrench wrist yarn yogurt yolk zipper
`.trim().split(/\s+/));

// Explicit equivalences for photographs whose authored label is more specific than the headword.
// Each key names one exact scene label. No substring search, object recognition or inferred category.
export const pictureAliases = {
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
  "office-building": { "office chair": "chair" },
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

// Original bilingual lines. The key is the full headword, including the complete phrase where applicable.
export const practice = {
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
  "boarding pass": ["Can I show you my boarding pass on my phone?", "可以给您看我手机上的登机牌吗？"],
  "produce aisle": ["You can find fresh herbs in the produce aisle.", "果蔬区可以买到新鲜香草。"],
  "bok choy": ["Rinse the bok choy before you add it to the soup.", "把小白菜洗净，再放进汤里。"],
};
