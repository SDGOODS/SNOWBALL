/*
 * 谷仓共创计划 · 谷仓 SDGOODS 开放平台基础工程
 * 平台层（板级支持包 BSP）
 * https://github.com/SDGOODS/SDGOODS-ESP32S3
 *
 * Copyright (c) 2026 深圳希德创新网络有限公司 (SDGOODS)
 * SPDX-License-Identifier: Apache-2.0
 *
 * Wi-Fi 关闭时的空实现（CONFIG_SDGOODS_WIFI=n）。
 *
 * 为什么保留同一套符号：`main.c` 的开机流程、`sdgoods_audio.c` 的「录音时让射频安静」
 * 都调用 sdgoods_wifi_*。纯蓝牙应用把整条 Wi-Fi 协议栈裁掉时，这些调用点不应该
 * 到处加 #if —— 换成这里的空实现，调用方一行都不用改，行为是「没有 Wi-Fi，也无需管它」。
 * 链接期如果哪里还偷偷依赖真实实现，会直接报 undefined，不会静默半残。
 */

#include "sdgoods_wifi.h"

#include "esp_log.h"

static const char *TAG = "wifi";
static bool s_warned = false;

esp_err_t sdgoods_wifi_init(void)
{
    if (!s_warned) {
        s_warned = true;
        ESP_LOGW(TAG, "Wi-Fi 已在编译期裁掉（CONFIG_SDGOODS_WIFI=n）");
    }
    return ESP_OK;
}

int sdgoods_wifi_list(char names[][SDGOODS_WIFI_NAME_MAX + 1], size_t max_n)
{
    (void)names;
    (void)max_n;
    return 0;   /* 扫不到任何热点 */
}

esp_err_t sdgoods_wifi_apply_tx_power(void)
{
    return ESP_OK;   /* 没有射频，无功率可压 */
}

esp_err_t sdgoods_wifi_rf_quiet(bool quiet)
{
    (void)quiet;
    return ESP_OK;
}
