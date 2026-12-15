import * as THREE from 'three';
import { TREE_CONFIG } from '../config/themes.js';
import { createAnamorphicFlareTexture } from './TreeParticles.js';

/**
 * 电影级 15.6 秒叙事开场导演（复刻视频 1 `noel.js` 全流程 + 3D 螺旋上升光球与电影拉丝光斑）：
 *
 * 时间轴：
 * - 0.0 ~ 2.2s  Stage 1: gift.open()             礼盒缓缓掀盖，盒内爆发横向电影拉丝光斑
 * - 2.2 ~ 5.0s  Stage 2: await light.spiral()    炽白粉金光球拖着星尘彗尾从礼盒螺旋升空
 * - 5.0 ~ 7.2s  Stage 3: light.scatter()         光球在半空炸散成横向粉白星云云团
 * - 7.2 ~ 10.6s Stage 4: dust.gather(); formFrom 星尘汇聚并逐层编织出 11 层下垂松枝圣诞树
 * - 10.6 ~ 13.0s Stage 5: dust.trace(ribbon)     5.5 圈发光丝带自底向上盘绕点亮
 * - 13.0 ~ 15.6s Stage 6: tree.tip = heart(dust) 树顶粒子爱心绽放 + write("Merry Christmas") 情书淡入
 */

const TRAIL_VERT = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    if (aAlpha <= 0.005) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp((95.0 / max(-mvPos.z, 1.5)) * aSize * uPixelRatio, 1.5, 22.0 * uPixelRatio);
  }
`;

const TRAIL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float e = exp(-r * r * 16.0) + exp(-r * r * 5.0) * 0.55;
    vec3 col = mix(uColor, vec3(3.2, 3.0, 3.1), 0.45) * e;
    gl_FragColor = vec4(col * vAlpha, clamp(vAlpha * e, 0.0, 0.95));
  }
`;

const TRAIL_COUNT = 220;

