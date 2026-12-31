#include "proto_fb.h"
#include "bt_task.h"
#include "ext_cfg.h"
#include "perkey.h"
#include "../bled/bled.h"
#include "via.h"
#include "version.h"
#include <string.h>

extern bool is_charging(void);
extern bool is_fully_charged(void);

static inline void put_u16_le(uint8_t *dst, uint16_t val) {
    dst[0] = (uint8_t)(val & 0xFFU);
    dst[1] = (uint8_t)((val >> 8) & 0xFFU);
}

static inline void put_u32_le(uint8_t *dst, uint32_t val) {
    dst[0] = (uint8_t)(val & 0xFFU);
    dst[1] = (uint8_t)((val >> 8) & 0xFFU);
    dst[2] = (uint8_t)((val >> 16) & 0xFFU);
    dst[3] = (uint8_t)((val >> 24) & 0xFFU);
}

static inline uint16_t get_u16_le(const uint8_t *src) {
    return (uint16_t)src[0] | ((uint16_t)src[1] << 8);
}

static inline uint32_t get_u32_le(const uint8_t *src) {
    return (uint32_t)src[0] | ((uint32_t)src[1] << 8) | ((uint32_t)src[2] << 16) | ((uint32_t)src[3] << 24);
}

static void pack_cfg(uint8_t *out) {
    out[0]  = dev_info.bled_mode;
    out[1]  = dev_info.bled_color;
    out[2]  = ext_cfg.bled_val;
    out[3]  = ext_cfg.bled_speed;
    out[4]  = dev_info.sled_mode;
    out[5]  = dev_info.sled_color;
    out[6]  = ext_cfg.sled_val;
    out[7]  = ext_cfg.sled_speed;
    out[8]  = ext_cfg.ind_mode;
    out[9]  = ext_cfg.ind_color_idx;
    out[10] = ext_cfg.ind_r;
    out[11] = ext_cfg.ind_g;
    out[12] = ext_cfg.ind_b;
    out[13] = ext_cfg.react_mode;
    out[14] = ext_cfg.led_off_min;
    out[15] = ext_cfg.deep_sleep_min;
    out[16] = ext_cfg.per_key_enable;
    out[17] = ext_cfg.per_key_profile;
    out[18] = ext_cfg.per_key_opaque;
}

static uint8_t handle_set_cfg(const uint8_t *req, uint8_t *resp) {
    uint8_t  persist = req[2];
    uint16_t mask    = get_u16_le(&req[3]);

    if (persist > 1) {
        return PROTO_FB_ERR_INVALID_ARG;
    }

    // Validate all masked fields before mutating any state.
    if ((mask & (1U << 0)) && req[5] >= BLED_MODE_COUNT) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 1)) && (req[6] < COLOR_RED || req[6] >= COLOR_COUNT)) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 2)) && req[7] > RGB_MATRIX_MAXIMUM_BRIGHTNESS) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 4)) && req[9] >= SLED_MODE_COUNT) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 5)) && req[10] >= COLOR_COUNT) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 6)) && req[11] > RGB_MATRIX_MAXIMUM_BRIGHTNESS) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 8)) && req[13] >= IND_MODE_COUNT) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 9)) && req[14] >= SI2911_IND_PRESET_COUNT && req[14] != SI2911_IND_COLOR_CUSTOM) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 10)) && req[18] >= REACT_MODE_COUNT) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 13)) && req[21] > 1) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 14)) && req[22] >= PK_MAX_PROFILES) return PROTO_FB_ERR_INVALID_ARG;
    if ((mask & (1U << 15)) && req[23] > 1) return PROTO_FB_ERR_INVALID_ARG;

    if (mask & (1U << 0)) dev_info.bled_mode = req[5];
    if (mask & (1U << 1)) dev_info.bled_color = req[6];
    if (mask & (1U << 2)) ext_cfg.bled_val = req[7];
    if (mask & (1U << 3)) ext_cfg.bled_speed = req[8];
    if (mask & (1U << 4)) dev_info.sled_mode = req[9];
    if (mask & (1U << 5)) dev_info.sled_color = req[10];
    if (mask & (1U << 6)) ext_cfg.sled_val = req[11];
    if (mask & (1U << 7)) ext_cfg.sled_speed = req[12];
    if (mask & (1U << 8)) ext_cfg.ind_mode = req[13];
    if (mask & (1U << 9)) {
        if (req[14] == SI2911_IND_COLOR_CUSTOM) {
            ext_cfg.ind_color_idx = SI2911_IND_COLOR_CUSTOM;
            ext_cfg.ind_r         = req[15];
            ext_cfg.ind_g         = req[16];
            ext_cfg.ind_b         = req[17];
        } else {
            ext_cfg_apply_ind_preset(req[14]);
        }
    }
    if (mask & (1U << 10)) ext_cfg.react_mode = req[18];
    if (mask & (1U << 11)) ext_cfg.led_off_min = req[19];
    if (mask & (1U << 12)) ext_cfg.deep_sleep_min = req[20];
    if (mask & (1U << 13)) ext_cfg.per_key_enable = req[21];
    if (mask & (1U << 14)) ext_cfg.per_key_profile = req[22];
    if (mask & (1U << 15)) ext_cfg.per_key_opaque = req[23];

    if (mask & ((1U << 13) | (1U << 14))) {
        perkey_invalidate_cache();
    }

    if (persist) {
        if (mask & 0x0033U) {
            eeconfig_update_user(dev_info.raw);
        }
        if (mask & 0xFFCCU) {
            ext_cfg_save();
        }
    }

    pack_cfg(&resp[3]);
    return PROTO_FB_OK;
}

