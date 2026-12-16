"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SignCoach from "./SignCoach";
import SignMedia from "./SignMedia";
import { Segmented, Spinner, Switch } from "@/components/ui/controls";
import { Check, ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { useLearnData, type LearnData } from "@/lib/learn/data";
import { isMastered, recordQuiz, recordResult, useProgress, type Progress } from "@/lib/learn/progress";
import { LOOK_ALIKES, SIGN_TIPS } from "@/lib/learn/signTips";
import { displayName, signKey, type Theme } from "@/lib/learn/themes";
import { reviewThemes } from "@/lib/learn/review";
import { speak } from "@/lib/speech";

type Tab = "learn" | "practice" | "quiz";

const shuffle = <T,>(a: T[]): T[] => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

// Labels the model should choose between: letters and numbers are kept apart
// (like the Fingerspell page's toggle) so V/2, W/6 and O/0 don't fight.
function candidatesFor(theme: Theme, data: LearnData): string[] {
  if (theme.kind === "word") return data.wordLabels;
  const digits = theme.signs.every((s) => /^\d$/.test(s));
  const letters = theme.signs.every((s) => /^[A-Z]$/.test(s));
  return data.letterLabels.filter((l) => (digits ? /^\d$/.test(l) : letters ? /^[A-Z]$/.test(l) : true));
}

export default function LessonView({ themeId, focus }: { themeId: string; focus?: string }) {
  const data = useLearnData();
  const progress = useProgress();
  const found = useMemo(
    () => [...data.themes, ...reviewThemes(data, progress)].find((t) => t.id === themeId),
    [data, progress, themeId],
  );
  // Keep the lesson's sign list fixed while you work through it (the review list
  // shrinks as you get signs right).
  const [frozen, setFrozen] = useState<Theme | undefined>(undefined);
  if (!frozen && found) setFrozen(found);
  const theme = frozen ?? found;
  const [tab, setTab] = useState<Tab>("learn");
  const [practiceStart, setPracticeStart] = useState<string | null>(null);

  if (!data.ready)
    return (
      <div className="grid flex-1 place-items-center py-32 text-ink-3">
        <Spinner />
      </div>
    );
  if (!theme)
    return (
      <div className="mx-auto flex w-full max-w-xl animate-fade-up flex-col items-center px-5 py-28 text-center">
        <p className="text-2xl font-semibold tracking-tight text-ink">
          {themeId.startsWith("review") ? "Nothing needs review right now." : "That lesson isn't here."}
        </p>
        <Link href="/learn" className="btn btn-primary mt-6">
          Back to Learn
        </Link>
      </div>
    );

  const canGrade = theme.kind === "letter" ? data.letterLabels.length > 0 : data.wordLabels.length > 0;
  const mastered = theme.signs.filter((s) => isMastered(progress.signs[signKey(theme.kind, s)])).length;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-12">
      <header className="flex flex-col items-center pb-10 pt-8 text-center sm:pb-12 sm:pt-12">
        <Link
          href="/learn"
          className="link inline-flex animate-fade-up items-center gap-0.5 self-start text-[15px] sm:self-center"
        >
          <ChevronLeft className="size-4" /> All lessons
        </Link>
        <h1
          className="mt-6 animate-fade-up text-4xl font-semibold tracking-[-0.035em] text-ink sm:text-6xl"
          style={{ animationDelay: "80ms" }}
        >
          {theme.title}
        </h1>
        <p className="mt-3 max-w-xl animate-fade-up text-ink-2 sm:text-lg" style={{ animationDelay: "160ms" }}>
          {theme.blurb}
        </p>
        <p className="mt-3 animate-fade-up text-sm text-ink-3" style={{ animationDelay: "200ms" }}>
          {mastered} of {theme.signs.length} mastered
        </p>
        <div className="mt-7 w-full max-w-xs animate-fade-up" style={{ animationDelay: "260ms" }}>
          <Segmented
            label="Lesson mode"
            value={tab}
            onChange={setTab}
            options={[
              { value: "learn", label: "Learn" },
              { value: "practice", label: "Practice" },
              { value: "quiz", label: "Quiz" },
            ]}
          />
        </div>
      </header>

      <div key={tab} className="animate-fade-up">
        {tab === "learn" && (
          <LearnGrid
            theme={theme}
            data={data}
            progress={progress}
            focus={focus}
            onPractice={(s) => {
              setPracticeStart(s);
              setTab("practice");
            }}
          />
        )}
        {tab === "practice" && (
          <Practice
            key={practiceStart ?? ""}
            theme={theme}
            data={data}
            progress={progress}
            start={practiceStart}
            canGrade={canGrade}
          />
        )}
        {tab === "quiz" && <Quiz theme={theme} data={data} canGrade={canGrade} />}
      </div>
    </div>
  );
}

