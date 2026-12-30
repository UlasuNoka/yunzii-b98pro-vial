#pragma once

#include "quantum.h"

#define SI2911_EXT_CFG_VERSION 1

#define SI2911_IND_DEFAULT_VAL 0xC8
#define SI2911_IND_LOW_POWER_VAL 0x38
#define SI2911_IND_PRESET_COUNT 8
#define SI2911_IND_COLOR_CUSTOM 0xFF

#define SI2911_DEFAULT_LED_OFF_MIN 5
#define SI2911_DEFAULT_DEEP_SLEEP_MIN 30

typedef enum {
    IND_MODE_ALWAYS  = 0,
    IND_MODE_FN_ONLY = 1,
    IND_MODE_OFF     = 2,
    IND_MODE_COUNT   = 3,
} ind_mode_t;

typedef enum {
    REACT_MODE_RELEASE   = 0,
    REACT_MODE_PRESS     = 1,
    REACT_MODE_HOLD_GLOW = 2,
    REACT_MODE_COUNT     = 3,
} react_mode_t;

typedef struct PACKED {
    uint8_t version;         // SI2911_EXT_CFG_VERSION
    uint8_t bled_val;        // Type-C LED brightness
    uint8_t bled_speed;      // Type-C LED speed
    uint8_t sled_val;        // Side LED brightness
    uint8_t sled_speed;      // Side LED speed
    uint8_t ind_mode;        // ind_mode_t: 0=ALWAYS, 1=FN_ONLY, 2=OFF
    uint8_t ind_color_idx;   // 0=White (default), 1..7=hsv_table colors, 0xFF=custom RGB
    uint8_t ind_r;           // Indicator RGB R
    uint8_t ind_g;           // Indicator RGB G
    uint8_t ind_b;           // Indicator RGB B
    uint8_t react_mode;      // react_mode_t: 0=Release, 1=Press, 2=Hold Glow
    uint8_t led_off_min;     // Backlight standby timeout in minutes (0=disabled)
    uint8_t deep_sleep_min;  // Deep sleep timeout in minutes (0=disabled)
    uint8_t per_key_enable;  // Reserved for Stage 3.3 (0=off, 1=on)
    uint8_t per_key_profile; // Reserved for Stage 3.3 (active profile slot)
    uint8_t per_key_opaque;  // Reserved for Stage 3.3 (0=transparent, 1=RGB(0,0,0) blanks)
    uint8_t reserved[16];    // Zeroed future expansion space
} si2911_ext_cfg_t;

STATIC_ASSERT(sizeof(si2911_ext_cfg_t) == EECONFIG_KB_DATA_SIZE, "si2911_ext_cfg_t must match EECONFIG_KB_DATA_SIZE");

extern si2911_ext_cfg_t ext_cfg;

void ext_cfg_init(void);
void ext_cfg_reset(void);
void ext_cfg_save(void);
void ext_cfg_apply_ind_preset(uint8_t preset_idx);
void ext_cfg_cycle_ind_mode(void);
void ext_cfg_cycle_ind_color(void);
