"use client";

/* eslint-disable @next/next/no-img-element -- static scene previews are already resized WebP assets */
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { resolveLexicalInitialFocus, type LexicalInitialFocus } from "../lib/lexical-world-repository";
import { sceneDataUrl } from "../lib/scene-repository";
import "./vocabulary-library.css";

interface Topic {
  id: string;
  title: string;
  english: string;
  section: string;
  scene: string | null;
  sceneTitle: string | null;
  preview: string[];
  count: number;
}

interface Catalog { count: number; topics: Topic[] }
type Row = [id: string, word: string, meaning: string, phonetic: string, parts: string[], rank: number, scene?: string];
type View = "themes" | "all" | "saved";
type VisitScene = (id: string, source: "pointer" | "keyboard") => void;
type LibraryOrder = "default" | "alpha";
const PAGE_SIZE = 24;
const SAVED_KEY = "hellowords.word-library.favorites.v1";
const PARTS: Record<string, string> = {
  noun: "名词", verb: "动词", adjective: "形容词", adverb: "副词", pronoun: "代词",
  numeral: "数词", preposition: "介词", conjunction: "连词", interjection: "感叹词",
  auxiliary: "助动词", determiner: "限定词", abbreviation: "缩写",
};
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

function relevance(term: string, meaning: string, query: string) {
  const word = term.toLocaleLowerCase();
  if (word === query) return 0;
  if (word.startsWith(query)) return 1;
  if (word.includes(query)) return 2;
  return meaning.toLocaleLowerCase().includes(query) ? 3 : 4;
}

function WordDetail({ row, saved, toggle, close, sceneTopic, visit }: {
  row: Row; saved: boolean; toggle: () => void; close: () => void;
  sceneTopic?: Topic; visit?: VisitScene;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      if (speech.current) window.speechSynthesis?.cancel();
    };
  }, []);
  const [, word, meaning, phonetic, parts, rank] = row;
  return <dialog ref={ref} className="wl-detail" aria-label={`${word} 词汇详情`}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}>
    <header><span>{rank ? `常用词 · #${rank.toLocaleString()}` : sceneTopic?.title ?? "实景词"}</span>
      <button type="button" aria-label="关闭词汇详情" onClick={close} className="wl-close">×</button></header>
    <div className="wl-detail-body">
      <h2 lang="en">{word}</h2>
      {phonetic && <p className="wl-phonetic" lang="en">/{phonetic}/</p>}
      {parts.length > 0 && <p className="wl-parts">{parts.map(part => PARTS[part] ?? part).join(" · ")}</p>}
      <p className="wl-definition">{meaning}</p>
    </div>
    <footer>
      <button className="wl-primary" type="button" aria-pressed={saved} onClick={toggle}>{saved ? "取消收藏" : "收藏"}</button>
      {typeof SpeechSynthesisUtterance !== "undefined" && <button type="button" onClick={() => {
        window.speechSynthesis.cancel();
        const voice = new SpeechSynthesisUtterance(word);
        voice.lang = "en-US";
        voice.onend = () => { if (speech.current === voice) speech.current = null; };
        speech.current = voice;
        window.speechSynthesis.speak(voice);
      }}>听发音</button>}
      {sceneTopic?.scene && visit && <button type="button" onClick={event => visit(sceneTopic.scene!, event.detail === 0 ? "keyboard" : "pointer")}>进入{sceneTopic.sceneTitle}</button>}
    </footer>
  </dialog>;
}

