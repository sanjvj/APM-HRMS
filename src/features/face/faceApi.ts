// Loads face-api.js from CDN once. We use the maintained @vladmandic fork
// which ships current weights and works under modern browsers.
const CDN_SCRIPT = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js";
export const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";
export const FACE_MATCH_THRESHOLD = 0.5;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  interface Window { faceapi?: any }
}

let scriptPromise: Promise<void> | null = null;
let modelsPromise: Promise<void> | null = null;
let fastModelsPromise: Promise<void> | null = null;

// The CDN build can prefer the WASM backend before it is fully ready, which
// makes model loading fail silently in some browsers. Pick an initialized
// browser-safe backend before loading any network weights.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readyTensorBackend(faceapi: any): Promise<void> {
  const tf = faceapi?.tf;
  if (!tf?.ready) return;

  for (const backend of ["webgl", "cpu"]) {
    try {
      if (tf.getBackend?.() !== backend) await tf.setBackend?.(backend);
      await tf.ready();
      return;
    } catch {
      // Try the next available backend.
    }
  }

  await tf.ready();
}

export function loadFaceApiScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.faceapi) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CDN_SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load face-api.js from CDN"));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

// Full model set — SSD + Tiny + landmarks + recognition. Higher accuracy,
// used for one-shot enrollment where latency matters less than throughput.
export async function loadFaceModels(): Promise<void> {
  await loadFaceApiScript();
  if (!modelsPromise) {
    const faceapi = window.faceapi!;
    modelsPromise = (async () => {
      await readyTensorBackend(faceapi);
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
    })().catch((error) => {
      modelsPromise = null;
      throw error;
    });
  }
  return modelsPromise;
}

// Fast model set — Tiny detector only. ~5 MB less to download and much
// faster per-frame inference. Used by the live kiosk scan loop.
export async function loadFaceModelsFast(): Promise<void> {
  await loadFaceApiScript();
  if (!fastModelsPromise) {
    const faceapi = window.faceapi!;
    fastModelsPromise = (async () => {
      await readyTensorBackend(faceapi);
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
    })().catch((error) => {
      fastModelsPromise = null;
      throw error;
    });
  }
  return fastModelsPromise;
}

export function getFaceApi() {
  if (!window.faceapi) throw new Error("face-api not loaded");
  return window.faceapi;
}

// Snapshot a video frame to a canvas so face-api gets a stable, full-resolution image.
function toCanvas(input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement {
  if (input instanceof HTMLCanvasElement) return input;
  const w = input instanceof HTMLVideoElement ? input.videoWidth : input.naturalWidth;
  const h = input instanceof HTMLVideoElement ? input.videoHeight : input.naturalHeight;
  const c = document.createElement("canvas");
  c.width = w || 640;
  c.height = h || 480;
  c.getContext("2d")!.drawImage(input, 0, 0, c.width, c.height);
  return c;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function runDetect(input: HTMLCanvasElement, all: boolean): Promise<any> {
  const faceapi = getFaceApi();
  // 1) SSD with descending confidence
  for (const minConfidence of [0.5, 0.3, 0.2, 0.1]) {
    const q = all
      ? faceapi.detectAllFaces(input, new faceapi.SsdMobilenetv1Options({ minConfidence }))
      : faceapi.detectSingleFace(input, new faceapi.SsdMobilenetv1Options({ minConfidence }));
    const res = await q.withFaceLandmarks().withFaceDescriptor?.()
      ?? await q.withFaceLandmarks().withFaceDescriptors();
    if (all ? (res && res.length > 0) : res) return res;
  }
  // 2) TinyFaceDetector fallback (more lenient on poor lighting/low-res)
  for (const inputSize of [416, 320, 224]) {
    for (const scoreThreshold of [0.5, 0.3, 0.2]) {
      const opts = new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold });
      const q = all
        ? faceapi.detectAllFaces(input, opts)
        : faceapi.detectSingleFace(input, opts);
      const res = all
        ? await q.withFaceLandmarks().withFaceDescriptors()
        : await q.withFaceLandmarks().withFaceDescriptor();
      if (all ? (res && res.length > 0) : res) return res;
    }
  }
  return all ? [] : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function detectSingleFaceWithDescriptor(input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): Promise<any | null> {
  return runDetect(toCanvas(input), false);
}

// Reusable scratch canvas for the fast path — avoids allocating a new
// canvas every scan tick.
let fastScratch: HTMLCanvasElement | null = null;

// Downscale the frame so tiny detector runs on a small image. Max dim ~480px
// is plenty for a face that fills a kiosk viewport.
function toFastCanvas(input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, maxDim = 480): HTMLCanvasElement {
  const srcW = input instanceof HTMLVideoElement ? input.videoWidth
    : input instanceof HTMLImageElement ? input.naturalWidth
    : input.width;
  const srcH = input instanceof HTMLVideoElement ? input.videoHeight
    : input instanceof HTMLImageElement ? input.naturalHeight
    : input.height;
  if (!srcW || !srcH) {
    const c = document.createElement("canvas");
    c.width = 640; c.height = 480;
    return c;
  }
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  if (!fastScratch) fastScratch = document.createElement("canvas");
  if (fastScratch.width !== w) fastScratch.width = w;
  if (fastScratch.height !== h) fastScratch.height = h;
  fastScratch.getContext("2d")!.drawImage(input, 0, 0, w, h);
  return fastScratch;
}

// Single-pass TinyFaceDetector detection for the live kiosk loop.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function detectSingleFaceFast(input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): Promise<any | null> {
  const faceapi = getFaceApi();
  const canvas = toFastCanvas(input);
  const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 });
  const res = await faceapi
    .detectSingleFace(canvas, opts)
    .withFaceLandmarks()
    .withFaceDescriptor();
  return res ?? null;
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function detectAllFacesWithDescriptors(input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): Promise<any[]> {
  return runDetect(toCanvas(input), true);
}

// Capture current frame of a <video> to JPEG base64 (no data prefix).
export function captureFrameJpeg(video: HTMLVideoElement, quality = 0.85): string | null {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, w, h);
  const url = c.toDataURL("image/jpeg", quality);
  return url.split(",")[1] ?? null;
}

export function descriptorToFloat32(arr: number[] | Float32Array): Float32Array {
  return arr instanceof Float32Array ? arr : Float32Array.from(arr);
}
