// 极简 WebAudio：撞击闷响 / 拾雪清脆音 / 胜利和弦。全部现合成，不加载音频文件。
let ctx = null;
let master = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function resumeAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

function noiseBuffer(dur = 0.4) {
  const c = ensure();
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  return buf;
}

export function sfxSmash(strength = 1) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;

  const src = c.createBufferSource();
  src.buffer = noiseBuffer(0.35);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1800 * strength, t);
  lp.frequency.exponentialRampToValueAtTime(180, t + 0.3);
  const g = c.createGain();
  g.gain.setValueAtTime(0.5 * strength, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  src.connect(lp).connect(g).connect(master);
  src.start(t);

  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(48, t + 0.22);
  const og = c.createGain();
  og.gain.setValueAtTime(0.35 * strength, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
  osc.connect(og).connect(master);
  osc.start(t);
  osc.stop(t + 0.3);
}

export function sfxPickup() {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'triangle';
  const base = 620 + Math.random() * 180;
  osc.frequency.setValueAtTime(base, t);
  osc.frequency.exponentialRampToValueAtTime(base * 1.7, t + 0.12);
  const g = c.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.24);
}

export function sfxWin() {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  [392, 490, 587.33, 784].forEach((f, i) => {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    const g = c.createGain();
    const st = t + i * 0.13;
    g.gain.setValueAtTime(0.001, st);
    g.gain.exponentialRampToValueAtTime(0.22, st + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, st + 1.4);
    osc.connect(g).connect(master);
    osc.start(st);
    osc.stop(st + 1.5);
  });
}

/** 烟花：低频"咚" + 带通噪声的"沙"尾音 */
export function sfxFirework() {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;

  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(150 + Math.random() * 70, t);
  o.frequency.exponentialRampToValueAtTime(46, t + 0.24);
  const g = c.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.24, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.38);

  const src = c.createBufferSource();
  src.buffer = noiseBuffer(0.6);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2800, t);
  bp.frequency.exponentialRampToValueAtTime(850, t + 0.55);
  bp.Q.value = 0.9;
  const g2 = c.createGain();
  g2.gain.setValueAtTime(0.001, t);
  g2.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
  src.connect(bp).connect(g2).connect(master);
  src.start(t);
}

export function sfxThud() {  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(90, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.18);
  const g = c.createGain();
  g.gain.setValueAtTime(0.3, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.22);
}

/* ---------------------------------------------------------------- 背景音乐 */
// 用户指定曲目（assets/bgm.mp3，50s，192kbps）。用 <audio> 播，WebAudio 只管音效：
// 50 秒的曲子没必要解码进内存，循环交给 loop 属性。
const BGM_URL = 'assets/bgm.mp3';
const BGM_VOL = 0.42;

let bgm = null;
let bgmWanted = localStorage.getItem('snow.music') !== '0';

function ensureBgm() {
  if (bgm) return bgm;
  bgm = new Audio(BGM_URL);
  bgm.loop = true;
  bgm.preload = 'auto';
  bgm.volume = 0;                 // 从 0 淡入，避免"啪"一下开始
  return bgm;
}

function fadeBgm(to, sec) {
  const el = bgm;
  if (!el) return;
  const from = el.volume;
  const t0 = performance.now();
  const dur = Math.max(1, sec * 1000);
  (function step() {
    const k = Math.min(1, (performance.now() - t0) / dur);
    el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k < 1) requestAnimationFrame(step);
  })();
}

/** 必须在用户手势里调用（浏览器自动播放策略） */
export function startBgm() {
  if (!bgmWanted) return;
  const el = ensureBgm();
  if (!el.paused) return;
  el.play().then(() => {
    fadeBgm(BGM_VOL, 2.2);
    // 判据标记：headless 里读 <html data-bgm> 就知道到底播起来没有
    document.documentElement.dataset.bgm = 'playing';
  }).catch((e) => {
    /* 自动播放被拒：等下一次手势再试，不报错 */
    document.documentElement.dataset.bgm = 'blocked:' + (e && e.name);
  });
}

export function toggleMusic() {
  bgmWanted = !bgmWanted;
  localStorage.setItem('snow.music', bgmWanted ? '1' : '0');
  if (bgmWanted) {
    startBgm();
  } else {
    fadeBgm(0, 0.35);
    // 淡出结束后再暂停，省得突然静音
    setTimeout(() => { if (!bgmWanted && bgm) bgm.pause(); }, 400);
  }
  return bgmWanted;
}

export function musicOn() {
  return bgmWanted;
}

// 切到后台时暂停，回来接着放（省电，也不会在后台鬼叫）
document.addEventListener('visibilitychange', () => {
  if (!bgm) return;
  if (document.hidden) {
    bgm.pause();
  } else if (bgmWanted) {
    bgm.play().then(() => fadeBgm(BGM_VOL, 0.8)).catch(() => {});
  }
});
