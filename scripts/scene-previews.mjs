import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const publicRoot = new URL("../public/", import.meta.url);
const output = new URL("scene-previews/", publicRoot);
const scenes = new URL("data/scenes/", publicRoot);
const manifest = JSON.parse(await readFile(new URL("manifest.json", scenes), "utf8"));
await mkdir(output, { recursive: true });
for (const { id } of manifest.scenes) {
  const { asset } = JSON.parse(await readFile(new URL(`${id}.json`, scenes), "utf8"));
  const image = new URL(asset.slice(1), publicRoot);
  await sharp(fileURLToPath(image)).resize(384, 216, { fit: "cover" }).webp({ quality: 76 })
    .toFile(fileURLToPath(new URL(`${id}.webp`, output)));
}
