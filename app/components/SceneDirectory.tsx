"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { sceneDataUrl, type SceneManifest, type SceneManifestEntry } from "../lib/scene-repository";
import "./scene-directory.css";

interface SceneDirectoryProps {
  manifest: SceneManifest;
  path: readonly SceneManifestEntry[];
  onDismiss: () => void;
  onSelect: (id: string, source: "pointer" | "keyboard") => void;
}

// These major destinations sit several levels below City street in the exploration map.
const cityDestinations = new Set(["hospital", "airport", "office-building", "hotel-exterior", "science-museum"]);

function directorySections(manifest: SceneManifest) {
  const byId = new Map(manifest.scenes.map(scene => [scene.id, scene]));
  const sections = new Map<string, SceneManifestEntry[]>();
  for (const entry of manifest.scenes) {
    let branch = entry;
    while (branch.parentId && branch.parentId !== manifest.rootSceneId && !cityDestinations.has(branch.id)) {
      const parent = byId.get(branch.parentId);
      if (!parent) break;
      branch = parent;
    }
    // Keep the atlas next to its city connections, with a single, direct link back home.
    const group = branch.id === manifest.rootSceneId ? "city-street" : branch.id;
    const scenes = sections.get(group) ?? [];
    scenes.push(entry);
    sections.set(group, scenes);
  }
  return {
    byId,
    sections: Array.from(sections, ([id, entries]) => ({
      id, entries,
      title: id === "city-street" ? "街区与交通" : byId.get(id)?.translation ?? byId.get(id)?.title ?? id,
    })),
  };
}

export function SceneDirectory({ manifest, path, onDismiss, onSelect }: SceneDirectoryProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const gallery = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const current = path.at(-1)?.id;
  const { byId, sections } = useMemo(() => directorySections(manifest), [manifest]);
  const scenePath = (entry: SceneManifestEntry): string => {
    const parts: string[] = [];
    const seen = new Set<string>();
    let currentEntry: SceneManifestEntry | undefined = entry.parentId
      ? byId.get(entry.parentId)
      : undefined;
    while (currentEntry && !seen.has(currentEntry.id)) {
      seen.add(currentEntry.id);
      parts.unshift(currentEntry.translation ?? currentEntry.title);
      currentEntry = currentEntry.parentId ? byId.get(currentEntry.parentId) : undefined;
    }
    // Keep the card caption useful at a glance. The immediate parent and its
    // parent identify the branch without repeating the current card title or
    // filling the small caption with the whole route back to the atlas.
    return parts.slice(-2).join(" · ");
  };
  const filter = query.trim().toLocaleLowerCase();
  const matches = sections.map(({ id, title, entries }) => ({
    id, title,
    entries: filter
      ? entries.filter(scene => `${scene.translation ?? ""} ${scene.title} ${scenePath(scene)}`.toLocaleLowerCase().includes(filter))
      : entries,
  })).filter(section => section.entries.length && (filter || !category || section.id === category));
  const matchCount = matches.reduce((total, section) => total + section.entries.length, 0);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.setAttribute("closedby", "any");
    element.showModal();
    return () => element.close();
  }, []);

  useLayoutEffect(() => {
    if (gallery.current) gallery.current.scrollTop = 0;
  }, [category, filter]);

  function chooseCategory(id: string | null) {
    setQuery("");
    setCategory(id);
  }

  return (
    <dialog ref={dialog} className="scene-directory" aria-labelledby="scene-directory-title" onCancel={onDismiss}>
      <header className="directory-header">
        <h2 id="scene-directory-title">浏览场景</h2>
        <span>{manifest.scenes.length} 个场景</span>
        <button className="directory-close" type="button" aria-label="关闭场景目录" onClick={onDismiss}>×</button>
      </header>
      <div className="directory-search">
        <label>
          <span className="directory-search-icon" aria-hidden="true" />
          <input ref={search} type="search" aria-label="搜索场景" placeholder="搜索中文或英文场景名"
            value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {query && <button type="button" aria-label="清除搜索" onClick={() => { setQuery(""); search.current?.focus(); }}>×</button>}
      </div>
      <div className="directory-body">
        <nav className="directory-categories" aria-label="按场景分类">
          <button type="button" aria-pressed={!filter && !category} onClick={() => chooseCategory(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element -- use the same preview as the world map card */}
            <img src={sceneDataUrl(`/scene-previews/${manifest.rootSceneId}.webp`)} alt="" width="192" height="108" />
            <span>全部场景</span>
          </button>
          {sections.map(({ id, title }) => (
            <button type="button" key={id} aria-pressed={!filter && category === id} onClick={() => chooseCategory(id)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- reuse the destination's preview */}
              <img src={sceneDataUrl(`/scene-previews/${id}.webp`)} alt="" width="192" height="108" loading="lazy" />
              <span>{title}</span>
            </button>
          ))}
        </nav>
        <nav ref={gallery} className="directory-gallery" aria-label="场景层级">
          {filter && <p className="directory-matches" role="status">{matchCount ? `${matchCount} 个匹配场景` : `没有找到“${query.trim()}”对应的场景。`}</p>}
          {matches.map(section => (
            <section key={section.id} aria-label={section.title}>
              <h3>{section.title}<span>{section.entries.length}</span></h3>
              <ul>
                {section.entries.map(entry => {
                  const parent = byId.get(entry.parentId ?? "");
                  const hierarchy = scenePath(entry);
                  const isCurrent = entry.id === current;
                  return (
                    <li key={entry.id}>
                      <button type="button" className="directory-card" data-scene-target={entry.id}
                        data-parent-scene-id={entry.parentId ?? undefined}
                        aria-current={isCurrent ? "location" : undefined}
                        aria-label={[entry.translation, entry.title, isCurrent && "当前"].filter(Boolean).join(" ")}
                        onClick={event => onSelect(entry.id, event.detail === 0 ? "keyboard" : "pointer")}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- local build emits one small WebP per scene */}
                        <img src={sceneDataUrl(`/scene-previews/${entry.id}.webp`)} alt="" width="384" height="216" loading="lazy" decoding="async" />
                        {isCurrent && <span className="directory-current">当前位置</span>}
                        <span className="directory-caption">
                          {parent && hierarchy ? <small>{hierarchy}</small> : null}
                          <strong>{entry.translation ?? entry.title}</strong>
                          {entry.translation && <span lang="en">{entry.title}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </div>
    </dialog>
  );
}
