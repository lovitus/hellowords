/* eslint-disable @next/next/no-img-element -- the 4×4 WebP sheets are cropped at build time */
import { sceneDataUrl } from "../lib/scene-repository";
import "./library-word-context.css";

type Picture = {
  sheet: string;
  slot: number;
  scene: string;
  label: string;
  place: string;
  caption: string;
  point?: [number, number];
};

export type VisitScene = (id: string, source: "pointer" | "keyboard", card?: { labelId?: string }) => void;

export type WordMediaRelation = "anchor" | "word-picture" | "scene-reference";

export type WordContexts = Record<string, {
  anchorId?: string;
  role?: "scene-related" | "process" | "concept";
  pictures?: Picture[];
  topic?: string;
  related?: string[];
  reading?: [word: string, phonetic: string][];
  practice?: [en: string, zh: string];
  sense?: [definition: string, usage?: string];
}>;

// Only a scene-book row identifies a particular photograph. A theme cover
// must never narrow the dictionary's reviewed pictures.
export function wordMedia(context: WordContexts[string] | undefined, scene?: string, sceneOnly = false) {
  const pictures = context?.pictures ?? [];
  const anchorId = scene && !sceneOnly ? context?.anchorId : undefined;
  const photos = scene
    ? sceneOnly
      ? pictures.filter(photo => photo.scene === scene)
      : anchorId
        ? pictures.filter(photo => photo.scene === scene && photo.label === anchorId)
        : (() => {
          const scenePictures = pictures.filter(photo => photo.scene === scene);
          // A theme cover is a preferred context, not a hard filter. Use its
          // reviewed images when available, then retain other reviewed images.
          return scenePictures.length ? scenePictures : pictures;
        })()
    : pictures;
  // A reviewed picture gives useful context, but only a scene row with an
  // authored anchor can be reopened at an exact object location. Keeping this
  // distinction truthful prevents ordinary dictionary pictures from being
  // advertised as map anchors in filters and list badges.
  return { photos, anchorId, locatable: Boolean(anchorId) };
}

export function mediaRelation(
  context: WordContexts[string] | undefined,
  photo?: Picture,
  scene?: string,
): WordMediaRelation | null {
  if (photo) {
    if (context?.anchorId && scene && photo.scene === scene && photo.label === context.anchorId) return "anchor";
    return "word-picture";
  }
  return scene ? "scene-reference" : null;
}

export function mediaRelationLabel(relation: WordMediaRelation): string {
  if (relation === "anchor") return "原图定位";
  if (relation === "word-picture") return "词条图片";
  return "场景参考";
}

const MEDICAL_SCENES = new Set([
  "outpatient-registration",
  "hospital",
  "pathology-lab",
  "hospital-pharmacy",
  "microscope-workstation",
]);

function ObjectPicture({ photo, detail, relationLabel }: { photo: Picture; detail: boolean; relationLabel?: string }) {
  const { slot } = photo;
  return <span className="wl-object-picture" data-scene={photo.scene} data-label={photo.label}>
    <span className="wl-object-crop">
      <img src={sceneDataUrl(`/data/word-library/pictures/${photo.sheet}`)}
        alt={`${photo.place}里的${photo.caption}`} width={864} height={648}
        loading="lazy" decoding="async" draggable={false}
        style={{ left: `${-(slot % 4) * 100}%`, top: `${-Math.floor(slot / 4) * 100}%` }} />
      {detail && photo.point && <span className="wl-object-pin" aria-hidden="true"
        style={{ left: `${photo.point[0]}%`, top: `${photo.point[1]}%` }} />}
    </span>
    {detail && <span className="wl-object-caption">{photo.caption}<small>{photo.place}</small>
      {relationLabel && <small className="wl-object-relation">{relationLabel}</small>}
    </span>}
  </span>;
}

