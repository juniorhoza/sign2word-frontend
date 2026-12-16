import type { LearnData } from "./data";
import { needsReview, type Progress } from "./progress";
import { signKey, type Theme } from "./themes";

// "Review" lessons: every sign you've been missing, letters and words kept apart.
export function reviewThemes(data: LearnData, progress: Progress): Theme[] {
  const letters = new Set<string>();
  const words = new Set<string>();
  for (const t of data.themes) {
    for (const s of t.signs) {
      if (needsReview(progress.signs[signKey(t.kind, s)])) (t.kind === "letter" ? letters : words).add(s);
    }
  }
  const out: Theme[] = [];
  if (letters.size)
    out.push({ id: "review-letters", title: "Review: letters and numbers", blurb: "Signs you've been missing.", kind: "letter", signs: [...letters] });
  if (words.size)
    out.push({ id: "review-words", title: "Review: words", blurb: "Words you've been missing.", kind: "word", signs: [...words] });
  return out;
}
