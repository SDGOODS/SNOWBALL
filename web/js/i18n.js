// 中英文文案。静态文本走 index.html 里的 data-i18n，动态文本在 main.js 里 t('key')。
// 语言存 localStorage，切换后立刻 applyLang()，不刷新页面。

const DICT = {
  zh: {
    'doc.title': 'Snowball · 谷仓次元屏体感版',
    'hud.size': '雪球',
    'hud.score': '破坏分',
    'hud.hats': '帽子',
    'hud.menu': '菜单',
    'hud.music': '♪ 音乐',
    'hud.musicOff': '♪ 静音',
    'hud.musicTitle': '背景音乐（M）',
    'goal.label': '冰宫破坏力',
    'hint': '倾斜手柄操控 · <b>晃一下设备 = 冲刺</b> · <kbd>WASD</kbd> 移动 · <kbd>H</kbd> 换帽子',
    'mm.tag': '冰宫 ↑',
    'touch.dash': '冲刺',
    'touch.rotate': '横屏体验更好',

    'bt.off': '谷仓次元屏未连接',
    'bt.ble': '谷仓次元屏已连接 · 蓝牙',
    'bt.usb': '谷仓次元屏已连接 · USB',

    'start.sub': '撞碎旧雪，滚向新生 —— 2027',
    'start.desc': '滚过雪地会变大。比你小的东西直接撞碎，比你大的会把你弹开。<br />一路滚到冰宫前，把它撞塌。',
    'btn.connect': '使用次元屏开始游戏',
    'btn.start': '使用键盘开始游戏',
    'btn.startTouch': '开始游戏',
    'btn.resume': '继续游戏',
    'btn.restart': '重新游戏',
    'btn.home': '返回首页',
    'btn.reconnect': '重连 {name}',
    'btn.pad': '手柄',

    'win.sub': '已倒塌',
    'win.size': '雪球直径',
    'win.score': '破坏分',
    'win.time': '用时',
    'win.replay': '再滚一次',

    'hat.title': '帽子收藏',
    'hat.sub': '撞碎东西才会掉新帽子',
    'hat.close': '关 闭',
    'hat.locked': '未收集',
    'hat.altLocked': '未解锁',

    'wish.title': '2027 新年愿望',
    'wish.sub': '旧年落幕，2027 破雪而来，写下你美好的祝福',
    'wish.namePh': '给自己起个名字',
    'wish.ph': '写下你的 2027 愿望（100 字以内）',
    'wish.save': '保存愿望',
    'wish.saved': '已保存 ✓',
    'wish.reroll': '换一个',
    'wish.badImage': '这个文件不是图片，换一张试试',
    'pad.install': '还没有次元屏手柄？点这里去安装 →',
    'wish.p1': '2027，愿家人平安健康，万事顺遂。',
    'wish.p2': '2027，想去一次真正的雪国看极光。',
    'wish.p3': '2027，希望工作顺利，钱包鼓鼓。',
    'wish.p4': '2027，愿所有努力都有回响。',
    'wish.p5': '2027，想学会一件一直没开始的事。',
    'wish.p6': '2027，愿身边的人都笑得比今年多。',
    'wish.p7': '2027，希望自己能睡够每个晚上。',
    'wish.p8': '2027，想和重要的人一起看一场雪。',
    'wish.p9': '2027，愿世界温柔一点，我也温柔一点。',
    'wish.p10': '2027，把喜欢的事做得更久一点。',

    'toast.connecting': '正在连接…',
    'toast.connected': '已连接 ✓',
    'toast.connectFail': '连接失败',
    'toast.noBle': '这个浏览器不支持 Web Bluetooth，请用 Chrome / Edge 打开',
    'toast.centering': '保持握姿一下，正在回中…',
    'toast.newHat': '新帽子：{name}（{n}/{total}）',
    'toast.swapHat': '换帽子：{name}',
    'toast.wearHat': '戴上：{name}',
    'toast.nextHat': '帽子：{name}',
    'toast.musicOn': '背景音乐已开',
    'toast.musicOff': '背景音乐已关',
    'toast.tooBig': '撞不动！这个比你大',
    'toast.sea': '前面是海 —— 回岛上吧',
    'toast.needGrow': '冰宫纹丝不动 —— 雪球要长到 {n}m 才行',
    'goal.collapsed': '冰宫已倒塌',
    'goal.ready': '够大了 —— 去撞冰宫！',
    'goal.need': '滚到 {n}m 直径才能撞塌冰宫',
  },

  en: {
    'doc.title': 'Snowball · SDGOODS Motion Controller',
    'hud.size': 'Snowball',
    'hud.score': 'Score',
    'hud.hats': 'Hats',
    'hud.menu': 'Menu',
    'hud.music': '♪ Music',
    'hud.musicOff': '♪ Muted',
    'hud.musicTitle': 'Background music (M)',
    'goal.label': 'Ice Palace Damage',
    'hint': 'Tilt the device · <b>Shake = dash</b> · <kbd>WASD</kbd> move · <kbd>H</kbd> change hat',
    'mm.tag': 'Palace ↑',
    'touch.dash': 'Dash',
    'touch.rotate': 'Turn sideways for a better view',

    'bt.off': 'Device not connected',
    'bt.ble': 'Device connected · Bluetooth',
    'bt.usb': 'Device connected · USB',

    'start.sub': 'Smash the old snow, roll into the new — 2027',
    'start.desc': 'Roll over snow to grow. Roll over anything smaller than you and smash it — anything bigger bounces you back.<br />Make your way to the Ice Palace and bring it down.',
    'btn.connect': 'Start with the device',
    'btn.start': 'Start with keyboard',
    'btn.startTouch': 'Start',
    'btn.resume': 'Resume',
    'btn.restart': 'Restart game',
    'btn.home': 'Back to title',
    'btn.reconnect': 'Reconnect {name}',
    'btn.pad': 'controller',

    'win.sub': 'Collapsed',
    'win.size': 'Diameter',
    'win.score': 'Score',
    'win.time': 'Time',
    'win.replay': 'Roll again',

    'hat.title': 'Hat Collection',
    'hat.sub': 'Smash things to unlock new hats',
    'hat.close': 'Close',
    'hat.locked': 'Locked',
    'hat.altLocked': 'Locked',

    'wish.title': '2027 New Year Wish',
    'wish.sub': 'The old year fades; 2027 breaks through the snow. Write down your blessing.',
    'wish.namePh': 'Name yourself',
    'wish.ph': 'Write your 2027 wish (max 100 characters)',
    'wish.save': 'Save wish',
    'wish.saved': 'Saved ✓',
    'wish.reroll': 'Reroll',
    'wish.badImage': 'That file is not an image — try another',
    'pad.install': 'No controller yet? Install it here →',
    'wish.p1': 'In 2027, may my family stay healthy and everything go smoothly.',
    'wish.p2': 'In 2027, I want to see the northern lights in a real snow country.',
    'wish.p3': 'In 2027, I hope work goes well and my wallet gets fatter.',
    'wish.p4': 'In 2027, may every effort find its echo.',
    'wish.p5': 'In 2027, I want to learn the thing I never started.',
    'wish.p6': 'In 2027, may everyone around me laugh more than this year.',
    'wish.p7': 'In 2027, I hope I get enough sleep every night.',
    'wish.p8': 'In 2027, I want to watch the snow with someone who matters.',
    'wish.p9': 'In 2027, may the world be a little gentler — and so will I.',
    'wish.p10': 'In 2027, I want to keep doing what I love for longer.',

    'toast.connecting': 'Connecting…',
    'toast.connected': 'Connected ✓',
    'toast.connectFail': 'Connection failed',
    'toast.noBle': 'Web Bluetooth is not supported here. Use Chrome or Edge.',
    'toast.centering': 'Hold still — centering…',
    'toast.newHat': 'New hat: {name} ({n}/{total})',
    'toast.swapHat': 'Switched to: {name}',
    'toast.wearHat': 'Wearing: {name}',
    'toast.nextHat': 'Hat: {name}',
    'toast.musicOn': 'Music on',
    'toast.musicOff': 'Music off',
    'toast.tooBig': "Can't break it — it's bigger than you",
    'toast.sea': "That's the sea — head back to the island",
    'toast.needGrow': 'The palace holds — grow to {n}m first',
    'goal.collapsed': 'Palace collapsed',
    'goal.ready': 'Big enough — go smash the palace!',
    'goal.need': 'Grow to {n}m to smash the palace',
  },
};

