// 雪夜村庄 + 冰宫：场景、道具、可撞物、雪堆与地形
import * as THREE from './three.module.js';

export const FIELD_R = 186;                       // 可走半径（104 → 148 → 186）
export const CASTLE_POS = new THREE.Vector3(0, 0, -126);
export const CASTLE_SCALE = 1.62;                 // 冰宫整体放大
export const CASTLE_HIT = 9.2 * CASTLE_SCALE;     // 冰宫碰撞半径（台基外沿）
export const CASTLE_KEEPOUT = 22 * CASTLE_SCALE;  // 树/房子/道具给冰宫让出的空地
export const CASTLE_REQ = 5.0;                    // 球半径 ≥5.0 ⇒ HUD 显示直径 10m 才能撞冰宫

/* 出生点：main.js 的 state.pos 初始值必须和这个一致；周围一圈留空地 */
export const SPAWN = { x: 0, z: 28 };
const SPAWN_CLEAR = 7.5;   // 只留一小块空地，别空旷成广场

/** 是否落在出生点保护区里（pad 可放大/缩小；雪堆用负值，允许近一点） */
export function nearSpawn(x, z, pad = 0) {
  return Math.hypot(x - SPAWN.x, z - SPAWN.z) < SPAWN_CLEAR + pad;
}

/* 冰湖：heightAt 在湖范围内把地形压平到 level，地面网格、球物理、冰面才会对齐 */
export const LAKE = { x: -52, z: 92, r: 26, squash: 0.78, level: -0.2 };

/** 点是否落在湖（椭圆）里；pad 是给树/道具留的额外边距 */
export function inLake(x, z, pad = 0) {
  const rx = LAKE.r + pad;
  const rz = LAKE.r * LAKE.squash + pad;
  const dx = (x - LAKE.x) / rx;
  const dz = (z - LAKE.z) / rz;
  return dx * dx + dz * dz < 1;
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* 岛：隐形围墙（FIELD_R）外面是海。岸线用两条正弦扰动，别做成正圆 */
export const ISLAND_R = 190;
export const SEA_Y = -2.9;
export function shoreRadius(a) {
  return ISLAND_R + Math.sin(a * 3 + 0.7) * 5 + Math.sin(a * 5 - 1.3) * 3;
}

/** 点到岸线的距离（负数=岛内，正数=海里），颜色/高度共用 */
function shoreDist(x, z) {
  const d = Math.hypot(x, z);
  return d - shoreRadius(Math.atan2(z, x));
}

// 地形高度（球的物理与地面网格共用同一个函数，保证"看着踩在地上"）
export function heightAt(x, z) {
  let h =
    0.42 * Math.sin(x * 0.075) * Math.cos(z * 0.085) +
    0.26 * Math.sin((x + z * 1.3) * 0.11) +
    0.14 * Math.cos(x * 0.23 + z * 0.17);

  // 湖盆：中心完全压平，边缘 0.78~1.15 之间平滑过渡回雪地
  const dx = (x - LAKE.x) / LAKE.r;
  const dz = (z - LAKE.z) / (LAKE.r * LAKE.squash);
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1.15) {
    const t = 1 - smoothstep(0.78, 1.15, d);
    h = h * (1 - t) + LAKE.level * t;
  }

  // 出岛：一段较长的雪坡下潜到海面，外面是一圈带微波的海
  const sd = shoreDist(x, z);
  if (sd > -8) {
    const t = smoothstep(-8, 26, sd);
    const wave = Math.sin(x * 0.33 + z * 0.11) * Math.cos(z * 0.29 - x * 0.07) * 0.14;
    h = h * (1 - t) + (SEA_Y + wave) * t;
  }
  return h;
}

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}



/* 圆形点贴图：PointsMaterial 不贴图会渲染成方块（雪花的"白方块"就是这么来的） */
let _dotTex = null;
function dotTexture() {
  if (_dotTex) return _dotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(32, 32, 31, 0, Math.PI * 2);
  g.fill();
  _dotTex = new THREE.CanvasTexture(c);
  _dotTex.colorSpace = THREE.SRGBColorSpace;
  return _dotTex;
}

/* 通用径向光晕贴图：Sprite 没有贴图就是一块纯色方片（本项目踩过） */
let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.13)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

