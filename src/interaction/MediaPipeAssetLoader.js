/**
 * MediaPipe 自托管资源懒加载器：
 * - 从 public/mediapipe/ 加载 wasm 与 hand_landmarker.task（零 CDN 依赖）
 * - 仅在用户点击「手势」按钮后触发 fetch，并实时回调加载进度
 * - 支持自动重试与内存缓存，加载失败时优雅抛错交由上层静默降级到鼠标交互
 */

const WASM_BASE = './mediapipe/wasm';
const MODEL_URL = './mediapipe/hand_landmarker.task';

async function fetchWithProgress(url, onProgress, retries = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, { cache: 'force-cache' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} loading ${url}`);
      }
      const total = Number(resp.headers.get('content-length') || 0);
      if (!resp.body || !total) {
        const buf = await resp.arrayBuffer();
        onProgress?.(1);
        return new Uint8Array(buf);
      }

      const reader = resp.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        onProgress?.(Math.min(0.99, received / total));
      }

      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      onProgress?.(1);
      return merged;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }
  throw lastErr || new Error('MediaPipe asset fetch failed');
}

export class MediaPipeAssetLoader {
  constructor() {
    this._handLandmarker = null;
    this._loadingPromise = null;
  }

  async load(onProgress) {
    if (this._handLandmarker) {
      onProgress?.(1, '手势模型已就绪');
      return this._handLandmarker;
    }
    if (this._loadingPromise) {
      return this._loadingPromise;
    }

    this._loadingPromise = (async () => {
      onProgress?.(0.05, '正在加载本地手势引擎…');
      // 动态 import，确保首屏 bundle 不解析初始化 MediaPipe
      const visionMod = await import('@mediapipe/tasks-vision');
      const { FilesetResolver, HandLandmarker } = visionMod;

      onProgress?.(0.18, '正在下载自托管手势模型…');
      const modelBytes = await fetchWithProgress(MODEL_URL, (p) => {
        onProgress?.(0.18 + p * 0.64, `正在加载手势模型 ${Math.round(p * 100)}%`);
      });

      onProgress?.(0.86, '正在初始化 WebAssembly 运行时…');
      const wasmFileset = await FilesetResolver.forVisionTasks(WASM_BASE);

      const createWithDelegate = async (delegate) =>
        HandLandmarker.createFromOptions(wasmFileset, {
          baseOptions: {
            modelAssetBuffer: modelBytes,
            delegate,
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        });

      let landmarker;
      try {
        landmarker = await createWithDelegate('GPU');
      } catch {
        landmarker = await createWithDelegate('CPU');
      }

      this._handLandmarker = landmarker;
      onProgress?.(1, '手势识别已开启');
      return landmarker;
    })().catch((err) => {
      this._loadingPromise = null;
      throw err;
    });

    return this._loadingPromise;
  }

  dispose() {
    this._handLandmarker?.close?.();
    this._handLandmarker = null;
    this._loadingPromise = null;
  }
}
