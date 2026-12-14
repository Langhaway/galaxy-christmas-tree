import * as THREE from 'three';

/**
 * L6 流星：3 颗，间隔 6~14s，斜线划过夜空，头亮尾淡（顶点色 alpha 沿长度衰减）
 */

const METEOR_VERT = /* glsl */ `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const METEOR_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float a = pow(vAlpha, 1.8) * uOpacity;
    vec3 col = mix(uColor, vec3(3.2, 3.0, 2.7), pow(vAlpha, 4.0));
    gl_FragColor = vec4(col * a, a);
  }
`;

export class ShootingStar {
  constructor(count = 3) {
    this.group = new THREE.Group();
    this.stars = [];
    this.tint = new THREE.Vector3(2.2, 1.95, 1.35);

    const segments = 24;
    for (let i = 0; i < count; i++) {
      const positions = new Float32Array(segments * 3);
      const alphas = new Float32Array(segments);
      for (let s = 0; s < segments; s++) {
        // s=0 是尾巴(0.0)，s=segments-1 是流星头(1.0)
        alphas[s] = s / (segments - 1);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: this.tint.clone() },
          uOpacity: { value: 0 },
        },
        vertexShader: METEOR_VERT,
        fragmentShader: METEOR_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.renderOrder = 2;
      this.group.add(line);

      this.stars.push({
        line,
        geo,
        mat,
        segments,
        active: false,
        cooldown: 2.5 + i * 3.8 + Math.random() * 4.5,
        age: 0,
        duration: 1.35,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        speed: 18,
        tailLen: 4.5,
      });
    }
  }

  setColor(vec3) {
    this.tint.copy(vec3);
    for (const s of this.stars) {
      s.mat.uniforms.uColor.value.copy(vec3);
    }
  }

  _spawn(star) {
    const fromLeft = Math.random() < 0.5;
    const sx = (fromLeft ? -1 : 1) * (10 + Math.random() * 8);
    const sy = 5.5 + Math.random() * 6.0;
    const sz = -10 - Math.random() * 14;
    star.start.set(sx, sy, sz);

    const dx = (fromLeft ? 1 : -1) * (0.78 + Math.random() * 0.25);
    const dy = -(0.42 + Math.random() * 0.22);
    const dz = (Math.random() - 0.5) * 0.2;
    star.dir.set(dx, dy, dz).normalize();

    star.speed = 16 + Math.random() * 9;
    star.tailLen = 3.6 + Math.random() * 2.8;
    star.duration = 0.95 + Math.random() * 0.55;
    star.age = 0;
    star.active = true;
  }

  update(dt) {
    for (const star of this.stars) {
      if (!star.active) {
        star.cooldown -= dt;
        if (star.cooldown <= 0) {
          this._spawn(star);
        } else {
          star.mat.uniforms.uOpacity.value = 0;
          continue;
        }
      }

      star.age += dt;
      const t = star.age / star.duration;
      if (t >= 1.0) {
        star.active = false;
        star.cooldown = 6.0 + Math.random() * 8.0; // 严格 6~14s 间隔
        star.mat.uniforms.uOpacity.value = 0;
        continue;
      }

      const headDist = star.age * star.speed;
      const posArr = star.geo.attributes.position.array;
      for (let i = 0; i < star.segments; i++) {
        const frac = i / (star.segments - 1); // 0=tail, 1=head
        const dist = headDist - (1.0 - frac) * star.tailLen;
        const i3 = i * 3;
        posArr[i3] = star.start.x + star.dir.x * dist;
        posArr[i3 + 1] = star.start.y + star.dir.y * dist;
        posArr[i3 + 2] = star.start.z + star.dir.z * dist;
      }
      star.geo.attributes.position.needsUpdate = true;

      const env = Math.sin(t * Math.PI);
      star.mat.uniforms.uOpacity.value = env * 0.95;
    }
  }

  dispose() {
    for (const s of this.stars) {
      s.geo.dispose();
      s.mat.dispose();
    }
  }
}
