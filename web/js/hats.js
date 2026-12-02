// 50 款帽子：全部用基本几何体拼搭，底部在 y=0，整体高约 0.9~1.3（乘上缩放就是球顶上的帽子）
// 约定：+y 向上，帽檐在 y≈0，帽体往里收
import * as THREE from './three.module.js';

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({
  color, roughness: 0.62, metalness: 0.05, ...extra,
});

const RED = 0xd0252e;
const GREEN = 0x1f7a45;
const GOLD = 0xe8b23a;
const WHITE = 0xf7fbff;
const DARK = 0x26303c;
const BLACK = 0x14181f;

/* 常用零件 */
function cyl(rTop, rBot, h, m, y = 0, seg = 18) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), m);
  o.position.y = y + h / 2;
  return o;
}
function cone(r, h, m, y = 0, seg = 18) {
  const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
  o.position.y = y + h / 2;
  return o;
}
function ball(r, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m);
  o.position.set(x, y, z);
  return o;
}
function ring(r, tube, m, y = 0) {
  const o = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 22), m);
  o.position.y = y;
  o.rotation.x = Math.PI / 2;
  return o;
}
function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y + h / 2, z);
  return o;
}

const dome = (r, m, y = 0, squash = 0.7) => {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), m);
  o.position.y = y;
  o.scale.y = squash;
  return o;
};

