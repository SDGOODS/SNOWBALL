// 小地图：一份静态图层（地形/湖/房子/树/冰宫）+ 每帧动态点（雪堆/雪球朝向）
import { LAKE } from './world.js';

const SIZE = 168;          // CSS 像素
const DPR = Math.min(2, window.devicePixelRatio || 1);

export function createMinimap(world, fieldR) {
  const canvas = document.getElementById('minimap');
  if (!canvas) return { draw() {}, refreshStatic() {} };

  canvas.width = SIZE * DPR;
  canvas.height = SIZE * DPR;
  const ctx = canvas.getContext('2d');
  ctx.scale(DPR, DPR);

  const R = SIZE / 2 - 6;          // 地图半径（像素）
  const k = R / fieldR;            // 世界 → 像素
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const px = (wx) => cx + wx * k;
  const py = (wz) => cy + wz * k;

  // 静态图层
  const base = document.createElement('canvas');
  base.width = SIZE * DPR;
  base.height = SIZE * DPR;
  const bctx = base.getContext('2d');
  bctx.scale(DPR, DPR);

  function paintBase() {
    bctx.clearRect(0, 0, SIZE, SIZE);

    // 雪地底盘
    bctx.beginPath();
    bctx.arc(cx, cy, R, 0, Math.PI * 2);
    bctx.fillStyle = 'rgba(220, 236, 255, 0.16)';
    bctx.fill();

    // 边界圈
    bctx.beginPath();
    bctx.arc(cx, cy, R, 0, Math.PI * 2);
    bctx.strokeStyle = 'rgba(150, 200, 255, 0.55)';
    bctx.lineWidth = 1.5;
    bctx.stroke();

    // 冰湖：半透明青色椭圆（x 半径 r，z 半径 r*squash）
    bctx.save();
    bctx.translate(px(LAKE.x), py(LAKE.z));
    bctx.beginPath();
    bctx.ellipse(0, 0, LAKE.r * k, LAKE.r * LAKE.squash * k, 0, 0, Math.PI * 2);
    bctx.fillStyle = 'rgba(120, 206, 255, 0.42)';
    bctx.fill();
    bctx.strokeStyle = 'rgba(180, 235, 255, 0.75)';
    bctx.lineWidth = 1;
    bctx.stroke();
    bctx.restore();

    // 冰宫：青色菱形
    const castle = world.castle;
    if (castle && castle.group) {
      const gx = px(castle.group.position.x);
      const gy = py(castle.group.position.z);
      bctx.save();
      bctx.translate(gx, gy);
      bctx.rotate(Math.PI / 4);
      bctx.fillStyle = 'rgba(120, 226, 255, 0.98)';
      bctx.fillRect(-5, -5, 10, 10);
      bctx.restore();
      bctx.beginPath();
      bctx.arc(gx, gy, 10, 0, Math.PI * 2);
      bctx.strokeStyle = 'rgba(120, 226, 255, 0.35)';
      bctx.lineWidth = 1;
      bctx.stroke();
    }

    // 高亮圈：冰宫在正上方
    bctx.beginPath();
    bctx.arc(cx, cy, R, 0, Math.PI * 2);
    bctx.strokeStyle = 'rgba(120, 200, 255, 0.35)';
    bctx.lineWidth = 1;
    bctx.stroke();
  }

  paintBase();

  return {
    refreshStatic() {
      paintBase();
    },
    draw(state, worldRef) {
      const w = worldRef || world;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.drawImage(base, 0, 0, SIZE, SIZE);

      // 只显示"可以撞的东西"（雪堆不画）：房子/树/雪人/木箱/路灯/礼物
      for (const c of w.colliders) {
        if (!c.alive) continue;
        const x = px(c.x);
        const y = py(c.z);
        if (c.kind === 'house') {
          ctx.fillStyle = 'rgba(255, 206, 130, 0.95)';
          ctx.fillRect(x - 2.8, y - 2.8, 5.6, 5.6);
        } else if (c.kind === 'xmas-tree') {
          ctx.beginPath();
          ctx.arc(x, y, 2.1, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(122, 232, 168, 0.95)';
          ctx.fill();
        } else if (c.kind === 'tree') {
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(96, 170, 130, 0.75)';
          ctx.fill();
        } else if (c.kind === 'gift') {
          ctx.fillStyle = 'rgba(255, 120, 130, 0.95)';
          ctx.fillRect(x - 1.8, y - 1.8, 3.6, 3.6);
        } else if (c.kind === 'snowman') {
          ctx.beginPath();
          ctx.arc(x, y, 1.9, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(235, 245, 255, 0.9)';
          ctx.fill();
        } else if (c.kind === 'statue') {
          // 冰雕：青色小菱形，比普通道具亮
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = 'rgba(150, 235, 255, 0.98)';
          ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(180, 200, 225, 0.8)';   // 木箱 / 路灯
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
      }

      // 雪球 + 朝向
      const bx = px(state.pos.x);
      const by = py(state.pos.z);
      const sp = Math.hypot(state.vel.x, state.vel.z);
      if (sp > 0.5) {
        const a = Math.atan2(state.vel.z, state.vel.x);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a) * 13, by + Math.sin(a) * 13);
        ctx.strokeStyle = 'rgba(255, 228, 160, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd166';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    },
  };
}
