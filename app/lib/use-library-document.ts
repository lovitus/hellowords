"use client";

import { useEffect, useState } from "react";
import { sceneDataUrl } from "./scene-repository";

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

export function useLibraryDocument<T>(name: string | null, attempt = 0) {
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
