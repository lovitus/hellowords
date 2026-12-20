"use client";

import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import type { VisitScene } from "./LibraryWordContext";
import { SceneConversation } from "./SceneConversation";
import { SceneDirectory } from "./SceneDirectory";
import {
  childCameraFromPortalTile,
  sceneEntryCamera,
  parentCameraFromChildTile,
  SceneViewport,
  type SceneFocusNavigator,
  type SceneFocusTarget,
  type ScenePortalNavigator,
  type SceneContinuityView,
  type SceneViewportSnapshot,
} from "./SceneViewport";
import {
  getPreparedScene,
  loadScene,
  loadSceneManifest,
  prefetchScene,
  prepareScene,
  retainSceneNeighborhood,
  type Scene,
  type SceneManifest,
  type SceneManifestEntry,
} from "../lib/scene-repository";
import {
  parseDiscoveredEntries,
  recordDiscoveredLabels,
  serializeDiscoveredEntries,
  type Label,
  type Portal,
  type ResolvedSceneAsset,
  type SceneAssetTier,
  type SceneWord,
  type SceneWordRole,
} from "../domain";
import { SPATIAL_LEXEME_REALMS } from "../domain/spatialLexemeRealms.generated";

const ActiveSceneViewport = memo(SceneViewport);
const MEANING_KEY = "hellowords:meaning-visible";
const LAST_EXPLORED_SCENE_KEY = "hellowords:last-explored-scene:v1";
// v1 counted every label as soon as its scene loaded, including words the user
// never saw. Keep that data untouched, but start the truthful dwell-based model
// in a new namespace so existing inflated totals do not leak into the UI.
const DISCOVERED_KEY = "hellowords:encountered-labels:v2";
const SPATIAL_REALM_BY_LEXEME: Readonly<Record<string, string | undefined>> = SPATIAL_LEXEME_REALMS;

export type SceneTransitionCacheReadiness = "warm" | "cold";

export interface WorldSceneSettledDetail {
  readonly from: string;
  readonly to: string;
  readonly durationMs: number;
  /** Time until React received the scene swap; warm paths stay in the input turn. */
  readonly commitMs: number;
  readonly cache: SceneTransitionCacheReadiness;
}

const LexicalWorld = lazy(() => import("./LexicalWorld").then(module => ({ default: module.LexicalWorld })));

type LexicalWorldEntryMode = "global" | "spatial-bridge" | "spatial-overscroll";

interface LexicalWorldEntryState {
  readonly mode: LexicalWorldEntryMode;
  readonly openMap?: boolean;
  readonly realmId?: string;
  readonly word?: string;
  /** Exact spatial camera left mounted beneath the semantic plane. */
  readonly returnSnapshot?: SceneViewportSnapshot;
}

type SemanticTransitionState = "idle" | "open" | "returning";

type WordDock = { kind: "word"; word: SceneWord }
  | { kind: "point"; choices: readonly Label[]; select: (label: Label) => void };

function dismissPointChoices(dock: WordDock | null) {
  return dock?.kind === "point" ? null : dock;
}

function isSpatialWord(word: SceneWord): word is Label {
  return "priority" in word;
}

const WORDS_PER_PAGE = 32;

type SceneWordFilter = "all" | "spatial" | "process" | "concept" | "related";

function sceneWordRole(word: SceneWord): SceneWordRole {
  return word.role ?? "scene-related";
}

function sceneWordRoleLabel(word: SceneWord): string {
  if (isSpatialWord(word)) return "图上定位";
  switch (sceneWordRole(word)) {
    case "process": return "流程词";
    case "concept": return "概念词";
    default: return "场景词";
  }
}

function SceneWordResults({ words, spatialCount, relatedCount, query, onQuery, inputRef, onClose, onSelect }: {
  words: readonly SceneWord[];
  spatialCount: number;
  relatedCount: number;
  query: string;
  onQuery: (value: string) => void;
  inputRef: Ref<HTMLInputElement>;
  onClose: () => void;
  onSelect: (word: SceneWord, source: "pointer" | "keyboard") => void;
}) {
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<SceneWordFilter>("all");
  const results = useRef<HTMLDivElement>(null);
  const changedPage = useRef(false);
  const spatialWords = words.filter(isSpatialWord);
  const relatedWords = words.filter((word) => !isSpatialWord(word));
  const processWords = relatedWords.filter((word) => sceneWordRole(word) === "process");
  const conceptWords = relatedWords.filter((word) => sceneWordRole(word) === "concept");
  const visibleWords = filter === "spatial"
    ? spatialWords
    : filter === "process"
      ? processWords
      : filter === "concept"
        ? conceptWords
    : filter === "related"
      ? relatedWords
      : words;
  const lastPage = Math.max(0, Math.ceil(visibleWords.length / WORDS_PER_PAGE) - 1);
  const current = Math.min(page, lastPage);
  const start = current * WORDS_PER_PAGE;
  const end = Math.min(start + WORDS_PER_PAGE, visibleWords.length);

  useLayoutEffect(() => {
    if (!changedPage.current || !results.current) return;
    changedPage.current = false;
    results.current.scrollTop = 0;
    results.current.querySelector("button")?.focus({ preventScroll: true });
  }, [current]);

  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0;
  }, [filter, query]);

  const turnPage = (next: number) => {
    changedPage.current = true;
    setPage(next);
  };
  return <>
    <nav className="scene-word-index__filters" aria-label="场景词类型">
      {([
        ["all", "全部", words.length],
        ["spatial", "图上词", spatialCount],
        ...(processWords.length ? [["process", "流程词", processWords.length] as const] : []),
        ...(conceptWords.length ? [["concept", "概念词", conceptWords.length] as const] : []),
        ["related", "场景相关", relatedCount],
      ] as const).map(([id, label, count]) => (
        <button
          key={id}
          type="button"
          aria-pressed={filter === id}
          data-testid={`scene-word-index-filter-${id}`}
          onClick={() => {
            setFilter(id);
            setPage(0);
          }}
        >
          <span>{label}</span>
          <small>{count}</small>
        </button>
      ))}
    </nav>
    <label className="scene-word-index__search">
      <span aria-hidden="true">⌕</span>
      <input ref={inputRef} type="search" value={query}
        onChange={event => {
          setPage(0);
          onQuery(event.currentTarget.value);
        }}
        onKeyDown={event => { if (event.key === "Escape") onClose(); }}
        placeholder="搜索英文单词或中文释义"
        aria-label="搜索当前场景的英文单词或中文释义"
      />
    </label>
    <div className="scene-word-index__results" data-testid="scene-word-index-results" ref={results}>
      {visibleWords.length ? visibleWords.slice(start, end).map(word => (
        <button
          key={word.id}
          type="button"
          className="scene-word-index__result"
          data-testid="scene-word-index-result"
          data-label-id={isSpatialWord(word) ? word.id : undefined}
          data-word-role={isSpatialWord(word) ? "anchor" : sceneWordRole(word)}
          data-word={word.word}
          onClick={event => onSelect(word, event.detail === 0 ? "keyboard" : "pointer")}
          aria-label={`${word.word}，${word.translation}${isSpatialWord(word) ? "" : "，图中未标注"}`}
        >
          <strong>{word.word}</strong>
          <span>{word.translation}{isSpatialWord(word) ? "" : " · 图中未标注"}
            <small className="scene-word-index__role">{sceneWordRoleLabel(word)}</small>
          </span>
        </button>
      )) : <p className="scene-word-index__empty">没有匹配的场景词</p>}
    </div>
    <div className="scene-word-index__page">
      {(query.trim() || lastPage > 0) ? <p className="scene-word-index__summary" data-testid="scene-word-index-summary" aria-live="polite">
        {query.trim() ? `${visibleWords.length} 个匹配` : `共 ${visibleWords.length} 个词`}
        {filter === "all" && ` · 图上 ${spatialCount} · 流程 ${processWords.length} · 概念 ${conceptWords.length} · 相关 ${relatedCount}`}
        {lastPage > 0 && ` · ${start + 1}–${end}`}
      </p> : <span className="scene-word-index__summary-spacer" aria-hidden="true" />}
      {lastPage > 0 && <nav aria-label="场景词分页">
        <button type="button" disabled={current === 0} onClick={() => turnPage(current - 1)}>上一页</button>
        <button type="button" disabled={current === lastPage} onClick={() => turnPage(current + 1)}>下一页</button>
      </nav>}
    </div>
  </>;
}

const ROOT_ATLAS_DISTRICT_META = [
  { id: "school", label: "Campus", translation: "校园", prefix: "school-" },
  { id: "science", label: "Science", translation: "科研", prefix: "science-" },
  { id: "transport", label: "Transit", translation: "交通", prefix: "transport-" },
  { id: "farm", label: "Farm", translation: "农场", prefix: "farm-" },
  { id: "market", label: "Market", translation: "市场", prefix: "market-" },
  { id: "wetland", label: "Wetland", translation: "湿地", prefix: "wetland-" },
] as const;

