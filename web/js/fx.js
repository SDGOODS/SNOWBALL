// 粒子与镜头反馈：全部走一个固定大小的池，避免撞击时频繁 new/GC 造成卡顿
import * as THREE from './three.module.js';

const MAX = 900;

export function createFX(scene) {
  const positions = new Float32Array(MAX * 3);
  const colors = new Float32Array(MAX * 3);
  const sizes = new Float32Array(MAX);
  const vel = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const maxLife = new Float32Array(MAX);
  let cursor = 0;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geo.setDrawRange(0, MAX);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } },
    vertexShader: /* glsl */`
      attribute float size;
      varying vec3 vColor;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * uPixelRatio * (260.0 / max(-mv.z, 0.001));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.0, r);
        gl_FragColor = vec4(vColor, a * a);
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  const tmpColor = new THREE.Color();

  function burst(x, y, z, count, color, opts = {}) {
    const speed = opts.speed ?? 5;
    const up = opts.up ?? 3.5;
    const size = opts.size ?? 0.5;
    const ttl = opts.life ?? 1.1;
    const spread = opts.spread ?? 1;
    const ball = opts.ball ?? false;      // true = 球状炸开（烟花），false = 向上抛（撞击雪雾）
    tmpColor.set(color);
    for (let i = 0; i < count; i++) {
      const idx = cursor;
      cursor = (cursor + 1) % MAX;
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI - Math.PI * 0.15;
      const s = speed * (0.35 + Math.random() * 0.75) * spread;
      positions[idx * 3] = x + (Math.random() - 0.5) * 0.5;
      positions[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.5;
      positions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      vel[idx * 3] = Math.cos(a) * Math.cos(e) * s;
      vel[idx * 3 + 1] = ball ? Math.sin(e) * s : (Math.abs(Math.sin(e)) * s + up * Math.random());
      vel[idx * 3 + 2] = Math.sin(a) * Math.cos(e) * s;
      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;
      sizes[idx] = size * (0.6 + Math.random() * 0.9);
      life[idx] = ttl;
      maxLife[idx] = ttl;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.attributes.size.needsUpdate = true;
  }

  function update(dt) {
    let dirty = false;
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue;
      dirty = true;
      life[i] -= dt;
      const k = Math.max(life[i], 0) / maxLife[i];
      vel[i * 3 + 1] -= 9.4 * dt * 0.55;
      positions[i * 3] += vel[i * 3] * dt;
      positions[i * 3 + 1] += vel[i * 3 + 1] * dt;
      positions[i * 3 + 2] += vel[i * 3 + 2] * dt;
      sizes[i] = Math.max(sizes[i] * (1 - dt * 0.6), 0.001);
      if (life[i] <= 0) {
        positions[i * 3 + 1] = -9999;
        sizes[i] = 0;
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
      } else {
        // additive 混合下亮度即"存活感"：随寿命衰减
        const k2 = life[i] / maxLife[i];
        colors[i * 3] *= 1 - (1 - k2) * dt * 2.4;
        colors[i * 3 + 1] *= 1 - (1 - k2) * dt * 2.4;
        colors[i * 3 + 2] *= 1 - (1 - k2) * dt * 2.4;
      }
    }
    if (dirty) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.size.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
  }

  return { burst, update, camera: { shake: 0 } };
}
