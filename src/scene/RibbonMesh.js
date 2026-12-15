import * as THREE from 'three';
import { TREE_CONFIG } from '../config/themes.js';

/**
 * L2 电影级发光螺旋丝带网格（v3 升级）：
 * - 主流光丝带沿树身外缘盘绕 5.5 圈（复刻视频 1 连续缠绕光带）+ 2 条轻盈辅丝带
 * - 支持电影开场 `dust.trace(ribbon)` 阶段自下而上逐段勾勒点亮，并带炽亮光带前沿头
 */

const RIBBON_VERT = /* glsl */ `
  uniform float uMorph;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 p = position;
    p.y += sin(uv.x * 28.0 - uTime * 2.3) * 0.032;
    p.xz *= (1.0 + uMorph * 1.65);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform float uMorph;
  uniform vec3 uColor;
  uniform float uPhase;
  uniform float uStrength;
  varying vec2 vUv;

  void main() {
    float edge = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.64, vUv.y);
    float ends = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

    // 自下而上逐段勾勒点亮 + 炽白领跑光头
    float reveal = smoothstep(vUv.x - 0.025, vUv.x + 0.045, uReveal * 1.04);
    float headGlow = exp(-pow((vUv.x - uReveal) * 24.0, 2.0)) * step(0.02, uReveal) * step(uReveal, 0.99);

    float flow1 = 0.58 + 0.42 * sin(vUv.x * 34.0 - uTime * 2.8 + uPhase);
    float flow2 = pow(0.5 + 0.5 * sin(vUv.x * 68.0 - uTime * 4.6 + uPhase * 2.0), 4.0);
    float fadeMorph = max(0.0, 1.0 - uMorph * 1.7);

    float alpha = edge * ends * reveal * fadeMorph * (0.30 + 0.28 * flow1 + 0.32 * flow2) * uStrength;
    alpha += edge * headGlow * 0.95 * fadeMorph;
    if (alpha < 0.005) discard;

    vec3 col = uColor * (0.80 + 0.55 * flow1) + vec3(1.6, 1.45, 1.55) * (flow2 * 0.68 + headGlow * 1.6);
    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 0.95));
  }
`;

function createRibbonGeometry(ribbonIndex, turns, halfWidth, radiusMult) {
  const { height: H, radius: R, baseY } = TREE_CONFIG;
  const segments = 320;
  const baseAngle = ribbonIndex * 2.094;

  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = baseY + 0.38 + t * (H - 0.45);
    const r = (R * Math.pow(1.0 - t, 0.97) + 0.16) * radiusMult;
    const angle = baseAngle + t * turns * Math.PI * 2;

    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const nx = Math.cos(angle) * 0.36;
    const nz = Math.sin(angle) * 0.36;
    const ny = 0.93;

    const v0 = i * 2;
    const v1 = v0 + 1;

    positions[v0 * 3] = cx - nx * halfWidth;
    positions[v0 * 3 + 1] = y - ny * halfWidth;
    positions[v0 * 3 + 2] = cz - nz * halfWidth;

    positions[v1 * 3] = cx + nx * halfWidth;
    positions[v1 * 3 + 1] = y + ny * halfWidth;
    positions[v1 * 3 + 2] = cz + nz * halfWidth;

    uvs[v0 * 2] = t;
    uvs[v0 * 2 + 1] = 0;
    uvs[v1 * 2] = t;
    uvs[v1 * 2 + 1] = 1;

    if (i < segments) {
      indices.push(v0, v1, v0 + 2, v1, v1 + 2, v0 + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export class RibbonMesh {
  constructor(theme) {
    this.group = new THREE.Group();
    this.meshes = [];
    this.materials = [];

    const colorVec = new THREE.Vector3(...theme.ribbonColor);

    // 主丝带（5.5 圈高亮主光带）+ 2 条轻柔星尘辅带
    const specs = [
      { turns: 5.5, halfWidth: 0.085, radiusMult: 1.07, strength: 1.05 },
      { turns: 3.2, halfWidth: 0.06, radiusMult: 1.04, strength: 0.42 },
      { turns: 3.2, halfWidth: 0.06, radiusMult: 1.04, strength: 0.38 },
    ];

    specs.forEach((sp, i) => {
      const geo = createRibbonGeometry(i, sp.turns, sp.halfWidth, sp.radiusMult);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uReveal: { value: 0 },
          uMorph: { value: 0 },
          uColor: { value: colorVec.clone() },
          uPhase: { value: i * 2.1 },
          uStrength: { value: sp.strength },
        },
        vertexShader: RIBBON_VERT,
        fragmentShader: RIBBON_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.meshes.push(mesh);
      this.materials.push(mat);
    });
  }

  applyColor(vec3) {
    for (const mat of this.materials) {
      mat.uniforms.uColor.value.copy(vec3);
    }
  }

  update(elapsed, ribbonReveal, morph) {
    const visible = morph < 0.72 && ribbonReveal > 0.008;
    this.group.visible = visible;
    if (!visible) return;
    for (const mat of this.materials) {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uReveal.value = ribbonReveal;
      mat.uniforms.uMorph.value = morph;
    }
  }

  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    for (const m of this.materials) m.dispose();
  }
}
