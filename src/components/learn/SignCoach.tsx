"use client";

// The camera half of Learn: watches you sign and grades you against one target sign.
// Letters use the fingerspelling model frame by frame (hold the sign until the bar
// fills); words use the word model on each finished movement, like the Words page.
import { useCallback, useEffect, useRef, useState } from "react";
import { HAND_CONNECTIONS, SignRecognizer } from "@/lib/recognizer";
import { POSE_CONNECTIONS, WordModelMissingError, WordRecognizer } from "@/lib/wordRecognizer";
import { WordSegmenter } from "@/lib/wordSegmenter";
import type { Landmark } from "@/lib/normalize";
import type { SignKind } from "@/lib/learn/themes";
import { Spinner } from "@/components/ui/controls";
import { Camera } from "@/components/ui/icons";

type Status = "idle" | "loading" | "running" | "error";
export type CoachFeedback = { guess: string | null; confidence: number; target: number };

const SMOOTHING = 0.5;
const PASS_CONFIDENCE = 0.55;
const HOLD_MS = 600;
const WORD_PASS_CONFIDENCE = 0.25; // words: the target must be the top guess, at least this sure

// One camera and one set of models for the whole session, shared by every lesson.
let letterModel: Promise<SignRecognizer> | null = null;
let wordModel: Promise<WordRecognizer> | null = null;

