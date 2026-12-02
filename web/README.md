# 网页端 · 雪球

纯静态的 three.js 单机游戏：极光下的雪村，滚雪球、撞碎物件、戴帽子、撞塌冰宫。
体感输入走 Web Bluetooth（次元屏手柄），也支持键盘。

## 跑起来

```bash
cd web
python3 -m http.server 8765      # 或双击 run.command（macOS：起服务 + 开 Chrome）
# 打开 http://localhost:8765
```

> Web Bluetooth 只在 `https://` 或 `http://localhost` 下可用，**不能直接双击 `index.html`**。
> 浏览器用 Chrome / Edge；Safari 不支持 Web Bluetooth。

线上版本：<https://snowball.sdgoods.ai>

## 目录

| 文件 | 作用 |
|---|---|
| `index.html` | 页面骨架、全部样式、HUD / 开始页 / 结算与愿望弹窗 |
| `js/main.js` | 主循环：加速与摩擦、碰撞破坏、拾雪成长、相机跟随、HUD、胜负、愿望墙 |
| `js/world.js` | 场景：地形、雪村、松林、湖面与冰雕、冰宫、飘雪、极光、月亮 |
| `js/input.js` | 体感（Web Bluetooth）+ 键盘，死区 / 平滑 / 反向 |
| `js/hats.js` | 50 款程序化帽子 |
| `js/fx.js` | 粒子池（撞击雪雾 / 碎冰） |
| `js/firework.js` | 文字烟花：升空 → 炸开 → 聚成 `Merry Christmas` |
| `js/danmaku.js` | 顶部愿望弹幕（两行、左右淡出、互不重叠） |
| `js/i18n.js` | 中英文切换（`?lang=en`，选择记在 localStorage） |
| `js/minimap.js` / `js/tracks.js` | 小地图 / 背景音轨 |
| `js/three.module.js` | three.js r160（本地内置，不依赖 CDN，断网也能玩） |

## 操控

| 动作 | 体感 | 键盘 |
|---|---|---|
| 前后左右 | 倾斜机身 | `WASD` / 方向键 |
| 冲刺 | 轻点屏幕 | `空格` |
| 回中（校准） | 点设备倾角盘 | `C` |
| 换帽子 | — | `H` |
| 音乐开关 | — | `M` |

方向反了：开始页勾「左右反向 / 前后反向」，选择会记住。

## 数值

- 起始半径 0.7m（显示直径 1.4m），**半径 5.0m（直径 10m）**才能撞塌冰宫
- 场地半径 186m（`FIELD_R`），冰宫在 `z=-126`，整体 ×1.62（碰撞半径 `CASTLE_HIT≈14.9`）
- 移速与体积解耦（小球同一速度），倾斜越大越快（`tiltK`），冲刺窗口豁免
- 撞碎小物件会按体型门槛 `req` 判定；出生点 3.7~5.7m 摆了 3 个 `req 0.5` 的小木箱，开局即可撞
- 成长有单步上限（`grow()` 里 `add = min(volume*boost, cur*0.55)`）与渲染半径平滑（`drawR`），
  避免吃到一个大雪堆瞬间弹大

## 调试参数（URL query）

| 参数 | 作用 |
|---|---|
| `?autostart` | 跳过开始页直接开局 |
| `?auto` / `?big` | 自动追雪堆 / 大球起步 |
| `?lang=en` | 英文界面 |
| `?touch` | 强制触屏版式（不靠 UA 判断） |
| `?reqtest` | 把出生点 14m 内可撞物件的门槛写进 `#dbg` 的 `data-reqok` |
| `?winrun` | 直接跑「撞塌冰宫 + 烟花 + 结算」整段 |
| `?hometest` | 1.5s 后自动点一次「返回首页」 |
| `?gtest` `?maptest` `?speedtest` `?dashtest` `?wintest` … | 各项自检，结果写在 `#dbg` 的 `data-*` 上 |

## 在线愿望墙

结算后写下的 2027 愿望会 `POST` 到 `https://sdgoods.ai/api/wishes`，所有玩家的愿望
再从同一个接口取回，既作为顶部弹幕，也会在撞碎物件时随机从帽子上方弹出。
接口不可用时自动退回本机内置文案，不影响游玩。

## 许可

Apache-2.0，见根目录 [LICENSE](../LICENSE)。`js/three.module.js` 为 MIT；
`assets/bgm.mp3` 是演示素材，不在 Apache-2.0 范围内，商用请替换。
