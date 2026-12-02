/*
 * SNOWBALL · 谷仓次元屏体感手柄（BLE GATT 服务端）实现
 *
 * 用 Bluedroid GATTS（平台 sdkconfig 已开 CONFIG_BT_BLUEDROID_ENABLED）。
 * 属性表用 create_attr_tab 一次性建好，避免手写 6 次 add_char 的句柄竞态。
 *
 * ⚠️ 三条硬约束（改之前先看）：
 *   ① esp_bt_controller / bluedroid 初始化要 4KB 以上栈 ⇒ 单独任务里做，
 *      app_main（3.5KB）里直接初始化会 stack overflow。
 *   ② 128-bit UUID 在 esp_bt_uuid_t 里是**小端**（字符串倒着填），
 *      网页端看到的是正序字符串；填反了浏览器就找不到服务。
 *   ③ 广播包 31 字节：flags(3) + 128-bit UUID(18) = 21，名字放 scan response，
 *      否则超长会被控制器静默截断，手机/电脑上看不到名字。
 */

#include "snow_ctrl_ble.h"

#include <string.h>

#include "esp_bt.h"
#include "esp_bt_main.h"
#include "esp_gap_ble_api.h"
#include "esp_gatt_common_api.h"
#include "esp_gatts_api.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static const char *TAG = "snow_ble";

#define SNOW_DEV_NAME "Snowball"

/* 128-bit UUID（小端字节序，对应字符串 8d5e000X-3c1a-4b7e-9f10-2c6d8a55e001） */
static const uint8_t SVC_UUID[16]  = { 0x01, 0xe0, 0x55, 0x8a, 0x6d, 0x2c, 0x10, 0x9f,
                                       0x7e, 0x4b, 0x1a, 0x3c, 0x01, 0x00, 0x5e, 0x8d };
/* ⚠️ 小端序：**整段倒着填**。字符串 8d5e0002-3c1a-4b7e-9f10-2c6d8a55e001
 * 对应的字节是 8d 5e 00 02 | 3c 1a | 4b 7e | 9f 10 | 2c 6d 8a 55 e0 01，
 * 倒过来才是下面这个数组。曾经把"第 2 段改成 2"填成 8d5e0001-…-e002，
 * 结果浏览器报 NotFoundError: No Characteristics matching UUID …0002…e001。 */
static const uint8_t TILT_UUID[16] = { 0x01, 0xe0, 0x55, 0x8a, 0x6d, 0x2c, 0x10, 0x9f,
                                       0x7e, 0x4b, 0x1a, 0x3c, 0x02, 0x00, 0x5e, 0x8d };
static const uint8_t CMD_UUID[16]  = { 0x01, 0xe0, 0x55, 0x8a, 0x6d, 0x2c, 0x10, 0x9f,
                                       0x7e, 0x4b, 0x1a, 0x3c, 0x03, 0x00, 0x5e, 0x8d };

/* ---- 属性表索引 ---- */
enum {
    IDX_SVC = 0,
    IDX_TILT_DECL,
    IDX_TILT_VAL,
    IDX_TILT_CFG,
    IDX_CMD_DECL,
    IDX_CMD_VAL,
    IDX_NB,
};

static const uint16_t s_prim_svc_uuid   = ESP_GATT_UUID_PRI_SERVICE;    /* 0x2800 */
static const uint16_t s_char_decl_uuid  = ESP_GATT_UUID_CHAR_DECLARE;  /* 0x2803 */
static const uint16_t s_cccd_uuid       = ESP_GATT_UUID_CHAR_CLIENT_CONFIG;

static const uint8_t s_tilt_props = ESP_GATT_CHAR_PROP_BIT_READ | ESP_GATT_CHAR_PROP_BIT_NOTIFY;
static const uint8_t s_cmd_props  = ESP_GATT_CHAR_PROP_BIT_WRITE | ESP_GATT_CHAR_PROP_BIT_WRITE_NR;