interface RootAtlasDistrict {
  readonly id: string;
  readonly label: string;
  readonly translation: string;
  readonly labelCount: number;
  readonly zoneCount: number;
  readonly labelIds: readonly string[];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly focusX: number;
  readonly focusY: number;
  readonly targetScale: number;
  readonly zones: readonly RootAtlasZone[];
}

interface RootAtlasZone {
  readonly id: string;
  readonly title: string;
  readonly labelCount: number;
  readonly focusX: number;
  readonly focusY: number;
  readonly targetScale: number;
}

interface SceneDetailFocusZone {
  readonly id: string;
  readonly title: string;
  readonly translation: string;
  readonly labelCount: number;
  readonly focusX: number;
  readonly focusY: number;
  readonly targetScale: number;
}

function focusPointForLabelIds(
  labelIds: readonly string[],
  labelsById: ReadonlyMap<string, Label>,
  fallback: { readonly x: number; readonly y: number },
): { readonly x: number; readonly y: number } {
  const points = labelIds
    .map((labelId) => labelsById.get(labelId))
    .filter((label): label is Label => Boolean(label));
  if (points.length === 0) return fallback;
  return {
    x: (Math.min(...points.map((label) => label.x)) + Math.max(...points.map((label) => label.x))) / 2,
    y: (Math.min(...points.map((label) => label.y)) + Math.max(...points.map((label) => label.y))) / 2,
  };
}

// A warm return reuses the same immutable root Scene. Cache its derived
// district/focus geometry so every visit does not remap all 1,289 anchors.
const rootAtlasDistrictsCache = new WeakMap<Scene, readonly RootAtlasDistrict[]>();
const emptyRootAtlasDistricts: readonly RootAtlasDistrict[] = [];

function rootAtlasDistrictsForScene(scene: Scene | null): readonly RootAtlasDistrict[] {
  if (scene?.id !== "world-map" || !scene.detailZones?.length) return emptyRootAtlasDistricts;
  const cached = rootAtlasDistrictsCache.get(scene);
  if (cached) return cached;

  const labelsById = new Map(scene.labels.map((label) => [label.id, label]));
  const districts = ROOT_ATLAS_DISTRICT_META.flatMap((meta) => {
    const zones = scene.detailZones!.filter((zone) => zone.id.startsWith(meta.prefix));
    if (zones.length === 0) return [];
    const left = Math.min(...zones.map((zone) => zone.x));
    const top = Math.min(...zones.map((zone) => zone.y));
    const right = Math.max(...zones.map((zone) => zone.x + zone.width));
    const bottom = Math.max(...zones.map((zone) => zone.y + zone.height));
    const labelIds = [...new Set(zones.flatMap((zone) => zone.labelIds))];
    const districtFocus = focusPointForLabelIds(
      labelIds,
      labelsById,
      { x: (left + right) / 2, y: (top + bottom) / 2 },
    );
    return [{
      id: meta.id,
      label: meta.label,
      translation: meta.translation,
      labelCount: labelIds.length,
      zoneCount: zones.length,
      labelIds,
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
      focusX: districtFocus.x,
      focusY: districtFocus.y,
      targetScale: Math.min(2.8, Math.max(2.35, Math.min(...zones.map((zone) => zone.targetScale)))),
      zones: zones.map((zone) => {
        const zoneFocus = focusPointForLabelIds(
          zone.labelIds,
          labelsById,
          { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 },
        );
        return {
          id: zone.id,
          title: zone.title,
          labelCount: zone.labelIds.length,
          focusX: zoneFocus.x,
          focusY: zoneFocus.y,
          targetScale: zone.targetScale,
        };
      }),
    }];
  });
  rootAtlasDistrictsCache.set(scene, districts);
  return districts;
}

const sceneDetailZonesCache = new WeakMap<Scene, readonly SceneDetailFocusZone[]>();
const emptySceneDetailZones: readonly SceneDetailFocusZone[] = [];

function sceneDetailZonesForScene(scene: Scene | null) {
  if (!scene || scene.id === "world-map" || !scene.detailZones?.length) return emptySceneDetailZones;
  const cached = sceneDetailZonesCache.get(scene);
  if (cached) return cached;

  const labelsById = new Map(scene.labels.map((label) => [label.id, label]));
  const zones = scene.detailZones.map((zone) => {
    const focus = focusPointForLabelIds(
      zone.labelIds,
      labelsById,
      { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 },
    );
    return {
      id: zone.id,
      title: zone.title,
      translation: zone.translation,
      labelCount: zone.labelIds.length,
      focusX: focus.x,
      focusY: focus.y,
      targetScale: zone.targetScale,
    };
  });
  sceneDetailZonesCache.set(scene, zones);
  return zones;
}

declare global {
  interface WindowEventMap {
    "world:scene-settled": CustomEvent<WorldSceneSettledDetail>;
  }
}

