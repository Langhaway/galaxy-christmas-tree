import * as THREE from 'three';

/**
 * 固定内存池粒子特效引擎：
 * - 点击星光爆裂（SparkBurst）
 * - 夜空文字粒子烟花 / 3→2→1 粒子倒计时（复用离屏 Canvas 采样，零内存增长）
 * - 经典菊花礼花弹
 */

const SPARK_VERT = /* glsl */ `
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
    float depth = max(-mvPos.z, 1.2);
    gl_PointSize = clamp((88.0 / depth) * aSize * uPointScale * uPixelRatio, 1.5, 24.0 * uPixelRatio);
  }
`;

const SPARK_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float core = exp(-r * r * 18.0);
    float halo = exp(-r * r * 5.2) * 0.58;
    float i = core + halo;
    vec3 col = vColor * i + vec3(core * 0.45);
    float a = clamp(vAlpha * i, 0.0, 0.95);
    gl_FragColor = vec4(col * a, a);
  }
`;

const MAX_SPARKS = 4600;

export class SparkBurst {
  constructor() {
    this.positions = new Float32Array(MAX_SPARKS * 3);
    this.colors = new Float32Array(MAX_SPARKS * 3);
    this.sizes = new Float32Array(MAX_SPARKS);
    this.alphas = new Float32Array(MAX_SPARKS);

    // 物理状态（预分配数组，0 GC）
    this.vx = new Float32Array(MAX_SPARKS);
    this.vy = new Float32Array(MAX_SPARKS);
    this.vz = new Float32Array(MAX_SPARKS);
    this.tx = new Float32Array(MAX_SPARKS);
    this.ty = new Float32Array(MAX_SPARKS);
    this.tz = new Float32Array(MAX_SPARKS);
    this.age = new Float32Array(MAX_SPARKS);
    this.life = new Float32Array(MAX_SPARKS);
    this.mode = new Uint8Array(MAX_SPARKS); // 0=空闲, 1=自由爆裂, 2=文字成型后飘散
    this.holdTime = new Float32Array(MAX_SPARKS);
    this.cursor = 0;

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
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 5;
    this.points.frustumCulled = false;

    // 复用文字采样画布
    this._textCanvas = document.createElement('canvas');
    this._textCanvas.width = 512;
    this._textCanvas.height = 160;
    this._textCtx = this._textCanvas.getContext('2d', { willReadFrequently: true });
    this._hasActive = false;
  }

  applyQuality(preset, pixelRatio) {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
    this.material.uniforms.uPointScale.value = preset.pointSizeScale;
  }

  _allocIndex() {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_SPARKS;
    return idx;
  }

  /**
   * 点击/交互星尘爆裂
   */
  spawnClickBurst(origin, paletteVecs, count = 110) {
    for (let i = 0; i < count; i++) {
      const idx = this._allocIndex();
      const i3 = idx * 3;
      this.positions[i3] = origin.x;
      this.positions[i3 + 1] = origin.y;
      this.positions[i3 + 2] = origin.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.4 + Math.random() * 4.4;
      this.vx[idx] = Math.sin(phi) * Math.cos(theta) * speed;
      this.vy[idx] = Math.cos(phi) * speed + 0.85;
      this.vz[idx] = Math.sin(phi) * Math.sin(theta) * speed;

      const col = paletteVecs[i % paletteVecs.length];
      this.colors[i3] = col.x * 1.15;
      this.colors[i3 + 1] = col.y * 1.15;
      this.colors[i3 + 2] = col.z * 1.15;

      this.sizes[idx] = 0.8 + Math.random() * 1.3;
      this.alphas[idx] = 1.0;
      this.age[idx] = 0;
      this.life[idx] = 0.9 + Math.random() * 0.85;
      this.mode[idx] = 1;
    }
    this._hasActive = true;
  }

  /**
   * 空中礼花绽放
   */
  spawnClassicShell(origin, paletteVecs, count = 240) {
    for (let i = 0; i < count; i++) {
      const idx = this._allocIndex();
      const i3 = idx * 3;
      this.positions[i3] = origin.x;
      this.positions[i3 + 1] = origin.y;
      this.positions[i3 + 2] = origin.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const ring = i % 3 === 0 ? 1.0 : 0.62 + Math.random() * 0.45;
      const speed = (3.4 + Math.random() * 2.2) * ring;

      this.vx[idx] = Math.sin(phi) * Math.cos(theta) * speed;
      this.vy[idx] = Math.cos(phi) * speed;
      this.vz[idx] = Math.sin(phi) * Math.sin(theta) * speed;

      const col = paletteVecs[(i + Math.floor(Math.random() * 2)) % paletteVecs.length];
      this.colors[i3] = col.x * 1.3;
      this.colors[i3 + 1] = col.y * 1.3;
      this.colors[i3 + 2] = col.z * 1.3;

      this.sizes[idx] = 1.0 + Math.random() * 1.4;
      this.alphas[idx] = 1.0;
      this.age[idx] = 0;
      this.life[idx] = 1.55 + Math.random() * 0.95;
      this.mode[idx] = 1;
    }
    this._hasActive = true;
  }

  /**
   * 3D 粒子文字烟花 / 粒子倒计时（面向相机展开）
   */
  spawnTextFormation(text, centerPos, colorVec, cameraQuaternion, {
    maxPoints = 700,
    worldWidth = 7.4,
    holdDuration = 0.85,
    totalLife = 1.75,
  } = {}) {
    const ctx = this._textCtx;
    const w = this._textCanvas.width;
    const h = this._textCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const fontSize = text.length <= 2 ? 124 : text.length <= 6 ? 88 : 58;
    ctx.font = `700 ${fontSize}px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, w / 2, h / 2 + 4);

    const img = ctx.getImageData(0, 0, w, h).data;
    const coords = [];
    const step = text.length <= 2 ? 3 : 2;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (img[(y * w + x) * 4 + 3] > 120) {
          coords.push([x, y]);
        }
      }
    }
    if (!coords.length) return;

    // 均匀抽样到 maxPoints
    const sampleCount = Math.min(maxPoints, coords.length);
    const stride = coords.length / sampleCount;
    const scale = worldWidth / w;
    const localVec = new THREE.Vector3();

    for (let i = 0; i < sampleCount; i++) {
      const [px, py] = coords[Math.floor(i * stride)];
      localVec.set(
        (px - w / 2) * scale,
        (h / 2 - py) * scale,
        (Math.random() - 0.5) * 0.25
      );
      if (cameraQuaternion) {
        localVec.applyQuaternion(cameraQuaternion);
      }

      const idx = this._allocIndex();
      const i3 = idx * 3;
      this.positions[i3] = centerPos.x + (Math.random() - 0.5) * 0.4;
      this.positions[i3 + 1] = centerPos.y + (Math.random() - 0.5) * 0.4;
      this.positions[i3 + 2] = centerPos.z + (Math.random() - 0.5) * 0.4;

      this.tx[idx] = centerPos.x + localVec.x;
      this.ty[idx] = centerPos.y + localVec.y;
      this.tz[idx] = centerPos.z + localVec.z;

      this.vx[idx] = (Math.random() - 0.5) * 1.4;
      this.vy[idx] = -0.35 - Math.random() * 0.9;
      this.vz[idx] = (Math.random() - 0.5) * 1.4;

      const boost = 1.15 + Math.random() * 0.45;
      this.colors[i3] = colorVec.x * boost;
      this.colors[i3 + 1] = colorVec.y * boost;
      this.colors[i3 + 2] = colorVec.z * boost;

      this.sizes[idx] = text.length <= 2 ? 1.55 + Math.random() * 0.8 : 1.2 + Math.random() * 0.7;
      this.alphas[idx] = 1.0;
      this.age[idx] = 0;
      this.holdTime[idx] = holdDuration;
      this.life[idx] = totalLife + Math.random() * 0.35;
      this.mode[idx] = 2;
    }
    this._hasActive = true;
  }

  update(dt) {
    if (!this._hasActive) return;
    let anyAlive = false;
    const drag = Math.exp(-dt * 2.15);
    const arrive = 1.0 - Math.exp(-dt * 9.5);

    for (let i = 0; i < MAX_SPARKS; i++) {
      const m = this.mode[i];
      if (m === 0) continue;

      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1.0) {
        this.mode[i] = 0;
        this.alphas[i] = 0;
        continue;
      }

      anyAlive = true;
      const i3 = i * 3;
      if (m === 1) {
        this.vx[i] *= drag;
        this.vy[i] = this.vy[i] * drag - 2.2 * dt;
        this.vz[i] *= drag;
        this.positions[i3] += this.vx[i] * dt;
        this.positions[i3 + 1] += this.vy[i] * dt;
        this.positions[i3 + 2] += this.vz[i] * dt;
        this.alphas[i] = Math.pow(1.0 - t, 1.35);
      } else if (m === 2) {
        if (this.age[i] < this.holdTime[i]) {
          // 快速聚合成文字并轻微闪烁悬停
          this.positions[i3] += (this.tx[i] - this.positions[i3]) * arrive;
          this.positions[i3 + 1] += (this.ty[i] - this.positions[i3 + 1]) * arrive;
          this.positions[i3 + 2] += (this.tz[i] - this.positions[i3 + 2]) * arrive;
          this.alphas[i] = Math.min(1.0, this.age[i] * 7.0) * (0.85 + 0.15 * Math.sin(this.age[i] * 24.0 + i));
        } else {
          // 保持结束后温柔坠落化星
          this.vy[i] -= 1.4 * dt;
          this.positions[i3] += this.vx[i] * dt;
          this.positions[i3 + 1] += this.vy[i] * dt;
          this.positions[i3 + 2] += this.vz[i] * dt;
          const fadeT = (this.age[i] - this.holdTime[i]) / Math.max(0.01, this.life[i] - this.holdTime[i]);
          this.alphas[i] = Math.pow(Math.max(0, 1.0 - fadeT), 1.4);
        }
      }
    }

    this._hasActive = anyAlive;
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