export function WordContext({ id, contexts, detail = false, visit, preferredScene, preferredSceneMode = "anchor" }: {
  id: string;
  contexts?: WordContexts | null;
  detail?: boolean;
  visit?: VisitScene;
  preferredScene?: string;
  preferredSceneMode?: "anchor" | "scene";
}) {
  const context = contexts?.[id];
  if (!context) return null;
  const { reading, sense, practice, topic, related } = context;
  const medicalContext = Boolean(preferredScene && MEDICAL_SCENES.has(preferredScene));
  const shownPictures = wordMedia(context, preferredScene, preferredSceneMode === "scene").photos.slice(0, detail ? 3 : 1);
  const entryScene = preferredScene ?? shownPictures[0]?.scene;
  const photos = shownPictures.length ? <span className={`wl-object-photos${detail ? " wl-object-photos-large" : ""}`}>
    {shownPictures.map(photo => {
      const key = `${photo.scene}/${photo.label}`;
      const relation = mediaRelation(context, photo, preferredScene);
      const relationLabel = relation ? mediaRelationLabel(relation) : "词条图片";
      if (!detail || !visit || relation !== "anchor") {
        return <ObjectPicture key={key} photo={photo} detail={detail} relationLabel={detail ? relationLabel : undefined} />;
      }
      return <button key={key} className="wl-locate" type="button"
        aria-label={`在${photo.place}原图中定位${photo.caption}`}
        onClick={event => visit(photo.scene, event.detail === 0 ? "keyboard" : "pointer", { labelId: photo.label })}>
        <ObjectPicture photo={photo} detail relationLabel={relationLabel} />
        <span className={`wl-media-action is-${relation ?? "word-picture"}`}>{relationLabel} <span aria-hidden="true">↗</span></span>
      </button>;
    })}
  </span> : null;
  const scenePreview = detail && preferredScene && !shownPictures.length ? <section className="wl-scene-preview" aria-label="场景预览">
    <img src={sceneDataUrl(`/scene-previews/${preferredScene}.webp`)} alt="" loading="lazy" decoding="async" />
    <div><strong>场景参考</strong>
      <span>{context.anchorId ? "用于理解这个词在该场景中的位置和用途。"
        : context.role === "process" ? "在这里可以用这个表达描述操作或步骤。"
        : visit ? "进入场景，查看这里常用的词和表达。" : "用于理解这个词所属的场景语境。"}</span>
      {visit && entryScene ? <button type="button" className="wl-scene-entry-button"
        onClick={event => visit(entryScene, event.detail === 0 ? "keyboard" : "pointer")}
        aria-label={`进入场景 ${preferredScene}`}>
        进入场景 <span aria-hidden="true">↗</span>
      </button> : null}
    </div>
  </section> : null;
  const sceneEntry = detail && visit && entryScene && shownPictures.length ? <div className="wl-scene-entry" aria-label="场景入口">
    <div><strong>进入场景</strong><small>查看场景中的更多词和结构</small></div>
    <button type="button" className="wl-scene-entry-button"
      onClick={event => visit(entryScene, event.detail === 0 ? "keyboard" : "pointer")}
      aria-label={`进入场景 ${entryScene}`}>
      打开场景 <span aria-hidden="true">↗</span>
    </button>
  </div> : null;
  if (!detail) return photos;
  return <div className="wl-learning-context">
    {medicalContext && <p className="wl-medical-note" role="note">
      这是英语学习和场景识别内容，不提供诊断、治疗或用药建议。
    </p>}
    {scenePreview}
    {photos}
    {sceneEntry}
    {reading?.length ? <section aria-label="分词读音">
      <h3>分词读音</h3><div className="wl-word-readings">
        {reading.map(([word, sound], index) => <span key={`${word}-${index}`}><b lang="en">{word}</b> /{sound}/</span>)}
      </div>
    </section> : null}
    {sense && <section><h3>英文释义 <small lang="en">WordNet</small></h3><p lang="en">{sense[0]}</p></section>}
    {practice ? <section><h3>例句</h3><p lang="en">{practice[0]}</p><p className="wl-context-translation">{practice[1]}</p></section>
      : sense?.[1] ? <section><h3>用例 <small lang="en">WordNet</small></h3><p lang="en">{sense[1]}</p></section> : null}
    {topic && <section>
      <h3>{related?.length ? "同主题词" : "所属主题"}</h3>
      <div className="wl-related-terms"><span>{topic}</span>
        {related?.map(term => <span lang="en" key={term}>{term}</span>)}</div>
    </section>}
  </div>;
}
