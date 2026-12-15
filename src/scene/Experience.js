import * as THREE from 'three';
import {
  THEMES,
  TREE_CONFIG,
  QUALITY_PRESETS,
  QUALITY_ORDER,
  detectInitialQuality,
} from '../config/themes.js';
import { TreeParticles } from './TreeParticles.js';
import { RibbonMesh } from './RibbonMesh.js';
import { ShootingStar } from './ShootingStar.js';
import { SparkBurst } from './SparkBurst.js';
import { PhotoWall } from './PhotoWall.js';
import { PhotoFireworks } from './PhotoFireworks.js';
import { CinematicDirector } from './CinematicDirector.js';

/**
 * 场景总控 Experience v3：
 * - WebGL2 + ACESFilmicToneMapping + 上下文丢失/恢复容错
 * - 极黑高对比深空 Shader + 地面星尘柔雾 + 跟随相机柔光平面
 * - 集成 15.6 秒 CinematicDirector 电影级开场（礼盒开启 → 螺旋光球 → 横向星云 → 11层松枝树 → 5.5圈丝带 → 粒子爱心）
 * - 1.5s 整场景主题插值 + 4 秒采样自动画质管理 + 鼠标/触控/手势统一交互
 */

const SKY_VERT = /* glsl */ `
  varying vec2 vScreenUv;
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec4 clip = projectionMatrix * mv;
    vScreenUv = clip.xy / max(clip.w, 0.0001);
    gl_Position = clip;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uSkyBase;
  uniform vec3 uSkyGlow;
  uniform vec3 uFloorHaze;
  uniform float uTime;
  varying vec2 vScreenUv;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 uv = vScreenUv * vec2(0.85, 0.95);
    float radialGlow = exp(-dot(uv, uv) * 1.3);
    vec3 col = uSkyBase + uSkyGlow * radialGlow;

    float horizon = smoothstep(0.08, -0.45, vDir.y);
    col += uFloorHaze * horizon * 0.36;

    // 极细微深空圆点星辰
    vec2 starCoord = vDir.xz / (abs(vDir.y) + 0.42) * 38.0;
    vec2 grid = floor(starCoord);
    vec2 cellUv = fract(starCoord) - 0.5;
    float rnd = hash21(grid);
    if (rnd > 0.968 && vDir.y > -0.05) {
      vec2 jitter = vec2(hash21(grid + 7.1), hash21(grid + 19.3)) - 0.5;
      float d = length(cellUv - jitter * 0.45);
      float dotGlow = exp(-d * d * 95.0) * smoothstep(0.26, 0.0, d);
      float tw = 0.55 + 0.45 * sin(uTime * (1.6 + rnd * 4.5) + rnd * 90.0);
      col += vec3(0.70, 0.78, 0.96) * dotGlow * tw * smoothstep(-0.05, 0.25, vDir.y);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const HAZE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HAZE_FRAG = /* glsl */ `
  uniform vec3 uFloorHaze;
  uniform float uIntro;
  uniform float uMorph;
  varying vec2 vUv;
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0) discard;
    float glow = exp(-r2 * 3.8) * (1.0 - r2);
    float alpha = glow * 0.52 * uIntro * (1.0 - uMorph * 0.65);
    gl_FragColor = vec4(uFloorHaze * 1.8 * alpha, alpha);
  }
