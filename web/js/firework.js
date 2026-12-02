// 文字烟花：火箭从地面升空 → 空中炸开 → 粒子聚成 "Merry Christmas" → 停留后淡出
import * as THREE from './three.module.js';

const LINES = ['Merry', 'Christmas'];
const FONT = 'bold 140px "Helvetica Neue", Helvetica, Arial, sans-serif';
const MAXP = 1250;

const RISE = 1.30;        // 升空时长
const SPREAD = 0.42;      // 炸开（向外冲）时长
const GATHER = 0.72;      // 聚成字形的时长
const HOLD = 2.90;        // 停在字形上的时长
const FADE = 1.15;        // 淡出
const TOTAL = RISE + SPREAD + GATHER + HOLD + FADE;

let _dot = null;
function dotTexture() {
  if (_dot) return _dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.42, 'rgba(255,255,255,0.82)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(32, 32, 31, 0, Math.PI * 2);
  g.fill();
  _dot = new THREE.CanvasTexture(c);
  _dot.colorSpace = THREE.SRGBColorSpace;
  return _dot;
}

const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);

/** 用 canvas 把字栅格化，再按步长采样成点集（归一化到 x/y ∈ ±0.5） */
function sampleText() {
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = FONT;
  const maxW = Math.max(...LINES.map((l) => probe.measureText(l).width));
  const lineH = 158;
  const pad = 26;
  const W = Math.ceil(maxW + pad * 2);
  const H = Math.ceil(lineH * LINES.length + pad * 2);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.font = FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  LINES.forEach((l, i) => g.fillText(l, W / 2, pad + lineH * (i + 0.5)));

  const img = g.getImageData(0, 0, W, H).data;
  const pick = (step) => {
    const out = [];
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        if (img[(y * W + x) * 4 + 3] > 128) {
          out.push([(x - W / 2) / W, -(y - H / 2) / W]);
        }
      }
    }
    return out;
  };
  let step = 4;
  let pts = pick(step);
  while (pts.length > MAXP - 20 && step < 16) {
    step += 2;
    pts = pick(step);
  }
  return pts;
}

