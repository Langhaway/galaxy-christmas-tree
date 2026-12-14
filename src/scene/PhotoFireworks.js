import * as THREE from 'three';
import { TREE_CONFIG } from '../config/themes.js';

/**
 * 照片粒子烟花秀（P0 核心记忆点）：
 * - 先在夜空执行 3 → 2 → 1 粒子倒计时
 * - 随后依次发射火箭尾迹升空，每张照片采样成 600 颗 HDR 彩色粒子（经 sRGB 缩略图取色）
 * - 在夜空中爆裂展开并定格成照片本身的构图与色彩，随后闪烁化为星尘飘散
 * - 尾声绽放祝福文字粒子烟花 + 双重礼花弹
 * - 全程使用预分配固定缓冲区，连续多轮零内存增长
 */

const PF_VERT = /* glsl */ `
  uniform float uPixelRatio;
  uniform float uPointScale;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    if (aAlpha <= 0.005) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float depth = max(-mvPos.z, 1.5);
    gl_PointSize = clamp((105.0 / depth) * aSize * uPointScale * uPixelRatio, 1.8, 24.0 * uPixelRatio);
  }
`;

const PF_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float core = exp(-r * r * 14.0);
    float halo = exp(-r * r * 4.5) * 0.52;
    float energy = core + halo;
    vec3 col = vColor * energy + vec3(core * 0.25);
    float a = clamp(vAlpha * energy, 0.0, 0.96);
    gl_FragColor = vec4(col * a, a);
  }
