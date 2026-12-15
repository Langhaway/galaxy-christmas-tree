import * as THREE from 'three';
import { TREE_CONFIG } from '../config/themes.js';

/**
 * 电影级分层松枝圣诞树 v3（融合视频 1 松枝轮廓 + 粒子爱心 + 礼盒开场 + 原有立体装饰）：
 * - L0 底座：12 层星尘涟漪反射环（半径 3.4~7.2，y 抖动 <0.05，颜色压暗 ×0.5）
 * - L1 树体：11 层阶梯状松枝轮廓（Tiered Pine Boughs，枝梢自然下垂 + 内暗外亮层次）
 * - L3 流苏：枝尖银白/粉金高光垂须
 * - L4 双态树顶：默认「3D 流动粒子镂空爱心 ♥ + 横向电影拉丝光斑」，支持一键切换「挤出五角星 ★」
 * - L4b 中心 3D 发光礼盒：位于树底中央，支持开场盒盖掀开 + 内部爆发横向电影光斑
 * - L7 立体装饰：78 个 InstancedMesh 彩球/礼盒/拐杖糖（支持开/关，纯净粉树态更通透）
 * - L5 飘雪：1200 颗（gl_PointSize 严格 <= 26）
 */

const TREE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uScatter;   // 0=聚在礼盒/树体, 1=开场横向星云炸散
  uniform float uForm;      // 0=未成型, 1=分层松枝树凝聚完成
  uniform float uMorph;     // 0=树态, 1=宇宙星云态
  uniform float uPointScale;
  uniform float uPixelRatio;
  uniform vec3 uPalette[5];

  attribute vec3 aNebula;
  attribute vec3 aCloud;    // 开场礼盒炸出的横向星尘云坐标
  attribute float aSize;
  attribute float aSeed;
  attribute float aColorIdx;
  attribute float aLayer;   // 0=L0底座, 1=L1松枝树体, 2=L3枝梢流苏, 3=L1b星光尘
  attribute float aNormY;
  attribute float aShade;   // 枝内暗/枝外亮 深度明暗系数（0.45~1.35）

  varying vec3 vColor;
  varying float vAlpha;

  vec3 pickPalette(float idx) {
    int i = int(floor(idx + 0.5));
    if (i == 0) return uPalette[0];
    if (i == 1) return uPalette[1];
    if (i == 2) return uPalette[2];
    if (i == 3) return uPalette[3];
    return uPalette[4];
  }

  void main() {
    vec3 treePos = position;

    // L3 枝梢流苏轻微垂荡
    if (aLayer > 1.5 && aLayer < 2.5) {
      treePos.x += sin(uTime * 1.4 + aSeed * 18.0) * 0.045;
      treePos.z += cos(uTime * 1.15 + aSeed * 14.0) * 0.04;
      treePos.y -= abs(sin(uTime * 0.85 + aSeed * 9.0)) * 0.028;
    }

    // L0 底座星尘涟漪呼吸
    if (aLayer < 0.5) {
      float distR = length(treePos.xz);
      treePos.y += sin(distR * 2.8 - uTime * 1.15 + aSeed * 6.28) * 0.022;
    }

    // L1b 外围微光慢浮
    if (aLayer > 2.5) {
      treePos.y += sin(uTime * 0.75 + aSeed * 25.0) * 0.14;
      treePos.x += cos(uTime * 0.55 + aSeed * 19.0) * 0.09;
    }

    // 电影叙事开场：礼盒爆心 -> 横向星云炸散(uScatter) -> 自下而上分层凝聚成松枝树(uForm)
    vec3 burstOrigin = vec3(0.0, -3.6, 0.0);
    float scatterEase = smoothstep(0.0, 1.0, uScatter);

    // 按高度错峰凝聚，呈现星尘从树冠/树干逐层织就的魔法感
    float stagger = clamp((uForm * 1.38 - (1.0 - aNormY) * 0.38), 0.0, 1.0);
    float formEase = stagger * stagger * (3.0 - 2.0 * stagger);

    vec3 cloudPos = mix(burstOrigin, aCloud, scatterEase);
    // 星云态轻微水平旋涡
    float cSpin = (1.0 - formEase) * (uTime * 0.35 + aSeed * 2.4);
    float csC = cos(cSpin);
    float snC = sin(cSpin);
    cloudPos.xz = mat2(csC, -snC, snC, csC) * cloudPos.xz;

    vec3 cinePos = mix(cloudPos, treePos, formEase);
    // 凝聚瞬间附带轻盈螺旋收束
    float gatherSwirl = sin(formEase * 3.14159265) * (1.1 + aSeed * 1.3);
    float csG = cos(gatherSwirl);
    float snG = sin(gatherSwirl);
    cinePos.xz = mat2(csG, -snG, snG, csG) * cinePos.xz;

    // 常规交互：树体 <-> 宇宙星云态
    float morph = clamp(uMorph, 0.0, 1.0);
    vec3 pos = mix(cinePos, aNebula, morph);
    float mSwirl = sin(morph * 3.14159265) * (1.1 + aSeed * 1.9) + morph * uTime * (0.06 + aSeed * 0.12);
    float csM = cos(mSwirl);
    float snM = sin(mSwirl);
    pos.xz = mat2(csM, -snM, snM, csM) * pos.xz;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(-mvPos.z, 1.5);
    float visMask = max(scatterEase, formEase);
    float sizeCoeff = (aLayer > 2.5) ? 70.0 : 80.0;
    float pSize = (sizeCoeff / depth) * aSize * uPointScale * uPixelRatio * mix(0.4, 1.0, visMask);
    gl_PointSize = clamp(pSize, 1.1, 24.0 * uPixelRatio);

    // 颜色与松枝明暗纵深
    vec3 baseCol = pickPalette(aColorIdx) * aShade;
    float twinkle = 0.5 + 0.5 * sin(uTime * (1.9 + aSeed * 3.8) + aSeed * 43.1);
    float sparkle = pow(twinkle, 4.0);

    if (aLayer < 0.5) {
      // L0 底座涟漪：压暗 ×0.5，在凝聚后优雅显现
      baseCol *= 0.52;
      vAlpha = (0.08 + 0.16 * twinkle) * formEase * mix(1.0, 0.42, morph);
    } else if (aLayer > 2.5) {
      baseCol *= (1.0 + 0.55 * sparkle);
      vAlpha = (0.09 + 0.25 * sparkle) * visMask;
    } else {
      // L1/L3 松枝：外亮内暗，枝梢自带银白粉霜微闪
      baseCol *= (0.86 + 0.48 * sparkle);
      vAlpha = (0.09 + 0.29 * twinkle) * visMask;
    }

    if (aLayer > 0.5 && aLayer < 2.5) {
      baseCol *= mix(0.88, 1.24, aNormY);
    }

    vColor = baseCol;
  }