/* --------------------------------------------------------------- 50 款 */
export const HATS = [
  {
    name: '圣诞帽',
    build: () => {
      const g = new THREE.Group();
      g.add(ring(0.5, 0.11, mat(WHITE, { roughness: 0.95 }), 0.06));
      const pivot = new THREE.Group();
      pivot.rotation.z = 0.24;
      pivot.add(cone(0.44, 1.0, mat(RED), 0.02));
      pivot.add(ball(0.15, mat(WHITE, { roughness: 0.95 }), -0.2, 1.0));
      g.add(pivot);
      return g;
    },
  },
  {
    name: '高礼帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.62, 0.62, 0.05, mat(BLACK), 0));
      g.add(cyl(0.36, 0.38, 0.95, mat(BLACK), 0.05));
      g.add(cyl(0.385, 0.385, 0.14, mat(RED, { roughness: 0.5 }), 0.12));
      return g;
    },
  },
  {
    name: '派对尖帽',
    build: () => {
      const g = new THREE.Group();
      const c = cone(0.42, 1.1, mat(0xff7b3d), 0.02);
      c.rotation.z = -0.18;
      g.add(c);
      g.add(ball(0.11, mat(0x7be0ff), -0.19, 1.02));
      g.add(ring(0.3, 0.05, mat(0xfff0a8), 0.1));
      return g;
    },
  },
  {
    name: '王冠',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.44, 0.44, 0.3, mat(GOLD, { metalness: 0.7, roughness: 0.3 }), 0));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const p = cone(0.1, 0.34, mat(GOLD, { metalness: 0.7, roughness: 0.3 }), 0.28);
        p.position.x = Math.cos(a) * 0.33;
        p.position.z = Math.sin(a) * 0.33;
        g.add(p);
        g.add(ball(0.05, mat(0xff4d6d), Math.cos(a) * 0.33, 0.33, Math.sin(a) * 0.33));
      }
      return g;
    },
  },
  {
    name: '牛仔帽',
    build: () => {
      const g = new THREE.Group();
      const brim = cyl(0.72, 0.72, 0.06, mat(0x8a6a43), 0);
      brim.scale.z = 0.85;
      g.add(brim);
      g.add(dome(0.34, mat(0x9b7a4f), 0.05, 0.75));
      g.add(cyl(0.345, 0.345, 0.1, mat(0x5b3a22), 0.13));
      return g;
    },
  },
  {
    name: '巫师帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.6, 0.6, 0.06, mat(0x2a2340), 0));
      const lower = cone(0.4, 1.0, mat(0x3b2f63), 0.04);
      g.add(lower);
      const tip = cone(0.16, 0.5, mat(0x3b2f63), 0.95);
      tip.position.x = 0.13;
      tip.rotation.z = -0.55;
      g.add(tip);
      g.add(ball(0.07, mat(GOLD, { emissive: 0xffc94a, emissiveIntensity: 1.2 }), 0.28, 1.18));
      return g;
    },
  },
  {
    name: '学士帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.34, 0.34, 0.18, mat(BLACK), 0));
      g.add(ring(0.36, 0.035, mat(GOLD), 0.17));
      const board = box(0.86, 0.09, 0.86, mat(BLACK), 0, 0.18);
      board.rotation.y = 0.35;
      g.add(board);
      g.add(ball(0.07, mat(GOLD), 0, 0.26));
      const tassel = box(0.04, 0.34, 0.04, mat(GOLD), 0.28, 0.06);
      tassel.rotation.z = 0.2;
      g.add(tassel);
      return g;
    },
  },
  {
    name: '安全帽',
    build: () => {
      const g = new THREE.Group();
      g.add(dome(0.46, mat(0xffc93c), 0, 0.85));
      g.add(box(0.09, 0.1, 0.86, mat(0xe0a92a), 0, 0.34));
      const brim = box(0.5, 0.05, 0.26, mat(0xe0a92a), 0, 0.02, 0.42);
      g.add(brim);
      return g;
    },
  },
  {
    name: '棒球帽',
    build: () => {
      const g = new THREE.Group();
      g.add(dome(0.44, mat(0x2f6fd0), 0, 0.8));
      const peak = box(0.62, 0.06, 0.42, mat(0x245aad), 0, 0.04, 0.42);
      peak.rotation.x = -0.12;
      g.add(peak);
      g.add(ball(0.06, mat(WHITE), 0, 0.4));
      return g;
    },
  },
  {
    name: '贝雷帽',
    build: () => {
      const g = new THREE.Group();
      const b = dome(0.48, mat(0x9b2f4a), 0.02, 0.45);
      b.rotation.z = 0.12;
      g.add(b);
      const nub = cyl(0.05, 0.05, 0.1, mat(0x6d1b30), 0.24);
      nub.position.x = 0.02;
      g.add(nub);
      return g;
    },
  },
  {
    name: '兔耳发箍',
    build: () => {
      const g = new THREE.Group();
      g.add(ring(0.3, 0.035, mat(0xff9fbb), 0.03));
      for (const sx of [-1, 1]) {
        const ear = ball(0.13, mat(0xffd3de), sx * 0.17, 0.74);
        ear.scale.set(0.58, 2.6, 0.4);
        ear.rotation.z = sx * 0.2;
        g.add(ear);
        const inner = ball(0.075, mat(0xff9fbb), sx * 0.17, 0.76, 0.02);
        inner.scale.set(0.5, 2.3, 0.3);
        inner.rotation.z = sx * 0.2;
        g.add(inner);
      }
      return g;
    },
  },
  {
    name: '猫耳毛线帽',
    build: () => {
      const g = new THREE.Group();
      g.add(dome(0.46, mat(0x3f4f7a), 0, 0.75));
      for (const sx of [-1, 1]) {
        const ear = cone(0.16, 0.26, mat(0x3f4f7a), 0.34);
        ear.position.x = sx * 0.26;
        ear.rotation.z = -sx * 0.35;
        g.add(ear);
      }
      g.add(ball(0.1, mat(WHITE), 0, 0.56));
      return g;
    },
  },
  {
    name: '蘑菇帽',
    build: () => {
      const g = new THREE.Group();
      const cap = dome(0.55, mat(0xd9394a), 0.02, 0.62);
      g.add(cap);
      const spot = mat(WHITE, { roughness: 0.9 });
      for (const [x, z, r] of [[0.2, 0.18, 0.09], [-0.24, 0.1, 0.07], [0.02, -0.28, 0.08], [-0.14, -0.14, 0.06], [0.3, -0.06, 0.05]]) {
        const s = ball(r, spot, x, 0.3 + r * 0.4, z);
        s.scale.y = 0.5;
        g.add(s);
      }
      return g;
    },
  },
  {
    name: '水桶帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.42, 0.5, 0.4, mat(0x7d8b5a), 0));
      g.add(cyl(0.56, 0.56, 0.05, mat(0x6b774c), 0.36));
      g.add(cyl(0.5, 0.5, 0.05, mat(0x6b774c), 0.02));
      return g;
    },
  },
  {
    name: '宇航头盔',
    build: () => {
      const g = new THREE.Group();
      const shell = ball(0.5, mat(0xe8eef7, { metalness: 0.2, roughness: 0.35 }), 0, 0.42);
      shell.scale.y = 0.92;
      g.add(shell);
      const visor = ball(0.4, mat(0x2b6fa8, { metalness: 0.6, roughness: 0.15, emissive: 0x0a2b46, emissiveIntensity: 0.6 }), 0, 0.42, 0.16);
      visor.scale.set(0.92, 0.78, 0.62);
      g.add(visor);
      g.add(ring(0.46, 0.05, mat(0xc9d6e6), 0.02));
      return g;
    },
  },
  {
    name: '厨师帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.42, 0.42, 0.26, mat(WHITE, { roughness: 0.92 }), 0));
      for (const [x, z] of [[-0.16, 0.04], [0.16, 0.06], [0, -0.16], [0, 0.14]]) {
        g.add(ball(0.22, mat(WHITE, { roughness: 0.92 }), x, 0.36, z));
      }
      return g;
    },
  },
  {
    name: '小丑帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.4, 0.42, 0.14, mat(0x7b3fa0), 0));
      const cols = [RED, GREEN, GOLD];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.rotation.set(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
        pivot.add(cone(0.17, 0.78, mat(cols[i]), 0.06));
        pivot.add(ball(0.09, mat(WHITE), 0, 0.84));
        g.add(pivot);
      }
      return g;
    },
  },
  {
    name: '维京头盔',
    build: () => {
      const g = new THREE.Group();
      g.add(dome(0.46, mat(0x8d949e, { metalness: 0.75, roughness: 0.35 }), 0, 0.8));
      g.add(box(0.08, 0.16, 0.9, mat(0x6d747d, { metalness: 0.7 }), 0, 0.3));
      for (const sx of [-1, 1]) {
        const horn = cone(0.12, 0.66, mat(0xf0e8d2, { roughness: 0.85 }), 0.2);
        horn.position.x = sx * 0.44;
        horn.rotation.z = sx * 1.12;
        g.add(horn);
        const tip = ball(0.07, mat(0xe6dcc2, { roughness: 0.85 }), sx * 0.72, 0.5);
        g.add(tip);
      }
      return g;
    },
  },
  {
    name: '墨西哥草帽',
    build: () => {
      const g = new THREE.Group();
      const brim = cyl(0.85, 0.85, 0.05, mat(0xd9b26a), 0);
      brim.scale.z = 0.95;
      g.add(brim);
      g.add(cone(0.34, 0.55, mat(0xe0bd77), 0.03));
      g.add(cyl(0.35, 0.35, 0.1, mat(0x8d3b3b), 0.12));
      return g;
    },
  },
  {
    name: '斗笠',
    build: () => {
      const g = new THREE.Group();
      const hat = cone(0.78, 0.62, mat(0xd8c48c, { roughness: 0.95 }), 0, 26);
      g.add(hat);
      g.add(ring(0.72, 0.03, mat(0xbda46a), 0.02));
      return g;
    },
  },
  {
    name: '毛线球帽',
    build: () => {
      const g = new THREE.Group();
      const b = dome(0.47, mat(0xc4552f), 0, 0.78);
      g.add(b);
      g.add(cyl(0.48, 0.48, 0.14, mat(0xa94526), 0.0));
      g.add(ball(0.14, mat(WHITE, { roughness: 0.95 }), 0, 0.62));
      return g;
    },
  },
  {
    name: '骑士头盔',
    build: () => {
      const g = new THREE.Group();
      g.add(dome(0.46, mat(0xb9c2cc, { metalness: 0.8, roughness: 0.3 }), 0, 0.85));
      g.add(box(0.86, 0.3, 0.2, mat(0x9aa4b0, { metalness: 0.8 }), 0, 0.16, 0.34));
      for (let i = 0; i < 3; i++) g.add(box(0.5, 0.03, 0.02, mat(0x2c333c), 0, 0.24 + i * 0.09, 0.45));
      const plume = cone(0.12, 0.5, mat(0xd0252e), 0.6);
      plume.rotation.z = 0.3;
      g.add(plume);
      return g;
    },
  },
  {
    name: '海盗帽',
    build: () => {
      const g = new THREE.Group();
      const b = cyl(0.6, 0.6, 0.1, mat(0x20242c), 0);
      b.scale.z = 0.8;
      g.add(b);
      for (const [rz, sx] of [[0.5, 1], [-0.5, -1]]) {
        const flap = box(0.7, 0.34, 0.08, mat(0x2a2f38), sx * 0.22, 0.06);
        flap.rotation.z = rz;
        g.add(flap);
      }
      g.add(ball(0.09, mat(WHITE, { roughness: 0.9 }), 0, 0.2, 0.3));
      return g;
    },
  },
  {
    name: '南瓜帽',
    build: () => {
      const g = new THREE.Group();
      const p = ball(0.5, mat(0xe07a1f, { roughness: 0.8 }), 0, 0.32);
      p.scale.set(1, 0.72, 1);
      g.add(p);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        const rib = box(0.03, 0.36, 0.98, mat(0xc4661a), 0, 0.3);
        rib.rotation.y = a;
        g.add(rib);
      }
      g.add(cyl(0.06, 0.08, 0.2, mat(0x4a6b28), 0.42));
      return g;
    },
  },
  {
    name: '圣诞树帽',
    build: () => {
      const g = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const c = cone(0.42 - k * 0.1, 0.44, mat(GREEN), 0.02 + k * 0.26);
        g.add(c);
      }
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0),
        mat(GOLD, { emissive: 0xffb347, emissiveIntensity: 2.2 }));
      star.position.y = 1.08;
      g.add(star);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const b = ball(0.045, mat(i % 2 ? 0xff5a4a : 0xfff0a8, { emissive: 0x552211, emissiveIntensity: 1.4 }),
          Math.cos(a) * 0.22, 0.2 + (i % 3) * 0.2, Math.sin(a) * 0.22);
        g.add(b);
      }
      return g;
    },
  },
  {
    name: '礼物盒帽',
    build: () => {
      const g = new THREE.Group();
      g.add(box(0.78, 0.62, 0.78, mat(0xc62f38), 0, 0.02));
      g.add(box(0.8, 0.64, 0.14, mat(GOLD), 0, 0.01));
      g.add(box(0.14, 0.64, 0.8, mat(GOLD), 0, 0.01));
      const bowL = ball(0.14, mat(GOLD), -0.13, 0.68);
      bowL.scale.set(1, 0.7, 0.6);
      const bowR = ball(0.14, mat(GOLD), 0.13, 0.68);
      bowR.scale.set(1, 0.7, 0.6);
      g.add(bowL, bowR);
      return g;
    },
  },
  {
    name: '花环帽',
    build: () => {
      const g = new THREE.Group();
      g.add(ring(0.42, 0.11, mat(GREEN, { roughness: 0.85 }), 0.06));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(ball(0.05, mat(0xff4d4d), Math.cos(a) * 0.42, 0.06 + Math.sin(a) * 0.42, 0));
      }
      const bow = ring(0.1, 0.035, mat(0xff3b3b), -0.3);
      g.add(bow);
      return g;
    },
  },
  {
    name: '恐龙帽',
    build: () => {
      const g = new THREE.Group();
      g.add(dome(0.47, mat(0x2f8f5b), 0, 0.78));
      for (let i = 0; i < 4; i++) {
        const s = cone(0.1 - i * 0.012, 0.26 - i * 0.03, mat(0xffd35c), 0.34 + i * 0.07);
        s.position.z = 0.3 - i * 0.16;
        s.rotation.x = -0.12;
        g.add(s);
      }
      for (const sx of [-1, 1]) g.add(ball(0.06, mat(0xfff3c4), sx * 0.22, 0.3, 0.3));
      return g;
    },
  },
  {
    name: '潜水头盔',
    build: () => {
      const g = new THREE.Group();
      g.add(ball(0.48, mat(0xc9a227, { metalness: 0.85, roughness: 0.32 }), 0, 0.4));
      const win = cyl(0.22, 0.22, 0.06, mat(0x9fd8ff, { metalness: 0.3, roughness: 0.1, emissive: 0x2a6f9a, emissiveIntensity: 0.7 }), 0.34, 22);
      win.rotation.x = Math.PI / 2;
      win.position.z = 0.4;
      g.add(win);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.add(ball(0.03, mat(0x8a6f1c), Math.cos(a) * 0.44, 0.4 + Math.sin(a) * 0.44, 0.12));
      }
      return g;
    },
  },
  {
    name: '光环',
    build: () => {
      const g = new THREE.Group();
      const gold = mat(0xffe9a0, { emissive: 0xffc94a, emissiveIntensity: 2.8, metalness: 0.45, roughness: 0.3 });
      // 双环叠着看更"发光"；不要用无贴图的 Sprite，会渲染成白方块
      g.add(ring(0.3, 0.045, gold, 0.78));
      g.add(ring(0.19, 0.03, gold, 0.78));
      return g;
    },
  },
  /* ---------------- 31~50：后补的 20 款 ---------------- */
  {
    name: '铁桶帽',
    build: () => {
      const g = new THREE.Group();
      const steel = mat(0x8b98a6, { metalness: 0.55, roughness: 0.5 });
      g.add(cyl(0.44, 0.37, 0.74, steel, 0.02));
      g.add(cyl(0.46, 0.46, 0.07, mat(0x6d7a88, { metalness: 0.6, roughness: 0.45 }), 0.72));
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.032, 6, 18, Math.PI), steel);
      handle.position.y = 0.76;
      g.add(handle);
      return g;
    },
  },
  {
    name: '驯鹿角',
    build: () => {
      const g = new THREE.Group();
      const band = mat(0x7a4a28, { roughness: 0.95 });
      const horn = mat(0xd9c8a6, { roughness: 0.8 });
      g.add(cyl(0.47, 0.49, 0.14, band, 0));
      for (const sx of [-1, 1]) {
        const stalk = cyl(0.032, 0.05, 0.5, horn, 0, 8);
        stalk.position.x = sx * 0.32;
        stalk.rotation.z = sx * 0.16;
        g.add(stalk);
        for (let k = 0; k < 3; k++) {
          const br = cyl(0.024, 0.032, 0.24, horn, 0, 8);
          br.position.set(sx * (0.34 + 0.07 * k), 0.22 + k * 0.16, 0);
          br.rotation.z = sx * (1.05 - k * 0.25);
          g.add(br);
        }
      }
      return g;
    },
  },
  {
    name: '精灵帽',
    build: () => {
      const g = new THREE.Group();
      g.add(ring(0.48, 0.1, mat(WHITE, { roughness: 0.95 }), 0.06));
      const tip = new THREE.Group();
      tip.rotation.z = 0.3;
      tip.add(cone(0.4, 0.92, mat(0x2f8f5b), 0.06));
      tip.add(ball(0.1, mat(GOLD, { metalness: 0.75, roughness: 0.28 }), -0.22, 0.98));
      g.add(tip);
      return g;
    },
  },
  {
    name: '姜饼帽',
    build: () => {
      const g = new THREE.Group();
      const dough = mat(0x9c5a2c, { roughness: 0.9 });
      g.add(cyl(0.5, 0.52, 0.08, dough, 0));
      g.add(dome(0.42, dough, 0.06, 0.8));
      g.add(ring(0.28, 0.05, mat(WHITE, { roughness: 0.9 }), 0.4));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(ball(0.05, mat(0xffe9ef), Math.cos(a) * 0.22, 0.43, Math.sin(a) * 0.22));
      }
      return g;
    },
  },
  {
    name: '布丁帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.48, 0.34, 0.46, mat(0x6b3a20, { roughness: 0.85 }), 0));
      g.add(cyl(0.5, 0.44, 0.07, mat(0xc47a2c, { roughness: 0.5 }), 0.42));
      g.add(dome(0.34, mat(0xf6f1e2, { roughness: 0.7 }), 0.46, 0.55));
      g.add(ball(0.08, mat(0xc2263a, { roughness: 0.4 }), 0, 0.68));
      return g;
    },
  },
  {
    name: '冰淇淋帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.34, 0.05, 0.6, mat(0xd9a45e, { roughness: 0.85 }), 0));
      for (let i = 1; i <= 3; i++) {
        g.add(ring(0.05 + i * 0.072, 0.007, mat(0xa9763c), i * 0.15));
      }
      g.add(ball(0.3, mat(0xffc6dd, { roughness: 0.65 }), 0, 0.76));
      g.add(ball(0.14, mat(0xff5d8f, { roughness: 0.5 }), 0, 1.0));
      return g;
    },
  },
  {
    name: '汉堡帽',
    build: () => {
      const g = new THREE.Group();
      const bun = mat(0xd99a4e, { roughness: 0.85 });
      g.add(cyl(0.46, 0.44, 0.16, bun, 0));
      g.add(cyl(0.48, 0.48, 0.14, mat(0x5b3220, { roughness: 0.95 }), 0.16));
      g.add(cyl(0.5, 0.5, 0.06, mat(0x77b83f, { roughness: 0.8 }), 0.3));
      const cheese = box(0.7, 0.035, 0.7, mat(0xf2c14e, { roughness: 0.6 }), 0, 0.36, 0);
      cheese.rotation.y = Math.PI / 4;
      g.add(cheese);
      g.add(dome(0.45, bun, 0.4, 0.6));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(ball(0.025, mat(0xfff3d0), Math.cos(a) * 0.22, 0.66, Math.sin(a) * 0.22));
      }
      return g;
    },
  },
  {
    name: '甜甜圈帽',
    build: () => {
      const g = new THREE.Group();
      g.add(ring(0.42, 0.17, mat(0xd9a05a, { roughness: 0.9 }), 0.18));
      g.add(ring(0.42, 0.12, mat(0xff9fc0, { roughness: 0.6 }), 0.26));
      const sprinkle = [0x8ee6ff, 0xfff08a, 0xa8ff9e, 0xffb3c9];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const s = box(0.11, 0.03, 0.03, mat(sprinkle[i % 4]), Math.cos(a) * 0.42, 0.33, Math.sin(a) * 0.42);
        s.rotation.y = -a + 0.4;
        g.add(s);
      }
      return g;
    },
  },
  {
    name: '寿司帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.42, 0.42, 0.5, mat(0xf6f2e6, { roughness: 0.95 }), 0));
      const salmon = box(0.86, 0.1, 0.52, mat(0xff7a5c, { roughness: 0.55 }), 0, 0.5, 0);
      salmon.rotation.x = 0.05;
      g.add(salmon);
      const nori = new THREE.Mesh(
        new THREE.CylinderGeometry(0.435, 0.435, 0.16, 20, 1, true),
        mat(0x1d3a2a, { roughness: 0.9, side: THREE.DoubleSide })
      );
      nori.position.y = 0.26;
      g.add(nori);
      return g;
    },
  },
  {
    name: '小黄鸭',
    build: () => {
      const g = new THREE.Group();
      const yel = mat(0xffd93d, { roughness: 0.6 });
      g.add(dome(0.48, yel, 0.06, 0.95));
      g.add(ball(0.16, mat(0xffb02e, { roughness: 0.5 }), 0, 0.52, 0.42));
      for (const sx of [-1, 1]) {
        g.add(ball(0.055, mat(BLACK), sx * 0.18, 0.66, 0.32));
      }
      g.add(ball(0.09, mat(0xffe066), 0, 0.88, 0));
      return g;
    },
  },
  {
    name: '熊猫帽',
    build: () => {
      const g = new THREE.Group();
      const blk = mat(0x1b1f26, { roughness: 0.8 });
      g.add(dome(0.48, mat(WHITE, { roughness: 0.9 }), 0.06, 0.95));
      for (const sx of [-1, 1]) {
        g.add(ball(0.16, blk, sx * 0.34, 0.62, 0));
        g.add(ball(0.075, blk, sx * 0.17, 0.55, 0.38));
        g.add(ball(0.028, mat(WHITE), sx * 0.17, 0.56, 0.43));
      }
      g.add(ball(0.06, blk, 0, 0.44, 0.44));
      return g;
    },
  },
  {
    name: '狐狸帽',
    build: () => {
      const g = new THREE.Group();
      const org = mat(0xe2732c, { roughness: 0.75 });
      g.add(dome(0.48, org, 0.06, 0.9));
      g.add(ball(0.24, mat(WHITE, { roughness: 0.9 }), 0, 0.36, 0.24));
      g.add(ball(0.06, mat(0x2a1b14), 0, 0.4, 0.47));
      for (const sx of [-1, 1]) {
        const ear = cone(0.17, 0.42, org, 0.46);
        ear.position.set(sx * 0.29, 0.66, 0);
        ear.rotation.z = sx * -0.22;
        g.add(ear);
        const inner = cone(0.09, 0.24, mat(0xffd6c2), 0.52);
        inner.position.set(sx * 0.28, 0.7, 0.02);
        inner.rotation.z = sx * -0.22;
        g.add(inner);
        g.add(ball(0.035, mat(0x2a1b14), sx * 0.18, 0.6, 0.38));
      }
      return g;
    },
  },
  {
    name: '火箭头盔',
    build: () => {
      const g = new THREE.Group();
      const shell = mat(0xdbe6f2, { metalness: 0.7, roughness: 0.3 });
      g.add(ball(0.42, shell, 0, 0.44));
      g.add(cone(0.16, 0.4, mat(0xff5a3c, { roughness: 0.5 }), 0.78));
      const port = cyl(0.2, 0.2, 0.05, mat(0x8fe4ff, { emissive: 0x1f7fb8, emissiveIntensity: 1.2 }), 0.36, 18);
      port.rotation.x = Math.PI / 2;
      port.position.z = 0.39;
      g.add(port);
      for (const sx of [-1, 1]) {
        const fin = box(0.06, 0.32, 0.22, mat(0xff5a3c, { roughness: 0.5 }), sx * 0.39, 0.04, -0.1);
        fin.rotation.z = sx * 0.25;
        g.add(fin);
      }
      return g;
    },
  },
  {
    name: '金字塔帽',
    build: () => {
      const g = new THREE.Group();
      g.add(cyl(0.5, 0.54, 0.1, mat(0xc9a34e, { metalness: 0.4, roughness: 0.6 }), 0));
      const py = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.9, 4),
        mat(0xe8c46a, { metalness: 0.55, roughness: 0.45 }));
      py.position.y = 0.55;
      py.rotation.y = Math.PI / 4;
      g.add(py);
      g.add(ball(0.07, mat(0xfff3c0, { emissive: 0xffd05a, emissiveIntensity: 2.2 }), 0, 1.02));
      return g;
    },
  },
  {
    name: '彩虹帽',
    build: () => {
      const g = new THREE.Group();
      const cols = [0xff5d6c, 0xffa552, 0xffe066, 0x69d68a, 0x5aa9f5, 0xa77bf0];
      cols.forEach((c, i) => {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.5 - i * 0.07, 0.042, 6, 22, Math.PI),
          mat(c, { roughness: 0.5 }));
        t.position.y = 0.05;
        g.add(t);
      });
      return g;
    },
  },
  {
    name: '向日葵帽',
    build: () => {
      const g = new THREE.Group();
      const pet = mat(0xffc93d, { roughness: 0.7 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const p = box(0.15, 0.05, 0.3, pet, Math.cos(a) * 0.34, 0.08, Math.sin(a) * 0.34);
        p.rotation.y = -a;
        p.rotation.x = 0.42;
        g.add(p);
      }
      g.add(cyl(0.26, 0.28, 0.16, mat(0x6b4423, { roughness: 0.95 }), 0.1));
      g.add(ball(0.2, mat(0x4a2c14, { roughness: 0.95 }), 0, 0.28));
      return g;
    },
  },
  {
    name: '水母帽',
    build: () => {
      const g = new THREE.Group();
      const bell = mat(0xb69bff, {
        transparent: true, opacity: 0.78, roughness: 0.35,
        emissive: 0x3a2a7a, emissiveIntensity: 0.75,
      });
      g.add(dome(0.46, bell, 0.48, 0.85));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const t = cyl(0.016, 0.026, 0.4, bell, 0.05, 6);
        t.position.x = Math.cos(a) * 0.22;
        t.position.z = Math.sin(a) * 0.22;
        t.rotation.z = Math.cos(a) * 0.22;
        t.rotation.x = Math.sin(a) * 0.22;
        g.add(t);
      }
      return g;
    },
  },
  {
    name: '章鱼帽',
    build: () => {
      const g = new THREE.Group();
      const pur = mat(0x9a6be0, { roughness: 0.6 });
      g.add(dome(0.44, pur, 0.3, 0.95));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const t = cyl(0.04, 0.07, 0.32, pur, 0, 8);
        t.position.x = Math.cos(a) * 0.3;
        t.position.z = Math.sin(a) * 0.3;
        t.rotation.z = Math.cos(a) * 0.45;
        t.rotation.x = Math.sin(a) * 0.45;
        g.add(t);
      }
      for (const sx of [-1, 1]) {
        g.add(ball(0.1, mat(WHITE), sx * 0.15, 0.68, 0.33));
        g.add(ball(0.048, mat(BLACK), sx * 0.15, 0.68, 0.41));
      }
      return g;
    },
  },
  {
    name: '冰屋帽',
    build: () => {
      const g = new THREE.Group();
      const snow = mat(0xe8f3ff, { roughness: 0.9, emissive: 0x2a4166, emissiveIntensity: 0.35 });
      g.add(dome(0.5, snow, 0.04, 0.95));
      const door = cyl(0.18, 0.18, 0.06,
        mat(0x274760, { emissive: 0x153348, emissiveIntensity: 1.1 }), 0.12, 16);
      door.rotation.x = Math.PI / 2;
      door.position.z = 0.44;
      g.add(door);
      g.add(ring(0.42, 0.012, mat(0xa9c4e0), 0.3));
      g.add(ring(0.3, 0.012, mat(0xa9c4e0), 0.5));
      return g;
    },
  },
  {
    name: '星球帽',
    build: () => {
      const g = new THREE.Group();
      g.add(ball(0.35, mat(0x5f8fe0, { emissive: 0x1b3a7a, emissiveIntensity: 0.8, roughness: 0.55 }), 0, 0.56));
      const sat = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.05, 6, 30),
        mat(0xd9c9ff, { emissive: 0x6a52b8, emissiveIntensity: 0.9, roughness: 0.4 }));
      sat.position.y = 0.56;
      sat.rotation.x = 1.2;
      sat.rotation.z = 0.24;
      g.add(sat);
      g.add(ball(0.045, mat(WHITE), 0.44, 0.74, 0.16));
      return g;
    },
  },
];

export const HAT_COUNT = HATS.length;

/** 造第 i 顶帽子（返回未缩放的 Group，底部在 y=0） */
export function createHat(i) {
  const idx = ((i % HAT_COUNT) + HAT_COUNT) % HAT_COUNT;
  const g = new THREE.Group();
  const h = HATS[idx].build();
  h.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.add(h);
  return g;
}

/** 回收一顶帽子的几何/材质，避免反复换帽泄漏 */
export function disposeHat(g) {
  g.traverse((o) => {
    if (o.isMesh || o.isSprite) {
      if (o.geometry) o.geometry.dispose();
      const m = o.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m) m.dispose();
    }
  });
}
