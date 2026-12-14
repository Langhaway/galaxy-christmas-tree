import * as THREE from 'three';
import { TREE_CONFIG } from '../config/themes.js';

/**
 * 分层星河圣诞树构建器：
 * - L0 底座：12 层地面波纹环（半径 4~7，y 抖动 <0.05，颜色压暗 ×0.5）
 * - L1 树体：面积加权圆锥采样 + 四旋臂 1.55 圈 + 0.5 rad 角度抖动 + 0.26 垂直抖动
 * - L3 流苏：外侧 8% 粒子正弦下垂（幅度 0.12）
 * - L1b 星光外晕：微光 bokeh 点缀
 * - L4 树顶星：ExtrudeGeometry 挤出五角星 + 每帧 lookAt 相机 + 2.6x 径向光晕 Sprite
 * - L7 立体装饰：78 个 InstancedMesh（彩球 + 礼盒 + 拐杖糖），depthWrite=true 先画
 * - L5 飘雪：1200 颗，gl_PointSize 严格 clamp <= 26
 */

const TREE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uIntro;
  uniform float uMorph;
  uniform float uPointScale;
  uniform float uPixelRatio;
  uniform vec3 uPalette[5];

  attribute vec3 aNebula;
  attribute float aSize;
  attribute float aSeed;
  attribute float aColorIdx;
  attribute float aLayer;   // 0.0 = L0底座, 1.0 = L1树体, 2.0 = L3流苏, 3.0 = L1b星光
  attribute float aNormY;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;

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

    // L3 流苏微风摇曳
    if (aLayer > 1.5 && aLayer < 2.5) {
      float sway = sin(uTime * 1.45 + aSeed * 18.0) * 0.055;
      treePos.x += sway;
      treePos.z += cos(uTime * 1.2 + aSeed * 14.0) * 0.045;
      treePos.y -= abs(sin(uTime * 0.9 + aSeed * 9.0)) * 0.03;
    }

    // L0 底座波纹呼吸
    if (aLayer < 0.5) {
      float distR = length(treePos.xz);
      float wave = sin(distR * 2.6 - uTime * 1.1 + aSeed * 6.28) * 0.025;
      treePos.y += wave;
    }

    // L1b 外围微光漂浮
    if (aLayer > 2.5) {
      treePos.y += sin(uTime * 0.8 + aSeed * 25.0) * 0.14;
      treePos.x += cos(uTime * 0.6 + aSeed * 19.0) * 0.09;
    }

    // 6.2s 入场：从 0.28 倍旋转生长到 1.0 倍
    float introEase = 1.0 - pow(1.0 - clamp(uIntro, 0.0, 1.0), 3.0);
    float introScale = mix(0.28, 1.0, introEase);
    float introSpin = (1.0 - introEase) * (2.6 + aNormY * 1.8);
    float csI = cos(introSpin);
    float snI = sin(introSpin);
    vec3 grownTree = vec3(
      (treePos.x * csI - treePos.z * snI) * introScale,
      mix(-4.6, treePos.y, introScale),
      (treePos.x * snI + treePos.z * csI) * introScale
    );

    // 树体 <-> 星云态插值 + 过渡期 Y 轴漩涡自转
    float morph = clamp(uMorph, 0.0, 1.0);
    vec3 pos = mix(grownTree, aNebula, morph);
    float swirl = sin(morph * 3.14159265) * (1.1 + aSeed * 1.9) + morph * uTime * (0.06 + aSeed * 0.12);
    float csM = cos(swirl);
    float snM = sin(swirl);
    pos.xz = mat2(csM, -snM, snM, csM) * pos.xz;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(-mvPos.z, 1.5);
    // 控制点尺寸系数 <= 88/z，防止加色混合整屏发白
    float sizeCoeff = (aLayer > 2.5) ? 74.0 : 84.0;
    float pSize = (sizeCoeff / depth) * aSize * uPointScale * uPixelRatio * mix(0.65, 1.0, introEase);
    gl_PointSize = clamp(pSize, 1.2, 26.0 * uPixelRatio);

    // 颜色与闪烁
    vec3 baseCol = pickPalette(aColorIdx);
    float twinkle = 0.5 + 0.5 * sin(uTime * (1.8 + aSeed * 3.6) + aSeed * 41.3);
    float sparkle = pow(twinkle, 4.0);

    // L0 底座压暗 ×0.5
    if (aLayer < 0.5) {
      baseCol *= 0.5;
      vAlpha = (0.08 + 0.14 * twinkle) * introEase * mix(1.0, 0.45, morph);
    } else if (aLayer > 2.5) {
      baseCol *= (1.0 + 0.55 * sparkle);
      vAlpha = (0.10 + 0.28 * sparkle) * introEase;
    } else {
      // 树体/流苏：单点 alpha 0.09 + 0.30 * 闪
      baseCol *= (0.88 + 0.42 * sparkle);
      vAlpha = (0.095 + 0.295 * twinkle) * introEase;
    }

    // 顶部略微提亮，底部略微收敛
    if (aLayer > 0.5 && aLayer < 2.5) {
      baseCol *= mix(0.86, 1.22, aNormY);
    }

    vColor = baseCol;
    vKind = aLayer;
  }