/* ⚠️ 长度必须与 snow_tilt_pkt_t 一致：属性表按 max_length 截断，
 * 包比它长时 send_indicate 会被拒（表现为网页端"连上了但一包数据都没有"）。 */
static uint8_t s_tilt_value[sizeof(snow_tilt_pkt_t)] = { 0 };
_Static_assert(sizeof(snow_tilt_pkt_t) == 8, "tilt packet 必须是 8 字节（网页端按 8 解析）");
static uint8_t s_cccd_value[2] = { 0, 0 };
static uint8_t s_cmd_value[1] = { 0 };

static const esp_gatts_attr_db_t s_gatt_db[IDX_NB] = {
    [IDX_SVC] = { { ESP_GATT_AUTO_RSP },
                  { ESP_UUID_LEN_16, (uint8_t *)&s_prim_svc_uuid, ESP_GATT_PERM_READ,
                    ESP_UUID_LEN_128, ESP_UUID_LEN_128, (uint8_t *)SVC_UUID } },

    [IDX_TILT_DECL] = { { ESP_GATT_AUTO_RSP },
                        { ESP_UUID_LEN_16, (uint8_t *)&s_char_decl_uuid, ESP_GATT_PERM_READ,
                          1, 1, (uint8_t *)&s_tilt_props } },
    [IDX_TILT_VAL] = { { ESP_GATT_AUTO_RSP },
                       { ESP_UUID_LEN_128, (uint8_t *)TILT_UUID, ESP_GATT_PERM_READ,
                         sizeof(s_tilt_value), sizeof(s_tilt_value), s_tilt_value } },
    [IDX_TILT_CFG] = { { ESP_GATT_AUTO_RSP },
                       { ESP_UUID_LEN_16, (uint8_t *)&s_cccd_uuid,
                         ESP_GATT_PERM_READ | ESP_GATT_PERM_WRITE,
                         sizeof(s_cccd_value), sizeof(s_cccd_value), s_cccd_value } },

    [IDX_CMD_DECL] = { { ESP_GATT_AUTO_RSP },
                       { ESP_UUID_LEN_16, (uint8_t *)&s_char_decl_uuid, ESP_GATT_PERM_READ,
                         1, 1, (uint8_t *)&s_cmd_props } },
    [IDX_CMD_VAL] = { { ESP_GATT_AUTO_RSP },
                      { ESP_UUID_LEN_128, (uint8_t *)CMD_UUID, ESP_GATT_PERM_WRITE,
                        1, 1, s_cmd_value } },
};

static esp_gatt_if_t s_gatts_if = ESP_GATT_IF_NONE;
static uint16_t s_conn_id = 0xFFFF;
static uint16_t s_tilt_handle;
static uint16_t s_cccd_handle;
static uint16_t s_cmd_handle;

static volatile bool s_connected;
static volatile bool s_subscribed;
static volatile char s_cmd;

static bool s_adv_cfg_done;
static bool s_rsp_cfg_done;

static esp_ble_adv_params_t s_adv_params = {
    .adv_int_min       = 0x20,   /* 20ms */
    .adv_int_max       = 0x30,
    .adv_type          = ADV_TYPE_IND,
    .own_addr_type     = BLE_ADDR_TYPE_PUBLIC,
    .channel_map       = ADV_CHNL_ALL,
    .adv_filter_policy = ADV_FILTER_ALLOW_SCAN_ANY_CON_ANY,
};

static esp_ble_adv_data_t s_adv_data = {
    .set_scan_rsp        = false,
    .include_name        = false,
    .include_txpower     = false,
    .min_interval        = 0x0006,
    .max_interval        = 0x0010,
    .appearance          = 0,
    .manufacturer_len    = 0,
    .p_manufacturer_data = NULL,
    .service_data_len    = 0,
    .p_service_data      = NULL,
    .service_uuid_len    = sizeof(SVC_UUID),
    .p_service_uuid      = (uint8_t *)SVC_UUID,
    .flag = (ESP_BLE_ADV_FLAG_GEN_DISC | ESP_BLE_ADV_FLAG_BREDR_NOT_SPT),
};

