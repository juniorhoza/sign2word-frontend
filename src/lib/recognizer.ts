// Loads the two models and runs them on video frames, entirely in the browser:
// 1. MediaPipe HandLandmarker finds 21 hand points in the frame.
// 2. The trained sign model (TensorFlow.js) turns those points into a sign.
import type { HandLandmarker } from "@mediapipe/tasks-vision";
import type * as TF from "@tensorflow/tfjs";
import { ASSETS } from "./assets";
import { normalizeLandmarks, type Landmark } from "./normalize";

export type FrameResult = {
  landmarks: Landmark[] | null;
  probs: number[] | null;
};

export class SignRecognizer {
  private constructor(
    private hands: HandLandmarker,
    private model: TF.LayersModel,
    private tf: typeof TF,
    public labels: string[],
  ) {}

  static async load(onStatus?: (msg: string) => void): Promise<SignRecognizer> {
    onStatus?.("Loading sign model…");
    const tf = await import("@tensorflow/tfjs");
    // The model is tiny (63 → 128 → 64 → 36); the CPU backend answers faster than
    // WebGL here and leaves the GPU to MediaPipe.
    await tf.setBackend("cpu");
    await tf.ready();
    const [model, labels] = await Promise.all([
      tf.loadLayersModel(ASSETS.signModel),
      fetch(ASSETS.labels).then((r) => r.json() as Promise<string[]>),
    ]);

    onStatus?.("Loading hand tracker…");
    const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(ASSETS.mediapipeWasm);
    const create = (delegate: "GPU" | "CPU") =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: ASSETS.handLandmarker, delegate },
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    let hands: HandLandmarker;
    try {
      hands = await create("GPU");
    } catch {
      hands = await create("CPU");
    }
    return new SignRecognizer(hands, model, tf, labels);
  }

  detect(video: HTMLVideoElement, timestampMs: number): FrameResult {
    const result = this.hands.detectForVideo(video, timestampMs);
    const landmarks = (result.landmarks?.[0] as Landmark[] | undefined) ?? null;
    if (!landmarks || landmarks.length !== 21) return { landmarks: null, probs: null };
    const features = normalizeLandmarks(landmarks);
    const probs = this.tf.tidy(() => {
      const out = this.model.predict(this.tf.tensor2d([features], [1, 63])) as TF.Tensor;
      return Array.from(out.dataSync());
    });
    return { landmarks, probs };
  }

  close() {
    this.hands.close();
    this.model.dispose();
  }
}

// Bones between MediaPipe's 21 hand points, for drawing the skeleton.
export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