export function WorldApp() {
  const worldLabelCanvas = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLElement>(null);
  const activeAtlasTier = useRef<SceneAssetTier>("base");
  const updateOverviewArt = useCallback(({ src, tier }: ResolvedSceneAsset) => {
    activeAtlasTier.current = tier;
    minimapRef.current?.style.setProperty("--atlas-overview-image", `url(${src})`);
  }, []);
  const [scene, setScene] = useState<Scene | null>(null);
  const [outgoingScene, setOutgoingScene] = useState<{ scene: Scene; atlasTier?: SceneAssetTier } | null>(null);
  const [manifest, setManifest] = useState<SceneManifest | null>(null);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const sceneEntries = useMemo(() => new Map(manifest?.scenes.map(entry => [entry.id, entry])), [manifest]);
  const rootSceneId = manifest?.rootSceneId ?? "world-map";
  const sceneTitles = useMemo(() => Object.fromEntries(
    [...sceneEntries.values()].map(entry => [entry.id, entry.title]),
  ), [sceneEntries]);
  const history = useMemo(() => {
    const path: SceneManifestEntry[] = [];
    const seen = new Set<string>();
    let entry = scene ? sceneEntries.get(scene.id) : undefined;
    while (entry && !seen.has(entry.id)) {
      path.push(entry);
      seen.add(entry.id);
      entry = entry.parentId ? sceneEntries.get(entry.parentId) : undefined;
    }
    return path.reverse();
  }, [scene, sceneEntries]);
  const breadcrumbs = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = breadcrumbs.current;
    if (nav) nav.scrollLeft = nav.scrollWidth;
  }, [history]);
  const [meaningVisible, setMeaningVisible] = useState(false);
  const [lexicalWorldOpen, setLexicalWorldOpen] = useState(false);
  const [inspectingPhoto, setInspectingPhoto] = useState(false);
  const [lexicalSession, setLexicalSession] = useState(0);
  const pendingLibraryWord = useRef<{
    sceneId: string; labelId: string; source: "pointer" | "keyboard";
  } | null>(null);
  const [lexicalWorldInitialFocus, setLexicalWorldInitialFocus] = useState<"auto" | "search" | "dialog">("auto");
  const [lexicalWorldEntry, setLexicalWorldEntry] = useState<LexicalWorldEntryState | null>(null);
  const [semanticTransitionState, setSemanticTransitionState] = useState<SemanticTransitionState>("idle");
  const [loading, setLoading] = useState(true);
  const [initialLoadAttempt, setInitialLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [transitionState, setTransitionState] = useState<"loading" | "incoming" | "idle">("loading");
  const [transitionTarget, setTransitionTarget] = useState<string | null>(null);
  const [transitionCache, setTransitionCache] = useState<"idle" | SceneTransitionCacheReadiness>("idle");
  const [announcedSceneTitle, setAnnouncedSceneTitle] = useState<string | null>(null);
  const [wordDock, setWordDock] = useState<WordDock | null>(null);
  const selectedWord = wordDock?.kind === "word" ? wordDock.word : null;
  const pointDock = wordDock?.kind === "point" ? wordDock : null;
  const selectedLabel = selectedWord && isSpatialWord(selectedWord) ? selectedWord : null;
  const selectedLabelZone = selectedLabel
    ? scene?.detailZones?.find((zone) => zone.labelIds.includes(selectedLabel.id)) ?? null
    : null;
  const wordDockContext = selectedWord
    ? [
      scene?.translation ?? scene?.title,
      selectedLabelZone?.translation ?? selectedLabelZone?.title,
    ].filter(Boolean).join(" · ")
    : "";
  const wordDockUse = selectedWord && !selectedLabel
    ? selectedWord.role === "process"
      ? "在这里可以用这个表达描述操作或步骤。"
      : selectedWord.role === "concept"
        ? "这是当前场景中需要理解的概念词。"
        : "这是当前场景中常用的相关表达。"
    : "";
  const [sceneContinuityView, setSceneContinuityView] = useState<SceneContinuityView | undefined>();
  const [continuousTransitionActive, setContinuousTransitionActive] = useState(false);
  const [viewportMotionFrozen, setViewportMotionFrozen] = useState(false);
  const [discoveredCount, setDiscoveredCount] = useState(0);
  const [selectedAtlasDistrictId, setSelectedAtlasDistrictId] = useState<string | null>(null);
  const [focusedAtlasZoneId, setFocusedAtlasZoneId] = useState<string | null>(null);
  const [minimapCollapsed, setMinimapCollapsed] = useState(true);
  const [resumeSceneId, setResumeSceneId] = useState<string | null>(null);
  const resumeSceneIdRef = useRef<string | null>(null);
  const [focusedSceneDetailZoneId, setFocusedSceneDetailZoneId] = useState<string | null>(null);
  const [sceneWordIndexOpen, setSceneWordIndexOpen] = useState(false);
  const [conversationOpen, setConversationOpen] = useState(false);
  const [sceneWordIndexQuery, setSceneWordIndexQuery] = useState("");
  const navigationRef = useRef<AbortController | null>(null);
  const sceneHeadingRef = useRef<HTMLHeadingElement>(null);
  const sceneWordIndexInputRef = useRef<HTMLInputElement>(null);
  const sceneWordIndexToggleRef = useRef<HTMLButtonElement>(null);
  const wordDockRef = useRef<HTMLElement>(null);
  const keyboardIndexSelectionRef = useRef(false);
  const focusHeadingAfterNavigationRef = useRef(false);
  const navigationPhaseRef = useRef<"idle" | "committing" | "navigating" | "settling">("idle");
  const transitionTargetIdRef = useRef<string | null>(null);
  const transitionStartedAtRef = useRef(0);
  const transitionWasWarmRef = useRef(false);
  const transitionSequenceRef = useRef(0);
  const preferredChildRef = useRef<string | null>(null);
  const activeViewportSnapshotRef = useRef<SceneViewportSnapshot | null>(null);
  const semanticReturnTimerRef = useRef<number | null>(null);
  const pendingPortalRef = useRef<Portal | null>(null);
  const activePortalNavigatorRef = useRef<ScenePortalNavigator | null>(null);
  const activeFocusTargetNavigatorRef = useRef<SceneFocusNavigator | null>(null);
  const pendingContinuitySettleRef = useRef<(() => void) | null>(null);
  const transitionUsesContinuityRef = useRef(false);
  const discoveredEntriesRef = useRef<ReadonlySet<string>>(new Set());
  const minimapBeforeWordIndexRef = useRef<boolean | null>(null);
  const sceneControlsLocked = loading || continuousTransitionActive || viewportMotionFrozen;

  const openSceneWordIndex = useCallback(() => {
    if (sceneControlsLocked) return;
    if (window.innerWidth <= 900) {
      minimapBeforeWordIndexRef.current = minimapCollapsed;
      setMinimapCollapsed(true);
    }
    setSceneWordIndexOpen(true);
  }, [minimapCollapsed, sceneControlsLocked]);

  const closeSceneWordIndex = useCallback((restoreMinimap = true) => {
    setSceneWordIndexOpen(false);
    setSceneWordIndexQuery("");
    if (restoreMinimap && minimapBeforeWordIndexRef.current !== null) {
      setMinimapCollapsed(minimapBeforeWordIndexRef.current);
      minimapBeforeWordIndexRef.current = null;
    }
  }, []);

  const rootAtlasDistricts = useMemo(
    () => rootAtlasDistrictsForScene(scene),
    [scene],
  );

  const selectedAtlasDistrict = rootAtlasDistricts.find(
    (district) => district.id === selectedAtlasDistrictId,
  ) ?? null;

  const sceneDetailZones = useMemo(
    () => sceneDetailZonesForScene(scene),
    [scene],
  );
  const resumeSceneEntry = resumeSceneId ? sceneEntries.get(resumeSceneId) : undefined;

  const sceneSpatialWordCount = scene?.labels.length ?? 0;
  const sceneRelatedWordCount = scene?.relatedWords?.length ?? 0;
  const sceneWordIndexMatches = useMemo(() => {
    if (!scene || !sceneWordIndexOpen) return { words: [] as SceneWord[], spatialCount: 0, relatedCount: 0 };
    const query = sceneWordIndexQuery.trim().toLocaleLowerCase("en-US");
    const matches = (word: SceneWord) => !query || word.word.toLocaleLowerCase("en-US").includes(query)
      || word.translation.toLocaleLowerCase("zh-CN").includes(query);
    const labels = scene.labels.filter(matches)
      .sort((first, second) => first.priority - second.priority || first.id.localeCompare(second.id));
    const related = scene.relatedWords?.filter(matches) ?? [];
    return { words: [...labels, ...related], spatialCount: labels.length, relatedCount: related.length };
  }, [scene, sceneWordIndexOpen, sceneWordIndexQuery]);

  useEffect(() => {
    if (!sceneWordIndexOpen || window.innerWidth <= 900) return;
    sceneWordIndexInputRef.current?.focus();
  }, [sceneWordIndexOpen]);

  useLayoutEffect(() => {
    if (sceneWordIndexOpen) {
      keyboardIndexSelectionRef.current = false;
    } else if (keyboardIndexSelectionRef.current) {
      wordDockRef.current?.focus({ preventScroll: true });
    }
  }, [sceneWordIndexOpen]);

  useLayoutEffect(() => {
    const panel = wordDockRef.current;
    if (!pointDock || !panel) return;
    panel.focus({ preventScroll: true });
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setWordDock(null);
      sceneHeadingRef.current?.focus({ preventScroll: true });
    };
    panel.addEventListener("keydown", dismissOnEscape);
    return () => panel.removeEventListener("keydown", dismissOnEscape);
  }, [pointDock]);

  useEffect(() => {
    const storedMeaningVisible = window.localStorage.getItem(MEANING_KEY) === "true";
    const discoveredEntries = parseDiscoveredEntries(window.localStorage.getItem(DISCOVERED_KEY));
    const lastExploredScene = window.localStorage.getItem(LAST_EXPLORED_SCENE_KEY);
    discoveredEntriesRef.current = discoveredEntries;
    resumeSceneIdRef.current = lastExploredScene || null;
    queueMicrotask(() => {
      setMeaningVisible(storedMeaningVisible);
      setDiscoveredCount(discoveredEntries.size);
      setResumeSceneId(resumeSceneIdRef.current);
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSceneManifest(controller.signal)
      .then((manifest) => {
        setManifest(manifest);
        retainSceneNeighborhood(manifest.rootSceneId, null);
        return prepareScene(manifest.rootSceneId, controller.signal);
      })
      .then((initialScene) => {
        preferredChildRef.current = initialScene.portals[0]?.childSceneId ?? null;
        retainSceneNeighborhood(
          initialScene.id,
          initialScene.parentId ?? null,
          initialScene.portals[0]?.childSceneId,
        );
        if (preferredChildRef.current) prefetchScene(preferredChildRef.current);
        setScene(initialScene);
        setAnnouncedSceneTitle(initialScene.title);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Scene failed to load");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setTransitionState("idle");
        }
      });
    return () => controller.abort();
  }, [initialLoadAttempt]);

  useEffect(() => () => {
    navigationRef.current?.abort();
    if (semanticReturnTimerRef.current !== null) {
      window.clearTimeout(semanticReturnTimerRef.current);
    }
  }, []);

  const prefetchPreferredScene = useCallback((targetId: string) => {
    if (!scene) return null;
    const rememberedChild = scene.portals.some((portal) => portal.childSceneId === preferredChildRef.current)
      ? preferredChildRef.current
      : scene.portals[0]?.childSceneId ?? null;
    if (targetId === scene.parentId) {
      // SceneViewport also warms the exit path. The parent already occupies
      // its own cache slot and must not replace the preferred child slot.
      retainSceneNeighborhood(scene.id, scene.parentId ?? null, rememberedChild);
      return getPreparedScene(targetId) ?? prepareScene(targetId).catch(() => null);
    }
    if (!scene.portals.some((portal) => portal.childSceneId === targetId)) return null;
    // Focus/hover is a stronger intent signal than portal order. Replacing the
    // speculative child here keeps multi-portal scenes fast without retaining
    // every branch in memory.
    preferredChildRef.current = targetId;
    retainSceneNeighborhood(scene.id, scene.parentId ?? null, targetId);
    return getPreparedScene(targetId) ?? prepareScene(targetId).catch(() => null);
  }, [scene]);

  const settleScene = useCallback((
    from: string,
    nextScene: Scene,
    startedAt: number,
    committedAt: number,
    cache: SceneTransitionCacheReadiness,
    transitionSequence: number,
  ) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const finishedAt = performance.now();
        performance.measure("scene-transition", { start: startedAt, end: finishedAt });
        window.dispatchEvent(
          new CustomEvent<WorldSceneSettledDetail>("world:scene-settled", {
            detail: {
              from,
              to: nextScene.id,
              durationMs: finishedAt - startedAt,
              commitMs: committedAt - startedAt,
              cache,
            },
          }),
        );
        if (transitionSequenceRef.current === transitionSequence) setTransitionCache("idle");
      });
    });
  }, []);

  const beginSceneCommit = useCallback((
    targetId: string,
    source: "zoom" | "pointer" | "keyboard",
    portal?: Portal,
  ): false | "warm" | "cold" => {
    if (navigationPhaseRef.current !== "idle") return false;
    // A scene boundary invalidates every scene-local overlay. Keeping an old
    // word card or atlas selection through the transition makes the incoming
    // photograph look like it belongs to the previous scene.
    setWordDock(null);
    setSelectedAtlasDistrictId(null);
    setFocusedAtlasZoneId(null);
    setFocusedSceneDetailZoneId(null);
    closeSceneWordIndex();
    navigationPhaseRef.current = "committing";
    transitionSequenceRef.current += 1;
    transitionTargetIdRef.current = targetId;
    transitionStartedAtRef.current = performance.now();
    transitionWasWarmRef.current = getPreparedScene(targetId) !== null;
    pendingPortalRef.current = portal ?? null;
    transitionUsesContinuityRef.current = Boolean(portal);
    setContinuousTransitionActive(Boolean(portal));
    const cacheReadiness = transitionWasWarmRef.current ? "warm" : "cold";
    setTransitionCache(cacheReadiness);
    performance.mark("scene-transition-start");
    focusHeadingAfterNavigationRef.current = source === "keyboard";
    setLoadError(null);
    if (!transitionWasWarmRef.current) {
      setTransitionTarget(sceneTitles[targetId] ?? targetId);
      setTransitionState("loading");
      setLoading(true);
    }
    return transitionWasWarmRef.current ? "warm" : "cold";
  }, [closeSceneWordIndex, sceneTitles]);

  const navigate = useCallback(
    async (
      targetId: string,
      direction: "forward" | "back" | "jump",
      source: "zoom" | "pointer" | "keyboard" = "pointer",
      historyIndex?: number,
    ): Promise<boolean> => {
      if (!scene || targetId === scene.id) return false;
      const alreadyCommitted = navigationPhaseRef.current === "committing"
        && transitionTargetIdRef.current === targetId;
      if (!alreadyCommitted && !beginSceneCommit(targetId, source)) return false;
      if (navigationPhaseRef.current !== "committing") return false;
      navigationPhaseRef.current = "navigating";
      navigationRef.current?.abort();
      const controller = new AbortController();
      navigationRef.current = controller;
      const startedAt = transitionStartedAtRef.current || performance.now();
      const wasWarm = transitionWasWarmRef.current;
      const cacheReadiness: SceneTransitionCacheReadiness = wasWarm ? "warm" : "cold";
      let usesContinuity = transitionUsesContinuityRef.current;
      const transitionSequence = transitionSequenceRef.current;
      const targetParentId = sceneEntries.get(targetId)?.parentId ?? null;
      const backPreferredChild = direction === "back"
        ? historyIndex === undefined ? scene.id : history[historyIndex + 1]?.id ?? null
        : null;
      retainSceneNeighborhood(targetId, targetParentId, backPreferredChild);
      try {
        // A decoded neighbor is available synchronously. Avoid even a promise
        // microtask here so clicking a warm child or returning to its parent
        // replaces the scene in the same input turn.
        const preparedScene = getPreparedScene(targetId);
        const nextScene = preparedScene ?? await prepareScene(targetId, controller.signal);
        if (controller.signal.aborted) return false;
        if (!wasWarm && transitionUsesContinuityRef.current) {
          // Let the newly decoded child tile paint inside the still-mounted
          // parent portal once before transferring scene ownership.
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          if (controller.signal.aborted) return false;
        }
        const nextPreferredChild = direction === "back"
          ? backPreferredChild
          : nextScene.portals[0]?.childSceneId;
        preferredChildRef.current = nextPreferredChild ?? null;
        retainSceneNeighborhood(nextScene.id, nextScene.parentId ?? null, nextPreferredChild);
        if (nextPreferredChild) {
          if (direction === "back") {
            prefetchScene(nextPreferredChild);
          } else {
            // A nested scene's first portal is speculative until the user targets it.
            void loadScene(nextPreferredChild).catch(() => undefined);
          }
        }
        const snapshot = activeViewportSnapshotRef.current;
        let nextContinuityView: SceneContinuityView | undefined;
        if (snapshot?.sceneId === scene.id) {
          const viewportSize = {
            width: snapshot.viewportWidth,
            height: snapshot.viewportHeight,
          };
          if (direction === "forward") {
            const portal = pendingPortalRef.current;
            if (portal?.childSceneId === nextScene.id) {
              nextContinuityView = {
                direction: "forward",
                camera: childCameraFromPortalTile(portal, snapshot.camera, nextScene, viewportSize),
                settledCamera: sceneEntryCamera(nextScene, viewportSize),
              };
            }
          } else if (direction === "back") {
            const returnPortal = nextScene.portals.find((portal) => portal.childSceneId === scene.id);
            if (returnPortal) {
              nextContinuityView = {
                direction: "back",
                camera: parentCameraFromChildTile(
                  returnPortal,
                  snapshot.camera,
                  nextScene,
                  scene,
                  viewportSize,
                ),
                settledCamera: sceneEntryCamera(nextScene, viewportSize),
                tileScene: scene,
                tilePortal: returnPortal,
              };
            }
          }
        }
        usesContinuity = Boolean(nextContinuityView);
        transitionUsesContinuityRef.current = usesContinuity;
        setContinuousTransitionActive(usesContinuity);
        const committedAt = performance.now();
        setSceneContinuityView(nextContinuityView);
        setOutgoingScene(wasWarm || usesContinuity ? null : {
          scene, atlasTier: scene.assets?.overview ? activeAtlasTier.current : undefined,
        });
        // Drop the old scene's card in the same render as the photograph.
        setWordDock(null);
        setScene(nextScene);
        if (nextScene.id !== rootSceneId) {
          resumeSceneIdRef.current = nextScene.id;
          try {
            window.localStorage.setItem(LAST_EXPLORED_SCENE_KEY, nextScene.id);
          } catch {
            // Keep the current-session destination when storage is unavailable.
          }
        } else {
          // Child transitions update the ref only. Refresh the visible resume
          // button once the user returns to the home atlas.
          setResumeSceneId(resumeSceneIdRef.current);
        }
        if (!wasWarm && !usesContinuity) {
          setTransitionState("incoming");
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          await new Promise<void>((resolve) => window.setTimeout(resolve, reducedMotion ? 80 : 220));
          if (controller.signal.aborted) return false;
          setOutgoingScene(null);
          setTransitionState("idle");
          setTransitionTarget(null);
          setLoading(false);
        }
        setAnnouncedSceneTitle(nextScene.title);
        navigationPhaseRef.current = usesContinuity ? "settling" : "idle";
        transitionTargetIdRef.current = null;
        transitionStartedAtRef.current = 0;
        transitionWasWarmRef.current = false;
        pendingPortalRef.current = null;
        if (wasWarm || usesContinuity) {
          // These are normally already idle/false for a warm swap; keeping the
          // assignments here also heals state after a superseded cold attempt.
          setTransitionState("idle");
          setTransitionTarget(null);
          setLoading(false);
        }
        if (!usesContinuity) setContinuousTransitionActive(false);
        const dispatchSettled = () => settleScene(
          scene.id,
          nextScene,
          startedAt,
          committedAt,
          cacheReadiness,
          transitionSequence,
        );
        if (usesContinuity) {
          pendingContinuitySettleRef.current = dispatchSettled;
        } else {
          dispatchSettled();
        }
        if (focusHeadingAfterNavigationRef.current) {
          requestAnimationFrame(() => sceneHeadingRef.current?.focus({ preventScroll: true }));
        }
        return true;
      } catch (error: unknown) {
        if (!controller.signal.aborted) {
          retainSceneNeighborhood(scene.id, scene.parentId ?? null, scene.portals[0]?.childSceneId);
          setLoadError(error instanceof Error ? error.message : "Scene failed to load");
          setTransitionState("idle");
          setTransitionTarget(null);
          setOutgoingScene(null);
          setLoading(false);
          navigationPhaseRef.current = "idle";
          transitionTargetIdRef.current = null;
          transitionStartedAtRef.current = 0;
          transitionWasWarmRef.current = false;
          pendingPortalRef.current = null;
          transitionUsesContinuityRef.current = false;
          pendingContinuitySettleRef.current = null;
          setContinuousTransitionActive(false);
          setTransitionCache("idle");
        }
        return false;
      } finally {
        if (navigationRef.current === controller) navigationRef.current = null;
      }
    },
    [beginSceneCommit, history, rootSceneId, scene, sceneEntries, settleScene],
  );

  const goBack = useCallback((source: "zoom" | "pointer" | "keyboard" = "pointer") => {
    if (history.length < 2 || sceneControlsLocked) return;
    void navigate(history[history.length - 2].id, "back", source);
  }, [history, navigate, sceneControlsLocked]);

  const enterActiveScene = useCallback(
    (sceneId: string, source: "zoom" | "pointer" | "keyboard") => navigate(sceneId, "forward", source),
    [navigate],
  );
  const exitActiveScene = useCallback(() => goBack("zoom"), [goBack]);

  const goToBreadcrumb = useCallback(
    (index: number, source: "pointer" | "keyboard") => {
      if (index === history.length - 1 || !scene || sceneControlsLocked) return;
      const target = history[index];
      void navigate(target.id, "back", source, index);
    },
    [history, navigate, scene, sceneControlsLocked],
  );

  const enterPortalFromMinimap = useCallback((
    portal: Portal,
    source: "pointer" | "keyboard",
  ) => {
    if (sceneControlsLocked) return;
    activePortalNavigatorRef.current?.(portal.id, source);
  }, [sceneControlsLocked]);

  const registerPortalNavigator = useCallback((navigator: ScenePortalNavigator | null) => {
    activePortalNavigatorRef.current = navigator;
  }, []);

  const registerFocusTargetNavigator = useCallback((navigator: SceneFocusNavigator | null) => {
    activeFocusTargetNavigatorRef.current = navigator;
  }, []);

  const focusAtlasDistrict = useCallback((district: RootAtlasDistrict, source: "pointer" | "keyboard") => {
    if (sceneControlsLocked || scene?.id !== "world-map") return false;
    setSelectedAtlasDistrictId(district.id);
    setFocusedAtlasZoneId(null);
    const target: SceneFocusTarget = {
      kind: "region",
      atlasDistrictId: district.id,
      x: district.focusX,
      y: district.focusY,
      targetScale: district.targetScale,
    };
    return activeFocusTargetNavigatorRef.current?.(target, source) ?? false;
  }, [scene?.id, sceneControlsLocked]);

  const focusAtlasZone = useCallback((zone: RootAtlasZone, source: "pointer" | "keyboard") => {
    if (sceneControlsLocked || scene?.id !== "world-map") return false;
    setFocusedAtlasZoneId(zone.id);
    const target: SceneFocusTarget = {
      kind: "region",
      zoneId: zone.id,
      atlasDistrictId: selectedAtlasDistrictId ?? undefined,
      x: zone.focusX,
      y: zone.focusY,
      targetScale: zone.targetScale,
    };
    return activeFocusTargetNavigatorRef.current?.(target, source) ?? false;
  }, [scene?.id, sceneControlsLocked, selectedAtlasDistrictId]);

  const focusSceneDetailZone = useCallback((zone: RootAtlasZone, source: "pointer" | "keyboard") => {
    if (sceneControlsLocked || !scene || scene.id === "world-map") return false;
    setWordDock(dismissPointChoices);
    setFocusedSceneDetailZoneId(zone.id);
    const target: SceneFocusTarget = {
      kind: "region",
      zoneId: zone.id,
      x: zone.focusX,
      y: zone.focusY,
      targetScale: zone.targetScale,
    };
    return activeFocusTargetNavigatorRef.current?.(target, source) ?? false;
  }, [scene, sceneControlsLocked]);

  const openSceneWordFromIndex = useCallback((word: SceneWord, source: "pointer" | "keyboard") => {
    if (sceneControlsLocked || !scene) return false;
    if (isSpatialWord(word)) {
      const zone = scene.detailZones?.find((entry) => entry.labelIds.includes(word.id));
      const target: SceneFocusTarget = {
        kind: "word",
        labelId: word.id,
        zoneId: zone?.id,
        atlasDistrictId: rootAtlasDistricts.find((district) => district.labelIds.includes(word.id))?.id,
        x: word.x,
        y: word.y,
        targetScale: Math.min(
          3.8,
          Math.max(1.2, (word.minScale ?? 0) + 0.4, 1.15 + (word.minLevel ?? 0) * 0.55),
        ),
      };
      if (!activeFocusTargetNavigatorRef.current?.(target, source)) return false;
      if (scene.id !== "world-map") setFocusedSceneDetailZoneId(zone?.id ?? null);
    }
    keyboardIndexSelectionRef.current = source === "keyboard";
    setWordDock({ kind: "word", word });
    closeSceneWordIndex();
    return true;
  }, [closeSceneWordIndex, rootAtlasDistricts, scene, sceneControlsLocked]);

  // The destination viewport registers its navigator only after the dialog
  // unlocks it. This also covers picking another object on the same photo.
  useEffect(() => {
    const request = pendingLibraryWord.current;
    if (!request || !inspectingPhoto || sceneControlsLocked || scene?.id !== request.sceneId) return;
    const label = scene.labels.find(item => item.id === request.labelId);
    queueMicrotask(() => {
      if (pendingLibraryWord.current !== request) return;
      pendingLibraryWord.current = null;
      if (!label || !openSceneWordFromIndex(label, request.source)) {
        setLoadError("暂时无法定位这个词，可返回词库查看原词卡。");
      } else if (request.source === "keyboard") {
        requestAnimationFrame(() => wordDockRef.current?.focus({ preventScroll: true }));
      }
    });
  }, [inspectingPhoto, openSceneWordFromIndex, scene, sceneControlsLocked]);

  const selectViewportWord = useCallback((label: Label) => {
    keyboardIndexSelectionRef.current = false;
    setWordDock({ kind: "word", word: label });
  }, []);

  const selectSharedPoint = useCallback((choices: readonly Label[], select: (label: Label) => void) => {
    keyboardIndexSelectionRef.current = false;
    setWordDock({ kind: "point", choices, select });
  }, []);

  const handleViewportMotionFrozen = useCallback((frozen: boolean) => {
    setViewportMotionFrozen(frozen);
    if (frozen || navigationPhaseRef.current !== "settling") return;
    navigationPhaseRef.current = "idle";
    setContinuousTransitionActive(false);
    setSceneContinuityView(undefined);
    const dispatchSettled = pendingContinuitySettleRef.current;
    pendingContinuitySettleRef.current = null;
    dispatchSettled?.();
  }, []);

  const sceneTitle = useMemo(() => {
    if (!scene) return "Opening the world";
    return meaningVisible && scene.translation ? `${scene.title} · ${scene.translation}` : scene.title;
  }, [meaningVisible, scene]);

  const setMeaningPreference = useCallback((visible: boolean) => {
    setMeaningVisible(visible);
    window.localStorage.setItem(MEANING_KEY, String(visible));
  }, []);

  const recordEncounteredLabels = useCallback((labels: readonly Label[]) => {
    if (labels.length === 0) return;
    const next = recordDiscoveredLabels(discoveredEntriesRef.current, labels);
    const serialized = serializeDiscoveredEntries(next);
    discoveredEntriesRef.current = next;
    try {
      window.localStorage.setItem(DISCOVERED_KEY, serialized);
    } catch {
      // The in-memory count remains truthful when storage is unavailable.
    }
    setDiscoveredCount(next.size);
  }, []);

  const recordEncounteredLabel = useCallback((label: Label) => {
    recordEncounteredLabels([label]);
  }, [recordEncounteredLabels]);

  const recordViewportSnapshot = useCallback((snapshot: SceneViewportSnapshot) => {
    activeViewportSnapshotRef.current = snapshot;
  }, []);

  const openLexicalOverview = useCallback((source: "pointer" | "keyboard", openMap = false) => {
    if (semanticReturnTimerRef.current !== null) {
      window.clearTimeout(semanticReturnTimerRef.current);
      semanticReturnTimerRef.current = null;
    }
    setWordDock(dismissPointChoices);
    closeSceneWordIndex(false);
    pendingLibraryWord.current = null;
    setInspectingPhoto(false);
    if (openMap) setLexicalSession(previous => previous + 1);
    setLexicalWorldEntry({ mode: "global", openMap });
    setSemanticTransitionState("open");
    setLexicalWorldInitialFocus(source === "keyboard" ? "search" : "auto");
    setLexicalWorldOpen(true);
  }, [closeSceneWordIndex]);

  const openLexicalFromScene = useCallback((
    label: Label | null,
    source: "zoom" | "pointer" | "keyboard",
  ) => {
    pendingLibraryWord.current = null;
    setInspectingPhoto(false);
    setLexicalSession(previous => previous + 1);
    const realmId = label?.lexemeId
      ? SPATIAL_REALM_BY_LEXEME[label.lexemeId]
      : undefined;
    if (semanticReturnTimerRef.current !== null) {
      window.clearTimeout(semanticReturnTimerRef.current);
      semanticReturnTimerRef.current = null;
    }
    const snapshot = source === "zoom" && activeViewportSnapshotRef.current
      ? {
          ...activeViewportSnapshotRef.current,
          camera: { ...activeViewportSnapshotRef.current.camera },
        }
      : undefined;
    setLexicalWorldEntry({
      mode: source === "zoom" ? "spatial-overscroll" : "spatial-bridge",
      ...(realmId ? { realmId } : {}),
      ...(label ? { word: label.word } : {}),
      ...(snapshot ? { returnSnapshot: snapshot } : {}),
    });
    setSemanticTransitionState("open");
    setLexicalWorldInitialFocus(source === "keyboard" ? "dialog" : "auto");
    setLexicalWorldOpen(true);
  }, []);

  const closeLexicalWorld = useCallback(() => {
    if (semanticReturnTimerRef.current !== null) {
      window.clearTimeout(semanticReturnTimerRef.current);
      semanticReturnTimerRef.current = null;
    }
    setLexicalWorldOpen(false);
    setLexicalWorldEntry(null);
    setSemanticTransitionState("idle");
  }, []);

  const visitLibraryScene: VisitScene = (sceneId, source, card) => {
    setWordDock(null);
    setLoadError(null);
    pendingLibraryWord.current = card?.labelId ? { sceneId, labelId: card.labelId, source } : null;
    setInspectingPhoto(Boolean(card));
    closeLexicalWorld();
    if (scene?.id !== sceneId) {
      void navigate(sceneId, "jump", source).then(entered => {
        if (!entered && card) openLexicalOverview(source);
      });
    }
  };

  const returnToSpatialScene = useCallback(() => {
    const returnSnapshot = lexicalWorldEntry?.returnSnapshot;
    if (
      !lexicalWorldOpen
      || semanticTransitionState !== "open"
      || lexicalWorldEntry?.mode !== "spatial-overscroll"
      || !returnSnapshot
      || returnSnapshot.sceneId !== scene?.id
    ) return;

    // SceneViewport remains mounted and inert below the dialog, so its exact
    // max-scale camera and decoded scene cache survive the semantic excursion.
    // Closing therefore reveals the captured frame without a remount or jump.
    setSemanticTransitionState("returning");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    semanticReturnTimerRef.current = window.setTimeout(() => {
      semanticReturnTimerRef.current = null;
      setLexicalWorldOpen(false);
      setLexicalWorldEntry(null);
      setSemanticTransitionState("idle");
    }, reducedMotion ? 0 : 180);
  }, [lexicalWorldEntry, lexicalWorldOpen, scene?.id, semanticTransitionState]);

  const selectedLabelRealmId = selectedLabel?.lexemeId
    ? SPATIAL_REALM_BY_LEXEME[selectedLabel.lexemeId]
    : undefined;

  return (
    <main
      className="world-app"
      data-testid="world-app"
      data-scene-id={scene?.id ?? "loading"}
      data-scene-loading={String(loading)}
      data-transition-state={transitionState}
      data-transition-cache={transitionCache}
      data-semantic-entry-mode={lexicalWorldOpen ? lexicalWorldEntry?.mode ?? "global" : "closed"}
      data-semantic-transition-state={semanticTransitionState}
      data-semantic-return-scene={lexicalWorldEntry?.returnSnapshot?.sceneId}
      aria-busy={loading}
    >
      <header
        className="app-header"
        inert={lexicalWorldOpen ? true : undefined}
        aria-hidden={lexicalWorldOpen ? true : undefined}
      >
        <a href="#world" className="brand" aria-label="HelloWords home" onClick={(event) => {
          if (history.length > 1 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            goToBreadcrumb(0, event.detail === 0 ? "keyboard" : "pointer");
          }
        }}>
          <span className="brand-mark">H</span>
          <span><strong>HelloWords</strong><small>词境</small></span>
        </a>
        <nav ref={breadcrumbs} className="breadcrumbs" aria-label="Scene breadcrumb">
          {history.map((item, index) => (
            <span key={`${item.id}-${index}`}>
              {index > 0 ? <i aria-hidden="true">/</i> : null}
              <button
                type="button"
                onClick={(event) => goToBreadcrumb(index, event.detail === 0 ? "keyboard" : "pointer")}
                aria-current={index === history.length - 1 ? "location" : undefined}
                disabled={sceneControlsLocked || index === history.length - 1}
              >
                {item.title}
              </button>
            </span>
          ))}
        </nav>
        <div className="header-actions">
          <span className="discovery-count" aria-label={`已遇见 ${discoveredCount} 个词`}>
            <i aria-hidden="true" /><span>已遇见</span><b>{discoveredCount}</b>
          </span>
          <button
            type="button"
            className="scene-word-index-toggle"
            ref={sceneWordIndexToggleRef}
            data-testid="scene-word-index-toggle"
            aria-expanded={sceneWordIndexOpen}
            aria-controls="scene-word-index"
            aria-label={`搜索当前场景的 ${sceneSpatialWordCount + sceneRelatedWordCount} 个词，图上 ${sceneSpatialWordCount} 个词和相关 ${sceneRelatedWordCount} 个词`}
            disabled={sceneControlsLocked || !scene}
            onClick={() => {
              setWordDock(dismissPointChoices);
              if (sceneWordIndexOpen) closeSceneWordIndex();
              else openSceneWordIndex();
            }}
          >
            <span aria-hidden="true">⌕</span>
            <span>本景词</span>
          </button>
          <button
            type="button"
            className="atlas-button"
            onClick={(event) => openLexicalOverview(event.detail === 0 ? "keyboard" : "pointer")}
            aria-label={inspectingPhoto ? "返回词库" : "打开词汇大全"}
            aria-haspopup="dialog"
            aria-expanded={lexicalWorldOpen}
            disabled={sceneControlsLocked}
          >
            <span aria-hidden="true">{inspectingPhoto ? "←" : "万"}</span>
            <span>{inspectingPhoto ? "返回词库" : "词汇大全"}</span>
          </button>
          <button
            type="button"
            className="meaning-toggle"
            data-testid="meaning-toggle"
            aria-pressed={meaningVisible}
            disabled={sceneControlsLocked}
            onClick={() => setMeaningPreference(!meaningVisible)}
          >
            <span className="toggle-track"><span /></span>
            释义
          </button>
        </div>
      </header>

      <section
        id="world"
        className="world-stage"
        inert={lexicalWorldOpen ? true : undefined}
        aria-hidden={lexicalWorldOpen ? true : undefined}
      >
        {scene ? <SceneConversation key={scene.id} sceneId={scene.id} disabled={sceneControlsLocked}
          onOpenChange={setConversationOpen} /> : null}
        <aside
          ref={minimapRef}
          className="scene-minimap"
          data-testid="scene-minimap"
          style={!minimapCollapsed && scene
            ? { "--scene-minimap-image": scene.assets?.overview ? "var(--atlas-overview-image)" : `url(${scene.asset})` } as CSSProperties
            : undefined}
          data-scene-id={scene?.id ?? "loading"}
          data-child-count={scene?.portals.length ?? 0}
          data-terminal={String(Boolean(scene && scene.portals.length === 0))}
          data-continuous={sceneContinuityView ? "true" : undefined}
          data-collapsed={String(minimapCollapsed)}
          aria-label="场景小地图"
        >
          <div className="scene-minimap__heading">
            <h1
              key={`title-${scene?.id ?? "loading"}`}
              ref={sceneHeadingRef}
              aria-label={sceneTitle}
              tabIndex={-1}
            >
              <button
                className="scene-directory-trigger"
                type="button"
                onClick={() => {
                  setWordDock(dismissPointChoices);
                  setDirectoryOpen(true);
                }}
                disabled={!scene || sceneControlsLocked}
                aria-label={`浏览场景，当前位置 ${sceneTitle}`}
                title="浏览全部场景"
                aria-haspopup="dialog"
                aria-expanded={directoryOpen}
              >
                <strong>浏览场景</strong>
                <span className="directory-trigger-name" data-testid="scene-minimap-title">{sceneTitle}</span>
              </button>
            </h1>
            {history.length > 1 ? (
              <button
                type="button"
                className="scene-minimap__parent-back"
                data-testid="scene-minimap-parent-back"
                data-navigation="parent-scene"
                onClick={() => goBack("pointer")}
                disabled={!scene || sceneControlsLocked}
                aria-label={`返回上一级场景 ${history[history.length - 2].title}`}
                title={`返回 ${history[history.length - 2].title}`}
              >
                <span aria-hidden="true">‹</span>
                <b>返回 {history[history.length - 2].title}</b>
              </button>
            ) : null}
            <button
              type="button"
              className="scene-minimap__toggle"
              data-testid="scene-minimap-toggle"
              aria-expanded={!minimapCollapsed}
              aria-label={minimapCollapsed ? "展开小地图" : "收起小地图"}
              onClick={() => setMinimapCollapsed((value) => !value)}
            >
              小地图<span className="scene-minimap__chevron" aria-hidden="true" />
            </button>
          </div>
          {!minimapCollapsed && <>
            {scene?.subtitle ? (
              <p className="scene-minimap__subtitle" data-testid="scene-minimap-subtitle">
                {scene.subtitle}
              </p>
            ) : null}
            {rootAtlasDistricts.length > 0 ? (
              <nav
                className="scene-minimap__districts"
                data-testid="scene-minimap-districts"
                data-mode={selectedAtlasDistrict ? "zones" : "districts"}
                aria-label={selectedAtlasDistrict ? `${selectedAtlasDistrict.label} detail zones` : "Atlas districts"}
              >
                {selectedAtlasDistrict ? (
                  <>
                    <button
                      type="button"
                      className="scene-minimap__district-back"
                      data-testid="scene-minimap-district-back"
                      data-navigation="district-list"
                      onClick={() => {
                        setSelectedAtlasDistrictId(null);
                        setFocusedAtlasZoneId(null);
                      }}
                      disabled={sceneControlsLocked}
                      aria-label="返回六个大区"
                    >
                      <span aria-hidden="true">‹</span>
                      <b>{selectedAtlasDistrict.label}</b>
                    </button>
                    {selectedAtlasDistrict.zones.map((zone) => (
                      <button
                        key={zone.id}
                        type="button"
                        data-testid="scene-minimap-zone"
                        data-zone-id={zone.id}
                        data-navigation="detail-zone-focus"
                        data-focus-x={zone.focusX}
                        data-focus-y={zone.focusY}
                        data-target-scale={zone.targetScale}
                        data-label-count={zone.labelCount}
                        data-active={focusedAtlasZoneId === zone.id ? "true" : "false"}
                        aria-current={focusedAtlasZoneId === zone.id ? "location" : undefined}
                        onClick={(event) => {
                          focusAtlasZone(zone, event.detail === 0 ? "keyboard" : "pointer");
                        }}
                        disabled={sceneControlsLocked}
                        aria-label={`聚焦 ${zone.title}，${zone.labelCount} 个词`}
                      >
                        <span aria-hidden="true" />
                        <b>{zone.title}</b>
                        <small>{zone.labelCount}</small>
                      </button>
                    ))}
                  </>
                ) : rootAtlasDistricts.map((district, index) => (
                  <button
                    key={district.id}
                    type="button"
                    data-testid="scene-minimap-district"
                    data-district-id={district.id}
                    data-district-index={index}
                    data-navigation="detail-zone-focus"
                    data-focus-x={district.focusX}
                    data-focus-y={district.focusY}
                    data-target-scale={district.targetScale}
                    data-label-count={district.labelCount}
                    data-zone-count={district.zoneCount}
                    onClick={(event) => {
                      focusAtlasDistrict(district, event.detail === 0 ? "keyboard" : "pointer");
                    }}
                    disabled={sceneControlsLocked}
                    aria-label={`聚焦 ${district.label}（${district.translation}），${district.labelCount} 个词，${district.zoneCount} 个区域`}
                  >
                    <span aria-hidden="true" />
                    <b>{district.label}</b>
                    <small>{district.labelCount}</small>
                  </button>
                ))}
              </nav>
            ) : sceneDetailZones.length > 0 ? (
              <nav
                className="scene-minimap__districts scene-minimap__scene-zones"
                data-testid="scene-minimap-scene-zones"
                data-mode="zones"
                aria-label={`${scene?.title ?? "当前场景"} detail zones`}
              >
                {sceneDetailZones.map((zone) => (
                  <button
                    key={zone.id}
                    type="button"
                    data-testid="scene-minimap-zone"
                    data-zone-id={zone.id}
                    data-navigation="detail-zone-focus"
                    data-focus-x={zone.focusX}
                    data-focus-y={zone.focusY}
                    data-target-scale={zone.targetScale}
                    data-label-count={zone.labelCount}
                    data-active={focusedSceneDetailZoneId === zone.id ? "true" : "false"}
                    aria-current={focusedSceneDetailZoneId === zone.id ? "location" : undefined}
                    onClick={(event) => {
                      focusSceneDetailZone(zone, event.detail === 0 ? "keyboard" : "pointer");
                    }}
                    disabled={sceneControlsLocked}
                    aria-label={`聚焦 ${zone.title}，${zone.labelCount} 个词`}
                  >
                    <span aria-hidden="true" />
                    <b>{zone.title}</b>
                    <small>{zone.labelCount}</small>
                  </button>
                ))}
              </nav>
            ) : null}
            <nav
              className="scene-minimap__path"
              data-testid="scene-minimap-path"
              aria-label="Current scene path"
            >
              {history.map((item, index) => {
                const current = index === history.length - 1;
                return (
                  <span key={`map-${item.id}-${index}`}>
                    {index > 0 ? <i aria-hidden="true">›</i> : null}
                    {current ? (
                      <em
                        data-testid="scene-minimap-breadcrumb"
                        data-scene-id={item.id}
                        data-current="true"
                        aria-current="page"
                      >
                        {item.title}
                      </em>
                    ) : (
                      <button
                        type="button"
                        data-testid="scene-minimap-breadcrumb"
                        data-scene-id={item.id}
                        data-current="false"
                        onClick={(event) => goToBreadcrumb(
                          index,
                          event.detail === 0 ? "keyboard" : "pointer",
                        )}
                        disabled={sceneControlsLocked}
                      >
                        {item.title}
                      </button>
                    )}
                  </span>
                );
              })}
            </nav>
            <div
              className="scene-minimap__children"
              data-testid="scene-minimap-children"
              data-child-count={scene?.portals.length ?? 0}
              aria-label="Direct child scenes"
            >
              {scene?.id === rootSceneId && resumeSceneEntry && resumeSceneEntry.id !== rootSceneId ? (
                <button
                  type="button"
                  className="scene-minimap__resume"
                  data-testid="scene-minimap-resume"
                  data-target-scene={resumeSceneEntry.id}
                  data-navigation="resume-last-scene"
                  onClick={(event) => { void navigate(resumeSceneEntry.id, "jump", event.detail === 0 ? "keyboard" : "pointer"); }}
                  disabled={sceneControlsLocked}
                  aria-label={`继续上次探索 ${resumeSceneEntry.translation ?? resumeSceneEntry.title}`}
                >
                  <span aria-hidden="true">↻</span>
                  <b>继续上次 · {resumeSceneEntry.translation ?? resumeSceneEntry.title}</b>
                </button>
              ) : null}
              {scene?.portals.length ? scene.portals.map((portal) => {
                const targetTitle = sceneTitles[portal.childSceneId] ?? portal.label;
                return (
                  <button
                    key={portal.id}
                    type="button"
                    data-testid="scene-minimap-child"
                    data-portal-id={portal.id}
                    data-target-scene={portal.childSceneId}
                    data-navigation="portal-continuity"
                    onPointerEnter={() => { void prefetchPreferredScene(portal.childSceneId); }}
                    onFocus={() => { void prefetchPreferredScene(portal.childSceneId); }}
                    onClick={(event) => enterPortalFromMinimap(
                      portal,
                      event.detail === 0 ? "keyboard" : "pointer",
                    )}
                    disabled={sceneControlsLocked}
                    aria-label={`进入 ${targetTitle}`}
                  >
                    <span aria-hidden="true">↘</span>
                    <b>{targetTitle}</b>
                  </button>
                );
              }) : scene ? (
                <span className="scene-minimap__terminal" data-testid="scene-minimap-terminal">
                  <i aria-hidden="true" />已到最深层
                </span>
              ) : null}
              {scene ? (
                <button
                  type="button"
                  className="scene-minimap__lexical"
                  data-testid="scene-minimap-lexical"
                  onClick={(event) => openLexicalOverview(event.detail === 0 ? "keyboard" : "pointer", true)}
                  disabled={sceneControlsLocked}
                  aria-label="打开独立的 10,000 词语义地图，不会继续放大当前场景"
                >
                  <span aria-hidden="true" />
                  <span className="scene-minimap__lexical-copy">
                    <b>打开万词世界</b>
                    <small>独立的 10,000 词语义地图</small>
                  </span>
                </button>
              ) : null}
            </div>
          </>}
        </aside>
        {directoryOpen && manifest && scene && (
          <SceneDirectory
            manifest={manifest}
            path={history}
            onDismiss={() => setDirectoryOpen(false)}
            onSelect={(id, source) => {
              setDirectoryOpen(false);
              setMinimapCollapsed(true);
              if (id !== scene.id) void navigate(id, "jump", source);
            }}
          />
        )}
        {scene && sceneWordIndexOpen ? (
          <aside
            id="scene-word-index"
            className="scene-word-index"
            data-testid="scene-word-index"
            role="dialog"
            aria-label={`搜索 ${scene.title} 的场景词`}
          >
            <div className="scene-word-index__heading">
              <div>
                <span className="scene-word-index__eyebrow">SCENE WORD FINDER</span>
                <h2>{scene.title}</h2>
              </div>
              <button
                type="button"
                className="scene-word-index__close"
                data-testid="scene-word-index-close"
                onClick={() => {
                  closeSceneWordIndex();
                }}
                aria-label="关闭场景词索引"
              >
                ×
              </button>
            </div>
            <SceneWordResults key={scene.id}
              query={sceneWordIndexQuery}
              inputRef={sceneWordIndexInputRef}
              onQuery={setSceneWordIndexQuery}
              onClose={closeSceneWordIndex}
              words={sceneWordIndexMatches.words}
              spatialCount={sceneWordIndexMatches.spatialCount}
              relatedCount={sceneWordIndexMatches.relatedCount}
              onSelect={openSceneWordFromIndex} />
          </aside>
        ) : null}
        {scene ? (
          <>
            {outgoingScene ? (
              <SceneViewport
                key={outgoingScene.scene.id}
                scene={outgoingScene.scene}
                outgoingArtTier={outgoingScene.atlasTier}
                meaningVisible={meaningVisible}
                selectedLabelId={null}
                portalTargetTitles={sceneTitles}
                transitionPhase="outgoing"
                interactionLocked
                onCommitScene={() => false}
                onEnterScene={async () => false}
                onExitScene={() => undefined}
                onLabelsEncountered={() => undefined}
                onLabelEncountered={() => undefined}
                onSelectWord={() => undefined}
                onPrefetchScene={() => undefined}
                atlasDistricts={outgoingScene.scene.id === "world-map" ? rootAtlasDistricts : undefined}
              />
            ) : null}
            <ActiveSceneViewport
              key={scene.id}
              scene={scene}
              worldLabelCanvas={worldLabelCanvas}
              meaningVisible={meaningVisible}
              selectedLabelId={selectedLabel?.id ?? null}
              portalTargetTitles={sceneTitles}
              transitionPhase={outgoingScene ? "incoming" : "active"}
              interactionLocked={sceneControlsLocked || conversationOpen || lexicalWorldOpen}
              onCommitScene={beginSceneCommit}
              onEnterScene={enterActiveScene}
              onExitScene={exitActiveScene}
              onLabelsEncountered={recordEncounteredLabels}
              onLabelEncountered={recordEncounteredLabel}
              onSelectWord={selectViewportWord}
              onSelectSharedPoint={selectSharedPoint}
              onPrefetchScene={prefetchPreferredScene}
              initialView={sceneContinuityView}
              onCameraFrame={recordViewportSnapshot}
              onOverviewArtChange={updateOverviewArt}
              onMotionFrozenChange={handleViewportMotionFrozen}
              onPortalNavigatorReady={registerPortalNavigator}
              onFocusTargetNavigatorReady={registerFocusTargetNavigator}
              atlasDistricts={scene.id === "world-map" ? rootAtlasDistricts : undefined}
              focusedDetailZoneId={scene?.id === "world-map" ? focusedAtlasZoneId : focusedSceneDetailZoneId}
              wordIndexOpen={sceneWordIndexOpen}
              minimapCollapsed={minimapCollapsed}
            />
          </>
        ) : loadError ? (
          <div className="opening-state">
            <button type="button" onClick={() => {
              setLoadError(null);
              setLoading(true);
              setTransitionState("loading");
              setInitialLoadAttempt(attempt => attempt + 1);
            }}>重新加载场景</button>
          </div>
        ) : (
          <div className="opening-state"><span /><p>正在展开词汇世界…</p></div>
        )}
        {loading && scene && transitionState === "loading" && transitionCache === "cold" ? (
          <div className="loading-pill" role="status">
            {transitionTarget ? `正在展开 ${transitionTarget} 的细节…` : "正在展开细节…"}
          </div>
        ) : null}
        {transitionState !== "idle" && transitionTarget && !continuousTransitionActive ? (
          <div className="scene-transition-veil" data-state={transitionState} aria-hidden="true">
            <span />
            <strong>{transitionTarget}</strong>
          </div>
        ) : null}
        {loadError ? <div className="error-pill" role="alert">{loadError}</div> : null}
        {history.length > 1 ? (
          <button
            type="button"
            className="back-button"
            onClick={(event) => goBack(event.detail === 0 ? "keyboard" : "pointer")}
            disabled={sceneControlsLocked}
          >
            ← 返回上一层
          </button>
        ) : null}
        {selectedWord ? (
          <aside
            ref={wordDockRef}
            className="word-dock"
            tabIndex={-1}
            aria-label={`${selectedWord.word} word details`}
            aria-describedby="word-dock-context word-dock-translation"
          >
            <button
              type="button"
              className="word-dock-close"
              onClick={(event) => {
                if (event.detail === 0 && keyboardIndexSelectionRef.current) {
                  sceneWordIndexToggleRef.current?.focus({ preventScroll: true });
                }
                keyboardIndexSelectionRef.current = false;
                setWordDock(null);
              }}
              aria-label="关闭单词卡"
            >
              ×
            </button>
            <div className="word-dock__definition">
              <span className={selectedLabel ? "eyebrow word-dock__encounter" : "eyebrow"}>
                {selectedLabel ? "WORD ENCOUNTER" : "相关词 · 图中未标注"}
              </span>
              {wordDockContext ? <small id="word-dock-context" className="word-dock__context">{wordDockContext}</small> : null}
              <strong>{selectedWord.word}</strong>
              <p id="word-dock-translation">{selectedWord.translation}</p>
              {wordDockUse ? <small className="word-dock__use">{wordDockUse}</small> : null}
            </div>
            <button
              type="button"
              className="listen-button"
              onClick={() => {
                window.speechSynthesis.cancel();
                const utterance = new SpeechSynthesisUtterance(selectedWord.word);
                utterance.lang = "en-US";
                utterance.rate = 0.86;
                window.speechSynthesis.speak(utterance);
              }}
            >
              <span aria-hidden="true">◖))</span> 听发音
            </button>
            {selectedLabel && selectedLabelRealmId ? (
              <button
                type="button"
                className="lexical-bridge-button"
                onClick={() => {
                  openLexicalFromScene(selectedLabel, "keyboard");
                }}
                aria-label={`从实景词 ${selectedLabel.word} 进入万词世界的相关语义领域`}
              >
                <span aria-hidden="true">↗</span>
                从这个实景词进入相关词域
              </button>
            ) : null}
          </aside>
        ) : pointDock ? (
          <aside
            ref={wordDockRef}
            className="word-dock photo-point-choices"
            tabIndex={-1}
            aria-labelledby="photo-point-heading"
          >
            <button type="button" className="word-dock-close" aria-label="关闭选词"
              onClick={event => {
                setWordDock(null);
                if (event.detail === 0) sceneHeadingRef.current?.focus({ preventScroll: true });
              }}>×</button>
            <h2 id="photo-point-heading">此处有多个词</h2>
            <div className="scene-word-index__results">
              {pointDock.choices.map(label => (
                <button key={label.id} type="button" className="scene-word-index__result"
                  aria-label={`${label.word}，${label.translation}`}
                  onClick={event => {
                    if (event.detail === 0) wordDockRef.current?.focus({ preventScroll: true });
                    pointDock.select(label);
                  }}>
                  <strong>{label.word}</strong>
                  <span>{label.translation}</span>
                </button>
              ))}
            </div>
          </aside>
        ) : null}
      </section>

      <div
        className="scene-announcement sr-only"
        aria-live="polite"
        aria-hidden={lexicalWorldOpen ? true : undefined}
      >
        {announcedSceneTitle ? `Entered ${announcedSceneTitle}` : ""}
      </div>
      {(lexicalWorldOpen || inspectingPhoto) && <Suspense fallback={<div className="lexical-loading" role="status">正在打开词库…</div>}>
        <LexicalWorld
        key={lexicalSession}
        open={lexicalWorldOpen}
        inspectingPhoto={inspectingPhoto}
        onClose={closeLexicalWorld}
        onVisitScene={visitLibraryScene}
        openMap={lexicalWorldEntry?.openMap}
        onZoomOutBoundary={lexicalWorldEntry?.mode === "spatial-overscroll"
          && Boolean(lexicalWorldEntry.returnSnapshot)
          && semanticTransitionState === "open"
          ? returnToSpatialScene
          : undefined}
        entryMode={lexicalWorldEntry?.mode ?? "global"}
        transitionState={semanticTransitionState === "returning" ? "returning" : "open"}
        showMeanings={meaningVisible}
        onShowMeaningsChange={setMeaningPreference}
        initialFocus={lexicalWorldInitialFocus}
        initialRealmId={lexicalWorldEntry?.realmId}
        spatialEntryWord={lexicalWorldEntry?.word}
        spatialReturnScene={lexicalWorldEntry?.mode === "spatial-bridge" || lexicalWorldEntry?.mode === "spatial-overscroll"
          ? sceneTitle
          : undefined}
        onReturnToSpatialScene={lexicalWorldEntry?.mode === "spatial-overscroll"
          ? returnToSpatialScene
          : undefined}
        />
      </Suspense>}
    </main>
  );
}
