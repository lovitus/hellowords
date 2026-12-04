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

export type WordContexts = Record<string, {
  pictures?: Picture[];
  topic?: string;
  related?: string[];
  reading?: [word: string, phonetic: string][];
  practice?: [en: string, zh: string];
  sense?: [definition: string, usage?: string];
}>;

function ObjectPicture({ photo, detail }: { photo: Picture; detail: boolean }) {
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
    {detail && <span className="wl-object-caption">{photo.caption}<small>{photo.place}</small></span>}
  </span>;
}

export function WordContext({ id, contexts, detail = false }: {
  id: string;
  contexts?: WordContexts | null;
  detail?: boolean;
}) {
  const context = contexts?.[id];
  if (!context) return null;
  const { pictures, reading, sense, practice, topic, related } = context;
  const photos = pictures?.length ? <span className={`wl-object-photos${detail ? " wl-object-photos-large" : ""}`}>
    {pictures.slice(0, 3).map(photo => <ObjectPicture key={`${photo.scene}/${photo.label}`} photo={photo} detail={detail} />)}
  </span> : null;
  if (!detail) return photos;
  return <div className="wl-learning-context">
    {photos}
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
