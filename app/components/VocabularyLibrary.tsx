"use client";

/* eslint-disable @next/next/no-img-element -- static scene previews are already resized WebP assets */
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { WordContext, mediaRelationLabel, wordMedia, type VisitScene, type WordContexts } from "./LibraryWordContext";
import { resolveLexicalInitialFocus, type LexicalInitialFocus } from "../lib/lexical-world-repository";
import { sceneDataUrl } from "../lib/scene-repository";
import { parseDiscoveredEntries } from "../domain/discovery";
import "./vocabulary-library.css";

interface Topic {
  id: string;
  title: string;
  english: string;
  section: string;
  scene: string | null;
  sceneTitle: string | null;
  preview: string[];
  learningGoal?: string;
  workflow?: string[];
  workflowScenes?: { label: string; sceneId: string }[];
  workflowIndex?: number;
  workflowTotal?: number;
  workflowCurrent?: string;
  workflowNext?: { label: string; sceneId: string };
  count: number;
  locatableCount?: number;
  picturedCount?: number;
  practiceCount?: number;
  coreIds?: string[];
  coreWords?: string[];
  roleCounts?: Record<string, number>;
  sceneGroupId?: string;
  sceneGroupTitle?: string;
  sceneGroupEnglish?: string;
  scenePath?: string[];
}

interface Catalog { count: number; topics: Topic[] }
type Row = [id: string, word: string, meaning: string, phonetic: string, parts: string[], rank: number, scene?: string];
type View = "themes" | "all" | "saved";
type LibraryOrder = "default" | "alpha";
type MediaFilter = "all" | "pictured" | "locatable";
type RoleFilter = "all" | "locatable" | "scene-related" | "process" | "concept";
type TopicLearningMode = "all" | "core" | "practice";
const PAGE_SIZE = 24;
const CORE_TOPIC_WORDS = 20;
const SAVED_KEY = "hellowords.word-library.favorites.v1";
const DISCOVERED_KEY = "hellowords:encountered-labels:v2";
// Keep the storage key for backwards compatibility. The record tracks cards
// the learner has opened, so the UI calls it "已查看" instead of implying
// mastery.
const VIEWED_KEY = "hellowords:learned-words:v1";
const MEDICAL_TOPIC_IDS = new Set([
  "medicine",
  "hospital-departments",
  "pathology-diagnosis",
  "conditions-symptoms",
  "pharmacy-medicines",
  "lab",
]);
const PARTS: Record<string, string> = {
  noun: "名词", verb: "动词", adjective: "形容词", adverb: "副词", pronoun: "代词",
  numeral: "数词", preposition: "介词", conjunction: "连词", interjection: "感叹词",
  auxiliary: "助动词", determiner: "限定词", abbreviation: "缩写",
};

function contextRoleLabel(role?: WordContexts[string]["role"]): string | null {
  if (role === "process") return "流程词";
  if (role === "concept") return "概念词";
  if (role === "scene-related") return "场景词";
  return null;
}
const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const documents = new Map<string, Promise<unknown>>();

function readDocument<T>(name: string): Promise<T> {
  let pending = documents.get(name);
  if (!pending) {
    pending = fetch(sceneDataUrl(`/data/word-library/${name}.json`)).then(response => {
      if (!response.ok) throw new Error(`无法读取词库（${response.status}）`);
      return response.json();
    }).catch(error => {
      documents.delete(name);
      throw error;
    });
    documents.set(name, pending);
  }
  return pending as Promise<T>;
}

function sceneTopicGroups(topics: Topic[] | undefined) {
  const groups = new Map<string, { id: string; title: string; english: string; topics: Topic[] }>();
  for (const topic of topics ?? []) {
    const id = topic.sceneGroupId ?? topic.scene ?? topic.id;
    const current = groups.get(id) ?? {
      id,
      title: topic.sceneGroupTitle ?? topic.title,
      english: topic.sceneGroupEnglish ?? topic.english,
      topics: [],
    };
    current.topics.push(topic);
    groups.set(id, current);
  }
  return [...groups.values()];
}

function directSceneTopics(topic: Topic | null, topics: Topic[] | undefined) {
  if (!topic?.scenePath?.length || !topic.sceneGroupId) return [];
  const parentPath = topic.scenePath;
  return (topics ?? [])
    .filter(candidate => candidate.id !== topic.id
      && candidate.sceneGroupId === topic.sceneGroupId
      && candidate.scenePath?.length === parentPath.length + 1
      && candidate.scenePath.slice(0, parentPath.length).every((part, index) => part === parentPath[index]))
    .sort((left, right) => (left.scenePath?.at(-1) ?? left.title).localeCompare(right.scenePath?.at(-1) ?? right.title, "zh-Hans"));
}

