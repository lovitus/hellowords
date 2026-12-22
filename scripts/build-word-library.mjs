import { mkdir, readFile, writeFile } from "node:fs/promises";
import { libraryTopics, topicPhrases } from "./data/library-topics.mjs";
import { picturePractice, practice, scenePractice, scenePronunciations } from "./data/library-learning.mjs";
import { writeLibraryPictures } from "./data/library-pictures.mjs";

const root = new URL("../public/data/", import.meta.url);
const output = new URL("word-library/", root);
const read = async path => JSON.parse(await readFile(new URL(path, root), "utf8"));
const readPhrases = async name => JSON.parse(await readFile(new URL(`./data/${name}-phrases.json`, import.meta.url), "utf8"));
const phrases = { ...await readPhrases("visit"), ...await readPhrases("daily") };
const practiceByScene = Object.create(null);
const routes = [
  ["hospital", "从挂号到取药", "At the hospital"],
  ["airport", "从值机到入座", "Catching a flight"],
  ["office-building", "从工位到会议室", "A day at work"],
  ["apartment", "做饭、清洁与洗衣", "Household chores"],
];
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
  const original = [...scene.labels, ...(scene.relatedWords ?? [])];
  const terms = new Set(original.map(item => item.word.trim().toLowerCase()));
  const examples = Object.create(null);
  const expressions = (phrases[id] ?? []).map(([word, translation, en, zh]) => {
    const term = word.trim().toLowerCase();
    if (terms.has(term) || ![term, translation, en, zh].every(value => value?.trim())) {
      throw new Error(`Invalid or repeated expression in ${id}: ${word}`);
    }
    terms.add(term);
    const key = "say-" + term.replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
    examples[key] = [en, zh];
    return { id: key, word, translation, role: "process" };
  });
  for (const item of original) {
    const example = scenePracticeFor(id, item.word.trim().toLowerCase());
    if (example) examples[item.id] = example;
  }
  if (Object.keys(examples).length) practiceByScene[id] = { expressions, examples };
  const words = [...original, ...expressions].filter(word => {
    const key = `${word.word.trim().toLowerCase()}\n${word.translation.trim()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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
    if (labelById.has(word.id)) context.anchorId = word.id;
    else if (word.role) context.role = word.role;
    if (examples[word.id]) context.practice = examples[word.id];
    if (info.reading) context.reading = info.reading;
    rows.push([ids[index], word.word, word.translation, info.phonetic ?? "", [], 0, id]);
  }
  const group = sceneGroupFor(id);
  topics.push({ id, section: "实景词册", title: scene.translation || byScene.get(id).translation,
    english: scene.title, scene: id, preview: words.slice(0, 3).map(word => word.word), ids,
    sceneGroupId: group.id, sceneGroupTitle: group.title, sceneGroupEnglish: group.english,
    scenePath: scenePathFor(id).map(item => item.translation || item.title) });
}
for (const [group, title, english] of routes) {
  // Follow the authored task order, independently of the physical scene tree.
  const stops = Object.keys(phrases).filter(id => sceneGroupFor(id).id === group);
  const ids = stops.flatMap(id => practiceByScene[id].expressions.map(item => `${id}/${item.id}`));
  topics.push({ id: `say-${group}`, section: "实用表达", title, english, scene: stops[0], ids,
    preview: stops.map(id => phrases[id][0][0]) });
}
for (const id of Object.keys(phrases)) {
  if (!sceneIds.has(id)) throw new Error(`Missing scene book for ${id}`);
}
if (new Set(rows.map(row => row[0])).size !== rows.length || entries.length !== manifest.entryCount
  || new Set(topics.map(topic => topic.id)).size !== topics.length) {
  throw new Error("Inconsistent word-library entries");
}
await mkdir(output, { recursive: true });
await writeLibraryPictures({ root, scenes, output, sceneBookIds: sceneIds, originalBooks, byWord, contexts });
for (const [id, word, , , , rank] of rows) {
  const term = word.toLowerCase();
  const context = contexts[id];
  if (rank && context.pictures?.length && Object.hasOwn(picturePractice, term)) {
    // WordNet's default synset can denote a different sense. The authored
    // sentence is a usage example, never presented as a WordNet definition.
    delete context.sense;
    context.practice = picturePractice[term];
  } else if (!context.practice && Object.hasOwn(practice, term)) {
    context.practice = practice[term];
  }
}
const byId = new Map(rows.map(row => [row[0], row]));
for (const [topicId, sources] of Object.entries(topicPhrases)) {
  const topic = topics.find(item => item.id === topicId);
  if (!topic) throw new Error(`Unknown phrase topic: ${topicId}`);
  const ids = [];
  for (const [sceneId, phrases] of Object.entries(sources)) {
    for (const phrase of phrases) {
      const row = rows.find(row => row[6] === sceneId && row[1] === phrase);
      if (!row) throw new Error(`Missing scene card: ${sceneId}/${phrase}`);
      ids.push(row[0]);
    }
  }
  topic.ids.splice(10, 0, ...ids);
}
const summaries = topics.map(({ ids, ...topic }) => ({ ...topic, count: ids.length,
  sceneTitle: byScene.get(topic.scene)?.translation ?? null }));
await Promise.all([
  writeFile(new URL("scene-practice.json", output), JSON.stringify(practiceByScene)),
  writeFile(new URL("context.json", output), JSON.stringify(contexts)),
  writeFile(new URL("topics.json", output), JSON.stringify({ count: entries.length, topics: summaries })),
  writeFile(new URL("words.json", output), JSON.stringify(rows)),
  ...topics.map(topic => writeFile(new URL(`${topic.id}.json`, output),
    JSON.stringify(topic.ids.map(id => byId.get(id))))),
]);