export class CinematicDirector {
  constructor(theme) {
    this.group = new THREE.Group();
    this.time = 0;
    this.running = false;
    this.completed = false;
    this.stageIndex = 0;

    // 输出给场景的每一帧导演控制态
    this.state = {
      giftOpen: 0,
      giftFlare: 0,
      scatter: 0,
      form: 0,
      ribbonReveal: 0,
      topReveal: 0,
      cameraZFactor: 1.0,
      progress: 0,
    };

    // 螺旋上升光球（核心 + 电影横向拉丝光斑）
    this.flareTex = createAnamorphicFlareTexture();
    this.orbMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      color: new THREE.Color(2.4, 1.65, 2.1),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.orbSprite = new THREE.Sprite(this.orbMat);
    this.orbSprite.scale.set(4.6, 1.45, 1);
    this.orbSprite.renderOrder = 7;
    this.orbSprite.visible = false;
    this.group.add(this.orbSprite);

    // 螺旋光球彗星拖尾粒子池
    this.trailPos = new Float32Array(TRAIL_COUNT * 3);
    this.trailAlpha = new Float32Array(TRAIL_COUNT);
    this.trailSize = new Float32Array(TRAIL_COUNT);
    this.trailAge = new Float32Array(TRAIL_COUNT);
    this.trailLife = new Float32Array(TRAIL_COUNT);
    this.trailCursor = 0;

    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    this.trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.trailAlpha, 1));
    this.trailGeo.setAttribute('aSize', new THREE.BufferAttribute(this.trailSize, 1));

    this.trailMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColor: { value: new THREE.Vector3(...theme.ribbonColor) },
      },
      vertexShader: TRAIL_VERT,
      fragmentShader: TRAIL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailPoints = new THREE.Points(this.trailGeo, this.trailMat);
    this.trailPoints.renderOrder = 6;
    this.trailPoints.frustumCulled = false;
    this.group.add(this.trailPoints);

    this._lastEmitBurst = false;
  }

  applyThemeBlend(blended) {
    this.trailMat.uniforms.uColor.value.copy(blended.ribbonColor);
    this.orbMat.color.setRGB(
      Math.min(blended.ribbonColor.x * 0.78, 2.5),
      Math.min(blended.ribbonColor.y * 0.78, 2.5),
      Math.min(blended.ribbonColor.z * 0.78, 2.5)
    );
  }

  setPixelRatio(dpr) {
    this.trailMat.uniforms.uPixelRatio.value = dpr;
  }

  /**
   * 从头开始播放 15.6 秒电影叙事开场
   */
  start() {
    this.time = 0;
    this.running = true;
    this.completed = false;
    this.stageIndex = 0;
    this._lastEmitBurst = false;
    this.trailAlpha.fill(0);
    this.trailGeo.attributes.aAlpha.needsUpdate = true;
    this._evalState(0);
  }

  /**
   * 立即呈现成品状态（跳过开场或 prefers-reduced-motion）
   */
  skipToEnd() {
    this.time = TREE_CONFIG.cinematicDuration;
    this.running = false;
    this.completed = true;
    this.stageIndex = 6;
    this.orbSprite.visible = false;
    this.trailAlpha.fill(0);
    this.trailGeo.attributes.aAlpha.needsUpdate = true;
    this._evalState(this.time);
  }

  _emitTrail(x, y, z) {
    const idx = this.trailCursor;
    this.trailCursor = (this.trailCursor + 1) % TRAIL_COUNT;
    const i3 = idx * 3;
    this.trailPos[i3] = x + (Math.random() - 0.5) * 0.14;
    this.trailPos[i3 + 1] = y + (Math.random() - 0.5) * 0.14;
    this.trailPos[i3 + 2] = z + (Math.random() - 0.5) * 0.14;
    this.trailAlpha[idx] = 0.95;
    this.trailSize[idx] = 0.9 + Math.random() * 1.1;
    this.trailAge[idx] = 0;
    this.trailLife[idx] = 0.65 + Math.random() * 0.45;
  }

  _evalState(t) {
    const ss = THREE.MathUtils.smoothstep;

    // 1. 礼盒掀盖（0.3s ~ 2.0s）与礼盒爆发横向电影光斑（0.8s ~ 3.4s）
    const giftOpen = ss(t, 0.25, 1.9);
    const giftFlareIn = ss(t, 0.7, 1.85);
    const giftFlareOut = 1.0 - ss(t, 2.3, 3.8);
    const giftFlare = giftFlareIn * giftFlareOut + 0.16 * giftOpen * (1.0 - ss(t, 6.0, 10.0));

    // 2. 粒子横向炸散（4.8s ~ 6.4s）
    const scatter = ss(t, 4.8, 6.35);

    // 3. 星尘汇聚并逐层凝聚成松枝圣诞树（7.0s ~ 10.6s）
    const form = ss(t, 7.0, 10.65);

    // 4. 5.5 圈发光丝带自底向上勾勒（10.4s ~ 13.0s）
    const ribbonReveal = ss(t, 10.4, 13.0);

    // 5. 树顶粒子爱心凝聚（12.7s ~ 14.6s）
    const topReveal = ss(t, 12.7, 14.6);

    // 相机距离：开场轻微拉远俯瞰，礼盒炸开后顺滑推进到最佳构图
    const cameraZFactor = THREE.MathUtils.lerp(1.16, 1.0, ss(t, 1.2, 11.5));

    this.state.giftOpen = giftOpen;
    this.state.giftFlare = giftFlare;
    this.state.scatter = scatter;
    this.state.form = form;
    this.state.ribbonReveal = ribbonReveal;
    this.state.topReveal = topReveal;
    this.state.cameraZFactor = cameraZFactor;
    this.state.progress = Math.min(1, t / TREE_CONFIG.cinematicDuration);

    // 当前阶段索引（供 noel.js 代码同步与音效触发）
    let stage = 0;
    if (t < 2.2) stage = 1;       // gift.open()
    else if (t < 4.9) stage = 2;  // light.spiral()
    else if (t < 7.0) stage = 3;  // light.scatter()
    else if (t < 10.4) stage = 4; // dust.gather(); tree.formFrom(dust)
    else if (t < 12.8) stage = 5; // dust.trace(ribbon)
    else stage = 6;               // tree.tip = heart(dust); write("Merry Christmas")

    return stage;
  }

  update(dt, callbacks = {}) {
    if (this.running) {
      this.time += dt;
      const nextStage = this._evalState(this.time);
      if (nextStage !== this.stageIndex) {
        this.stageIndex = nextStage;
        callbacks.onStageChange?.(nextStage, this.time);
      }

      // 螺旋升空光球轨迹（2.0s ~ 5.2s）
      if (this.time >= 1.9 && this.time <= 5.4) {
        const u = THREE.MathUtils.clamp((this.time - 1.9) / 3.05, 0, 1);
        const ease = 1.0 - Math.pow(1.0 - u, 2.0);
        const y = THREE.MathUtils.lerp(TREE_CONFIG.baseY + 0.65, 1.25, ease);
        const r = Math.sin(u * Math.PI) * 2.65 + (1 - u) * 0.25;
        const ang = u * Math.PI * 5.2;
        const ox = Math.cos(ang) * r;
        const oz = Math.sin(ang) * r;

        this.orbSprite.visible = true;
        this.orbSprite.position.set(ox, y, oz);

        // 到达顶点（u -> 1）爆发横向强光炸散
        const burst = THREE.MathUtils.smoothstep(this.time, 4.7, 5.05) * (1.0 - THREE.MathUtils.smoothstep(this.time, 5.05, 5.45));
        this.orbMat.opacity = Math.min(1.0, THREE.MathUtils.smoothstep(this.time, 1.9, 2.35) * (1.0 - THREE.MathUtils.smoothstep(this.time, 5.1, 5.42)) + burst);
        this.orbSprite.scale.set(3.8 + burst * 11.5, 1.15 + burst * 2.5, 1);

        if (u < 0.98) {
          this._emitTrail(ox, y, oz);
          this._emitTrail(ox, y, oz);
        } else if (!this._lastEmitBurst) {
          this._lastEmitBurst = true;
          callbacks.onOrbBurst?.(new THREE.Vector3(ox, y, oz));
        }
      } else {
        this.orbSprite.visible = false;
      }

      if (this.time >= TREE_CONFIG.cinematicDuration) {
        this.running = false;
        this.completed = true;
        callbacks.onComplete?.();
      }
    }

    // 更新螺旋尾迹衰减
    let trailDirty = false;
    for (let i = 0; i < TRAIL_COUNT; i++) {
      if (this.trailAlpha[i] <= 0.005) continue;
      trailDirty = true;
      this.trailAge[i] += dt;
      const f = this.trailAge[i] / Math.max(0.05, this.trailLife[i]);
      if (f >= 1) {
        this.trailAlpha[i] = 0;
      } else {
        this.trailPos[i * 3 + 1] -= 0.18 * dt;
        this.trailAlpha[i] = (1.0 - f) * 0.9;
      }
    }
    if (trailDirty) {
      this.trailGeo.attributes.position.needsUpdate = true;
      this.trailGeo.attributes.aAlpha.needsUpdate = true;
      this.trailGeo.attributes.aSize.needsUpdate = true;
    }
  }

  dispose() {
    this.flareTex.dispose();
    this.orbMat.dispose();
    this.trailGeo.dispose();
    this.trailMat.dispose();
  }
}
