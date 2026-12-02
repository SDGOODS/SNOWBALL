/*
 * SNOWBALL · 谷仓次元屏体感手柄（BLE GATT 服务端）
 *
 * 设备扮演一个「两轴倾角传感器」：
 *   Service  8d5e0001-3c1a-4b7e-9f10-2c6d8a55e001
 *   Tilt    8d5e0002-...  READ | NOTIFY   8 字节：int16 ax/ay/az(mg) / u8 flags / u8 seq
 *   Cmd     8d5e0003-...  WRITE        1 字节：'C' 校准（以当前姿态为零点），'R' 复位零点
 *
 * 网页端（Web Bluetooth）按 service UUID 过滤即可发现；不需要配对/绑定。
 * 连接后请求 7.5–15ms 的连接间隔，保证 30–50Hz 的倾角流延迟够低。
 */
#pragma once

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* 重力包（与网页端约定，小端）：三轴加速度，单位 mg（±4g 量程）
 * 直接发原始重力而不是角度 —— 轴向换算放在网页端，改映射不用重新刷固件。 */
typedef struct __attribute__((packed)) {
    int16_t ax_mg;
    int16_t ay_mg;
    int16_t az_mg;
    uint8_t flags;   /* bit0=设备侧已回中  bit1=已连接  bit2=点按脉冲 */
    uint8_t seq;
} snow_tilt_pkt_t;   /* 8 字节 */

/* 启动 BLE（幂等）：起广播、等连接。内部自建任务，不阻塞调用者。 */
void snow_ble_start(void);

bool snow_ble_connected(void);

/* 有没有客户端打开过倾角通知（CCCD）。 */
bool snow_ble_subscribed(void);

/* 发一包倾角。未连接/未订阅时直接丢弃（静默，不阻塞）。 */
void snow_ble_publish(const snow_tilt_pkt_t *pkt);

/* 取走「最近一次网页下发的命令」，无命令返回 0。 */
char snow_ble_take_cmd(void);

#ifdef __cplusplus
}
#endif