function topicRoleSummary(item: Topic): string | null {
  const counts = item.roleCounts;
  if (!counts) return null;
  const parts = [
    counts.locatable ? `图上 ${counts.locatable}` : "",
    counts["scene-related"] ? `场景 ${counts["scene-related"]}` : "",
    counts.process ? `流程 ${counts.process}` : "",
    counts.concept ? `概念 ${counts.concept}` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

function TopicCard({ item, onOpen }: { item: Topic; onOpen: (topic: Topic) => void }) {
  const roleSummary = topicRoleSummary(item);
  const conceptOnly = !item.locatableCount && Boolean(item.roleCounts?.concept);
  const previewWords = item.coreWords?.length ? item.coreWords.slice(0, 4) : item.preview.slice(0, 3);
  return <button type="button" className="wl-topic" data-testid={`wl-topic-${item.id}`} onClick={() => onOpen(item)}>
    {item.scene ? <img src={sceneDataUrl(`/scene-previews/${item.scene}.webp`)} alt="" loading="lazy" width="384" height="216" />
      : <span className="wl-specimen" aria-hidden="true"><small>概念主题</small><strong>{item.title}</strong></span>}
    <span className="wl-topic-caption">
      <strong>{item.title}</strong>
      <span lang="en">{item.english}</span>
      <span className="wl-topic-preview" lang="en" aria-label={`核心词示例 ${previewWords.join(", ")}`} data-testid="wl-topic-preview">
        {previewWords.map(word => <em key={word}>{word}</em>)}
      </span>
      {item.learningGoal ? <small className="wl-topic-goal">{item.learningGoal}</small> : null}
      {item.workflow?.length ? <span className="wl-topic-workflow" aria-label="学习路线">
        {item.workflow.slice(0, 4).map((step, index) => <em key={`${step}-${index}`}>{index > 0 && <b aria-hidden="true">›</b>}{step}</em>)}
      </span> : null}
      {item.sceneTitle ? <small className="wl-topic-source">实景：{item.sceneTitle}</small> : null}
      {conceptOnly ? <small className="wl-topic-source">概念语境 · 图片用于理解场景，词条不能逐项定位</small> : null}
      {roleSummary ? <small className="wl-topic-roles">{roleSummary}</small> : null}
      <small className="wl-topic-count">{item.count} 词{item.locatableCount ? ` · ${item.locatableCount} 个可定位` : ""}{item.practiceCount ? ` · ${item.practiceCount} 个有例句` : ""}</small>
    </span>
  </button>;
}

function useDocument<T>(name: string | null, attempt: number) {
  const [result, setResult] = useState<{ name: string; attempt: number; value?: T; error?: string }>();
  useEffect(() => {
    if (!name) return;
    let current = true;
    void readDocument<T>(name).then(value => {
      if (current) setResult({ name, attempt, value });
    }, error => {
      if (current) setResult({ name, attempt, error: error instanceof Error ? error.message : "词库加载失败" });
    });
    return () => { current = false; };
  }, [name, attempt]);
  return result?.name === name && result?.attempt === attempt ? result : undefined;
}

function getSaved(): Set<string> {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]");
    return new Set(Array.isArray(items) ? items.filter(item => typeof item === "string") : []);
  } catch { return new Set(); }
}

function getDiscovered(): Set<string> {
  try {
    return parseDiscoveredEntries(localStorage.getItem(DISCOVERED_KEY));
  } catch { return new Set(); }
}

function getViewed(): Set<string> {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(VIEWED_KEY) ?? "[]");
    return new Set(Array.isArray(items) ? items.filter(item => typeof item === "string") : []);
  } catch { return new Set(); }
}

function relevance(term: string, meaning: string, query: string) {
  const word = term.toLocaleLowerCase();
  if (word === query) return 0;
  if (word.startsWith(query)) return 1;
  if (word.includes(query)) return 2;
  return meaning.toLocaleLowerCase().includes(query) ? 3 : 4;
}

function WordDetail({ ref, row, saved, toggle, close, sceneTopic, visit, contexts, previous, next, position, total, navigate }: {
  ref: Ref<HTMLDialogElement>;
  row: Row; saved: boolean; toggle: () => void; close: () => void;
  sceneTopic?: Topic; visit?: VisitScene; contexts: WordContexts;
  previous?: Row; next?: Row; position: number; total: number; navigate: (row: Row) => void;
}) {
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  useLayoutEffect(() => () => {
    if (speech.current) window.speechSynthesis?.cancel();
  }, [row[0]]);
  const [, word, meaning, phonetic, parts, rank] = row;
  const context = contexts[row[0]];
  const { anchorId } = wordMedia(context, row[6]);
  const preferredScene = row[6] ?? sceneTopic?.scene ?? undefined;
  // A topic scene is a preferred context. It must not hide other reviewed
  // pictures when the word is absent from that particular cover photograph.
  const preferredSceneMode = "anchor" as const;
  const sceneLabel = sceneTopic?.sceneTitle ?? sceneTopic?.title ?? "场景";
  const visitLabel = anchorId ? "回到原图并定位" : "打开场景";
  const contextLine = context?.role === "process"
    ? "用于描述这个场景中的操作和步骤"
    : context?.role === "concept"
      ? "用于理解这个场景相关的概念"
      : anchorId
        ? "图上可定位，可回到原图查看"
        : context?.role === "scene-related"
          ? "用于描述这个场景的常用表达"
          : null;
  return <dialog ref={ref} className="wl-detail" aria-label={`${word} 词汇详情`}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}
    onKeyDown={event => {
      if (event.key === "ArrowLeft" && previous) {
        event.preventDefault();
        navigate(previous);
      } else if (event.key === "ArrowRight" && next) {
        event.preventDefault();
        navigate(next);
      }
    }}>
    <header><span>{rank ? `常用词 · #${rank.toLocaleString()}` : sceneTopic?.scenePath?.slice(-3).join(" › ") ?? sceneTopic?.title ?? "实景词"}
      {contextRoleLabel(context?.role) && <small className="wl-context-role"> · {contextRoleLabel(context?.role)}</small>}</span>
      <button type="button" aria-label="关闭词汇详情" onClick={close} className="wl-close">×</button></header>
    <div className="wl-detail-body">
      <h2 lang="en">{word}</h2>
      {phonetic && <p className="wl-phonetic" lang="en">/{phonetic}/</p>}
      {parts.length > 0 && <p className="wl-parts">{parts.map(part => PARTS[part] ?? part).join(" · ")}</p>}
      <p className="wl-definition">{meaning}</p>
      {contextLine && <p className="wl-context-note">{contextLine}</p>}
      {sceneTopic?.scenePath?.length ? <p className="wl-scene-path" aria-label="场景路径">
        {sceneTopic.scenePath.slice(-4).map((part, index) => <span key={`${part}-${index}`}>{index > 0 && <b aria-hidden="true">›</b>}{part}</span>)}
      </p> : null}
      <WordContext id={row[0]} contexts={contexts} detail visit={visit}
        preferredScene={preferredScene} preferredSceneMode={preferredSceneMode} />
    </div>
    <footer>
      {total > 1 && <nav className="wl-detail-nav" aria-label="连续学习">
        <button type="button" disabled={!previous} onClick={() => previous && navigate(previous)} aria-label="上一个词条">上一个</button>
        <span aria-live="polite">{position} / {total}</span>
        <button type="button" disabled={!next} onClick={() => next && navigate(next)} aria-label="下一个词条">下一个</button>
      </nav>}
      <button className="wl-primary" type="button" aria-pressed={saved} onClick={toggle}>{saved ? "取消收藏" : "收藏"}</button>
      {typeof SpeechSynthesisUtterance !== "undefined" && <button type="button" onClick={() => {
        window.speechSynthesis.cancel();
        const voice = new SpeechSynthesisUtterance(word);
        voice.lang = "en-US";
        voice.onend = () => { if (speech.current === voice) speech.current = null; };
        speech.current = voice;
        window.speechSynthesis.speak(voice);
      }}>听发音</button>}
      {sceneTopic?.scene && visit && <button type="button" aria-label={`${visitLabel}：${sceneLabel}`}
        onClick={event => visit(sceneTopic.scene!, event.detail === 0 ? "keyboard" : "pointer", { labelId: anchorId })}>
        {visitLabel} · {sceneLabel}
      </button>}
    </footer>
  </dialog>;
}