`;

const TREE_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    // 柔光核 + 外晕指数衰减，无需后处理即可呈现 HDR 泛光感
    float core = exp(-r * r * 22.0);
    float halo = exp(-r * r * 6.5) * 0.55;
    float intensity = core + halo;

    // 中心过曝微暖白芯
    vec3 col = vColor * intensity + vec3(core * 0.35);
    float alpha = clamp(vAlpha * intensity, 0.0, 0.85);
    gl_FragColor = vec4(col * alpha, alpha);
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
    float fall = mod(p.y - uTime * aSpeed + 9.0, spanY) - 9.0;
    p.y = fall;
    p.x += sin(uTime * 0.55 + aSeed * 19.0) * 0.75;
    p.z += cos(uTime * 0.48 + aSeed * 13.0) * 0.65;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(-mvPos.z, 1.2);
    // 铁律：飘雪 gl_PointSize 必须 min(..., 26.0)
    float rawSize = (64.0 / depth) * aSize * uPointScale * uPixelRatio;
    gl_PointSize = min(rawSize, 26.0);

    float fadeY = smoothstep(-9.0, -6.5, p.y) * smoothstep(9.0, 6.2, p.y);
    vAlpha = (0.28 + 0.42 * (0.5 + 0.5 * sin(uTime * 1.4 + aSeed * 30.0))) * fadeY;
  }
`;

const SNOW_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float soft = smoothstep(0.5, 0.04, r);
    vec3 col = vec3(1.15, 1.25, 1.45) * soft;
    gl_FragColor = vec4(col * vAlpha, vAlpha * soft);
  }
