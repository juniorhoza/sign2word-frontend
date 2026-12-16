// All model files are served from /public, so the site works with no backend
// and no third-party CDN.
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const ASSETS = {
  signModel: `${base}/model/model.json`,
  labels: `${base}/model/labels.json`,
  wordModel: `${base}/word-model/model.json`,
  wordLabels: `${base}/word-model/labels.json`,
  mediapipeWasm: `${base}/mediapipe/wasm`,
  handLandmarker: `${base}/mediapipe/hand_landmarker.task`,
  poseLandmarker: `${base}/mediapipe/pose_landmarker_lite.task`,
};