export function VocabularyLibrary({ active, onClose, onOpenMap, onVisitScene, initialFocus = "auto" }: {
  active: boolean; onClose: () => void; onOpenMap: () => void;
  onVisitScene?: VisitScene; initialFocus?: LexicalInitialFocus;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLElement>(null);
  const [view, setView] = useState<View>("themes");
  const [section, setSection] = useState("");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [query, setQuery] = useState("");
  const normalized = useDeferredValue(query.trim().toLocaleLowerCase());
  const [browsePart, setBrowsePart] = useState("");
  const [searchPart, setSearchPart] = useState("");
  const [browseOrder, setBrowseOrder] = useState<LibraryOrder>("default");
  const [searchOrder, setSearchOrder] = useState<LibraryOrder>("default");
  const [initial, setInitial] = useState("");
  const [band, setBand] = useState(0);
  const [page, setPage] = useState(1);
  const [searchPage, setSearchPage] = useState(1);
  const [selected, setSelected] = useState<Row | null>(null);
  const [saved, setSaved] = useState(getSaved);
  const [storageMessage, setStorageMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const gallery = view === "themes" && !topic && !normalized;
  const catalog = useDocument<Catalog>(active ? "topics" : null, attempt);
  const words = useDocument<Row[]>(active && !gallery ? (normalized || view !== "themes" ? "words" : topic!.id) : null, attempt);
  const topics = catalog?.value?.topics;
  const shownTopics = topics?.filter(item => !section || item.section === section);
  const availableSections = useMemo(() => [...new Set(topics?.map(item => item.section))], [topics]);
  const sceneTopics = useMemo(() => new Map(topics?.filter(item => item.section === "实景词册").map(item => [item.id, item])), [topics]);
  const defaultTopicOrder = !normalized && view === "themes";
  const fullDictionary = !normalized && view === "all";
  const part = normalized ? searchPart : browsePart;
  const order = normalized ? searchOrder : browseOrder;
  const matches = useMemo(() => {
    if (!words?.value) return [];
    const source = words.value.filter(row => {
      if (fullDictionary && (!row[5] || (initial && !row[1].toLowerCase().startsWith(initial))
        || (band && Math.ceil(row[5] / 1000) !== band))) return false;
      if (!normalized && view === "saved" && !saved.has(row[0])) return false;
      if (part && !row[4].includes(part)) return false;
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
  }, [words, normalized, saved, view, part, order, fullDictionary, initial, band]);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(normalized ? searchPage : page, pages);
  const visible = matches.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  useLayoutEffect(() => {
    if (!active) return;
    const modal = dialog.current!;
    modal.showModal();
    const focus = resolveLexicalInitialFocus(initialFocus, window.innerWidth, window.matchMedia("(pointer: fine)").matches);
    (focus === "search" ? search.current : modal)?.focus({ preventScroll: true });
    return () => modal.close();
  }, [active, initialFocus]);

  useLayoutEffect(() => { scroll.current?.scrollTo(0, 0); }, [view, section, topic, normalized, current, order, part, initial, band]);

  function switchView(next: View) {
    setQuery(""); setView(next); setTopic(null); setPage(1); setSearchPage(1);
    setBrowsePart(""); setBrowseOrder("default"); setInitial(""); setBand(0);
  }
  function openTopic(next: Topic) {
    setTopic(next); setPage(1); setBrowsePart(""); setBrowseOrder("default");
  }
  function changeQuery(value: string) {
    setQuery(value); setSearchPage(1);
    if (!query.trim() && value.trim()) { setSearchPart(""); setSearchOrder("default"); }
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
  function movePage(next: number) {
    (normalized ? setSearchPage : setPage)(next);
  }
  if (!active) return null;
  const title = normalized ? "搜索结果" : view === "saved" ? "收藏夹" : view === "all" ? "全部词条" : topic?.title ?? (section || "词汇主题");
  const error = gallery ? catalog?.error : words?.error;
  const ready = gallery ? Boolean(catalog?.value) : Boolean(words?.value);
  return <dialog ref={dialog} className="word-library" aria-label="词汇大全" tabIndex={-1}
    onCancel={event => {
      event.preventDefault();
      if (selected) setSelected(null);
      else if (query) changeQuery("");
      else onClose();
    }}>
    <div className="wl-shell">
      <header className="wl-top">
        <h1>词汇大全</h1>
        <label className="wl-search"><span aria-hidden="true" className="wl-magnifier" />
          <input ref={search} type="search" aria-label="搜索词汇" placeholder="搜索英文单词、词组或中文释义"
            value={query} onChange={event => changeQuery(event.target.value)} />
          {query && <button type="button" aria-label="清空搜索" onClick={() => { changeQuery(""); search.current?.focus(); }}>×</button>}
        </label>
        <button type="button" className="wl-map-link" onClick={onOpenMap}>语义地图</button>
        <button type="button" className="wl-close" aria-label="关闭词汇大全" onClick={onClose}>×</button>
      </header>
      <div className="wl-layout">
        <nav className="wl-rail" aria-label="词库导航">
          <div className="wl-tabs">
            {([["themes", "主题分类"], ["all", "全部词条"], ["saved", "收藏夹"]] as const).map(([id, text]) =>
              <button key={id} type="button" aria-pressed={!normalized && view === id} onClick={() => switchView(id)}>
                {text}{id === "all" && catalog?.value && <small>{catalog.value.count.toLocaleString()}</small>}
                {id === "saved" && saved.size > 0 && <small>{saved.size}</small>}
              </button>)}
          </div>
          {gallery && <div className="wl-sections" aria-label="主题分组">
            {["", ...availableSections].map(group => <button key={group} type="button"
              aria-pressed={group === section} onClick={() => setSection(group)}>{group || "全部主题"}</button>)}
          </div>}
        </nav>
        <main ref={scroll} className="wl-content">
          <div className="wl-content-inner">
            {topic && !normalized && <button type="button" className="wl-back" onClick={() => switchView("themes")}>返回主题分类</button>}
            <div className="wl-heading"><div>
              {topic && !normalized && <span className="wl-kicker">{topic.section}</span>}
              <h2>{title}</h2>
            </div>
              {ready && <span className="wl-count" aria-live="polite">{gallery ? `${shownTopics?.length ?? 0} 个主题` : `${matches.length.toLocaleString()} 个词条`}</span>}
            </div>
            {topic?.scene && !normalized && onVisitScene && <button type="button" className="wl-scene-link"
              onClick={event => onVisitScene(topic.scene!, event.detail === 0 ? "keyboard" : "pointer")}><img alt="" src={sceneDataUrl(`/scene-previews/${topic.scene}.webp`)} />进入{topic.sceneTitle}</button>}
            {!gallery && <div className="wl-filters">
              {(!topic || topic.section !== "实景词册" || normalized) && <label>词性
                <select value={part} onChange={event => { (normalized ? setSearchPart : setBrowsePart)(event.target.value); movePage(1); }}>
                  <option value="">所有词性</option>
                  {Object.entries(PARTS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                </select>
              </label>}
              {fullDictionary && <>
                <label>词频<select value={band} onChange={event => { setBand(Number(event.target.value)); setPage(1); }}>
                  <option value={0}>全部频段</option>
                  {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i * 1000 + 1}–{(i + 1) * 1000}</option>)}
                </select></label>
                <label>首字母<select value={initial} onChange={event => { setInitial(event.target.value); setPage(1); }}>
                  <option value="">A–Z 全部</option>
                  {Array.from("abcdefghijklmnopqrstuvwxyz", letter => <option key={letter} value={letter}>{letter.toUpperCase()}</option>)}
                </select></label>
              </>}
              <label>排序<select value={order} onChange={event => { (normalized ? setSearchOrder : setBrowseOrder)(event.target.value as LibraryOrder); movePage(1); }}>
                <option value="default">{normalized ? "匹配程度" : defaultTopicOrder ? "主题顺序" : view === "saved" ? "词库顺序" : "常用优先"}</option>
                <option value="alpha">字母 A–Z</option>
              </select></label>
            </div>}
            {error ? <div className="wl-empty" role="alert">{error} <button type="button" onClick={() => setAttempt(attempt + 1)}>重试</button></div>
              : !ready ? <p className="wl-empty" role="status">正在打开词库…</p>
              : gallery ? <div className="wl-gallery">
                {shownTopics?.map(item => <button key={item.id} type="button" className="wl-topic" onClick={() => openTopic(item)}>
                  {item.scene ? <img src={sceneDataUrl(`/scene-previews/${item.scene}.webp`)} alt="" loading="lazy" width="384" height="216" />
                    : <span className="wl-specimen" lang="en" aria-hidden="true">{item.preview.slice(0, 3).join(" · ")}</span>}
                  <span className="wl-topic-caption"><strong>{item.title}</strong><span lang="en">{item.english}</span><small>{item.count} 词</small></span>
                </button>)}
              </div> : matches.length ? <>
                <ol className="wl-words" aria-label="词条列表" start={(current - 1) * PAGE_SIZE + 1}>
                  {visible.map(row => <li key={row[0]}><button type="button" onClick={() => setSelected(row)}>
                    <span className="wl-entry-term"><strong lang="en">{row[1]}</strong>
                      <small>{row[6] ? sceneTopics.get(row[6])?.title ?? "实景词" : row[4].map(p => PARTS[p] ?? p).join(" · ")}</small></span>
                    <span className="wl-entry-definition">{row[2]}</span>
                  </button></li>)}
                </ol>
                {pages > 1 && <nav className="wl-pages" aria-label="词条分页">
                  <button type="button" disabled={current <= 1} onClick={() => movePage(current - 1)}>上一页</button>
                  <form key={`${current}-${pages}`} onSubmit={event => {
                    event.preventDefault();
                    const value = Number(new FormData(event.currentTarget).get("page"));
                    if (Number.isInteger(value) && value >= 1 && value <= pages) movePage(value);
                  }}><label>第 <input aria-label="页码，按回车跳转" name="page" type="number" min={1}
                    max={pages} step={1} required defaultValue={current} /> / {pages} 页</label></form>
                  <button type="button" disabled={current >= pages} onClick={() => movePage(current + 1)}>下一页</button>
                </nav>}
              </> : <p className="wl-empty">{normalized ? `没有找到“${query.trim()}”${part ? "对应词性的" : "匹配的"}词条。`
                : view === "saved" && !saved.size ? "打开任一词条，点「收藏」即可在这里复习。" : "当前筛选没有匹配的词条。"}</p>}
            {storageMessage && <p role="status">{storageMessage}</p>}
          </div>
        </main>
      </div>
    </div>
    {selected && <WordDetail row={selected} saved={saved.has(selected[0])} toggle={() => toggleSaved(selected[0])}
      close={() => setSelected(null)} sceneTopic={selected[6] ? sceneTopics.get(selected[6]) : undefined} visit={onVisitScene} />}
  </dialog>;
}
