"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import SignMedia from "./SignMedia";
import { ChevronRight, Search, XMark } from "@/components/ui/icons";
import type { LearnData } from "@/lib/learn/data";
import { displayName, type Theme } from "@/lib/learn/themes";

export type SearchHit = { theme: Theme; matches: string[]; exact: boolean };

// Words are stored lowercase with hyphens ("thank-you"), so the query is shaped the same way.
const norm = (q: string) =>
  q
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function searchSigns(data: LearnData, query: string): SearchHit[] {
  const q = norm(query);
  if (!q) return [];
  const title = query.trim().toLowerCase();
  const hits: SearchHit[] = [];
  for (const theme of data.themes) {
    const matches = theme.signs.filter((s) => {
      const n = s.toLowerCase();
      // Letters and numbers only match exactly; words also match part of the word.
      return theme.kind === "letter" ? n === q : n === q || (q.length >= 2 && n.includes(q));
    });
    const titleHit = q.length >= 2 && theme.title.toLowerCase().includes(title);
    if (matches.length || titleHit) {
      hits.push({ theme, matches, exact: matches.some((m) => m.toLowerCase() === q) });
    }
  }
  return hits.sort((a, b) => Number(b.exact) - Number(a.exact) || b.matches.length - a.matches.length);
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

// Close spellings, for "did you mean" when nothing matches.
function suggestions(data: LearnData, query: string): string[] {
  const q = norm(query);
  if (q.length < 3) return [];
  const max = q.length >= 5 ? 2 : 1;
  const words = new Set(data.themes.filter((t) => t.kind === "word").flatMap((t) => t.signs));
  return [...words]
    .map((w) => ({ w, d: distance(q, w.toLowerCase()) }))
    .filter((x) => x.d <= max)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5)
    .map((x) => x.w);
}

const lessonHref = (theme: Theme, sign?: string) =>
  `/learn/lesson/?t=${encodeURIComponent(theme.id)}${sign ? `&s=${encodeURIComponent(sign)}` : ""}`;

export function SearchBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);

  // "/" jumps to the search field, like on many sites.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="group relative mx-auto w-full max-w-xl">
      <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-3 transition-colors group-focus-within:text-accent" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onChange("")}
        placeholder="Search a word, letter or number"
        aria-label="Search signs"
        autoComplete="off"
        spellCheck={false}
        className="h-13 w-full rounded-full border border-line bg-surface pl-12 pr-12 text-base sm:text-[17px] text-ink shadow-(--shadow-card) outline-none transition-[box-shadow,border-color] duration-300 placeholder:text-ink-3 focus:border-accent focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_18%,transparent)] [&::-webkit-search-cancel-button]:appearance-none"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange("");
            ref.current?.focus();
          }}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 animate-scale-in place-items-center rounded-full bg-fill-strong text-ink-2 transition-colors hover:text-ink"
        >
          <XMark className="size-3.5" strokeWidth={2.5} />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-line px-1.5 text-xs text-ink-3 sm:block">
          /
        </kbd>
      )}
    </div>
  );
}

export function SearchResults({
  data,
  query,
  onPick,
}: {
  data: LearnData;
  query: string;
  onPick: (word: string) => void;
}) {
  const hits = searchSigns(data, query);
  const q = norm(query);

  if (!hits.length) {
    const close = suggestions(data, query);
    return (
      <div className="card mx-auto flex w-full max-w-xl animate-scale-in flex-col items-center gap-3 p-8 text-center sm:p-10">
        <span className="grid size-14 place-items-center rounded-full bg-fill text-ink-3">
          <Search className="size-6" />
        </span>
        <p className="text-xl font-semibold tracking-tight text-ink">
          We don&apos;t have &ldquo;{query.trim()}&rdquo; yet.
        </p>
        <p className="text-[15px] text-ink-2">
          There&apos;s no lesson for that sign. You can still{" "}
          <Link href="/" className="link">
            fingerspell it
          </Link>{" "}
          letter by letter.
        </p>
        {close.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <span className="text-sm text-ink-3">Did you mean</span>
            {close.map((w) => (
              <button key={w} onClick={() => onPick(w)} className="btn btn-secondary btn-sm">
                {displayName(w, "word")}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <section aria-live="polite">
      <p className="mb-5 text-center text-sm text-ink-3">
        {hits.length} lesson{hits.length === 1 ? "" : "s"} found
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {hits.slice(0, 30).map((h, i) => {
          const first = h.matches[0] ?? h.theme.signs[0];
          return (
            <div
              key={h.theme.id}
              className="animate-fade-up"
              style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
            >
              <div className="card flex h-full flex-col gap-4 p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <div className="w-20 shrink-0">
                    <SignMedia sign={first} kind={h.theme.kind} data={data} size="sm" still />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink-3">{h.theme.kind === "letter" ? "Fingerspelling" : "Words"}</p>
                    <h3 className="text-[17px] font-semibold tracking-tight text-ink">{h.theme.title}</h3>
                    <p className="mt-0.5 text-sm text-ink-2">{h.theme.blurb}</p>
                  </div>
                </div>
                {h.matches.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {h.matches.slice(0, 8).map((m) => (
                      <Link
                        key={m}
                        href={lessonHref(h.theme, m)}
                        className="rounded-full bg-accent/10 px-3 py-1 text-sm text-accent-ink transition-colors hover:bg-accent/20"
                      >
                        <Highlight text={displayName(m, h.theme.kind)} q={q} />
                      </Link>
                    ))}
                    {h.matches.length > 8 && (
                      <span className="px-1 py-1 text-sm text-ink-3">+{h.matches.length - 8} more</span>
                    )}
                  </div>
                )}
                <Link
                  href={lessonHref(h.theme, h.matches[0])}
                  className="link mt-auto inline-flex items-center gap-0.5 text-[15px]"
                >
                  Open lesson <ChevronRight className="size-4" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// Bolds the part of the name that matches the search.
function Highlight({ text, q }: { text: string; q: string }) {
  const lower = text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const i = lower.indexOf(q);
  if (i < 0 || !q) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <strong className="font-semibold">{text.slice(i, i + q.length)}</strong>
      {text.slice(i + q.length)}
    </>
  );
}
