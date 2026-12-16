// Learning progress, kept in the browser's localStorage. No account, no server.
import { useSyncExternalStore } from "react";

export type SignStats = {
  attempts: number;
  correct: number;
  streak: number; // correct answers in a row
  lastResult: "correct" | "wrong" | null;
  lastSeen: number;
};

export type Progress = {
  signs: Record<string, SignStats>;
  days: string[]; // local dates (YYYY-MM-DD) with any practice
  bestQuiz: Record<string, number>; // theme id -> best score 0..1
};

const KEY = "sign-to-speech:learn:v1";
const EMPTY: Progress = { signs: {}, days: [], bestQuiz: {} };
const MASTERED_STREAK = 3;

let cache: Progress | null = null;
const listeners = new Set<() => void>();

function read(): Progress {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...EMPTY, ...(JSON.parse(raw) as Progress) } : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(p: Progress) {
  cache = p;
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode or full storage: keep it in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function recordResult(key: string, correct: boolean) {
  const p = read();
  const s = p.signs[key] ?? { attempts: 0, correct: 0, streak: 0, lastResult: null, lastSeen: 0 };
  const next: SignStats = {
    attempts: s.attempts + 1,
    correct: s.correct + (correct ? 1 : 0),
    streak: correct ? s.streak + 1 : 0,
    lastResult: correct ? "correct" : "wrong",
    lastSeen: Date.now(),
  };
  const d = today();
  write({ ...p, signs: { ...p.signs, [key]: next }, days: p.days.includes(d) ? p.days : [...p.days, d].slice(-400) });
}

export function recordQuiz(themeId: string, score: number) {
  const p = read();
  if ((p.bestQuiz[themeId] ?? 0) >= score) return;
  write({ ...p, bestQuiz: { ...p.bestQuiz, [themeId]: score } });
}

export function resetProgress() {
  write(EMPTY);
}

export const isMastered = (s?: SignStats) => !!s && s.streak >= MASTERED_STREAK;

// A sign needs review if the last try was wrong, or it is missed more often than not.
export const needsReview = (s?: SignStats) =>
  !!s && !isMastered(s) && (s.lastResult === "wrong" || (s.attempts >= 3 && s.correct / s.attempts < 0.6));

// Days in a row with practice, ending today or yesterday.
export function dayStreak(days: string[]): number {
  const set = new Set(days);
  const d = new Date();
  const fmt = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  if (!set.has(fmt(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(fmt(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
