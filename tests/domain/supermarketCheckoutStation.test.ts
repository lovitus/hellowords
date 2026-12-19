import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import sharpModule from "sharp";
import type { Scene } from "../../app/domain";

const root=resolve(import.meta.dirname,"../..");const sceneRoot=resolve(root,"public/data/scenes");
const readJson=async<T>(name:string):Promise<T>=>JSON.parse(await readFile(resolve(sceneRoot,name),"utf8")) as T;
const sharp=sharpModule as unknown as(input:Buffer)=>{metadata():Promise<{format?:string;width?:number;height?:number}>};

interface Region{id:string;x:number;y:number;width:number;height:number}
interface ParentScene{portals:{childSceneId:string;sourceVisualRegion:string;x:number;y:number;width:number;height:number}[];visualRegions:Region[]}

test("the checkout station distinguishes photographed controls from concealed parts and payment phrases", async () => {
  const scene = await readJson<Scene>("supermarket-checkout-station.json");
  assert.deepEqual([scene.id, scene.parentId, scene.asset], [
    "supermarket-checkout-station", "supermarket-grocery", "/scenes/supermarket-checkout-station-premium-v1.jpg",
  ]);
  assert.deepEqual([scene.width, scene.height], [1600, 900]);
  assert.equal(scene.labels.length, 99);
  assert.ok(scene.relatedWords);
  assert.equal(scene.relatedWords.length, 76);
  const words = [...scene.labels, ...scene.relatedWords];
  assert.equal(new Set(words.map(({ id }) => id)).size, words.length);
  assert.equal(new Set(scene.labels.map(({ word }) => word)).size, scene.labels.length);
  assert.equal(new Set(scene.labels.map(({ x, y }) => `${x},${y}`)).size, scene.labels.length);
  assert.deepEqual(scene.detailZones?.map(({ id, labelIds }) => [id, labelIds.length]), [
    ["supermarket-checkout-station-zone-infeed-conveyor", 13],
    ["supermarket-checkout-station-zone-scanner-scale", 12],
    ["supermarket-checkout-station-zone-operator-controls", 20],
    ["supermarket-checkout-station-zone-payment-receipt", 16],
    ["supermarket-checkout-station-zone-bagging-area", 17],
    ["supermarket-checkout-station-zone-cabinet-ergonomics", 21],
  ]);
  assert.deepEqual(scene.portals.map(portal => portal.childSceneId), ["grocery-bagging"]);
  assert.ok(scene.anchorAudit);
  assert.equal(scene.anchorAudit.status, "image-reviewed");
  assert.equal(scene.anchorAudit.retainedLabelCount, 99);
  const regions = new Map(scene.visualRegions?.map(region => [region.id, region]));
  for (const label of scene.labels) {
    assert.ok(label.sourceVisualRegion);
    const region = regions.get(label.sourceVisualRegion);
    assert.ok(region, `${label.word} region`);
    assert.ok(label.x >= region.x && label.x <= region.x + region.width, `${label.word} x`);
    assert.ok(label.y >= region.y && label.y <= region.y + region.height, `${label.word} y`);
  }
  const points = new Map(scene.labels.map(({ word, x, y }) => [word, [x, y]]));
  assert.deepEqual(points.get("orange payment key"), [1244, 388]);
  assert.deepEqual(points.get("cash-drawer lock"), [878, 412]);
  assert.deepEqual(points.get("printed receipt"), [1083, 371]);
  for (const id of ["supermarket-checkout-station-payment-red-key", "supermarket-checkout-station-printer-paper-roll"]) {
    const indexed = scene.relatedWords.find((word) => word.id === id);
    assert.ok(indexed, id);
    assert.ok(!("x" in indexed) && !("y" in indexed), id);
  }
  const bytes = await readFile(resolve(root, `public${scene.asset}`));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), scene.anchorAudit.reviewedAssetSha256);
  const metadata = await sharp(bytes).metadata();
  assert.deepEqual([metadata.format, metadata.width, metadata.height], ["jpeg", 1600, 900]);
  const source = await readFile(resolve(root, "scripts/assets/supermarket-checkout-station-v1.png"));
  assert.equal(createHash("sha256").update(source).digest("hex"), "97330dda165d4aced271ed2b20a83acd3e25d807aaf6d3e6efdb3c37b88e925c");
});

test("the center supermarket checkout is the only entrance to the checkout station",async()=>{
  const parent=await readJson<ParentScene>("supermarket-grocery.json");const portals=parent.portals.filter(({childSceneId})=>childSceneId==="supermarket-checkout-station");assert.equal(portals.length,1);
  const portal=portals[0];const region=parent.visualRegions.find(({id})=>id===portal.sourceVisualRegion);assert.ok(region);assert.ok(portal.x>=region.x&&portal.y>=region.y);assert.ok(portal.x+portal.width<=region.x+region.width);assert.ok(portal.y+portal.height<=region.y+region.height);
});
