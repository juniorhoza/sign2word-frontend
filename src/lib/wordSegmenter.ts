// Cuts the webcam stream into single signs for the word model.
//
// MS-ASL clips each hold one sign, from the start of the movement to its end, so
// the site does the same instead of guessing on every frame:
// - A sign starts when a hand is in view and moving.
// - It ends when the hands drop out of view, or stay still, for `endPauseMs`.
// - Very short movements (< MIN_MS) are ignored; long ones are cut at MAX_MS.
// The finished clip is handed back to be classified.
import { HAND_BASE, HAND_DIM } from "./wordFeatures";

export type SegmenterSettings = { endPauseMs: number };

export type SegmenterOutput = {
  segment: Float32Array[] | null; // a finished sign, ready to classify
  recording: boolean;
  frames: Float32Array[]; // the sign so far (for live guesses)
  handsVisible: boolean;
  durationMs: number; // how long the current sign has lasted (0 when not recording)
};

const MIN_MS = 350;
const MIN_FRAMES = 4; // low enough for slow cameras
const MAX_MS = 4000;
const MOVE_SPEED = 0.6; // shoulder widths per second that count as moving

type Frame = { t: number; f: Float32Array; hands: boolean };

function wrists(f: Float32Array): ([number, number] | null)[] {
  return [0, 1].map((s) => {
    const o = HAND_BASE + s * HAND_DIM;
    return f[o] ? [f[o + 1], f[o + 2]] : null;
  });
}

export class WordSegmenter {
  private frames: Frame[] = [];
  private recording = false;
  private lastHandAt = 0;
  private lastMoveAt = 0;
  private prev: { t: number; f: Float32Array } | null = null;
  private consumed = false;

  constructor(public settings: SegmenterSettings) {}

  reset() {
    this.frames = [];
    this.recording = false;
    this.prev = null;
    this.consumed = false;
  }

  // The current sign was already taken early: ignore the rest of this movement until
  // the pause, so its tail doesn't turn into a second word.
  consume() {
    if (this.recording) this.consumed = true;
  }

  get isConsumed(): boolean {
    return this.consumed;
  }

  private moving(f: Float32Array, t: number): boolean {
    const prev = this.prev;
    this.prev = { t, f };
    if (!prev || !f[0] || !prev.f[0]) return false;
    const dt = Math.max(1, t - prev.t) / 1000;
    const a = wrists(f);
    const b = wrists(prev.f);
    let speed = 0;
    for (let s = 0; s < 2; s++) {
      const p = a[s];
      const q = b[s];
      if (p && q) speed = Math.max(speed, Math.hypot(p[0] - q[0], p[1] - q[1]) / dt);
      else if (p && !q) speed = Math.max(speed, MOVE_SPEED * 2); // a hand just came into view
    }
    return speed > MOVE_SPEED;
  }

  update(f: Float32Array, now: number): SegmenterOutput {
    const handsVisible = f[HAND_BASE] === 1 || f[HAND_BASE + HAND_DIM] === 1;
    const moving = this.moving(f, now);
    if (handsVisible) this.lastHandAt = now;
    if (moving) this.lastMoveAt = now;

    let segment: Float32Array[] | null = null;
    if (!this.recording) {
      if (handsVisible && moving) {
        this.recording = true;
        this.frames = [{ t: now, f, hands: true }];
      }
    } else {
      this.frames.push({ t: now, f, hands: handsVisible });
      const start = this.frames[0].t;
      const goneFor = now - this.lastHandAt;
      const stillFor = now - this.lastMoveAt;
      let endAt: number | null = null;
      if (goneFor >= this.settings.endPauseMs) endAt = this.lastHandAt;
      else if (stillFor >= this.settings.endPauseMs) endAt = this.lastMoveAt;
      else if (now - start >= MAX_MS) endAt = now;
      if (endAt !== null) {
        const kept = this.frames.filter((fr) => fr.t <= endAt + 1);
        if (!this.consumed && endAt - start >= MIN_MS && kept.length >= MIN_FRAMES) segment = kept.map((fr) => fr.f);
        this.recording = false;
        this.consumed = false;
        this.frames = [];
      }
    }
    const durationMs = this.recording && this.frames.length ? now - this.frames[0].t : 0;
    return { segment, recording: this.recording, frames: this.frames.map((fr) => fr.f), handsVisible, durationMs };
  }
}
