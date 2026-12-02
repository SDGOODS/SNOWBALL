/*
 * 谷仓共创计划 · 谷仓 SDGOODS 开放平台基础工程
 * 应用层示例
 * https://github.com/SDGOODS/SDGOODS-ESP32S3
 *
 * Copyright (c) 2026 深圳希德创新网络有限公司 (SDGOODS)
 * SPDX-License-Identifier: Apache-2.0
 *
 * 本文件属于应用层，以 Apache-2.0 发布：可自由商用、可闭源分发，
 * 只需保留本声明并携带 NOTICE 文件。详见 LICENSING.md。
 */

/*
 * SNOWBALL · 体感手柄（单应用固件，开机直入）
 *
 * 这块屏在「雪球」这个组合里不是游戏机，而是**手柄**：
 *   拿在手上左右 / 前后倾斜 → 通过 BLE 把倾角发给电脑上的网页游戏。
 *
 *   屏上只显示三件事，够用就好：
 *     · 中央的倾角盘：小白点跟着重力方向走（一眼看出自己在往哪偏）
 *     · R/P 数值：调试 / 对准零点用
 *     · BLE 状态：ADVERTISING（等电脑连）/ CONNECTED / STREAMING
 *   点一下倾角盘 = 以当前姿态为零点（"回中"）。
 *
 * 轴向依据（沿用南瓜3D 的真机结论，别凭直觉改）：
 *   ax = 屏幕法线（深度轴），ay/az = 屏幕平面内的两条轴。
 *   ⇒ 左右倾斜（绕法线转）用 atan2(平面内横向分量, 向上分量)；
 *     前后俯仰用 atan2(ax, 平面内模长)。
 */

#include "ui_snowball.h"

#include <math.h>
#include <stdio.h>

#include "esp_log.h"
#include "esp_timer.h"
#include "lvgl.h"
#include "sdgoods_board.h"
#include "snow_ctrl_ble.h"

LV_FONT_DECLARE(si_yuan_black_icon_16);

static const char *TAG = "snowball";

#define PAD_SIZE     158
#define DOT_SIZE     34
#define DOT_TRAVEL   50.0f     /* 满偏时圆点离中心的像素 */
#define SAMPLE_MS    20        /* IMU 采样 50Hz */
#define PUBLISH_MS   25        /* 蓝牙发包 40Hz */

static lv_obj_t *s_scr;
static lv_obj_t *s_dot;
static lv_obj_t *s_readout;
static lv_obj_t *s_status;
static sdgoods_tap_ctx_t s_pad_tap;

/* 零点是**重力单位向量**，不是欧拉角：与网页端同一套算法，屏上圆点才能和游戏里的球同向。
 * 欧拉角在平放/竖握时一个饱和一个退化（就是"球动、点不动"的根源）。 */
static float s_g0x, s_g0y, s_g0z;   /* 零点重力单位向量 */
static float s_fx, s_fz;            /* 前后轴 f̂ = normalize(ŷ × ĝ0)，y 分量恒为 0 */
static bool  s_zero_ok;
static float s_vx, s_vy;            /* 平滑后的控制量（-1..1） */
static bool  s_tap_pulse;
static uint8_t s_seq;
static int s_raw_ax, s_raw_ay, s_raw_az;

static int64_t s_last_imu_us;
static int64_t s_last_pub_us;
static int64_t s_last_serial_us;
static int64_t s_last_ui_us;
static int64_t s_last_log_us;

/* 轴向实测（2026-11-23 真机串口，别再猜）：
 *   ① 平放桌面： raw=(3,23,920) mg      ⇒ 重力压 +z，z = 背面法线
 *   ② 竖握举起： raw=(-950,-150,230) mg ⇒ 重力压 -x，x = 屏幕的「上」
 *   ③ 实际游戏握姿：u=(-0.92, +0.08, +0.38)，即竖握后仰约 22°
 *
 *   控制量与网页端**完全同一套**（否则球和点会不同向）：
 *       δ   = ĝ − ĝ0                       （相对回中姿态的重力偏移）
 *       左右 = −δy                          （实测 ŷ 指向屏幕左侧，取负）
 *       前后 = δ·f̂,  f̂ = normalize(ĝ0z, 0, −ĝ0x)
 *   满偏：左右 ±45°（sin45≈0.707）；前后后方按 25° 压缩（竖握后仰只剩 ~22° 行程）。
 */

static float clampf(float v, float lo, float hi)
{
    return v < lo ? lo : (v > hi ? hi : v);
}

