"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HAND_CONNECTIONS, SignRecognizer } from "@/lib/recognizer";
import { SignStabilizer, type StabilizerSettings } from "@/lib/stabilizer";
import { speak, speechSupported, spokenForm } from "@/lib/speech";
import type { Landmark } from "@/lib/normalize";
import { POSE_CONNECTIONS, WordModelMissingError, WordRecognizer } from "@/lib/wordRecognizer";
import { WordSegmenter } from "@/lib/wordSegmenter";
import { HAND_BASE, HAND_DIM } from "@/lib/wordFeatures";
import { Disclosure, Segmented, Slider, Spinner } from "@/components/ui/controls";
import { Camera, Check, Copy, Delete, Sliders, Space, Speaker, Trash } from "@/components/ui/icons";

export type Mode = "spell" | "words";
type SignSet = "letters" | "numbers" | "both";
type AutoSpeak = "words" | "signs" | "off";
type Status = "idle" | "loading" | "running" | "error";
type Guess = { label: string; confidence: number };
type WordSettings = { minConfidence: number; endPauseMs: number; quickConfidence: number };

const HAND_COLORS = { left: "#f0abfc", right: "#7dd3fc" };
const LIVE_GUESS_MS = 150; // how often words mode re-guesses the sign in progress
const QUICK_STREAK = 3; // live guesses in a row, above quickConfidence, to accept a word early

