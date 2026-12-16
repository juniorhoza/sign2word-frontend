"use client";

import Link from "next/link";
import { useState } from "react";
import { SearchBar, SearchResults } from "./LearnSearch";
import SignMedia from "./SignMedia";
import Reveal from "@/components/ui/Reveal";
import { ChevronRight, Flame, Repeat, Star } from "@/components/ui/icons";
import { useLearnData } from "@/lib/learn/data";
import { dayStreak, isMastered, resetProgress, useProgress, type Progress } from "@/lib/learn/progress";
import { reviewThemes } from "@/lib/learn/review";
import { signKey, type Theme } from "@/lib/learn/themes";

export default function LearnHub() {
  const data = useLearnData();
  const progress = useProgress();
  const review = reviewThemes(data, progress);
  const all = data.themes.flatMap((t) => t.signs.map((s) => signKey(t.kind, s)));
  const mastered = new Set(all.filter((k) => isMastered(progress.signs[k]))).size;
  const streak = dayStreak(progress.days);
  const letterThemes = data.themes.filter((t) => t.kind === "letter");
  const wordThemes = data.themes.filter((t) => t.kind === "word");
  const hasMedia = Object.keys(data.signMedia).length > 0;
  const toReview = review.reduce((n, t) => n + t.signs.length, 0);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-5 pb-12 sm:gap-20">
      <div className="-mt-4 flex flex-col gap-10 sm:-mt-8">
        <div className="animate-fade-up" style={{ animationDelay: "220ms" }}>
          <SearchBar value={query} onChange={setQuery} />
        </div>
        {searching && <SearchResults data={data} query={query} onPick={setQuery} />}
      </div>

      {!searching && (
        <>
          <section className="grid animate-fade-up grid-cols-3 gap-2.5 sm:gap-4" style={{ animationDelay: "300ms" }}>
            <Stat
              icon={<Flame className="size-5" />}
              tint="text-[#ff9f0a] bg-[#ff9f0a]/12"
              label="Day streak"
              value={String(streak)}
              hint={streak ? "Keep it going tomorrow." : "Practice today to start one."}
            />
            <Stat
              icon={<Star className="size-5" />}
              tint="text-good bg-good/12"
              label="Signs mastered"
              value={
                <>
                  {mastered}
                  <span className="block text-base text-ink-3 sm:inline sm:text-4xl"> / {new Set(all).size}</span>
                </>
              }
              hint="Three right in a row masters a sign."
            />
            <Stat
              icon={<Repeat className="size-5" />}
              tint="text-accent bg-accent/12"
              label="To review"
              value={String(toReview)}
              hint={review.length ? "Signs you've been missing." : "Nothing to review. Nice!"}
            />
          </section>

          {review.length > 0 && (
            <Section title="Review" subtitle="Signs you've missed lately, gathered in one place.">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {review.map((t, i) => (
                  <Reveal key={t.id} delay={(i % 3) * 90}>
                    <ThemeCard theme={t} progress={progress} accent="bad" />
                  </Reveal>
                ))}
              </div>
            </Section>
          )}

          <Section title="Fingerspelling" subtitle="The alphabet and numbers, a handful at a time.">
            {data.ready && !hasMedia && (
              <p className="mb-5 text-sm text-ink-3">
                Reference photos aren&apos;t installed yet, so lessons show written handshape tips. Add them with
                scripts/learn/make_learn_media.py.
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {letterThemes.map((t, i) => (
                <Reveal key={t.id} delay={(i % 4) * 80}>
                  <ThemeCard
                    theme={t}
                    progress={progress}
                    preview={<SignMedia sign={t.signs[0]} kind="letter" data={data} size="sm" />}
                  />
                </Reveal>
              ))}
            </div>
          </Section>

          <Section title="Words" subtitle="Everyday signs, grouped by topic.">
            {data.ready && wordThemes.length === 0 ? (
              <p className="card p-6 text-sm text-ink-2">
                Word lessons appear once the word model (public/word-model) or the WLASL reference clips (public/learn) are
                installed.
              </p>
            ) : (
              <>
                {data.ready && data.wordLabels.length === 0 && (
                  <p className="mb-5 text-sm text-ink-3">
                    The word model isn&apos;t installed yet: watch the clips and take the multiple-choice quiz for now.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {wordThemes.map((t, i) => (
                    <Reveal key={t.id} delay={(i % 3) * 90}>
                      <ThemeCard theme={t} progress={progress} />
                    </Reveal>
                  ))}
                </div>
              </>
            )}
          </Section>
        </>
      )}

      <p className="text-center text-xs text-ink-3">
        Progress is saved in this browser only.{" "}
        <button
          className="link"
          onClick={() => {
            if (window.confirm("Erase all your Learn progress in this browser?")) resetProgress();
          }}
        >
          Reset progress
        </button>
      </p>
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section>
      <Reveal>
        <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h2>
        <p className="mb-6 mt-1 text-[15px] text-ink-2">{subtitle}</p>
      </Reveal>
      {children}
    </section>
  );
}

function ThemeCard({
  theme,
  progress,
  preview,
  accent = "good",
}: {
  theme: Theme;
  progress: Progress;
  preview?: React.ReactNode;
  accent?: "good" | "bad";
}) {
  const done = theme.signs.filter((s) => isMastered(progress.signs[signKey(theme.kind, s)])).length;
  const best = progress.bestQuiz[theme.id];
  const pct = done / theme.signs.length;
  return (
    <Link
      href={`/learn/lesson/?t=${encodeURIComponent(theme.id)}`}
      className="card card-hover group flex h-full flex-col gap-4 p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[17px] font-semibold tracking-tight text-ink">{theme.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{theme.blurb}</p>
        </div>
        {preview ? (
          <div className="w-16 shrink-0 transition-transform duration-500 ease-out-expo group-hover:scale-105">{preview}</div>
        ) : (
          <Ring pct={pct} accent={accent} />
        )}
      </div>
      <p className="truncate text-xs text-ink-3">{theme.signs.join(" · ")}</p>
      <div className="mt-auto flex items-center gap-3 text-xs text-ink-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-fill">
          <div
            className={`h-full rounded-full transition-[width] duration-700 ease-out-expo ${accent === "bad" ? "bg-bad" : "bg-good"}`}
            style={{ width: `${pct * 100}%` }}
          />
        </div>
        <span className="tabular-nums">
          {done}/{theme.signs.length}
          {best !== undefined && <> · best {Math.round(best * 100)}%</>}
        </span>
        <ChevronRight className="size-4 -translate-x-1 opacity-0 transition-all duration-500 ease-out-expo group-hover:translate-x-0 group-hover:opacity-100" />
      </div>
    </Link>
  );
}

function Ring({ pct, accent }: { pct: number; accent: "good" | "bad" }) {
  return (
    <svg viewBox="0 0 36 36" className="size-11 shrink-0 -rotate-90" aria-hidden>
      <circle cx="18" cy="18" r="15" fill="none" stroke="var(--fill-strong)" strokeWidth="3.5" />
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        stroke={accent === "bad" ? "var(--bad)" : "var(--good)"}
        strokeWidth="3.5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray="100"
        strokeDashoffset={100 - pct * 100}
        className="transition-[stroke-dashoffset] duration-700 ease-out-expo"
        style={{ opacity: pct > 0 ? 1 : 0 }}
      />
    </svg>
  );
}

function Stat({
  icon,
  tint,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  tint: string;
  label: string;
  value: React.ReactNode;
  hint: string;
}) {
  return (
    <div className="card min-w-0 p-4 sm:p-6">
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
        <span className={`grid size-8 shrink-0 place-items-center rounded-full sm:size-9 ${tint}`}>{icon}</span>
        <p className="text-xs font-medium leading-tight text-ink-2 sm:text-sm">{label}</p>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-ink tabular-nums sm:mt-4 sm:text-4xl">{value}</p>
      {/* The hint is a nice-to-have; phones keep the row compact without it. */}
      <p className="mt-1 hidden text-sm text-ink-3 sm:block">{hint}</p>
    </div>
  );
}
