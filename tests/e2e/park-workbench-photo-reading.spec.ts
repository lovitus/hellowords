import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { photoReader } from "./photo-journey";

// Independently located on the original 1600 × 900 photographs. The click
// must still land on the physical object if the scene moves its label.
const scenes = [
  {
    id: "city-park", title: "城市公园 City park", photo: "/scenes/city-park-bright-v2.jpg",
    sha256: "1c55bb1f7b24f1854d1de7507d903d6e730cfc6b9742078f327a3492b8e94782",
    object: { word: "swing seat", meaning: "秋千座椅", x: 242, y: 498 },
    related: { word: "swing hook", meaning: "秋千挂钩" }, evidence: "park",
  },
  {
    id: "potting-workbench", title: "园艺工作台 Potting workbench", photo: "/scenes/potting-workbench-premium-v1.jpg",
    sha256: "89194ade5be41c7a2e0baf98d61e64e1d6b3df85370b64623ec773691791c311",
    object: { word: "spray nozzle", meaning: "喷水枪头", x: 1073, y: 477 },
    related: { word: "seed leaves", meaning: "子叶" }, evidence: "bench",
  },
  {
    id: "community-garden", title: "社区花园 Community garden", photo: "/scenes/community-garden-premium-v1.jpg",
    sha256: "391c7d0d1a1b065a0974f2fc7814fbeefec32cf5df727cf0a0c1a5d2feee49df",
    object: { word: "tap", meaning: "水龙头", x: 1323, y: 578 },
    related: { word: "spray nozzle", meaning: "喷水枪头" }, evidence: "garden",
  },
  {
    id: "greenhouse-interior", title: "温室内部 Greenhouse interior", photo: "/scenes/greenhouse-interior-premium-v1.jpg",
    sha256: "11410d1677366513fc642c948570e08ae66fe20d20f05b2e43bed4245cc78667",
    object: { word: "watering can", meaning: "洒水壶", x: 193, y: 504 },
    related: { word: "door threshold", meaning: "门槛" }, evidence: "greenhouse",
  },
  {
    id: "tomato-plant", title: "番茄植株 Tomato plant", photo: "/scenes/tomato-plant-premium-v1.jpg",
    sha256: "bf640f84a6e83c33bdcbca3857954857e918945507e2b1659fc9d958f5d0ad7c",
    object: { word: "ladybird", meaning: "瓢虫", x: 811, y: 475 },
    related: { word: "bamboo tip", meaning: "竹竿尖端" }, evidence: "tomato",
  },
  {
    id: "pond-edge", title: "池塘边缘 Pond edge", photo: "/scenes/pond-edge-premium-v1.jpg",
    sha256: "e1afa77fd93b6d067ed69ab6f128247bd06657e9ee78f50a3d38d52c69bd78a7",
    object: { word: "surface bubble", meaning: "水面气泡", x: 643, y: 508 },
    related: { word: "snail foot", meaning: "蜗牛足" }, evidence: "pond",
  },
  {
    id: "rail-bogie", title: "铁路转向架 Rail bogie", photo: "/scenes/rail-bogie-premium-v2.jpg",
    sha256: "fadd480d16703de1cf273b433f46ab72f8786754ca146effaeaf4f739219b33b",
    object: { word: "bearing cover", meaning: "轴承端盖", x: 560, y: 708 },
    related: { word: "gear tooth", meaning: "齿轮齿" }, evidence: "bogie",
  },
  {
    id: "automated-dispensing-cabinet", title: "自动发药柜 Automated dispensing cabinet",
    photo: "/scenes/automated-dispensing-cabinet-premium-v1.jpg",
    sha256: "ffad54c64be1bcb601c5ea1483a93786adf1bfb18e351a4260dcfaedaa47fdad",
    object: { word: "adc touchscreen", meaning: "自动药柜触控屏", x: 608, y: 223 },
    related: { word: "adc blank screen", meaning: "自动药柜空白屏幕" }, evidence: "cabinet",
  },
  {
    id: "school-gymnasium-equipment", title: "学校体育馆器材 School gymnasium equipment",
    photo: "/scenes/school-gymnasium-equipment-premium-v1.jpg",
    sha256: "406402409959fbbdd3b1b5cb2283d3b43506802de99cf7a6f307ecdbfd31a053",
    object: { word: "Blue wall pad", meaning: "蓝色墙垫", x: 191, y: 439 },
    related: { word: "Hoop anchor bolt", meaning: "篮圈锚栓" }, evidence: "gym",
  },
  {
    id: "supermarket-walk-in-cooler", title: "超市步入式冷库 Supermarket walk-in cooler",
    photo: "/scenes/supermarket-walk-in-cooler-premium-v1.jpg",
    sha256: "efa6b81519ae88ad40713303792d610212c6b3faa5b4bc61fa7bea3fe9b2d34a",
    focus: { word: "dairy rack shelf collar", meaning: "乳品架层板卡箍" },
    object: { word: "blank shelf card", meaning: "空白货架卡", x: 196, y: 440 },
    related: { word: "cooler cucumber", meaning: "冷库黄瓜" }, evidence: "cooler",
  },
];

for (const scene of scenes) {
  test(`${scene.id} reads the photographed ${scene.object.word} and keeps ${scene.related.word} in the index`, async ({ page, isMobile }, testInfo) => {
    await page.goto("/");
    const app = page.getByTestId("world-app");
    await expect(app).toHaveAttribute("data-scene-id", "world-map");
    await page.getByRole("button", { name: /打开场景结构图/ }).click();
    const tree = page.getByRole("dialog", { name: "场景结构图" });
    await tree.getByRole("searchbox", { name: "搜索场景" }).fill(scene.title.split(" ")[0]);
    await tree.getByRole("button", { name: scene.title, exact: true }).click();
    await expect(app).toHaveAttribute("data-scene-id", scene.id);
    await expect(app).toHaveAttribute("data-transition-state", "idle");
    const viewer = page.locator(".viewer-shell:not([data-phase])");
    await expect(viewer).toHaveAttribute("data-interaction-locked", "false");
    const image = viewer.locator("img.scene-art");
    await expect(image).toHaveAttribute("src", scene.photo);
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
      .toEqual([1600, 900]);
    const asset = await page.request.get(scene.photo);
    expect(asset.ok()).toBe(true);
    expect(createHash("sha256").update(await asset.body()).digest("hex")).toBe(scene.sha256);

    // The index brings the object into view even on a narrow screen. Close
    // the card before clicking the fixed photograph pixel to get a fresh read.
    const collapse = page.getByRole("button", { name: "收起小地图", exact: true });
    if (await collapse.isVisible()) await collapse.click();
    await page.getByTestId("scene-word-index-toggle").click();
    const index = page.getByTestId("scene-word-index");
    const focus = scene.focus ?? scene.object;
    await index.getByRole("searchbox").fill(focus.word);
    await index.getByRole("button").filter({ has: page.getByText(focus.word, { exact: true }) }).click();
    const card = page.getByRole("complementary", { name: `${focus.word} word details`, exact: true });
    await expect(card.getByText(focus.meaning, { exact: true })).toBeVisible();
    await (await image.elementHandle()).waitForElementState("stable");
    await card.getByRole("button", { name: "关闭单词卡" }).click();
    await expect(card).toBeHidden();

    const reader = photoReader(page, isMobile, testInfo);
    await reader.read(`${scene.evidence}-object`, scene.object);
    await reader.readIndex(`${scene.evidence}-index`, scene.related.word, scene.related.meaning);
    await expect(app).toHaveAttribute("data-scene-id", scene.id);
  });
}
