# Snowball

[![中文](https://img.shields.io/badge/lang-中文-red)](README.md)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Hardware: SDGOODS Badge](https://img.shields.io/badge/hardware-SDGOODS%20Badge-red)](https://sdgoods.ai)

> Roll a snowball through an aurora-lit snow village: grow as you sweep up snow, smash
> everything smaller than you, and finally bring the ice palace down. Your **SDGOODS badge**
> is the controller — tilt it and the snowball rolls the way you tilt.

**Play online**: <https://snowball.sdgoods.ai> (Chrome / Edge, Web Bluetooth required)

![Gameplay](docs/images/web-game.jpg)

---

## Where this project comes from

This project is **built on the open-source SDGOODS badge project** (谷仓次元屏 / 谷仓电子徽章):

| | |
|---|---|
| Upstream open-source project | [SDGOODS/SDGOODS-ESP32S3](https://github.com/SDGOODS/SDGOODS-ESP32S3) |
| Hardware | SDGOODS badge · ESP32-S3-R8 / 360×360 round LCD / 32MB flash / 8MB PSRAM |
| Official website | **<https://sdgoods.ai>** |
| Open platform | <https://sdgoods.ai> — app market, one-click firmware flashing |
| Copyright | Shenzhen SDGOODS Innovation Network Co., Ltd. (SDGOODS) |

The firmware reuses the upstream platform layer as-is — display and touch drivers, LVGL port,
power key, audio, screenshot support, app shell. This repository only adds the controller layer
(IMU sampling, BLE GATT, tilt-pad UI). Hence:

- licensing follows upstream: **Apache-2.0** (commercial use and closed-source redistribution
  allowed; keep the copyright and NOTICE);
- upstream `AGENTS.md`, `docs/` and `tools/` are kept so you can keep hacking on the same board;
- this is **not** an official upstream sample — it is an independent app built on top of it.

---

## Repository layout

```
.
├── firmware/           # device firmware (ESP-IDF 5.5 + LVGL 8.3.11)
│   ├── main/apps/      #   controller: ui_snowball.c / snow_ctrl_ble.c
│   ├── components/     #   platform layer sdgoods_board (from upstream)
│   ├── platform/       #   partition table + prebuilt bootloader
│   ├── docs/           #   architecture / build / publish / SDK docs (Chinese)
│   └── tools/          #   build, packaging, screenshot, font subsetting
├── web/                # web game (static + three.js r160, no CDN)
└── docs/images/
```

---

## How to play

| Action | Motion (badge) | Keyboard |
|---|---|---|
| Move | Tilt the device | `WASD` / arrows |
| Dash | Tap the screen once | `Space` |
| Re-center (calibrate) | Tap the tilt pad | `C` |
| Cycle hats | — | `H` |
| Music on/off | — | `M` |

- Start radius 0.7 m; you need **radius 5.0 m (10 m diameter)** to smash the ice palace
- Breaking props scores points, grows you, and drops one of 50 hats (24%); about half the
  time it also pops out a 2027 wish written by another player
- Hitting something bigger bounces you off and knocks snow loose
- The more you tilt, the faster you roll; dash briefly lifts that limit
- Bring the palace down → fireworks spell `Merry Christmas`, then the wish wall appears

---

## Quick start

### Just play

Open <https://snowball.sdgoods.ai>, pick “使用键盘开始游戏” (keyboard) or
“使用次元屏开始游戏” (badge) and select `Snowball` in the Bluetooth dialog.

### Run the web game locally

```bash
cd web
python3 -m http.server 8765      # then open http://localhost:8765
```

> Web Bluetooth only works on `https://` or `http://localhost` — opening `index.html`
> directly from the filesystem will not work.

### Build the firmware

Requires ESP-IDF **v5.5**:

```bash
cd firmware
idf.py set-target esp32s3
idf.py -B build_snowball build
python3 tools/pack_app.py -b build_snowball      # → dist/SNOWBALL_app.bin
```

Flash in single-app mode (app only, never touch bootloader / partition table):

```bash
esptool.py --chip esp32s3 -p /dev/cu.usbmodemXXXX write_flash 0x10000 build_snowball/SNOWBALL.bin
```

See [`firmware/docs/`](firmware/docs/) for the full environment guide (Chinese) and
[`firmware/AGENTS.md`](firmware/AGENTS.md) if you drive the repo with an AI coding assistant.

---

## BLE controller protocol

No proprietary app needed — the web page talks to the badge over Web Bluetooth:

| Item | Value |
|---|---|
| Device name | `Snowball` |
| Service | `8d5e0001-3c1a-4b7e-9f10-2c6d8a55e001` |
| Tilt (READ / NOTIFY) | `8d5e0002-…`, 8 bytes: `int16 ax/ay/az (mg)` + `u8 flags` + `u8 seq` |
| Cmd (WRITE) | `8d5e0003-…`, 1 byte: `'C'` zero at current pose, `'R'` reset |

`flags`: bit0 calibrated / bit1 connected / bit2 tap pulse (used as dash).
Raw gravity is sent, so feel and mapping can be tuned entirely in the web page.

---

## License and credits

- Code in `firmware/` and `web/` is released under the **Apache License 2.0** — see
  [LICENSE](LICENSE); ship [NOTICE](NOTICE) when redistributing. Names and trademarks are not
  covered by the code license — see [TRADEMARK.md](TRADEMARK.md) and [LICENSING.md](LICENSING.md).
- Third-party: three.js r160 (MIT), LVGL 8.3.11 (MIT), ESP-IDF 5.5 (Apache-2.0),
  Source Han Sans subset fonts (SIL OFL 1.1).
- `web/assets/bgm.mp3` is a demo asset and is **not** covered by Apache-2.0 — replace it for
  commercial use.
- Gameplay inspired by [genex.games/snowball](https://genex.games/snowball); this is an
  independent implementation, not affiliated with it.

---

Official website **<https://sdgoods.ai>**