/* ------------------------------------------------------------------ 天空 */
function createSky(scene, rand) {
  const skyGeo = new THREE.SphereGeometry(420, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform float uTime;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 low  = vec3(0.055, 0.115, 0.185);
        vec3 mid  = vec3(0.030, 0.075, 0.150);
        vec3 top  = vec3(0.008, 0.022, 0.058);
        vec3 col = mix(low, mid, smoothstep(0.40, 0.62, h));
        col = mix(col, top, smoothstep(0.58, 0.92, h));
        // 极光余晖：贴地平线的青绿带
        float a = smoothstep(0.35, 0.52, h) * (1.0 - smoothstep(0.52, 0.78, h));
        float ripple = 0.5 + 0.5 * sin(vDir.x * 6.0 + uTime * 0.05);
        col += vec3(0.02, 0.11, 0.09) * a * (0.6 + 0.4 * ripple);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  // 星星
  const starCount = 1400;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = rand() * Math.PI * 2;
    const y = 0.12 + rand() * 0.88;
    const r = Math.sqrt(1 - y * y);
    const rad = 380;
    starPos[i * 3] = Math.cos(a) * r * rad;
    starPos[i * 3 + 1] = y * rad;
    starPos[i * 3 + 2] = Math.sin(a) * r * rad;
    const b = 0.35 + rand() * 0.65;
    starCol[i * 3] = b * 0.85;
    starCol[i * 3 + 1] = b * 0.92;
    starCol[i * 3 + 2] = b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 2.2, sizeAttenuation: false, vertexColors: true,
    map: dotTexture(), alphaTest: 0.01,
    transparent: true, opacity: 0.9, depthWrite: false, fog: false,
  }));
  stars.frustumCulled = false;
  scene.add(stars);

  // 月亮：真球体 + 程序化环形山贴图（精灵会被 ACES 曝成一团白，看不出月面）
  const mc = document.createElement('canvas');
  mc.width = 512; mc.height = 256;
  const mctx = mc.getContext('2d');
  mctx.fillStyle = '#dbe7f6';
  mctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 46; i++) {
    const cx = Math.random() * 512;
    const cy = 30 + Math.random() * 196;
    const rad = 4 + Math.random() * 26;
    const cg = mctx.createRadialGradient(cx, cy, 1, cx, cy, rad);
    const tone = 0.22 + Math.random() * 0.34;
    cg.addColorStop(0, `rgba(88,110,145,${tone})`);
    cg.addColorStop(0.7, `rgba(105,128,160,${tone * 0.55})`);
    cg.addColorStop(1, 'rgba(150,175,205,0)');
    mctx.fillStyle = cg;
    mctx.beginPath();
    mctx.arc(cx, cy, rad, 0, Math.PI * 2);
    mctx.fill();
  }
  const moonTex = new THREE.CanvasTexture(mc);
  moonTex.colorSpace = THREE.SRGBColorSpace;

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(15, 32, 24),
    new THREE.MeshBasicMaterial({ map: moonTex, color: 0xaec4e0, fog: false })
  );
  moon.position.set(-86, 62, -232);
  scene.add(moon);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0x9fc4ff, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending, opacity: 0.55,
  }));
  halo.position.copy(moon.position);
  halo.scale.setScalar(120);
  scene.add(halo);

  // 极光帘幕
  const auroras = [];
  const auroraMat = (colorA, colorB, seed) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uSeed;
      uniform vec3 uColorA, uColorB;
      void main() {
        float x = vUv.x, y = vUv.y;
        float w1 = 0.5 + 0.5 * sin(x * 7.0 + uTime * 0.16 + uSeed);
        float w2 = 0.5 + 0.5 * sin(x * 13.0 - uTime * 0.11 + uSeed * 2.3);
        float band = smoothstep(0.0, 0.35, y) * (1.0 - smoothstep(0.42, 1.0, y));
        float edge = smoothstep(0.0, 0.22, x) * (1.0 - smoothstep(0.78, 1.0, x));
        float curtain = pow(0.45 + 0.55 * w1 * w2, 1.6);
        float a = band * edge * curtain * 0.78;
        vec3 col = mix(uColorA, uColorB, w2);
        gl_FragColor = vec4(col, a);
      }`,
  });

  const layers = [
    { pos: [-45, 44, -165], rot: [0, 0.06, 0.08], size: [420, 110], a: 0x2ee0b0, b: 0x4f7cff, seed: 1.2 },
    { pos: [72, 56, -185], rot: [0, -0.14, -0.06], size: [380, 100], a: 0x36e0c0, b: 0x2f5cd6, seed: 4.7 },
    { pos: [6, 70, -215], rot: [0, 0, 0.03], size: [460, 120], a: 0x54f0c8, b: 0x6a4bff, seed: 7.9 },
  ];
  for (const l of layers) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l.size[0], l.size[1]), auroraMat(l.a, l.b, l.seed));
    m.position.set(...l.pos);
    m.rotation.set(...l.rot);
    m.frustumCulled = false;
    scene.add(m);
    auroras.push(m);
  }

  return {
    update(t) {
      skyMat.uniforms.uTime.value = t;
      for (const a of auroras) a.material.uniforms.uTime.value = t;
    },
  };
}

/* ------------------------------------------------------------------ 地面 */
function createGround(scene) {
  const geo = new THREE.PlaneGeometry(800, 800, 260, 260);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    const n = 0.5 + 0.5 * Math.sin(x * 0.31 + z * 0.27) * Math.cos(x * 0.13 - z * 0.19);
    // 雪地 → 湿雪/浅滩 → 深海：按到岸线的距离插值
    const sd = shoreDist(x, z);
    const shade = 0.72 + 0.22 * n - Math.min(y, 0.8) * 0.12;
    const t1 = smoothstep(-9, 1, sd);
    const t2 = smoothstep(1, 24, sd);
    // 岸线附近的浪花（窄带）
    const foam = smoothstep(-4, -0.5, sd) * (1 - smoothstep(1.5, 5, sd));

    let r = 0.68 * shade;
    let g = 0.78 * shade;
    let b = 0.94 * shade;
    // 岸边：偏青的浅水/湿雪
    r += (0.26 - r) * t1;
    g += (0.50 - g) * t1;
    b += (0.66 - b) * t1;
    // 海：越远越深
    r += (0.030 - r) * t2;
    g += (0.115 - g) * t2;
    b += (0.235 - b) * t2;
    // 浪花提亮
    r += (0.80 - r) * foam * 0.55;
    g += (0.90 - g) * foam * 0.55;
    b += (0.98 - b) * foam * 0.55;
    c.setRGB(r, g, b);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.94, metalness: 0.0,
  });
  const ground = new THREE.Mesh(geo, mat);
  ground.receiveShadow = true;
  scene.add(ground);

  // 地面闪光的雪晶
  const sparkCount = 5200;
  const sp = new Float32Array(sparkCount * 3);
  for (let i = 0; i < sparkCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (FIELD_R + 6);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    sp[i * 3] = x;
    sp[i * 3 + 1] = heightAt(x, z) + 0.06;
    sp[i * 3 + 2] = z;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({
    size: 0.16, color: 0xdff0ff, map: dotTexture(), alphaTest: 0.02,
    transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(sparks);

  return ground;
}

/* ------------------------------------------------------------------ 树 */
function createForest(scene, rand) {
  const N = 240;
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.2, 2.0, 5);
  const coneGeo = new THREE.ConeGeometry(1, 1, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 1 });
  const needleMat = new THREE.MeshStandardMaterial({ color: 0x2a6f45, roughness: 0.95, emissive: 0x0a2416, emissiveIntensity: 0.55 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f8ff, roughness: 0.88, emissive: 0x243a5c, emissiveIntensity: 0.55 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, N);
  const needles = [0, 1, 2].map(() => new THREE.InstancedMesh(coneGeo, needleMat, N));
  const caps = [0, 1, 2].map(() => new THREE.InstancedMesh(coneGeo, snowMat, N));
  for (const m of [trunks, ...needles, ...caps]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }

  const dummy = new THREE.Object3D();
  const colliders = [];
  const ornSpots = [];          // 树上彩灯：位置 + 颜色索引
  let n = 0;
  let guard = 0;
  const plant = (x, z, scale) => {
    const y = heightAt(x, z);

    dummy.position.set(x, y + 1.0 * scale, z);
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(0, rand() * 6.28, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(n, dummy.matrix);

    const levels = [
      { y: 1.55, s: 1.75, h: 2.1 },
      { y: 2.75, s: 1.35, h: 1.8 },
      { y: 3.85, s: 0.92, h: 1.5 },
    ];
    levels.forEach((lv, i) => {
      dummy.position.set(x, y + lv.y * scale, z);
      dummy.scale.set(lv.s * scale, lv.h * scale, lv.s * scale);
      dummy.updateMatrix();
      needles[i].setMatrixAt(n, dummy.matrix);

      // 雪只压在树尖：每层都盖"跟锥同宽的白帽"会变成白盘子（帽檐半径 > 该高度处的锥半径）
      if (i === 2) {
        dummy.position.set(x, y + (lv.y + lv.h * 0.26) * scale, z);
        dummy.scale.set(lv.s * scale * 0.52, lv.h * scale * 0.58, lv.s * scale * 0.52);
      } else {
        dummy.position.set(x, y - 50, z);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
      }
      dummy.updateMatrix();
      caps[i].setMatrixAt(n, dummy.matrix);
    });

    colliders.push({
      kind: 'tree', x, z, r: 1.2 * scale, y: y + 1.8 * scale,
      req: 0.8 * scale, score: 25, alive: true,
      mesh: null, meshKey: n, scale,
    });

    // 每棵树挂 3 颗彩灯（高度不同、贴着树冠外沿）
    const layers = [[2.0, 1.45], [2.9, 1.15], [3.7, 0.82]];
    for (let k = 0; k < 3; k++) {
      const a = rand() * Math.PI * 2;
      const [ly, lr] = layers[k];
      ornSpots.push(
        x + Math.cos(a) * lr * scale,
        y + ly * scale,
        z + Math.sin(a) * lr * scale,
        (n * 3 + k) % 4
      );
    }
    n++;
  };

  // 出生点附近手动栽几棵：随机树落在 28m 这个环带上的概率很低，光靠随机出生地会空
  for (const [dx, dz, sc] of [
    [-7.5, -5.5, 1.0], [7.5, -6.0, 1.15], [-8.0, 5.0, 0.86],
    [8.5, 4.5, 1.3], [-4.0, 8.0, 0.8], [4.5, 8.5, 0.95],
  ]) plant(SPAWN.x + dx, SPAWN.z + dz, sc);

  while (n < N && guard++ < 4000) {
    const a = rand() * Math.PI * 2;
    const r = 14 + Math.sqrt(rand()) * (FIELD_R - 26);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z) < CASTLE_KEEPOUT) continue;
    if (inLake(x, z, 4)) continue;                    // 湖面/岸上不长树
    if (nearSpawn(x, z)) continue;                    // 近处已有预设树，随机树别叠上来
    // 三档树高，别一片齐平：小松 3.1~4.8m / 中树 5.4~7.6m / 大树 8.3~11.7m
    const roll = rand();
    const scale = roll < 0.34 ? 0.72 + rand() * 0.38
      : roll < 0.8 ? 1.25 + rand() * 0.5
        : 1.9 + rand() * 0.8;
    plant(x, z, scale);
  }
  for (const m of [trunks, ...needles, ...caps]) {
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    scene.add(m);
  }

  // 彩灯：一个 InstancedMesh 画完全部（Basic 材质，自发光感，不吃光照）
  const ORN_COLORS = [0xff4d5e, 0xffd166, 0x7bffb0, 0x8fd0ff];
  const ornCount = ornSpots.length / 4;
  const orn = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.24, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    ornCount
  );
  const oc = new THREE.Color();
  for (let i = 0; i < ornCount; i++) {
    dummy.position.set(ornSpots[i * 4], ornSpots[i * 4 + 1], ornSpots[i * 4 + 2]);
    dummy.scale.setScalar(1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    orn.setMatrixAt(i, dummy.matrix);
    oc.set(ORN_COLORS[ornSpots[i * 4 + 3]]);
    orn.setColorAt(i, oc);
  }
  orn.instanceMatrix.needsUpdate = true;
  if (orn.instanceColor) orn.instanceColor.needsUpdate = true;
  scene.add(orn);

  return { colliders, meshes: { trunks, needles, caps }, orn };
}

/* ------------------------------------------------------------------ 村舍 */
function createHouses(scene, rand, fx) {
  const colliders = [];
  const group = new THREE.Group();
  scene.add(group);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x7a5c49, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3d4661, roughness: 0.85 });
  const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xdce9fb, roughness: 0.9 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffd79a, emissive: 0xffb757, emissiveIntensity: 1.35, roughness: 0.5,
  });
  const wreathMat = new THREE.MeshStandardMaterial({
    color: 0x1f6b3a, emissive: 0x0a2a16, emissiveIntensity: 0.6, roughness: 0.85,
  });
  const berryMat = new THREE.MeshStandardMaterial({
    color: 0xff4d4d, emissive: 0xd41f1f, emissiveIntensity: 1.2, roughness: 0.5,
  });
  const bowMat = new THREE.MeshStandardMaterial({
    color: 0xff5a5a, emissive: 0x8f1a1a, emissiveIntensity: 0.9, roughness: 0.6,
  });

  const spots = [
    [-61, -39], [-43, -72], [55, -43], [72, -76], [-79, 14], [77, 9],
    [-33, 43], [43, 55], [-93, -79], [98, -29], [-11, 79], [82, 60],
    [-108, 33], [110, 40], [-92, 118], [20, 103],
    [-124, -18], [124, -14], [-36, -112], [122, 88], [-96, -104], [63, -110],
  ];

  for (const [sx, sz] of spots) {
    const x = sx + (rand() - 0.5) * 3;
    const z = sz + (rand() - 0.5) * 3;
    if (nearSpawn(x, z, 4)) continue;                 // 房子大，留 11.5m
    const y = heightAt(x, z);
    const w = 4.2 + rand() * 1.8;
    const h = 3.3 + rand() * 1.2;
    const d = 3.6 + rand() * 1.6;

    const house = new THREE.Group();
    house.position.set(x, y, z);
    house.rotation.y = rand() * Math.PI * 2;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.3, 4), roofMat);
    roof.position.y = h + 0.98;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);

    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.79, 0.5, 4), snowRoofMat);
    snowCap.position.y = h + 1.92;
    snowCap.rotation.y = Math.PI / 4;
    house.add(snowCap);

    for (const wx of [-w * 0.26, w * 0.26]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.72), winMat);
      win.position.set(wx, h * 0.58, d / 2 + 0.011);
      house.add(win);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(), color: 0xffb757, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      glow.position.set(wx, h * 0.58, d / 2 + 0.2);
      glow.scale.setScalar(2.2);
      house.add(glow);
    }

    // 门上的圣诞花环：绿环 + 红果 + 蝴蝶结
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.085, 8, 16), wreathMat);
    wreath.position.set(0, h * 0.42, d / 2 + 0.06);
    house.add(wreath);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.6;
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), berryMat);
      berry.position.set(Math.cos(a) * 0.34, h * 0.42 + Math.sin(a) * 0.34, d / 2 + 0.10);
      house.add(berry);
    }
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.032, 6, 12), bowMat);
    bow.position.set(0, h * 0.42 - 0.30, d / 2 + 0.09);
    bow.rotation.x = Math.PI / 2;
    house.add(bow);

    group.add(house);
    colliders.push({
      kind: 'house', x, z, r: Math.max(w, d) * 0.62, y: y + h * 0.5,
      req: 4.2 + rand() * 0.6, score: 150, alive: true, mesh: house, fx,
    });
  }
  return colliders;
}

/* ------------------------------------------------------------------ 小路 / 灯 / 雪人 / 柴堆 */
function createProps(scene, rand) {
  const colliders = [];
  const group = new THREE.Group();
  scene.add(group);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6a4d34, roughness: 1, emissive: 0x1a1008, emissiveIntensity: 0.8 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf4ff, roughness: 0.9, emissive: 0x0e1830, emissiveIntensity: 0.7 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.7, metalness: 0.4 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd79a, emissive: 0xffc06a, emissiveIntensity: 3.0 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xd4232b, emissive: 0x5c0a0c, emissiveIntensity: 0.8, roughness: 0.7 });
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, emissive: 0x2a4166, emissiveIntensity: 0.4, roughness: 0.95 });

  // 灯柱
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.3;
    const r = 26 + (i % 3) * 17;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (nearSpawn(x, z, 2)) continue;                 // 灯柱别正对出生点
    const y = heightAt(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.7, 6), ironMat);
    post.position.set(x, y + 1.85, z);
    post.castShadow = true;
    group.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), bulbMat);
    bulb.position.set(x, y + 3.72, z);
    group.add(bulb);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffc06a, transparent: true, opacity: 0.65,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.position.set(x, y + 3.72, z);
    glow.scale.setScalar(3.9);
    group.add(glow);
    colliders.push({ kind: 'lamp', x, z, r: 0.38, y: y + 1.9, req: 0.62, score: 20, alive: true, mesh: post });
  }

  // 雪人
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2;
    const r = 20 + rand() * (FIELD_R - 52);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z) < CASTLE_KEEPOUT * 0.72) continue;
    if (inLake(x, z, 3)) continue;                    // 雪人不上湖面
    if (nearSpawn(x, z, 1)) continue;
    const y = heightAt(x, z);
    const snowman = new THREE.Group();
    snowman.position.set(x, y, z);
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 10), snowMat);
    b1.position.y = 0.75;
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), snowMat);
    b2.position.y = 1.7;
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), snowMat);
    b3.position.y = 2.38;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.5, 6),
      new THREE.MeshStandardMaterial({ color: 0xff8a3c, emissive: 0x8a3800, emissiveIntensity: 0.7 }));
    nose.position.set(0, 2.4, 0.4);
    nose.rotation.x = Math.PI / 2;
    for (const m of [b1, b2, b3]) { m.castShadow = true; snowman.add(m); }
    snowman.add(nose);

    // 圣诞帽：红锥 + 白帽檐 + 白绒球
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.78, 10), hatMat);
    hat.position.set(0, 2.8, 0);
    hat.rotation.z = 0.22;
    snowman.add(hat);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 6, 12), furMat);
    brim.position.set(0, 2.53, 0);
    brim.rotation.x = Math.PI / 2;
    snowman.add(brim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), furMat);
    pom.position.set(-0.15, 3.15, 0);
    snowman.add(pom);
    group.add(snowman);
    colliders.push({ kind: 'snowman', x, z, r: 0.85, y: y + 1.2, req: 0.95, score: 45, alive: true, mesh: snowman });
  }

  // 柴堆 / 木箱
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2;
    const r = 16 + rand() * (FIELD_R - 34);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (inLake(x, z, 2)) continue;
    if (nearSpawn(x, z)) continue;
    const y = heightAt(x, z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.4 + rand() * 0.8, 1.2 + rand() * 0.5, 1.3), woodMat);
    box.position.set(x, y + 0.65, z);
    box.rotation.y = rand() * 3;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.2, 1.32), snowMat);
    cap.position.set(x, y + 1.28, z);
    cap.rotation.y = box.rotation.y;
    group.add(cap);
    colliders.push({ kind: 'crate', x, z, r: 1.0, y: y + 0.65, req: 1.15, score: 50, alive: true, mesh: box });
  }

  /* 出生点临街的几件小木箱：开局球半径才 0.7，离得最近的随机道具都在 16m 开外，
   * 一睁眼只能吃雪、撞什么都弹回来。这里手动摆 3 件「一撞就碎」的小物件（req 0.5），
   * 位置避开出生点保护区（7.5m）里的雪堆，落在 3.5~5.7m 的可视范围内。 */
  for (const [dx, dz, size] of [[-4.2, 1.5, 0.95], [3.6, -1.0, 0.85], [1.0, -5.6, 1.05]]) {
    const x = SPAWN.x + dx;
    const z = SPAWN.z + dz;
    const y = heightAt(x, z);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(size, size * 0.82, size * 0.94),
      woodMat,
    );
    box.position.set(x, y + size * 0.41, z);
    box.rotation.y = rand() * 3;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(size * 1.04, 0.14, size * 0.98), snowMat);
    cap.position.set(x, y + size * 0.82, z);
    cap.rotation.y = box.rotation.y;
    group.add(cap);
    colliders.push({
      kind: 'crate', x, z, r: size * 0.72, y: y + size * 0.41,
      req: 0.5, score: 30, alive: true, mesh: box,
    });
  }

  // 拐杖糖：红白相间的柱子 + 弯钩，雪地里一眼就认出是圣诞
  const caneRed = new THREE.MeshStandardMaterial({
    color: 0xd0252e, roughness: 0.45, emissive: 0x3a0508, emissiveIntensity: 0.7,
  });
  const caneWhite = new THREE.MeshStandardMaterial({ color: 0xfff6f2, roughness: 0.45 });
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    const r = 18 + rand() * (FIELD_R - 62);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (inLake(x, z, 2)) continue;
    if (Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z) < CASTLE_KEEPOUT * 0.6) continue;
    if (nearSpawn(x, z, 1)) continue;                 // 拐杖糖
    const y = heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rand() * Math.PI * 2;

    for (let k = 0; k < 5; k++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.36, 8),
        k % 2 ? caneWhite : caneRed
      );
      seg.position.y = 0.18 + k * 0.36;
      seg.castShadow = true;
      g.add(seg);
    }
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.1, 6, 14, Math.PI), caneRed);
    hook.position.y = 1.8;
    hook.castShadow = true;
    g.add(hook);

    group.add(g);
    colliders.push({ kind: 'cane', x, z, r: 0.42, y: y + 1.0, req: 0.6, score: 55, alive: true, mesh: g });
  }

  return colliders;
}

/* 统一造型的松树：给定总高 h 与底半径 R，返回 group + 树尖高度（灯圈/星星按它排） */
/* 树体在某高度处的半径（近似外包络），灯圈/挂饰按它收，别飘在树外面 */
function pineRadiusAt(h, R, y) {
  const t = Math.min(1, Math.max(0, (y / h - 0.22) / 0.76));
  return Math.max(0.06, R * (1 - t));
}

function buildPine(h, R) {
  const g = new THREE.Group();
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x226b41, roughness: 0.95, emissive: 0x0a2416, emissiveIntensity: 0.5 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf2f8ff, roughness: 0.9, emissive: 0x243a5c, emissiveIntensity: 0.5 });
  const coneH = h * 0.55;
  for (let k = 0; k < 3; k++) {
    const rr = R * (1 - k * 0.27);
    const y = h * 0.25 + k * h * 0.22;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rr, coneH, 9), pineMat);
    cone.position.y = y;
    cone.castShadow = true;
    g.add(cone);
    // 只在最上层给一点积雪（每层都盖会变成"白盘子"：帽檐半径 > 该高度的锥半径）
    if (k === 2) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rr * 0.62, coneH * 0.5, 9), capMat);
      cap.position.y = y + coneH * 0.30;
      g.add(cap);
    }
  }
  return { group: g, topY: h * 0.965 };
}

/* ------------------------------------------------------------------ 圣诞气氛 */
/* 灯串 / 圣诞树 / 礼物盒：尽量用 Points 与少量材质，别把 draw call 拉爆 */
function createChristmas(scene, rand, houses) {
  const group = new THREE.Group();
  scene.add(group);
  const colliders = [];

  const WARM = [0xff6b5a, 0xffd98a, 0x8dffb0, 0xfff4d6, 0x86c8ff];
  // 树上的灯必须是树的子对象：树被撞碎沉下去时，灯要跟着走，不能留在半空
  const bulbMat = new THREE.PointsMaterial({
    size: 0.62, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0.95,
    depthWrite: false, blending: THREE.AdditiveBlending, alphaTest: 0.02, sizeAttenuation: true,
  });
  const ornGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const ornMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.3, emissive: 0x1a1a1a, emissiveIntensity: 0.4 });
  const makeBulbs = (pts, cols) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const p = new THREE.Points(g, bulbMat);
    p.frustumCulled = false;
    return p;
  };
  const gold = new THREE.MeshStandardMaterial({ color: 0xffcf6a, emissive: 0xffa62e, emissiveIntensity: 1.6, roughness: 0.4 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd8323c, emissive: 0x6b0d12, emissiveIntensity: 0.9, roughness: 0.55 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x1f6b3a, emissive: 0x0b2a17, emissiveIntensity: 0.7, roughness: 0.8 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x226b41, roughness: 0.95, emissive: 0x0a2416, emissiveIntensity: 0.5 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf2f8ff, roughness: 0.9, emissive: 0x243a5c, emissiveIntensity: 0.5 });

  /* ---------------- 灯串：相邻房子之间拉一串彩灯 ---------------- */
  const pairs = [];
  for (let i = 0; i < houses.length && pairs.length < 6; i++) {
    let best = null;
    let bestD = Infinity;
    for (let j = i + 1; j < houses.length; j++) {
      const d = Math.hypot(houses[i].x - houses[j].x, houses[i].z - houses[j].z);
      if (d > 15 && d < 32 && d < bestD) { bestD = d; best = houses[j]; }
    }
    if (best) pairs.push([houses[i], best]);
  }

  const bPos = [];
  const bCol = [];
  for (const [a, b] of pairs) {
    const n = 14;
    const baseY = Math.max(heightAt(a.x, a.z), heightAt(b.x, b.z)) + 4.6;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const y = baseY - Math.sin(Math.PI * t) * 2.2;      // 自然下垂
      bPos.push(x, y, z);
      const c = new THREE.Color(WARM[(k + bPos.length) % WARM.length]);
      bCol.push(c.r, c.g, c.b);
    }
  }
  /* ---------------- 圣诞树：近村几棵，挂彩球 + 顶部星星 ---------------- */
  const treeSpots = [];
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const r = 16 + rand() * 58;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z) < CASTLE_KEEPOUT * 0.74) continue;
    if (inLake(x, z, 4)) continue;                    // 圣诞树不进湖
    if (nearSpawn(x, z, 2)) continue;
    if (houses.some((h) => Math.hypot(x - h.x, z - h.z) < 6.5)) continue;
    treeSpots.push([x, z]);
  }

  for (const [x, z] of treeSpots) {
    const y = heightAt(x, z);
    const h = 4.2 + rand() * 1.6;
    const R = 1.25 + h * 0.16;
    const built = buildPine(h, R);
    const tree = built.group;
    tree.position.set(x, y, z);
    tree.rotation.y = rand() * Math.PI * 2;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, h * 0.4, 7),
      new THREE.MeshStandardMaterial({ color: 0x4a3325, roughness: 1 }));
    trunk.position.y = h * 0.2;
    tree.add(trunk);

    // 顶部星星
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), gold);
    star.position.y = built.topY + 0.12;
    star.scale.set(1, 1.5, 0.6);
    tree.add(star);
    const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffc266, transparent: true, opacity: 0.65,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    starGlow.position.copy(star.position);
    starGlow.scale.setScalar(2.4);
    tree.add(starGlow);

    // 螺旋彩灯：严格从树底绕到树尖内侧（局部坐标，跟着树一起消失）
    const localP = [];
    const localC = [];
    const bulbN = 30;
    for (let k = 0; k < bulbN; k++) {
      const t = k / bulbN;
      const ang = t * Math.PI * 6.5 + rand() * 0.3;
      const yy = h * 0.26 + t * (built.topY - h * 0.30);
      const rr = pineRadiusAt(h, R, yy) * 0.92;
      localP.push(Math.cos(ang) * rr, yy, Math.sin(ang) * rr);
      const c = new THREE.Color(WARM[(k + treeSpots.length) % WARM.length]);
      localC.push(c.r, c.g, c.b);
    }
    tree.add(makeBulbs(localP, localC));

    group.add(tree);
    colliders.push({ kind: 'xmas-tree', x, z, r: R * 0.62, y: y + h * 0.5, req: 1.0, score: 60, alive: true, mesh: tree });

    // 彩球挂饰：挂在树上（同样跟着树消失），每棵树一个小 InstancedMesh
    const orn = new THREE.InstancedMesh(ornGeo, ornMat, 12);
    const dummy = new THREE.Object3D();
    for (let k = 0; k < 12; k++) {
      const yy = h * 0.30 + rand() * (built.topY - h * 0.36);
      const ang = rand() * Math.PI * 2;
      const rr = pineRadiusAt(h, R, yy) * 0.86;
      dummy.position.set(Math.cos(ang) * rr, yy, Math.sin(ang) * rr);
      dummy.scale.setScalar(0.85 + rand() * 0.4);
      dummy.updateMatrix();
      orn.setMatrixAt(k, dummy.matrix);
      orn.setColorAt(k, new THREE.Color(WARM[(k + treeSpots.length) % WARM.length]));
    }
    orn.instanceMatrix.needsUpdate = true;
    if (orn.instanceColor) orn.instanceColor.needsUpdate = true;
    tree.add(orn);
  }

  /* ---------------- 礼物盒：可以撞碎的节日道具 ---------------- */
  const giftBody = [0xc62f38, 0x1f7a45, 0x2f5fa8, 0xb8862f];
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2;
    const r = 12 + rand() * (FIELD_R * 0.72);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z) < CASTLE_KEEPOUT * 0.64) continue;
    if (inLake(x, z, 3)) continue;                    // 礼物不摆到冰面上
    if (nearSpawn(x, z, 1)) continue;
    const y = heightAt(x, z);
    const size = 0.9 + rand() * 0.75;
    const gift = new THREE.Group();
    gift.position.set(x, y, z);
    gift.rotation.y = rand() * Math.PI;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(size, size * 0.85, size),
      new THREE.MeshStandardMaterial({ color: giftBody[i % giftBody.length], roughness: 0.6, emissive: 0x14090a, emissiveIntensity: 0.5 })
    );
    body.position.y = size * 0.43;
    body.castShadow = true;
    body.receiveShadow = true;
    gift.add(body);

    // 缎带十字
    const ribbonMat = gold;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(size * 1.02, size * 0.87, size * 0.16), ribbonMat);
    r1.position.y = size * 0.43;
    gift.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(size * 0.16, size * 0.87, size * 1.02), ribbonMat);
    r2.position.y = size * 0.43;
    gift.add(r2);
    const knot = new THREE.Mesh(new THREE.TorusGeometry(0.11 * size, 0.045 * size, 6, 10), redMat);
    knot.position.y = size * 0.88;
    knot.rotation.x = Math.PI / 2;
    gift.add(knot);

    group.add(gift);
    colliders.push({
      kind: 'gift', x, z, r: size * 0.72, y: y + size * 0.45,
      req: 0.62 + rand() * 0.28, score: 40, alive: true, mesh: gift,
    });
  }

  /* ---------------- 村里的大圣诞树（视觉地标） ---------------- */
  {
    const bx = -22;
    const bz = 34;
    const by = heightAt(bx, bz);
    const H = 13.0;
    const built = buildPine(H, 3.3);
    const tree = built.group;
    tree.position.set(bx, by, bz);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, H * 0.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x4a3325, roughness: 1 }));
    trunk.position.y = H * 0.15;
    tree.add(trunk);

    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0),
      new THREE.MeshStandardMaterial({ color: 0xffe6a0, emissive: 0xffb347, emissiveIntensity: 3.6, roughness: 0.3 }));
    star.position.y = built.topY + 0.34;
    star.scale.set(1, 1.5, 0.6);
    tree.add(star);
    const sg = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffc266, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sg.position.copy(star.position);
    sg.scale.setScalar(7);
    tree.add(sg);
    group.add(tree);
    colliders.push({ kind: 'xmas-tree', x: bx, z: bz, r: 2.3, y: by + H * 0.4, req: 2.6, score: 120, alive: true, mesh: tree });

    const localP = [];
    const localC = [];
    for (let k = 0; k < 80; k++) {
      const t = k / 80;
      const ang = t * Math.PI * 11;
      const yy = H * 0.26 + t * (built.topY - H * 0.32);
      const rr = pineRadiusAt(H, 3.3, yy) * 0.92;
      localP.push(Math.cos(ang) * rr, yy, Math.sin(ang) * rr);
      const c = new THREE.Color(WARM[k % WARM.length]);
      localC.push(c.r, c.g, c.b);
    }
    tree.add(makeBulbs(localP, localC));
  }

  // 灯串几何体：房子之间的串灯 + 树上螺旋灯并成一批
  // 房子之间的灯串（不可撞，固定在空中）
  if (bPos.length) {
    group.add(makeBulbs(bPos, bCol));
  }

  return {
    colliders,
    update(dt, t) {
      // 灯串呼吸 + 轻微闪烁
      bulbMat.opacity = 0.72 + Math.sin(t * 2.1) * 0.18;
      bulbMat.size = 0.52 + Math.sin(t * 3.3) * 0.07;
      // 挂饰轻轻摇? 点太多，跳过
    },
  };
}

/* ------------------------------------------------------------------ 冰宫 */
function createCastle(scene) {
  const group = new THREE.Group();
  const baseY = heightAt(CASTLE_POS.x, CASTLE_POS.z);
  group.position.set(CASTLE_POS.x, baseY, CASTLE_POS.z);
  group.scale.setScalar(CASTLE_SCALE);
  scene.add(group);

  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x9ed4ff, emissive: 0x2f86d8, emissiveIntensity: 0.75,
    metalness: 0.25, roughness: 0.16, transparent: true, opacity: 0.94,
  });
  const deepMat = new THREE.MeshStandardMaterial({
    color: 0x74b6ee, emissive: 0x2f7fd0, emissiveIntensity: 0.9,
    metalness: 0.3, roughness: 0.2,
  });

  const pieces = [];
  const addPiece = (mesh, x, y, z) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    pieces.push(mesh);
    return mesh;
  };

  // 台基
  addPiece(new THREE.Mesh(new THREE.CylinderGeometry(9.4, 10.4, 1.5, 8), deepMat), 0, 0.75, 0);
  addPiece(new THREE.Mesh(new THREE.BoxGeometry(6.4, 7.0, 6.4), iceMat), 0, 4.9, 0);
  addPiece(new THREE.Mesh(new THREE.ConeGeometry(4.6, 4.2, 4), iceMat), 0, 10.4, 0).rotation.y = Math.PI / 4;

  // 四角塔
  const corners = [[-5.4, -5.4], [5.4, -5.4], [-5.4, 5.4], [5.4, 5.4]];
  corners.forEach(([cx, cz], i) => {
    const h = 10 + (i % 2) * 2.4;
    addPiece(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, h, 8), iceMat), cx, 1.5 + h / 2, cz);
    addPiece(new THREE.Mesh(new THREE.ConeGeometry(1.75, 4.6, 8), iceMat), cx, 1.5 + h + 2.2, cz);
  });

  // 中央尖塔
  addPiece(new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 9.5, 8), iceMat), 0, 15.2, 0);
  addPiece(new THREE.Mesh(new THREE.ConeGeometry(1.9, 7.5, 6), iceMat), 0, 23.5, 0);
  addPiece(new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xeaffff, emissive: 0x8fe4ff, emissiveIntensity: 4 })), 0, 27.6, 0);

  // 塔尖上的圣诞星：金色八面体 + 光晕，远处一眼能看到目标
  const xmasStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({ color: 0xffe6a0, emissive: 0xffb347, emissiveIntensity: 3.4, roughness: 0.3 })
  );
  xmasStar.position.set(0, 29.6, 0);
  xmasStar.scale.set(1, 1.55, 0.55);
  group.add(xmasStar);
  const xmasGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffc266, transparent: true, opacity: 0.72,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  xmasGlow.position.set(0, 29.6, 0);
  xmasGlow.scale.setScalar(16);
  group.add(xmasGlow);

  // 冰晶
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 10.2 + Math.random() * 1.4;
    const h = 2.2 + Math.random() * 3.4;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.55, h, 4), iceMat);
    spike.position.set(Math.cos(a) * r, 1.5 + h / 2, Math.sin(a) * r);
    spike.rotation.y = Math.random() * 3;
    spike.castShadow = true;
    group.add(spike);
    pieces.push(spike);
  }

  const light = new THREE.PointLight(0x7cc8ff, 420, 150, 2);
  light.position.set(0, 8, 0);
  group.add(light);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0x7cc8ff, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.position.set(0, 12, 0);
  halo.scale.setScalar(34);
  group.add(halo);

  return { group, pieces, light, collapsed: false, t: 0, vel: [] };
}

/* ------------------------------------------------------------------ 冰湖 + 冰雕 */
function createLake(scene, rand) {
  const group = new THREE.Group();
  group.position.set(LAKE.x, LAKE.level, LAKE.z);
  group.scale.z = LAKE.squash;
  scene.add(group);

  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x74bce8, roughness: 0.06, metalness: 0.66,
    transparent: true, opacity: 0.92,
    emissive: 0x1a5a86, emissiveIntensity: 0.5,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r, 72), iceMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.05;
  water.receiveShadow = true;
  group.add(water);

  // 薄冰色块：几片更亮的冰，打破纯色湖面
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand()) * (LAKE.r - 7);
    const s = 3 + rand() * 7;
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(s, 20),
      new THREE.MeshStandardMaterial({
        color: 0xd8f0ff, roughness: 0.04, metalness: 0.42,
        transparent: true, opacity: 0.18 + rand() * 0.16,
      })
    );
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(Math.cos(a) * rr, 0.07, Math.sin(a) * rr);
    group.add(patch);
  }

  // 裂纹：细长白条
  const crackMat = new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.5 });
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand()) * (LAKE.r - 8);
    const len = 5 + rand() * 13;
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, len), crackMat);
    crack.position.set(Math.cos(a) * rr, 0.09, Math.sin(a) * rr);
    crack.rotation.y = rand() * Math.PI;
    group.add(crack);
  }

  // 雪岸：压扁的环（scale.z 才是世界竖直方向，Torus 先缩放后旋转）
  const bank = new THREE.Mesh(
    new THREE.TorusGeometry(LAKE.r, 1.0, 10, 80),
    new THREE.MeshStandardMaterial({
      color: 0xeef7ff, roughness: 0.95,
      emissive: 0x2a4166, emissiveIntensity: 0.28,
    })
  );
  bank.rotation.x = Math.PI / 2;
  bank.scale.set(1, 1, 0.42);
  bank.position.y = 0.06;
  bank.receiveShadow = true;
  bank.castShadow = true;
  group.add(bank);

  return { group };
}

function createIceStatues(scene, rand) {
  const colliders = [];
  const group = new THREE.Group();
  scene.add(group);

  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xc2e8ff, emissive: 0x2f86d8, emissiveIntensity: 0.6,
    metalness: 0.35, roughness: 0.12, transparent: true, opacity: 0.92,
  });
  const deepMat = new THREE.MeshStandardMaterial({
    color: 0x8ecdf8, emissive: 0x2b74bd, emissiveIntensity: 0.8,
    metalness: 0.3, roughness: 0.16,
  });

  const lakeY = LAKE.level + 0.06;
  const M = (geo, m, x, y, z) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    return o;
  };

  const put = (obj, ox, oz, rad, req, score, spin = 0) => {
    const x = LAKE.x + ox;
    const z = LAKE.z + oz;
    obj.position.set(x, lakeY, z);
    obj.rotation.y = spin;
    group.add(obj);
    colliders.push({ kind: 'statue', x, z, r: rad, y: lakeY + 2.5, req, score, alive: true, mesh: obj });
  };

  /* 1. 湖心冰晶塔（地标） */
  {
    const g = new THREE.Group();
    g.add(M(new THREE.CylinderGeometry(2.5, 2.9, 0.6, 8), deepMat, 0, 0.3, 0));
    g.add(M(new THREE.CylinderGeometry(1.0, 1.5, 5.4, 6), iceMat, 0, 3.3, 0));
    g.add(M(new THREE.ConeGeometry(1.5, 3.4, 6), iceMat, 0, 7.7, 0));
    g.add(M(new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xeaffff, emissive: 0x8fe4ff, emissiveIntensity: 3.2 }), 0, 9.7, 0));
    put(g, 0, 0, 2.6, 4.2, 280);
  }

  /* 2. 冰拱门 */
  {
    const g = new THREE.Group();
    g.add(M(new THREE.CylinderGeometry(0.55, 0.7, 5.0, 8), iceMat, -2.6, 2.5, 0));
    g.add(M(new THREE.CylinderGeometry(0.55, 0.7, 5.0, 8), iceMat, 2.6, 2.5, 0));
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.55, 8, 22, Math.PI), deepMat);
    arch.position.y = 5.0;
    arch.castShadow = true;
    g.add(arch);
    put(g, -17, -12, 3.0, 4.0, 240, 0.5);
  }

  /* 3. 冰鹿 */
  {
    const g = new THREE.Group();
    g.add(M(new THREE.BoxGeometry(3.6, 1.5, 1.3), iceMat, 0, 2.6, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(M(new THREE.BoxGeometry(0.34, 1.9, 0.34), deepMat, sx * 1.3, 0.95, sz * 0.45));
      }
    }
    g.add(M(new THREE.BoxGeometry(0.7, 1.7, 0.7), iceMat, 1.4, 4.0, 0));
    g.add(M(new THREE.BoxGeometry(1.25, 0.85, 0.85), iceMat, 2.0, 4.85, 0));
    for (const sz of [-1, 1]) {
      const antler = M(new THREE.ConeGeometry(0.11, 1.3, 5), iceMat, 1.9, 5.75, sz * 0.22);
      antler.rotation.z = -0.35;
      antler.rotation.x = sz * 0.3;
      g.add(antler);
    }
    put(g, 17, -12, 2.9, 3.9, 240, -0.8);
  }

  /* 4. 冰王座 */
  {
    const g = new THREE.Group();
    g.add(M(new THREE.BoxGeometry(2.8, 1.2, 2.2), iceMat, 0, 0.9, 0));
    g.add(M(new THREE.BoxGeometry(2.8, 3.8, 0.55), iceMat, 0, 3.0, -0.85));
    g.add(M(new THREE.BoxGeometry(0.42, 1.5, 2.2), deepMat, -1.2, 1.95, 0));
    g.add(M(new THREE.BoxGeometry(0.42, 1.5, 2.2), deepMat, 1.2, 1.95, 0));
    g.add(M(new THREE.ConeGeometry(0.5, 1.4, 5), deepMat, 0, 5.4, -0.85));
    put(g, -17, 13, 2.8, 4.0, 240, 2.1);
  }

  /* 5. 冰柱群 */
  {
    const g = new THREE.Group();
    const hs = [7.2, 5.4, 4.4];
    hs.forEach((h, i) => {
      const a = (i / 3) * Math.PI * 2;
      const c = M(new THREE.ConeGeometry(0.72, h, 6), i === 0 ? deepMat : iceMat,
        Math.cos(a) * 1.5, h / 2, Math.sin(a) * 1.5);
      c.rotation.z = Math.cos(a) * 0.12;
      c.rotation.x = Math.sin(a) * 0.12;
      g.add(c);
    });
    g.add(M(new THREE.CylinderGeometry(2.2, 2.4, 0.35, 8), deepMat, 0, 0.18, 0));
    put(g, 17, 13, 2.6, 3.9, 240, 0);
  }

  return { group, colliders };
}

/* ------------------------------------------------------------------ 雪堆 */
function createPickups(scene, rand) {
  const pickups = [];
  const group = new THREE.Group();
  scene.add(group);
  const matSmall = new THREE.MeshStandardMaterial({
    color: 0xf7fbff, roughness: 0.9, emissive: 0x4a6f9e, emissiveIntensity: 0.32,
  });
  const matBig = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.86, emissive: 0x5a86bd, emissiveIntensity: 0.42,
  });

  const addPile = (x, z, big) => {
    const y = heightAt(x, z);
    const s = big ? 1.7 + rand() * 0.5 : 0.85 + rand() * 0.4;
    const geo = new THREE.SphereGeometry(s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const mesh = new THREE.Mesh(geo, big ? matBig : matSmall);
    mesh.position.set(x, y - 0.12, z);
    mesh.scale.y = 0.42;
    mesh.castShadow = true;
    group.add(mesh);
    pickups.push({
      x, z, y, r: s * 0.95, gain: big ? 6.4 : 1.35, mesh, alive: true,
      phase: rand() * 6.28, big,
    });
  };

  // 出生点附近先摆几个：一睁眼就有得吃，不用先瞎转半圈
  for (const [dx, dz, big] of [
    [-5.0, -4.0, false], [5.0, -3.5, false], [-2.5, 5.0, true], [6.5, 3.0, false],
  ]) addPile(SPAWN.x + dx, SPAWN.z + dz, big);

  const total = 580;
  for (let i = 0; i < total; i++) {
    const big = i % 9 === 0;
    const a = rand() * Math.PI * 2;
    const r = 12 + Math.sqrt(rand()) * (FIELD_R - 22);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z) < CASTLE_HIT + 2) continue;
    if (inLake(x, z, 2)) continue;                    // 雪堆不落在湖面
    if (nearSpawn(x, z, -2.5)) continue;              // 近处已手动摆过，别叠上
    addPile(x, z, big);
  }
  return { group, pickups };
}

/* ------------------------------------------------------------------ 飘雪 */
function createSnowfall(scene, rand) {
  const COUNT = 5600;
  const pos = new Float32Array(COUNT * 3);
  const speed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (rand() - 0.5) * 430;
    pos[i * 3 + 1] = rand() * 52;
    pos[i * 3 + 2] = (rand() - 0.5) * 430;
    speed[i] = 0.9 + rand() * 2.1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xeaf4ff, size: 0.34, map: dotTexture(), alphaTest: 0.02,
    transparent: true, opacity: 0.6, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  // 金色雪屑：暖色、更快、带旋，和白雪花分层，节日感更足
  const GOLD = 900;
  const gp = new Float32Array(GOLD * 3);
  const gs = new Float32Array(GOLD);
  for (let i = 0; i < GOLD; i++) {
    gp[i * 3] = (rand() - 0.5) * 380;
    gp[i * 3 + 1] = rand() * 46;
    gp[i * 3 + 2] = (rand() - 0.5) * 380;
    gs[i] = 0.6 + rand() * 1.4;
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  const gMat = new THREE.PointsMaterial({
    color: 0xffcf8a, size: 0.34, map: dotTexture(), alphaTest: 0.02,
    transparent: true, opacity: 0.8, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const gold = new THREE.Points(gGeo, gMat);
  gold.frustumCulled = false;
  scene.add(gold);

  return {
    update(dt, t) {
      const arr = geo.attributes.position.array;
      for (let i = 0; i < COUNT; i++) {
        arr[i * 3 + 1] -= speed[i] * dt;
        arr[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.5;
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 44 + Math.random() * 4;
          arr[i * 3] = (Math.random() - 0.5) * 430;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 430;
        }
      }
      geo.attributes.position.needsUpdate = true;

      const ga = gGeo.attributes.position.array;
      for (let i = 0; i < GOLD; i++) {
        ga[i * 3 + 1] -= gs[i] * dt * 1.9;
        ga[i * 3] += Math.sin(t * 1.9 + i * 0.7) * dt * 1.1;
        ga[i * 3 + 2] += Math.cos(t * 1.5 + i * 0.9) * dt * 0.9;
        if (ga[i * 3 + 1] < 0) {
          ga[i * 3 + 1] = 40 + Math.random() * 6;
          ga[i * 3] = (Math.random() - 0.5) * 380;
          ga[i * 3 + 2] = (Math.random() - 0.5) * 380;
        }
      }
      gGeo.attributes.position.needsUpdate = true;
    },
  };
}

/* ------------------------------------------------------------------ 组装 */
export function createWorld(scene, fx, seed = 20261123) {
  const rand = mulberry32(seed >>> 0);

  scene.fog = new THREE.FogExp2(0x0b1828, 0.0030);

  const hemi = new THREE.HemisphereLight(0x4a6a9e, 0x1a1512, 1.3);
  scene.add(hemi);

  // 暖色圣诞灯：两盏大范围暖光把雪地照出橙红反光，冷蓝底子立刻有节日味
  const warmA = new THREE.PointLight(0xffa860, 320, 140, 2);
  warmA.position.set(-34, 13, 46);
  scene.add(warmA);
  const warmB = new THREE.PointLight(0xff7a58, 260, 120, 2);
  warmB.position.set(38, 11, -14);
  scene.add(warmB);

  // 补光：从镜头一侧打，避免背光面（房子/雪球）糊成黑块
  const fill = new THREE.DirectionalLight(0xa8c8f0, 0.75);
  fill.position.set(24, 30, 70);
  scene.add(fill);

  const moonLight = new THREE.DirectionalLight(0xc4dcff, 2.1);
  moonLight.position.set(-70, 90, -60);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 10;
  moonLight.shadow.camera.far = 400;
  moonLight.shadow.camera.left = -110;
  moonLight.shadow.camera.right = 110;
  moonLight.shadow.camera.top = 110;
  moonLight.shadow.camera.bottom = -110;
  moonLight.shadow.bias = -0.0006;
  moonLight.shadow.normalBias = 0.03;
  scene.add(moonLight);
  scene.add(moonLight.target);

  const sky = createSky(scene, rand);
  const ground = createGround(scene);
  const forest = createForest(scene, rand);
  const houses = createHouses(scene, rand, fx);
  const props = createProps(scene, rand);
  const xmas = createChristmas(scene, rand, houses);
  const castle = createCastle(scene);
  const lake = createLake(scene, rand);
  const statues = createIceStatues(scene, rand);
  const pickupsWrap = createPickups(scene, rand);
  const snowfall = createSnowfall(scene, rand);

  const colliders = [...forest.colliders, ...houses, ...props, ...xmas.colliders, ...statues.colliders];
  const pickups = pickupsWrap.pickups;

  const dying = [];

  function smash(c) {
    c.alive = false;
    if (c.mesh) {
      dying.push({ mesh: c.mesh, t: 0, dir: Math.random() > 0.5 ? 1 : -1 });
      return;
    }
    if (c.meshKey === undefined) return;
    // 树是 InstancedMesh：把这一棵的实例沉到地下（比重建整棵树便宜得多）
    const key = c.meshKey;
    const dummy = new THREE.Object3D();
    for (const m of [forest.meshes.trunks, ...forest.meshes.needles, ...forest.meshes.caps]) {
      m.getMatrixAt(key, dummy.matrix);
      dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
      dummy.position.y -= 30;
      dummy.updateMatrix();
      m.setMatrixAt(key, dummy.matrix);
      m.instanceMatrix.needsUpdate = true;
    }
    // 树上的彩灯一起沉下去，别留三颗灯浮在半空
    if (forest.orn) {
      for (let k = 0; k < 3; k++) {
        const idx = key * 3 + k;
        if (idx >= forest.orn.count) break;
        forest.orn.getMatrixAt(idx, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        dummy.position.y -= 30;
        dummy.updateMatrix();
        forest.orn.setMatrixAt(idx, dummy.matrix);
      }
      forest.orn.instanceMatrix.needsUpdate = true;
    }
  }

  function collapseCastle() {
    if (castle.collapsed) return false;
    castle.collapsed = true;
    castle.t = 0;
    castle.vel = castle.pieces.map(() => ({
      vx: (Math.random() - 0.5) * 26,
      vy: Math.random() * 14 + 2,
      vz: (Math.random() - 0.5) * 26,
      rx: (Math.random() - 0.5) * 6,
      rz: (Math.random() - 0.5) * 6,
    }));
    return true;
  }

  function update(dt, t, ballPos) {
    sky.update(t);
    snowfall.update(dt, t);
    xmas.update(dt, t);

    for (const p of pickups) {
      if (!p.alive) continue;
      const s = 1 + Math.sin(t * 2.2 + p.phase) * 0.045;
      p.mesh.scale.set(s, 0.42 * s, s);
    }

    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i];
      d.t += dt;
      const k = Math.min(d.t / 0.75, 1);
      d.mesh.rotation.z = d.dir * k * 1.35;
      d.mesh.position.y -= dt * 1.8 * k;
      d.mesh.scale.setScalar(1 - k * 0.25);
      if (k >= 1) {
        d.mesh.visible = false;
        dying.splice(i, 1);
      }
    }

    if (castle.collapsed) {
      castle.t += dt;
      castle.pieces.forEach((p, i) => {
        const v = castle.vel[i];
        if (!v) return;
        v.vy -= 16 * dt;
        p.position.x += v.vx * dt;
        p.position.y += v.vy * dt;
        p.position.z += v.vz * dt;
        p.rotation.x += v.rx * dt;
        p.rotation.z += v.rz * dt;
        if (p.position.y < 0.2) {
          p.position.y = 0.2;
          v.vy *= -0.28;
          v.vx *= 0.7;
          v.vz *= 0.7;
          v.rx *= 0.6;
          v.rz *= 0.6;
        }
      });
      castle.light.intensity = Math.max(0, 90 * (1 - castle.t * 0.8));
    }

    // 阴影相机跟着球走，否则远离原点就丢影子
    moonLight.position.set(ballPos.x - 70, 90, ballPos.z - 60);
    moonLight.target.position.copy(ballPos);
    moonLight.target.updateMatrixWorld();
  }

  return {
    colliders, pickups, castle, ground, moonLight,
    update, smash, collapseCastle,
    consumePickup(p) {
      p.alive = false;
      p.mesh.visible = false;
    },
  };
}