void proto_fb_handle(uint8_t *data, uint8_t length) {
    if (length < 32) {
        if (length > 0) {
            data[0] = id_unhandled;
        }
        return;
    }

    uint8_t req[32];
    memcpy(req, data, 32);

    uint8_t cmd    = req[1];
    uint8_t status = PROTO_FB_OK;

    memset(data, 0, length);
    data[0] = PROTO_FB_PREFIX;
    data[1] = cmd;

    switch (cmd) {
        case CMD_FB_GET_INFO: {
            data[3] = PROTO_FB_VERSION;
            data[4] = PK_KEY_LED_COUNT;
            data[5] = 7;
            data[6] = PK_MAX_LAYERS;
            data[7] = PK_MAX_PROFILES;
            data[8] = RGB_MATRIX_MAXIMUM_BRIGHTNESS;
            put_u32_le(&data[9], BUILD_ID);
            put_u16_le(&data[13], (uint16_t)(EXTERNAL_FLASH_SIZE / 1024UL));
            data[15] = SI2911_EXT_CFG_VERSION;
            data[16] = perkey_get_valid_profile_mask();
            for (uint8_t p = 0; p < PK_MAX_PROFILES; p++) {
                data[17 + p] = perkey_get_valid_layer_mask(p);
            }
            break;
        }

        case CMD_FB_GET_TELEMETRY: {
            uint8_t charge_flags = 0;
#ifdef MM_CABLE_PIN
            if (!gpio_read_pin(MM_CABLE_PIN)) charge_flags |= (1U << 0);
#endif
            if (is_charging()) charge_flags |= (1U << 1);
            if (is_fully_charged()) charge_flags |= (1U << 2);
            if (bts_info.bt_info.low_vol) charge_flags |= (1U << 3);

            uint8_t bt_flags = 0;
            if (bts_info.bt_info.paired) bt_flags |= (1U << 0);
            if (bts_info.bt_info.pairing) bt_flags |= (1U << 1);

            uint8_t locks = 0;
            led_t   leds  = host_keyboard_led_state();
            if (leds.caps_lock) locks |= (1U << 0);
            if (leds.num_lock) locks |= (1U << 1);
            if (leds.scroll_lock) locks |= (1U << 2);
            if (keymap_config.no_gui) locks |= (1U << 3);
            if (keymap_config.nkro) locks |= (1U << 4);
#ifdef CAPS_WORD_ENABLE
            if (is_caps_word_on()) locks |= (1U << 5);
#endif
#ifdef COMBO_ENABLE
            if (is_combo_enabled()) locks |= (1U << 6);
#endif

            uint8_t rgb_flags = rgb_matrix_get_flags();
            data[3]           = bts_info.bt_info.pvol;
            data[4]           = charge_flags;
            data[5]           = dev_info.devs;
            data[6]           = bt_flags;
            data[7]           = get_highest_layer(layer_state | default_layer_state);
            data[8]           = get_highest_layer(default_layer_state);
            data[9]           = (rgb_flags != LED_FLAG_NONE && !backlight_sleep_flag) ? 1U : 0U;
            data[10]          = rgb_matrix_get_mode();
            data[11]          = rgb_matrix_get_val();
            put_u32_le(&data[12], timer_read32());
            data[16] = locks;
            data[17] = rgb_flags;
            break;
        }

        case CMD_FB_GET_CFG: {
            pack_cfg(&data[3]);
            break;
        }

        case CMD_FB_SET_CFG: {
            status = handle_set_cfg(req, data);
            break;
        }

        case CMD_FB_PERKEY_GET_LAYER_INFO: {
            bool     valid       = false;
            uint8_t  layer_flags = 0;
            uint32_t crc32       = 0;
            status               = (uint8_t)perkey_get_layer_info(req[2], req[3], &valid, &layer_flags, &crc32);
            if (status == PROTO_FB_OK) {
                data[3] = valid ? 1U : 0U;
                data[4] = layer_flags;
                put_u32_le(&data[5], crc32);
            }
            break;
        }

        case CMD_FB_PERKEY_READ_CHUNK: {
            uint8_t profile = req[2];
            uint8_t layer   = req[3];
            uint8_t offset  = req[4];
            uint8_t count   = req[5];
            uint8_t lflags  = 0;
            status          = (uint8_t)perkey_read_chunk(profile, layer, offset, count, &lflags, &data[8]);
            if (status == PROTO_FB_OK) {
                data[3] = profile;
                data[4] = layer;
                data[5] = lflags;
                data[6] = offset;
                data[7] = count;
            }
            break;
        }

        case CMD_FB_PERKEY_WRITE_CHUNK: {
            uint8_t profile = req[2];
            uint8_t layer   = req[3];
            uint8_t lflags  = req[4];
            uint8_t offset  = req[5];
            uint8_t count   = req[6];
            uint8_t wflags  = req[7];
            if ((wflags & 0xFEU) != 0) {
                status = PROTO_FB_ERR_INVALID_ARG;
                break;
            }
            bool live_preview = (wflags & 0x01U) != 0;
            status            = (uint8_t)perkey_write_chunk(profile, layer, lflags, offset, count, live_preview, &req[8]);
            if (status == PROTO_FB_OK) {
                data[3] = profile;
                data[4] = layer;
                data[5] = offset;
                data[6] = count;
                data[7] = perkey_is_preview_active() ? 1U : 0U;
            }
            break;
        }

        case CMD_FB_PERKEY_COMMIT: {
            uint8_t  profile      = req[2];
            uint8_t  layer        = req[3];
            uint32_t expected_crc = get_u32_le(&req[4]);
            uint32_t out_crc      = 0;
            status                = (uint8_t)perkey_commit(profile, layer, expected_crc, &out_crc);
            if (status == PROTO_FB_OK) {
                data[3] = profile;
                data[4] = layer;
                put_u32_le(&data[5], out_crc);
                data[9] = perkey_get_valid_layer_mask(profile);
            }
            break;
        }

        case CMD_FB_PERKEY_ERASE: {
            uint8_t profile = req[2];
            uint8_t layer   = req[3];
            status          = (uint8_t)perkey_erase(profile, layer);
            if (status == PROTO_FB_OK) {
                data[3] = profile;
                data[4] = layer;
                data[5] = perkey_get_valid_layer_mask(profile);
            }
            break;
        }

        case CMD_FB_SET_RGB_FLAGS: {
            uint8_t flags   = req[2];
            uint8_t persist = req[3];
            if ((flags != LED_FLAG_NONE && flags != LED_FLAG_ALL) || persist > 1) {
                status = PROTO_FB_ERR_INVALID_ARG;
                break;
            }
            // Keep rgb_matrix_config.enable active so BLED/SLED/status indicator callbacks keep running.
            if (!rgb_matrix_is_enabled()) {
                if (persist) {
                    rgb_matrix_enable();
                } else {
                    rgb_matrix_enable_noeeprom();
                }
            }
            if (persist) {
                rgb_matrix_set_flags(flags);
            } else {
                rgb_matrix_set_flags_noeeprom(flags);
            }
            if (flags == LED_FLAG_NONE) {
                rgb_matrix_set_color_all(RGB_OFF);
            }
            data[3] = rgb_matrix_get_flags();
            data[4] = (data[3] != LED_FLAG_NONE && !backlight_sleep_flag) ? 1U : 0U;
            break;
        }

        default: {
            status = PROTO_FB_ERR_UNKNOWN_CMD;
            break;
        }
    }

    data[2] = status;
}

// Called by quantum/via.c for unknown command IDs; via.c calls raw_hid_send() after return.
void raw_hid_receive_kb(uint8_t *data, uint8_t length) {
    if (length == 0 || data[0] != PROTO_FB_PREFIX) {
        if (length > 0) {
            data[0] = id_unhandled;
        }
        return;
    }
    proto_fb_handle(data, length);
}
