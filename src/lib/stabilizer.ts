// Turns noisy per-frame predictions into typed letters.
//
// - Probabilities are smoothed over frames, so one bad frame does not flip the guess.
// - A sign is typed once it has been the top guess, above the confidence threshold,
//   for `holdMs`.
// - The same sign is not typed twice in a row until the hand leaves the frame
//   (drop your hand briefly to type double letters like "LL").
// - When the hand is gone for `spaceMs` after typing, a space ends the word.

export type StabilizerSettings = {
  holdMs: number;
  minConfidence: number;
  spaceMs: number;
};

export type StabilizerEvent = { type: "sign"; label: string } | { type: "space" } | null;

export type StabilizerState = {
  smoothed: number[] | null;
  top: { index: number; confidence: number } | null;
  progress: number; // 0..1 toward typing the current sign
};

const SMOOTHING = 0.5; // weight of the newest frame
const RELEASE_MS = 300; // hand must be gone this long to allow repeating a sign

export class SignStabilizer {
  private smoothed: number[] | null = null;
  private candidate = -1;
  private candidateSince = 0;
  private lastTyped = -1;
  private handGoneSince: number | null = null;
  private wordOpen = false;

  constructor(private labels: string[], public settings: StabilizerSettings) {}

  reset() {
    this.smoothed = null;
    this.candidate = -1;
    this.lastTyped = -1;
    this.handGoneSince = null;
    this.wordOpen = false;
  }

  /** probs: model output for this frame (already masked to the active sign set), or null when no hand. */
  update(probs: number[] | null, now: number): { event: StabilizerEvent; state: StabilizerState } {
    if (!probs) {
      this.smoothed = null;
      this.candidate = -1;
      if (this.handGoneSince === null) this.handGoneSince = now;
      const gone = now - this.handGoneSince;
      if (gone >= RELEASE_MS) this.lastTyped = -1;
      let event: StabilizerEvent = null;
      if (this.wordOpen && gone >= this.settings.spaceMs) {
        this.wordOpen = false;
        event = { type: "space" };
      }
      return { event, state: { smoothed: null, top: null, progress: 0 } };
    }

    this.handGoneSince = null;
    this.smoothed = this.smoothed
      ? this.smoothed.map((p, i) => p * (1 - SMOOTHING) + probs[i] * SMOOTHING)
      : probs.slice();

    let index = 0;
    for (let i = 1; i < this.smoothed.length; i++) if (this.smoothed[i] > this.smoothed[index]) index = i;
    const confidence = this.smoothed[index];
    const top = { index, confidence };

    if (confidence < this.settings.minConfidence) {
      this.candidate = -1;
      return { event: null, state: { smoothed: this.smoothed, top, progress: 0 } };
    }

    if (index !== this.candidate) {
      this.candidate = index;
      this.candidateSince = now;
    }

    if (index === this.lastTyped) {
      return { event: null, state: { smoothed: this.smoothed, top, progress: 1 } };
    }

    const progress = Math.min(1, (now - this.candidateSince) / this.settings.holdMs);
    let event: StabilizerEvent = null;
    if (progress >= 1) {
      this.lastTyped = index;
      this.wordOpen = true;
      event = { type: "sign", label: this.labels[index] };
    }
    return { event, state: { smoothed: this.smoothed, top, progress } };
  }
}