static void capture_zero_from(float gx, float gy, float gz)
{
    s_g0x = gx;
    s_g0y = gy;
    s_g0z = gz;

    float fx = gz;
    float fz = -gx;
    const float fn = sqrtf(fx * fx + fz * fz);
    if (fn < 0.2f) {          /* 重力几乎压在 ±y 上（侧立）：前后轴退化，退回 +x */
        fx = 1.f;
        fz = 0.f;
    } else {
        fx /= fn;
        fz /= fn;
    }
    s_fx = fx;
    s_fz = fz;
    s_zero_ok = true;
    s_vx = 0.f;
    s_vy = 0.f;
    ESP_LOGI(TAG, "zero: g=(%.2f,%.2f,%.2f) f=(%.2f,%.2f)", gx, gy, gz, fx, fz);
}

static void calibrate_now(void)
{
    const float mag = sqrtf((float)s_raw_ax * (float)s_raw_ax +
                            (float)s_raw_ay * (float)s_raw_ay +
                            (float)s_raw_az * (float)s_raw_az);
    if (mag > 400.f && mag < 3000.f) {
        capture_zero_from((float)s_raw_ax / mag, (float)s_raw_ay / mag, (float)s_raw_az / mag);
    }
    s_tap_pulse = true;
    ESP_LOGI(TAG, "calibrated from raw (%d,%d,%d)", s_raw_ax, s_raw_ay, s_raw_az);
}

static void on_pad_tap(void *ud)
{
    (void)ud;
    calibrate_now();
}

static void imu_update(void)
{
    int ax, ay, az;
    if (!sdgoods_hw_accel(&ax, &ay, &az)) {
        return;
    }
    s_raw_ax = ax;
    s_raw_ay = ay;
    s_raw_az = az;

    const float mag = sqrtf((float)ax * (float)ax + (float)ay * (float)ay + (float)az * (float)az);
    if (mag < 400.f || mag > 3000.f) {
        return;                       /* 甩动/异常读数，别拿来算姿态 */
    }
    const float gx = (float)ax / mag, gy = (float)ay / mag, gz = (float)az / mag;

    if (!s_zero_ok) {
        capture_zero_from(gx, gy, gz);  /* 开机第一帧就是零点，拿起来再点一次盘校准 */
    }

    const float dax = gx - s_g0x, day = gy - s_g0y, daz = gz - s_g0z;
    const float fwd = dax * s_fx + daz * s_fz;

    const float vx = -day / 0.7071f;
    const float vy = (fwd >= 0.f) ? (fwd / 0.7071f) : (fwd / 0.4226f);

    /* EMA 平滑：50Hz 下 alpha=0.35 ≈ 60ms 时间常数，滤手抖但转向仍跟手 */
    s_vx += (clampf(vx, -1.f, 1.f) - s_vx) * 0.35f;
    s_vy += (clampf(vy, -1.f, 1.f) - s_vy) * 0.35f;
}

static void refresh_dot(void)
{
    static int last_x = 9999, last_y = 9999, last_r = 9999, last_p = 9999;
    float nx = s_vx;
    float ny = -s_vy;              /* 屏幕 y 向下：往前推 ⇒ 点往上 */
    const float len = sqrtf(nx * nx + ny * ny);
    if (len > 1.f) {          /* 斜向推到底时按模长归一，圆点不会顶出圆盘 */
        nx /= len;
        ny /= len;
    }
    const int x = (int)(nx * DOT_TRAVEL);
    const int y = (int)(ny * DOT_TRAVEL);

    /* 只在真的变了才动控件：LVGL 每次 align / set_text 都会让那块区域重绘，
     * 40Hz 无条件刷新会把 CPU 吃满（实测 61ms/帧 的 jank）。 */
    if (x != last_x || y != last_y) {
        last_x = x;
        last_y = y;
        lv_obj_align(s_dot, LV_ALIGN_CENTER, x, y);
    }

    const int r = (int)lroundf(s_vx * 100.f);
    const int p = (int)lroundf(s_vy * 100.f);
    if (r != last_r || p != last_p) {
        last_r = r;
        last_p = p;
        char buf[32];
        snprintf(buf, sizeof(buf), "X %+03d   Y %+03d", r, p);
        lv_label_set_text(s_readout, buf);
    }
}

static void refresh_status(void)
{
    if (snow_ble_connected()) {
        lv_label_set_text(s_status, snow_ble_subscribed() ? "BLE  STREAMING" : "BLE  CONNECTED");
        lv_obj_set_style_text_color(s_status, lv_color_hex(0x6FE3A6), 0);
    } else {
        lv_label_set_text(s_status, "BLE  ADVERTISING");
        lv_obj_set_style_text_color(s_status, lv_color_hex(0xE3B45C), 0);
    }
}

