"use client";

import { useLayoutEffect, useRef, useSyncExternalStore, type FocusEvent, type RefObject } from "react";
import { DESKTOP_SCENE_LABEL_MOUNT_LIMIT, type Label } from "../domain";
import type { LabelSemanticStyle } from "../domain/labelSemanticStyle";

// Detached buttons have no event handlers or references to a viewport. Limit
// reuse to one desktop window even after a long trip through many scenes.
const spareButtons = new WeakMap<Document, Map<string, HTMLButtonElement>>();
const wordOnButton = new WeakMap<HTMLButtonElement, {
  label: Label;
  style?: LabelSemanticStyle;
  category?: string;
  bilingual: boolean;
}>();

function recycle(id: string, button: HTMLButtonElement) {
  const document = button.ownerDocument;
  let spares = spareButtons.get(document);
  if (!spares) {
    spares = new Map();
    spareButtons.set(document, spares);
  }
  spares.set(id, button);
  if (spares.size > DESKTOP_SCENE_LABEL_MOUNT_LIMIT) {
    spares.delete(spares.keys().next().value!);
  }
}

function attribute(button: HTMLButtonElement, name: string, value?: string) {
  if (value === undefined) {
    if (button.hasAttribute(name)) button.removeAttribute(name);
  } else if (button.getAttribute(name) !== value) button.setAttribute(name, value);
}

function wordAttributes(label: Label, style: LabelSemanticStyle | undefined, category: string | undefined, bilingual: boolean) {
  return {
    "data-testid": category ? "atlas-category-word" : "word-label",
    "data-atlas-category-word": category ? "true" : undefined,
    "data-category-id": category,
    "data-label-id": label.id,
    "data-word": label.word,
    "data-lod": String(label.minLevel ?? 0),
    "data-anchor-x": String(label.x),
    "data-anchor-y": String(label.y),
    "data-semantic-group": style?.semanticGroup,
    "data-palette-index": style?.paletteIndex.toString(),
    "aria-label": bilingual ? `${label.word} ${label.translation}` : label.word,
  };
}

interface Props {
  labels: readonly Label[];
  styles: ReadonlyMap<string, LabelSemanticStyle>;
  elementsRef: RefObject<Map<string, HTMLButtonElement>>;
  category?: string;
  bilingual: boolean;
  reset: (button: HTMLButtonElement) => void;
  onMountWords: () => void;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onBlur: (event: FocusEvent<HTMLDivElement>) => void;
}

const subscribeToHydration = () => () => {};
const hydrated = () => true;
const serverRendered = () => false;

export function SceneWordButtons(props: Props) {
  const interactive = useSyncExternalStore(subscribeToHydration, hydrated, serverRendered);
  if (interactive) return <InteractiveWordButtons {...props} />;
  // A directly served scene has a bounded first window. Hydrate that markup
  // before handing it over to the same controller used by client navigation.
  return (
    <div className="word-mirrors" role="presentation">
      {props.labels.map(label => (
        <button key={label.id} type="button" className="word-label" tabIndex={-1} aria-hidden="true"
          {...wordAttributes(label, props.styles.get(label.id), props.category, props.bilingual)}
          data-visible="false" data-interactive="false" data-adaptive="false"
        />
      ))}
    </div>
  );
}

function InteractiveWordButtons({
  labels, styles, elementsRef, category, bilingual, reset, onMountWords, onSelect, onFocus, onBlur,
}: Props) {
  const group = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = group.current!;
    const elements = elementsRef.current;
    return () => {
      host.replaceChildren();
      for (const [id, button] of elements) recycle(id, button);
      elements.clear();
    };
  }, [elementsRef]);

  useLayoutEffect(() => {
    const host = group.current!;
    const elements = elementsRef.current;
    const wanted = new Set(labels.map(label => label.id));
    for (const [id, button] of elements) {
      if (!wanted.has(id)) {
        elements.delete(id);
        button.remove();
        recycle(id, button);
      }
    }
    // A fresh scene can attach its entire ordered window in one DOM call.
    // An update keeps surviving, focused buttons in place.
    const initial: HTMLButtonElement[] | null = elements.size ? null : [];
    let next: HTMLButtonElement | null = null;
    let mounted = false;
    for (let i = labels.length - 1; i >= 0; i--) {
      const label = labels[i];
      let button = elements.get(label.id);
      if (!button) {
        const spares = spareButtons.get(host.ownerDocument);
        const cached = spares?.get(label.id);
        if (cached) {
          button = cached;
          spares?.delete(label.id);
        } else {
          button = host.ownerDocument.createElement("button");
          button.type = "button";
          button.className = "word-label";
        }
        elements.set(label.id, button);
        reset(button);
        mounted = true;
      }
      const style = styles.get(label.id);
      const previous = wordOnButton.get(button);
      if (previous?.label !== label || previous.style !== style
        || previous.category !== category || previous.bilingual !== bilingual) {
        const attributes = wordAttributes(label, style, category, bilingual);
        for (const [name, value] of Object.entries(attributes)) attribute(button, name, value);
        wordOnButton.set(button, { label, style, category, bilingual });
      }
      if (initial) initial[i] = button;
      else if (button.parentNode !== host || button.nextElementSibling !== next) host.insertBefore(button, next);
      next = button;
    }
    if (initial?.length) host.append(...initial);
    if (mounted) onMountWords();
  }, [labels, styles, elementsRef, category, bilingual, reset, onMountWords]);

  return (
    <div ref={group} className="word-mirrors" role="presentation"
      onClick={event => {
        const target = event.target;
        if (!(target instanceof HTMLButtonElement) || !target.dataset.labelId) return;
        event.stopPropagation();
        onSelect(target.dataset.labelId);
      }}
      onFocus={event => {
        const target = event.target;
        if (target instanceof HTMLButtonElement && target.dataset.labelId) onFocus(target.dataset.labelId);
      }}
      onBlur={onBlur}
    />
  );
}
