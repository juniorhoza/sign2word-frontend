// Turn MediaPipe's 21 hand landmarks into the 63 numbers the model expects.
// Must match normalize_landmarks() in scripts/prepare_data.py and record_signs.py:
// subtract the wrist, then divide by the largest 2D distance from the wrist.
export type Landmark = { x: number; y: number; z: number };

export function normalizeLandmarks(landmarks: Landmark[]): number[] {
  const { x: wx, y: wy, z: wz } = landmarks[0];
  const pts = landmarks.map((p) => [p.x - wx, p.y - wy, p.z - wz]);
  let scale = 0;
  for (const [x, y] of pts) scale = Math.max(scale, Math.hypot(x, y));
  if (scale === 0) scale = 1;
  return pts.flatMap(([x, y, z]) => [x / scale, y / scale, z / scale]);
}