// 50 款帽子的名字（顺序与 js/hats.js 的 HATS 一致）
const HAT_ZH = [
  '圣诞帽', '高礼帽', '派对尖帽', '王冠', '牛仔帽', '巫师帽', '学士帽', '安全帽', '棒球帽', '贝雷帽',
  '兔耳发箍', '猫耳毛线帽', '蘑菇帽', '水桶帽', '宇航头盔', '厨师帽', '小丑帽', '维京头盔', '墨西哥草帽', '斗笠',
  '毛线球帽', '骑士头盔', '海盗帽', '南瓜帽', '圣诞树帽', '礼物盒帽', '花环帽', '恐龙帽', '潜水头盔', '光环',
  '铁桶帽', '驯鹿角', '精灵帽', '姜饼帽', '布丁帽', '冰淇淋帽', '汉堡帽', '甜甜圈帽', '寿司帽', '小黄鸭',
  '熊猫帽', '狐狸帽', '火箭头盔', '金字塔帽', '彩虹帽', '向日葵帽', '水母帽', '章鱼帽', '冰屋帽', '星球帽',
];
const HAT_EN = [
  'Santa Hat', 'Top Hat', 'Party Hat', 'Crown', 'Cowboy Hat', 'Wizard Hat', 'Grad Cap', 'Hard Hat', 'Baseball Cap', 'Beret',
  'Bunny Ears', 'Cat Beanie', 'Mushroom', 'Bucket Hat', 'Space Helmet', 'Chef Hat', 'Jester Hat', 'Viking Helmet', 'Sombrero', 'Bamboo Hat',
  'Pom Beanie', 'Knight Helm', 'Pirate Hat', 'Pumpkin', 'Xmas Tree', 'Gift Box', 'Wreath', 'Dino Hat', 'Diving Helmet', 'Halo',
  'Bucket', 'Antlers', 'Elf Hat', 'Gingerbread', 'Pudding', 'Ice Cream', 'Burger', 'Donut', 'Sushi', 'Rubber Duck',
  'Panda', 'Fox', 'Rocket', 'Pyramid', 'Rainbow', 'Sunflower', 'Jellyfish', 'Octopus', 'Igloo', 'Planet',
];