static void publish_tilt(bool also_serial)
{
    snow_tilt_pkt_t pkt;
    pkt.ax_mg = (int16_t)clampf((float)s_raw_ax, -4000.f, 4000.f);
    pkt.ay_mg = (int16_t)clampf((float)s_raw_ay, -4000.f, 4000.f);
    pkt.az_mg = (int16_t)clampf((float)s_raw_az, -4000.f, 4000.f);
    pkt.flags = (uint8_t)((s_zero_ok ? 0x01 : 0x00) | (snow_ble_connected() ? 0x02 : 0x00) |
                          (s_tap_pulse ? 0x04 : 0x00));
    pkt.seq = s_seq++;
    snow_ble_publish(&pkt);

    /* USB 备用通道：`S <ax> <ay> <az> <flags> <seq>`（mg）
     * 网页用 Web Serial 读同一串口，按行解析（插着线就能玩，不依赖蓝牙）。
     * 行首 "S " 是判据前缀，日志行不会被误认。
     * ⚠️ 截屏也走这条串口：传输期间必须停写，否则这些字节会插进 JPEG 中间，
     *    电脑端收下来的图会横向撕裂（sdgoods_screenshot_busy() 为真时静默跳过）。 */
    if (also_serial && !sdgoods_screenshot_busy()) {
        printf("S %d %d %d %u %u\n", (int)pkt.ax_mg, (int)pkt.ay_mg, (int)pkt.az_mg,
               (unsigned)pkt.flags, (unsigned)pkt.seq);
        fflush(stdout);
    }
    s_tap_pulse = false;
}

static void on_menu_exit(void)
{
    s_scr = NULL;
    s_dot = NULL;
    s_readout = NULL;
    s_status = NULL;
    ESP_LOGI(TAG, "exit");
}

