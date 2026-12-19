import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { loadReviewedPhotoScene } from "./reviewed-photo-scene.mjs";

const root = resolve(import.meta.dirname, "..");
const sourceAsset = resolve(root, "scripts/assets/supermarket-checkout-station-v1.png");
const publicAsset = resolve(root, "public/scenes/supermarket-checkout-station-premium-v1.jpg");
const scenePath = resolve(root, "public/data/scenes/supermarket-checkout-station.json");
const parentPath = resolve(root, "public/data/scenes/supermarket-grocery.json");
const manifestPath = resolve(root, "public/data/scenes/manifest.json");
const WIDTH = 1600; const HEIGHT = 900;
const SOURCE_SHA256 = "97330dda165d4aced271ed2b20a83acd3e25d807aaf6d3e6efdb3c37b88e925c";
const PUBLIC_SHA256 = "44d9ef20a386aa57eeddebbd51419a8353131a9aeb4759d6bbc0b95bfc61fe81";

function sha(bytes){return createHash("sha256").update(bytes).digest("hex");}
async function writeJson(path,value){const next=Buffer.from(`${JSON.stringify(value,null,2)}\n`);try{if(Buffer.compare(await readFile(path),next)===0)return false;}catch(error){if(error.code!=="ENOENT")throw error;}await writeFile(path,next);return true;}
async function ensureAsset(){const source=await readFile(sourceAsset);if(sha(source)!==SOURCE_SHA256)throw new Error("checkout source changed; repeat pixel audit");const output=await sharp(source).resize(WIDTH,HEIGHT,{fit:"cover",position:"centre"}).jpeg({quality:88,chromaSubsampling:"4:4:4",progressive:true}).toBuffer();if(sha(output)!==PUBLIC_SHA256)throw new Error(`checkout JPEG changed: ${sha(output)}`);await writeFile(publicAsset,output);}
const parentPortal={id:"enter-supermarket-checkout-station",label:"Enter the supermarket checkout station",translation:"进入超市收银台工位",childSceneId:"supermarket-checkout-station",sourceVisualRegion:"portal-supermarket-checkout-station",x:850,y:440,width:390,height:450,enterScale:3.25};
const parentRegion={id:parentPortal.sourceVisualRegion,description:"Complete visible center checkout station in the supermarket photograph",kind:"object",x:parentPortal.x,y:parentPortal.y,width:parentPortal.width,height:parentPortal.height};
async function updateParent(){const parent=JSON.parse(await readFile(parentPath,"utf8"));const pi=parent.portals.findIndex(({id})=>id===parentPortal.id);if(pi>=0)parent.portals[pi]=parentPortal;else parent.portals.push(parentPortal);const ri=parent.visualRegions.findIndex(({id})=>id===parentRegion.id);if(ri>=0)parent.visualRegions[ri]=parentRegion;else parent.visualRegions.push(parentRegion);return writeJson(parentPath,parent);}
async function updateManifest(){const manifest=JSON.parse(await readFile(manifestPath,"utf8"));if(!manifest.scenes.some(({id})=>id==="supermarket-checkout-station")){const index=manifest.scenes.findIndex(({id})=>id==="supermarket-grocery");if(index<0)throw new Error("supermarket-grocery missing");manifest.scenes.splice(index+1,0,{id:"supermarket-checkout-station",title:"Supermarket checkout station",parentId:"supermarket-grocery"});}return writeJson(manifestPath,manifest);}
export async function buildSupermarketCheckoutStationScene() {
  await ensureAsset();
  const scene = await loadReviewedPhotoScene("supermarket-checkout-station");
  return {
    sceneChanged: await writeJson(scenePath, scene),
    parentChanged: await updateParent(),
    manifestChanged: await updateManifest(),
    labels: scene.labels.length,
    zones: scene.detailZones.length,
  };
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename))buildSupermarketCheckoutStationScene().then(result=>console.log(JSON.stringify(result,null,2))).catch(error=>{console.error(error);process.exitCode=1;});
