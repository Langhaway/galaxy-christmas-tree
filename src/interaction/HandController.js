import { GESTURE_CONFIG } from '../config/themes.js';
import { MediaPipeAssetLoader } from './MediaPipeAssetLoader.js';

/**
 * 手势识别状态机（5 类手势 + 3→2→1 倒计时序列放烟花）：
 * - 握拳 → 聚拢圣诞树
 * - 张掌 → 散开星云
 * - 捏合 → 抓取照片
 * - 手掌左右移动 → 旋转视角
 * - 手掌远近（手部尺寸变化） → 缩放镜头
 * - 三指 → 二指 → 一指 依次稳住（每态连续 4 帧确认，触发后冷却 30 帧）→ 倒计时放烟花
 * - 无摄像头/权限被拒/加载失败 → 静默降级为鼠标触控，绝不抛未捕获异常
 */

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class HandController {
  constructor(videoEl, callbacks = {}) {
    this.videoEl = videoEl;
    this.callbacks = callbacks;
    this.loader = new MediaPipeAssetLoader();

    this.active = false;
    this.stream = null;
    this.landmarker = null;
    this._rafId = 0;
    this._lastVideoTime = -1;

    // 连续帧去抖与冷却
    this._candidateGesture = 'none';
    this._candidateFrames = 0;
    this._cooldown = 0;

    // 3 -> 2 -> 1 倒计时序列状态
    this._seqStep = 0; // 0=未开始, 3=已确认三指等二指, 2=已确认二指等一指
    this._seqTimestamp = 0;

    // 手掌移动追踪
    this._prevPalmX = null;
    this._smoothZoom = 1.0;
  }

  async enable() {
    if (this.active) return true;

    // 浏览器环境检查（file:// 或非安全上下文静默降级）
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onFallback?.('当前环境无法访问摄像头，已静默保持鼠标/触控交互');
      return false;
    }

    try {
      this.callbacks.onStatus?.('正在请求摄像头权限…', 0.04);
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 480 },
          height: { ideal: 360 },
        },
        audio: false,
      });

      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();

      this.landmarker = await this.loader.load((progress, text) => {
        this.callbacks.onStatus?.(text, progress);
      });

      this.active = true;
      this._seqStep = 0;
      this._cooldown = 0;
      this._prevPalmX = null;
      this.callbacks.onEnabled?.(true);
      this.callbacks.onStatus?.('手势就绪 · 握拳聚拢 / 张掌散开 / 3→2→1 放烟花', 1);
      this._loop();
      return true;
    } catch {
      this.disable(false);
      this.callbacks.onFallback?.('未获取到摄像头或模型资源，已自动降级为鼠标/触控模式');
      return false;
    }
  }

  disable(notify = true) {
    this.active = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this._seqStep = 0;
    this._prevPalmX = null;
    if (notify) {
      this.callbacks.onEnabled?.(false);
    }
  }

  toggle() {
    return this.active ? (this.disable(true), Promise.resolve(false)) : this.enable();
  }

  _loop() {
    if (!this.active) return;
    this._rafId = requestAnimationFrame(() => this._loop());

    if (!this.landmarker || this.videoEl.readyState < 2) return;
    const now = performance.now();
    if (this.videoEl.currentTime === this._lastVideoTime) return;
    this._lastVideoTime = this.videoEl.currentTime;

    let result;
    try {
      result = this.landmarker.detectForVideo(this.videoEl, now);
    } catch {
      return;
    }

    const landmarks = result?.landmarks?.[0];
    if (!landmarks || landmarks.length < 21) {
      this._prevPalmX = null;
      this._candidateFrames = 0;
      this._checkSequenceTimeout(now);
      return;
    }

    this._processLandmarks(landmarks, now);
  }

  _checkSequenceTimeout(now) {
    if (this._seqStep > 0 && now - this._seqTimestamp > GESTURE_CONFIG.countdownStepTimeoutMs) {
      this._seqStep = 0;
      this.callbacks.onStatus?.('手势就绪 · 握拳聚拢 / 张掌散开 / 3→2→1 放烟花', 1);
    }
  }

  _processLandmarks(lm, now) {
    this._checkSequenceTimeout(now);
    if (this._cooldown > 0) this._cooldown--;

    const wrist = lm[0];
    const indexMcp = lm[5];
    const middleMcp = lm[9];
    const pinkyMcp = lm[17];

    const palmScale = Math.max(0.001, dist2D(wrist, middleMcp));
    const handWidth = dist2D(indexMcp, pinkyMcp);
    const handSize = (palmScale + handWidth) * 0.5;
    if (handSize < GESTURE_CONFIG.minHandSize) return;

    // 1. 连续手掌左右移动 → 视角旋转；手掌大小（远近） → 镜头缩放
    const palmX = middleMcp.x;
    if (this._prevPalmX !== null) {
      const dx = palmX - this._prevPalmX;
      if (Math.abs(dx) > 0.004 && Math.abs(dx) < 0.16) {
        this.callbacks.onOrbit?.(-dx * 4.2);
      }
    }
    this._prevPalmX = palmX;

    // handSize 约 0.08(远) ~ 0.24(近) 映射到 zoom 1.28 ~ 0.78
    const targetZoom = Math.min(1.32, Math.max(0.75, 1.48 - handSize * 3.1));
    this._smoothZoom += (targetZoom - this._smoothZoom) * 0.12;
    this.callbacks.onZoom?.(this._smoothZoom);

    // 2. 计算手指伸展度与捏合比
    const tipIds = [8, 12, 16, 20];
    const pipIds = [6, 10, 14, 18];
    let extSum = 0;
    const extended = [];
    for (let i = 0; i < 4; i++) {
      const dTip = dist2D(wrist, lm[tipIds[i]]);
      const dPip = dist2D(wrist, lm[pipIds[i]]);
      const ratio = dTip / palmScale;
      extSum += ratio;
      extended.push(dTip > dPip * 1.12 && ratio > 1.38);
    }
    const avgExt = extSum / 4;
    const pinchDist = dist2D(lm[4], lm[8]) / palmScale;
    const countExt = extended.filter(Boolean).length;

    // 判定当前瞬时手势
    let gesture = 'none';
    if (pinchDist < GESTURE_CONFIG.pinchRatio && (extended[1] || extended[2])) {
      gesture = 'pinch';
    } else if (countExt === 3 && extended[0] && extended[1] && extended[2] && !extended[3]) {
      gesture = 'three';
    } else if (countExt === 2 && extended[0] && extended[1] && !extended[2] && !extended[3]) {
      gesture = 'two';
    } else if (countExt === 1 && extended[0] && !extended[1] && !extended[2] && !extended[3]) {
      gesture = 'one';
    } else if (avgExt < GESTURE_CONFIG.fistExtensionRatio && countExt === 0) {
      gesture = 'fist';
    } else if (avgExt > GESTURE_CONFIG.openExtensionRatio && countExt >= 4) {
      gesture = 'open';
    }

    // 连续 4 帧稳定才确认
    if (gesture === this._candidateGesture && gesture !== 'none') {
      this._candidateFrames++;
    } else {
      this._candidateGesture = gesture;
      this._candidateFrames = gesture === 'none' ? 0 : 1;
    }

    if (this._candidateFrames < GESTURE_CONFIG.stableFrames) return;
    if (this._cooldown > 0) return;

    // 3. 优先处理 3 → 2 → 1 烟花倒计时序列
    if (gesture === 'three') {
      if (this._seqStep !== 3) {
        this._seqStep = 3;
        this._seqTimestamp = now;
        this._cooldown = 12;
        this.callbacks.onCountdownStep?.(3, '稳住三指 · 准备烟花（接着比二指）');
      }
      return;
    }
    if (gesture === 'two' && this._seqStep === 3) {
      this._seqStep = 2;
      this._seqTimestamp = now;
      this._cooldown = 12;
      this.callbacks.onCountdownStep?.(2, '倒数二指 · 即将绽放（接着比一指）');
      return;
    }
    if (gesture === 'one' && this._seqStep === 2) {
      this._seqStep = 0;
      this._cooldown = GESTURE_CONFIG.cooldownFrames; // 严格冷却 30 帧
      this.callbacks.onCountdownStep?.(1, '一指点亮 · 照片烟花升空！');
      this.callbacks.onFireworkSequence?.();
      return;
    }

    // 4. 常规形态与照片手势
    if (gesture === 'fist') {
      this._cooldown = GESTURE_CONFIG.cooldownFrames;
      this.callbacks.onStatus?.('握拳 · 聚拢星河圣诞树', 1);
      this.callbacks.onGather?.();
    } else if (gesture === 'open') {
      this._cooldown = GESTURE_CONFIG.cooldownFrames;
      this.callbacks.onStatus?.('张掌 · 散开宇宙星云', 1);
      this.callbacks.onScatter?.();
    } else if (gesture === 'pinch') {
      this._cooldown = GESTURE_CONFIG.cooldownFrames;
      this.callbacks.onStatus?.('捏合 · 抓取星河照片', 1);
      this.callbacks.onPinchGrab?.();
    }
  }

  dispose() {
    this.disable(false);
    this.loader.dispose();
  }
}