static esp_ble_adv_data_t s_scan_rsp = {
    .set_scan_rsp        = true,
    .include_name        = true,
    .include_txpower     = false,
    .min_interval        = 0x0006,
    .max_interval        = 0x0010,
    .appearance          = 0,
    .manufacturer_len    = 0,
    .p_manufacturer_data = NULL,
    .service_data_len    = 0,
    .p_service_data      = NULL,
    .service_uuid_len    = 0,
    .p_service_uuid      = NULL,
    .flag = 0,
};

static void start_advertising(void)
{
    if (s_gatts_if == ESP_GATT_IF_NONE) {
        return;
    }
    esp_ble_gap_start_advertising(&s_adv_params);
}

static void gap_cb(esp_gap_ble_cb_event_t event, esp_ble_gap_cb_param_t *param)
{
    switch (event) {
    case ESP_GAP_BLE_ADV_DATA_SET_COMPLETE_EVT:
        s_adv_cfg_done = true;
        esp_ble_gap_config_adv_data(&s_scan_rsp);
        break;
    case ESP_GAP_BLE_SCAN_RSP_DATA_SET_COMPLETE_EVT:
        s_rsp_cfg_done = true;
        if (s_adv_cfg_done && s_rsp_cfg_done) {
            start_advertising();
        }
        break;
    case ESP_GAP_BLE_ADV_START_COMPLETE_EVT:
        if (param->adv_start_cmpl.status == ESP_BT_STATUS_SUCCESS) {
            ESP_LOGI(TAG, "advertising as \"%s\" (service 8d5e0001-...)", SNOW_DEV_NAME);
        } else {
            ESP_LOGE(TAG, "adv start failed: %d", param->adv_start_cmpl.status);
        }
        break;
    case ESP_GAP_BLE_ADV_STOP_COMPLETE_EVT:
        ESP_LOGI(TAG, "adv stopped");
        break;
    default:
        break;
    }
}