`;

const TREE_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float core = exp(-r * r * 24.0);
    float halo = exp(-r * r * 6.8) * 0.52;
    float intensity = core + halo;
    vec3 col = vColor * intensity + vec3(core * 0.36);
    float alpha = clamp(vAlpha * intensity, 0.0, 0.86);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

const HEART_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;

  attribute float aSeed;
  attribute float aSize;
  attribute float aIsRim;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    // 粒子爱心由外向内优雅凝聚 + 细腻心跳呼吸
    float ease = smoothstep(0.0, 1.0, uReveal);
    float beat = 1.0 + 0.045 * sin(uTime * 2.4) + 0.02 * sin(uTime * 4.8);
    float swirl = (1.0 - ease) * (3.2 + aSeed * 2.5);
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec3 spread = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs) * mix(2.4, beat, ease);
    spread.y += (1.0 - ease) * (aSeed - 0.5) * 1.4;
    // 轮廓微颤星光
    spread.x += sin(uTime * 2.6 + aSeed * 20.0) * 0.018;
    spread.y += cos(uTime * 2.1 + aSeed * 16.0) * 0.018;

    vec4 mvPos = modelViewMatrix * vec4(spread, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(-mvPos.z, 1.5);
    gl_PointSize = clamp((76.0 / depth) * aSize * uPointScale * uPixelRatio, 1.4, 20.0 * uPixelRatio);

    float tw = 0.5 + 0.5 * sin(uTime * (2.5 + aSeed * 4.0) + aSeed * 37.0);
    vColor = mix(uColor, uCoreColor * 0.42, aIsRim * 0.55 + pow(tw, 4.0) * 0.45);
    vAlpha = (0.35 + 0.58 * tw) * ease;
  }
`;

const HEART_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float core = exp(-r * r * 20.0);
    float halo = exp(-r * r * 5.8) * 0.55;
    float e = core + halo;
    vec3 col = vColor * e + vec3(core * 0.42);
    gl_FragColor = vec4(col * vAlpha, clamp(vAlpha * e, 0.0, 0.95));
  }
`;

const SNOW_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPointScale;
  attribute float aSize;
  attribute float aSeed;
  attribute float aSpeed;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float spanY = 18.0;
    p.y = mod(p.y - uTime * aSpeed + 9.0, spanY) - 9.0;
    p.x += sin(uTime * 0.55 + aSeed * 19.0) * 0.75;
    p.z += cos(uTime * 0.48 + aSeed * 13.0) * 0.65;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(-mvPos.z, 1.2);
    gl_PointSize = min((58.0 / depth) * aSize * uPointScale * uPixelRatio, 26.0);

    float fadeY = smoothstep(-9.0, -6.5, p.y) * smoothstep(9.0, 6.2, p.y);
    vAlpha = (0.24 + 0.38 * (0.5 + 0.5 * sin(uTime * 1.4 + aSeed * 30.0))) * fadeY;
  }
`;

const SNOW_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float soft = smoothstep(0.5, 0.04, r);
    vec3 col = vec3(1.15, 1.22, 1.38) * soft;
    gl_FragColor = vec4(col * vAlpha, vAlpha * soft);
  }