const emptyContexts: WordContexts = {};

function WordResults({ rows, filters, contexts, sceneTopics, preferredScene, onSelect, message, resultKey }: {
  rows: Row[]; filters: ReactNode; contexts: WordContexts; sceneTopics: Map<string, Topic>;
  preferredScene?: string;
  onSelect: (row: Row, trigger: HTMLButtonElement) => void; message: ReactNode; resultKey: string;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  const [requested, setRequested] = useState<{ resultKey: string; page: number } | null>(null);
  const getItemKey = useCallback((index: number) => rows[index][0], [rows]);
  const list = useVirtualizer({
    count: rows.length,
    getScrollElement: () => viewport.current,
    getItemKey,
    estimateSize: () => 64,
    overscan: 8,
  });
  const items = list.getVirtualItems();
  const height = list.getTotalSize();
  const offset = list.scrollOffset ?? 0;
  const viewportHeight = list.scrollRect?.height ?? 0;
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const atEnd = offset > 0 && height - offset - viewportHeight <= 2;
  const first = list.getVirtualItemForOffset(offset + 1)?.index ?? 0;
  const requestedAtEnd = requested?.resultKey === resultKey && requested.page <= pages
    && (requested.page - 1) * PAGE_SIZE >= first;
  const current = atEnd ? (requestedAtEnd ? requested.page : pages) : Math.floor(first / PAGE_SIZE) + 1;
  useLayoutEffect(() => {
    list.scrollToOffset(0);
  }, [list, resultKey]);
  function jump(page: number) {
    if (Number.isInteger(page) && page >= 1 && page <= pages) {
      setRequested({ resultKey, page });
      list.scrollToIndex((page - 1) * PAGE_SIZE, { align: "start" });
    }
  }
  return <>
    <div className="wl-filters">
      {filters}
      {pages > 1 && height > viewportHeight && <nav className="wl-pages" aria-label="词条分页">
        <button type="button" disabled={current <= 1} onClick={() => jump(current - 1)}>上一页</button>
        <form onSubmit={event => {
          event.preventDefault();
          jump(Number(new FormData(event.currentTarget).get("page")));
          setPageDraft(null);
        }}><label><input aria-label="页码，按回车跳转" name="page" type="number" min={1} max={pages}
          step={1} required value={pageDraft ?? current} onBlur={() => setPageDraft(null)}
          onChange={event => setPageDraft(event.target.value)} /> / {pages} 页</label></form>
        <button type="button" disabled={current >= pages} onClick={() => jump(current + 1)}>下一页</button>
      </nav>}
    </div>
    {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focus lets readers scroll the window with the keyboard */}
    <div ref={viewport} className="wl-word-scroll" role="region" aria-label="浏览词条" tabIndex={0}
      onScroll={event => {
        const { scrollHeight, clientHeight, scrollTop } = event.currentTarget;
        if (requested && scrollHeight - clientHeight - scrollTop > 2) setRequested(null);
      }}>
      {rows.length ? <ol className="wl-words" aria-label="词条列表" style={{ height }}>
        {items.map(item => {
          const row = rows[item.index];
          const context = contexts[row[0]];
          const reading = context?.reading;
          const media = wordMedia(context, row[6]);
          const { locatable } = media;
          const mediaRelationKind = locatable
            ? "anchor"
            : media.photos.length > 0
              ? "word-picture"
              : row[6]
                ? "scene-reference"
                : null;
          const scene = row[6] ? sceneTopics.get(row[6]) : undefined;
          const parent = scene?.scenePath?.at(-2);
          return <li key={item.key} ref={list.measureElement} data-index={item.index}
            aria-posinset={item.index + 1} aria-setsize={rows.length} style={{ transform: `translateY(${item.start}px)` }}>
            <button type="button" onClick={event => onSelect(row, event.currentTarget)}>
              <span className="wl-entry-term"><strong lang="en">{row[1]}</strong>
                {row[3] && <span className="wl-row-phonetic" lang="en">/{row[3]}/</span>}
                {!row[3] && reading?.length ? <span className="wl-row-phonetic">
                  <small>分词读音 </small><span lang="en">{reading.map(([, sound]) => `/${sound}/`).join(" ")}</span>
                </span> : null}
                <small>{row[6] ? <>{parent && `${parent} › `}<span>{scene?.title ?? "实景词"}</span></> : row[4].map(p => PARTS[p] ?? p).join(" · ")}
                  {contextRoleLabel(context?.role) && ` · ${contextRoleLabel(context?.role)}`}</small>
              </span>
              <span className="wl-entry-definition">{row[2]}
                {mediaRelationKind && <small className={`wl-entry-source is-${mediaRelationKind}`}>
                  {mediaRelationLabel(mediaRelationKind)}
                </small>}
              </span>
              <WordContext id={row[0]} contexts={contexts}
                preferredScene={row[6] ?? preferredScene}
                // A topic cover is a preferred context, not a hard media
                // filter. Keep reviewed pictures for words that do not happen
                // to appear in the cover photograph, such as bread in a
                // kitchen-and-meal topic.
                preferredSceneMode="anchor" />
            </button>
          </li>;
        })}
      </ol> : message}
    </div>
  </>;
}

export function VocabularyLibrary({ active, inspectingPhoto, onClose, onOpenMap, onVisitScene, initialFocus = "auto" }: {
  active: boolean; onClose: () => void; onOpenMap: () => void;
  inspectingPhoto?: boolean;
  onVisitScene?: VisitScene; initialFocus?: LexicalInitialFocus;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const detail = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>("themes");
  const [section, setSection] = useState("");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [query, setQuery] = useState("");
  const normalized = useDeferredValue(query.trim().toLocaleLowerCase());
  const [browsePart, setBrowsePart] = useState("");
  const [searchPart, setSearchPart] = useState("");
  const [browseOrder, setBrowseOrder] = useState<LibraryOrder>("default");
  const [searchOrder, setSearchOrder] = useState<LibraryOrder>("default");
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [topicLearningMode, setTopicLearningMode] = useState<TopicLearningMode>("all");
  const [initial, setInitial] = useState("");
  const [band, setBand] = useState(0);
  const [selected, setSelected] = useState<Row | null>(null);
  const selectedTrigger = useRef<HTMLButtonElement | null>(null);
  const [saved, setSaved] = useState(getSaved);
  const [discovered, setDiscovered] = useState(getDiscovered);
  const wasInspectingPhoto = useRef(false);
  const [viewed, setViewed] = useState(getViewed);
  const [storageMessage, setStorageMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const gallery = view === "themes" && !topic && !normalized;
  const catalog = useDocument<Catalog>(active ? "topics" : null, attempt);
  // A search started inside a topic must remain inside that topic. Full-library
  // search is still available from the top-level “全部词条” view.
  const wordDocument = topic && view === "themes" ? topic.id : "words";
  const words = useDocument<Row[]>(active && !gallery ? (normalized || view !== "themes" ? wordDocument : topic!.id) : null, attempt);
  const contexts = useDocument<WordContexts>(active && !gallery ? "context" : null, attempt);
  const topics = catalog?.value?.topics;
  const childSceneTopics = useMemo(() => directSceneTopics(topic, topics), [topic, topics]);
  const shownTopics = topics?.filter(item => !section || item.section === section);
  const sceneGroups = useMemo(
    () => sceneTopicGroups(shownTopics?.filter(item => item.section === "实景词册")),
    [shownTopics],
  );
  const availableSections = useMemo(() => [...new Set(topics?.map(item => item.section))], [topics]);
  const sceneTopics = useMemo(() => new Map(topics?.filter(item => item.section === "实景词册").map(item => [item.id, item])), [topics]);
  const defaultTopicOrder = !normalized && view === "themes";
  const fullDictionary = !normalized && view === "all";
  const part = normalized ? searchPart : browsePart;
  const order = normalized ? searchOrder : browseOrder;
  const matches = useMemo(() => {
    if (!words?.value) return [];
    const availableWords = words.value;
    const coreRows = topic?.coreIds?.map(id => availableWords.find(row => row[0] === id))
      .filter((row): row is Row => Boolean(row));
    const sourceRows = topicLearningMode === "core" && topic && !normalized
      ? (coreRows?.length ? coreRows : availableWords.slice(0, CORE_TOPIC_WORDS))
      : availableWords;
    const source = sourceRows.filter(row => {
      if (topicLearningMode === "practice" && !contexts?.value?.[row[0]]?.practice) return false;
      if (fullDictionary && (!row[5] || (initial && !row[1].toLowerCase().startsWith(initial))
        || (band && Math.ceil(row[5] / 1000) !== band))) return false;
      if (!normalized && view === "saved" && !saved.has(row[0])) return false;
      if (part && !row[4].includes(part)) return false;
      if (mediaFilter !== "all") {
        // A theme's cover image is only a preference. Do not hide a word's
        // other reviewed photos when the cover happens to omit that object.
        const media = wordMedia(contexts?.value?.[row[0]], row[6] ?? topic?.scene ?? undefined);
        return mediaFilter === "pictured" ? media.photos.length > 0 : media.locatable;
      }
      if (roleFilter !== "all") {
        const context = contexts?.value?.[row[0]];
        const role = context?.anchorId ? "locatable" : context?.role ?? (row[6] || topic ? "scene-related" : null);
        if (role !== roleFilter) return false;
      }
      return true;
    });
    if (normalized) {
      const ranked = source.map(row => ({ row, score: relevance(row[1], row[2], normalized) }))
        .filter(hit => hit.score < 4);
      ranked.sort((a, b) => order === "alpha" ? collator.compare(a.row[1], b.row[1])
        : a.score - b.score || (a.row[5] || Infinity) - (b.row[5] || Infinity));
      return ranked.map(hit => hit.row);
    }
    if (order === "alpha") source.sort((a, b) => collator.compare(a[1], b[1]));
    return source;
  }, [words, contexts?.value, normalized, saved, view, part, order, fullDictionary, initial, band, mediaFilter, roleFilter, topicLearningMode, topic]);
  const selectedIndex = selected ? matches.findIndex(row => row[0] === selected[0]) : -1;

  useLayoutEffect(() => {
    if (!active || inspectingPhoto) return;
    const modal = dialog.current!;
    modal.showModal();
    const focus = detail.current ? "dialog" : resolveLexicalInitialFocus(initialFocus, window.innerWidth, window.matchMedia("(pointer: fine)").matches);
    (focus === "search" ? search.current : modal)?.focus({ preventScroll: true });
    return () => modal.close();
  }, [active, inspectingPhoto, initialFocus]);

  // Restore the library before its nested detail so the same card owns focus.
  useLayoutEffect(() => {
    const card = detail.current;
    if (!active || inspectingPhoto || !card || selectedIndex < 0) return;
    card.showModal();
    return () => card.close();
  }, [active, inspectingPhoto, selectedIndex]);

  useLayoutEffect(() => {
    if ((selected && selectedIndex >= 0) || inspectingPhoto) return;
    const trigger = selectedTrigger.current;
    selectedTrigger.current = null;
    if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
  }, [inspectingPhoto, selected, selectedIndex]);

  useEffect(() => {
    if (wasInspectingPhoto.current && !inspectingPhoto) setDiscovered(getDiscovered());
    wasInspectingPhoto.current = Boolean(inspectingPhoto);
  }, [inspectingPhoto]);

  function switchView(next: View) {
    setQuery(""); setView(next); setTopic(null); setMediaFilter("all"); setRoleFilter("all"); setTopicLearningMode("all");
    setBrowsePart(""); setBrowseOrder("default"); setInitial(""); setBand(0);
  }
  function openTopic(next: Topic) {
    setDiscovered(getDiscovered());
    setTopic(next); setBrowsePart(""); setBrowseOrder("default"); setMediaFilter("all"); setRoleFilter("all"); setTopicLearningMode("all");
  }
  function changeQuery(value: string) {
    setQuery(value);
    if (!query.trim() && value.trim()) { setSearchPart(""); setSearchOrder("default"); setMediaFilter("all"); setRoleFilter("all"); setTopicLearningMode("all"); }
  }
  function toggleSaved(id: string) {
    const next = new Set(saved);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSaved(next);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify([...next]));
      setStorageMessage("");
    } catch { setStorageMessage("当前浏览器仅能在本次打开期间保留收藏。"); }
  }
  function markViewed(id: string) {
    if (viewed.has(id)) return;
    const next = new Set(viewed);
    next.add(id);
    setViewed(next);
    try {
      localStorage.setItem(VIEWED_KEY, JSON.stringify([...next]));
    } catch { setStorageMessage("当前浏览器仅能在本次打开期间保留学习进度。"); }
  }
  if (!active) return null;
  const title = normalized ? "搜索结果" : view === "saved" ? "收藏夹" : view === "all" ? "全部词条" : topic?.title ?? (section || "词汇主题");
  const searchScope = topic && view === "themes" ? `搜索${topic.title}` : "搜索全部词库";
  const error = gallery ? catalog?.error : words?.error;
  const ready = gallery ? Boolean(catalog?.value) : Boolean(words?.value);
  const showTopicLearningEntry = Boolean(topic && !normalized && (
    topic.section === "实景词册" || topic.count >= 100 || topic.roleCounts?.process || topic.roleCounts?.concept
  ));
  const topicLearningCounts = topic?.roleCounts ?? {};
  const conceptOnlyTopic = Boolean(topic && !topic.locatableCount && topicLearningCounts.concept);
  const selectTopicMode = (mode: TopicLearningMode, media: MediaFilter = "all", role: RoleFilter = "all") => {
    setTopicLearningMode(mode);
    setMediaFilter(media);
    setRoleFilter(role);
  };
  const sceneProgress = topic?.scene && words?.value
    ? (() => {
      const sceneWords = words.value.filter(row => row[6] === topic.scene && Boolean(contexts?.value?.[row[0]]?.anchorId));
      const seen = sceneWords.filter(row => {
        const anchorId = contexts?.value?.[row[0]]?.anchorId;
        return anchorId && discovered.has(`label:${anchorId}`);
      }).length;
      return { seen, total: sceneWords.length };
    })()
    : null;
  const topicProgress = topic && words?.value
    ? { seen: words.value.filter(row => viewed.has(row[0])).length, total: words.value.length }
    : null;
  const filteredLearningProgress = topic && !normalized
    ? { seen: matches.filter(row => viewed.has(row[0])).length, total: matches.length }
    : null;
  const practiceProgress = topicLearningMode === "practice" && topic && !normalized
    ? { seen: matches.filter(row => viewed.has(row[0])).length, total: matches.length }
    : null;
  const continueRow = topic && !normalized
    ? matches.find(row => {
      return !viewed.has(row[0]) && Boolean(contexts?.value?.[row[0]]?.anchorId);
    })
      ?? matches.find(row => !viewed.has(row[0]))
    : undefined;
  const continueRowContext = continueRow ? contexts?.value?.[continueRow[0]] : undefined;
  const continueRowReason = continueRow && !viewed.has(continueRow[0]) && continueRowContext?.anchorId
    ? "继续看未查看的图上词"
    : continueRow && !viewed.has(continueRow[0])
      ? topicLearningMode === "practice" ? "继续看未查看的例句" : "继续查看未看过的词"
    : continueRowContext?.role === "process"
      ? "继续查看流程词"
      : continueRow ? "继续查看有例句的词" : null;
  const continueRowLabel = topicLearningMode === "practice" ? "继续看例句" : "继续查看";
  const loadStatus = error ? <div className="wl-empty" role="alert">{error} <button type="button" onClick={() => setAttempt(attempt + 1)}>重试</button></div>
    : !ready ? <p className="wl-empty" role="status">正在打开词库…</p> : null;
  return <dialog ref={dialog} className="word-library" aria-label="词汇大全" tabIndex={-1}
    data-inspecting={inspectingPhoto || undefined} inert={inspectingPhoto || undefined}
    onCancel={event => {
      event.preventDefault();
      if (selected) setSelected(null);
      else if (query) changeQuery("");
      else onClose();
    }}>
    <div className="wl-shell">
      <header className="wl-top">
        <nav className="wl-tabs" aria-label="词库导航">
          {([["themes", "主题分类"], ["all", "全部词条"], ["saved", "收藏夹"]] as const).map(([id, text]) =>
            <button key={id} type="button" aria-pressed={!normalized && view === id} onClick={() => switchView(id)}>
              {text}{id === "saved" && saved.size > 0 && <small>{saved.size}</small>}
            </button>)}
        </nav>
        <label className="wl-search"><span aria-hidden="true" className="wl-magnifier" />
          <input ref={search} type="search" aria-label={`${searchScope}，英文或中文释义`} placeholder={`${searchScope} · 英文或中文释义`}
            value={query} onChange={event => changeQuery(event.target.value)} />
          {query && <button type="button" aria-label="清空搜索" onClick={() => { changeQuery(""); search.current?.focus(); }}>×</button>}
        </label>
        <button type="button" className="wl-map-link" onClick={onOpenMap}>语义地图</button>
        <button type="button" className="wl-close" aria-label="关闭词汇大全" onClick={onClose}>×</button>
      </header>
      <main className={`wl-content ${gallery ? "wl-browsing" : "wl-reading"}`}>
            <div className="wl-heading">
              {topic && !normalized && <button type="button" className="wl-back" onClick={() => switchView("themes")}>返回主题分类</button>}
              <h2>{title}</h2>
              {ready && <span className="wl-count" aria-live="polite">{gallery ? `${shownTopics?.length ?? 0} 个主题` : `${matches.length.toLocaleString()} 个词条`}</span>}
              {topic && !normalized && <div className="wl-topic-summary">
                {topic.learningGoal && <p>{topic.learningGoal}</p>}
                {MEDICAL_TOPIC_IDS.has(topic.id) && <p className="wl-medical-note" role="note">
                  这些内容用于英语学习和场景识别，不提供诊断、治疗或用药建议。
                </p>}
                {topic.workflow?.length ? <nav className="wl-topic-workflow" aria-label="学习路线">
                  {topic.workflow.map((step, index) => {
                    const destination = topic.workflowScenes?.[index];
                    const button = destination && onVisitScene
                      ? <button type="button" aria-current={topic.workflowCurrent === step ? "step" : undefined}
                        onClick={event => onVisitScene(destination.sceneId, event.detail === 0 ? "keyboard" : "pointer")}>{step}</button>
                      : <span>{step}</span>;
                    return <span key={`${step}-${index}`}>{index > 0 && <b aria-hidden="true">›</b>}{button}</span>;
                  })}
                </nav> : null}
                {topic.workflow?.length ? <div className="wl-route-status" aria-label="当前学习路线">
                  <span className="wl-route-status-label">路线进度</span>
                  <strong>{topic.workflowCurrent ?? "从这里开始"}</strong>
                  <small>{topic.workflowIndex !== undefined
                    ? `${topic.workflowIndex + 1} / ${topic.workflowTotal ?? topic.workflow.length}`
                    : `起点 · 共 ${topic.workflowTotal ?? topic.workflow.length} 步`}</small>
                  {topic.workflowNext && onVisitScene ? <button
                    type="button"
                    onClick={event => onVisitScene(topic.workflowNext!.sceneId, event.detail === 0 ? "keyboard" : "pointer")}
                    aria-label={`下一步：${topic.workflowNext.label}`}
                  >下一步 · {topic.workflowNext.label}</button> : <span className="wl-route-status-done">路线完成</span>}
                </div> : null}
                {topic.scenePath?.length ? <p className="wl-scene-path" aria-label="场景路径">
                  {topic.scenePath.slice(-4).map((part, index) => <span key={`${part}-${index}`}>{index > 0 && <b aria-hidden="true">›</b>}{part}</span>)}
                </p> : null}
                {(topic.locatableCount !== undefined || topic.picturedCount !== undefined) ? <small>
                  {topic.locatableCount ?? 0} 个词可原图定位 · {topic.picturedCount ?? 0} 个词有词条图片{topic.practiceCount !== undefined ? ` · ${topic.practiceCount} 个词有双语例句` : ""}
                  {topicRoleSummary(topic) ? ` · ${topicRoleSummary(topic)}` : ""}
                </small> : null}
                {sceneProgress && <p className="wl-topic-progress" aria-label="当前场景学习进度">
                  已看 {sceneProgress.seen} / {sceneProgress.total} 个图上词
                </p>}
                {topicProgress && <p className="wl-topic-progress" aria-label="当前主题查看进度">
                  已查看 {topicProgress.seen} / {topicProgress.total} 个词
                </p>}
                {practiceProgress && <p className="wl-topic-progress is-practice" aria-label="当前例句查看进度">
                  已查看 {practiceProgress.seen} / {practiceProgress.total} 个例句
                </p>}
                {continueRow && continueRowReason && <button
                  type="button"
                  className="wl-continue-learning"
                  onClick={() => { markViewed(continueRow[0]); setSelected(continueRow); }}
                  aria-label={`${continueRowReason}：${continueRow[1]}`}
                >
                  <span>{continueRowLabel}</span>
                  <strong lang="en">{continueRow[1]}</strong>
                  <small>{continueRowReason}</small>
                </button>}
                {practiceProgress && practiceProgress.total > 0 && practiceProgress.seen === practiceProgress.total && <div className="wl-practice-complete" role="status">
                  <strong>这组例句已查看完</strong>
                  <span>可以回到核心词，或继续浏览全部词条。</span>
                  <div>
                    <button type="button" onClick={() => selectTopicMode("core")}>回到核心词</button>
                    <button type="button" onClick={() => selectTopicMode("all")}>浏览全部词条</button>
                  </div>
                </div>}
                {conceptOnlyTopic ? <p className="wl-topic-context-note">这组词用于描述“{topic.title}”中的概念，配图用于提供场景背景，不能把每个词逐项定位到照片。</p> : null}
                {showTopicLearningEntry && <nav className="wl-learning-entry" aria-label="学习入口">
                  <span className="wl-learning-entry-label">建议学习顺序 <small>先看场景和物体，再看流程词、概念词，最后用例句复习</small></span>
                  <div className="wl-learning-entry-buttons">
                    <button type="button" aria-pressed={topicLearningMode === "core"}
                      onClick={() => selectTopicMode("core")}>核心词 <small>{Math.min(topic.coreIds?.length ?? CORE_TOPIC_WORDS, topic.count)}</small></button>
                    {topicLearningCounts["scene-related"] ? <button type="button" aria-pressed={roleFilter === "scene-related" && topicLearningMode === "all"}
                      onClick={() => selectTopicMode("all", "all", "scene-related")}>场景词 <small>{topicLearningCounts["scene-related"]}</small></button>
                      : null}
                    {topic.locatableCount ? <button type="button" aria-pressed={mediaFilter === "locatable" && topicLearningMode === "all"}
                      onClick={() => selectTopicMode("all", "locatable")}>图上可定位 <small>{topic.locatableCount ?? 0}</small></button>
                      : null}
                    {topicLearningCounts.process ? <button type="button" aria-pressed={roleFilter === "process" && topicLearningMode === "all"}
                      onClick={() => selectTopicMode("all", "all", "process")}>流程词 <small>{topicLearningCounts.process ?? 0}</small></button>
                      : null}
                    {topicLearningCounts.concept ? <button type="button" aria-pressed={roleFilter === "concept" && topicLearningMode === "all"}
                      onClick={() => selectTopicMode("all", "all", "concept")}>概念词 <small>{topicLearningCounts.concept ?? 0}</small></button>
                      : null}
                    {topic.practiceCount ? <button type="button" aria-pressed={topicLearningMode === "practice"}
                      onClick={() => selectTopicMode("practice")}>有例句 <small>{topic.practiceCount}</small></button>
                      : null}
                    <button type="button" aria-pressed={topicLearningMode === "all" && mediaFilter === "all" && roleFilter === "all"}
                      onClick={() => selectTopicMode("all")}>全部词条 <small>{topic.count}</small></button>
                  </div>
                  <small className="wl-learning-entry-status">当前显示 {matches.length} 个 · 已查看 {filteredLearningProgress?.seen ?? 0} 个{topic.practiceCount ? ` · ${topic.practiceCount} 个有双语例句` : ""}</small>
                </nav>}
                {childSceneTopics.length > 0 && <nav className="wl-subscene-entry" aria-label="按场景分区学习">
                  <span className="wl-learning-entry-label">按分区学习 <small>先进入一个真实场景，再回到整册复习</small></span>
                  <div className="wl-subscene-entry-list">
                    {childSceneTopics.map(child => <button type="button" key={child.id} onClick={() => openTopic(child)}>
                      {child.scene ? <img src={sceneDataUrl(`/scene-previews/${child.scene}.webp`)} alt="" loading="lazy" width="96" height="54" /> : null}
                      <span><strong>{child.title}</strong><small>{child.count} 词 · {child.locatableCount ?? 0} 个可定位</small></span>
                    </button>)}
                  </div>
                </nav>}
              </div>}
              {topic?.scene && !normalized && onVisitScene && <button type="button" className="wl-scene-link"
              onClick={event => onVisitScene(topic.scene!, event.detail === 0 ? "keyboard" : "pointer")}><img alt="" src={sceneDataUrl(`/scene-previews/${topic.scene}.webp`)} />进入{topic.sceneTitle}</button>}
            </div>
            {gallery && <nav className="wl-sections" aria-label="主题分组">
              {["", ...availableSections].map(group => <button key={group} type="button"
                aria-pressed={group === section} onClick={() => setSection(group)}>{group || "全部主题"}</button>)}
            </nav>}
            {!gallery && <WordResults
              resultKey={JSON.stringify([view, topic?.id, normalized, order, part, initial, band, mediaFilter, roleFilter])}
              rows={matches} contexts={contexts?.value ?? emptyContexts} sceneTopics={sceneTopics}
              preferredScene={topic?.scene ?? undefined}
              onSelect={(row, trigger) => { selectedTrigger.current = trigger; markViewed(row[0]); setSelected(row); }}
              message={loadStatus ?? <p className="wl-empty">{normalized ? `没有找到“${query.trim()}”${part ? "对应词性的" : "匹配的"}词条。`
                  : view === "saved" && !saved.size ? "打开任一词条，点「收藏」即可在这里复习。" : "当前筛选没有匹配的词条。"}</p>}
              filters={<>
              {(!topic || topic.section !== "实景词册" || normalized) && <label>词性
                <select value={part} onChange={event => (normalized ? setSearchPart : setBrowsePart)(event.target.value)}>
                  <option value="">所有词性</option>
                  {Object.entries(PARTS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                </select>
              </label>}
              {fullDictionary && <>
                <label>词频<select value={band} onChange={event => setBand(Number(event.target.value))}>
                  <option value={0}>全部频段</option>
                  {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i * 1000 + 1}–{(i + 1) * 1000}</option>)}
                </select></label>
                <label>首字母<select value={initial} onChange={event => setInitial(event.target.value)}>
                  <option value="">A–Z 全部</option>
                  {Array.from("abcdefghijklmnopqrstuvwxyz", letter => <option key={letter} value={letter}>{letter.toUpperCase()}</option>)}
                </select></label>
              </>}
              <label>排序<select value={order} onChange={event => (normalized ? setSearchOrder : setBrowseOrder)(event.target.value as LibraryOrder)}>
                <option value="default">{normalized ? "匹配程度" : defaultTopicOrder ? "主题顺序" : view === "saved" ? "词库顺序" : "常用优先"}</option>
                <option value="alpha">字母 A–Z</option>
              </select></label>
              {contexts?.value && <label>图片<select aria-label="图片筛选" value={mediaFilter}
                onChange={event => { setTopicLearningMode("all"); setMediaFilter(event.target.value as MediaFilter); }}>
                <option value="all">全部词条</option>
                <option value="pictured">有词条图片</option>
                <option value="locatable">可在原图定位</option>
              </select></label>}
              {contexts?.value && <label>学习类型<select aria-label="学习类型筛选" value={roleFilter}
                onChange={event => { setTopicLearningMode("all"); setRoleFilter(event.target.value as RoleFilter); }}>
                <option value="all">全部类型</option>
                <option value="locatable">图上可定位</option>
                <option value="scene-related">场景相关</option>
                <option value="process">流程词</option>
                <option value="concept">概念词</option>
              </select></label>}
              </>} />}
            {gallery && (loadStatus ?? (section === "实景词册"
              ? <div className="wl-scene-groups">
                  {sceneGroups.map(group => <section key={group.id} className="wl-scene-group" aria-labelledby={`scene-group-${group.id}`}>
                    <header>
                      <div><h3 id={`scene-group-${group.id}`}>{group.title}</h3><span lang="en">{group.english}</span></div>
                      <small>{group.topics.length} 个场景</small>
                    </header>
                    <div className="wl-gallery">{group.topics.map(item => <TopicCard key={item.id} item={item} onOpen={openTopic} />)}</div>
                  </section>)}
                </div>
              : <div className="wl-gallery">{shownTopics?.map(item => <TopicCard key={item.id} item={item} onOpen={openTopic} />)}</div>))}
            {!gallery && contexts?.error && <p className="wl-resource-error" role="status">词条补充资料加载失败。<button type="button" onClick={() => setAttempt(attempt + 1)}>重试</button></p>}
            {storageMessage && <p role="status">{storageMessage}</p>}
      </main>
    </div>
    {selected && selectedIndex >= 0 && <WordDetail ref={detail} row={selected} saved={saved.has(selected[0])} toggle={() => toggleSaved(selected[0])}
      close={() => setSelected(null)} sceneTopic={selected[6] ? sceneTopics.get(selected[6]) : topic ?? undefined}
      contexts={contexts?.value ?? emptyContexts} visit={onVisitScene}
      previous={selectedIndex > 0 ? matches[selectedIndex - 1] : undefined}
      next={selectedIndex >= 0 ? matches[selectedIndex + 1] : undefined}
      position={selectedIndex >= 0 ? selectedIndex + 1 : 0} total={selectedIndex >= 0 ? matches.length : 0}
      navigate={row => { markViewed(row[0]); setSelected(row); }} />}
  </dialog>;
}
