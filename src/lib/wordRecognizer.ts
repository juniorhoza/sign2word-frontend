// Words mode: tracks the body and both hands, and runs the MS-ASL word model on
// a short clip of frames.
// 1. MediaPipe PoseLandmarker (lite) + HandLandmarker (2 hands), same as training.
// 2. frameFeatures() turns each frame into 151 numbers.
// 3. The word model (TensorFlow.js LSTM) reads 30 of those frames and names the word.
import type { HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import type * as TF from "@tensorflow/tfjs";
import { ASSETS } from "./assets";
import type { Landmark } from "./normalize";
import { FRAME_DIM, SEQ_LEN, frameFeatures, resample } from "./wordFeatures";

export type WordFrame = {
  pose: Landmark[] | null;
  hands: Landmark[][];
  features: Float32Array;
};

export class WordModelMissingError extends Error {}

export class WordRecognizer {
  private constructor(
    private hands: HandLandmarker,
    private pose: PoseLandmarker,
    private model: TF.LayersModel,
    private tf: typeof TF,
    public labels: string[],
  ) {}

  static async load(onStatus?: (msg: string) => void): Promise<WordRecognizer> {
    onStatus?.("Loading word model…");
    const tf = await import("@tensorflow/tfjs");
    await tf.setBackend("cpu");
    await tf.ready();
    const labelsRes = await fetch(ASSETS.wordLabels);
    if (!labelsRes.ok) {
      throw new WordModelMissingError(
        "The word model isn't installed yet. Train it with scripts/words/train_words.py and copy model.json, weights.bin and labels.json into public/word-model/.",
      );
    }
    const [model, labels] = await Promise.all([tf.loadLayersModel(ASSETS.wordModel), labelsRes.json() as Promise<string[]>]);

    onStatus?.("Loading body and hand tracker…");
    const { FilesetResolver, HandLandmarker, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(ASSETS.mediapipeWasm);
    const withFallback = async <T>(create: (d: "GPU" | "CPU") => Promise<T>) => {
      try {
        return await create("GPU");
      } catch {
        return await create("CPU");
      }
    };
    const hands = await withFallback((delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: ASSETS.handLandmarker, delegate },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      }),
    );
    const pose = await withFallback((delegate) =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: ASSETS.poseLandmarker, delegate },
        runningMode: "VIDEO",
        numPoses: 1,
      }),
    );
    return new WordRecognizer(hands, pose, model, tf, labels);
  }

  detect(video: HTMLVideoElement, timestampMs: number): WordFrame {
    const p = this.pose.detectForVideo(video, timestampMs);
    const h = this.hands.detectForVideo(video, timestampMs);
    const pose = (p.landmarks?.[0] as Landmark[] | undefined) ?? null;
    const hands = ((h.landmarks ?? []) as Landmark[][]).filter((l) => l.length === 21);
    const aspect = video.videoWidth / video.videoHeight || 4 / 3;
    return { pose, hands, features: frameFeatures(pose, hands, aspect) };
  }

  // frames: any number of per-frame feature vectors, resampled to the model's 30.
  // views > 1 (with at least 12 frames) also reads the sign with ~10% trimmed off the
  // start, the end, and both, runs them as one batch and averages the probabilities.
  // That evens out a sloppy start or end picked up by the segmenter.
  predict(frames: Float32Array[], views = 1): number[] {
    const n = frames.length;
    const cut = Math.max(1, Math.round(n * 0.1));
    const windows: Float32Array[][] = [frames];
    if (views > 1 && n >= 12) {
      windows.push(frames.slice(cut), frames.slice(0, n - cut), frames.slice(cut, n - cut));
      windows.length = Math.min(windows.length, views);
    }
    const flat = new Float32Array(windows.length * SEQ_LEN * FRAME_DIM);
    windows.forEach((w, k) => resample(w).forEach((f, i) => flat.set(f, (k * SEQ_LEN + i) * FRAME_DIM)));
    return this.tf.tidy(() => {
      const out = this.model.predict(this.tf.tensor3d(flat, [windows.length, SEQ_LEN, FRAME_DIM])) as TF.Tensor;
      return Array.from(out.mean(0).dataSync());
    });
  }

  close() {
    this.hands.close();
    this.pose.close();
    this.model.dispose();
  }
}

// Upper-body bones (MediaPipe pose indices) for drawing.
export const POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
];
