import { mkdir, readFile, writeFile } from "node:fs/promises";
import { libraryTopics } from "./data/library-topics.mjs";
import { practice, scenePronunciations } from "./data/library-learning.mjs";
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
  const display = words.map(word => word.displayWord);
  words.forEach((entry, index) => {
    if (!contexts[entry.id]?.related) relatedWords(entry.id, title, display, index);
  });
  return { id, section, title, english, scene, preview: words.slice(0, 4).map(entry => entry.displayWord),
    ids: words.map(entry => entry.id) };
});
const sceneIds = ["security-checkpoint", "carry-on-baggage-scanner", "boarding-gate", "supermarket-grocery", "supermarket-checkout-station",
  "supermarket-produce-department", "produce-weighing-station", "refrigerated-display-case", "baggage-drop-station",
  "hospital-reception", "office-building", "home-laundry", "ironing-station", "grocery-bagging"];

const heteronyms = new Set("bass bow close conduct conflict content contract desert entrance house invalid lead live minute object permit present produce read record refuse separate tear use wind wound".split(" "));
const ipa = value => value?.replaceAll("ә", "ə").replaceAll(":", "ː").replaceAll("'", "ˈ") ?? "";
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
  const words = [...scene.labels, ...(scene.relatedWords ?? [])];
  const ids = words.map(word => `${id}/${word.id}`);
  const labelById = new Map(scene.labels.map(label => [label.id, label]));
  for (const zone of scene.detailZones ?? []) {
    const labels = zone.labelIds.map(labelId => labelById.get(labelId));
    const terms = labels.map(label => label.word);
    labels.forEach((label, index) => relatedWords(`${id}/${label.id}`, zone.translation, terms, index));
  }
  for (const [index, word] of words.entries()) {
    const info = pronunciation(word.word, id);
    const context = contexts[ids[index]] ??= { topic: scene.translation || scene.title };
    if (info.reading) context.reading = info.reading;
    rows.push([ids[index], word.word, word.translation, info.phonetic ?? "", [], 0, id]);
  }
  topics.push({ id, section: "实景词册", title: scene.translation || byScene.get(id).translation,
    english: scene.title, scene: id, preview: words.slice(0, 3).map(word => word.word), ids });
}
if (new Set(rows.map(row => row[0])).size !== rows.length || entries.length !== manifest.entryCount) {
  throw new Error("Inconsistent word-library entries");
}
await mkdir(output, { recursive: true });
for (const [id, word] of rows) {
  const example = Object.hasOwn(practice, word.toLowerCase()) && practice[word.toLowerCase()];
  if (example) (contexts[id] ??= {}).practice = example;
}
await writeLibraryPictures({ root, scenes, output, sceneBookIds: new Set(sceneIds), byWord, contexts });
const byId = new Map(rows.map(row => [row[0], row]));
const summaries = topics.map(({ ids, ...topic }) => ({ ...topic, count: ids.length,
  sceneTitle: byScene.get(topic.scene)?.translation ?? null }));
await Promise.all([
  writeFile(new URL("context.json", output), JSON.stringify(contexts)),
  writeFile(new URL("topics.json", output), JSON.stringify({ count: entries.length, topics: summaries })),
  writeFile(new URL("words.json", output), JSON.stringify(rows)),
  ...topics.map(topic => writeFile(new URL(`${topic.id}.json`, output),
    JSON.stringify(topic.ids.map(id => byId.get(id))))),
]);