`;

const SAMPLES_PER_PHOTO = TREE_CONFIG.fireworkSamplesPerPhoto; // 600 颗/张
const MAX_SLOTS = 4; // 最多同时 4 朵照片烟花在空中叠加绽放
const ROCKET_TRAIL_POOL = 240;
const TOTAL_POOL = MAX_SLOTS * SAMPLES_PER_PHOTO + ROCKET_TRAIL_POOL;

export class PhotoFireworks {
  constructor() {
    this.positions = new Float32Array(TOTAL_POOL * 3);
    this.colors = new Float32Array(TOTAL_POOL * 3);
    this.sizes = new Float32Array(TOTAL_POOL);
    this.alphas = new Float32Array(TOTAL_POOL);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPointScale: { value: 1.0 },
      },
      vertexShader: PF_VERT,
      fragmentShader: PF_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 6;
    this.points.frustumCulled = false;

    // 复用缩略图采样画布
    this._sampleCanvas = document.createElement('canvas');
    this._sampleCtx = this._sampleCanvas.getContext('2d', {
      willReadFrequently: true,
      colorSpace: 'srgb',
    }) || this._sampleCanvas.getContext('2d', { willReadFrequently: true });

    // 4 个照片烟花槽位（固定复用）
    this.slots = Array.from({ length: MAX_SLOTS }, (_, slotIdx) => ({
      offset: slotIdx * SAMPLES_PER_PHOTO,
      active: false,
      phase: 'idle', // launch -> burst -> drift
      age: 0,
      launchDuration: 0.68,
      holdDuration: 2.35,
      driftDuration: 1.85,
      origin: new THREE.Vector3(),
      center: new THREE.Vector3(),
      rocketPos: new THREE.Vector3(),
      // 每颗采样粒子的目标位置与偏移速度
      tx: new Float32Array(SAMPLES_PER_PHOTO),
      ty: new Float32Array(SAMPLES_PER_PHOTO),
      tz: new Float32Array(SAMPLES_PER_PHOTO),
      vx: new Float32Array(SAMPLES_PER_PHOTO),
      vy: new Float32Array(SAMPLES_PER_PHOTO),
      vz: new Float32Array(SAMPLES_PER_PHOTO),
      rCol: new Float32Array(SAMPLES_PER_PHOTO),
      gCol: new Float32Array(SAMPLES_PER_PHOTO),
      bCol: new Float32Array(SAMPLES_PER_PHOTO),
      seed: new Float32Array(SAMPLES_PER_PHOTO),
      sampleCount: 0,
    }));

    // 火箭尾迹粒子池
    this.trailOffset = MAX_SLOTS * SAMPLES_PER_PHOTO;
    this.trailCursor = 0;
    this.trailAge = new Float32Array(ROCKET_TRAIL_POOL);
    this.trailLife = new Float32Array(ROCKET_TRAIL_POOL);
    this.trailVy = new Float32Array(ROCKET_TRAIL_POOL);

    this.isRunning = false;
    this._timers = [];
    this._slotCursor = 0;
    this._qualityScale = 1.0;
    this._sampleCache = new Map();
  }

  applyQuality(preset, pixelRatio) {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
    this.material.uniforms.uPointScale.value = preset.pointSizeScale;
    this._qualityScale = preset.fireworkScale || 1.0;
  }

  /**
   * 从照片缩略图采样 600 颗粒子（sRGB 取色，按构图坐标归一化）
   */
  async _samplePhoto(photoRecord) {
    const cacheKey = `${photoRecord.id}_${photoRecord.bytes || 0}`;
    if (this._sampleCache.has(cacheKey)) {
      return this._sampleCache.get(cacheKey);
    }

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = photoRecord.dataUrl;
    });

    const aspect = THREE.MathUtils.clamp((img.width || 4) / (img.height || 5), 0.65, 1.55);
    // 网格约 600 格，贴合照片原始比例
    const cols = Math.max(18, Math.round(Math.sqrt(SAMPLES_PER_PHOTO * aspect)));
    const rows = Math.max(18, Math.round(SAMPLES_PER_PHOTO / cols));
    this._sampleCanvas.width = cols;
    this._sampleCanvas.height = rows;

    const ctx = this._sampleCtx;
    ctx.clearRect(0, 0, cols, rows);
    ctx.drawImage(img, 0, 0, cols, rows);
    const data = ctx.getImageData(0, 0, cols, rows).data;

    const points = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = (y * cols + x) * 4;
        const r = data[idx] / 255;
        const g = data[idx + 1] / 255;
        const b = data[idx + 2] / 255;
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        // 归一化到 [-0.5, 0.5]
        const nx = (x + 0.5) / cols - 0.5;
        const ny = 0.5 - (y + 0.5) / rows;
        points.push({
          nx: nx * aspect,
          ny,
          // 适度提亮暗部 + HDR 发光系数，让夜空中的照片轮廓鲜活通透
          r: Math.pow(Math.max(r, 0.08), 0.85) * 1.95 + 0.18,
          g: Math.pow(Math.max(g, 0.08), 0.85) * 1.95 + 0.16,
          b: Math.pow(Math.max(b, 0.08), 0.85) * 1.95 + 0.18,
          luma,
        });
      }
    }

    // 截断或补足到最多 600 颗，优先均匀覆盖全图
    const sampled = [];
    const target = Math.min(SAMPLES_PER_PHOTO, points.length);
    const stride = points.length / target;
    for (let i = 0; i < target; i++) {
      sampled.push(points[Math.floor(i * stride)]);
    }

    // 控制缓存上限，防止长期内存增长
    if (this._sampleCache.size > 30) {
      this._sampleCache.clear();
    }
    this._sampleCache.set(cacheKey, sampled);
    return sampled;
  }

  /**
   * 发射一朵照片粒子烟花
   */
  async launchPhotoShell(photoRecord, skyCenter, cameraQuaternion, soundEngine) {
    let sampled;
    try {
      sampled = await this._samplePhoto(photoRecord);
    } catch {
      return;
    }

    const slot = this.slots[this._slotCursor];
    this._slotCursor = (this._slotCursor + 1) % MAX_SLOTS;

    slot.active = true;
    slot.phase = 'launch';
    slot.age = 0;
    slot.center.copy(skyCenter);
    slot.origin.set(skyCenter.x * 0.45, -4.7, skyCenter.z);
    slot.rocketPos.copy(slot.origin);

    const worldScale = 3.85;
    const activeSamples = Math.max(200, Math.floor(sampled.length * this._qualityScale));
    const stride = sampled.length / activeSamples;
    slot.sampleCount = activeSamples;

    const tmp = new THREE.Vector3();
    for (let i = 0; i < SAMPLES_PER_PHOTO; i++) {
      const pIdx = slot.offset + i;
      if (i >= activeSamples) {
        this.alphas[pIdx] = 0;
        continue;
      }
      const sp = sampled[Math.floor(i * stride)];
      // 略带立体弧面的照片粒子画卷，面向相机展开
      const arcZ = -(sp.nx * sp.nx + sp.ny * sp.ny) * 0.9;
      tmp.set(sp.nx * worldScale, sp.ny * worldScale, arcZ);
      if (cameraQuaternion) {
        tmp.applyQuaternion(cameraQuaternion);
      }

      slot.tx[i] = skyCenter.x + tmp.x;
      slot.ty[i] = skyCenter.y + tmp.y;
      slot.tz[i] = skyCenter.z + tmp.z;

      slot.vx[i] = (Math.random() - 0.5) * 1.15 + tmp.x * 0.12;
      slot.vy[i] = -0.35 - Math.random() * 0.75;
      slot.vz[i] = (Math.random() - 0.5) * 1.15;

      slot.rCol[i] = sp.r;
      slot.gCol[i] = sp.g;
      slot.bCol[i] = sp.b;
      slot.seed[i] = Math.random();

      const i3 = pIdx * 3;
      this.positions[i3] = skyCenter.x;
      this.positions[i3 + 1] = skyCenter.y;
      this.positions[i3 + 2] = skyCenter.z;
      this.colors[i3] = sp.r;
      this.colors[i3 + 1] = sp.g;
      this.colors[i3 + 2] = sp.b;
      this.sizes[pIdx] = 1.15 + sp.luma * 0.85;
      this.alphas[pIdx] = 0;
    }

    if (soundEngine) soundEngine.playFireworkLaunch();
    slot._soundEngine = soundEngine;
  }

  /**
   * 完整烟花秀编排：3 → 2 → 1 粒子倒计时 → 照片粒子烟花轮放 → 祝福文字烟花收尾
   */
  startShow({
    photos,
    camera,
    sparkBurst,
    paletteVecs,
    soundEngine,
    finaleText = 'MERRY CHRISTMAS',
    skipCountdown = false,
    onStageText = null,
    onComplete = null,
  }) {
    if (this.isRunning) return false;
    this.isRunning = true;
    this._clearTimers();

    const schedule = (ms, fn) => {
      const id = window.setTimeout(fn, ms);
      this._timers.push(id);
    };

    const getSkyPos = (dx, dy, dist = 12.2) => {
      const dir = new THREE.Vector3();
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();
      camera.getWorldDirection(dir);
      right.crossVectors(dir, camera.up).normalize();
      up.crossVectors(right, dir).normalize();
      return camera.position
        .clone()
        .addScaledVector(dir, dist)
        .addScaledVector(right, dx)
        .addScaledVector(up, dy);
    };

    const goldVec = paletteVecs[0] || new THREE.Vector3(2.4, 1.9, 1.0);
    const highVec = paletteVecs[2] || new THREE.Vector3(3.1, 2.7, 1.9);

    let cursorMs = 0;
    if (!skipCountdown) {
      const nums = ['3', '2', '1'];
      nums.forEach((num, idx) => {
        schedule(idx * 950, () => {
          onStageText?.(`烟花倒计时 · ${num}`);
          soundEngine?.playCountdownTick(idx === 2);
          sparkBurst.spawnTextFormation(num, getSkyPos(0, 1.8, 12.8), highVec, camera.quaternion, {
            maxPoints: 560,
            worldWidth: 4.8,
            holdDuration: 0.52,
            totalLife: 0.92,
          });
        });
      });
      cursorMs = 2850;
    }

    // 最多连续绽放 6 张照片烟花，收束在安全视窗范围内避免裁切
    const list = (photos || []).slice(0, 6);
    const offsets = [
      [-2.15, 1.35],
      [2.15, 1.55],
      [0.0, 1.75],
      [-2.05, 1.45],
      [2.05, 1.35],
      [0.0, 1.65],
    ];

    list.forEach((rec, i) => {
      schedule(cursorMs + i * 2150, () => {
        const [ox, oy] = offsets[i % offsets.length];
        onStageText?.(`照片烟花绽放 · ${rec.name || `第 ${i + 1} 帧`}`);
        this.launchPhotoShell(rec, getSkyPos(ox, oy, 13.0), camera.quaternion, soundEngine);
        // 搭配一朵外围小礼花增添层次
        schedule(680, () => {
          sparkBurst.spawnClassicShell(getSkyPos(ox * 1.15, oy + 0.5, 14.5), paletteVecs, 140);
        });
      });
    });

    const finaleMs = cursorMs + Math.max(1, list.length) * 2150 + 600;
    schedule(finaleMs, () => {
      onStageText?.(`星河礼赞 · ${finaleText}`);
      soundEngine?.playFireworkBoom();
      sparkBurst.spawnTextFormation(finaleText, getSkyPos(0, 1.65, 13.6), goldVec, camera.quaternion, {
        maxPoints: 950,
        worldWidth: 7.0,
        holdDuration: 1.55,
        totalLife: 2.75,
      });
      sparkBurst.spawnClassicShell(getSkyPos(-3.2, 1.9, 14.5), paletteVecs, 220);
      sparkBurst.spawnClassicShell(getSkyPos(3.2, 1.9, 14.5), paletteVecs, 220);
    });

    schedule(finaleMs + 3400, () => {
      this.isRunning = false;
      onStageText?.('');
      onComplete?.();
    });

    return true;
  }

  stopShow() {
    this._clearTimers();
    this.isRunning = false;
  }

  _clearTimers() {
    for (const id of this._timers) {
      window.clearTimeout(id);
    }
    this._timers = [];
  }

  _emitTrail(pos) {
    const idx = this.trailCursor;
    this.trailCursor = (this.trailCursor + 1) % ROCKET_TRAIL_POOL;
    const pIdx = this.trailOffset + idx;
    const i3 = pIdx * 3;
    this.positions[i3] = pos.x + (Math.random() - 0.5) * 0.08;
    this.positions[i3 + 1] = pos.y;
    this.positions[i3 + 2] = pos.z + (Math.random() - 0.5) * 0.08;
    this.colors[i3] = 2.9;
    this.colors[i3 + 1] = 2.2;
    this.colors[i3 + 2] = 1.2;
    this.sizes[pIdx] = 1.2 + Math.random() * 0.6;
    this.alphas[pIdx] = 0.95;
    this.trailAge[idx] = 0;
    this.trailLife[idx] = 0.38 + Math.random() * 0.2;
    this.trailVy[idx] = -0.6 - Math.random() * 0.7;
  }

  update(dt, elapsed) {
    let dirty = false;

    // 1. 更新照片烟花槽位
    for (const slot of this.slots) {
      if (!slot.active) continue;
      dirty = true;
      slot.age += dt;

      if (slot.phase === 'launch') {
        const t = Math.min(1, slot.age / slot.launchDuration);
        const ease = 1.0 - Math.pow(1.0 - t, 2.4);
        slot.rocketPos.lerpVectors(slot.origin, slot.center, ease);
        this._emitTrail(slot.rocketPos);
        this._emitTrail(slot.rocketPos);

        if (t >= 1.0) {
          slot.phase = 'burst';
          slot.age = 0;
          slot._soundEngine?.playFireworkBoom();
          // 初始化粒子在爆心位置，准备瞬间炸开到照片目标位置
          for (let i = 0; i < slot.sampleCount; i++) {
            const pIdx = slot.offset + i;
            const i3 = pIdx * 3;
            this.positions[i3] = slot.center.x + (Math.random() - 0.5) * 0.25;
            this.positions[i3 + 1] = slot.center.y + (Math.random() - 0.5) * 0.25;
            this.positions[i3 + 2] = slot.center.z + (Math.random() - 0.5) * 0.25;
            this.alphas[pIdx] = 1.0;
          }
        }
      } else if (slot.phase === 'burst') {
        const arrive = 1.0 - Math.exp(-dt * 6.8);
        for (let i = 0; i < slot.sampleCount; i++) {
          const pIdx = slot.offset + i;
          const i3 = pIdx * 3;
          this.positions[i3] += (slot.tx[i] - this.positions[i3]) * arrive;
          this.positions[i3 + 1] += (slot.ty[i] - this.positions[i3 + 1]) * arrive;
          this.positions[i3 + 2] += (slot.tz[i] - this.positions[i3 + 2]) * arrive;

          const shimmer = 0.84 + 0.16 * Math.sin(elapsed * 10.0 + slot.seed[i] * 36.0);
          this.alphas[pIdx] = shimmer;
        }
        if (slot.age >= slot.holdDuration) {
          slot.phase = 'drift';
          slot.age = 0;
        }
      } else if (slot.phase === 'drift') {
        const t = Math.min(1, slot.age / slot.driftDuration);
        for (let i = 0; i < slot.sampleCount; i++) {
          const pIdx = slot.offset + i;
          const i3 = pIdx * 3;
          slot.vy[i] -= 1.05 * dt;
          this.positions[i3] += slot.vx[i] * dt;
          this.positions[i3 + 1] += slot.vy[i] * dt;
          this.positions[i3 + 2] += slot.vz[i] * dt;
          const sparkle = 0.65 + 0.35 * Math.sin(elapsed * 16.0 + slot.seed[i] * 50.0);
          this.alphas[pIdx] = Math.pow(1.0 - t, 1.45) * sparkle;
        }
        if (t >= 1.0) {
          slot.active = false;
          for (let i = 0; i < slot.sampleCount; i++) {
            this.alphas[slot.offset + i] = 0;
          }
        }
      }
    }

    // 2. 更新火箭尾迹
    for (let i = 0; i < ROCKET_TRAIL_POOL; i++) {
      const pIdx = this.trailOffset + i;
      if (this.alphas[pIdx] <= 0.005) continue;
      dirty = true;
      this.trailAge[i] += dt;
      const t = this.trailAge[i] / this.trailLife[i];
      if (t >= 1.0) {
        this.alphas[pIdx] = 0;
        continue;
      }
      this.positions[pIdx * 3 + 1] += this.trailVy[i] * dt;
      this.alphas[pIdx] = (1.0 - t) * 0.9;
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.aColor.needsUpdate = true;
      this.geometry.attributes.aSize.needsUpdate = true;
      this.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }

  dispose() {
    this._clearTimers();
    this._sampleCache.clear();
    this.geometry.dispose();
    this.material.dispose();
  }
}