void ui_snowball_start(void)
{
    if (s_scr) {
        lv_scr_load(s_scr);
        return;
    }

    snow_ble_start();

    s_scr = lv_obj_create(NULL);
    lv_obj_clear_flag(s_scr, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_set_style_bg_color(s_scr, lv_color_hex(0x070C18), 0);
    lv_obj_set_style_bg_grad_color(s_scr, lv_color_hex(0x101E3C), 0);
    lv_obj_set_style_bg_grad_dir(s_scr, LV_GRAD_DIR_VER, 0);
    lv_obj_set_style_bg_opa(s_scr, LV_OPA_COVER, 0);
    /* RGB565 下渐变会出现条带，开抖动（平台红线：渐变必须 dither） */
    lv_obj_set_style_bg_dither_mode(s_scr, LV_DITHER_ORDERED, 0);

    lv_obj_t *title = lv_label_create(s_scr);
    lv_label_set_text(title, "SNOWBALL");
    lv_obj_set_style_text_font(title, &lv_font_montserrat_28, 0);
    lv_obj_set_style_text_color(title, lv_color_hex(0xEAF4FF), 0);
    lv_obj_set_style_text_letter_space(title, 3, 0);
    lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 58);

    lv_obj_t *sub = lv_label_create(s_scr);
    lv_label_set_text(sub, "TILT CONTROLLER");
    lv_obj_set_style_text_font(sub, &lv_font_montserrat_14, 0);
    lv_obj_set_style_text_color(sub, lv_color_hex(0x6E88B8), 0);
    lv_obj_set_style_text_letter_space(sub, 2, 0);
    lv_obj_align(sub, LV_ALIGN_TOP_MID, 0, 98);

    /* ---- 倾角盘 ---- */
    lv_obj_t *pad = lv_obj_create(s_scr);
    lv_obj_set_size(pad, PAD_SIZE, PAD_SIZE);
    lv_obj_set_style_radius(pad, LV_RADIUS_CIRCLE, 0);
    lv_obj_set_style_bg_color(pad, lv_color_hex(0x0A1730), 0);
    lv_obj_set_style_bg_opa(pad, LV_OPA_COVER, 0);
    lv_obj_set_style_border_width(pad, 2, 0);
    lv_obj_set_style_border_color(pad, lv_color_hex(0x2B4C7E), 0);
    lv_obj_clear_flag(pad, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_align(pad, LV_ALIGN_TOP_MID, 0, 122);

    lv_obj_t *hline = lv_obj_create(pad);
    lv_obj_set_size(hline, 108, 1);
    lv_obj_set_style_bg_color(hline, lv_color_hex(0x1E355C), 0);
    lv_obj_set_style_border_width(hline, 0, 0);
    lv_obj_set_style_radius(hline, 0, 0);
    lv_obj_center(hline);

    lv_obj_t *vline = lv_obj_create(pad);
    lv_obj_set_size(vline, 1, 108);
    lv_obj_set_style_bg_color(vline, lv_color_hex(0x1E355C), 0);
    lv_obj_set_style_border_width(vline, 0, 0);
    lv_obj_set_style_radius(vline, 0, 0);
    lv_obj_center(vline);

    s_dot = lv_obj_create(pad);
    lv_obj_set_size(s_dot, DOT_SIZE, DOT_SIZE);
    lv_obj_set_style_radius(s_dot, LV_RADIUS_CIRCLE, 0);
    lv_obj_set_style_bg_color(s_dot, lv_color_hex(0xF4FAFF), 0);
    lv_obj_set_style_bg_grad_color(s_dot, lv_color_hex(0xC7DEFB), 0);
    lv_obj_set_style_bg_grad_dir(s_dot, LV_GRAD_DIR_VER, 0);
    lv_obj_set_style_border_width(s_dot, 2, 0);
    lv_obj_set_style_border_color(s_dot, lv_color_hex(0xBFDBFF), 0);
    lv_obj_set_style_outline_width(s_dot, 8, 0);
    lv_obj_set_style_outline_color(s_dot, lv_color_hex(0x3C6BA8), 0);
    lv_obj_set_style_outline_opa(s_dot, LV_OPA_40, 0);
    lv_obj_center(s_dot);

    s_readout = lv_label_create(s_scr);
    lv_label_set_text(s_readout, "X +000  Y +000");
    lv_obj_set_style_text_font(s_readout, &lv_font_montserrat_14, 0);
    lv_obj_set_style_text_color(s_readout, lv_color_hex(0x7FA0D8), 0);
    lv_obj_align(s_readout, LV_ALIGN_TOP_MID, 0, 288);

    /* 点倾角盘 = 回中 */
    sdgoods_tap_bind(pad, &s_pad_tap, on_pad_tap, NULL);

    s_status = lv_label_create(s_scr);
    lv_label_set_text(s_status, "BLE  ADVERTISING");
    lv_obj_set_style_text_font(s_status, &lv_font_montserrat_14, 0);
    lv_obj_set_style_text_color(s_status, lv_color_hex(0xE3B45C), 0);
    lv_obj_set_style_text_letter_space(s_status, 1, 0);
    lv_obj_align(s_status, LV_ALIGN_TOP_MID, 0, 314);

    lv_obj_t *hint = lv_label_create(s_scr);
    lv_label_set_text(hint, "TAP PAD TO ZERO");
    lv_obj_set_style_text_font(hint, &lv_font_montserrat_14, 0);
    lv_obj_set_style_text_color(hint, lv_color_hex(0x4D648C), 0);
    lv_obj_align(hint, LV_ALIGN_TOP_MID, 0, 338);

    lv_scr_load(s_scr);

    /* ★★★ 接入标准应用框架（两行，顺序别改）★★★ */
    sdgoods_app_shell_bind(s_scr);
    sdgoods_app_shell_set_exit_cb(on_menu_exit);

    s_last_imu_us = 0;
    s_last_pub_us = 0;
    s_last_ui_us = 0;
    s_last_log_us = 0;
    s_last_serial_us = 0;
    s_vx = 0.f;
    s_vy = 0.f;
    s_zero_ok = false;

    ESP_LOGI(TAG, "start (pad=%dpx, publish=%dHz)", PAD_SIZE, 1000 / PUBLISH_MS);
}

void ui_snowball_poll(void)
{
    if (!s_scr) {
        return;
    }

    const int64_t now = esp_timer_get_time();

    if (now - s_last_imu_us >= (int64_t)SAMPLE_MS * 1000) {
        s_last_imu_us = now;
        imu_update();
    }

    if (now - s_last_ui_us >= 50 * 1000) {
        s_last_ui_us = now;
        refresh_dot();

        const char cmd = snow_ble_take_cmd();
        if (cmd == 'C') {
            calibrate_now();
        } else if (cmd == 'R') {
            s_zero_ok = false;      /* 下一帧重新采零点 */
            ESP_LOGI(TAG, "zero reset");
        }
    }

    const bool serial_due = (now - s_last_serial_us >= 40 * 1000);
    if (serial_due) {
        s_last_serial_us = now;
    }

    if (now - s_last_pub_us >= (int64_t)PUBLISH_MS * 1000) {
        s_last_pub_us = now;
        refresh_status();
        publish_tilt(serial_due);
    }

    if (now - s_last_log_us >= 1000 * 1000) {
        s_last_log_us = now;
        ESP_LOGI(TAG, "imu raw=(%d,%d,%d) mg roll=%.1f pitch=%.1f cal=%d conn=%d sub=%d",
                 s_raw_ax, s_raw_ay, s_raw_az, (int)lroundf(s_vx * 100.f), (int)lroundf(s_vy * 100.f),
                 (int)s_zero_ok, (int)snow_ble_connected(), (int)snow_ble_subscribed());
    }
}
