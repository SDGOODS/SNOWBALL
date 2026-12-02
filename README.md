# 雪球 · Snowball

[![English](https://img.shields.io/badge/lang-English-blue)](README_EN.md)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Hardware: 谷仓次元屏](https://img.shields.io/badge/hardware-谷仓次元屏-red)](https://sdgoods.ai)

> 在极光下的雪村滚雪球：滚过雪地变大，撞碎比你小的东西，一路滚到冰宫把它撞塌。
> 手里那台**谷仓次元屏**就是手柄 —— 左右 / 前后倾斜，屏幕里的雪球跟着你的手滚。

**在线玩**：<https://snowball.sdgoods.ai>（Chrome / Edge，需支持 Web Bluetooth）

![游戏画面](docs/images/web-game.jpg)

---

## 项目来源

本项目**来源于谷仓次元屏（谷仓电子徽章）的开源工程**：

| | |
|---|---|
| 上游开源工程 | [SDGOODS/SDGOODS-ESP32S3](https://github.com/SDGOODS/SDGOODS-ESP32S3) |
| 硬件 | 谷仓次元屏 · ESP32-S3-R8 / 360×360 圆屏 / 32MB Flash / 8MB PSRAM |
| 官网 | **<https://sdgoods.ai>** |
| 开放平台 | <https://sdgoods.ai> · 应用市场 / 固件一键刷入 |
| 著作权 | 深圳希德创新网络有限公司（SDGOODS） |

固件侧直接复用上游的平台层：屏幕与触摸驱动、LVGL 移植、电源键、音频、截屏、
应用外壳（`sdgoods_app_shell`）全部来自上游仓库；本仓库只增加「雪球手柄」这一层
（IMU 采样、BLE GATT、倾角盘界面）。因此：

- 固件工程的许可与上游一致，**Apache-2.0**（可商用、可闭源分发，保留版权与 NOTICE 即可）；
- 上游的 `AGENTS.md`、`docs/`、`tools/` 一并保留，方便继续在这块板子上做二次开发；
- 本项目**不是**上游官方示例，是建立在其之上的一个独立应用。

---

## 仓库结构

```
.
├── firmware/           # 设备端固件（ESP-IDF 5.5 + LVGL 8.3.11）
│   ├── main/apps/      #   雪球手柄：ui_snowball.c / snow_ctrl_ble.c
│   ├── components/     #   平台层 sdgoods_board（来自上游开源工程）
│   ├── platform/       #   分区表 + 预编译引导层
│   ├── docs/           #   架构 / 编译 / 发布 / SDK 文档
│   └── tools/          #   编译、打包、截屏、字体子集等脚本
├── web/                # 网页端（纯静态 + three.js r160，无 CDN 依赖）
│   ├── index.html
│   ├── js/             #   main / world / input / hats / firework / danmaku / i18n
│   └── assets/
└── docs/images/        # 文档配图
```

---

## 它是怎么玩的

| 动作 | 体感（次元屏） | 键盘 |
|---|---|---|
| 前后左右 | 倾斜机身（屏幕朝自己、上缘朝上） | `WASD` / 方向键 |
| 冲刺 | 轻点一次屏幕正面 | `空格` |
| 回中（校准零点） | 点一下屏幕上的倾角盘 | `C` |
| 换帽子 | — | `H` |
| 音乐开关 | — | `M` |

- 起始球半径 0.7 m；**半径长到 5.0 m（直径 10 m）才能撞塌冰宫**
- 撞碎物件 → 加分 + 长体积 + 24% 概率掉一顶帽子（共 50 款）；约一半概率还会「撞出」一条别人写下的 2027 愿望
- 撞比自己大的物件 → 被弹开，并掉一点雪
- 倾斜度越大滚得越快；冲刺时短暂豁免倾斜限制
- 撞塌冰宫 → 烟花从底部升空、炸开拼成 `Merry Christmas`，随后弹出愿望墙

<p align="center">
  <img src="docs/images/device-controller.jpg" width="260" alt="设备上的倾角盘">
  <img src="docs/images/web-wish-pop.jpg" width="420" alt="撞出愿望气泡">
</p>

---

## 快速开始

### 只想玩

1. 打开 <https://snowball.sdgoods.ai>（Chrome / Edge）
2. 有次元屏：先把固件刷进设备（见下），点「使用次元屏开始游戏」，在弹窗里选 `Snowball`
3. 没设备也能玩：点「使用键盘开始游戏」，`WASD` 操控

### 本地跑网页

```bash
cd web
python3 -m http.server 8765      # 或双击 run.command（macOS，会起服务并开 Chrome）
# 打开 http://localhost:8765
```

> Web Bluetooth 只在 `https://` 或 `http://localhost` 下可用，**不能直接双击 `index.html`**。

### 编译固件

需要 ESP-IDF **v5.5**（`idf.py` 在 PATH 里）：

```bash
cd firmware
idf.py set-target esp32s3
idf.py -B build_snowball build
python3 tools/pack_app.py -b build_snowball      # 导出单应用包 dist/SNOWBALL_app.bin
```

烧录（单应用模式，只写 app，不动 bootloader / 分区表）：

```bash
esptool.py --chip esp32s3 -p /dev/cu.usbmodemXXXX write_flash 0x10000 build_snowball/SNOWBALL.bin
```

更细的环境与踩坑说明见 [`firmware/docs/`](firmware/docs/)，AI 编程助手请先读
[`firmware/AGENTS.md`](firmware/AGENTS.md)。

---

## 体感手柄协议（BLE GATT）

不依赖任何私有 App，网页用 Web Bluetooth 直连：

| 项 | 值 |
|---|---|
| 设备名 | `Snowball` |
| Service | `8d5e0001-3c1a-4b7e-9f10-2c6d8a55e001` |
| Tilt（READ / NOTIFY） | `8d5e0002-…`，8 字节：`int16 ax/ay/az (mg)` + `u8 flags` + `u8 seq` |
| Cmd（WRITE） | `8d5e0003-…`，1 字节：`'C'` 以当前姿态为零点，`'R'` 复位零点 |

`flags`：bit0 已校准 / bit1 已连接 / bit2 点按脉冲（游戏里当冲刺）。
发的是**原始重力**，所以手感、轴向、灵敏度都能只改网页，不用重刷固件。

---

## 许可与致谢

- 本项目代码（`firmware/` 与 `web/`）以 **Apache License 2.0** 发布，见 [LICENSE](LICENSE)；
  再分发请随附 [NOTICE](NOTICE)。商标与项目名不在代码许可范围内，见 [TRADEMARK.md](TRADEMARK.md)。
- 平台层与固件工程的授权细节： [LICENSING.md](LICENSING.md)。
- 第三方组件：

| 组件 | 许可 |
|---|---|
| [three.js](https://threejs.org) r160（`web/js/three.module.js`） | MIT |
| [LVGL](https://lvgl.io) 8.3.11（固件） | MIT |
| [ESP-IDF](https://github.com/espressif/esp-idf) 5.5 | Apache-2.0 |
| 思源黑体子集（`firmware/components/sdgoods_board/fonts/`） | SIL OFL 1.1 |
| `web/assets/bgm.mp3` | 演示素材，**不在** Apache-2.0 范围内，商用请自行替换 |

玩法灵感来自 [genex.games/snowball](https://genex.games/snowball)，本仓库是独立实现，与其无隶属关系。

---

官网 **<https://sdgoods.ai>** · 问题与建议请开 Issue