export default function SignCoach({
  kind,
  target,
  candidates,
  onPass,
  onMiss,
  compact = false,
  onRunning,
}: {
  kind: SignKind;
  target: string | null; // null pauses grading
  candidates: string[]; // labels the model may answer with (masks look-alikes from other sets)
  onPass: (confidence: number) => void;
  onMiss?: (guess: string) => void;
  compact?: boolean;
  onRunning?: (running: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const letterRef = useRef<SignRecognizer | null>(null);
  const wordRef = useRef<WordRecognizer | null>(null);
  const segRef = useRef<WordSegmenter | null>(null);
  const smoothRef = useRef<number[] | null>(null);
  const holdSinceRef = useRef<number | null>(null);
  const passedRef = useRef(false);

  const [status, setStatus] = useState<Status>("idle");
  const [msg, setMsg] = useState("");
  const [hand, setHand] = useState(false);
  const [recording, setRecording] = useState(false);
  const [feedback, setFeedback] = useState<CoachFeedback>({ guess: null, confidence: 0, target: 0 });
  const [hold, setHold] = useState(0);

  useEffect(() => {
    onRunning?.(status === "running");
  }, [status, onRunning]);

  const live = useRef({ target, candidates, onPass, onMiss, kind });
  useEffect(() => {
    live.current = { target, candidates, onPass, onMiss, kind };
  }, [target, candidates, onPass, onMiss, kind]);

  // A new target starts fresh.
  const [shownTarget, setShownTarget] = useState(target);
  if (shownTarget !== target) {
    setShownTarget(target);
    setFeedback({ guess: null, confidence: 0, target: 0 });
    setHold(0);
  }
  useEffect(() => {
    passedRef.current = false;
    holdSinceRef.current = null;
    smoothRef.current = null;
    segRef.current?.reset();
  }, [target]);

  const draw = useCallback((hands: Landmark[][], pose: Landmark[] | null) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = Math.max(2, w / 320);
    if (pose) {
      ctx.strokeStyle = "rgba(253, 224, 71, 0.7)";
      ctx.beginPath();
      for (const [a, b] of POSE_CONNECTIONS) {
        ctx.moveTo(pose[a].x * w, pose[a].y * h);
        ctx.lineTo(pose[b].x * w, pose[b].y * h);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "#a5f3fc";
    ctx.fillStyle = "#f0abfc";
    for (const lm of hands) {
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.moveTo(lm[a].x * w, lm[a].y * h);
        ctx.lineTo(lm[b].x * w, lm[b].y * h);
      }
      ctx.stroke();
      for (const p of lm) {
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, Math.max(3, w / 240), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, []);

  const letterTick = useCallback(
    (video: HTMLVideoElement, now: number) => {
      const r = letterRef.current;
      if (!r) return;
      const { landmarks, probs } = r.detect(video, now);
      draw(landmarks ? [landmarks] : [], null);
      setHand(!!landmarks);
      const { target, candidates } = live.current;
      if (!probs || !target) {
        smoothRef.current = null;
        holdSinceRef.current = null;
        setHold(0);
        if (!probs) setFeedback((f) => (f.guess === null ? f : { guess: null, confidence: 0, target: 0 }));
        return;
      }
      const allowed = new Set(candidates);
      const masked = probs.map((p, i) => (allowed.has(r.labels[i]) ? p : 0));
      const sum = masked.reduce((a, b) => a + b, 0) || 1;
      const norm = masked.map((p) => p / sum);
      const s = smoothRef.current ? smoothRef.current.map((p, i) => p * (1 - SMOOTHING) + norm[i] * SMOOTHING) : norm;
      smoothRef.current = s;
      let top = 0;
      for (let i = 1; i < s.length; i++) if (s[i] > s[top]) top = i;
      const ti = r.labels.indexOf(target);
      const targetP = ti >= 0 ? s[ti] : 0;
      setFeedback({ guess: r.labels[top], confidence: s[top], target: targetP });
      if (top === ti && targetP >= PASS_CONFIDENCE && !passedRef.current) {
        holdSinceRef.current ??= now;
        const p = Math.min(1, (now - holdSinceRef.current) / HOLD_MS);
        setHold(p);
        if (p >= 1) {
          passedRef.current = true;
          live.current.onPass(targetP);
        }
      } else {
        holdSinceRef.current = null;
        setHold(0);
      }
    },
    [draw],
  );

  const wordTick = useCallback(
    (video: HTMLVideoElement, now: number) => {
      const r = wordRef.current;
      const seg = segRef.current;
      if (!r || !seg) return;
      const frame = r.detect(video, now);
      draw(frame.hands, frame.pose);
      const out = seg.update(frame.features, now);
      setHand(out.handsVisible);
      setRecording(out.recording);
      const { target, candidates } = live.current;
      if (!out.segment || !target || passedRef.current) return;
      const probs = r.predict(out.segment);
      const allowed = new Set(candidates);
      const masked = probs.map((p, i) => (allowed.has(r.labels[i]) ? p : 0));
      const sum = masked.reduce((a, b) => a + b, 0) || 1;
      let top = 0;
      for (let i = 1; i < masked.length; i++) if (masked[i] > masked[top]) top = i;
      const ti = r.labels.indexOf(target);
      const targetP = ti >= 0 ? masked[ti] / sum : 0;
      const guess = r.labels[top];
      setFeedback({ guess, confidence: masked[top] / sum, target: targetP });
      if (top === ti && targetP >= WORD_PASS_CONFIDENCE) {
        passedRef.current = true;
        live.current.onPass(targetP);
      } else {
        live.current.onMiss?.(guess);
      }
    },
    [draw],
  );

  const start = useCallback(async () => {
    setStatus("loading");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser can't open the camera here. Use Chrome, Edge or Safari over https or localhost.");
      }
      setMsg("Asking for camera access…");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      if (kind === "letter") {
        letterModel ??= SignRecognizer.load(setMsg);
        letterRef.current = await letterModel.catch((e) => {
          letterModel = null;
          throw e;
        });
      } else {
        wordModel ??= WordRecognizer.load(setMsg);
        wordRef.current = await wordModel.catch((e) => {
          wordModel = null;
          throw e;
        });
        segRef.current = new WordSegmenter({ endPauseMs: 500 });
      }
      setStatus("running");
      setMsg("");
      let lastTime = -1;
      const tick = () => {
        rafRef.current = requestAnimationFrame(tick);
        if (video.readyState < 2 || video.currentTime === lastTime) return;
        lastTime = video.currentTime;
        const now = performance.now();
        if (live.current.kind === "letter") letterTick(video, now);
        else wordTick(video, now);
      };
      tick();
    } catch (err) {
      const e = err as Error;
      setStatus("error");
      setMsg(
        e instanceof WordModelMissingError
          ? "The word model isn't installed yet, so word signs can't be graded. You can still watch the clips and take the multiple-choice quiz."
          : e.name === "NotAllowedError"
            ? "Camera access was blocked. Allow the camera in your browser's address bar and try again."
            : e.name === "NotFoundError"
              ? "No camera was found on this device."
              : e.message || "Something went wrong while starting.",
      );
      streamRef.current?.getTracks().forEach((t) => t.stop());
    }
  }, [kind, letterTick, wordTick]);

  useEffect(
    () => () => {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const pct = Math.round(feedback.target * 100);
  const right = feedback.guess !== null && feedback.guess === target;
  const show = (l: string | null) => (l && kind === "word" ? l.charAt(0).toUpperCase() + l.slice(1) : l);

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`relative overflow-hidden rounded-[28px] bg-black shadow-(--shadow-lift) ring-2 transition-[box-shadow] duration-500 ${
          compact ? "aspect-[4/3]" : "aspect-[4/3] sm:aspect-video"
        } ${hold >= 1 ? "ring-good" : "ring-transparent"}`}
      >
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        {status !== "running" && (
          <div className="absolute inset-0 flex animate-fade-in flex-col items-center justify-center gap-4 bg-[radial-gradient(120%_90%_at_50%_0%,#2c2c2e_0%,#000_70%)] p-5 text-center text-white">
            {status === "loading" ? (
              <>
                <Spinner className="size-9 text-white" />
                <p className="text-sm text-white/70">{msg}</p>
              </>
            ) : (
              <>
                <span className="grid size-14 animate-scale-in place-items-center rounded-full bg-white/10 ring-1 ring-white/15">
                  <Camera className="size-6" />
                </span>
                <p className="max-w-sm text-sm text-white/70 sm:text-[15px]">
                  {status === "error" ? msg : "Turn on your camera and copy the sign. Video stays on your device."}
                </p>
                {!(status === "error" && msg.startsWith("The word model")) && (
                  <button
                    onClick={start}
                    className="btn btn-primary"
                  >
                    {status === "error" ? "Try again" : "Start camera"}
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {status === "running" && (
          <div className="absolute left-3 top-3 flex animate-fade-in items-center gap-2 text-[13px] font-medium">
            <span className="glass flex items-center gap-1.5 rounded-full px-3 py-1.5">
              <span className={`size-2 rounded-full transition-colors duration-300 ${hand ? "bg-[#30d158]" : "bg-white/35"}`} />
              {hand ? (kind === "word" ? "Hands found" : "Hand found") : kind === "word" ? "Show your hands" : "Show one hand"}
            </span>
            {recording && (
              <span className="flex animate-scale-in items-center gap-1.5 rounded-full bg-[#ff3b30]/90 px-3 py-1.5 text-white">
                <span className="size-2 animate-pulse rounded-full bg-white" />
                Signing
              </span>
            )}
          </div>
        )}
      </div>

      {status === "running" && target && (
        <div className="card animate-fade-up p-5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-2">
              Match for <span className="font-semibold text-ink">{show(target)}</span>
            </span>
            <span className={`text-lg font-semibold tabular-nums transition-colors ${right ? "text-good" : "text-ink"}`}>{pct}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-fill">
            <div
              className={`h-full rounded-full transition-[width,background-color] duration-300 ease-out-expo ${right ? "bg-good" : "bg-accent"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-3 text-sm text-ink-2">
            {kind === "letter"
              ? feedback.guess === null
                ? "Hold your hand up so the camera can see it."
                : right
                  ? hold > 0
                    ? "That's it, hold it…"
                    : "Almost, make it a little clearer."
                  : `Looks more like ${show(feedback.guess)}.`
              : feedback.guess === null
                ? "Start with your hands still, sign the word, then lower your hands."
                : right
                  ? "That's it!"
                  : `That looked like ${show(feedback.guess)}. Try again.`}
          </p>
          {kind === "letter" && hold > 0 && (
            <div className="mt-3 h-1 animate-fade-in overflow-hidden rounded-full bg-fill">
              <div className="h-full rounded-full bg-good" style={{ width: `${Math.round(hold * 100)}%` }} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