`;

function createSoftGlowTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255, 232, 245, 0.44)');
  g.addColorStop(0.35, 'rgba(255, 175, 215, 0.16)');
  g.addColorStop(0.7, 'rgba(180, 125, 200, 0.04)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cloneThemeVectors(theme) {
  return {
    palette: theme.palette.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    starBody: new THREE.Vector3(...theme.starBody),
    starCore: new THREE.Vector3(...theme.starCore),
    skyBase: new THREE.Vector3(...theme.skyBase),
    skyGlow: new THREE.Vector3(...theme.skyGlow),
    floorHaze: new THREE.Vector3(...theme.floorHaze),
    ribbonColor: new THREE.Vector3(...theme.ribbonColor),
  };
}

export class Experience {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.disposed = false;
    this.paused = false;

    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
      stencil: false,
    });
    if (!gl) throw new Error('WEBGL2_UNAVAILABLE');

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      TREE_CONFIG.cameraFov,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      140
    );

    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.themeIndex = 0;
    this.blendedTheme = cloneThemeVectors(THEMES[0]);
    this.fromTheme = cloneThemeVectors(THEMES[0]);
    this.toTheme = cloneThemeVectors(THEMES[0]);
    this.themeLerp = 1.0;

    this.qualityKey = detectInitialQuality();
    this.qualityLocked = false;
    this.autoSampleStart = 5.0;
    this.frameTimes = [];
    this.autoChecked = false;

    this.elapsed = 0;
    this.morphTarget = 0.0;
    this.morphCurrent = 0.0;
    this.autoRotate = true;

    this.orbitYaw = 0;
    this.orbitYawTarget = 0;
    this.orbitPitch = 0.06;
    this.orbitPitchTarget = 0.06;
    this.zoomFactor = 1.0;
    this.zoomTarget = 1.0;
    this.baseCameraDist = TREE_CONFIG.cameraEndZ;

    this._pointerDown = false;
    this._pointerMoved = false;
    this._lastX = 0;
    this._lastY = 0;
    this._downX = 0;
    this._downY = 0;
    this._pinchDist = 0;
    this._activePointers = new Map();
    this._ndc = new THREE.Vector2();
    this._rayPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._raycaster = new THREE.Raycaster();
    this._hitPoint = new THREE.Vector3();

    this._buildEnvironment();
    this._buildLights();
    this._buildBackdrop();
    this._buildModules();
    this.setQuality(this.qualityKey, false);
    this.resize();
    this._bindEvents();

    // 默认在信封开启前呈现轻微呼吸的成品或待命礼盒态，由 main.js 决定何时启动电影开场
    if (this.reducedMotion) {
      this.director.skipToEnd();
    }
  }

  _buildEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0b0a18);
    const panels = [
      { pos: [6, 8, 6], col: 0xffd5ec, scale: [5, 5, 1] },
      { pos: [-7, 5, 4], col: 0x9ec8ff, scale: [5, 5, 1] },
      { pos: [0, -6, 4], col: 0x4b2438, scale: [8, 2, 8] },
      { pos: [0, 9, -6], col: 0xffe4c4, scale: [6, 4, 1] },
    ];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (const lp of panels) {
      const m = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: lp.col }));
      m.position.set(...lp.pos);
      m.scale.set(...lp.scale);
      envScene.add(m);
    }
    const rt = pmrem.fromScene(envScene, 0.04);
    this.envRenderTarget = rt;
    this.scene.environment = rt.texture;
    boxGeo.dispose();
    pmrem.dispose();
  }

  _buildLights() {
    this.ambientLight = new THREE.HemisphereLight(0xf2deff, 0x1a1020, 0.72);
    this.keyLight = new THREE.DirectionalLight(0xffdff0, 1.85);
    this.keyLight.position.set(7, 10, 9);
    this.rimLight = new THREE.DirectionalLight(0x88b4ff, 0.92);
    this.rimLight.position.set(-8, 6, -7);
    this.scene.add(this.ambientLight, this.keyLight, this.rimLight);
  }

  _buildBackdrop() {
    const skyGeo = new THREE.SphereGeometry(72, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uSkyBase: { value: this.blendedTheme.skyBase.clone() },
        uSkyGlow: { value: this.blendedTheme.skyGlow.clone() },
        uFloorHaze: { value: this.blendedTheme.floorHaze.clone() },
        uTime: { value: 0 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.renderOrder = -10;
    this.scene.add(this.skyMesh);

    const hazeGeo = new THREE.PlaneGeometry(18, 18);
    this.hazeMat = new THREE.ShaderMaterial({
      uniforms: {
        uFloorHaze: { value: this.blendedTheme.floorHaze.clone() },
        uIntro: { value: 1.0 },
        uMorph: { value: 0 },
      },
      vertexShader: HAZE_VERT,
      fragmentShader: HAZE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.hazeMesh = new THREE.Mesh(hazeGeo, this.hazeMat);
    this.hazeMesh.rotation.x = -Math.PI / 2;
    this.hazeMesh.position.y = TREE_CONFIG.baseY - 0.14;
    this.hazeMesh.renderOrder = 0;
    this.scene.add(this.hazeMesh);

    this.treeGlowTex = createSoftGlowTexture();
    this.treeGlowMat = new THREE.SpriteMaterial({
      map: this.treeGlowTex,
      color: new THREE.Color(0xffb5d8),
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.treeGlowSprite = new THREE.Sprite(this.treeGlowMat);
    this.treeGlowSprite.position.set(0, 0.2, -1.2);
    this.treeGlowSprite.scale.set(13.5, 15.5, 1);
    this.treeGlowSprite.renderOrder = 0;
    this.scene.add(this.treeGlowSprite);
  }

  _buildModules() {
    const theme = THEMES[this.themeIndex];
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);

    this.tree = new TreeParticles(theme);
    this.ribbons = new RibbonMesh(theme);
    this.director = new CinematicDirector(theme);
    this.shootingStars = new ShootingStar(3);
    this.sparkBurst = new SparkBurst();
    this.photoWall = new PhotoWall();
    this.photoFireworks = new PhotoFireworks();

    // 默认在纯电影开场阶段先隐藏环绕照片墙，保持如视频 1 般极致纯净；点击「照片」或按钮可随时开启
    this.photoWall.setVisible(false);

    this.worldRoot.add(this.tree.group, this.ribbons.group, this.director.group);
    this.scene.add(
      this.shootingStars.group,
      this.sparkBurst.points,
      this.photoWall.group,
      this.photoFireworks.points
    );
  }

  startCinematic() {
    this.setMorphTarget(0);
    this.orbitPitchTarget = 0.06;
    this.zoomTarget = 1.0;
    if (this.reducedMotion) {
      this.director.skipToEnd();
      this.callbacks.onCinematicStage?.(6);
      this.callbacks.onCinematicComplete?.();
    } else {
      this.director.start();
      this.callbacks.onCinematicStage?.(1);
    }
  }

  skipCinematic() {
    this.director.skipToEnd();
    this.callbacks.onCinematicStage?.(6);
    this.callbacks.onCinematicComplete?.();
  }

  setPaused(flag) {
    this.paused = flag;
  }

  setTheme(index) {
    const nextIdx = ((index % THEMES.length) + THEMES.length) % THEMES.length;
    if (nextIdx === this.themeIndex && this.themeLerp >= 1.0) return THEMES[nextIdx];
    this.fromTheme = {
      palette: this.blendedTheme.palette.map((v) => v.clone()),
      starBody: this.blendedTheme.starBody.clone(),
      starCore: this.blendedTheme.starCore.clone(),
      skyBase: this.blendedTheme.skyBase.clone(),
      skyGlow: this.blendedTheme.skyGlow.clone(),
      floorHaze: this.blendedTheme.floorHaze.clone(),
      ribbonColor: this.blendedTheme.ribbonColor.clone(),
    };
    this.themeIndex = nextIdx;
    this.toTheme = cloneThemeVectors(THEMES[nextIdx]);
    this.themeLerp = 0.0;
    this.tree.applyOrnamentColors(THEMES[nextIdx].ornamentColors);
    this.callbacks.onThemeChange?.(THEMES[nextIdx], nextIdx);
    return THEMES[nextIdx];
  }

  getCurrentTheme() {
    return THEMES[this.themeIndex];
  }

  setMorphTarget(target) {
    this.morphTarget = THREE.MathUtils.clamp(target, 0, 1);
    this.callbacks.onMorphChange?.(this.morphTarget > 0.5);
  }

  toggleMorph() {
    this.setMorphTarget(this.morphTarget > 0.5 ? 0 : 1);
    return this.morphTarget > 0.5;
  }

  setPhotos(photos) {
    this.photoWall.setPhotos(photos);
  }

  setQuality(key, lockByUser = true) {
    const preset = QUALITY_PRESETS[key] || QUALITY_PRESETS.medium;
    this.qualityKey = preset.key;
    if (lockByUser) this.qualityLocked = true;

    this.resize();
    const dpr = this.renderer.getPixelRatio();
    this.tree.applyQuality(preset, dpr);
    this.director.setPixelRatio(dpr);
    this.sparkBurst.applyQuality(preset, dpr);
    this.photoFireworks.applyQuality(preset, dpr);
    this.callbacks.onQualityChange?.(preset);
  }

  resize() {
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);
    const preset = QUALITY_PRESETS[this.qualityKey] || QUALITY_PRESETS.medium;

    let dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
    const maxActual = Math.max(width, height) * dpr;
    if (maxActual > preset.maxDim) {
      dpr = Math.max(0.75, preset.maxDim / Math.max(width, height));
    }

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);

    const aspect = width / height;
    this.camera.aspect = aspect;
    if (aspect < 0.78) {
      this.baseCameraDist = TREE_CONFIG.cameraEndZ + (0.78 - aspect) * 20.5;
      this.camera.fov = 44;
    } else if (aspect < 1.15) {
      this.baseCameraDist = TREE_CONFIG.cameraEndZ + (1.15 - aspect) * 6.5;
      this.camera.fov = 42;
    } else {
      this.baseCameraDist = TREE_CONFIG.cameraEndZ;
      this.camera.fov = TREE_CONFIG.cameraFov;
    }
    this.camera.updateProjectionMatrix();

    if (this.tree) {
      this.tree.applyQuality(preset, dpr);
      this.director.setPixelRatio(dpr);
      this.sparkBurst.applyQuality(preset, dpr);
      this.photoFireworks.applyQuality(preset, dpr);
    }
  }

  applyGestureOrbit(yawDelta, zoomNormalized) {
    if (Math.abs(yawDelta) > 0.0005) this.orbitYawTarget += yawDelta;
    if (typeof zoomNormalized === 'number') {
      this.zoomTarget = THREE.MathUtils.clamp(zoomNormalized, 0.72, 1.38);
    }
  }

  captureSnapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._onContextLost = (e) => { e.preventDefault(); this.callbacks.onContextLost?.(); };
    this._onContextRestored = () => { this._buildEnvironment(); this.resize(); this.callbacks.onContextRestored?.(); };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

    this._onPointerDown = (e) => {
      if (this.paused) return;
      this._activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._activePointers.size === 1) {
        this._pointerDown = true;
        this._pointerMoved = false;
        this._lastX = e.clientX; this._lastY = e.clientY;
        this._downX = e.clientX; this._downY = e.clientY;
      } else if (this._activePointers.size === 2) {
        const pts = Array.from(this._activePointers.values());
        this._pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };

    this._onPointerMove = (e) => {
      if (this.paused || !this._activePointers.has(e.pointerId)) return;
      this._activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._activePointers.size === 2) {
        const pts = Array.from(this._activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this._pinchDist > 10) {
          this.zoomTarget = THREE.MathUtils.clamp(this.zoomTarget * (this._pinchDist / Math.max(10, dist)), 0.72, 1.42);
        }
        this._pinchDist = dist;
        this._pointerMoved = true;
        return;
      }
      if (!this._pointerDown) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX; this._lastY = e.clientY;
      if (Math.hypot(e.clientX - this._downX, e.clientY - this._downY) > 6) this._pointerMoved = true;
      this.orbitYawTarget += dx * 0.0065;
      this.orbitPitchTarget = THREE.MathUtils.clamp(this.orbitPitchTarget + dy * 0.004, -0.26, 0.45);
    };

    this._onPointerUp = (e) => {
      this._activePointers.delete(e.pointerId);
      if (this._activePointers.size < 2) this._pinchDist = 0;
      if (this._pointerDown && !this._pointerMoved && this._activePointers.size === 0 && !this.paused) {
        this._handleTap(e.clientX, e.clientY);
      }
      if (this._activePointers.size === 0) this._pointerDown = false;
    };

    this._onWheel = (e) => {
      if (this.paused) return;
      e.preventDefault();
      this.zoomTarget = THREE.MathUtils.clamp(this.zoomTarget + e.deltaY * 0.00055, 0.72, 1.42);
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _handleTap(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    const hitCard = this.photoWall.pickAtNDC(this._ndc, this.camera);
    if (hitCard) {
      if (this.photoWall.focusedCard === hitCard) {
        this.photoWall.clearFocus();
        this.callbacks.onPhotoFocus?.(null);
      } else {
        this.photoWall.focusCard(hitCard);
        this.callbacks.onPhotoFocus?.(hitCard.record);
      }
      return;
    }
    if (this.photoWall.focusedCard) {
      this.photoWall.clearFocus();
      this.callbacks.onPhotoFocus?.(null);
      return;
    }

    this._raycaster.setFromCamera(this._ndc, this.camera);
    this._rayPlane.normal.copy(this.camera.position).normalize();
    this._rayPlane.constant = 0;
    if (this._raycaster.ray.intersectPlane(this._rayPlane, this._hitPoint)) {
      this.sparkBurst.spawnClickBurst(this._hitPoint, this.blendedTheme.palette, 120);
      this.callbacks.onSparkClick?.();
    }
  }

  _updateThemeTransition(dt) {
    if (this.themeLerp >= 1.0) return;
    this.themeLerp = Math.min(1.0, this.themeLerp + dt / TREE_CONFIG.themeTransitionDuration);
    const t = this.themeLerp < 0.5
      ? 4 * this.themeLerp * this.themeLerp * this.themeLerp
      : 1 - Math.pow(-2 * this.themeLerp + 2, 3) / 2;

    for (let i = 0; i < 5; i++) {
      this.blendedTheme.palette[i].lerpVectors(this.fromTheme.palette[i], this.toTheme.palette[i], t);
    }
    this.blendedTheme.starBody.lerpVectors(this.fromTheme.starBody, this.toTheme.starBody, t);
    this.blendedTheme.starCore.lerpVectors(this.fromTheme.starCore, this.toTheme.starCore, t);
    this.blendedTheme.skyBase.lerpVectors(this.fromTheme.skyBase, this.toTheme.skyBase, t);
    this.blendedTheme.skyGlow.lerpVectors(this.fromTheme.skyGlow, this.toTheme.skyGlow, t);
    this.blendedTheme.floorHaze.lerpVectors(this.fromTheme.floorHaze, this.toTheme.floorHaze, t);
    this.blendedTheme.ribbonColor.lerpVectors(this.fromTheme.ribbonColor, this.toTheme.ribbonColor, t);

    this.tree.applyThemeBlend(this.blendedTheme);
    this.ribbons.applyColor(this.blendedTheme.ribbonColor);
    this.director.applyThemeBlend(this.blendedTheme);
    this.shootingStars.setColor(this.blendedTheme.palette[2]);
    this.photoWall.setAccentColor(this.blendedTheme.ribbonColor);

    this.skyMat.uniforms.uSkyBase.value.copy(this.blendedTheme.skyBase);
    this.skyMat.uniforms.uSkyGlow.value.copy(this.blendedTheme.skyGlow);
    this.skyMat.uniforms.uFloorHaze.value.copy(this.blendedTheme.floorHaze);
    this.hazeMat.uniforms.uFloorHaze.value.copy(this.blendedTheme.floorHaze);

    this.treeGlowMat.color.setRGB(
      Math.min(this.blendedTheme.palette[0].x * 0.42, 1.0),
      Math.min(this.blendedTheme.palette[0].y * 0.42, 1.0),
      Math.min(this.blendedTheme.palette[0].z * 0.42, 1.0)
    );
  }

  _monitorPerformance(dtMs) {
    if (this.qualityLocked || this.autoChecked || this.paused) return;
    if (this.elapsed < this.autoSampleStart) return;
    this.frameTimes.push(dtMs);
    if (this.frameTimes.length < 90) return;

    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;

    if (avg > 34) {
      const idx = QUALITY_ORDER.indexOf(this.qualityKey);
      if (idx > 0) {
        const nextKey = QUALITY_ORDER[idx - 1];
        this.setQuality(nextKey, false);
        this.autoSampleStart = this.elapsed + 3.0;
        this.callbacks.onQualityAutoDowngrade?.(QUALITY_PRESETS[nextKey], avg);
      } else {
        this.autoChecked = true;
      }
    } else if (avg < 19) {
      this.autoChecked = true;
      this.qualityLocked = true;
    } else {
      this.autoChecked = true;
    }
  }

  update(rawDt) {
    if (this.disposed || this.paused) return;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;
    this._monitorPerformance(rawDt * 1000);
    this._updateThemeTransition(dt);

    // 1. 更新 15.6 秒电影开场导演状态
    this.director.update(dt, {
      onStageChange: (stage) => this.callbacks.onCinematicStage?.(stage),
      onOrbBurst: (pos) => {
        this.sparkBurst.spawnClassicShell(pos, this.blendedTheme.palette, 220);
        this.callbacks.onOrbBurst?.();
      },
      onComplete: () => this.callbacks.onCinematicComplete?.(),
    });
    const cine = this.director.state;

    // 2. 星云形态阻尼插值
    const morphDamp = 1.0 - Math.exp(-dt * TREE_CONFIG.morphDamping);
    this.morphCurrent += (this.morphTarget - this.morphCurrent) * morphDamp;

    // 3. 相机平滑推进与缓慢环绕
    const camDamp = 1.0 - Math.exp(-dt * 5.0);
    if (this.autoRotate && !this._pointerDown && !this.photoWall.focusedCard) {
      this.orbitYawTarget += dt * (this.morphCurrent > 0.5 ? 0.09 : 0.13);
    }
    this.orbitYaw += (this.orbitYawTarget - this.orbitYaw) * camDamp;
    this.orbitPitch += (this.orbitPitchTarget - this.orbitPitch) * camDamp;
    this.zoomFactor += (this.zoomTarget - this.zoomFactor) * camDamp;

    const dist = this.baseCameraDist * this.zoomFactor * cine.cameraZFactor;
    const lookY = -1.15;
    this.camera.position.set(
      Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist,
      TREE_CONFIG.cameraY + Math.sin(this.orbitPitch) * dist,
      Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist
    );
    this.camera.lookAt(0, lookY, 0);

    // 4. 更新全部视觉层
    this.skyMat.uniforms.uTime.value = this.elapsed;
    this.hazeMat.uniforms.uIntro.value = Math.max(0.25, cine.form);
    this.hazeMat.uniforms.uMorph.value = this.morphCurrent;
    this.treeGlowMat.opacity = 0.28 * Math.max(cine.scatter * 0.6, cine.form) * (1.0 - this.morphCurrent * 0.45);

    this.tree.update(this.elapsed, cine, this.morphCurrent, this.camera);
    this.ribbons.update(this.elapsed, cine.ribbonReveal, this.morphCurrent);
    this.shootingStars.update(dt);
    this.sparkBurst.update(dt);
    this.photoWall.update(this.elapsed, dt, cine.form, this.morphCurrent, this.camera);
    this.photoFireworks.update(dt, this.elapsed);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);

    this.tree.dispose();
    this.ribbons.dispose();
    this.director.dispose();
    this.shootingStars.dispose();
    this.sparkBurst.dispose();
    this.photoWall.dispose();
    this.photoFireworks.dispose();

    this.skyMesh.geometry.dispose(); this.skyMat.dispose();
    this.hazeMesh.geometry.dispose(); this.hazeMat.dispose();
    this.treeGlowTex.dispose(); this.treeGlowMat.dispose();
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
  }
}
