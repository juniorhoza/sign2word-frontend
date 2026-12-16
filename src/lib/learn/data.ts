// Loads what the Learn section can use: reference media (public/learn/media.json,
// made by scripts/learn/make_learn_media.py) and the labels of the installed models.
import { useEffect, useState } from "react";
import { ASSETS } from "../assets";
import { LETTER_THEMES, wordThemes, type Theme } from "./themes";

export type WordMedia = { clip: string; still: string };
export type LearnData = {
  ready: boolean;
  signMedia: Record<string, string>; // "A" -> url
  wordMedia: Record<string, WordMedia>; // "book" -> urls
  letterLabels: string[]; // labels the letter model can grade
  wordLabels: string[]; // labels the word model can grade ([] = not installed)
  themes: Theme[];
};

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

async function json<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

let loaded: Promise<LearnData> | null = null;

function load(): Promise<LearnData> {
  loaded ??= (async () => {
    const [media, letters, words] = await Promise.all([
      json<{ signs?: Record<string, string>; words?: Record<string, WordMedia> }>(`${base}/learn/media.json`),
      json<string[]>(ASSETS.labels),
      json<string[]>(ASSETS.wordLabels),
    ]);
    const signMedia: Record<string, string> = {};
    for (const [k, v] of Object.entries(media?.signs ?? {})) signMedia[k] = `${base}/learn/${v}`;
    const wordMedia: Record<string, WordMedia> = {};
    for (const [k, v] of Object.entries(media?.words ?? {}))
      wordMedia[k] = { clip: `${base}/learn/${v.clip}`, still: `${base}/learn/${v.still}` };
    const wordLabels = words ?? [];
    // Words you can learn: the model's words, plus any with a reference clip.
    const allWords = [...new Set([...wordLabels, ...Object.keys(wordMedia)])];
    return {
      ready: true,
      signMedia,
      wordMedia,
      letterLabels: letters ?? [],
      wordLabels,
      themes: [...LETTER_THEMES, ...wordThemes(allWords)],
    };
  })();
  return loaded;
}

const EMPTY: LearnData = { ready: false, signMedia: {}, wordMedia: {}, letterLabels: [], wordLabels: [], themes: LETTER_THEMES };

export function useLearnData(): LearnData {
  const [data, setData] = useState<LearnData>(EMPTY);
  useEffect(() => {
    let alive = true;
    load().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);
  return data;
}
