#include "ext_cfg.h"
#include "../bled/bled.h"
#include <string.h>

si2911_ext_cfg_t ext_cfg = {0};
static bool      ext_cfg_loaded = false;

static void ext_cfg_set_defaults(void) {
    memset(&ext_cfg, 0, sizeof(ext_cfg));
    ext_cfg.version        = SI2911_EXT_CFG_VERSION;
    ext_cfg.bled_val       = RGB_MATRIX_MAXIMUM_BRIGHTNESS;
    ext_cfg.bled_speed     = RGB_MATRIX_DEFAULT_SPD;
    ext_cfg.sled_val       = RGB_MATRIX_MAXIMUM_BRIGHTNESS;
    ext_cfg.sled_speed     = RGB_MATRIX_DEFAULT_SPD;
    ext_cfg.ind_mode       = IND_MODE_ALWAYS;
    ext_cfg.react_mode     = REACT_MODE_RELEASE;
    ext_cfg.led_off_min    = SI2911_DEFAULT_LED_OFF_MIN;
    ext_cfg.deep_sleep_min = SI2911_DEFAULT_DEEP_SLEEP_MIN;
    ext_cfg_apply_ind_preset(0);
}

void ext_cfg_apply_ind_preset(uint8_t preset_idx) {
    uint8_t idx = preset_idx % SI2911_IND_PRESET_COUNT;
    ext_cfg.ind_color_idx = idx;
    if (idx == 0) {
        ext_cfg.ind_r = SI2911_IND_DEFAULT_VAL;
        ext_cfg.ind_g = SI2911_IND_DEFAULT_VAL;
        ext_cfg.ind_b = SI2911_IND_DEFAULT_VAL;
        return;
    }
    // Preset 1..7 map to hsv_table[0..6] (RED..PURPLE) at default indicator brightness.
    uint8_t table_idx = idx - 1;
    RGB     rgb       = hsv_to_rgb((HSV){hsv_table[table_idx][0], hsv_table[table_idx][1], SI2911_IND_DEFAULT_VAL});
    ext_cfg.ind_r     = rgb.r;
    ext_cfg.ind_g     = rgb.g;
    ext_cfg.ind_b     = rgb.b;
}

void ext_cfg_save(void) {
    eeconfig_update_kb_datablock(&ext_cfg, 0, sizeof(ext_cfg));
}

void ext_cfg_reset(void) {
    ext_cfg_set_defaults();
    ext_cfg_loaded = true;
    ext_cfg_save();
}

void ext_cfg_init(void) {
    if (ext_cfg_loaded) {
        return;
    }
    eeconfig_read_kb_datablock(&ext_cfg, 0, sizeof(ext_cfg));
    if (ext_cfg.version != SI2911_EXT_CFG_VERSION) {
        ext_cfg_reset();
        return;
    }

    bool dirty = false;
    if (ext_cfg.bled_val > RGB_MATRIX_MAXIMUM_BRIGHTNESS) {
        ext_cfg.bled_val = RGB_MATRIX_MAXIMUM_BRIGHTNESS;
        dirty            = true;
    }
    if (ext_cfg.sled_val > RGB_MATRIX_MAXIMUM_BRIGHTNESS) {
        ext_cfg.sled_val = RGB_MATRIX_MAXIMUM_BRIGHTNESS;
        dirty            = true;
    }
    if (ext_cfg.ind_mode >= IND_MODE_COUNT) {
        ext_cfg.ind_mode = IND_MODE_ALWAYS;
        dirty            = true;
    }
    if (ext_cfg.ind_color_idx != SI2911_IND_COLOR_CUSTOM && ext_cfg.ind_color_idx >= SI2911_IND_PRESET_COUNT) {
        ext_cfg_apply_ind_preset(0);
        dirty = true;
    }
    if (ext_cfg.react_mode >= REACT_MODE_COUNT) {
        ext_cfg.react_mode = REACT_MODE_RELEASE;
        dirty              = true;
    }
    if (ext_cfg.per_key_enable > 1) {
        ext_cfg.per_key_enable = 0;
        dirty                  = true;
    }
    if (ext_cfg.per_key_profile >= 8) {
        ext_cfg.per_key_profile = 0;
        dirty                   = true;
    }
    if (ext_cfg.per_key_opaque > 1) {
        ext_cfg.per_key_opaque = 0;
        dirty                  = true;
    }

    ext_cfg_loaded = true;
    if (dirty) {
        ext_cfg_save();
    }
}

void ext_cfg_cycle_ind_mode(void) {
    ext_cfg.ind_mode = (ext_cfg.ind_mode + 1) % IND_MODE_COUNT;
    ext_cfg_save();
}

void ext_cfg_cycle_ind_color(void) {
    uint8_t next = (ext_cfg.ind_color_idx >= SI2911_IND_PRESET_COUNT) ? 0 : (uint8_t)((ext_cfg.ind_color_idx + 1) % SI2911_IND_PRESET_COUNT);
    ext_cfg_apply_ind_preset(next);
    ext_cfg_save();
}
