// Turn MediaPipe pose + hand landmarks into the 151 numbers per frame the word model reads.
// Line-by-line port of frame_features() in scripts/words/word_features.py. Keep them identical.
//
//   [0]       1 if a body was found (else the whole frame is zeros)
//   [1:19]    9 upper-body points, x/y, relative to mid-shoulders, divided by shoulder width
//   [19:85]   hand A (nearest the body's left wrist, pose point 15)
//   [85:151]  hand B (nearest pose point 16)
//   each hand: present flag, wrist x/y in body units, 63-number wrist-relative hand shape
import type { Landmark } from "./normalize";

export const SEQ_LEN = 30;
export const POSE_POINTS = [0, 9, 10, 11, 12, 13, 14, 15, 16];
export const HAND_DIM = 1 + 2 + 63;
export const FRAME_DIM = 1 + 2 * POSE_POINTS.length + 2 * HAND_DIM; // 151
export const HAND_BASE = 1 + 2 * POSE_POINTS.length; // index of hand A's present flag

type P3 = [number, number, number];

function shape(hand: P3[]): number[] {
  const [wx, wy, wz] = hand[0];
  const pts = hand.map(([x, y, z]) => [x - wx, y - wy, z - wz]);
  let scale = 0;
  for (const [x, y] of pts) scale = Math.max(scale, Math.hypot(x, y));
  if (scale === 0) scale = 1;
  return pts.flatMap(([x, y, z]) => [x / scale, y / scale, z / scale]);
}

export function frameFeatures(pose: Landmark[] | null, hands: Landmark[][], aspect: number): Float32Array {
  const out = new Float32Array(FRAME_DIM);
  if (!pose || pose.length < 33) return out;
  const body: P3[] = pose.map((p) => [p.x * aspect, p.y, p.z * aspect]);
  const cx = (body[11][0] + body[12][0]) / 2;
  const cy = (body[11][1] + body[12][1]) / 2;
  const scale = Math.hypot(body[11][0] - body[12][0], body[11][1] - body[12][1]);
  if (scale < 1e-6) return out;
  out[0] = 1;
  POSE_POINTS.forEach((k, i) => {
    out[1 + 2 * i] = (body[k][0] - cx) / scale;
    out[2 + 2 * i] = (body[k][1] - cy) / scale;
  });

  // Put each detected hand in the slot of the nearest body wrist.
  const found: P3[][] = hands.slice(0, 2).map((h) => h.map((p) => [p.x * aspect, p.y, p.z * aspect] as P3));
  const wrists = [body[15], body[16]];
  const dist = (h: P3[], w: P3) => Math.hypot(h[0][0] - w[0], h[0][1] - w[1]);
  let slots: (P3[] | null)[] = [null, null];
  if (found.length === 1) {
    const h = found[0];
    slots[dist(h, wrists[0]) <= dist(h, wrists[1]) ? 0 : 1] = h;
  } else if (found.length >= 2) {
    const [h0, h1] = found;
    const keep = dist(h0, wrists[0]) + dist(h1, wrists[1]);
    const swap = dist(h0, wrists[1]) + dist(h1, wrists[0]);
    slots = keep <= swap ? [h0, h1] : [h1, h0];
  }
  slots.forEach((h, s) => {
    if (!h) return;
    const o = HAND_BASE + s * HAND_DIM;
    out[o] = 1;
    out[o + 1] = (h[0][0] - cx) / scale;
    out[o + 2] = (h[0][1] - cy) / scale;
    out.set(shape(h), o + 3);
  });
  return out;
}

// Pick SEQ_LEN evenly spaced frames (nearest frame), like resample() in word_features.py.
export function resample(frames: Float32Array[], length = SEQ_LEN): Float32Array[] {
  const n = frames.length;
  if (n === 0) return Array.from({ length }, () => new Float32Array(FRAME_DIM));
  return Array.from({ length }, (_, i) => frames[Math.round(length === 1 ? 0 : (i * (n - 1)) / (length - 1))]);
}