static void gatts_cb(esp_gatts_cb_event_t event, esp_gatt_if_t gatts_if,
                     esp_ble_gatts_cb_param_t *param)
{
    switch (event) {
    case ESP_GATTS_REG_EVT:
        if (param->reg.status != ESP_GATT_OK) {
            ESP_LOGE(TAG, "app register failed: %d", param->reg.status);
            return;
        }
        s_gatts_if = gatts_if;
        esp_ble_gap_set_device_name(SNOW_DEV_NAME);
        esp_ble_gatts_create_attr_tab(s_gatt_db, gatts_if, IDX_NB, 0);
        break;

    case ESP_GATTS_CREAT_ATTR_TAB_EVT:
        if (param->add_attr_tab.status != ESP_GATT_OK) {
            ESP_LOGE(TAG, "create attr tab failed: %d", param->add_attr_tab.status);
            return;
        }
        if (param->add_attr_tab.num_handle != IDX_NB) {
            ESP_LOGE(TAG, "attr tab handles %d != %d", param->add_attr_tab.num_handle, IDX_NB);
            return;
        }
        s_tilt_handle = param->add_attr_tab.handles[IDX_TILT_VAL];
        s_cccd_handle = param->add_attr_tab.handles[IDX_TILT_CFG];
        s_cmd_handle  = param->add_attr_tab.handles[IDX_CMD_VAL];
        ESP_LOGI(TAG, "attr tab ok: tilt=%d cccd=%d cmd=%d",
                 s_tilt_handle, s_cccd_handle, s_cmd_handle);
        esp_ble_gatts_start_service(param->add_attr_tab.handles[IDX_SVC]);
        break;

    case ESP_GATTS_START_EVT:
        ESP_LOGI(TAG, "service started (handle %d)", param->start.service_handle);
        esp_ble_gap_config_adv_data(&s_adv_data);
        break;

    case ESP_GATTS_CONNECT_EVT: {
        s_connected = true;
        s_conn_id = param->connect.conn_id;
        ESP_LOGI(TAG, "client connected (conn_id=%d)", s_conn_id);
        /* 低延迟连接参数：7.5–15ms，超时 4s */
        esp_ble_conn_update_params_t cp = { 0 };
        memcpy(cp.bda, param->connect.remote_bda, sizeof(cp.bda));
        cp.min_int = 0x06;
        cp.max_int = 0x0C;
        cp.latency = 0;
        cp.timeout = 400;
        esp_ble_gap_update_conn_params(&cp);
        break;
    }

    case ESP_GATTS_DISCONNECT_EVT:
        s_connected = false;
        s_subscribed = false;
        s_conn_id = 0xFFFF;
        ESP_LOGI(TAG, "client disconnected (reason 0x%02x), re-advertising",
                 param->disconnect.reason);
        start_advertising();
        break;

    case ESP_GATTS_MTU_EVT:
        ESP_LOGI(TAG, "mtu=%d", param->mtu.mtu);
        break;

    case ESP_GATTS_WRITE_EVT:
        if (param->write.handle == s_cccd_handle && param->write.len >= 2) {
            const uint16_t v = (uint16_t)(param->write.value[0] | (param->write.value[1] << 8));
            s_subscribed = (v & 0x0001) != 0;
            ESP_LOGI(TAG, "notify %s", s_subscribed ? "on" : "off");
        } else if (param->write.handle == s_cmd_handle && param->write.len >= 1) {
            s_cmd = (char)param->write.value[0];
            ESP_LOGI(TAG, "cmd '%c'", s_cmd);
        }
        if (param->write.need_rsp) {
            esp_ble_gatts_send_response(gatts_if, param->write.conn_id, param->write.trans_id,
                                        ESP_GATT_OK, NULL);
        }
        break;

    default:
        break;
    }
}

static void ble_task(void *arg)
{
    (void)arg;

    ESP_ERROR_CHECK(esp_bt_controller_mem_release(ESP_BT_MODE_CLASSIC_BT));

    esp_bt_controller_config_t cfg = BT_CONTROLLER_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bt_controller_init(&cfg));
    ESP_ERROR_CHECK(esp_bt_controller_enable(ESP_BT_MODE_BLE));
    ESP_ERROR_CHECK(esp_bluedroid_init());
    ESP_ERROR_CHECK(esp_bluedroid_enable());

    ESP_ERROR_CHECK(esp_ble_gatts_register_callback(gatts_cb));
    ESP_ERROR_CHECK(esp_ble_gap_register_callback(gap_cb));
    ESP_ERROR_CHECK(esp_ble_gatts_app_register(0));
    esp_ble_gatt_set_local_mtu(185);

    ESP_LOGI(TAG, "ble stack up");
    vTaskDelete(NULL);
}

void snow_ble_start(void)
{
    static bool started;
    if (started) {
        return;
    }
    started = true;
    xTaskCreate(ble_task, "snow_ble", 8192, NULL, 6, NULL);
}

bool snow_ble_connected(void)
{
    return s_connected;
}

bool snow_ble_subscribed(void)
{
    return s_subscribed;
}

void snow_ble_publish(const snow_tilt_pkt_t *pkt)
{
    if (!pkt || !s_connected || !s_subscribed || s_gatts_if == ESP_GATT_IF_NONE) {
        return;
    }
    esp_ble_gatts_send_indicate(s_gatts_if, s_conn_id, s_tilt_handle,
                                sizeof(*pkt), (uint8_t *)pkt, false);
}

char snow_ble_take_cmd(void)
{
    const char c = s_cmd;
    s_cmd = 0;
    return c;
}