`;

/**
 * 程序化生成径向光晕纹理（含十字星芒，彻底避开 UnrealBloomPass 极亮色块）
 */
function createStarHaloTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  grad.addColorStop(0.0, 'rgba(255, 252, 238, 1.0)');
  grad.addColorStop(0.14, 'rgba(255, 234, 185, 0.85)');
  grad.addColorStop(0.36, 'rgba(255, 198, 118, 0.32)');
  grad.addColorStop(0.68, 'rgba(255, 170, 90, 0.08)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 柔和十字星芒
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? cx * 0.96 : cx * 0.58;
    const width = i % 2 === 0 ? 5 : 3;
    const ray = ctx.createLinearGradient(-len, 0, len, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)');
    ray.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,250,228,0.68)' : 'rgba(255,244,210,0.34)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.fillRect(-len, -width / 2, len * 2, width);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 创建星云态三旋臂盘 + 球状散星目标坐标
 */
function sampleNebulaPoint(isOuterHalo = false) {
  if (isOuterHalo || Math.random() < 0.26) {
    // 球状散星
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const rad = 5.5 + Math.pow(Math.random(), 0.65) * 9.5;
    return [
      rad * Math.sin(phi) * Math.cos(theta),
      rad * Math.cos(phi) * 0.68,
      rad * Math.sin(phi) * Math.sin(theta),
    ];
  }
  // 三旋臂星系盘
  const arm = Math.floor(Math.random() * 3);
  const r = Math.pow(Math.random(), 0.72) * 11.2 + 0.65;
  const spin = r * 0.44;
  const baseAngle = (arm / 3) * Math.PI * 2 + spin;
  const scatter = (Math.random() - 0.5) * (0.48 + r * 0.04);
  const angle = baseAngle + scatter;
  const y = (Math.random() - 0.5) * (1.85 * Math.exp(-r * 0.14) + 0.35);
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
}

export class TreeParticles {
  constructor(theme) {
    this.group = new THREE.Group();
    this.theme = theme;
    this.morphValue = 0;
    this.introValue = 0;

    this._buildLayeredParticles(theme);
    this._buildTopStar(theme);
    this._buildInstancedOrnaments(theme);
    this._buildSnow();
  }

  _buildLayeredParticles(theme) {
    const {
      height: H,
      radius: R,
      baseY,
      arms,
      turns,
      angleJitter,
      verticalJitter,
      tasselRatio,
      tasselAmp,
      masterTreeCount,
      masterBaseCount,
      masterAuraCount,
    } = TREE_CONFIG;

    const paletteVecs = theme.palette.map((c) => new THREE.Vector3(c[0], c[1], c[2]));

    this.particleUniforms = {
      uTime: { value: 0 },
      uIntro: { value: 0 },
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
        depthWrite: false, // 铁律 14：粒子层绝不抢立体装饰物深度
        blending: THREE.AdditiveBlending,
      });

    // ---- L1 树体 + L3 流苏（统一随机顺序，确保画质截断 drawRange 时分布完全均匀）----
    this.treeGeo = this._createTreeGeometry(
      masterTreeCount, H, R, baseY, arms, turns, angleJitter, verticalJitter, tasselRatio, tasselAmp
    );
    this.treeMat = makeMaterial();
    this.treePoints = new THREE.Points(this.treeGeo, this.treeMat);
    this.treePoints.renderOrder = 2;
    this.treePoints.frustumCulled = false;
    this.group.add(this.treePoints);

    // ---- L0 底座：12 层波纹环（半径 4~7，y 抖动 < 0.05）----
    this.baseGeo = this._createBaseGeometry(masterBaseCount, baseY);
    this.baseMat = makeMaterial();
    this.basePoints = new THREE.Points(this.baseGeo, this.baseMat);
    this.basePoints.renderOrder = 2;
    this.basePoints.frustumCulled = false;
    this.group.add(this.basePoints);

    // ---- L1b 树周微光星尘 ----
    this.auraGeo = this._createAuraGeometry(masterAuraCount, H, R, baseY);
    this.auraMat = makeMaterial();
    this.auraPoints = new THREE.Points(this.auraGeo, this.auraMat);
    this.auraPoints.renderOrder = 2;
    this.auraPoints.frustumCulled = false;
    this.group.add(this.auraPoints);
  }

  _createTreeGeometry(count, H, R, baseY, arms, turns, angleJitter, verticalJitter, tasselRatio, tasselAmp) {
    const positions = new Float32Array(count * 3);
    const nebula = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorIdx = new Float32Array(count);
    const layers = new Float32Array(count);
    const normYs = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // 铁律 3：圆锥面积加权采样 y = H * (1 - sqrt(1 - u))
      const u = Math.random();
      const yNorm = 1.0 - Math.sqrt(1.0 - u);
      const yRaw = baseY + yNorm * H;
      const coneR = R * Math.pow(1.0 - yNorm, 1.02) + 0.06;

      // 四旋臂 1.55 圈 + 0.5 rad 角度抖动
      const arm = i % arms;
      const spiralAngle = yNorm * turns * Math.PI * 2 + (arm / arms) * Math.PI * 2;
      const angle = spiralAngle + (Math.random() - 0.5) * 2.0 * angleJitter;

      // 径向分布：核心 + 丰盈树冠 + 外缘
      const radialSample = Math.random();
      const rFactor = radialSample < 0.28
        ? 0.22 + Math.random() * 0.52
        : 0.72 + Math.pow(Math.random(), 0.7) * 0.34;
      let r = coneR * rFactor;
      let y = yRaw + (Math.random() - 0.5) * 2.0 * verticalJitter * (1.0 - yNorm * 0.45);

      // L3 流苏：外侧 8% 粒子正弦下垂（幅度 0.12）
      let layer = 1.0;
      if (rFactor > 0.90 && Math.random() < tasselRatio * 2.4 && yNorm < 0.94) {
        layer = 2.0;
        const droopPhase = Math.random() * Math.PI;
        y -= Math.sin(droopPhase) * tasselAmp * (1.0 + (1.0 - yNorm) * 0.8);
        r += 0.08 * Math.sin(droopPhase);
      }

      const i3 = i * 3;
      positions[i3] = Math.cos(angle) * r;
      positions[i3 + 1] = y;
      positions[i3 + 2] = Math.sin(angle) * r;

      const nb = sampleNebulaPoint(false);
      nebula[i3] = nb[0];
      nebula[i3 + 1] = nb[1];
      nebula[i3 + 2] = nb[2];

      // 颜色索引按层级和径向权重分配
      const pRoll = Math.random();
      let cIdx = 0;
      if (layer > 1.5) {
        cIdx = pRoll < 0.55 ? 2 : 0; // 流苏偏高光与主光
      } else if (rFactor < 0.55) {
        cIdx = pRoll < 0.55 ? 3 : 1; // 内核略带阴影蓝与主色
      } else if (pRoll < 0.40) {
        cIdx = 0;
      } else if (pRoll < 0.68) {
        cIdx = 1;
      } else if (pRoll < 0.84) {
        cIdx = 2;
      } else if (pRoll < 0.93) {
        cIdx = 4;
      } else {
        cIdx = 3;
      }

      colorIdx[i] = cIdx;
      sizes[i] = layer > 1.5
        ? 0.95 + Math.random() * 1.15
        : (cIdx === 2 || cIdx === 4 ? 1.05 + Math.random() * 1.45 : 0.65 + Math.random() * 1.05);
      seeds[i] = Math.random();
      layers[i] = layer;
      normYs[i] = yNorm;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aNebula', new THREE.BufferAttribute(nebula, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColorIdx', new THREE.BufferAttribute(colorIdx, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geo.setAttribute('aNormY', new THREE.BufferAttribute(normYs, 1));
    return geo;
  }

  _createBaseGeometry(count, baseY) {
    const positions = new Float32Array(count * 3);
    const nebula = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorIdx = new Float32Array(count);
    const layers = new Float32Array(count);
    const normYs = new Float32Array(count);

    const ringCount = 12;
    for (let i = 0; i < count; i++) {
      const ring = i % ringCount;
      const ringT = ring / (ringCount - 1);
      // 12 层波纹环，主要覆盖半径 4~7（加少量 2.8~4.0 过渡让树底衔接自然）
      const ringRadius = ring < 2
        ? 2.8 + ring * 0.6 + (Math.random() - 0.5) * 0.35
        : 4.0 + ((ring - 2) / (ringCount - 3)) * 3.0 + (Math.random() - 0.5) * 0.24;

      const angle = Math.random() * Math.PI * 2;
      // 严格 y 抖动 < 0.05
      const y = baseY - 0.08 + (Math.random() - 0.5) * 0.09;

      const i3 = i * 3;
      positions[i3] = Math.cos(angle) * ringRadius;
      positions[i3 + 1] = y;
      positions[i3 + 2] = Math.sin(angle) * ringRadius;

      const nb = sampleNebulaPoint(true);
      nebula[i3] = nb[0];
      nebula[i3 + 1] = nb[1];
      nebula[i3 + 2] = nb[2];

      sizes[i] = (0.7 + Math.random() * 0.9) * (1.1 - ringT * 0.35);
      seeds[i] = Math.random();
      colorIdx[i] = Math.random() < 0.65 ? 0 : (Math.random() < 0.5 ? 1 : 3);
      layers[i] = 0.0;
      normYs[i] = 0.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aNebula', new THREE.BufferAttribute(nebula, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColorIdx', new THREE.BufferAttribute(colorIdx, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geo.setAttribute('aNormY', new THREE.BufferAttribute(normYs, 1));
    return geo;
  }

  _createAuraGeometry(count, H, R, baseY) {
    const positions = new Float32Array(count * 3);
    const nebula = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colorIdx = new Float32Array(count);
    const layers = new Float32Array(count);
    const normYs = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      if (Math.random() < 0.62) {
        // 紧贴树周的浮游金尘
        const yNorm = Math.random();
        const r = (R * Math.pow(1.0 - yNorm, 1.0) + 0.55) * (1.0 + Math.random() * 0.55);
        const angle = Math.random() * Math.PI * 2;
        positions[i3] = Math.cos(angle) * r;
        positions[i3 + 1] = baseY + yNorm * (H + 0.9);
        positions[i3 + 2] = Math.sin(angle) * r;
        normYs[i] = yNorm;
      } else {
        // 远景银河背景星尘
        const theta = Math.random() * Math.PI * 2;
        const rad = 7.5 + Math.random() * 14.0;
        positions[i3] = Math.cos(theta) * rad;
        positions[i3 + 1] = (Math.random() - 0.45) * 14.0;
        positions[i3 + 2] = Math.sin(theta) * rad - 2.0;
        normYs[i] = 0.5;
      }

      const nb = sampleNebulaPoint(true);
      nebula[i3] = nb[0];
      nebula[i3 + 1] = nb[1];
      nebula[i3 + 2] = nb[2];

      sizes[i] = 0.75 + Math.random() * 1.45;
      seeds[i] = Math.random();
      colorIdx[i] = Math.random() < 0.5 ? 2 : 4;
      layers[i] = 3.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aNebula', new THREE.BufferAttribute(nebula, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColorIdx', new THREE.BufferAttribute(colorIdx, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geo.setAttribute('aNormY', new THREE.BufferAttribute(normYs, 1));
    return geo;
  }

  /**
   * L4 树顶星：ExtrudeGeometry 挤出五角星 + billboard lookAt + 2.6x 径向光晕 Sprite
   */
  _buildTopStar(theme) {
    const starY = TREE_CONFIG.baseY + TREE_CONFIG.height + 0.42;
    this.starAnchor = new THREE.Group();
    this.starAnchor.position.set(0, starY, 0);

    const shape = new THREE.Shape();
    const spikes = 5;
    const outerR = 0.54;
    const innerR = 0.23;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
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
      color: new THREE.Color(theme.starBody[0], theme.starBody[1], theme.starBody[2]),
      emissive: new THREE.Color(theme.starBody[0], theme.starBody[1], theme.starBody[2]),
      emissiveIntensity: 1.0,
      metalness: 0.78,
      roughness: 0.16,
      transparent: true,
      opacity: 1.0,
      toneMapped: true,
    });

    this.starMesh = new THREE.Mesh(extrudeGeo, this.starMat);
    this.starMesh.renderOrder = 3;
    this.starAnchor.add(this.starMesh);

    // 外罩 2.6x 径向渐变星芒 Sprite 光晕（无方形色块）
    this.starHaloTex = createStarHaloTexture();
    this.starHaloMat = new THREE.SpriteMaterial({
      map: this.starHaloTex,
      color: new THREE.Color(
        Math.min(theme.starCore[0] * 0.22, 2.2),
        Math.min(theme.starCore[1] * 0.22, 2.2),
        Math.min(theme.starCore[2] * 0.22, 2.2)
      ),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starHaloSprite = new THREE.Sprite(this.starHaloMat);
    this.starHaloSprite.scale.set(2.85, 2.85, 1);
    this.starHaloSprite.renderOrder = 4;
    this.starAnchor.add(this.starHaloSprite);

    // 树顶星局部点光，给附近金属彩球打出真实高光
    this.starPointLight = new THREE.PointLight(0xffe4ad, 3.2, 11.5, 1.6);
    this.starAnchor.add(this.starPointLight);

    this.group.add(this.starAnchor);
  }

  /**
   * L7 立体装饰：78 个 InstancedMesh（彩球 48 + 礼盒 22 + 拐杖糖 8），实体深度先画
   */
  _buildInstancedOrnaments(theme) {
    this.ornamentGroup = new THREE.Group();
    const { height: H, radius: R, baseY } = TREE_CONFIG;

    const sphereCount = 48;
    const giftCount = 22;
    const caneCount = 8;

    // 1. 金属彩球
    const sphereGeo = new THREE.SphereGeometry(1, 20, 16);
    this.sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.65,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      emissive: new THREE.Color(0x5a3e18),
      emissiveIntensity: 0.68,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
    });
    this.sphereInst = new THREE.InstancedMesh(sphereGeo, this.sphereMat, sphereCount);
    this.sphereInst.renderOrder = 1;

    // 2. 金属质感礼盒
    const giftGeo = new THREE.BoxGeometry(1.18, 1.0, 1.18);
    this.giftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.60,
      roughness: 0.22,
      emissive: new THREE.Color(0x283622),
      emissiveIntensity: 0.62,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
    });
    this.giftInst = new THREE.InstancedMesh(giftGeo, this.giftMat, giftCount);
    this.giftInst.renderOrder = 1;

    // 3. 拐杖糖（TubeGeometry 沿 CatmullRomCurve3）
    const caneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.95, 0),
      new THREE.Vector3(0, 0.35, 0),
      new THREE.Vector3(0.18, 0.72, 0),
      new THREE.Vector3(0.48, 0.68, 0),
      new THREE.Vector3(0.55, 0.36, 0),
    ]);
    const caneGeo = new THREE.TubeGeometry(caneCurve, 18, 0.12, 8, false);
    this.caneMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.45,
      roughness: 0.20,
      clearcoat: 1.0,
      emissive: new THREE.Color(0x5c1824),
      emissiveIntensity: 0.65,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
    });
    this.caneInst = new THREE.InstancedMesh(caneGeo, this.caneMat, caneCount);
    this.caneInst.renderOrder = 1;

    this._ornamentEntries = [];
    const dummy = new THREE.Object3D();

    const placeSurface = (index, total, kind) => {
      // 黄金角沿树面均匀分布，避免重叠
      const t = 0.08 + (index / total) * 0.83;
      const angle = index * 2.3999632 + (kind === 'gift' ? 1.1 : kind === 'cane' ? 2.2 : 0);
      const rSurf = (R * Math.pow(1.0 - t, 1.08) + 0.26) * (0.82 + Math.random() * 0.12);
      const x = Math.cos(angle) * rSurf;
      const y = baseY + t * H;
      const z = Math.sin(angle) * rSurf;
      const scale = kind === 'gift'
        ? 0.12 + (1.0 - t) * 0.07
        : kind === 'cane'
          ? 0.13 + (1.0 - t) * 0.05
          : 0.075 + Math.random() * 0.105;

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        kind === 'gift' ? (Math.random() - 0.5) * 0.45 : 0,
        angle + Math.PI * 0.5,
        kind === 'cane' ? (Math.random() - 0.5) * 0.55 : (Math.random() - 0.5) * 0.25
      );
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();

      this._ornamentEntries.push({
        kind,
        index,
        basePos: new THREE.Vector3(x, y, z),
        baseRot: dummy.rotation.clone(),
        baseScale: scale,
        phase: Math.random() * Math.PI * 2,
        colorSlot: index % 4,
      });

      return dummy.matrix;
    };

    for (let i = 0; i < sphereCount; i++) {
      this.sphereInst.setMatrixAt(i, placeSurface(i, sphereCount, 'sphere'));
    }
    for (let i = 0; i < giftCount; i++) {
      this.giftInst.setMatrixAt(i, placeSurface(i, giftCount, 'gift'));
    }
    for (let i = 0; i < caneCount; i++) {
      this.caneInst.setMatrixAt(i, placeSurface(i, caneCount, 'cane'));
    }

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

    const spherePalette = [cGold, cChamp, cCrimson, cGold];
    for (let i = 0; i < this.sphereInst.count; i++) {
      this.sphereInst.setColorAt(i, spherePalette[i % spherePalette.length]);
    }
    if (this.sphereInst.instanceColor) this.sphereInst.instanceColor.needsUpdate = true;

    const giftPalette = [cGreen, cGold, cCrimson, cGreen, cChamp];
    for (let i = 0; i < this.giftInst.count; i++) {
      this.giftInst.setColorAt(i, giftPalette[i % giftPalette.length]);
    }
    if (this.giftInst.instanceColor) this.giftInst.instanceColor.needsUpdate = true;

    const canePalette = [cCrimson, cChamp];
    for (let i = 0; i < this.caneInst.count; i++) {
      this.caneInst.setColorAt(i, canePalette[i % canePalette.length]);
    }
    if (this.caneInst.instanceColor) this.caneInst.instanceColor.needsUpdate = true;
  }

  /**
   * L5 飘雪：1200 颗
   */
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
      sizes[i] = 0.65 + Math.random() * 1.15;
      seeds[i] = Math.random();
      speeds[i] = 0.45 + Math.random() * 0.95;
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

  /**
   * 应用画质三档预设（动态改 drawRange 与点尺寸补偿，零卡顿）
   */
  applyQuality(preset, pixelRatio) {
    this.treeGeo.setDrawRange(0, Math.floor(TREE_CONFIG.masterTreeCount * preset.particleRatio));
    this.baseGeo.setDrawRange(0, Math.floor(TREE_CONFIG.masterBaseCount * preset.particleRatio));
    this.auraGeo.setDrawRange(0, Math.floor(TREE_CONFIG.masterAuraCount * preset.particleRatio));
    this.snowGeo.setDrawRange(0, Math.floor(TREE_CONFIG.snowCount * preset.snowRatio));

    this.particleUniforms.uPointScale.value = preset.pointSizeScale;
    this.particleUniforms.uPixelRatio.value = pixelRatio;
    this.snowUniforms.uPointScale.value = preset.pointSizeScale;
    this.snowUniforms.uPixelRatio.value = pixelRatio;
  }

  /**
   * 主题 1.5s 插值同步
   */
  applyThemeBlend(blended) {
    for (let i = 0; i < 5; i++) {
      this.particleUniforms.uPalette.value[i].copy(blended.palette[i]);
    }
    this.starMat.color.setRGB(blended.starBody.x, blended.starBody.y, blended.starBody.z);
    this.starMat.emissive.setRGB(blended.starBody.x, blended.starBody.y, blended.starBody.z);
    this.starHaloMat.color.setRGB(
      Math.min(blended.starCore.x * 0.22, 2.2),
      Math.min(blended.starCore.y * 0.22, 2.2),
      Math.min(blended.starCore.z * 0.22, 2.2)
    );
    this.starPointLight.color.setRGB(
      Math.min(blended.starBody.x * 0.45, 1.0),
      Math.min(blended.starBody.y * 0.45, 1.0),
      Math.min(blended.starBody.z * 0.45, 1.0)
    );
  }

  update(elapsed, intro, morph, camera) {
    this.introValue = intro;
    this.morphValue = morph;

    this.particleUniforms.uTime.value = elapsed;
    this.particleUniforms.uIntro.value = intro;
    this.particleUniforms.uMorph.value = morph;
    this.snowUniforms.uTime.value = elapsed;

    // 树顶星 billboard 朝向相机 + 1.0 + 0.3*sin(t*1.7) 呼吸
    const starVis = Math.max(0, 1.0 - morph * 1.45) * THREE.MathUtils.smoothstep(intro, 0.35, 0.95);
    this.starAnchor.visible = starVis > 0.01;
    if (this.starAnchor.visible) {
      this.starMesh.lookAt(camera.position);
      const breath = 1.0 + 0.3 * Math.sin(elapsed * 1.7);
      this.starMat.emissiveIntensity = breath;
      this.starMat.opacity = starVis;
      this.starMesh.scale.setScalar(0.4 + 0.6 * starVis);

      const haloPulse = (2.65 + 0.38 * Math.sin(elapsed * 1.7)) * starVis;
      this.starHaloSprite.scale.set(haloPulse, haloPulse, 1);
      this.starHaloMat.opacity = 0.9 * starVis;
      this.starPointLight.intensity = 3.2 * starVis * (0.85 + 0.15 * Math.sin(elapsed * 1.7));
    }

    // L7 立体装饰：入场生长 + 星云态淡出
    const ornFade = Math.max(0, 1.0 - morph * 1.9) * THREE.MathUtils.smoothstep(intro, 0.25, 0.88);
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
      this.ornamentGroup.scale.setScalar(0.32 + 0.68 * THREE.MathUtils.smoothstep(intro, 0.1, 0.9));
    }
  }

  dispose() {
    this.treeGeo.dispose();
    this.treeMat.dispose();
    this.baseGeo.dispose();
    this.baseMat.dispose();
    this.auraGeo.dispose();
    this.auraMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.starMesh.geometry.dispose();
    this.starMat.dispose();
    this.starHaloTex.dispose();
    this.starHaloMat.dispose();
    this.sphereInst.geometry.dispose();
    this.sphereMat.dispose();
    this.giftInst.geometry.dispose();
    this.giftMat.dispose();
    this.caneInst.geometry.dispose();
    this.caneMat.dispose();
  }
}