const STORE_KEY = 'snow.lang';
// ?lang=en 可强制语言（方便分享/截图/自检），否则读上次选择
const urlLang = new URLSearchParams(location.search).get('lang');
let lang = urlLang === 'en' || urlLang === 'zh'
  ? urlLang
  : (localStorage.getItem(STORE_KEY) === 'en' ? 'en' : 'zh');
const subs = [];

/** 取文案，{name} 这类占位按 vars 替换 */
export function t(key, vars) {
  let s = DICT[lang][key];
  if (s === undefined) s = DICT.zh[key] ?? key;
  if (vars) {
    for (const k of Object.keys(vars)) s = s.split(`{${k}}`).join(String(vars[k]));
  }
  return s;
}

export function getLang() {
  return lang;
}

/** 帽子名（按 HATS 下标） */
export function hatName(i) {
  const list = lang === 'en' ? HAT_EN : HAT_ZH;
  return list[i] ?? (lang === 'en' ? 'Hat' : '帽子');
}

export function onLangChange(fn) {
  subs.push(fn);
}

/** 把 data-i18n / data-i18n-html / data-i18n-title 的元素刷一遍 */
export function applyLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('doc.title');

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.dataset.i18n;
    const v = t(key);
    if (v) el.textContent = v;
  }
  for (const el of document.querySelectorAll('[data-i18n-html]')) {
    const v = t(el.dataset.i18nHtml);
    if (v) el.innerHTML = v;
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    const v = t(el.dataset.i18nTitle);
    if (v) el.title = v;
  }
  for (const el of document.querySelectorAll('[data-i18n-ph]')) {
    const v = t(el.dataset.i18nPh);
    if (v) el.placeholder = v;
  }
  // 语言按钮始终显示"可以切到的那一门"
  for (const el of document.querySelectorAll('.langToggle')) {
    el.textContent = lang === 'zh' ? 'EN' : '中';
    el.setAttribute('aria-label', lang === 'zh' ? 'Switch to English' : '切换到中文');
  }
  for (const fn of subs) fn(lang);
}

export function setLang(next) {
  lang = next === 'en' ? 'en' : 'zh';
  localStorage.setItem(STORE_KEY, lang);
  applyLang();
}

export function toggleLang() {
  setLang(lang === 'zh' ? 'en' : 'zh');
}
