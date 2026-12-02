// SNOWBALL · 主循环：滚雪球、撞碎道具、撞塌冰宫
import * as THREE from './three.module.js';
import { createWorld, heightAt, FIELD_R, CASTLE_POS, CASTLE_REQ, CASTLE_HIT, LAKE, SPAWN } from './world.js';
import { createFX } from './fx.js';
import { createTracks } from './tracks.js';
import { createMinimap } from './minimap.js';
import { createTextFirework } from './firework.js';
import { createDanmaku } from './danmaku.js';
import { Input } from './input.js';
import { HATS, HAT_COUNT, createHat, disposeHat } from './hats.js';
import { t, hatName, applyLang, onLangChange, toggleLang, getLang } from './i18n.js';
import { resumeAudio, sfxSmash, sfxPickup, sfxWin, sfxThud, sfxFirework, startBgm, toggleMusic, musicOn } from './audio.js';

const host = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(0, 9, 40);

const fx = createFX(scene);
const danmaku = createDanmaku(document.getElementById('danmaku'));

/** 弹幕只占顶部一条横带，左右给 HUD 卡片和右上按钮让位（不挡按钮） */
function layoutDanmaku() {
  const host = document.getElementById('danmaku');
  const left = document.getElementById('hudLeft');
  const right = document.getElementById('btnHats') || document.getElementById('hudTop');
  if (!host) return;
  const l = left ? left.getBoundingClientRect().right + 12 : 12;
  const r = right ? window.innerWidth - right.getBoundingClientRect().left + 12 : 12;
  host.style.left = `${Math.max(8, Math.round(l))}px`;
  host.style.right = `${Math.max(8, Math.round(r))}px`;
  host.style.height = '150px';
  danmaku.relayout();
  document.documentElement.dataset.dmpos = `${host.style.left}/${host.style.right}`;
}
layoutDanmaku();
requestAnimationFrame(layoutDanmaku);        // 首次执行时布局可能还没算完
window.addEventListener('load', layoutDanmaku);
window.addEventListener('resize', layoutDanmaku);

/* ---------------------------------------------------------------- 烟花 */
// 主秀：文字烟花（火箭升空 → 炸开 → 聚成 Merry Christmas），两侧再各来一发彩色礼花
const textFw = createTextFirework(scene);
const rockets = [];      // 小型礼花弹：{ x, z, y0, yc, t, color }

function launchRocket(x, z, color, delay = 0) {
  rockets.push({ x, z, y0: heightAt(x, z), yc: 34 + Math.random() * 14, t: -delay, color });
}

function updateRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.t += dt;
    if (r.t < 0) continue;
    const k = Math.min(r.t / 1.2, 1);
    const y = r.y0 + (r.yc - r.y0) * (1 - Math.pow(1 - k, 3));
    // 上升尾焰：每帧一颗小火星
    fx.burst(r.x + (Math.random() - 0.5) * 0.5, y, r.z + (Math.random() - 0.5) * 0.5,
      1, r.color, { speed: 1.4, up: -2.2, life: 0.34, size: 1.2 });
    if (k >= 1) {
      fx.burst(r.x, r.yc, r.z, 72, r.color, {
        speed: 20, up: 0, ball: true, life: 2.0, size: 2.5,
      });
      fx.burst(r.x, r.yc, r.z, 16, 0xffffff, {
        speed: 27, up: 0, ball: true, life: 0.4, size: 3.2,
      });
      sfxFirework();
      rockets.splice(i, 1);
    }
  }
}

/** 烟花放完（字形聚好）之后，隔多久弹愿望窗（秒） */
const WIN_MODAL_GAP = 1.0;

/** 撞塌冰宫后的整段烟花 */
function startFireworks() {
  const cx = CASTLE_POS.x;
  const cz = CASTLE_POS.z + 20;
  textFw.launch(cx, heightAt(cx, cz), cz, 44, 56);
  launchRocket(cx - 44, cz + 4, 0xff8fa8, 0.45);
  launchRocket(cx + 44, cz + 4, 0x8fd0ff, 1.05);
}

/* 地图可重建：每次 createWorld 往 scene 里加的东西都记下来，重开整批移除再按新种子生成 */
let worldSeed = 20261123;
let worldParts = [];
function buildWorld(seed) {
  const before = new Set(scene.children);
  const w = createWorld(scene, fx, seed);
  worldParts = scene.children.filter((c) => !before.has(c));
  return w;
}
function disposeWorld() {
  for (const c of worldParts) {
    scene.remove(c);
    c.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isSprite || o.isInstancedMesh) {
        if (o.geometry) o.geometry.dispose();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => x && x.dispose && x.dispose());
        else if (m && m.dispose) m.dispose();
      }
    });
  }
  worldParts = [];
}
let world = buildWorld(worldSeed);

// 雪地痕迹（不属于世界，重建地图时只清空、不销毁）
const tracks = createTracks(scene);
const minimap = createMinimap(world, FIELD_R);
if (new URLSearchParams(location.search).has('pausedtest')) {
  // 自检：进游戏后立刻回菜单，检查两个按钮都在
  setTimeout(() => { startRun(); openMenu(); }, 300);
}
if (new URLSearchParams(location.search).has('smashtrees')) {
  // 自检钩子：把所有圣诞树撞掉，看灯有没有跟着消失
  for (const c of world.colliders) if (c.kind === 'xmas-tree') world.smash(c, 99);
}
// 连接过程不再占屏幕位置：只进控制台，出问题时 F12 能看
function connLog(msg) {
  console.log('[conn]', msg);
}
const input = new Input(connLog);
const AUTO = new URLSearchParams(location.search).has('auto');
const BIG = new URLSearchParams(location.search).has('big');
const SIM = parseInt(new URLSearchParams(location.search).get('sim') || '0', 10);