function LearnGrid({
  theme,
  data,
  progress,
  onPractice,
  focus,
}: {
  theme: Theme;
  data: LearnData;
  progress: Progress;
  onPractice: (sign: string) => void;
  focus?: string;
}) {
  // Bring the searched-for sign into view once the grid is on screen.
  const focusRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => focusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 450);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {theme.signs.map((s, i) => {
        const st = progress.signs[signKey(theme.kind, s)];
        return (
          <div key={s} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
            <button
              ref={s === focus ? focusRef : undefined}
              onClick={() => onPractice(s)}
              className={`card card-hover group relative flex h-full w-full flex-col items-center gap-3 p-3 text-left sm:p-4 ${
                s === focus ? "ring-2 ring-accent" : ""
              }`}
            >
              {s === focus && (
                <span className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 animate-pop rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  You searched
                </span>
              )}
              <SignMedia sign={s} kind={theme.kind} data={data} size="md" still />
              <div className="flex w-full items-center justify-between gap-2 px-1">
                <span className="truncate text-lg font-semibold tracking-tight text-ink">{displayName(s, theme.kind)}</span>
                {isMastered(st) ? (
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-good text-white" title="Mastered">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                ) : st ? (
                  <span className="text-xs tabular-nums text-ink-3">
                    {st.correct}/{st.attempts}
                  </span>
                ) : null}
              </div>
              {theme.kind === "letter" && data.signMedia[s] && (
                <p className="w-full px-1 text-xs leading-relaxed text-ink-2">{SIGN_TIPS[s]}</p>
              )}
              <span className="mt-auto inline-flex w-full items-center gap-0.5 px-1 text-[13px] font-medium text-accent-ink transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100">
                Practice <ChevronRight className="size-3.5" />
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Practice({
  theme,
  data,
  progress,
  start,
  canGrade,
}: {
  theme: Theme;
  data: LearnData;
  progress: Progress;
  start: string | null;
  canGrade: boolean;
}) {
  const gradeable = theme.kind === "letter" ? new Set(data.letterLabels) : new Set(data.wordLabels);
  const [index, setIndex] = useState(() => Math.max(0, start ? theme.signs.indexOf(start) : 0));
  const [passed, setPassed] = useState(false);
  const [showRef, setShowRef] = useState(true);
  const sign = theme.signs[index];
  const candidates = useMemo(() => candidatesFor(theme, data), [theme, data]);

  const next = useCallback(() => {
    setPassed(false);
    // Jump to the next sign that isn't mastered yet, if any.
    for (let k = 1; k <= theme.signs.length; k++) {
      const j = (index + k) % theme.signs.length;
      if (!isMastered(progress.signs[signKey(theme.kind, theme.signs[j])]) || k === theme.signs.length) {
        setIndex(j);
        return;
      }
    }
  }, [index, progress, theme]);

  const onPass = useCallback(() => {
    setPassed(true);
    recordResult(signKey(theme.kind, sign), true);
    speak(theme.kind === "letter" && /[A-Z]/.test(sign) ? sign.toLowerCase() : sign, { interrupt: true });
  }, [sign, theme.kind]);

  const st = progress.signs[signKey(theme.kind, sign)];
  const alikes = theme.kind === "letter" ? LOOK_ALIKES[sign] : undefined;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="card flex flex-col gap-4 p-6">
        <div className="flex items-baseline justify-between">
          <p className="eyebrow">Copy this sign</p>
          <span className="text-xs tabular-nums text-ink-3">
            {index + 1} / {theme.signs.length}
          </span>
        </div>
        <h2 key={sign} className="animate-pop text-6xl font-semibold tracking-tight text-ink sm:text-7xl">
          {displayName(sign, theme.kind)}
        </h2>
        {showRef ? (
          <div key={`ref-${sign}`} className="animate-scale-in">
            <SignMedia sign={sign} kind={theme.kind} data={data} size="lg" />
          </div>
        ) : (
          <button onClick={() => setShowRef(true)} className="link self-start text-sm">
            Show the reference
          </button>
        )}
        {theme.kind === "letter" && <p className="text-[15px] leading-relaxed text-ink-2">{SIGN_TIPS[sign]}</p>}
        {alikes && <p className="text-xs text-ink-3">Easy to mix up with {alikes.join(", ")}. Make the difference clear.</p>}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            onClick={() => {
              setPassed(false);
              setIndex((index - 1 + theme.signs.length) % theme.signs.length);
            }}
            className="btn btn-secondary btn-sm"
            aria-label="Previous sign"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button onClick={next} className={`btn btn-sm ${passed ? "btn-good animate-pop" : "btn-secondary"}`}>
            {passed ? "Next sign" : "Skip"}
            <ChevronRight className="size-4" />
          </button>
          <div className="ml-auto">
            <Switch checked={!showRef} onChange={(v) => setShowRef(!v)} label="Hide reference" />
          </div>
        </div>
        {st && (
          <p className="text-xs text-ink-3">
            You got this {st.correct} of {st.attempts} times{st.streak ? `, ${st.streak} in a row` : ""}.
            {isMastered(st) ? " Mastered!" : ""}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        {canGrade && gradeable.has(sign) ? (
          <>
            <SignCoach kind={theme.kind} target={passed ? null : sign} candidates={candidates} onPass={onPass} />
            {passed && (
              <div className="flex animate-scale-in items-center justify-center gap-2 rounded-2xl bg-good/12 p-4 font-medium text-good">
                <Check className="size-5" strokeWidth={2.5} />
                Nice! That&apos;s {displayName(sign, theme.kind)}.
              </div>
            )}
          </>
        ) : (
          <div className="card p-6 text-sm leading-relaxed text-ink-2">
            {theme.kind === "word"
              ? canGrade
                ? "The word model doesn't know this word, so it can't grade it. Copy the clip and move on when you're happy."
                : "The word model isn't installed yet, so word signs can't be graded. Copy the clip for now; the multiple-choice quiz works without it."
              : "The letter model isn't loaded, so signs can't be graded."}
          </div>
        )}
      </section>
    </div>
  );
}

type Question = { sign: string; type: "pick" | "sign"; choices: string[] };
type Answer = { sign: string; correct: boolean; type: Question["type"] };
type QuizStyle = "mix" | "pick" | "sign";

const QUIZ_LEN = 10;
const SIGN_TIME_MS = { letter: 15000, word: 25000 };
const WORD_TRIES = 3;

function Quiz({ theme, data, canGrade }: { theme: Theme; data: LearnData; canGrade: boolean }) {
  const media = (s: string) => (theme.kind === "letter" ? !!data.signMedia[s] : !!data.wordMedia[s]);
  const gradeable = theme.kind === "letter" ? new Set(data.letterLabels) : new Set(data.wordLabels);
  const canPick = theme.signs.filter(media).length >= 2;
  const canSign = canGrade && theme.signs.some((s) => gradeable.has(s));
  const [style, setStyle] = useState<QuizStyle>(canPick && canSign ? "mix" : canPick ? "pick" : "sign");
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);

  const begin = () => {
    const pool = shuffle(theme.signs);
    const list: Question[] = [];
    for (let i = 0; list.length < Math.min(QUIZ_LEN, Math.max(theme.signs.length, 6)) && i < 60; i++) {
      const sign = pool[i % pool.length];
      const types: Question["type"][] = [];
      if ((style === "mix" || style === "pick") && media(sign)) types.push("pick");
      if ((style === "mix" || style === "sign") && canSign && gradeable.has(sign)) types.push("sign");
      if (!types.length) continue;
      const type = types[Math.floor(Math.random() * types.length)];
      // Wrong choices: look-alikes first (harder), then others from the lesson.
      const others = shuffle(theme.signs.filter((s) => s !== sign && media(s)));
      const alike = (theme.kind === "letter" ? LOOK_ALIKES[sign] ?? [] : []).filter((s) => others.includes(s));
      const wrong = [...new Set([...alike.slice(0, 1), ...others])].slice(0, 3);
      list.push({ sign, type, choices: shuffle([sign, ...wrong]) });
    }
    setAnswers([]);
    setQuestions(list);
  };

  const answer = useCallback(
    (correct: boolean) => {
      if (!questions) return;
      const q = questions[answers.length];
      recordResult(signKey(theme.kind, q.sign), correct);
      const next = [...answers, { sign: q.sign, correct, type: q.type }];
      setAnswers(next);
      if (next.length === questions.length) recordQuiz(theme.id, next.filter((a) => a.correct).length / next.length);
    },
    [answers, questions, theme],
  );

  if (!canPick && !canSign) {
    return (
      <p className="card mx-auto max-w-xl p-6 text-center leading-relaxed text-ink-2">
        A quiz needs reference media (for &ldquo;what is this sign?&rdquo;) or a model that knows these signs (for &ldquo;sign
        this&rdquo;). Neither is installed for this lesson yet.
      </p>
    );
  }

  if (!questions) {
    return (
      <div className="card mx-auto flex max-w-xl flex-col gap-5 p-6 sm:p-8">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Quiz yourself</h2>
          <p className="mt-1 text-[15px] text-ink-2">Choose the kind of questions you want.</p>
        </div>
        <div role="radiogroup" className="flex flex-col gap-2">
          {(
            [
              ["mix", "Mixed", "Both kinds of question.", canPick && canSign],
              ["pick", "What is this sign?", "See a sign, pick its name. No camera needed.", canPick],
              ["sign", "Sign this", "See a name, sign it to the camera.", canSign],
            ] as [QuizStyle, string, string, boolean][]
          ).map(([id, label, hint, ok]) => {
            const on = style === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!ok}
                onClick={() => setStyle(id)}
                className={`flex items-center gap-4 rounded-2xl p-4 text-left ring-1 transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40 ${
                  on ? "bg-accent/8 ring-2 ring-accent" : "ring-line hover:bg-fill"
                }`}
              >
                <span className="flex-1">
                  <span className="block text-[15px] font-semibold text-ink">{label}</span>
                  <span className="block text-sm text-ink-2">{hint}</span>
                </span>
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full transition-all duration-300 ${
                    on ? "scale-100 bg-accent text-white" : "scale-90 ring-1 ring-ink-3/40"
                  }`}
                >
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
        {!canPick && <p className="text-xs text-ink-3">&ldquo;What is this sign?&rdquo; needs the reference pictures or clips.</p>}
        <button onClick={begin} className="btn btn-primary btn-lg self-stretch sm:self-start">
          Start quiz
        </button>
      </div>
    );
  }

  if (answers.length === questions.length) {
    const score = answers.filter((a) => a.correct).length;
    const missed = [...new Set(answers.filter((a) => !a.correct).map((a) => a.sign))];
    return (
      <div className="card mx-auto flex max-w-xl animate-scale-in flex-col items-center gap-4 p-8 text-center sm:p-10">
        <p className="eyebrow">Quiz complete</p>
        <p className="animate-pop text-7xl font-semibold tracking-tight text-ink" style={{ animationDelay: "120ms" }}>
          {score}
          <span className="text-ink-3">/{questions.length}</span>
        </p>
        {missed.length ? (
          <p className="text-ink-2">
            To review: {missed.map((s) => displayName(s, theme.kind)).join(", ")}. They&apos;re on your review list on the Learn page.
          </p>
        ) : (
          <p className="text-ink-2">Perfect score!</p>
        )}
        <button onClick={begin} className="btn btn-primary mt-2">
          Another round
        </button>
      </div>
    );
  }

  const q = questions[answers.length];
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4 text-sm text-ink-2">
        <span className="tabular-nums">
          {answers.length + 1} of {questions.length}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fill">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out-expo"
            style={{ width: `${(answers.length / questions.length) * 100}%` }}
          />
        </div>
        <span className="tabular-nums text-good">{answers.filter((a) => a.correct).length} right</span>
      </div>
      <div key={answers.length} className="animate-fade-up">
        {q.type === "pick" ? (
          <PickQuestion q={q} theme={theme} data={data} onAnswer={answer} />
        ) : (
          <SignQuestion q={q} theme={theme} data={data} onAnswer={answer} />
        )}
      </div>
    </div>
  );
}

function PickQuestion({ q, theme, data, onAnswer }: { q: Question; theme: Theme; data: LearnData; onAnswer: (c: boolean) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <div className="card grid gap-6 p-6 sm:p-8 md:grid-cols-[auto_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-sm">
        <SignMedia sign={q.sign} kind={theme.kind} data={data} size="lg" />
      </div>
      <div className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">What is this sign?</h2>
        <div className="grid grid-cols-2 gap-3">
          {q.choices.map((c) => {
            const state = chosen === null ? "" : c === q.sign ? "right" : c === chosen ? "wrong" : "dim";
            return (
              <button
                key={c}
                disabled={chosen !== null}
                onClick={() => {
                  setChosen(c);
                  if (c === q.sign) speak(theme.kind === "letter" ? c.toLowerCase() : c, { interrupt: true });
                }}
                className={`rounded-2xl px-4 py-5 text-xl font-semibold tracking-tight transition-all duration-300 ${
                  state === "right"
                    ? "animate-pop bg-good text-white"
                    : state === "wrong"
                      ? "bg-bad text-white"
                      : state === "dim"
                        ? "bg-fill text-ink-3 opacity-50"
                        : "bg-fill text-ink hover:bg-fill-strong active:scale-95"
                }`}
              >
                {displayName(c, theme.kind)}
              </button>
            );
          })}
        </div>
        {chosen !== null && (
          <div className="flex animate-fade-up items-center gap-3 pt-1">
            <p className={`font-medium ${chosen === q.sign ? "text-good" : "text-bad"}`}>
              {chosen === q.sign ? "Correct!" : `It's ${displayName(q.sign, theme.kind)}.`}
            </p>
            <button autoFocus onClick={() => onAnswer(chosen === q.sign)} className="btn btn-primary ml-auto">
              Next <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SignQuestion({ q, theme, data, onAnswer }: { q: Question; theme: Theme; data: LearnData; onAnswer: (c: boolean) => void }) {
  const [result, setResult] = useState<"right" | "wrong" | null>(null);
  const [tries, setTries] = useState(0);
  const limit = SIGN_TIME_MS[theme.kind];
  const [left, setLeft] = useState(limit);
  const candidates = useMemo(() => candidatesFor(theme, data), [theme, data]);

  // Countdown. The clock only starts once the camera is running, so loading the
  // models doesn't eat into your time.
  const [cameraOn, setCameraOn] = useState(false);
  useEffect(() => {
    if (result !== null || !cameraOn) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const l = Math.max(0, limit - (Date.now() - t0));
      setLeft(l);
      if (l === 0) setResult("wrong");
    }, 200);
    return () => clearInterval(id);
  }, [result, limit, cameraOn]);

  const onPass = useCallback(() => {
    setResult("right");
    speak(theme.kind === "letter" && /[A-Z]/.test(q.sign) ? q.sign.toLowerCase() : q.sign, { interrupt: true });
  }, [q.sign, theme.kind]);
  const onMiss = useCallback(() => {
    setTries((t) => {
      if (t + 1 >= WORD_TRIES) setResult("wrong");
      return t + 1;
    });
  }, []);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="card flex flex-col gap-4 p-6 sm:p-8">
        <p className="eyebrow">Sign this</p>
        <p className="text-6xl font-semibold tracking-tight text-ink sm:text-7xl">{displayName(q.sign, theme.kind)}</p>
        {result === null ? (
          <>
            <div className="h-1.5 overflow-hidden rounded-full bg-fill">
              <div
                className={`h-full rounded-full transition-[width,background-color] duration-200 ease-linear ${
                  left / limit < 0.3 ? "bg-bad" : "bg-warn"
                }`}
                style={{ width: `${(left / limit) * 100}%` }}
              />
            </div>
            <p className="text-sm tabular-nums text-ink-2">
              {Math.ceil(left / 1000)} s left
              {theme.kind === "word" ? ` · try ${Math.min(tries + 1, WORD_TRIES)} of ${WORD_TRIES}` : ""}
            </p>
            <button onClick={() => setResult("wrong")} className="link self-start text-sm">
              I don&apos;t know, show me
            </button>
          </>
        ) : (
          <div className="flex animate-fade-up flex-col gap-4">
            <p className={`font-medium ${result === "right" ? "text-good" : "text-bad"}`}>
              {result === "right" ? "Correct!" : "Not this time. Here's how it looks:"}
            </p>
            {result === "wrong" && <SignMedia sign={q.sign} kind={theme.kind} data={data} size="md" />}
            <button autoFocus onClick={() => onAnswer(result === "right")} className="btn btn-primary self-start">
              Next <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </section>
      <SignCoach
        kind={theme.kind}
        target={result === null ? q.sign : null}
        candidates={candidates}
        onPass={onPass}
        onMiss={onMiss}
        onRunning={setCameraOn}
      />
    </div>
  );
}