`;

/**
 * 程序化生成带电影横向拉丝（Anamorphic Lens Flare）的径向光晕贴图
 */
export function createAnamorphicFlareTexture() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const cx = w / 2;
  const cy = h / 2;

  // 中心柔和径向核
  const rad = ctx.createRadialGradient(cx, cy, 0, cx, cy, h * 0.48);
  rad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  rad.addColorStop(0.16, 'rgba(255, 224, 240, 0.85)');
  rad.addColorStop(0.45, 'rgba(255, 155, 205, 0.25)');
  rad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // 标志性电影横向变形镜头拉丝光束
  const streak = ctx.createLinearGradient(0, cy, w, cy);
  streak.addColorStop(0.0, 'rgba(255, 165, 215, 0)');
  streak.addColorStop(0.24, 'rgba(255, 180, 224, 0.28)');
  streak.addColorStop(0.44, 'rgba(255, 232, 246, 0.85)');
  streak.addColorStop(0.50, 'rgba(255, 255, 255, 1.0)');
  streak.addColorStop(0.56, 'rgba(255, 232, 246, 0.85)');
  streak.addColorStop(0.76, 'rgba(255, 180, 224, 0.28)');
  streak.addColorStop(1.0, 'rgba(255, 165, 215, 0)');

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = streak;
  ctx.fillRect(0, cy - 3, w, 6);
  ctx.globalAlpha = 0.42;
  ctx.fillRect(0, cy - 12, w, 24);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarHaloTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  grad.addColorStop(0.0, 'rgba(255, 252, 244, 1.0)');
  grad.addColorStop(0.15, 'rgba(255, 224, 238, 0.82)');
  grad.addColorStop(0.42, 'rgba(255, 175, 215, 0.26)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? cx * 0.96 : cx * 0.56;
    const width = i % 2 === 0 ? 4 : 2.5;
    const ray = ctx.createLinearGradient(-len, 0, len, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)');
    ray.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,250,240,0.72)' : 'rgba(255,235,244,0.34)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.fillRect(-len, -width / 2, len * 2, width);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function sampleNebulaPoint(isOuterHalo = false) {
  if (isOuterHalo || Math.random() < 0.26) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const rad = 5.5 + Math.pow(Math.random(), 0.65) * 9.5;
    return [
      rad * Math.sin(phi) * Math.cos(theta),
      rad * Math.cos(phi) * 0.68,
      rad * Math.sin(phi) * Math.sin(theta),
    ];
  }
  const arm = Math.floor(Math.random() * 3);
  const r = Math.pow(Math.random(), 0.72) * 11.2 + 0.65;
  const angle = (arm / 3) * Math.PI * 2 + r * 0.44 + (Math.random() - 0.5) * (0.48 + r * 0.04);
  const y = (Math.random() - 0.5) * (1.85 * Math.exp(-r * 0.14) + 0.35);
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
}

/**
 * 开场横向粉白星云云团（对应视频 1 `light.scatter()`）
 */
function sampleScatterCloud() {
  const angle = Math.random() * Math.PI * 2;
  const rad = Math.pow(Math.random(), 0.58) * 9.2;
  const x = Math.cos(angle) * rad * 1.15;
  const z = Math.sin(angle) * rad * 0.85;
  const y = -0.35 + (Math.random() - 0.5) * (2.6 * Math.exp(-rad * 0.16) + 0.75);
  return [x, y, z];
}

export class TreeParticles {
  constructor(theme) {
    this.group = new THREE.Group();
    this.theme = theme;
    this.topperMode = 'heart'; // 默认视频 1/2 同款「粒子爱心」，可一键切「五角星」
    this.ornamentsEnabled = true;

    this._buildLayeredParticles(theme);
    this._buildTopHeartAndStar(theme);
    this._buildHeroGiftBox(theme);
    this._buildInstancedOrnaments(theme);
    this._buildSnow();
  }

  _buildLayeredParticles(theme) {
    const {
      height: H,
      radius: R,
      baseY,
      boughTiers,
      masterTreeCount,
      masterBaseCount,
      masterAuraCount,
    } = TREE_CONFIG;

    const paletteVecs = theme.palette.map((c) => new THREE.Vector3(c[0], c[1], c[2]));

    this.particleUniforms = {
      uTime: { value: 0 },
      uScatter: { value: 0 },
      uForm: { value: 0 },
      uMorph: { value: 0 },
      uPointScale: { value: 1.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uPalette: { value: paletteVecs },
    };

    const makeMaterial = () =>
      new THREE.ShaderMaterial({
        uniforms: this.particleUniforms,
        vertexShader: TREE_VERT,
        fragmentShader: TREE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

    this.treeGeo = this._createTieredPineGeometry(masterTreeCount, H, R, baseY, boughTiers);
    this.treeMat = makeMaterial();
    this.treePoints = new THREE.Points(this.treeGeo, this.treeMat);
    this.treePoints.renderOrder = 2;
    this.treePoints.frustumCulled = false;
    this.group.add(this.treePoints);

    this.baseGeo = this._createBaseGeometry(masterBaseCount, baseY);
    this.baseMat = makeMaterial();
    this.basePoints = new THREE.Points(this.baseGeo, this.baseMat);
    this.basePoints.renderOrder = 2;
    this.basePoints.frustumCulled = false;
    this.group.add(this.basePoints);

    this.auraGeo = this._createAuraGeometry(masterAuraCount, H, R, baseY);
    this.auraMat = makeMaterial();
    this.auraPoints = new THREE.Points(this.auraGeo, this.auraMat);
    this.auraPoints.renderOrder = 2;
    this.auraPoints.frustumCulled = false;
    this.group.add(this.auraPoints);
  }

  /**
   * 11 层真实松枝冠层粒子建模（Tiered Pine Boughs）：
   * 每层拥有放射状下垂树枝、外缘高亮松针、枝间自然暗部空隙，完美复刻视频 1 羽毛松树质感！
   */
  _createTieredPineGeometry(count, H, R, baseY, tiers) {
    const positions = new Float32Array(count * 3);
    const nebula = new Float32Array(count * 3);
    const cloud = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorIdx = new Float32Array(count);
    const layers = new Float32Array(count);
    const normYs = new Float32Array(count);
    const shades = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // 面积加权高度采样，底部宽阔饱满、顶部尖挺轻盈
      const u = Math.random();
      const yNorm = 1.0 - Math.sqrt(1.0 - u);

      // 映射到 11 层阶梯松枝（每层拥有独立的展开半径波峰与下垂弧度）
      const tierFloat = yNorm * tiers;
      const tierIdx = Math.min(tiers - 1, Math.floor(tierFloat));
      const inTier = tierFloat - tierIdx; // 0=该层下缘外展处, 1=该层上缘收束处

      // 真实松树锯齿外轮廓：每层底部外展宽（1.16x），顶部内收（0.64x），形成清晰枝冠分层
      const coneEnvelope = R * Math.pow(1.0 - yNorm, 0.96) + 0.08;
      const tierFlare = 0.64 + 0.54 * Math.pow(1.0 - inTier, 0.72);
      const maxBranchR = coneEnvelope * tierFlare;

      // 每层有 6~10 根主松枝放射状排布，层间交错旋转避免对齐成竖条
      const branchCount = Math.max(5, Math.round(10 - yNorm * 4.5));
      const branchSlot = Math.floor(Math.random() * branchCount);
      const tierRotOffset = tierIdx * 1.18;
      const branchAngle = (branchSlot / branchCount) * Math.PI * 2 + tierRotOffset;

      // 沿单根松枝的径向分布：核心暗影树心 + 丰盈中段 + 高亮羽毛枝梢
      const isCore = Math.random() < 0.20;
      const radialT = isCore
        ? Math.pow(Math.random(), 0.8) * 0.45
        : 0.35 + Math.pow(Math.random(), 0.62) * 0.68;

      const r = maxBranchR * radialT;
      // 枝叶宽展抖动：越靠外枝越宽，形成蓬松羽毛松针簇
      const spreadAngle = (Math.random() - 0.5) * (0.44 + radialT * 0.42);
      const angle = branchAngle + spreadAngle;

      // 松枝自然重力下垂曲线（越靠枝梢下垂越明显）
      const boughDroop = Math.pow(radialT, 1.85) * (0.48 * (1.0 - yNorm * 0.55));
      const foliageThickness = (Math.random() - 0.5) * (0.34 * (1.0 - yNorm * 0.35));
      let y = baseY + 0.35 + yNorm * (H - 0.35) - boughDroop + foliageThickness;

      // 外侧 11% 枝梢垂须流苏
      let layer = 1.0;
      if (radialT > 0.86 && Math.random() < TREE_CONFIG.tasselRatio * 2.2 && yNorm < 0.94) {
        layer = 2.0;
        y -= Math.sin(Math.random() * Math.PI) * TREE_CONFIG.tasselAmp;
      }

      const i3 = i * 3;
      positions[i3] = Math.cos(angle) * r;
      positions[i3 + 1] = y;
      positions[i3 + 2] = Math.sin(angle) * r;

      const nb = sampleNebulaPoint(false);
      nebula[i3] = nb[0];
      nebula[i3 + 1] = nb[1];
      nebula[i3 + 2] = nb[2];

      const cl = sampleScatterCloud();
      cloud[i3] = cl[0];
      cloud[i3 + 1] = cl[1];
      cloud[i3 + 2] = cl[2];

      // 松枝明暗纵深：内芯深暗（0.48），中段柔粉/暖金（0.95），枝梢极亮银白高光（1.35）
      const tipMask = THREE.MathUtils.smoothstep(radialT, 0.72, 1.02);
      shades[i] = isCore ? 0.46 + Math.random() * 0.25 : 0.78 + tipMask * 0.58;

      const roll = Math.random();
      let cIdx = 0;
      if (isCore) {
        cIdx = roll < 0.68 ? 3 : 1; // 暗部阴影色，拉出立体松枝空隙
      } else if (tipMask > 0.65 && roll < 0.62) {
        cIdx = 2; // 枝梢银白高光霜
      } else if (roll < 0.48) {
        cIdx = 0; // 主光色
      } else if (roll < 0.78) {
        cIdx = 1; // 主色
      } else {
        cIdx = 4; // 星芒点缀
      }

      colorIdx[i] = cIdx;
      sizes[i] = layer > 1.5
        ? 0.95 + Math.random() * 1.15
        : (cIdx === 2 ? 0.95 + Math.random() * 1.35 : 0.58 + Math.random() * 0.95);
      seeds[i] = Math.random();
      layers[i] = layer;
      normYs[i] = yNorm;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aNebula', new THREE.BufferAttribute(nebula, 3));
    geo.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColorIdx', new THREE.BufferAttribute(colorIdx, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geo.setAttribute('aNormY', new THREE.BufferAttribute(normYs, 1));
    geo.setAttribute('aShade', new THREE.BufferAttribute(shades, 1));
    return geo;
  }

  _createBaseGeometry(count, baseY) {
    const positions = new Float32Array(count * 3);
    const nebula = new Float32Array(count * 3);
    const cloud = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorIdx = new Float32Array(count);
    const layers = new Float32Array(count);
    const normYs = new Float32Array(count);
    const shades = new Float32Array(count);

    const ringCount = 12;
    for (let i = 0; i < count; i++) {
      const ring = i % ringCount;
      const ringT = ring / (ringCount - 1);
      const ringRadius = 2.1 + ringT * 5.0 + (Math.random() - 0.5) * 0.26;
      const angle = Math.random() * Math.PI * 2;
      const y = baseY - 0.06 + (Math.random() - 0.5) * 0.085;

      const i3 = i * 3;
      positions[i3] = Math.cos(angle) * ringRadius;
      positions[i3 + 1] = y;
      positions[i3 + 2] = Math.sin(angle) * ringRadius;

      const nb = sampleNebulaPoint(true);
      nebula[i3] = nb[0]; nebula[i3 + 1] = nb[1]; nebula[i3 + 2] = nb[2];

      const cl = sampleScatterCloud();
      cloud[i3] = cl[0]; cloud[i3 + 1] = cl[1] - 2.2; cloud[i3 + 2] = cl[2];

      sizes[i] = (0.68 + Math.random() * 0.88) * (1.12 - ringT * 0.36);
      seeds[i] = Math.random();
      colorIdx[i] = Math.random() < 0.65 ? 0 : (Math.random() < 0.5 ? 2 : 1);
      layers[i] = 0.0;
      normYs[i] = 0.05;
      shades[i] = 0.95 - ringT * 0.35;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aNebula', new THREE.BufferAttribute(nebula, 3));
    geo.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColorIdx', new THREE.BufferAttribute(colorIdx, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geo.setAttribute('aNormY', new THREE.BufferAttribute(normYs, 1));
    geo.setAttribute('aShade', new THREE.BufferAttribute(shades, 1));
    return geo;
  }

  _createAuraGeometry(count, H, R, baseY) {
    const positions = new Float32Array(count * 3);
    const nebula = new Float32Array(count * 3);
    const cloud = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorIdx = new Float32Array(count);
    const layers = new Float32Array(count);
    const normYs = new Float32Array(count);
    const shades = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      if (Math.random() < 0.58) {
        const yNorm = Math.random();
        const r = (R * Math.pow(1.0 - yNorm, 0.95) + 0.65) * (1.0 + Math.random() * 0.65);
        const angle = Math.random() * Math.PI * 2;
        positions[i3] = Math.cos(angle) * r;
        positions[i3 + 1] = baseY + yNorm * (H + 1.0);
        positions[i3 + 2] = Math.sin(angle) * r;
        normYs[i] = yNorm;
      } else {
        const theta = Math.random() * Math.PI * 2;
        const rad = 7.5 + Math.random() * 14.5;
        positions[i3] = Math.cos(theta) * rad;
        positions[i3 + 1] = (Math.random() - 0.45) * 14.5;
        positions[i3 + 2] = Math.sin(theta) * rad - 2.0;
        normYs[i] = 0.5;
      }

      const nb = sampleNebulaPoint(true);
      nebula[i3] = nb[0]; nebula[i3 + 1] = nb[1]; nebula[i3 + 2] = nb[2];
      const cl = sampleScatterCloud();
      cloud[i3] = cl[0] * 1.25; cloud[i3 + 1] = cl[1] * 1.2; cloud[i3 + 2] = cl[2] * 1.25;

      sizes[i] = 0.72 + Math.random() * 1.38;
      seeds[i] = Math.random();
      colorIdx[i] = Math.random() < 0.55 ? 2 : 4;
      layers[i] = 3.0;
      shades[i] = 1.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aNebula', new THREE.BufferAttribute(nebula, 3));
    geo.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColorIdx', new THREE.BufferAttribute(colorIdx, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geo.setAttribute('aNormY', new THREE.BufferAttribute(normYs, 1));
    geo.setAttribute('aShade', new THREE.BufferAttribute(shades, 1));
    return geo;
  }

  /**
   * L4 双态树顶：
   * - 模式 A（默认）：视频 1/2 同款「3D 流动粒子镂空爱心 ♥ + 横向电影拉丝光斑」
   * - 模式 B：v2 经典「ExtrudeGeometry 挤出五角星 ★ + 径向星芒 Sprite」
   */
  _buildTopHeartAndStar(theme) {
    const topY = TREE_CONFIG.baseY + TREE_CONFIG.height + 0.52;
    this.topAnchor = new THREE.Group();
    this.topAnchor.position.set(0, topY, 0);

    // 1. 粒子镂空爱心（参数方程 x=16sin³t, y=13cost-5cos2t-2cos3t-cos4t）
    const hCount = TREE_CONFIG.heartParticleCount;
    const hPos = new Float32Array(hCount * 3);
    const hSeed = new Float32Array(hCount);
    const hSize = new Float32Array(hCount);
    const hRim = new Float32Array(hCount);

    for (let i = 0; i < hCount; i++) {
      const t = Math.random() * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const isRim = Math.random() < 0.72;
      // 72% 紧贴镂空轮廓形成精致爱心外框，28% 轻微向内外弥散做星光羽毛感
      const radialScale = isRim
        ? 0.044 + (Math.random() - 0.5) * 0.005
        : 0.030 + Math.random() * 0.020;
      const depthZ = (Math.random() - 0.5) * (isRim ? 0.14 : 0.28);

      const i3 = i * 3;
      hPos[i3] = hx * radialScale;
      hPos[i3 + 1] = hy * radialScale + 0.12;
      hPos[i3 + 2] = depthZ;
      hSeed[i] = Math.random();
      hSize[i] = isRim ? 0.85 + Math.random() * 0.85 : 0.6 + Math.random() * 0.75;
      hRim[i] = isRim ? 1.0 : 0.0;
    }

    this.heartGeo = new THREE.BufferGeometry();
    this.heartGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
    this.heartGeo.setAttribute('aSeed', new THREE.BufferAttribute(hSeed, 1));
    this.heartGeo.setAttribute('aSize', new THREE.BufferAttribute(hSize, 1));
    this.heartGeo.setAttribute('aIsRim', new THREE.BufferAttribute(hRim, 1));

    this.heartMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPointScale: { value: 1.0 },
        uColor: { value: new THREE.Vector3(...theme.starBody) },
        uCoreColor: { value: new THREE.Vector3(...theme.starCore) },
      },
      vertexShader: HEART_VERT,
      fragmentShader: HEART_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.heartPoints = new THREE.Points(this.heartGeo, this.heartMat);
    this.heartPoints.renderOrder = 4;
    this.topAnchor.add(this.heartPoints);

    // 2. 挤出式五角星（可一键切换）
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.54 : 0.23;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.075,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 8,
    });
    extrudeGeo.center();

    this.starMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(...theme.starBody),
      emissive: new THREE.Color(...theme.starBody),
      emissiveIntensity: 1.0,
      metalness: 0.78,
      roughness: 0.16,
      transparent: true,
      opacity: 1.0,
    });
    this.starMesh = new THREE.Mesh(extrudeGeo, this.starMat);
    this.starMesh.renderOrder = 3;
    this.topAnchor.add(this.starMesh);

    // 3. 树顶光晕 + 横向电影拉丝光斑
    this.starHaloTex = createStarHaloTexture();
    this.starHaloMat = new THREE.SpriteMaterial({
      map: this.starHaloTex,
      color: new THREE.Color(1.8, 1.4, 1.6),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starHaloSprite = new THREE.Sprite(this.starHaloMat);
    this.starHaloSprite.scale.set(2.9, 2.9, 1);
    this.starHaloSprite.renderOrder = 4;
    this.topAnchor.add(this.starHaloSprite);

    this.flareTex = createAnamorphicFlareTexture();
    this.topFlareMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      color: new THREE.Color(1.9, 1.45, 1.75),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.topFlareSprite = new THREE.Sprite(this.topFlareMat);
    this.topFlareSprite.position.set(0, 0.05, 0);
    this.topFlareSprite.scale.set(4.8, 1.5, 1);
    this.topFlareSprite.renderOrder = 5;
    this.topAnchor.add(this.topFlareSprite);

    this.starPointLight = new THREE.PointLight(0xffcbe6, 3.2, 12.0, 1.6);
    this.topAnchor.add(this.starPointLight);

    this.group.add(this.topAnchor);
  }

  /**
   * L4b 树底中央发光 3D 礼盒（视频 1/2 标志性开场载体：盒盖掀开 + 丝带蝴蝶结 + 横向拉丝光斑）
   */
  _buildHeroGiftBox(theme) {
    this.heroGiftGroup = new THREE.Group();
    this.heroGiftGroup.position.set(0, TREE_CONFIG.baseY + 0.36, 0.42);

    this.giftBoxMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x52213d),
      emissive: new THREE.Color(0x3a1029),
      emissiveIntensity: 0.75,
      metalness: 0.35,
      roughness: 0.28,
      clearcoat: 0.7,
    });
    this.giftRibbonMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xf6b8d6),
      emissive: new THREE.Color(theme.ribbonColor[0] * 0.24, theme.ribbonColor[1] * 0.24, theme.ribbonColor[2] * 0.24),
      emissiveIntensity: 0.45,
      metalness: 0.55,
      roughness: 0.28,
    });

    // 盒身
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.68, 0.86), this.giftBoxMat);
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.89, 0.69, 0.16), this.giftRibbonMat);
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.69, 0.89), this.giftRibbonMat);
    this.heroGiftGroup.add(body, band1, band2);

    // 可掀开的盒盖（绕后边缘旋转）
    this.giftLidPivot = new THREE.Group();
    this.giftLidPivot.position.set(0, 0.34, -0.44);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.18, 0.94), this.giftBoxMat);
    lid.position.set(0, 0.07, 0.44);
    const lidBand1 = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.19, 0.17), this.giftRibbonMat);
    lidBand1.position.copy(lid.position);
    const lidBand2 = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.19, 0.97), this.giftRibbonMat);
    lidBand2.position.copy(lid.position);

    // 蝴蝶结双环
    const bowGeo = new THREE.TorusGeometry(0.15, 0.045, 10, 20);
    const bowL = new THREE.Mesh(bowGeo, this.giftRibbonMat);
    bowL.position.set(-0.14, 0.24, 0.44);
    bowL.rotation.set(0.3, 0.2, 0.55);
    const bowR = new THREE.Mesh(bowGeo, this.giftRibbonMat);
    bowR.position.set(0.14, 0.24, 0.44);
    bowR.rotation.set(0.3, -0.2, -0.55);

    this.giftLidPivot.add(lid, lidBand1, lidBand2, bowL, bowR);
    this.heroGiftGroup.add(this.giftLidPivot);

    // 礼盒内爆发的横向电影光斑
    this.giftFlareMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      color: new THREE.Color(2.4, 1.5, 2.0),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.giftFlareSprite = new THREE.Sprite(this.giftFlareMat);
    this.giftFlareSprite.position.set(0, 0.45, 0);
    this.giftFlareSprite.scale.set(1.0, 1.0, 1);
    this.giftFlareSprite.renderOrder = 6;
    this.heroGiftGroup.add(this.giftFlareSprite);

    this.group.add(this.heroGiftGroup);
  }

  /**
   * L7 立体装饰：78 个 InstancedMesh（彩球 48 + 礼盒 22 + 拐杖糖 8）
   */
  _buildInstancedOrnaments(theme) {
    this.ornamentGroup = new THREE.Group();
    const { height: H, radius: R, baseY } = TREE_CONFIG;

    const sphereCount = 48;
    const giftCount = 22;
    const caneCount = 8;

    this.sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.68,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      emissive: new THREE.Color(0x4a243a),
      emissiveIntensity: 0.58,
      depthWrite: true,
    });
    this.sphereInst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 14), this.sphereMat, sphereCount);
    this.sphereInst.renderOrder = 1;

    this.giftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.58,
      roughness: 0.24,
      emissive: new THREE.Color(0x281c2e),
      emissiveIntensity: 0.55,
      depthWrite: true,
    });
    this.giftInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.18, 1.0, 1.18), this.giftMat, giftCount);
    this.giftInst.renderOrder = 1;

    const caneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.95, 0),
      new THREE.Vector3(0, 0.35, 0),
      new THREE.Vector3(0.18, 0.72, 0),
      new THREE.Vector3(0.48, 0.68, 0),
      new THREE.Vector3(0.55, 0.36, 0),
    ]);
    this.caneMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.45,
      roughness: 0.20,
      clearcoat: 1.0,
      emissive: new THREE.Color(0x52182d),
      emissiveIntensity: 0.58,
      depthWrite: true,
    });
    this.caneInst = new THREE.InstancedMesh(new THREE.TubeGeometry(caneCurve, 16, 0.12, 8, false), this.caneMat, caneCount);
    this.caneInst.renderOrder = 1;

    const dummy = new THREE.Object3D();
    const placeSurface = (index, total, kind) => {
      const t = 0.09 + (index / total) * 0.82;
      const angle = index * 2.3999632 + (kind === 'gift' ? 1.1 : kind === 'cane' ? 2.2 : 0);
      const rSurf = (R * Math.pow(1.0 - t, 1.02) + 0.22) * (0.76 + Math.random() * 0.14);
      const scale = kind === 'gift'
        ? 0.11 + (1.0 - t) * 0.065
        : kind === 'cane'
          ? 0.12 + (1.0 - t) * 0.045
          : 0.072 + Math.random() * 0.095;
      dummy.position.set(Math.cos(angle) * rSurf, baseY + 0.35 + t * (H - 0.35), Math.sin(angle) * rSurf);
      dummy.rotation.set(
        kind === 'gift' ? (Math.random() - 0.5) * 0.4 : 0,
        angle + Math.PI * 0.5,
        kind === 'cane' ? (Math.random() - 0.5) * 0.5 : (Math.random() - 0.5) * 0.2
      );
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      return dummy.matrix;
    };

    for (let i = 0; i < sphereCount; i++) this.sphereInst.setMatrixAt(i, placeSurface(i, sphereCount, 'sphere'));
    for (let i = 0; i < giftCount; i++) this.giftInst.setMatrixAt(i, placeSurface(i, giftCount, 'gift'));
    for (let i = 0; i < caneCount; i++) this.caneInst.setMatrixAt(i, placeSurface(i, caneCount, 'cane'));

    this.sphereInst.instanceMatrix.needsUpdate = true;
    this.giftInst.instanceMatrix.needsUpdate = true;
    this.caneInst.instanceMatrix.needsUpdate = true;

    this.ornamentGroup.add(this.sphereInst, this.giftInst, this.caneInst);
    this.group.add(this.ornamentGroup);
    this.applyOrnamentColors(theme.ornamentColors);
  }

  applyOrnamentColors(colors) {
    const cGold = new THREE.Color(colors.gold);
    const cChamp = new THREE.Color(colors.champagne);
    const cCrimson = new THREE.Color(colors.crimson);
    const cGreen = new THREE.Color(colors.giftGreen);

    const spherePal = [cGold, cChamp, cCrimson, cGold];
    for (let i = 0; i < this.sphereInst.count; i++) this.sphereInst.setColorAt(i, spherePal[i % spherePal.length]);
    if (this.sphereInst.instanceColor) this.sphereInst.instanceColor.needsUpdate = true;

    const giftPal = [cGreen, cGold, cCrimson, cChamp];
    for (let i = 0; i < this.giftInst.count; i++) this.giftInst.setColorAt(i, giftPal[i % giftPal.length]);
    if (this.giftInst.instanceColor) this.giftInst.instanceColor.needsUpdate = true;

    const canePal = [cCrimson, cChamp];
    for (let i = 0; i < this.caneInst.count; i++) this.caneInst.setColorAt(i, canePal[i % canePal.length]);
    if (this.caneInst.instanceColor) this.caneInst.instanceColor.needsUpdate = true;
  }

  _buildSnow() {
    const count = TREE_CONFIG.snowCount;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * 26.0;
      positions[i3 + 1] = (Math.random() - 0.5) * 18.0;
      positions[i3 + 2] = (Math.random() - 0.5) * 24.0;
      sizes[i] = 0.62 + Math.random() * 1.1;
      seeds[i] = Math.random();
      speeds[i] = 0.42 + Math.random() * 0.92;
    }

    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    this.snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

    this.snowUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uPointScale: { value: 1.0 },
    };

    this.snowMat = new THREE.ShaderMaterial({
      uniforms: this.snowUniforms,
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    this.snowPoints.renderOrder = 3;
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);
  }

  setTopperMode(mode) {
    this.topperMode = mode === 'star' ? 'star' : 'heart';
  }

  toggleTopperMode() {
    this.topperMode = this.topperMode === 'heart' ? 'star' : 'heart';
    return this.topperMode;
  }

  applyQuality(preset, pixelRatio) {
    this.treeGeo.setDrawRange(0, Math.floor(TREE_CONFIG.masterTreeCount * preset.particleRatio));
    this.baseGeo.setDrawRange(0, Math.floor(TREE_CONFIG.masterBaseCount * preset.particleRatio));
    this.auraGeo.setDrawRange(0, Math.floor(TREE_CONFIG.masterAuraCount * preset.particleRatio));
    this.snowGeo.setDrawRange(0, Math.floor(TREE_CONFIG.snowCount * preset.snowRatio));

    this.particleUniforms.uPointScale.value = preset.pointSizeScale;
    this.particleUniforms.uPixelRatio.value = pixelRatio;
    this.heartMat.uniforms.uPointScale.value = preset.pointSizeScale;
    this.heartMat.uniforms.uPixelRatio.value = pixelRatio;
    this.snowUniforms.uPointScale.value = preset.pointSizeScale;
    this.snowUniforms.uPixelRatio.value = pixelRatio;
  }

  applyThemeBlend(blended) {
    for (let i = 0; i < 5; i++) {
      this.particleUniforms.uPalette.value[i].copy(blended.palette[i]);
    }
    this.heartMat.uniforms.uColor.value.copy(blended.starBody);
    this.heartMat.uniforms.uCoreColor.value.copy(blended.starCore);

    this.starMat.color.setRGB(blended.starBody.x, blended.starBody.y, blended.starBody.z);
    this.starMat.emissive.setRGB(blended.starBody.x, blended.starBody.y, blended.starBody.z);
    this.starHaloMat.color.setRGB(
      Math.min(blended.starCore.x * 0.22, 2.2),
      Math.min(blended.starCore.y * 0.22, 2.2),
      Math.min(blended.starCore.z * 0.22, 2.2)
    );
    this.topFlareMat.color.setRGB(
      Math.min(blended.ribbonColor.x * 0.65, 2.4),
      Math.min(blended.ribbonColor.y * 0.65, 2.4),
      Math.min(blended.ribbonColor.z * 0.65, 2.4)
    );
    this.giftFlareMat.color.copy(this.topFlareMat.color);
    this.giftRibbonMat.emissive.setRGB(
      blended.ribbonColor.x * 0.24,
      blended.ribbonColor.y * 0.24,
      blended.ribbonColor.z * 0.24
    );
    this.starPointLight.color.setRGB(
      Math.min(blended.starBody.x * 0.45, 1.0),
      Math.min(blended.starBody.y * 0.45, 1.0),
      Math.min(blended.starBody.z * 0.45, 1.0)
    );
  }

  /**
   * cineState: { scatter, form, topReveal, giftOpen, giftFlare }
   */
  update(elapsed, cineState, morph, camera) {
    this.particleUniforms.uTime.value = elapsed;
    this.particleUniforms.uScatter.value = cineState.scatter;
    this.particleUniforms.uForm.value = cineState.form;
    this.particleUniforms.uMorph.value = morph;
    this.snowUniforms.uTime.value = elapsed;

    // 1. 中心 3D 礼盒（开场掀盖 + 爆发横向电影光斑，星云态淡出）
    const giftVis = morph < 0.65;
    this.heroGiftGroup.visible = giftVis;
    if (giftVis) {
      const openAngle = -cineState.giftOpen * 1.42;
      this.giftLidPivot.rotation.x = openAngle;
      this.heroGiftGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.16;
      const formedShrink = THREE.MathUtils.lerp(1.0, 0.76, cineState.form);
      const gScale = (1.0 - morph * 1.45) * formedShrink * (0.95 + 0.05 * Math.sin(elapsed * 2.0));
      this.heroGiftGroup.scale.setScalar(Math.max(0.01, gScale));

      const fPower = cineState.giftFlare;
      this.giftFlareSprite.visible = fPower > 0.01;
      if (this.giftFlareSprite.visible) {
        this.giftFlareMat.opacity = Math.min(1.0, fPower * 1.15);
        this.giftFlareSprite.scale.set(3.2 + fPower * 10.5, 1.1 + fPower * 2.4, 1);
      }
    }

    // 2. 树顶双态（默认流动粒子爱心 ♥ / 可切换挤出五角星 ★）
    const topVis = Math.max(0, 1.0 - morph * 1.45) * cineState.topReveal;
    this.topAnchor.visible = topVis > 0.01;
    if (this.topAnchor.visible) {
      const isHeart = this.topperMode === 'heart';
      this.heartPoints.visible = isHeart;
      this.starMesh.visible = !isHeart;

      if (isHeart) {
        this.heartMat.uniforms.uTime.value = elapsed;
        this.heartMat.uniforms.uReveal.value = topVis;
        // 爱心缓慢优雅面向观众轻微摇曳
        this.heartPoints.lookAt(camera.position);
      } else {
        this.starMesh.lookAt(camera.position);
        this.starMat.emissiveIntensity = 1.0 + 0.3 * Math.sin(elapsed * 1.7);
        this.starMat.opacity = topVis;
        this.starMesh.scale.setScalar(0.4 + 0.6 * topVis);
      }

      const pulse = (2.6 + 0.35 * Math.sin(elapsed * 1.7)) * topVis;
      this.starHaloSprite.scale.set(pulse, pulse, 1);
      this.starHaloMat.opacity = (isHeart ? 0.72 : 0.9) * topVis;
      this.topFlareSprite.scale.set((4.2 + 0.6 * Math.sin(elapsed * 1.7)) * topVis, 1.35 * topVis, 1);
      this.topFlareMat.opacity = 0.78 * topVis;
      this.starPointLight.intensity = 3.2 * topVis;
    }

    // 3. L7 立体装饰（在松枝凝聚后期显现，星云态淡出）
    const ornFade = this.ornamentsEnabled
      ? Math.max(0, 1.0 - morph * 1.9) * THREE.MathUtils.smoothstep(cineState.form, 0.72, 1.0)
      : 0;
    this.ornamentGroup.visible = ornFade > 0.02;
    if (this.ornamentGroup.visible) {
      const isFading = ornFade < 0.99;
      for (const mat of [this.sphereMat, this.giftMat, this.caneMat]) {
        if (mat.transparent !== isFading) {
          mat.transparent = isFading;
          mat.depthWrite = !isFading;
          mat.needsUpdate = true;
        }
        mat.opacity = ornFade;
      }
      this.ornamentGroup.scale.setScalar(0.35 + 0.65 * ornFade);
    }
  }

  dispose() {
    this.treeGeo.dispose(); this.treeMat.dispose();
    this.baseGeo.dispose(); this.baseMat.dispose();
    this.auraGeo.dispose(); this.auraMat.dispose();
    this.heartGeo.dispose(); this.heartMat.dispose();
    this.snowGeo.dispose(); this.snowMat.dispose();
    this.starMesh.geometry.dispose(); this.starMat.dispose();
    this.starHaloTex.dispose(); this.starHaloMat.dispose();
    this.flareTex.dispose(); this.topFlareMat.dispose(); this.giftFlareMat.dispose();
    this.giftBoxMat.dispose(); this.giftRibbonMat.dispose();
    this.sphereInst.geometry.dispose(); this.sphereMat.dispose();
    this.giftInst.geometry.dispose(); this.giftMat.dispose();
    this.caneInst.geometry.dispose(); this.caneMat.dispose();
  }
}
