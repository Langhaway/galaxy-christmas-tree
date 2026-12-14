import * as THREE from 'three';
import { TREE_CONFIG } from '../config/themes.js';

/**
 * L2 螺旋丝带网格：
 * - 3 条真正的 RibbonMesh（非粒子），宽 0.18，沿半径 1.04 倍螺旋走 2.6 圈
 * - 双面、加色、边缘 smoothstep 柔边、流光动画，颜色跟随主题 ribbonColor
 */

const RIBBON_VERT = /* glsl */ `
  uniform float uIntro;
  uniform float uMorph;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 p = position;
    float introEase = 1.0 - pow(1.0 - clamp(uIntro, 0.0, 1.0), 3.0);
    float s = mix(0.28, 1.0, introEase);
    p.xz *= s;
    p.y = mix(-4.6, p.y, s);

    // 轻微飘动波纹
    float flutter = sin(uv.x * 26.0 - uTime * 2.2) * 0.035;
    p.y += flutter;

    // 星云态时向外舒展散开
    p.xz *= (1.0 + uMorph * 1.6);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntro;
  uniform float uMorph;
  uniform vec3 uColor;
  uniform float uPhase;
  varying vec2 vUv;

  void main() {
    // 边缘 smoothstep 柔边
    float edge = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.66, vUv.y);
    // 首尾渐隐
    float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.90, vUv.x);
    // 沿丝带流动的星光高光带
    float flow1 = 0.55 + 0.45 * sin(vUv.x * 28.0 - uTime * 2.6 + uPhase);
    float flow2 = pow(0.5 + 0.5 * sin(vUv.x * 58.0 - uTime * 4.4 + uPhase * 2.0), 4.0);

    // 入场沿丝带从底向上点亮
    float reveal = smoothstep(vUv.x - 0.12, vUv.x + 0.06, uIntro * 1.12);
    float fadeMorph = max(0.0, 1.0 - uMorph * 1.65);

    float alpha = edge * ends * reveal * fadeMorph * (0.28 + 0.24 * flow1 + 0.28 * flow2);
    if (alpha < 0.005) discard;

    vec3 col = uColor * (0.72 + 0.55 * flow1) + vec3(1.1, 1.05, 0.95) * flow2 * 0.65;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

function createRibbonGeometry(ribbonIndex, totalRibbons) {
  const { height: H, radius: R, baseY } = TREE_CONFIG;
  const segments = 220;
  const turns = 2.6;
  const halfWidth = 0.09; // 宽 0.18
  const baseAngle = (ribbonIndex / totalRibbons) * Math.PI * 2;

  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = baseY + 0.25 + t * (H - 0.45);
    const r = (R * Math.pow(1.0 - t, 1.02) + 0.12) * 1.04;
    const angle = baseAngle + t * turns * Math.PI * 2;

    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;

    // 丝带法向略微外倾，呈现丝绸立体裹绕感
    const nx = Math.cos(angle) * 0.32;
    const nz = Math.sin(angle) * 0.32;
    const ny = 0.95;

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
      const a = v0;
      const b = v1;
      const c = v0 + 2;
      const d = v1 + 2;
      indices.push(a, b, c, b, d, c);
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

    const colorVec = new THREE.Vector3(
      theme.ribbonColor[0],
      theme.ribbonColor[1],
      theme.ribbonColor[2]
    );

    const count = 3;
    for (let i = 0; i < count; i++) {
      const geo = createRibbonGeometry(i, count);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uIntro: { value: 0 },
          uMorph: { value: 0 },
          uColor: { value: colorVec.clone() },
          uPhase: { value: i * 2.094 },
        },
        vertexShader: RIBBON_VERT,
        fragmentShader: RIBBON_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.meshes.push(mesh);
      this.materials.push(mat);
    }
  }

  applyColor(vec3) {
    for (const mat of this.materials) {
      mat.uniforms.uColor.value.copy(vec3);
    }
  }

  update(elapsed, intro, morph) {
    const visible = morph < 0.72 && intro > 0.02;
    this.group.visible = visible;
    if (!visible) return;
    for (const mat of this.materials) {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uIntro.value = intro;
      mat.uniforms.uMorph.value = morph;
    }
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
  }
}