/* ------------------------------------------------------------------ 雪球 */
function snowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fbfdff';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 3 + Math.random() * 13;
    const a = 0.04 + Math.random() * 0.10;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(150,178,214,${a})`);
    grd.addColorStop(1, 'rgba(150,178,214,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

const ballMat = new THREE.MeshStandardMaterial({
  color: 0xffffff, map: snowTexture(), roughness: 0.72, metalness: 0.0,
  emissive: 0x2b4166, emissiveIntensity: 0.5,
});
const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 44, 32), ballMat);
ball.castShadow = true;
ball.receiveShadow = true;
scene.add(ball);

/* 飘在雪球正上方的圣诞帽：独立对象，不跟着球转 */
/* 帽架：永远飘在雪球正上方，撞到东西有概率换一顶（共 50 款，见 js/hats.js） */
const hatHolder = new THREE.Group();
scene.add(hatHolder);
const ownedHats = new Set(JSON.parse(localStorage.getItem('snow.hats') || '[0]'));
// 默认永远是圣诞帽：不恢复"上次戴的那顶"（收藏列表仍保留，H 键/面板可换）
// 重开一局由 resetHats() 再清一次收藏并换回圣诞帽
let currentHat = 0;
if (!HATS[currentHat]) currentHat = 0;
ownedHats.add(currentHat);
localStorage.setItem('snow.hat', '0');
let hatPop = 0;                      // 0→1 的换帽弹跳进度

function paintHatHud() {
  // 直接查 DOM：这段在 HUD 常量之前执行，别引用它（const 会 TDZ）
  const el = document.getElementById('hatVal');
  if (el) el.textContent = String(ownedHats.size);
  const nm = document.getElementById('hatName');
  if (nm) nm.textContent = hatName(currentHat);
  document.querySelectorAll('.hatTotal').forEach((n) => { n.textContent = String(HAT_COUNT); });
}

function applyHat(i, pop = true, countAsOwned = true) {
  for (const c of [...hatHolder.children]) {
    hatHolder.remove(c);
    disposeHat(c);
  }
  hatHolder.add(createHat(i));
  currentHat = i;
  if (countAsOwned) ownedHats.add(i);
  localStorage.setItem('snow.hat', String(i));
  localStorage.setItem('snow.hats', JSON.stringify([...ownedHats]));
  if (pop) hatPop = 0.0001;
  paintHatHud();
}

/** 重开：帽子收藏清零，换回默认圣诞帽 */
function resetHats() {
  ownedHats.clear();
  applyHat(0, true, false);
  localStorage.setItem('snow.hats', '[]');
}

function maybeDropHat() {
  if (Math.random() > 0.24) return;
  const missing = [];
  for (let i = 0; i < HAT_COUNT; i++) if (!ownedHats.has(i)) missing.push(i);
  const isNew = missing.length > 0;
  const pick = isNew
    ? missing[Math.floor(Math.random() * missing.length)]
    : Math.floor(Math.random() * HAT_COUNT);
  applyHat(pick, true);
  toast(isNew
    ? t('toast.newHat', { name: hatName(pick), n: ownedHats.size, total: HAT_COUNT })
    : t('toast.swapHat', { name: hatName(pick) }));
  sfxPickup();
}

applyHat(currentHat, false);

// 调试/自检：?hat=N 直接戴第 N 顶
{
  const hv = new URLSearchParams(location.search).get('hat');
  if (hv !== null) {
    const idx = parseInt(hv, 10);
    if (Number.isFinite(idx) && idx >= 0 && idx < HAT_COUNT) applyHat(idx, false);
  }
}

/* ------------------------------------------------------------------ 状态 */
const START_R = 0.7;
const GOAL_R = CASTLE_REQ;
// 速度只看倾斜幅度，不看体积：固定成小球（START_R）时的数值，
// 这样滚到 10m 也不会变慢或变猛，全程手感一致。
const SPEED_ACCEL = 30 + START_R * 2.6;   // ≈31.8 m/s²
const SPEED_MAX = 15 + START_R * 1.9;     // ≈16.3 m/s
// 触屏设备（iPad / 手机）：走虚拟摇杆，文案也不用"键盘"这个词
const TOUCH = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
  || new URLSearchParams(location.search).has('touch');   // ?touch 便于在桌面模拟 iPad
if (TOUCH) document.documentElement.classList.add('touch');   // 触屏版式全靠这个 class
const state = {
  running: false,
  won: false,
  radius: START_R,
  drawR: START_R,                 // 渲染用（追着 radius 走，避免吃雪堆一帧弹大）
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z),
  vel: new THREE.Vector3(),
  score: 0,
  time: 0,
  dashCd: 0,
  dashT: 0,
  smashed: 0,
  picked: 0,
  shake: 0,
  trailTimer: 0,
  finishTimer: 0,
};

const HUD = {
  size: document.getElementById('sizeVal'),
  score: document.getElementById('scoreVal'),
  fill: document.getElementById('goalFill'),
  goalText: document.getElementById('goalText'),
  btPill: document.getElementById('btPill'),
  btLabel: document.getElementById('btLabel'),
  toast: document.getElementById('toast'),
};

const dbgEl = document.createElement('div');
dbgEl.id = 'dbg';
dbgEl.style.display = 'none';
document.body.appendChild(dbgEl);

let toastTimer = 0;
let mmTimer = 0;
function toast(msg, ms = 1900) {
  HUD.toast.textContent = msg;
  HUD.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => HUD.toast.classList.remove('show'), ms);
}

/* ------------------------------------------------------------------ 交互 */
const startOverlay = document.getElementById('startOverlay');
const winOverlay = document.getElementById('winOverlay');
const btnConnect = document.getElementById('btnConnect');
const btnStart = document.getElementById('btnStart');
const btnRestart = document.getElementById('btnRestart');
const btnHome = document.getElementById('btnHome');
let knownDevice = null;
let paused = false;
let connectState = 'idle';        // idle | connecting | connected

/** 连接按钮：文案随状态走，切语言时也能重画 */
function paintConnectBtn() {
  if (connectState === 'connecting') btnConnect.textContent = t('toast.connecting');
  else if (connectState === 'connected') btnConnect.textContent = t('toast.connected');
  else {
    btnConnect.textContent = knownDevice
      ? t('btn.reconnect', { name: knownDevice.name || t('btn.pad') })
      : t('btn.connect');
  }
}

/** 开始按钮：菜单里是"继续游戏"，其余是"使用键盘开始游戏" */
function paintStartBtn() {
  btnStart.textContent = paused && !state.won ? t('btn.resume')
    : (TOUCH ? t('btn.startTouch') : t('btn.start'));
}

/** 顶部那颗连接状态 */
function paintBtLabel(level) {
  HUD.btLabel.textContent = level === 'on'
    ? t(input.mode === 'usb' ? 'bt.usb' : 'bt.ble')
    : t('bt.off');
}

/** 冰宫进度条下面那句话（够大/差多少/已倒塌） */
function paintGoal(prog) {
  const ready = prog >= 1;
  const txt = state.won ? t('goal.collapsed')
    : ready ? t('goal.ready')
      : t('goal.need', { n: (GOAL_R * 2).toFixed(0) });
  if (HUD.goalText.textContent !== txt) {
    HUD.goalText.textContent = txt;
    HUD.goalText.style.color = ready && !state.won ? '#8ff0c4' : '';
  }
}

input.onStatus = (s) => {
  paintBtLabel(s.level);
  HUD.btPill.classList.toggle('on', s.level === 'on');
  if (s.level === 'off') {
    // 断连后把连接按钮放回来（连上时它是隐藏的：连上直接进游戏）
    btnConnect.hidden = false;
    btnConnect.disabled = false;
    connectState = 'idle';
    paintConnectBtn();
  }
};


input.knownDevices().then((list) => {
  if (list && list.length) {
    knownDevice = list[0];
    paintConnectBtn();
    connLog(`已有授权设备：${knownDevice.name || knownDevice.id}`);
  }
}).catch(() => {});

if (!input.bleSupported) {
  toast(t('toast.noBle'));
  if (TOUCH) btnConnect.hidden = true;   // iPad Safari 没有 Web Bluetooth，别给一个点了必失败的按钮
}

/** 开一局新的 */
function startRun() {
  btnRestart.hidden = true;
  btnHome.hidden = true;
  resumeAudio();
  // 每次重开都换一张地图（同一颗种子就永远长一样）
  if (state.started) {
    disposeWorld();
    worldSeed = (Math.imul(worldSeed ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0;
    world = buildWorld(worldSeed);
    tracks.clear();
    minimap.refreshStatic();
    resetHats();
  }
  state.started = true;
  startBgm();                        // 背景音乐必须在用户手势里起播
  startOverlay.classList.add('hidden');
  winOverlay.classList.add('hidden');
  resetGame();
  state.running = true;
  paused = false;
  paintStartBtn();
  if (input.btStreaming) {
    input.startZero();               // 以进入游戏这一刻的握姿为零点
    toast(t('toast.centering'));
  }
}

/** 从菜单回到刚才那局（不清进度） */
function resumeRun() {
  btnRestart.hidden = true;
  btnHome.hidden = true;
  resumeAudio();
  startBgm();
  startOverlay.classList.add('hidden');
  state.running = true;
  paused = false;
  if (input.btStreaming) input.startZero();
}

/** 回菜单：继续游戏 / 重新游戏 / 返回首页 */
function openMenu() {
  state.running = false;
  paused = true;
  startOverlay.classList.remove('hidden');
  btnConnect.hidden = true;         // 菜单里不露连接按钮
  btnStart.hidden = false;
  btnRestart.hidden = false;
  btnHome.hidden = false;
  paintStartBtn();
}

/** 返回首页：退出这一局，回到"选一种方式开始" */
/**
 * 返回首页 = **整页刷新**，不是软重置。
 *
 * 为什么不用 resetGame 软清：地图/粒子/烟花/帽子/弹幕/音频都是按「一局」建的，
 * 软重置只能清掉一部分，上一局的残影（雪雾、火星、屏幕震动、飘着的弹幕）会带进
 * 开始页；而且刷新一遍是最干净的，WebGL 上下文也重新初始化。
 *
 * 刷新后落在开始页：URL 里把 `autostart` 摘掉（自检/演示用这个参数直接开局的，
 * 返回首页也要回到菜单而不是又自动开一局）。用 replace 而不是 assign，
 * 免得手机/平板上「返回」又把玩家送回刚才的游戏。
 */
function backToHome() {
  paused = false;
  state.running = false;
  state.won = false;
  try { localStorage.setItem('snow.hat', '0'); } catch { /* 隐私模式写不进去就算了 */ }
  const url = new URL(location.href);
  url.searchParams.delete('autostart');
  url.searchParams.delete('hometest');
  location.replace(url.toString());
}

btnStart.addEventListener('click', () => {
  if (paused && !state.won) resumeRun();
  else startRun();
});
btnHome.addEventListener('click', backToHome);

// 自检：?hometest 1.5s 后自动走一次「返回首页」（判据：刷新后 startOverlay 不带 hidden）
if (new URLSearchParams(location.search).has('hometest')) {
  setTimeout(backToHome, 1500);
}

/* ---------------------------------------------------------------- 触屏摇杆（iPad / 手机） */
if (TOUCH) {
  const stickZone = document.getElementById('stickZone');
  const stickBase = document.getElementById('stickBase');
  const stickKnob = document.getElementById('stickKnob');
  const btnDash = document.getElementById('btnDash');
  const STICK_R = 54;                 // 满量程像素：拖到这里就是满速
  let stickId = null;
  let ox = 0;
  let oy = 0;

  const resetStick = () => {
    stickId = null;
    input.touchActive = false;
    input.touchX = 0;
    input.touchY = 0;
    stickBase.classList.remove('on');
    stickKnob.style.transform = 'translate(0, 0)';
  };

  stickZone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId;
    ox = e.clientX;
    oy = e.clientY;
    stickBase.style.left = `${ox}px`;
    stickBase.style.top = `${oy}px`;
    stickBase.classList.add('on');
    stickKnob.style.transform = 'translate(0, 0)';
    input.touchActive = true;
    input.touchX = 0;
    input.touchY = 0;
    try { stickZone.setPointerCapture?.(e.pointerId); } catch { /* 合成事件没有真实 pointerId */ }
    e.preventDefault();
  }, { passive: false });

  stickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const len = Math.hypot(dx, dy) || 1;
    if (len > STICK_R) {
      dx *= STICK_R / len;
      dy *= STICK_R / len;
    }
    stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    let vx = dx / STICK_R;
    let vy = -dy / STICK_R;           // 手指往上 = 往冰宫方向
    if (Math.hypot(vx, vy) < 0.14) {  // 死区，防手抖
      vx = 0;
      vy = 0;
    }
    input.touchX = vx;
    input.touchY = vy;
    e.preventDefault();
  }, { passive: false });

  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
    stickZone.addEventListener(ev, (e) => {
      if (e.pointerId !== stickId) return;
      resetStick();
    });
  }

  btnDash.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.dashRequest = input.dashRequest || 'tap';
    btnDash.classList.add('off');
    setTimeout(() => btnDash.classList.remove('off'), 140);
  });
  btnDash.addEventListener('click', (e) => e.preventDefault());

  // 自检：?sticktest 合成一次"向上推满 → 松手"，验证摇杆向量与归零
  if (new URLSearchParams(location.search).has('sticktest')) {
    const ev = (type, x, y) => stickZone.dispatchEvent(new PointerEvent(type, {
      pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true,
    }));
    ev('pointerdown', 200, 600);
    ev('pointermove', 200, 600 - STICK_R);        // 向上推满
    const pushed = { x: input.touchX, y: input.touchY, on: input.touchActive };
    ev('pointerup', 200, 600 - STICK_R);
    const released = { x: input.touchX, y: input.touchY, on: input.touchActive };
    const ok = Math.abs(pushed.y - 1) < 0.02 && pushed.x === 0
      && pushed.on === true && released.on === false && released.y === 0;
    dbgEl.dataset.sticktest =
      `推满=${pushed.x.toFixed(2)},${pushed.y.toFixed(2)} 松手=${released.x},${released.y} `
      + (ok ? 'PASS' : 'FAIL');
  }
}

btnConnect.addEventListener('click', async () => {
  btnConnect.disabled = true;
  connectState = 'connecting';
  paintConnectBtn();
  try {
    if (knownDevice) await input.reconnectKnown();
    else await input.connect();
    connectState = 'connected';
    paintConnectBtn();
    btnConnect.hidden = true;        // 连上就直接进游戏，按钮不用再露脸
    connLog('手柄已连接');
    resumeAudio();
    startBgm();
    if (paused && !state.won) resumeRun();
    else startRun();
  } catch (e) {
    console.warn(e);
    connLog(`✗ ${e.name || 'Error'}: ${e.message || e}`);
    btnConnect.disabled = false;
    connectState = 'idle';
    paintConnectBtn();
    toast(e.message || '连接失败');
  }
});


/* ---------------------------------------------------------------- 帽子收藏面板 */
const hatOverlay = document.getElementById('hatOverlay');
const hatGrid = document.getElementById('hatGrid');
const hatCount = document.getElementById('hatCount');
let hatThumbs = null;

/** 50 顶帽子各渲一张透明底缩略图（第一次打开面板时生成，约 300ms） */
function buildHatThumbs() {
  if (hatThumbs) return hatThumbs;
  const size = 128;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setSize(size, size, false);
  r.setPixelRatio(1);
  r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xdcecff, 0x35455c, 2.4));
  const d1 = new THREE.DirectionalLight(0xffffff, 2.2);
  d1.position.set(2.2, 3.4, 3);
  sc.add(d1);
  const d2 = new THREE.DirectionalLight(0x9fc4ff, 1.1);
  d2.position.set(-2.6, 1.4, -1.8);
  sc.add(d2);
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  cam.position.set(0, 0.95, 3.1);
  cam.lookAt(0, 0.52, 0);

  hatThumbs = HATS.map((_, i) => {
    const h = createHat(i);
    sc.add(h);
    r.render(sc, cam);
    const url = r.domElement.toDataURL('image/png');
    sc.remove(h);
    disposeHat(h);
    return url;
  });
  r.dispose();
  return hatThumbs;
}

function paintHatGrid() {
  const thumbs = buildHatThumbs();
  hatGrid.innerHTML = '';
  hatCount.textContent = String(ownedHats.size);
  for (let i = 0; i < HAT_COUNT; i++) {
    const owned = ownedHats.has(i);
    const cell = document.createElement('div');
    cell.className = 'hatCell' + (owned ? '' : ' locked') + (i === currentHat ? ' equipped' : '');
    const img = document.createElement('img');
    img.src = thumbs[i];
    img.alt = owned ? hatName(i) : t('hat.altLocked');
    cell.appendChild(img);
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.textContent = owned ? hatName(i) : t('hat.locked');
    cell.appendChild(nm);
    if (owned) {
      cell.addEventListener('click', () => {
        applyHat(i, true, false);
        paintHatGrid();
        toast(t('toast.wearHat', { name: hatName(i) }));
      });
    }
    hatGrid.appendChild(cell);
  }
}

function openHatPanel() {
  paintHatGrid();
  hatOverlay.classList.remove('hidden');
}
function closeHatPanel() {
  hatOverlay.classList.add('hidden');
}
document.getElementById('btnHats').addEventListener('click', openHatPanel);
document.getElementById('btnHatClose').addEventListener('click', closeHatPanel);
hatOverlay.addEventListener('click', (e) => { if (e.target === hatOverlay) closeHatPanel(); });

document.getElementById('btnMenu').addEventListener('click', openMenu);
btnRestart.addEventListener('click', () => {
  paused = false;
  startRun();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.running) openMenu();
});

const btnMusic = document.getElementById('btnMusic');
function paintMusic() {
  btnMusic.classList.toggle('off', !musicOn());
  btnMusic.textContent = musicOn() ? t('hud.music') : t('hud.musicOff');
}
paintMusic();
btnMusic.addEventListener('click', () => {
  toggleMusic();
  paintMusic();
  toast(musicOn() ? t('toast.musicOn') : t('toast.musicOff'));
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMusic(); paintMusic(); }
  if (k === 'h') {
    const list = [...ownedHats].sort((a, b) => a - b);
    if (list.length) {
      const at = list.indexOf(currentHat);
      const next = list[(at + 1) % list.length];
      applyHat(next, true);
      toast(t('toast.nextHat', { name: hatName(next) }));
    }
  }
});

/* ---------------------------------------------------------------- 语言切换 */
const btnLang = document.getElementById('btnLang');
const btnLangStart = document.getElementById('btnLangStart');
for (const el of [btnLang, btnLangStart]) {
  if (!el) continue;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleLang();
  });
}

// 切语言后把不在 DOM 模板里的动态文案全部重画一遍
onLangChange(() => {
  paintConnectBtn();
  paintStartBtn();
  paintBtLabel(input.mode === 'none' ? 'off' : 'on');
  paintGoal(Math.min(state.radius / GOAL_R, 1));
  paintHatHud();
  paintMusic();
  if (!hatOverlay.classList.contains('hidden')) paintHatGrid();
  if (!winOverlay.classList.contains('hidden')) {
    paintWishChips();
    btnWishSave.textContent = btnWishSave.classList.contains('done') ? t('wish.saved') : t('wish.save');
    if (!wishNameEdited) wishName.value = randomName();
  }
});

applyLang();   // 首屏按存储的语言刷一遍（默认中文）

// 回中按钮已去掉：进游戏/继续时自动回中，键盘 C 仍可手动回中

/* ---------------------------------------------------------------- 2027 愿望 */
const WISH_KEY = 'snow.wish2027';
const NAME_ADJ_ZH = ['雪地', '冰原', '月光', '极光', '松果', '银铃', '星星', '暖炉', '小雪', '北极',
  '雪橇', '姜饼', '热可可', '铃铛', '雪花', '冬夜', '驯鹿', '流星', '棉花', '冰糖'];
const NAME_NOUN_ZH = ['小胖', '团子', '球球', '阿滚', '队长', '勇士', '旅人', '小熊', '小鹿', '雪宝',
  '小旋风', '探险家', '梦想家', '守夜人', '小可爱', '大力士', '小不点', '旅行家', '冠军', '小太阳'];
const NAME_ADJ_EN = ['Snowy', 'Frosty', 'Moonlit', 'Aurora', 'Pinecone', 'Silver', 'Starry', 'Cozy', 'Little', 'Arctic',
  'Sleigh', 'Ginger', 'Cocoa', 'Jingle', 'Flaky', 'Midwinter', 'Reindeer', 'Shooting', 'Cotton', 'Icy'];
const NAME_NOUN_EN = ['Dumpling', 'Snowball', 'Buddy', 'Roller', 'Captain', 'Hero', 'Wanderer', 'Bear', 'Fawn', 'Snowy',
  'Whirl', 'Explorer', 'Dreamer', 'Watchman', 'Cutie', 'Strongman', 'Tiny', 'Traveler', 'Champ', 'Sunny'];

const wishAvatar = document.getElementById('wishAvatar');
const wishName = document.getElementById('wishName');
const wishText = document.getElementById('wishText');
const wishChips = document.getElementById('wishChips');
const wishCount = document.getElementById('wishCount');
const btnWishReroll = document.getElementById('btnWishReroll');
const btnWishSave = document.getElementById('btnWishSave');

let wishSeed = (Math.random() * 1e9) | 0;
let wishNameEdited = false;
let customAvatar = null;       // 用户自己传的头像（dataURL）；null 表示用 seed 生成的像素图

/** 本地图片 → 96×96 居中方图 JPEG，够小又能存库 */
function fileToAvatar(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 96;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      const m = Math.min(img.width, img.height);
      g.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

// 愿望墙接口（同机房后端，跨子域；失败就静默降级成本地弹幕）
const WISH_API = 'https://sdgoods.ai/api/wishes';
const avatarCache = new Map();

function avatarFor(seed) {
  const k = Number(seed) || 0;
  if (!avatarCache.has(k)) avatarCache.set(k, makeAvatar(k));
  return avatarCache.get(k);
}

/** 拉全体玩家的愿望，喂给弹幕池 */
async function loadWishes() {
  try {
    const res = await fetch(`${WISH_API}?limit=60`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const items = (data.wishes || [])
      .filter((w) => w && w.wish)
      .map((w) => ({ name: w.name, wish: w.wish, avatar: w.avatar || avatarFor(w.seed) }))
      // ⚠️ 后端 `/api/wishes` 是「按 createdAt desc 查完再 reverse」⇒ 返回的是**旧→新**。
      // 弹幕要「最新的先飘」，所以在客户端翻回新→旧（改后端顺序时这里要一起删）。
      .reverse();
    if (items.length) dbgEl.dataset.wishfirst = `${items[0].name}|${items[0].wish.slice(0, 12)}`;
    danmaku.push(items);
    items.forEach(rememberWish);                   // 同时进「撞出愿望」的池子
    dbgEl.dataset.wishes = String(items.length);   // 诊断：云端拉到几条
  } catch (e) {
    dbgEl.dataset.wishes = 'fail';                 // 离线 / 后端没起：只飘本机的
  }
}

/* ------------------------------------------------ 撞碎物件「撞出」愿望气泡
 *
 * 撞碎东西除了随机掉帽子，还会随机把某个玩家写下的 2027 愿望「撞出来」：
 * 一个有头像的小气泡从帽子顶上弹出来（scale .16 → 微过冲 → 1，配一圈扩散光环），
 * 停在帽子上方约 2.5s 再淡出。位置每帧按帽子在世界里的投影点更新 —— 所以球在滚，
 * 气泡是「挂在帽子上」跟着走的，松手停下它也不会飘走。
 */
const wishPopEl = document.getElementById('wishPop');
const wishPopBubble = wishPopEl ? wishPopEl.querySelector('.wpBubble') : null;
const wishPopAva = document.getElementById('wpAva');
const wishPopName = document.getElementById('wpName');
const wishPopText = document.getElementById('wpText');
const wishPool = [];            // { name, avatar, wish }，来源与弹幕同一条链路
let wishPopFreeAt = 0;          // 冷却：连续撞碎不刷屏
let wishPopUntil = 0;           // > 0 表示正在显示（顺便当"是否跟随"的开关）
let wishPopW = 0;
let wishPopH = 0;
let wishPopOutTimer = 0;
const _wpv = new THREE.Vector3();

function rememberWish(it) {
  if (!it || !it.wish) return;
  const key = `${it.name}|${it.wish}`;
  if (wishPool.some((w) => `${w.name}|${w.wish}` === key)) return;
  wishPool.push(it);
  if (wishPool.length > 200) wishPool.shift();     // 只留最近 200 条，别一直涨
}

/** 池子空（离线 / 还没人写过）时用内置 10 条预设 + 随机名字兜底，别让功能看起来是坏的 */
function fallbackWish() {
  const k = 1 + ((Math.random() * 10) | 0);
  const wish = t(`wish.p${k}`);
  if (!wish || wish === `wish.p${k}`) return null;
  const zh = getLang() !== 'en';
  const A = zh ? NAME_ADJ_ZH : NAME_ADJ_EN;
  const N = zh ? NAME_NOUN_ZH : NAME_NOUN_EN;
  const seed = (Math.random() * 1e9) | 0;
  return {
    name: A[(Math.random() * A.length) | 0] + N[(Math.random() * N.length) | 0],
    wish,
    avatar: avatarFor(seed),
  };
}

function pickWishForPop() {
  if (wishPool.length) return wishPool[(Math.random() * wishPool.length) | 0];
  return fallbackWish();
}

function hideWishPop() {
  if (!wishPopEl) return;
  wishPopUntil = 0;
  clearTimeout(wishPopOutTimer);
  wishPopEl.style.visibility = 'hidden';
  if (wishPopBubble) wishPopBubble.classList.remove('in', 'out');
}

/** 撞碎物件时调用：概率 + 冷却双闸，避免每撞一棵树都弹 */
function popWishBubble(force = false) {
  if (!wishPopEl || !wishPopBubble) return;
  const now = performance.now();
  if (!force && now < wishPopFreeAt) return;
  if (!force && Math.random() > 0.55) return;
  const it = pickWishForPop();
  if (!it) return;
  wishPopFreeAt = now + 3200;

  wishPopAva.src = it.avatar || avatarFor(1);
  wishPopName.textContent = it.name || '';
  wishPopText.textContent = it.wish || '';

  // 重放入场动画（先摘类 + 强制 reflow，否则第二次撞出来不会再弹）
  wishPopBubble.classList.remove('in', 'out');
  void wishPopBubble.offsetWidth;
  wishPopBubble.classList.add('in');
  wishPopW = wishPopBubble.offsetWidth;
  wishPopH = wishPopBubble.offsetHeight;
  wishPopEl.style.visibility = 'visible';
  wishPopUntil = now + 2600;
  updateWishPopPos();

  clearTimeout(wishPopOutTimer);
  wishPopOutTimer = setTimeout(() => {
    wishPopUntil = 0;                              // 停止跟随，让它原地淡出
    wishPopBubble.classList.remove('in');
    wishPopBubble.classList.add('out');
    wishPopOutTimer = setTimeout(() => {
      wishPopEl.style.visibility = 'hidden';
    }, 460);
  }, 2500);
}

/** 每帧把气泡钉在「帽子顶上」：hatHolder 的世界坐标 → 屏幕像素，再夹在屏幕内 */
function updateWishPopPos() {
  if (!wishPopUntil) return;
  if (!state.running) { hideWishPop(); return; }
  const hSc = hatHolder.scale.x || 1;
  _wpv.set(
    hatHolder.position.x,
    hatHolder.position.y + hSc * 0.78,
    hatHolder.position.z,
  ).project(camera);
  if (_wpv.z > 1) { hideWishPop(); return; }       // 跑到相机背后（理论上不会）
  const w = window.innerWidth;
  const h = window.innerHeight;
  // 帽子越高气泡抬得越高（小球时约 24px，大球时约 36px），别贴着帽尖
  const gap = 12 + hSc * 12;
  let x = (_wpv.x * 0.5 + 0.5) * w - wishPopW / 2;
  let y = (-_wpv.y * 0.5 + 0.5) * h - wishPopH - gap;
  x = Math.min(Math.max(10, x), Math.max(10, w - wishPopW - 10));
  y = Math.min(Math.max(70, y), Math.max(70, h - wishPopH - 10));
  wishPopEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
}


/** 保存愿望时同步到云端（失败不影响本地保存） */
async function postWish(payload) {
  try {
    await fetch(WISH_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: payload.name,
        wish: payload.wish,
        seed: payload.seed,
        avatar: payload.avatar,
      }),
    });
  } catch { /* 网络问题就只留本地 */ }
}

/** 5×5 左右对称的像素头像（纯 canvas 生成，不需要任何图片资源） */
function makeAvatar(seed) {
  const S = 96;
  const N = 5;
  const cell = S / N;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let t = seed >>> 0;
  const rnd = () => {
    t = (Math.imul(t ^ (t >>> 15), 2246822519) + 1013904223) >>> 0;
    return t / 4294967296;
  };
  g.fillStyle = `hsl(${rnd() * 360 | 0} 42% 16%)`;
  g.fillRect(0, 0, S, S);
  const hue = rnd() * 360 | 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < 3; x++) {
      if (rnd() < 0.52) {
        const h = (hue + y * 26 + x * 12) % 360;
        g.fillStyle = `hsl(${h} 68% ${56 + ((rnd() * 14) | 0)}%)`;
        g.fillRect(x * cell, y * cell, cell, cell);
        g.fillRect((N - 1 - x) * cell, y * cell, cell, cell);
      }
    }
  }
  return c.toDataURL();
}

function randomName() {
  const en = getLang() === 'en';
  const adj = en ? NAME_ADJ_EN : NAME_ADJ_ZH;
  const noun = en ? NAME_NOUN_EN : NAME_NOUN_ZH;
  const a = adj[Math.floor(Math.random() * adj.length)];
  const n = noun[Math.floor(Math.random() * noun.length)];
  return en ? `${a} ${n}` : `${a}${n}`;
}

function wishLines() {
  const out = [];
  for (let i = 1; i <= 10; i++) out.push(t(`wish.p${i}`));
  return out;
}

function paintWishChips() {
  wishChips.innerHTML = '';
  for (const line of wishLines()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wishChip';
    b.textContent = line;
    b.addEventListener('click', () => {
      wishText.value = line.slice(0, 100);
      updateWishCount();
      for (const c of wishChips.children) c.classList.toggle('on', c === b);
      markWishDirty();
    });
    wishChips.appendChild(b);
  }
}

function updateWishCount() {
  wishCount.textContent = `${wishText.value.length}/100`;
}

function markWishDirty() {
  btnWishSave.classList.remove('done');
  btnWishSave.textContent = t('wish.save');
}

/** 打开结算弹窗时调用：有存档就回填，没有就随机生成头像+名字 */
function openWishForm() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(WISH_KEY) || 'null'); } catch { saved = null; }
  if (saved) {
    wishSeed = saved.seed || wishSeed;
    customAvatar = saved.custom ? saved.avatar : null;
    wishAvatar.src = saved.avatar || makeAvatar(wishSeed);
    wishName.value = saved.name || '';
    wishText.value = saved.wish || '';
    wishNameEdited = true;
  } else {
    wishAvatar.src = makeAvatar(wishSeed);
    wishName.value = randomName();
    wishText.value = '';
    wishNameEdited = false;
  }
  paintWishChips();
  updateWishCount();
  markWishDirty();
}

wishName.addEventListener('input', () => { wishNameEdited = true; });
wishText.addEventListener('input', updateWishCount);

btnWishReroll.addEventListener('click', () => {
  wishSeed = (Math.random() * 1e9) | 0;
  customAvatar = null;
  wishAvatar.src = makeAvatar(wishSeed);
  wishName.value = randomName();
  wishNameEdited = false;
  markWishDirty();
});

btnWishSave.addEventListener('click', () => {
  const data = {
    avatar: wishAvatar.src,
    custom: !!customAvatar,
    name: (wishName.value.trim() || randomName()).slice(0, 12),
    wish: wishText.value.trim().slice(0, 100),
    seed: wishSeed,
    at: Date.now(),
  };
  try { localStorage.setItem(WISH_KEY, JSON.stringify(data)); } catch { /* 隐私模式写不进去就算了 */ }
  btnWishSave.classList.add('done');
  btnWishSave.textContent = t('wish.saved');
  toast(t('wish.saved'), 1500);
  const danmuItem = { name: data.name, avatar: data.avatar, wish: data.wish };
  if (data.wish) {
    danmaku.push([danmuItem]);
    danmaku.burst(danmuItem);        // 自己刚写的，立刻飘一条
    postWish({
      name: data.name,
      wish: data.wish,
      seed: data.seed,
      avatar: customAvatar || undefined,
    });
  }
  // 只留这一个按钮：存完就回首页
  setTimeout(() => {
    winOverlay.classList.add('hidden');
    backToHome();
  }, 520);
});

// 点头像 → 选本地图片（压缩后作为自定义头像）
const wishAvatarFile = document.getElementById('wishAvatarFile');
wishAvatarFile.addEventListener('change', async () => {
  const f = wishAvatarFile.files && wishAvatarFile.files[0];
  if (!f) return;
  if (!/^image\//.test(f.type)) {
    toast(t('wish.badImage'), 1600);
    wishAvatarFile.value = '';
    return;
  }
  try {
    const url = await fileToAvatar(f);
    customAvatar = url;
    wishAvatar.src = url;
    markWishDirty();
  } catch {
    toast(t('wish.badImage'), 1600);
  }
  wishAvatarFile.value = '';
});

// 启动时把本地存过的愿望放进弹幕池，并开始循环飘（云端列表由 loadWishes 再 merge）
try {
  const mine = JSON.parse(localStorage.getItem(WISH_KEY) || 'null');
  if (mine && mine.wish) {
    danmaku.push([{ name: mine.name, avatar: mine.avatar, wish: mine.wish }]);
    rememberWish({ name: mine.name, avatar: mine.avatar, wish: mine.wish });
  }
} catch { /* 存档坏了就当没有 */ }
danmaku.start();
loadWishes();
setInterval(loadWishes, 120000);     // 后面陆续有人写，过一会儿能飘到新愿望

// 自检/截图：?danmutest 灌几条示例愿望，看弹幕样式
if (new URLSearchParams(location.search).has('danmutest')) {
  danmaku.push([
    { name: '雪地小胖', avatar: makeAvatar(11), wish: '2027，愿家人平安健康，万事顺遂。' },
    { name: '极光旅人', avatar: makeAvatar(22), wish: '2027，想去一次真正的雪国看极光。' },
    { name: '热可可', avatar: makeAvatar(33), wish: '2027，把喜欢的事做得更久一点。' },
    { name: '银铃队长', avatar: makeAvatar(44), wish: '2027，愿所有努力都有回响。' },
  ]);
}

// 自检/截图：?wishtest 每 1.6s 强制从帽子上弹一条愿望（绕过概率与冷却）
if (new URLSearchParams(location.search).has('wishtest')) {
  setInterval(() => popWishBubble(true), 1600);
}

function resetGame() {
  state.won = false;
  state.radius = START_R;
  state.drawR = START_R;
  state.pos.set(SPAWN.x, 0, SPAWN.z);
  state.vel.set(0, 0, 0);
  state.score = 0;
  state.time = 0;
  state.finishTimer = 0;
  state.dashCd = 0;
  state.dashT = 0;
  state.smashed = 0;
  state.picked = 0;
  state.lastStampX = state.pos.x;
  state.lastStampZ = state.pos.z;
  tracks.clear();
  ball.position.copy(state.pos);
  ball.scale.setScalar(START_R);
  state.drawR = START_R;
}

/* ------------------------------------------------------------------ 尺寸 */
function grow(volume) {
  // 球越大吃得越多：小雪球只能啃表层，大雪球碾过去整片雪堆都卷走
  // 速度与体积无关后，单位时间能吃的雪堆变少 ⇒ 单次收益补一点，保持 2~3 分钟通关
  const boost = 1 + Math.pow(Math.min(state.radius / GOAL_R, 1.2), 1.6) * 0.62;
  const cur = Math.pow(state.radius, 3);
  // 单次最多长当前体积的 55%：出生时一个大雪堆是 6.4m³、球才 0.34m³，
  // 不封顶会一帧从 1.4m 直径跳到 3.8m（"滚一会突然变大"的根因）
  const add = Math.min(volume * boost, cur * 0.55);
  state.radius = Math.min(Math.cbrt(cur + add), GOAL_R * 1.28);
}

function shrink(fraction) {
  state.radius = Math.max(Math.cbrt(Math.pow(state.radius, 3) * (1 - fraction)), START_R * 0.9);
}

/* ------------------------------------------------------------------ 碰撞 */
const tmpV = new THREE.Vector3();

function handleCollisions(dt) {
  const r = state.radius;

  for (const c of world.colliders) {
    if (!c.alive) continue;
    const dx = state.pos.x - c.x;
    const dz = state.pos.z - c.z;
    const minD = r + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 > minD * minD) continue;

    const d = Math.sqrt(d2) || 0.0001;
    const nx = dx / d;
    const nz = dz / d;
    const speed = Math.hypot(state.vel.x, state.vel.z);

    if (r >= c.req) {
      world.smash(c, r);
      state.smashed++;
      maybeDropHat();
      popWishBubble();          // 顺手随机「撞出」一条别人的愿望（帽子上方弹出）
      const gain = c.kind === 'house' ? 4.5
        : c.kind === 'statue' ? 2.2
          : c.kind === 'tree' ? 0.9
            : c.kind === 'crate' ? 1.2 : 0.65;
      grow(gain);
      state.score += c.score;
      const cy = heightAt(c.x, c.z) + (c.y ? 0.4 : 0.4);
      fx.burst(c.x, cy, c.z, c.kind === 'house' ? 42 : 26, 0xdff0ff, { speed: 6, size: 0.55 });
      fx.burst(c.x, cy, c.z, 10, 0x9fd0ff, { speed: 3, size: 0.9, life: 1.5 });
      sfxSmash(Math.min(1, 0.55 + r * 0.07));
      state.shake = Math.min(0.35, 0.12 + r * 0.03);
      state.pos.x = c.x + nx * minD * 0.98;
      state.pos.z = c.z + nz * minD * 0.98;
      state.vel.multiplyScalar(0.86);
    } else {
      // 撞不动：弹开 + 掉一点雪
      state.pos.x = c.x + nx * (minD + 0.02);
      state.pos.z = c.z + nz * (minD + 0.02);
      const vn = state.vel.x * nx + state.vel.z * nz;
      if (vn < 0) {
        state.vel.x -= 1.55 * vn * nx;
        state.vel.z -= 1.55 * vn * nz;
      }
      state.vel.multiplyScalar(0.5);
      const now = performance.now();
      if (!c.lastBump || now - c.lastBump > 600) {
        c.lastBump = now;
        shrink(0.018);
      }
      fx.burst(c.x, heightAt(c.x, c.z) + 0.6, c.z, 12, 0xbfd8f5, { speed: 3.5, size: 0.4, life: 0.7 });
      sfxThud();
      state.shake = 0.22;
      if (speed > 5) toast(t('toast.tooBig'), 1200);
    }
  }

  // 冰宫
  if (!world.castle.collapsed) {
    const dx = state.pos.x - CASTLE_POS.x;
    const dz = state.pos.z - CASTLE_POS.z;
    const d = Math.hypot(dx, dz);
    const minD = r + CASTLE_HIT;
    if (d < minD) {
      if (r >= CASTLE_REQ) {
        world.collapseCastle();
        state.score += 1200;
        state.won = true;
        state.running = false;
        state.finishTimer = 0;
        HUD.goalText.textContent = t('goal.collapsed');
        HUD.goalText.style.color = '#8ff0c4';
        state.shake = 0.9;
        for (let i = 0; i < 7; i++) {
          fx.burst(CASTLE_POS.x + (Math.random() - 0.5) * 28, 4 + Math.random() * 26,
            CASTLE_POS.z + (Math.random() - 0.5) * 28, 30, 0xaee6ff,
            { speed: 13, size: 1.0, life: 2.3 });
        }
        sfxWin();
        startFireworks();
      } else {
        const nx = dx / (d || 1);
        const nz = dz / (d || 1);
        state.pos.x = CASTLE_POS.x + nx * (minD + 0.05);
        state.pos.z = CASTLE_POS.z + nz * (minD + 0.05);
        state.vel.multiplyScalar(-0.35);
        shrink(0.05);
        sfxThud();
        state.shake = 0.4;
        toast(t('toast.needGrow', { n: (GOAL_R * 2).toFixed(0) }));
      }
    }
  }

  // 拾雪
  const pickR = 0.75;
  for (const p of world.pickups) {
    if (!p.alive) continue;
    const dx = state.pos.x - p.x;
    const dz = state.pos.z - p.z;
    const reach = r + p.r * pickR + 0.55;
    if (dx * dx + dz * dz < reach * reach) {
      world.consumePickup(p);
      grow(p.gain);
      state.score += p.big ? 30 : 8;
      state.picked++;
      fx.burst(p.x, heightAt(p.x, p.z) + 0.5, p.z, p.big ? 22 : 10, 0xffffff,
        { speed: 3.2, size: 0.4, life: 0.8, up: 2 });
      state.radius += 0.0015; // 一点点即时反馈
      sfxPickup();
    }
  }
}

function simulate(dt) {

    const v = input.vector;
    if (AUTO) {
      // 截图/自测用：贪心追最近的雪堆，能顺带撞到路上的道具
      let best = null;
      let bestD = Infinity;
      for (const p of world.pickups) {
        if (!p.alive) continue;
        const dx = p.x - state.pos.x;
        const dz = p.z - state.pos.z;
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = p; }
      }
      const goCastle = state.radius >= CASTLE_REQ - 0.05;
      if (goCastle) {
        const dx = CASTLE_POS.x - state.pos.x;
        const dz = CASTLE_POS.z - state.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        v.x = dx / d; v.y = -dz / d;
      } else if (best) {
        const d = Math.sqrt(bestD) || 1;
        v.x = (best.x - state.pos.x) / d;
        v.y = -(best.z - state.pos.z) / d;
      } else { v.x = 0; v.y = 1; }

      // 脱困：被大树/房子顶住时侧向绕一下（真人会绕，自动测试也得会，
      // 否则贪心直线会一直撞同一棵高树，看起来像"卡死"）
      const spdNow = Math.hypot(state.vel.x, state.vel.z);
      if (spdNow < 1.2) state.stuckAcc = (state.stuckAcc || 0) + dt;
      else state.stuckAcc = 0;
      if (state.stuckAcc > 0.55) {
        state.stuckT = 0.9;
        state.stuckDir = Math.random() < 0.5 ? -1 : 1;
        state.stuckAcc = 0;
      }
      if (state.stuckT > 0) {
        state.stuckT -= dt;
        const a = state.stuckDir * Math.PI / 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const nx = v.x * ca - v.y * sa;
        const ny = v.x * sa + v.y * ca;
        v.x = nx;
        v.y = ny;
      }
    }
    const mag = Math.hypot(v.x, v.y);
    const tiltMag = Math.min(mag, 1);       // 手柄倾斜幅度（键盘恒为 1）
    // 加速度与体积无关（原来 30+2.6r，球越大起步越猛、越难控）
    const accel = SPEED_ACCEL * tiltMag;

    if (mag > 0.001) {
      state.vel.x += (v.x / (mag || 1)) * accel * dt;
      state.vel.z += (-v.y / (mag || 1)) * accel * dt;
    }

    let sp = Math.hypot(state.vel.x, state.vel.z);

    // 冲刺（空格 / 晃一下设备 / 点屏幕正面）
    state.dashCd = Math.max(0, state.dashCd - dt);
    state.dashT = Math.max(0, state.dashT - dt);
    const dashSrc = input.consumeDash();
    if (dashSrc && state.dashCd <= 0) {
      let dx = 0;
      let dz = 0;
      if (sp > 0.4) {                     // 已经在滚：沿当前速度方向加速
        dx = state.vel.x / sp;
        dz = state.vel.z / sp;
      } else if (mag > 0.05) {            // 还没动起来：朝倾斜方向弹出去
        dx = v.x / mag;
        dz = -v.y / mag;
      }
      if (dx !== 0 || dz !== 0) {
        const boost = dashSrc === 'shake' ? 26.0 : 22.0;
        state.vel.x += dx * boost;
        state.vel.z += dz * boost;
        // 冲刺窗口：这段时间限速放宽、阻力几乎为零，才能真的"滑出去一段"
        state.dashT = 0.85;
        state.dashCd = dashSrc === 'shake' ? 1.0 : 1.5;
        sp = Math.hypot(state.vel.x, state.vel.z);
        fx.burst(state.pos.x, heightAt(state.pos.x, state.pos.z) + 0.3, state.pos.z, 22, 0xeaf5ff,
          { speed: 5, size: 0.55, life: 0.75 });
      }
    }

    // 阻力：低速摩擦大，高速小；冲刺窗口内几乎不减速
    const dashOpen = state.dashT > 0;
    const dragRate = dashOpen ? 0.18 : (0.9 + (sp < 1 ? 2.6 : 0.55));
    const drag = 1 - Math.exp(-dragRate * dt);
    state.vel.x *= 1 - drag;
    state.vel.z *= 1 - drag;

    // 倾斜越大滚得越快：小角度只能慢慢挪（0.42×），压满倾向才跑到满速；
    // 冲刺窗口内不受倾斜幅度限制（冲刺是"弹出去"，不是持续操控）
    const tiltK = dashOpen ? 1 : 0.42 + 0.58 * tiltMag;
    const maxSpeed = SPEED_MAX * tiltK;
    const cap = maxSpeed * (dashOpen ? 2.0 : 1);
    sp = Math.hypot(state.vel.x, state.vel.z);
    if (sp > cap) {
      state.vel.x *= cap / sp;
      state.vel.z *= cap / sp;
    }

    state.pos.x += state.vel.x * dt;
    state.pos.z += state.vel.z * dt;

    // 雪地痕迹：按走过的距离压印（不是按时间，速度慢也不会糊成一团）
    const dxStamp = state.pos.x - state.lastStampX;
    const dzStamp = state.pos.z - state.lastStampZ;
    const movedStamp = Math.hypot(dxStamp, dzStamp);
    const stepStamp = Math.max(0.26, state.radius * 0.22);
    if (movedStamp > stepStamp && sp > 0.6) {
      state.lastStampX = state.pos.x;
      state.lastStampZ = state.pos.z;
      tracks.stamp(
        state.pos.x, heightAt(state.pos.x, state.pos.z), state.pos.z,
        Math.atan2(state.vel.x, state.vel.z),
        state.radius * 1.0, state.radius * 1.0,
      );
    }

    // 场地边界
    const dist = Math.hypot(state.pos.x, state.pos.z);
    if (dist > FIELD_R) {
      const k = FIELD_R / dist;
      state.pos.x *= k;
      state.pos.z *= k;
      state.vel.multiplyScalar(-0.35);
      // 外面是海：给一句提示，别让玩家以为"空气墙"是 bug
      if (state.time - (state.seaHintAt ?? -99) > 5) {
        state.seaHintAt = state.time;
        toast(t('toast.sea'), 1400);
      }
    }

    handleCollisions(dt);

    // 滚动：按速度与半径转，肉眼能看出在滚
    const speed = Math.hypot(state.vel.x, state.vel.z);
    if (speed > 0.02) {
      tmpV.set(state.vel.z, 0, -state.vel.x).normalize();
      ball.rotateOnWorldAxis(tmpV, (speed * dt) / Math.max(state.radius, 0.3));
    }

    // 贴地
    const gh = heightAt(state.pos.x, state.pos.z);
    // 显示半径追逻辑半径（~0.1s）：吃雪堆是瞬时的，视觉上要"长大"而不是"弹大"
    state.drawR += (state.radius - state.drawR) * (1 - Math.exp(-16 * dt));
    state.pos.y = gh + state.drawR;          // 球心/球顶/阴影都按视觉半径，免得悬空
    ball.position.copy(state.pos);
    ball.scale.setScalar(state.drawR);

    // 帽子：正上方悬浮 + 上下轻微起伏 + 慢慢自转；换帽时弹一下
    hatPop = Math.min(1, hatPop + dt * 3.4);
    const popK = 1 + Math.sin(hatPop * Math.PI) * 0.22;      // 0→1 之间鼓一下
    const hs = Math.max(0.8, Math.min(2.4, state.drawR * 0.6)) * (0.35 + 0.65 * hatPop) * popK;
    hatHolder.scale.setScalar(hs);
    hatHolder.position.set(
      state.pos.x,
      state.pos.y + state.drawR + 0.16 * hs + Math.sin(elapsed * 1.9) * 0.08 * hs,
      state.pos.z,
    );
    hatHolder.rotation.y = elapsed * 0.55;


    // 滚动时的雪雾
    state.trailTimer -= dt;
    if (speed > 3 && state.trailTimer <= 0) {
      state.trailTimer = 0.06;
      fx.burst(state.pos.x - state.vel.x * 0.06, gh + 0.15, state.pos.z - state.vel.z * 0.06,
        2, 0xe6f3ff, { speed: 1.6, size: 0.55, life: 0.55, up: 1.2 });
    }

    // 被动积雪：滚过的路也算数（很慢）
    grow(speed * dt * 0.012);
}

/* ------------------------------------------------------------------ 主循环 */
const clock = new THREE.Clock();
let elapsed = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  input.update(dt);

  if (state.running) {
    state.time += dt;
    simulate(dt);

  } else if (!state.won) {
    // 未开始：镜头慢慢绕着雪球转，当封面
    const a = elapsed * 0.1;
    camera.position.set(state.pos.x + Math.sin(a) * 13, 5.2, state.pos.z + Math.cos(a) * 13);
    camera.lookAt(state.pos.x, 1.2, state.pos.z - 8);
  } else {
    state.finishTimer += dt;
    // 烟花放完（字形聚好、开始停留）后再等 1.0s 就弹愿望窗 —— 别让玩家盯着空天空干等。
    // 淡出那 1.15s 不算进等待：那会儿字已经在化开了，弹窗盖上去反而更利落。
    if (state.finishTimer > textFw.holdEnd + WIN_MODAL_GAP && winOverlay.classList.contains('hidden')) {
      document.getElementById('winSize').textContent = (state.radius * 2).toFixed(1) + 'm';
      document.getElementById('winScore').textContent = Math.round(state.score);
      document.getElementById('winTime').textContent = state.time.toFixed(1) + 's';
      dbgEl.dataset.winopen = state.finishTimer.toFixed(2);   // 自检：弹窗时刻（秒）
      openWishForm();
      winOverlay.classList.remove('hidden');
    }
  }

  // 相机跟随（固定朝向：屏幕上的"上"永远是冰宫方向，倾斜最好理解）
  if (state.running || state.won) {
    // 雪球能长到 15m 直径，镜头得跟着往后退一点，否则最后整屏被球占满
    let dist;
    if (state.won) {
      // 胜利：把 "Merry Christmas" 整幅收进画面。
      // 文字是 56m 宽、约 22m 高的点阵，画在 (CASTLE_POS.x, 44, CASTLE_POS.z+20)，
      // 按当前 FOV 反算需要的距离（留 30% 边距），再直视文字中心 —— 只后退不对准照样会切边。
      const tw = 56, th = 22, margin = 1.3;
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(camera.aspect, 0.55));
      const needV = (th * 0.5 * margin) / Math.tan(vFov / 2);
      const needH = (tw * 0.5 * margin) / Math.tan(hFov / 2);
      dist = Math.max(52, needV, needH);
      const targetX = CASTLE_POS.x;
      const targetY = 46;
      const targetZ = CASTLE_POS.z + 20 + dist;
      const k2 = 1 - Math.exp(-3.4 * dt);     // 慢一点，升空这 1.3s 里刚好退到位
      camera.position.x += (targetX - camera.position.x) * k2;
      camera.position.y += (targetY - camera.position.y) * k2;
      camera.position.z += (targetZ - camera.position.z) * k2;
    } else {
      dist = 9.2 + state.radius * 2.9;
      const targetX = state.pos.x + state.vel.x * 0.16;
      const targetZ = state.pos.z + dist + state.vel.z * 0.16;
      const k = 1 - Math.exp(-5.2 * dt);
      camera.position.x += (targetX - camera.position.x) * k;
      camera.position.y += (state.pos.y + 3.8 + state.radius * 1.55 - camera.position.y) * k;
      camera.position.z += (targetZ - camera.position.z) * k;
    }

    if (state.shake > 0.001) {
      state.shake *= Math.exp(-7 * dt);
      camera.position.x += (Math.random() - 0.5) * state.shake;
      camera.position.y += (Math.random() - 0.5) * state.shake;
    }
    if (state.won) {
      camera.lookAt(CASTLE_POS.x, 44, CASTLE_POS.z + 20);
    } else {
      camera.lookAt(state.pos.x, state.pos.y + state.radius * 0.9, state.pos.z - 5 - state.radius);
    }
  }

  mmTimer += dt;
  if (mmTimer > 0.1) {
    mmTimer = 0;
    minimap.draw(state, world);
  }
  updateWishPopPos();           // 愿望气泡钉在帽子顶上（球在动，它跟着动）
  world.update(dt, elapsed, state.pos);
  updateRockets(dt);
  textFw.update(dt);
  fx.update(dt);

  // HUD（只在数字变化时写 DOM）
  const dia = (state.radius * 2).toFixed(1);
  if (HUD.size.textContent !== dia) HUD.size.textContent = dia;
  const sc = String(Math.round(state.score));
  if (HUD.score.textContent !== sc) HUD.score.textContent = sc;
  const prog = Math.min(state.radius / GOAL_R, 1);
  const pct = (prog * 100).toFixed(0) + '%';
  if (HUD.fill.style.width !== pct) HUD.fill.style.width = pct;
  paintGoal(prog);

  if (!GTEST && !dbgEl.dataset.shaketest && !dbgEl.dataset.dashtest && !dbgEl.dataset.maptest) dbgEl.textContent = `r=${state.radius.toFixed(2)} score=${Math.round(state.score)} smashed=${state.smashed} picked=${state.picked} won=${state.won} t=${state.time.toFixed(1)} pos=${state.pos.x.toFixed(1)},${state.pos.z.toFixed(1)}`;

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

resetGame();
if (BIG) { state.radius = 5.4; state.drawR = 5.4; ball.scale.setScalar(state.radius); }

// 自检：?reqtest 列出出生点 14m 内的可撞物件，判据＝开局半径 START_R 时就能撞碎的件数
if (new URLSearchParams(location.search).has('reqtest')) {
  const near = world.colliders
    .filter((c) => c.alive && Math.hypot(c.x - SPAWN.x, c.z - SPAWN.z) < 14)
    .map((c) => ({ k: c.kind, d: Math.hypot(c.x - SPAWN.x, c.z - SPAWN.z), req: c.req }))
    .sort((a, b) => a.d - b.d);
  const ok = near.filter((c) => c.req <= START_R + 1e-6).length;
  dbgEl.dataset.reqtest = near.map((c) => `${c.k}@${c.d.toFixed(1)}m(need ${c.req.toFixed(2)})`).join(' | ');
  dbgEl.dataset.reqok = `${ok}/${near.length}`;
}
input.onStatus(input.status);
if (new URLSearchParams(location.search).has('autostart')) {
  startOverlay.classList.add('hidden');
  state.running = true;
  startBgm();
}
const GTEST = new URLSearchParams(location.search).has('gtest');
if (GTEST) {
  // 判据：用真机实测的握姿 g0=(-0.92, 0.08, 0.38) 灌入合成重力，检查四向输出的符号
  const g0 = [-0.92, 0.08, 0.38];
  const f = [g0[2], 0, -g0[0]];
  const fn = Math.hypot(f[0], f[2]);
  input.mode = 'ble';
  input.g0 = g0;
  input.fAxis = [f[0] / fn, 0, f[2] / fn];
  input._zeroCollecting = false;
  const probe = (name, g, expect) => {
    input.feedGravity(g[0] * 1000, g[1] * 1000, g[2] * 1000, 0, 0);
    const ok = expect(input.targetX, input.targetY);
    return `${name}: x=${input.targetX.toFixed(2)} y=${input.targetY.toFixed(2)} ${ok ? 'PASS' : 'FAIL'}`;
  };
  const out = [
    probe('neutral ', g0, (x, y) => Math.abs(x) < 0.02 && Math.abs(y) < 0.02),
    probe('向右倾  ', [-0.92, -0.25, 0.38], (x) => x > 0.3),
    probe('向左倾  ', [-0.92, 0.42, 0.38], (x) => x < -0.3),
    probe('forward ', [-0.5, 0.08, 0.85], (x, y) => y > 0.5 && Math.abs(x) < 0.1),
    probe('backward', [-0.99, 0.08, 0.13], (x, y) => y < -0.5 && Math.abs(x) < 0.1),
  ];
  dbgEl.textContent = out.join(' | ');
  dbgEl.dataset.gtest = out.join(' | ');
}

if (new URLSearchParams(location.search).has('shaketest')) {
  // 全同步：不依赖定时器，headless 里必定跑完
  const out = [];
  input.mode = 'ble';
  input.g0 = [-0.92, 0.08, 0.38];
  input.fAxis = [0.38, 0, 0.92];
  input._zeroCollecting = false;
  input._magLp = null;
  input._shakeArmed = true;
  input._lastShake = -1e6;      // 页面加载后 450ms 内 performance.now() 太小，会误判成"冷却中"
  input.dashRequest = false;
  const feed = (ax, ay, az) => input.feedGravity(ax, ay, az, 0, 0);
  const shake = (n) => {
    for (let i = 0; i < n; i++) {
      const m = i % 2 ? 1600 : 700;
      feed(-0.92 * m, 0.08 * m, 0.38 * m);
    }
  };

  // 阴控：纯倾斜（模长恒 1g、方向转一圈）⇒ 不能触发冲刺
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const ax = -0.92 + Math.sin(t) * 0.35;
    const ay = 0.08 + Math.cos(t) * 0.35;
    const az = Math.sqrt(Math.max(0.05, 1 - ax * ax - ay * ay));
    feed(ax * 1000, ay * 1000, az * 1000);
  }
  out.push('倾斜不触发=' + (input.consumeDash() === false ? 'PASS' : 'FAIL'));

  shake(10);
  out.push('晃动触发=' + (input.consumeDash() === 'shake' ? 'PASS' : 'FAIL'));

  shake(10);                                  // 冷却期内再晃
  out.push('冷却不连发=' + (input.consumeDash() === false ? 'PASS' : 'FAIL'));

  input._lastShake -= 1000;                   // 手动把冷却推过去
  input._shakeArmed = true;
  shake(10);
  out.push('冷却后可再冲=' + (input.consumeDash() === 'shake' ? 'PASS' : 'FAIL'));

  const txt = out.join(' | ');
  dbgEl.dataset.shaketest = txt;
  dbgEl.textContent = txt;
}

if (new URLSearchParams(location.search).has('maptest')) {
  const housesOf = (w) => w.colliders.filter((c) => c.kind === 'house').map((c) => `${c.x.toFixed(1)},${c.z.toFixed(1)}`).join(' | ');
  const a = housesOf(world);
  state.started = true;
  startRun();
  const b = housesOf(world);
  const housesA = a.split(' | ').length;
  const txt = `旧地图 ${housesA} 栋 / 新地图 ${b.split(' | ').length} 栋 / 布局${a !== b ? '不同 PASS' : '相同 FAIL'}`;
  dbgEl.dataset.maptest = txt;
  dbgEl.textContent = txt;
}

if (new URLSearchParams(location.search).has('dashtest')) {
  // 判据：同样初速下，冲刺组 vs 不冲刺组，滑行距离必须明显更远
  const run = (withDash) => {
    world.colliders.length = 0;          // 排除撞树干扰
    world.pickups.length = 0;
    resetGame();
    state.running = true;
    state.radius = 2.0;
    state.pos.set(0, heightAt(0, 40), 40);
    state.vel.set(0, 0, -8);
    input.dashRequest = withDash ? 'shake' : false;
    const x0 = state.pos.x;
    const z0 = state.pos.z;
    for (let i = 0; i < 150; i++) simulate(1 / 60);
    return Math.hypot(state.pos.x - x0, state.pos.z - z0);
  };
  const plain = run(false);
  const dash = run(true);
  const txt = `无冲刺=${plain.toFixed(1)}m 冲刺=${dash.toFixed(1)}m 倍数=${(dash / plain).toFixed(2)} `
    + (dash > plain * 1.6 ? 'PASS' : 'FAIL');
  dbgEl.dataset.dashtest = txt;
  dbgEl.textContent = txt;
}

if (new URLSearchParams(location.search).has('hatpanel')) {
  startOverlay.classList.add('hidden');
  openHatPanel();
}

// 自检/截图：站在岛北岸看海
if (new URLSearchParams(location.search).has('coast')) {
  startOverlay.classList.add('hidden');
  startOverlay.style.display = 'none';
  state.pos.set(0, heightAt(0, -176) + 3, -176);
  state.radius = 3;
  state.drawR = 3;
  ball.scale.setScalar(3);
  state.running = true;
  camera.position.set(0, 13, -176 + 17.9);
}

// 自检/截图：球停在湖边，看湖面与冰雕
if (new URLSearchParams(location.search).has('lake')) {
  startOverlay.classList.add('hidden');
  startOverlay.style.display = 'none';
  state.pos.set(LAKE.x, heightAt(LAKE.x, LAKE.z + 34) + 3, LAKE.z + 34);
  state.radius = 3;
  state.drawR = 3;
  ball.scale.setScalar(3);
  state.running = true;
  // 相机直接摆到目标位，别让截图停在"从原点飞过去"的半路
  camera.position.set(LAKE.x, LAKE.level + 11.5, LAKE.z + 34 + 17.9);
}

// 自检：?winrun 复现「撞塌冰宫」的整段流程（真烟花 + 真结算），
// 判据看 dbg 的 data-winopen（应 ≈ firework.holdEnd + 1.0）
if (new URLSearchParams(location.search).has('winrun')) {
  startOverlay.classList.add('hidden');
  startOverlay.style.display = 'none';
  state.pos.set(CASTLE_POS.x, heightAt(CASTLE_POS.x, CASTLE_POS.z + 12) + 8, CASTLE_POS.z + 12);
  state.radius = 6;
  state.drawR = 6;
  ball.scale.setScalar(6);
  state.won = true;
  state.running = false;
  state.finishTimer = 0;
  HUD.goalText.textContent = t('goal.collapsed');
  dbgEl.dataset.fwdur = `${textFw.holdEnd.toFixed(2)}/${textFw.total.toFixed(2)}`;
  dbgEl.dataset.modalgap = (textFw.holdEnd + WIN_MODAL_GAP).toFixed(2);
  startFireworks();
}

// 自检/截图：球停在冰宫前，直接放烟花（不弹结算）
if (new URLSearchParams(location.search).has('fworks')) {
  startOverlay.classList.add('hidden');
  startOverlay.style.display = 'none';   // 截图不受 .45s 淡出过渡影响
  state.pos.set(CASTLE_POS.x, heightAt(CASTLE_POS.x, CASTLE_POS.z + 52) + 8, CASTLE_POS.z + 52);
  state.radius = 8;
  state.drawR = 8;
  ball.scale.setScalar(8);
  state.won = true;
  state.finishTimer = -999;
  startFireworks();
  // 免等：直接快进到"字形已经聚好"的那一刻，方便截图/自检
  const fast = parseInt(new URLSearchParams(location.search).get('fwfast') || '165', 10);
  for (let i = 0; i < fast; i++) {
    textFw.update(1 / 60);
    updateRockets(1 / 60);
  }
}

// 自检：同样倾斜、同样时间内，不同体积的位移必须几乎一样（速度与半径无关）
if (new URLSearchParams(location.search).has('speedtest')) {
  const rows = [];
  for (const c of world.colliders) c.alive = false;   // 清场，只测移动
  for (const p of world.pickups) p.alive = false;
  input.keys.add('d');                                 // 恒定向右满倾斜
  for (const r of [0.7, 3.0, 6.5]) {
    state.running = true;
    state.radius = r;
    state.drawR = r;
    state.pos.set(0, heightAt(0, 0) + r, 0);
    state.vel.set(0, 0, 0);
    for (let i = 0; i < 180; i++) simulate(1 / 60);     // 3 秒
    const d = Math.hypot(state.pos.x, state.pos.z);
    const sp = Math.hypot(state.vel.x, state.vel.z);
    rows.push(`r${r}=>${d.toFixed(1)}m/${sp.toFixed(2)}ms`);
  }
  input.keys.delete('d');
  dbgEl.dataset.speedtest = rows.join(' | ');
}

// 自检：出生点保护区里不该有可撞物，雪堆也不该贴脸
if (new URLSearchParams(location.search).has('spawntest')) {
  const distOf = (o) => Math.hypot(o.x - SPAWN.x, o.z - SPAWN.z);
  const nearC = world.colliders.filter((c) => distOf(c) < 7);
  const nearP = world.pickups.filter((p) => distOf(p) < 5);
  let minC = Infinity;
  for (const c of world.colliders) minC = Math.min(minC, distOf(c));
  let minP = Infinity;
  for (const p of world.pickups) minP = Math.min(minP, distOf(p));
  dbgEl.dataset.spawntest =
    `7m内可撞物=${nearC.length} 5m内雪堆=${nearP.length} 最近物=${minC.toFixed(1)}m 最近雪堆=${minP.toFixed(1)}m`;
}

// 自检：小球连吃 6 个大雪堆，单步半径涨幅必须有上限（否则一帧从 1.4m 弹到 3.8m）
if (new URLSearchParams(location.search).has('growtest')) {
  const seq = [state.radius];
  for (let i = 0; i < 6; i++) {
    grow(6.4);
    seq.push(state.radius);
  }
  let maxStep = 0;
  for (let i = 1; i < seq.length; i++) maxStep = Math.max(maxStep, seq[i] / seq[i - 1]);
  dbgEl.dataset.growtest =
    `直径=${seq.map((r) => (r * 2).toFixed(2)).join(',')} 最大单步=${maxStep.toFixed(3)} `
    + (maxStep < 1.2 ? 'PASS' : 'FAIL');
  state.radius = START_R;
  state.drawR = START_R;
}

// 自检：直接进游戏再开菜单，检查"继续/重新/首页"三个按钮
if (new URLSearchParams(location.search).has('menutest')) {
  startRun();
  openMenu();
  startOverlay.classList.remove('hidden');
  startOverlay.style.display = 'flex';
}

// 自检/截图：直接打开结算弹窗看 2027 愿望表单
if (new URLSearchParams(location.search).has('wintest')) {
  state.radius = 5.2;
  state.drawR = 5.2;
  ball.scale.setScalar(5.2);
  document.getElementById('winSize').textContent = (state.radius * 2).toFixed(1) + 'm';
  document.getElementById('winScore').textContent = '4860';
  document.getElementById('winTime').textContent = '132.4s';
  openWishForm();
  winOverlay.classList.remove('hidden');
  startOverlay.classList.add('hidden');
  startOverlay.style.display = 'none';   // 截图/自检别被 0.45s 淡出过渡拖住
}

if (SIM > 0) {  // 离线快进：headless 截图/自测时一次性跑 N 帧物理，验证成长、撞击、通关链路
  for (let i = 0; i < SIM; i++) {
    state.time += 1 / 60;
    simulate(1 / 60);
  }
  state.time = 0;
}
frame();