function rank(probs: number[], labels: string[], n = 3): Guess[] {
  return probs
    .map((confidence, i) => ({ label: labels[i], confidence }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, n);
}

const noopSubscribe = () => () => {};
const isDigit = (l: string) => /^\d$/.test(l);

// Zero out the signs that are not in the chosen set and rescale the rest to sum to 1.
// Letters-only or numbers-only removes the worst look-alikes (V/2, W/6, O/0).
function maskProbs(probs: number[], labels: string[], set: SignSet): number[] {
  if (set === "both") return probs;
  const keep = labels.map((l) => (set === "numbers" ? isDigit(l) : !isDigit(l)));
  const masked = probs.map((p, i) => (keep[i] ? p : 0));
  const sum = masked.reduce((a, b) => a + b, 0) || 1;
  return masked.map((p) => p / sum);
}

export default function SignToSpeech({ mode = "spell" }: { mode?: Mode }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const recognizerRef = useRef<SignRecognizer | null>(null);
  const stabilizerRef = useRef<SignStabilizer | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const wordRecognizerRef = useRef<WordRecognizer | null>(null);
  const segmenterRef = useRef<WordSegmenter | null>(null);
  const wordLoadingRef = useRef(false);
  const lastLiveGuessRef = useRef(0);
  const streakRef = useRef({ label: "", n: 0 }); // same confident live guess, how many times running
  const fpsRef = useRef({ count: 0, since: 0 });

  const [status, setStatus] = useState<Status>("idle");
  const [statusMsg, setStatusMsg] = useState("");
  const [handVisible, setHandVisible] = useState(false);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState("");

  const [handsSeen, setHandsSeen] = useState({ left: false, right: false }); // words mode, the signer's own left/right
  const [wordMsg, setWordMsg] = useState(""); // loading / error text for words mode
  const [wordLabels, setWordLabels] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [lastWord, setLastWord] = useState<Guess | null>(null);
  const [wordSettings, setWordSettings] = useState<WordSettings>({
    minConfidence: 0.5,
    endPauseMs: 350,
    quickConfidence: 0.8,
  });
  const [fps, setFps] = useState(0);
  // True while the guesses on screen are the ones for the word just added, so another
  // guess can replace it.
  const [correctable, setCorrectable] = useState(false);
  const [signSet, setSignSet] = useState<SignSet>("letters");
  const [autoSpeak, setAutoSpeak] = useState<AutoSpeak>("words");
  const [settings, setSettings] = useState<StabilizerSettings>({
    holdMs: 800,
    minConfidence: 0.6,
    spaceMs: 1500,
  });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const [rate, setRate] = useState(1);
  const canSpeak = useSyncExternalStore(noopSubscribe, speechSupported, () => true);

  // Settings live in refs too, so the frame loop always sees the latest values.
  const live = useRef({ mode, signSet, autoSpeak, voiceURI, rate, wordSettings });
  useEffect(() => {
    live.current = { mode, signSet, autoSpeak, voiceURI, rate, wordSettings };
  }, [mode, signSet, autoSpeak, voiceURI, rate, wordSettings]);
  useEffect(() => {
    if (segmenterRef.current) segmenterRef.current.settings = { endPauseMs: wordSettings.endPauseMs };
  }, [wordSettings]);
  useEffect(() => {
    if (stabilizerRef.current) stabilizerRef.current.settings = settings;
  }, [settings]);
  useEffect(() => {
    stabilizerRef.current?.reset();
  }, [signSet]);

  useEffect(() => {
    if (!speechSupported()) return;
    const load = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      setVoiceURI(
        (cur) =>
          cur ||
          list.find((v) => v.default && v.lang.startsWith("en"))?.voiceURI ||
          list.find((v) => v.lang.startsWith("en"))?.voiceURI ||
          "",
      );
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const say = useCallback((t: string, interrupt = false) => {
    speak(t, { voiceURI: live.current.voiceURI, rate: live.current.rate, interrupt });
  }, []);

  const drawFrame = useCallback((hands: Landmark[][], pose: Landmark[] | null = null) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const w = canvas.width;
    const h = canvas.height;
    ctx.lineWidth = Math.max(2, w / 320);
    if (pose) {
      ctx.strokeStyle = "rgba(253, 224, 71, 0.75)";
      ctx.beginPath();
      for (const [a, b] of POSE_CONNECTIONS) {
        ctx.moveTo(pose[a].x * w, pose[a].y * h);
        ctx.lineTo(pose[b].x * w, pose[b].y * h);
      }
      ctx.stroke();
    }
    for (const landmarks of hands) {
      // With a body in view, colour each hand by side: the signer's left fuchsia, right sky blue.
      let color = HAND_COLORS.right;
      if (pose) {
        const d = (k: number) => Math.hypot(landmarks[0].x - pose[k].x, landmarks[0].y - pose[k].y);
        color = d(15) <= d(16) ? HAND_COLORS.left : HAND_COLORS.right;
      }
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h);
        ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h);
      }
      ctx.stroke();
      ctx.fillStyle = pose ? color : "#f0abfc";
      for (const p of landmarks) {
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, Math.max(3, w / 220), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, []);

  // The transcript is mirrored in a ref so the frame loop can read it without
  // side effects inside state updaters.
  const textRef = useRef("");
  const updateText = useCallback((fn: (t: string) => string) => {
    textRef.current = fn(textRef.current);
    setText(textRef.current);
  }, []);

  const handleSign = useCallback(
    (label: string) => {
      updateText((t) => t + label);
      if (live.current.autoSpeak === "signs") say(spokenForm(label));
    },
    [say, updateText],
  );

  const handleSpace = useCallback(() => {
    const t = textRef.current;
    if (!t || t.endsWith(" ")) return;
    const word = t.split(" ").pop() ?? "";
    if (live.current.autoSpeak === "words") say(word.toLowerCase());
    updateText((cur) => cur + " ");
  }, [say, updateText]);

  const handleWord = useCallback(
    (word: Guess) => {
      setLastWord(word);
      updateText((t) => (t && !t.endsWith(" ") ? t + " " : t) + word.label + " ");
      if (live.current.autoSpeak !== "off") say(word.label);
      setCorrectable(true);
    },
    [say, updateText],
  );

  // Swap the last word in the transcript for another guess, and say the new one.
  const correctLastWord = useCallback(
    (guess: Guess) => {
      setLastWord(guess);
      updateText((t) => t.trimEnd().replace(/\S+$/, guess.label) + " ");
      say(guess.label, true);
    },
    [say, updateText],
  );

  // Words mode loads its own trackers and model the first time it is used.
  const ensureWordRecognizer = useCallback(async () => {
    if (wordRecognizerRef.current || wordLoadingRef.current) return;
    wordLoadingRef.current = true;
    setWordMsg("Loading word model…");
    try {
      const r = await WordRecognizer.load(setWordMsg);
      wordRecognizerRef.current = r;
      segmenterRef.current = new WordSegmenter({ endPauseMs: live.current.wordSettings.endPauseMs });
      setWordLabels(r.labels);
      setWordMsg("");
    } catch (err) {
      setWordMsg(
        err instanceof WordModelMissingError
          ? err.message
          : `Couldn't load words mode: ${(err as Error).message || "unknown error"}`,
      );
    } finally {
      wordLoadingRef.current = false;
    }
  }, []);

  const wordTick = useCallback(
    (video: HTMLVideoElement, now: number) => {
      const r = wordRecognizerRef.current;
      const seg = segmenterRef.current;
      if (!r || !seg) {
        drawFrame([]);
        void ensureWordRecognizer();
        return;
      }
      const fc = fpsRef.current;
      fc.count++;
      if (now - fc.since >= 1000) {
        if (fc.since) setFps(Math.round((fc.count * 1000) / (now - fc.since)));
        fc.count = 0;
        fc.since = now;
      }
      const frame = r.detect(video, now);
      drawFrame(frame.hands, frame.pose);
      const out = seg.update(frame.features, now);
      setHandVisible(out.handsVisible);
      // Hand slot A sits nearest the body's left wrist (pose 15), slot B the right one.
      const left = frame.features[HAND_BASE] === 1;
      const right = frame.features[HAND_BASE + HAND_DIM] === 1;
      setHandsSeen((h) => (h.left === left && h.right === right ? h : { left, right }));
      setRecording(out.recording);
      setProgress(out.recording ? 1 : 0);
      const { minConfidence, quickConfidence } = live.current.wordSettings;
      if (!out.recording) streakRef.current = { label: "", n: 0 };
      if (out.segment) {
        // A finished sign: read it a few ways (trimmed start/end) and average.
        const ranked = rank(r.predict(out.segment, 4), r.labels);
        setGuesses(ranked);
        if (ranked[0].confidence >= minConfidence) handleWord(ranked[0]);
        else setCorrectable(false);
      } else if (
        out.recording &&
        !seg.isConsumed &&
        out.frames.length >= 4 &&
        out.durationMs >= 300 &&
        now - lastLiveGuessRef.current > LIVE_GUESS_MS
      ) {
        lastLiveGuessRef.current = now;
        const ranked = rank(r.predict(out.frames), r.labels);
        setGuesses(ranked);
        setCorrectable(false);
        // Quick accept: the same sure guess several times in a row takes the word now,
        // without waiting for the pause. 100% means off.
        const best = ranked[0];
        const st = streakRef.current;
        if (quickConfidence < 1 && best.confidence >= quickConfidence) {
          streakRef.current = st.label === best.label ? { label: best.label, n: st.n + 1 } : { label: best.label, n: 1 };
        } else {
          streakRef.current = { label: "", n: 0 };
        }
        if (streakRef.current.n >= QUICK_STREAK) {
          streakRef.current = { label: "", n: 0 };
          seg.consume();
          handleWord(best);
        }
      }
    },
    [drawFrame, ensureWordRecognizer, handleWord],
  );

  const loop = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    let lastVideoTime = -1;

    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      const now = performance.now();
      if (live.current.mode === "words") {
        wordTick(video, now);
        return;
      }
      const recognizer = recognizerRef.current;
      const stabilizer = stabilizerRef.current;
      if (!recognizer || !stabilizer) return;
      const { landmarks, probs } = recognizer.detect(video, now);
      drawFrame(landmarks ? [landmarks] : []);
      const masked = probs ? maskProbs(probs, recognizer.labels, live.current.signSet) : null;
      const { event, state } = stabilizer.update(masked, now);

      setHandVisible(!!landmarks);
      setProgress(state.progress);
      if (state.smoothed) {
        const ranked = state.smoothed
          .map((confidence, i) => ({ label: recognizer.labels[i], confidence }))
          .sort((a, b) => b.confidence - a.confidence)
          .slice(0, 3);
        setGuesses(ranked);
      } else {
        setGuesses([]);
      }
      if (event?.type === "sign") handleSign(event.label);
      if (event?.type === "space") handleSpace();
    };
    tick();
  }, [drawFrame, handleSign, handleSpace, wordTick]);

  const start = useCallback(async () => {
    setStatus("loading");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser can't open the camera here. Use Chrome, Edge or Safari over https or localhost.");
      }
      setStatusMsg("Asking for camera access…");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();

      if (mode === "words") {
        await ensureWordRecognizer(); // a missing model shows a note over the camera instead of failing
      } else {
        if (!recognizerRef.current) recognizerRef.current = await SignRecognizer.load(setStatusMsg);
        stabilizerRef.current = new SignStabilizer(recognizerRef.current.labels, settings);
      }
      // Unlock speech on browsers that need a user gesture first (Safari, iOS).
      if (speechSupported()) window.speechSynthesis.resume();
      setStatus("running");
      setStatusMsg("");
      loop();
    } catch (err) {
      const e = err as Error;
      const msg =
        e.name === "NotAllowedError"
          ? "Camera access was blocked. Allow the camera in your browser's address bar and try again."
          : e.name === "NotFoundError"
            ? "No camera was found on this device."
            : e.message || "Something went wrong while starting.";
      setStatus("error");
      setStatusMsg(msg);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    }
  }, [loop, settings, mode, ensureWordRecognizer]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    drawFrame([]);
    segmenterRef.current?.reset();
    setRecording(false);
    setHandsSeen({ left: false, right: false });
    setGuesses([]);
    setProgress(0);
    setHandVisible(false);
    setFps(0);
    fpsRef.current = { count: 0, since: 0 };
    streakRef.current = { label: "", n: 0 };
    setStatus("idle");
  }, [drawFrame]);

  useEffect(
    () => () => {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recognizerRef.current?.close();
      wordRecognizerRef.current?.close();
    },
    [],
  );

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const top = guesses[0];
  const words = mode === "words";
  const confident = top && top.confidence >= (words ? wordSettings.minConfidence : settings.minConfidence);
  const canCorrect = words && !recording && !!lastWord && correctable;

  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(text.trim()).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5 px-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      {/* Camera */}
      <section className="flex min-w-0 flex-col gap-5">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-black shadow-(--shadow-lift) ring-1 ring-line sm:aspect-video">
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover" />

          {status !== "running" && (
            <div className="absolute inset-0 flex animate-fade-in flex-col items-center justify-center gap-5 bg-[radial-gradient(120%_90%_at_50%_0%,#2c2c2e_0%,#000_70%)] p-6 text-center text-white">
              {status === "loading" ? (
                <>
                  <Spinner className="size-9 text-white" />
                  <p className="text-sm text-white/70">{statusMsg}</p>
                </>
              ) : (
                <>
                  <span className="grid size-16 animate-scale-in place-items-center rounded-full bg-white/10 ring-1 ring-white/15">
                    <Camera className="size-7" />
                  </span>
                  <div className="animate-fade-up" style={{ animationDelay: "80ms" }}>
                    <p className="text-xl font-semibold tracking-tight sm:text-2xl">
                      {status === "error" ? "Couldn't start the camera" : "Ready when you are"}
                    </p>
                    <p className="mx-auto mt-2 max-w-sm text-sm text-white/60 sm:text-[15px]">
                      {status === "error"
                        ? statusMsg
                        : words
                          ? "Turn on your camera and sign ASL words with one or both hands. Video stays on your device."
                          : "Turn on your camera and fingerspell ASL letters or numbers. Video stays on your device."}
                    </p>
                  </div>
                  <button
                    onClick={start}
                    className="btn btn-primary animate-fade-up"
                    style={{ animationDelay: "160ms" }}
                  >
                    {status === "error" ? "Try again" : "Start camera"}
                  </button>
                </>
              )}
            </div>
          )}

          {status === "running" && (
            <>
              {words ? (
                <div className="absolute left-3 top-3 flex animate-fade-in flex-wrap items-center gap-2 text-[13px] font-medium sm:left-4 sm:top-4">
                  {(["left", "right"] as const).map((side) => (
                    <span
                      key={side}
                      className={`glass flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-opacity duration-300 ${
                        handsSeen[side] ? "" : "opacity-60"
                      }`}
                    >
                      <span
                        className="size-2 rounded-full transition-colors duration-300"
                        style={{ background: handsSeen[side] ? HAND_COLORS[side] : "rgb(255 255 255 / 0.35)" }}
                      />
                      {side === "left" ? "Left hand" : "Right hand"}
                    </span>
                  ))}
                  {recording && (
                    <span className="flex animate-scale-in items-center gap-1.5 rounded-full bg-[#ff3b30]/90 px-3 py-1.5 text-white">
                      <span className="size-2 animate-pulse rounded-full bg-white" />
                      Signing
                    </span>
                  )}
                </div>
              ) : (
                <div className="glass absolute left-3 top-3 flex animate-fade-in items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium sm:left-4 sm:top-4">
                  <span
                    className={`size-2 rounded-full transition-colors duration-300 ${handVisible ? "bg-[#30d158]" : "bg-white/35"}`}
                  />
                  {handVisible ? "Hand found" : "Show one hand"}
                </div>
              )}
              {words && wordMsg && (
                <div className="glass absolute inset-x-3 top-14 animate-scale-in rounded-2xl p-4 text-sm sm:inset-x-4 sm:top-16">
                  {wordMsg}
                </div>
              )}
              <button
                onClick={stop}
                className="glass absolute right-3 top-3 animate-fade-in rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors hover:bg-black/60 active:scale-95 sm:right-4 sm:top-4"
              >
                Stop
              </button>
              {words && fps > 0 && (
                <span
                  className={`glass absolute bottom-3 left-3 animate-fade-in rounded-full px-3 py-1.5 text-[13px] font-medium tabular-nums sm:bottom-4 sm:left-4 ${
                    fps < 12 ? "text-[#ff9f0a]" : ""
                  }`}
                  title={fps < 12 ? "Low frame rate: recognition may be less accurate. More light can help." : undefined}
                >
                  {fps} fps
                </span>
              )}
              {words ? (
                <div
                  className={`absolute bottom-3 right-3 flex min-w-24 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-white transition-colors duration-300 sm:bottom-4 sm:right-4 ${
                    recording ? "bg-[#ff3b30]/90" : "glass"
                  }`}
                  aria-live="polite"
                >
                  <span
                    key={recording ? (top?.label ?? "…") : (lastWord?.label ?? "–")}
                    className={`animate-pop text-2xl font-semibold tracking-tight ${recording || lastWord ? "" : "text-white/40"}`}
                  >
                    {recording ? (top?.label ?? "…") : (lastWord?.label ?? "–")}
                  </span>
                </div>
              ) : (
                <div className="absolute bottom-3 right-3 size-24 sm:bottom-4 sm:right-4 sm:size-28" aria-live="polite">
                  <div className="glass absolute inset-0 rounded-full" />
                  <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
                    <circle cx="50" cy="50" r="45" fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="6" />
                    <circle
                      cx="50"
                      cy="50"
                      r="45"
                      fill="none"
                      stroke="#0a84ff"
                      strokeWidth="6"
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray="100"
                      strokeDashoffset={100 - progress * 100}
                      className="transition-[stroke-dashoffset,opacity] duration-150"
                      style={{ opacity: progress > 0 ? 1 : 0 }}
                    />
                  </svg>
                  <span
                    key={top?.label ?? "none"}
                    className={`absolute inset-0 grid animate-pop place-items-center text-4xl font-semibold tracking-tight transition-colors duration-200 sm:text-5xl ${
                      confident ? "text-white" : "text-white/35"
                    }`}
                  >
                    {top ? top.label : "–"}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Transcript */}
        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="label">Transcript</h2>
            <span className="text-xs tabular-nums text-ink-3">
              {wordCount ? `${wordCount} word${wordCount === 1 ? "" : "s"}` : ""}
            </span>
          </div>
          <p className="mt-3 min-h-18 break-words text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {text || (
              <span className="text-xl font-normal tracking-normal text-ink-3 sm:text-2xl">
                {words ? "Words you sign will appear here." : "Signs you hold will appear here."}
              </span>
            )}
            {status === "running" && (
              <span className="ml-1 inline-block h-[0.9em] w-[3px] animate-pulse rounded-full bg-accent align-[-0.1em]" />
            )}
          </p>
          <div className="mt-5 flex flex-wrap gap-1.5 sm:gap-2">
            <button onClick={() => say(text.toLowerCase(), true)} disabled={!text.trim() || !canSpeak} className="btn btn-primary max-sm:px-4">
              <Speaker className="size-4.5" />
              Speak
            </button>
            <button
              onClick={() => updateText((t) => (t && !t.endsWith(" ") ? t + " " : t))}
              className="btn btn-secondary max-sm:w-11 max-sm:px-0"
              aria-label="Add a space"
            >
              <Space className="size-4.5" />
              <span className="hidden sm:inline">Space</span>
            </button>
            <button
              onClick={() => updateText((t) => (words ? t.trimEnd().replace(/\S+$/, "") : t.slice(0, -1)))}
              disabled={!text}
              className="btn btn-secondary max-sm:w-11 max-sm:px-0"
              aria-label={words ? "Delete last word" : "Delete last sign"}
            >
              <Delete className="size-4.5" />
              <span className="hidden sm:inline">{words ? "Delete word" : "Delete"}</span>
            </button>
            <button onClick={copy} disabled={!text.trim()} className="btn btn-secondary max-sm:w-11 max-sm:px-0" aria-label="Copy transcript">
              {copied ? <Check className="size-4.5 text-good" /> : <Copy className="size-4.5" />}
              <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              onClick={() => updateText(() => "")}
              disabled={!text}
              className="btn btn-secondary ml-auto max-sm:w-11 max-sm:px-0"
              aria-label="Clear transcript"
            >
              <Trash className="size-4.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          </div>
          {!canSpeak && (
            <p className="mt-4 text-sm text-warn">This browser has no text-to-speech, so the transcript can&apos;t be read aloud.</p>
          )}
        </div>
      </section>

      {/* Side panel */}
      <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-20 lg:self-start">
        <div className="card p-5 sm:p-6">
          <h2 className="label mb-4">Live guess</h2>
          {guesses.length ? (
            <ul className="space-y-3">
              {guesses.map((g, i) => (
                <li key={i} className="flex items-center gap-3">
                  {canCorrect && i > 0 ? (
                    <button
                      onClick={() => correctLastWord(g)}
                      title={`Change the last word to “${g.label}”`}
                      className="w-24 truncate text-left text-[15px] font-semibold text-ink-2 underline decoration-ink-3 decoration-dotted underline-offset-4 transition-colors hover:text-accent-ink hover:decoration-accent"
                    >
                      {g.label}
                    </button>
                  ) : (
                    <span
                      className={`${words ? "w-24 truncate text-[15px]" : "w-8 text-center text-xl"} font-semibold transition-colors ${
                        i === 0 ? "text-ink" : "text-ink-3"
                      }`}
                    >
                      {g.label}
                    </span>
                  )}
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fill">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ease-out-expo ${
                        i === 0 ? "bg-accent" : "bg-ink-3/40"
                      }`}
                      style={{ width: `${Math.round(g.confidence * 100)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-[13px] tabular-nums text-ink-3">{Math.round(g.confidence * 100)}%</span>
                </li>
              ))}
              {canCorrect && guesses.length > 1 && (
                <li className="animate-fade-in pt-1 text-xs text-ink-3">Wrong word? Tap another guess to fix it.</li>
              )}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">
              {status !== "running"
                ? "Start the camera to see guesses."
                : words
                  ? "Raise your hands and sign a word. Pause or lower your hands to finish it."
                  : "No hand in view."}
            </p>
          )}
        </div>

        {words ? (
          <div className="card p-5 sm:p-6">
            <h2 className="label mb-4">Words it knows</h2>
            {wordLabels.length > 0 ? (
              <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {wordLabels.map((w) => (
                  <span key={w} className="rounded-full bg-fill px-2.5 py-1 text-xs text-ink-2">
                    {w}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-2">The list appears once the word model is loaded.</p>
            )}
            <p className="mt-4 text-xs leading-relaxed text-ink-3">
              Most words use both hands. Keep both hands and your shoulders in view, about an arm&apos;s length from the camera.
            </p>
          </div>
        ) : (
          <div className="card p-5 sm:p-6">
            <h2 className="label mb-4">What are you signing?</h2>
            <Segmented
              label="Signs to recognise"
              value={signSet}
              onChange={setSignSet}
              options={[
                { value: "letters", label: "Letters" },
                { value: "numbers", label: "Numbers" },
                { value: "both", label: "Both" },
              ]}
            />
            <p className="mt-3 text-xs leading-relaxed text-ink-3">
              Picking one set avoids look-alikes such as V and 2, W and 6, O and 0.
            </p>
          </div>
        )}

        <Disclosure title="Speech" icon={<Speaker className="size-4" />}>
          <span className="mb-2 block text-sm text-ink">Speak automatically</span>
          <Segmented
            size="sm"
            label="Speak automatically"
            value={autoSpeak}
            onChange={setAutoSpeak}
            options={[
              { value: "words", label: "Each word" },
              { value: "signs", label: "Each sign" },
              { value: "off", label: "Off" },
            ]}
          />
          {voices.length > 0 && (
            <>
              <label htmlFor={`voice-${mode}`} className="mb-2 mt-5 block text-sm text-ink">
                Voice
              </label>
              <select id={`voice-${mode}`} value={voiceURI} onChange={(e) => setVoiceURI(e.target.value)} className="select">
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </>
          )}
          <div className="mt-5">
            <Slider
              label="Speed"
              value={rate}
              min={0.5}
              max={1.6}
              step={0.1}
              format={(v) => `${v.toFixed(1)}×`}
              onChange={setRate}
            />
          </div>
        </Disclosure>

        <Disclosure title="Recognition" icon={<Sliders className="size-4" />}>
          {words ? (
            <>
              <Slider
                label="Minimum confidence"
                value={wordSettings.minConfidence}
                min={0.2}
                max={0.95}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(minConfidence) => setWordSettings((s) => ({ ...s, minConfidence }))}
              />
              <Slider
                label="Pause to finish a sign"
                value={wordSettings.endPauseMs}
                min={200}
                max={1500}
                step={50}
                format={(v) => `${(v / 1000).toFixed(2)} s`}
                onChange={(endPauseMs) => setWordSettings((s) => ({ ...s, endPauseMs }))}
              />
              <Slider
                label="Accept early when sure"
                value={wordSettings.quickConfidence}
                min={0.5}
                max={1}
                step={0.05}
                format={(v) => (v >= 1 ? "Off" : `${Math.round(v * 100)}%`)}
                onChange={(quickConfidence) => setWordSettings((s) => ({ ...s, quickConfidence }))}
              />
              <p className="mt-2 text-xs leading-relaxed text-ink-3">
                Takes the word before you pause once the guess stays this sure. Lower is faster, higher makes fewer mistakes.
              </p>
            </>
          ) : (
            <>
              <Slider
                label="Hold a sign for"
                value={settings.holdMs}
                min={300}
                max={2000}
                step={100}
                format={(v) => `${(v / 1000).toFixed(1)} s`}
                onChange={(holdMs) => setSettings((s) => ({ ...s, holdMs }))}
              />
              <Slider
                label="Minimum confidence"
                value={settings.minConfidence}
                min={0.3}
                max={0.95}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(minConfidence) => setSettings((s) => ({ ...s, minConfidence }))}
              />
              <Slider
                label="Hand away to end a word"
                value={settings.spaceMs}
                min={600}
                max={4000}
                step={100}
                format={(v) => `${(v / 1000).toFixed(1)} s`}
                onChange={(spaceMs) => setSettings((s) => ({ ...s, spaceMs }))}
              />
            </>
          )}
        </Disclosure>
      </aside>
    </div>
  );
}
