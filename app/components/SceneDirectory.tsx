"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { SceneManifest, SceneManifestEntry } from "../lib/scene-repository";
import "./scene-directory.css";

interface SceneDirectoryProps {
  manifest: SceneManifest;
  path: readonly SceneManifestEntry[];
  onDismiss: () => void;
  onSelect: (id: string, source: "pointer" | "keyboard") => void;
}

export function SceneDirectory({ manifest, path, onDismiss, onSelect }: SceneDirectoryProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(() => new Set(path.map(entry => entry.id)));
  const current = path.at(-1)?.id;
  const { children, ancestors } = useMemo(() => {
    const children = new Map<string | null, SceneManifestEntry[]>();
    const ancestors = new Map<string, string | null>();
    for (const entry of manifest.scenes) {
      const siblings = children.get(entry.parentId) ?? [];
      siblings.push(entry);
      children.set(entry.parentId, siblings);
      ancestors.set(entry.id, entry.parentId);
    }
    return { children, ancestors };
  }, [manifest]);
  const filter = query.trim().toLocaleLowerCase();
  const visible = useMemo(() => {
    if (!filter) return null;
    const found = new Set<string>();
    for (const entry of manifest.scenes) {
      if (!`${entry.title} ${entry.translation ?? ""}`.toLocaleLowerCase().includes(filter)) continue;
      let id: string | null = entry.id;
      while (id && !found.has(id)) {
        found.add(id);
        id = ancestors.get(id) ?? null;
      }
    }
    return found;
  }, [ancestors, filter, manifest]);

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.querySelector('[aria-current="location"]')?.scrollIntoView({ block: "nearest" });
    return () => element?.close();
  }, []);

  function renderBranch(entry: SceneManifestEntry) {
    const branches = children.get(entry.id) ?? [];
    const open = visible !== null || expanded.has(entry.id);
    return (
      <li key={entry.id} className="directory-node">
        <div className="directory-row" data-current={entry.id === current || undefined}>
          {branches.length ? (
            <button
              type="button"
              className="directory-branch"
              aria-expanded={open}
              aria-label={`${open ? "收起" : "展开"}${entry.translation ?? entry.title}`}
              disabled={visible !== null}
              onClick={() => setExpanded(previous => {
                const next = new Set(previous);
                if (next.has(entry.id)) next.delete(entry.id);
                else next.add(entry.id);
                return next;
              })}
            >
              <span aria-hidden="true">{open ? "−" : "+"}</span>
            </button>
          ) : <span className="directory-leaf" aria-hidden="true" />}
          <button type="button" className="directory-target" data-scene-target={entry.id}
            aria-current={entry.id === current ? "location" : undefined}
            onClick={event => onSelect(entry.id, event.detail === 0 ? "keyboard" : "pointer")}>
            <strong>{entry.translation ?? entry.title}</strong>
            {entry.translation && <span lang="en">{entry.title}</span>}
            {entry.id === current && <small>当前</small>}
          </button>
        </div>
        {open && branches.length > 0 && (
          <ul>{branches.filter(child => !visible || visible.has(child.id)).map(renderBranch)}</ul>
        )}
      </li>
    );
  }

  return (
    <dialog ref={dialog} className="scene-directory" aria-labelledby="scene-directory-title"
      onCancel={onDismiss} onClick={event => {
        if (event.target === dialog.current) {
          const rect = dialog.current.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right ||
              event.clientY < rect.top || event.clientY > rect.bottom) onDismiss();
        }
      }}>
      <header>
        <h2 id="scene-directory-title">场景结构图</h2>
        <span>{manifest.scenes.length} 个场景</span>
        <button type="button" aria-label="关闭场景结构图" onClick={onDismiss}>×</button>
      </header>
      <label className="directory-search">
        <span aria-hidden="true">⌕</span>
        <input type="search" aria-label="搜索场景" placeholder="搜索中文或英文场景名"
          value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <nav aria-label="场景层级" className="directory-tree">
        {visible?.size === 0 ? <p>没有找到“{query.trim()}”对应的场景。</p> : (
          <ul>{(children.get(null) ?? []).filter(root => !visible || visible.has(root.id)).map(renderBranch)}</ul>
        )}
      </nav>
    </dialog>
  );
}
