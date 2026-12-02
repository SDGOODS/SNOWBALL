# 固件 · 雪球体感手柄

谷仓次元屏上的单应用固件：开机直入倾角盘界面，把 IMU 重力向量通过 BLE 实时发给网页端。
基于上游开源工程 [SDGOODS-ESP32S3](https://github.com/SDGOODS/SDGOODS-ESP32S3) 的平台层。

## 这一层加了什么

| 文件 | 作用 |
|---|---|
| `main/apps/ui_snowball.c` | 手柄界面：倾角盘、R/P 读数、BLE 状态；IMU 采样 50Hz、发包 40Hz |
| `main/apps/snow_ctrl_ble.c` | Bluedroid GATTS：广播 + 倾角 notify + 校准命令 |
| `components/sdgoods_board/src/sdgoods_hw_info.c` | 增补 `sdgoods_hw_accel()`（QMI8658） |

其余（屏幕/触摸驱动、LVGL 移植、电源键、音频、截屏、app shell、分区表、工具）均来自上游。

## 编译

需要 ESP-IDF **v5.5**：

```bash
idf.py set-target esp32s3
idf.py -B build_snowball build
python3 tools/pack_app.py -b build_snowball      # → dist/SNOWBALL_app.bin（单应用包）
```

- 设备目标与分区表写在 `sdkconfig.defaults`（32MB Flash / Octal PSRAM / 4 个 app 槽），
  所以 `set-target` 之后不需要再手改配置。
- 中文字库与 Wi-Fi 协议栈默认关闭（`CONFIG_SDGOODS_UI_ZH=n` / `CONFIG_SDGOODS_WIFI=n`），
  固件约 1.0MB；需要中文界面或联网能力时在 `menuconfig` 里打开这两项即可。

## 烧录

单应用模式，**只写 app 到 `0x10000`**，不要动 bootloader 与分区表
（`0x8000` 是启动器运行期的 16 槽动态表）：

```bash
esptool.py --chip esp32s3 -p /dev/cu.usbmodemXXXX write_flash 0x10000 build_snowball/SNOWBALL.bin
```

想回到多应用（启动器）模式：把启动器镜像写回 `0x10000`，NVS 与 appdata 不受影响。

## 上机自检

```bash
python3 tools/screenshot_recv.py -t -p /dev/cu.usbmodemXXXX -o shot.jpg
```

串口日志里应看到 `advertising as "Snowball"`，倾角盘上的状态从 `ADVERTISING` 变成
`CONNECTED` / `STREAMING`。点一下倾角盘即以当前姿态回中。

## 接口与文档

- BLE 协议（Service / 特征 / 字节布局）见根目录 [README](../README.md#体感手柄协议ble-gatt)
- 架构、编译环境、发布流程、App SDK： [`docs/`](docs/)
- AI 编程助手请先读 [`AGENTS.md`](AGENTS.md)

## 许可

与上游一致，**Apache-2.0**，见根目录 [LICENSE](../LICENSE) 与 [NOTICE](../NOTICE)。
