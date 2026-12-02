// 愿望弹幕：从右往左飘过，多条轨道错开，不挡操作（pointer-events: none）。
// 数据来源由 main.js 灌进来（本地存档 / 云端列表），这里只管"排队 + 飘"。

const LANE_H = 46;          // 轨道高度（含间距）
const LANE_GAP = 1500;      // 同一条轨道两条弹幕的最小间隔（ms）

export function createDanmaku(host) {
  const LANES = 2;          // 同时最多 2 条，平板也不卡
  let lanes = LANES;
  const busyUntil = [];     // 每条轨道下一次可用的时间戳
  let queue = [];           // 待发的新愿望（最新在最前）
  let pool = [];            // 历史愿望，队列空了从里面随机续
  const seen = new Set();   // name|wish 去重，定时刷新云端列表时不会越堆越多
  const laneEl = [];        // 每条轨道上最后一条弹幕，用来判断"前一条走开了没"
  let pending = null;       // 当前想发但还没找到空轨道的那条
  let timer = 0;
  let started = false;

  function measure() {
    const h = host.clientHeight || 150;
    lanes = Math.max(1, Math.min(LANES, Math.floor((h - 12) / LANE_H)));
    busyUntil.length = lanes;
    for (let i = 0; i < lanes; i++) busyUntil[i] = busyUntil[i] || 0;
  }
  measure();
  window.addEventListener('resize', measure);

  /** 这条轨道能不能放新弹幕：上一条必须整条已经进屏幕（右边缘离右边框 ≥16px），
      否则两条会追尾重叠。新愿望会优先落到最上面的空轨道。 */
  function laneFree(i) {
    const el = laneEl[i];
    if (!el || !el.isConnected) return true;
    const rect = el.getBoundingClientRect();
    return rect.right < host.getBoundingClientRect().right - 16;
  }

  function pickLane() {
    for (let i = 0; i < lanes; i++) if (laneFree(i)) return i;
    return -1;
  }

  /** 一条：{ name, avatar, wish }；lane 由调用方挑好 */
  function spawn(item, lane) {
    if (lane == null) lane = pickLane(performance.now());
    if (lane < 0) return false;

    const el = document.createElement('div');
    el.className = 'danmu';

    if (item.avatar) {
      const img = document.createElement('img');
      img.className = 'danmuAva';
      img.src = item.avatar;
      img.alt = '';
      el.appendChild(img);
    }
    const who = document.createElement('b');
    who.textContent = item.name || '';
    el.appendChild(who);
    const txt = document.createElement('span');
    txt.textContent = item.wish || '';
    el.appendChild(txt);

    el.style.top = `${14 + lane * LANE_H}px`;
    host.appendChild(el);
    laneEl[lane] = el;

    // 用两层 transform 让速度有点差别：宽度越宽走得越久，视觉速度接近
    const w = el.offsetWidth;
    const boxW = host.clientWidth || window.innerWidth;
    const span = boxW + w;
    const dur = Math.max(14, span / 45);         // ≈45px/s（再慢一档，慢慢飘过去）
    el.style.setProperty('--from', `${boxW + 8}px`);
    el.style.setProperty('--to', `${-w - 12}px`);
    el.style.animationDuration = `${dur}s`;
    el.addEventListener('animationend', () => {
      if (laneEl[lane] === el) laneEl[lane] = null;
      el.remove();
    }, { once: true });
    return true;
  }

  function tick() {
    if (!pending) {
      pending = queue.length ? queue.shift()
        : (pool.length ? pool[Math.floor(Math.random() * pool.length)] : null);
    }
    if (!pending) return;
    const lane = pickLane();
    if (lane < 0) return;          // 三条都在飘，下一拍再看
    spawn(pending, lane);
    pending = null;
  }

  return {
    /** 开启循环：每 1.6~2.6s 尝试发一条 */
    start() {
      if (started) return;
      started = true;
      timer = setInterval(tick, 600);   // 有空位就发，没有就等；600ms 一拍足够跟手
    },
    stop() {
      started = false;
      clearInterval(timer);
    },
    /** 追加愿望（会打散顺序，避免总是同一批连着飘） */
    push(items) {
      if (!items || !items.length) return;
      const fresh = [];
      for (const it of items) {
        const key = `${it.name}|${it.wish}`;
        if (seen.has(key)) continue;
        seen.add(key);
        fresh.push(it);
        pool.push(it);
      }
      // 最新的排在最前：这批新愿望先飘，再轮到历史池
      if (fresh.length) queue = fresh.concat(queue);
      if (pool.length > 300) pool = pool.slice(-300);
    },
    /** 立刻发一条（自己刚保存时给个即时反馈） */
    burst(item) {
      const lane = pickLane();
      if (lane >= 0) spawn(item, lane);
    },
    /** 容器尺寸变了（比如从竖屏转横屏）重新量轨道 */
    relayout: measure,
    clear() {
      queue = [];
      pool = [];
      seen.clear();
      pending = null;
      laneEl.length = 0;
      host.innerHTML = '';
    },
  };
}