export function createTextFirework(scene) {
  let PTS = null;

  /* ---------------------------------------------------------- 粒子 */
  const pos = new Float32Array(MAXP * 3);
  const col = new Float32Array(MAXP * 3);
  const siz = new Float32Array(MAXP);
  const target = new Float32Array(MAXP * 3);   // 字形上的最终位置
  const dir = new Float32Array(MAXP * 3);      // 炸开方向
  const delay = new Float32Array(MAXP);        // 每颗的少许错峰
  for (let i = 0; i < MAXP; i++) pos[i * 3 + 1] = -9999;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(siz, 1));
  geo.setDrawRange(0, MAXP);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uOpacity: { value: 1 },
      uTex: { value: dotTexture() },
    },
    vertexShader: /* glsl */`
      attribute float size;
      varying vec3 vColor;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * uPixelRatio * (300.0 / max(-mv.z, 1.0));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      uniform float uOpacity;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.0, r);
        gl_FragColor = vec4(vColor, a * a * uOpacity);
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  /* ---------------------------------------------------------- 火箭 */
  const rocket = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff6d8 })
  );
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: dotTexture(), color: 0xffc46a, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.setScalar(7);
  rocket.add(core, halo);
  rocket.visible = false;
  scene.add(rocket);

  // 升空拖尾：一串递减的小光点，跟着火箭的位置历史走
  const TRAIL_N = 26;
  const trailPos = new Float32Array(TRAIL_N * 3);
  const trailSiz = new Float32Array(TRAIL_N);
  for (let i = 0; i < TRAIL_N; i++) {
    trailPos[i * 3 + 1] = -9999;
    trailSiz[i] = 0.9 * (1 - i / TRAIL_N * 0.85);
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('size', new THREE.BufferAttribute(trailSiz, 1));
  const trailMat = new THREE.PointsMaterial({
    color: 0xffb85c, size: 1.0, map: dotTexture(), transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const trail = new THREE.Points(trailGeo, trailMat);
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);

  /* ---------------------------------------------------------- 状态 */
  let shot = null;

  function launch(cx, y0, cz, yc, width = 46) {
    if (!PTS) PTS = sampleText();
    const n = Math.min(PTS.length, MAXP);

    for (let i = 0; i < n; i++) {
      const [nx, ny] = PTS[i];
      target[i * 3] = cx + nx * width;
      target[i * 3 + 1] = yc + ny * width;
      target[i * 3 + 2] = cz + (Math.random() - 0.5) * 1.6;

      // 炸开方向：球面均匀
      const a = Math.random() * Math.PI * 2;
      const e = Math.acos(2 * Math.random() - 1);
      dir[i * 3] = Math.sin(e) * Math.cos(a);
      dir[i * 3 + 1] = Math.cos(e);
      dir[i * 3 + 2] = Math.sin(e) * Math.sin(a);

      delay[i] = Math.random() * 0.16;

      const roll = Math.random();
      // 金色为主，红/绿/白做点缀
      const c = roll < 0.7 ? 0xffc76a : roll < 0.8 ? 0xff6b6b
        : roll < 0.9 ? 0x8dffb8 : 0xffffff;
      const tc = new THREE.Color(c);
      col[i * 3] = tc.r;
      col[i * 3 + 1] = tc.g;
      col[i * 3 + 2] = tc.b;
      siz[i] = 1.0 + Math.random() * 0.7;

      // 初始都藏在火箭顶上，等炸开那一刻才亮
      pos[i * 3] = cx;
      pos[i * 3 + 1] = yc;
      pos[i * 3 + 2] = cz;
    }
    points.geometry.setDrawRange(0, n);
    points.visible = false;
    trail.visible = true;
    for (let i = 0; i < TRAIL_N; i++) {
      trailPos[i * 3] = cx;
      trailPos[i * 3 + 1] = y0;
      trailPos[i * 3 + 2] = cz;
    }

    shot = { t: 0, cx, y0, cz, yc, n, burst: false };
    rocket.visible = true;
    rocket.position.set(cx, y0, cz);
  }

  function update(dt) {
    if (!shot) return;
    shot.t += dt;
    const t = shot.t;

    /* --- 升空 --- */
    if (t < RISE) {
      const k = easeOut(clamp01(t / RISE));
      const y = shot.y0 + (shot.yc - shot.y0) * k;
      rocket.position.y = y;

      // 拖尾：位置历史整体后移一格
      for (let i = TRAIL_N - 1; i > 0; i--) {
        trailPos[i * 3] = trailPos[(i - 1) * 3];
        trailPos[i * 3 + 1] = trailPos[(i - 1) * 3 + 1];
        trailPos[i * 3 + 2] = trailPos[(i - 1) * 3 + 2];
      }
      trailPos[0] = shot.cx;
      trailPos[1] = y;
      trailPos[2] = shot.cz;
      trailGeo.attributes.position.needsUpdate = true;
      return;
    }

    /* --- 炸开 --- */
    if (!shot.burst) {
      shot.burst = true;
      rocket.visible = false;
      trail.visible = false;
      points.visible = true;
    }

    const tb = t - RISE;                 // 炸开后经过的时间
    const spreadT = Math.min(tb, SPREAD);
    const g = easeOut(clamp01((tb - SPREAD) / GATHER));

    for (let i = 0; i < shot.n; i++) {
      const d = clamp01((tb - delay[i]) / SPREAD);
      const r = 22 * easeOut(d);         // 先向外冲一段
      const sx = shot.cx + dir[i * 3] * r;
      const sy = shot.yc + dir[i * 3 + 1] * r;
      const sz = shot.cz + dir[i * 3 + 2] * r;

      pos[i * 3] = sx + (target[i * 3] - sx) * g;
      pos[i * 3 + 1] = sy + (target[i * 3 + 1] - sy) * g;
      pos[i * 3 + 2] = sz + (target[i * 3 + 2] - sz) * g;
    }
    geo.attributes.position.needsUpdate = true;

    // 停留时轻微呼吸（像真的火星在抖），淡出时整体变暗
    const holdEnd = SPREAD + GATHER + HOLD;
    if (tb > holdEnd) {
      mat.uniforms.uOpacity.value = 1 - clamp01((tb - holdEnd) / FADE);
    } else {
      mat.uniforms.uOpacity.value = 0.94 + Math.sin(tb * 22) * 0.06;
    }

    if (t > TOTAL) {
      shot = null;
      points.visible = false;
      rocket.visible = false;
      trail.visible = false;
    }

    // spreadT 仅用于调试时的可读性，避免“未使用变量”
    void spreadT;
  }

  return {
    launch,
    update,
    get running() { return !!shot; },
    /** 字形聚好、开始停留的时刻＝观众眼里的「烟花放完」 */
    get holdEnd() { return RISE + SPREAD + GATHER + HOLD; },
    /** 连淡出也算进去的整段时长 */
    get total() { return TOTAL; },
  };
}
