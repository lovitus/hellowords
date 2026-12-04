import { mkdir, readFile, writeFile } from "node:fs/promises";
import { libraryTopics } from "./data/library-topics.mjs";

const root = new URL("../public/data/", import.meta.url);
const output = new URL("word-library/", root);
const read = async path => JSON.parse(await readFile(new URL(path, root), "utf8"));
const manifest = await read("vocabulary/manifest.json");
const bands = await Promise.all(manifest.shards.map(({ path }) => read(`vocabulary/${path}`)));
const entries = bands.flatMap(band => band.entries);
const byWord = new Map(entries.map(entry => [entry.displayWord.toLowerCase(), entry]));
const rows = entries.map(entry => [entry.id, entry.displayWord, entry.meaning, entry.phonetic ?? "", entry.partsOfSpeech, entry.rank]);
const scenes = (await read("scenes/manifest.json")).scenes;
const byScene = new Map(scenes.map(scene => [scene.id, scene]));
const topics = libraryTopics.map(([id, section, title, english, scene, vocabulary]) => {
  if (scene && !byScene.has(scene)) throw new Error(`Missing photograph for ${id}`);
  // A theme selects from the published dictionary, which may omit less frequent variants.
  const words = [...new Set(vocabulary.split(" "))].map(term => byWord.get(term)).filter(Boolean);
  if (words.length < 20) throw new Error(`Insufficient dictionary coverage of ${title}`);
  return { id, section, title, english, scene, preview: words.slice(0, 4).map(entry => entry.displayWord),
    ids: words.map(entry => entry.id) };
});
const sceneIds = ["security-checkpoint", "carry-on-baggage-scanner", "boarding-gate", "supermarket-grocery", "supermarket-checkout-station",
  "supermarket-produce-department", "produce-weighing-station", "refrigerated-display-case", "baggage-drop-station",
  "hospital-reception", "office-building"];
for (const id of sceneIds) {
  const scene = await read(`scenes/${id}.json`);
  const words = [...scene.labels, ...(scene.relatedWords ?? [])];
  const ids = words.map(word => `${id}/${word.id}`);
  for (const [index, word] of words.entries()) {
    rows.push([ids[index], word.word, word.translation, "", [], 0, id]);
  }
  topics.push({ id, section: "实景词册", title: scene.translation || byScene.get(id).translation,
    english: scene.title, scene: id, preview: words.slice(0, 3).map(word => word.word), ids });
}
if (new Set(rows.map(row => row[0])).size !== rows.length || entries.length !== manifest.entryCount) {
  throw new Error("Inconsistent word-library entries");
}
await mkdir(output, { recursive: true });
const byId = new Map(rows.map(row => [row[0], row]));
const summaries = topics.map(({ ids, ...topic }) => ({ ...topic, count: ids.length,
  sceneTitle: byScene.get(topic.scene)?.translation ?? null }));
await Promise.all([
  writeFile(new URL("topics.json", output), JSON.stringify({ count: entries.length, topics: summaries })),
  writeFile(new URL("words.json", output), JSON.stringify(rows)),
  ...topics.map(topic => writeFile(new URL(`${topic.id}.json`, output),
    JSON.stringify(topic.ids.map(id => byId.get(id))))),
]);
