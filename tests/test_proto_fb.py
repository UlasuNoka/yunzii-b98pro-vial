#!/usr/bin/env python3
"""Host integration test harness compiling real perkey.c + proto_fb.c + ext_cfg.c
against an emulated 1 MB ZB25VQ80 NOR Flash and mock QMK/RGB runtime.
"""

import ctypes
import struct
import subprocess
import tempfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KB_DIR = ROOT / "keyboards" / "hfdkb" / "si2911"

MOCK_HEADERS = {
    "quantum.h": r"""
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>
#define PACKED __attribute__((packed))
#define STATIC_ASSERT _Static_assert
#define QK_KB_0 0x7E00
#define RGB_MATRIX_MAXIMUM_BRIGHTNESS 180
#define RGB_MATRIX_DEFAULT_SPD 128
#define EXTERNAL_FLASH_SIZE (1024 * 1024L)
#define EECONFIG_KB_DATA_SIZE 32
#define LED_FLAG_NONE 0x00
#define LED_FLAG_ALL 0xFF
#define RGB_OFF 0, 0, 0
#define MM_CABLE_PIN 9
#define CAPS_WORD_ENABLE
#define COMBO_ENABLE

#define HSV_RED     0, 255, 255
#define HSV_ORANGE 21, 255, 255
#define HSV_YELLOW 43, 255, 255
#define HSV_GREEN  85, 255, 255
#define HSV_CYAN  128, 255, 255
#define HSV_BLUE  170, 255, 255
#define HSV_PURPLE 191, 255, 255
#define HSV_WHITE   0,   0, 255

typedef struct { uint8_t h, s, v; } HSV;
typedef struct { uint8_t r, g, b; } RGB;
typedef struct { uint8_t dummy; } keyrecord_t;
typedef uint8_t led_flags_t;
typedef struct {
    bool caps_lock;
    bool num_lock;
    bool scroll_lock;
} led_t;
typedef struct {
    bool no_gui;
    bool nkro;
} keymap_config_t;

extern keymap_config_t keymap_config;
extern uint32_t mock_now_ms;
extern uint32_t layer_state;
extern uint32_t default_layer_state;
extern uint8_t  mock_rgb_flags;
extern bool     mock_rgb_enabled_cfg;
extern uint32_t mock_rgb_ee_writes;
extern uint8_t  mock_rgb_mode;
extern uint8_t  mock_rgb_val;
extern uint8_t  mock_cable_pin;
extern bool     mock_charging;
extern bool     mock_full;
extern led_t    mock_host_leds;
extern bool     mock_caps_word;
extern bool     mock_combo_enabled;
extern uint32_t mock_ee_user;
extern uint8_t  mock_ee_kb[32];
extern uint32_t mock_ee_user_writes;
extern uint32_t mock_ee_kb_writes;
extern uint8_t  mock_leds[107][3];

uint32_t timer_read32(void);
uint32_t timer_elapsed32(uint32_t last);
uint8_t  get_highest_layer(uint32_t state);
led_t    host_keyboard_led_state(void);
bool     is_caps_word_on(void);
bool     is_combo_enabled(void);
bool     rgb_matrix_is_enabled(void);
void     rgb_matrix_enable(void);
void     rgb_matrix_enable_noeeprom(void);
led_flags_t rgb_matrix_get_flags(void);
void     rgb_matrix_set_flags(led_flags_t flags);
void     rgb_matrix_set_flags_noeeprom(led_flags_t flags);
uint8_t  rgb_matrix_get_mode(void);
uint8_t  rgb_matrix_get_val(void);
void     rgb_matrix_set_color(int index, uint8_t r, uint8_t g, uint8_t b);
void     rgb_matrix_set_color_all(uint8_t r, uint8_t g, uint8_t b);
uint8_t  gpio_read_pin(uint8_t pin);
RGB      hsv_to_rgb(HSV hsv);
void     eeconfig_update_user(uint32_t val);
uint32_t eeconfig_read_kb_datablock(void *data, uint32_t offset, uint32_t length);
uint32_t eeconfig_update_kb_datablock(const void *data, uint32_t offset, uint32_t length);
""",
    "via.h": r"""
#pragma once
#define id_unhandled 0xFF
""",
    "version.h": r"""
#pragma once
#define BUILD_ID ((uint32_t)0x00EF0F99)
""",
    "flash.h": r"""
#pragma once
#include <stdint.h>
#include <stddef.h>
enum {
    FLASH_STATUS_SUCCESS = 0,
    FLASH_STATUS_ERROR   = -1,
};
typedef int16_t flash_status_t;
flash_status_t flash_erase_sector(uint32_t addr);
flash_status_t flash_read_range(uint32_t addr, void *buf, size_t len);
flash_status_t flash_write_range(uint32_t addr, const void *buf, size_t len);
""",
    "lib/lib8tion/lib8tion.h": r"""
#pragma once
#include <stdint.h>
static inline uint8_t scale8(uint8_t i, uint8_t scale) {
    return (uint8_t)(((uint16_t)i * (uint16_t)scale) >> 8);
}
""",
    "bts_lib.h": r"""
#pragma once
#include <stdint.h>
#include <stdbool.h>
typedef enum {
    DEVS_USB   = 0,
    DEVS_HOST1 = 1,
    DEVS_HOST2 = 2,
    DEVS_HOST3 = 3,
    DEVS_2_4G  = 4,
} devs_t;
typedef struct {
    struct {
        uint8_t pvol;
        bool    low_vol;
        bool    paired;
        bool    pairing;
    } bt_info;
} bts_info_t;
""",
}

HARNESS_C = r"""
#include "quantum.h"
#include "flash.h"
#include "common/bt_task.h"
#include "common/ext_cfg.h"
#include "common/perkey.h"
#include "common/proto_fb.h"
#include "bled/bled.h"
#include <string.h>

keymap_config_t keymap_config = {0};
uint32_t mock_now_ms = 1000;
uint32_t layer_state = 0;
uint32_t default_layer_state = 1; // Layer 0
uint8_t  mock_rgb_flags = LED_FLAG_ALL;
bool     mock_rgb_enabled_cfg = true;
uint32_t mock_rgb_ee_writes = 0;
uint8_t  mock_rgb_mode  = 1;
uint8_t  mock_rgb_val   = 180;
uint8_t  mock_cable_pin = 0; // active-low: 0 means cable plugged in
bool     mock_charging  = true;
bool     mock_full      = false;
led_t    mock_host_leds = {0};
bool     mock_caps_word = false;
bool     mock_combo_enabled = true;
uint32_t mock_ee_user   = 0;
uint8_t  mock_ee_kb[32] = {0};
uint32_t mock_ee_user_writes = 0;
uint32_t mock_ee_kb_writes   = 0;
uint8_t  mock_leds[107][3]   = {{0}};

dev_info_t dev_info = {0};
bts_info_t bts_info = {0};
bool       backlight_sleep_flag = false;

const uint8_t hsv_table[COLOR_COUNT][3] = {
    {HSV_RED}, {HSV_ORANGE}, {HSV_YELLOW}, {HSV_GREEN},
    {HSV_CYAN}, {HSV_BLUE}, {HSV_PURPLE}, {HSV_WHITE},
};

// Emulated 1 MB ZB25VQ80 NOR Flash: enforces Block 0 protection and NOR 1->0 write semantics.
static uint8_t mock_flash[1024 * 1024];
static uint32_t mock_flash_erases = 0;
static uint32_t mock_flash_reads  = 0;
static uint32_t mock_flash_writes = 0;

void harness_reset(void) {
    memset(mock_flash, 0xFF, sizeof(mock_flash));
    mock_flash_erases = 0;
    mock_flash_reads  = 0;
    mock_flash_writes = 0;
    mock_now_ms = 1000;
    layer_state = 0;
    default_layer_state = 1;
    mock_rgb_flags = LED_FLAG_ALL;
    mock_rgb_enabled_cfg = true;
    mock_rgb_ee_writes = 0;
    mock_rgb_mode  = 1;
    mock_rgb_val   = 180;
    mock_cable_pin = 0;
    mock_charging  = true;
    mock_full      = false;
    mock_host_leds = (led_t){ .caps_lock = false, .num_lock = true, .scroll_lock = false };
    keymap_config  = (keymap_config_t){ .no_gui = false, .nkro = true };
    mock_caps_word = false;
    mock_combo_enabled = true;
    mock_ee_user   = 0;
    memset(mock_ee_kb, 0, sizeof(mock_ee_kb));
    mock_ee_user_writes = 0;
    mock_ee_kb_writes   = 0;
    memset(mock_leds, 0, sizeof(mock_leds));
    memset(&dev_info, 0, sizeof(dev_info));
    memset(&bts_info, 0, sizeof(bts_info));
    dev_info.devs       = DEVS_USB;
    dev_info.bled_mode  = BLED_MODE_FLOW;
    dev_info.bled_color = COLOR_RED;
    dev_info.sled_mode  = SLED_MODE_FLOW;
    dev_info.sled_color = COLOR_RED;
    bts_info.bt_info.pvol   = 87;
    bts_info.bt_info.paired = true;
    backlight_sleep_flag = false;
    ext_cfg_reset();
    perkey_init();
}

void harness_set_now(uint32_t ms) { mock_now_ms = ms; }
void harness_set_layer(uint8_t layer) { layer_state = (1UL << layer); }
void harness_set_devs(uint8_t d) { dev_info.devs = d; }
void harness_set_rgb_val(uint8_t v) { mock_rgb_val = v; }
void harness_set_rgb_flags(uint8_t f) { mock_rgb_flags = f; }
void harness_set_rgb_enabled_cfg(bool e) { mock_rgb_enabled_cfg = e; }
bool harness_get_rgb_enabled_cfg(void) { return mock_rgb_enabled_cfg; }
uint32_t harness_get_rgb_ee_writes(void) { return mock_rgb_ee_writes; }
void harness_set_locks(uint8_t mask) {
    mock_host_leds.caps_lock   = (mask & (1U << 0)) != 0;
    mock_host_leds.num_lock    = (mask & (1U << 1)) != 0;
    mock_host_leds.scroll_lock = (mask & (1U << 2)) != 0;
    keymap_config.no_gui       = (mask & (1U << 3)) != 0;
    keymap_config.nkro         = (mask & (1U << 4)) != 0;
    mock_caps_word             = (mask & (1U << 5)) != 0;
    mock_combo_enabled         = (mask & (1U << 6)) != 0;
}
void harness_fill_bg_leds(uint8_t r, uint8_t g, uint8_t b) {
    for (int i = 0; i < 100; i++) { mock_leds[i][0] = r; mock_leds[i][1] = g; mock_leds[i][2] = b; }
}
void harness_get_led(uint8_t i, uint8_t *out3) {
    out3[0] = mock_leds[i][0]; out3[1] = mock_leds[i][1]; out3[2] = mock_leds[i][2];
}
uint32_t harness_get_flash_reads(void) { return mock_flash_reads; }
uint32_t harness_get_flash_erases(void) { return mock_flash_erases; }
uint32_t harness_get_ee_kb_writes(void) { return mock_ee_kb_writes; }
uint32_t harness_get_ee_user_writes(void) { return mock_ee_user_writes; }
void harness_corrupt_flash_byte(uint32_t addr, uint8_t val) { mock_flash[addr] = val; }

uint32_t timer_read32(void) { return mock_now_ms; }
uint32_t timer_elapsed32(uint32_t last) { return mock_now_ms - last; }
uint8_t  get_highest_layer(uint32_t state) {
    for (int i = 31; i >= 0; i--) { if (state & (1UL << i)) return (uint8_t)i; }
    return 0;
}
led_t   host_keyboard_led_state(void) { return mock_host_leds; }
bool    is_caps_word_on(void) { return mock_caps_word; }
bool    is_combo_enabled(void) { return mock_combo_enabled; }
bool    rgb_matrix_is_enabled(void) { return mock_rgb_enabled_cfg; }
void    rgb_matrix_enable(void) { mock_rgb_enabled_cfg = true; mock_rgb_ee_writes++; }
void    rgb_matrix_enable_noeeprom(void) { mock_rgb_enabled_cfg = true; }
led_flags_t rgb_matrix_get_flags(void) { return mock_rgb_flags; }
void    rgb_matrix_set_flags(led_flags_t flags) { mock_rgb_flags = flags; mock_rgb_ee_writes++; }
void    rgb_matrix_set_flags_noeeprom(led_flags_t flags) { mock_rgb_flags = flags; }
uint8_t rgb_matrix_get_mode(void) { return mock_rgb_mode; }
uint8_t rgb_matrix_get_val(void) { return mock_rgb_val; }
void    rgb_matrix_set_color(int index, uint8_t r, uint8_t g, uint8_t b) {
    if (index >= 0 && index < 107) { mock_leds[index][0] = r; mock_leds[index][1] = g; mock_leds[index][2] = b; }
}
void    rgb_matrix_set_color_all(uint8_t r, uint8_t g, uint8_t b) {
    for (int i = 0; i < 107; i++) { mock_leds[i][0] = r; mock_leds[i][1] = g; mock_leds[i][2] = b; }
}
uint8_t gpio_read_pin(uint8_t pin) { (void)pin; return mock_cable_pin; }
bool    is_charging(void) { return mock_charging; }
bool    is_fully_charged(void) { return mock_full; }

RGB hsv_to_rgb(HSV hsv) {
    // Simple deterministic conversion sufficient for preset assertions.
    if (hsv.s == 0) return (RGB){hsv.v, hsv.v, hsv.v};
    uint8_t region = hsv.h / 43;
    uint8_t rem = (uint8_t)((hsv.h - (region * 43)) * 6);
    uint8_t p = (uint8_t)(((uint16_t)hsv.v * (255 - hsv.s)) >> 8);
    uint8_t q = (uint8_t)(((uint16_t)hsv.v * (255 - (((uint16_t)hsv.s * rem) >> 8))) >> 8);
    uint8_t t = (uint8_t)(((uint16_t)hsv.v * (255 - (((uint16_t)hsv.s * (255 - rem)) >> 8))) >> 8);
    switch (region) {
        case 0:  return (RGB){hsv.v, t, p};
        case 1:  return (RGB){q, hsv.v, p};
        case 2:  return (RGB){p, hsv.v, t};
        case 3:  return (RGB){p, q, hsv.v};
        case 4:  return (RGB){t, p, hsv.v};
        default: return (RGB){hsv.v, p, q};
    }
}

void eeconfig_update_user(uint32_t val) { mock_ee_user = val; mock_ee_user_writes++; }
uint32_t eeconfig_read_kb_datablock(void *data, uint32_t offset, uint32_t length) {
    memcpy(data, mock_ee_kb + offset, length);
    return length;
}
uint32_t eeconfig_update_kb_datablock(const void *data, uint32_t offset, uint32_t length) {
    memcpy(mock_ee_kb + offset, data, length);
    mock_ee_kb_writes++;
    return length;
}

flash_status_t flash_erase_sector(uint32_t addr) {
    // Enforce Block 0 wear_leveling protection and upstream off-by-one guard.
    if (addr < 0x010000UL || (addr + 4096UL) >= sizeof(mock_flash) || (addr % 4096UL) != 0) {
        return FLASH_STATUS_ERROR;
    }
    memset(mock_flash + addr, 0xFF, 4096);
    mock_flash_erases++;
    return FLASH_STATUS_SUCCESS;
}

flash_status_t flash_read_range(uint32_t addr, void *buf, size_t len) {
    if (addr + len > sizeof(mock_flash)) return FLASH_STATUS_ERROR;
    memcpy(buf, mock_flash + addr, len);
    mock_flash_reads++;
    return FLASH_STATUS_SUCCESS;
}

flash_status_t flash_write_range(uint32_t addr, const void *buf, size_t len) {
    if (addr < 0x010000UL || addr + len > sizeof(mock_flash)) return FLASH_STATUS_ERROR;
    const uint8_t *src = (const uint8_t *)buf;
    // Enforce real NOR flash bit semantics (program can only clear 1 -> 0).
    for (size_t i = 0; i < len; i++) {
        mock_flash[addr + i] &= src[i];
    }
    mock_flash_writes++;
    return FLASH_STATUS_SUCCESS;
}
"""


def build_shared_lib(tmpdir: Path) -> ctypes.CDLL:
    inc = tmpdir / "inc"
    for rel, content in MOCK_HEADERS.items():
        p = inc / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")

    harness_src = tmpdir / "harness.c"
    harness_src.write_text(HARNESS_C, encoding="utf-8")
    so_path = tmpdir / "libproto_fb_test.so"

    cmd = [
        "gcc",
        "-shared",
        "-fPIC",
        "-Wall",
        "-Wextra",
        "-Werror",
        f"-I{inc}",
        f"-I{KB_DIR}",
        f"-I{KB_DIR / 'common'}",
        f"-I{KB_DIR / 'bled'}",
        str(harness_src),
        str(KB_DIR / "common" / "ext_cfg.c"),
        str(KB_DIR / "common" / "perkey.c"),
        str(KB_DIR / "common" / "proto_fb.c"),
        "-o",
        str(so_path),
    ]
    subprocess.run(cmd, check=True)
    return ctypes.CDLL(str(so_path))


def send_hid(lib: ctypes.CDLL, payload: bytes) -> bytes:
    assert len(payload) <= 32
    buf = ctypes.create_string_buffer(payload.ljust(32, b"\x00"), 32)
    lib.raw_hid_receive_kb(buf, 32)
    return buf.raw


def get_led(lib: ctypes.CDLL, idx: int) -> tuple[int, int, int]:
    out = (ctypes.c_uint8 * 3)()
    lib.harness_get_led(idx, out)
    return (out[0], out[1], out[2])


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as td:
        lib = build_shared_lib(Path(td))
        lib.harness_reset()

        # 1. Non-0xFB packet must return id_unhandled (0xFF).
        resp = send_hid(lib, bytes([0xAA, 0x01]))
        assert resp[0] == 0xFF, f"Expected id_unhandled, got {resp[0]:#x}"

        # 2. CMD_GET_INFO on empty flash.
        resp = send_hid(lib, bytes([0xFB, 0x01]))
        assert resp[:3] == bytes([0xFB, 0x01, 0x00])
        assert resp[3:9] == bytes([1, 100, 7, 6, 8, 180])
        assert struct.unpack_from("<I", resp, 9)[0] == 0x00EF0F99
        assert struct.unpack_from("<H", resp, 13)[0] == 1024
        assert resp[15] == 1
        assert resp[16] == 0  # valid_profile_mask
        assert resp[17:25] == bytes(8)

        # 3. CMD_GET_TELEMETRY (including locks bitmask and rgb_flags).
        resp = send_hid(lib, bytes([0xFB, 0x02]))
        assert resp[:3] == bytes([0xFB, 0x02, 0x00])
        assert resp[3] == 87  # pvol
        assert resp[4] == 0x03  # cable + charging
        assert resp[5] == 0  # DEVS_USB
        assert resp[6] == 0x01  # paired
        assert resp[9] == 1  # rgb_enabled
        assert resp[11] == 180  # rgb_val
        assert struct.unpack_from("<I", resp, 12)[0] == 1000
        assert resp[16] == ((1 << 1) | (1 << 4) | (1 << 6))  # num_lock + nkro + combos
        assert resp[17] == 0xFF  # LED_FLAG_ALL

        lib.harness_set_locks(0x7F)
        resp = send_hid(lib, bytes([0xFB, 0x02]))
        assert resp[16] == 0x7F
        lib.harness_set_locks((1 << 1) | (1 << 4) | (1 << 6))

        # 4. CMD_GET_CFG / CMD_SET_CFG validation, live vs persist.
        ee_kb_before = lib.harness_get_ee_kb_writes()
        ee_user_before = lib.harness_get_ee_user_writes()
        # Invalid arg (ind_mode = 9) must fail without modifying anything.
        bad = bytearray(32)
        bad[0:5] = bytes([0xFB, 0x04, 1, 0x00, 0x01])  # mask bit 8 = ind_mode
        bad[13] = 9
        resp = send_hid(lib, bytes(bad))
        assert resp[2] == 0x02  # ERR_INVALID_ARG
        assert lib.harness_get_ee_kb_writes() == ee_kb_before

        # Valid live update (persist=0): custom indicator RGB + react_mode=2 + sleep timers.
        req = bytearray(32)
        mask = (1 << 8) | (1 << 9) | (1 << 10) | (1 << 11) | (1 << 12) | (1 << 15)
        req[0:2] = bytes([0xFB, 0x04])
        req[2] = 0  # persist = 0
        struct.pack_into("<H", req, 3, mask)
        req[13] = 1  # IND_MODE_FN_ONLY
        req[14] = 0xFF  # custom RGB
        req[15:18] = bytes([10, 20, 30])
        req[18] = 2  # Hold Glow
        req[19] = 10  # led_off_min
        req[20] = 45  # deep_sleep_min
        req[23] = 1  # per_key_opaque
        resp = send_hid(lib, bytes(req))
        assert resp[2] == 0x00
        assert lib.harness_get_ee_kb_writes() == ee_kb_before
        assert resp[11] == 1 and resp[12] == 0xFF and resp[13:16] == bytes([10, 20, 30])
        assert resp[16] == 2 and resp[17] == 10 and resp[18] == 45 and resp[21] == 1

        # Persist=1 writes EEPROM once.
        req[2] = 1
        resp = send_hid(lib, bytes(req))
        assert resp[2] == 0x00
        assert lib.harness_get_ee_kb_writes() == ee_kb_before + 1
        assert lib.harness_get_ee_user_writes() == ee_user_before

        # 5. Live preview of INACTIVE layer 4 while physically on layer 0, with per_key_enable=0!
        lib.harness_set_layer(0)
        layer4_rgb = bytearray(300)
        layer4_rgb[0:3] = bytes([255, 0, 0])    # LED 0 red
        layer4_rgb[15:18] = bytes([0, 255, 0])  # LED 5 green
        # Write in 8-LED chunks with layer_flags = 2 (force opaque), live_preview = 1.
        for offset in range(0, 100, 8):
            cnt = min(8, 100 - offset)
            pkt = bytearray(32)
            pkt[0:8] = bytes([0xFB, 0x07, 2, 4, 2, offset, cnt, 1])  # profile=2, layer=4, flags=2(opaque)
            pkt[8 : 8 + cnt * 3] = layer4_rgb[offset * 3 : (offset + cnt) * 3]
            resp = send_hid(lib, bytes(pkt))
            assert resp[:3] == bytes([0xFB, 0x07, 0x00])
            assert resp[7] == 1  # preview_active

        # Render while physically on layer 0 and per_key_enable=0 -> must show preview of layer 4!
        lib.harness_set_rgb_val(180)
        lib.harness_fill_bg_leds(50, 50, 50)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == ((255 * 180) >> 8, 0, 0)
        assert get_led(lib, 5) == (0, (255 * 180) >> 8, 0)
        assert get_led(lib, 1) == (0, 0, 0)  # opaque blanked background

        # Switching away from USB must exit preview automatically on render.
        lib.harness_set_devs(4)  # DEVS_2_4G
        lib.harness_fill_bg_leds(50, 50, 50)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == (50, 50, 50)
        assert not lib.perkey_is_preview_active()
        lib.harness_set_devs(0)  # back to USB

        # Re-stage layer 4 and test 30s timeout exit.
        for offset in range(0, 100, 8):
            cnt = min(8, 100 - offset)
            pkt = bytearray(32)
            pkt[0:8] = bytes([0xFB, 0x07, 2, 4, 2, offset, cnt, 1])
            pkt[8 : 8 + cnt * 3] = layer4_rgb[offset * 3 : (offset + cnt) * 3]
            assert send_hid(lib, bytes(pkt))[2] == 0x00

        lib.harness_set_now(31001)  # > 30000 ms elapsed
        lib.harness_fill_bg_leds(42, 42, 42)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == (42, 42, 42)
        assert not lib.perkey_is_preview_active()

        # 6. Stage again, test bad CRC32 rejection, then valid COMMIT.
        lib.harness_set_now(40000)
        for offset in range(0, 100, 8):
            cnt = min(8, 100 - offset)
            pkt = bytearray(32)
            pkt[0:8] = bytes([0xFB, 0x07, 2, 4, 2, offset, cnt, 1])
            pkt[8 : 8 + cnt * 3] = layer4_rgb[offset * 3 : (offset + cnt) * 3]
            assert send_hid(lib, bytes(pkt))[2] == 0x00

        expected_crc = zlib.crc32(bytes([2]) + bytes(layer4_rgb)) & 0xFFFFFFFF
        erases_before = lib.harness_get_flash_erases()

        # Wrong CRC must fail without erasing flash.
        bad_commit = bytearray(32)
        bad_commit[0:4] = bytes([0xFB, 0x08, 2, 4])
        struct.pack_into("<I", bad_commit, 4, expected_crc ^ 1)
        resp = send_hid(lib, bytes(bad_commit))
        assert resp[2] == 0x04  # ERR_CRC_MISMATCH
        assert lib.harness_get_flash_erases() == erases_before

        # Valid commit persists to flash and exits live preview.
        good_commit = bytearray(32)
        good_commit[0:4] = bytes([0xFB, 0x08, 2, 4])
        struct.pack_into("<I", good_commit, 4, expected_crc)
        resp = send_hid(lib, bytes(good_commit))
        assert resp[:3] == bytes([0xFB, 0x08, 0x00])
        assert struct.unpack_from("<I", resp, 5)[0] == expected_crc
        assert resp[9] == (1 << 4)
        assert not lib.perkey_is_preview_active()
        assert lib.harness_get_flash_erases() == erases_before + 1

        # 7. Also commit profile 5 layer 0 as transparent overlay (flags=1) to test PK_TOG skipping empty slots.
        layer0_rgb = bytearray(300)
        layer0_rgb[6:9] = bytes([0, 0, 255])  # LED 2 blue
        pkt = bytearray(32)
        pkt[0:8] = bytes([0xFB, 0x07, 5, 0, 1, 2, 1, 0])  # profile=5, layer=0, transparent, LED 2
        pkt[8:11] = bytes([0, 0, 255])
        assert send_hid(lib, bytes(pkt))[2] == 0x00
        c_pkt = bytearray(32)
        c_pkt[0:4] = bytes([0xFB, 0x08, 5, 0])
        resp = send_hid(lib, bytes(c_pkt))
        assert resp[2] == 0x00

        # Re-init from flash (simulating reboot) and verify cached masks.
        lib.perkey_init()
        info = send_hid(lib, bytes([0xFB, 0x01]))
        assert info[16] == ((1 << 2) | (1 << 5))
        assert info[17 + 2] == (1 << 4)
        assert info[17 + 5] == (1 << 0)

        # 8. PK_TOG cycles OFF -> profile 2 -> profile 5 -> OFF (skipping 0,1,3,4,6,7).
        lib.perkey_cycle_toggle()
        cfg = send_hid(lib, bytes([0xFB, 0x03]))
        assert cfg[19] == 1 and cfg[20] == 2

        # On layer 0 in profile 2 (empty layer) -> zero flash reads and background untouched.
        lib.harness_set_layer(0)
        reads_before = lib.harness_get_flash_reads()
        lib.harness_fill_bg_leds(33, 44, 55)
        lib.perkey_render(0, 100)
        assert lib.harness_get_flash_reads() == reads_before
        assert get_led(lib, 0) == (33, 44, 55)

        # Switch to layer 4 -> renders opaque profile 2 layer 4 scaled by rgb_val=100.
        lib.harness_set_layer(4)
        lib.harness_set_rgb_val(100)
        lib.harness_fill_bg_leds(33, 44, 55)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == ((255 * 100) >> 8, 0, 0)
        assert get_led(lib, 1) == (0, 0, 0)

        # Next PK_TOG -> profile 5 (transparent overlay on layer 0).
        lib.perkey_cycle_toggle()
        cfg = send_hid(lib, bytes([0xFB, 0x03]))
        assert cfg[19] == 1 and cfg[20] == 5
        lib.harness_set_layer(0)
        lib.harness_set_rgb_val(180)
        lib.harness_fill_bg_leds(77, 88, 99)
        lib.perkey_render(0, 100)
        assert get_led(lib, 2) == (0, 0, (255 * 180) >> 8)
        assert get_led(lib, 0) == (77, 88, 99)  # transparent kept QMK background!

        # Next PK_TOG -> OFF.
        lib.perkey_cycle_toggle()
        cfg = send_hid(lib, bytes([0xFB, 0x03]))
        assert cfg[19] == 0

        # 9. CMD_PERKEY_GET_LAYER_INFO & CMD_PERKEY_READ_CHUNK.
        linfo = send_hid(lib, bytes([0xFB, 0x05, 2, 4]))
        assert linfo[:5] == bytes([0xFB, 0x05, 0x00, 1, 2])
        assert struct.unpack_from("<I", linfo, 5)[0] == expected_crc
        rchunk = send_hid(lib, bytes([0xFB, 0x06, 2, 4, 0, 6]))
        assert rchunk[:8] == bytes([0xFB, 0x06, 0x00, 2, 4, 2, 0, 6])
        assert rchunk[8:11] == bytes([255, 0, 0])
        assert rchunk[8 + 15 : 8 + 18] == bytes([0, 255, 0])

        # Reading an unwritten layer returns ERR_EMPTY (0x05).
        assert send_hid(lib, bytes([0xFB, 0x06, 0, 0, 0, 4]))[2] == 0x05

        # 10. CMD_PERKEY_ERASE (profile 2 entire profile 0xFF) preserves per_key_enable and falls back cleanly.
        lib.perkey_cycle_toggle()  # activates profile 2
        er = send_hid(lib, bytes([0xFB, 0x09, 2, 0xFF]))
        assert er[:6] == bytes([0xFB, 0x09, 0x00, 2, 0xFF, 0])
        cfg = send_hid(lib, bytes([0xFB, 0x03]))
        assert cfg[19] == 1  # PK_TOG remains enabled after erasing active profile
        lib.harness_set_layer(4)
        lib.harness_fill_bg_leds(21, 31, 41)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == (21, 31, 41)  # empty profile passes background through

        # 11. Corrupted flash sector CRC detection on load clears bitmask safely.
        lib.harness_corrupt_flash_byte(0x010000 + 5 * 0x8000 + 16, 0x55)
        lib.perkey_invalidate_cache()
        lib.perkey_cycle_toggle()  # activates profile 5
        lib.harness_set_layer(0)
        lib.harness_fill_bg_leds(12, 34, 56)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == (12, 34, 56)  # fallback to background
        assert send_hid(lib, bytes([0xFB, 0x01]))[17 + 5] == 0  # cleared bad layer bit

        # 12. CMD_SET_RGB_FLAGS (0x0A): safe matrix toggle without disabling rgb_matrix_config.enable.
        assert send_hid(lib, bytes([0xFB, 0x0A, 0x04, 0]))[2] == 0x02  # invalid flags
        assert send_hid(lib, bytes([0xFB, 0x0A, 0x00, 2]))[2] == 0x02  # invalid persist

        rgb_ee_before = lib.harness_get_rgb_ee_writes()
        lib.harness_fill_bg_leds(90, 80, 70)
        lib.harness_set_rgb_enabled_cfg(False)  # simulate external VIALRGB_EFFECT_OFF
        resp = send_hid(lib, bytes([0xFB, 0x0A, 0x00, 0]))  # LED_FLAG_NONE, RAM only
        assert resp[:5] == bytes([0xFB, 0x0A, 0x00, 0x00, 0x00])
        assert lib.harness_get_rgb_enabled_cfg() == 1  # re-enabled so indicator callbacks run
        assert lib.harness_get_rgb_ee_writes() == rgb_ee_before
        assert get_led(lib, 0) == (0, 0, 0)
        tel = send_hid(lib, bytes([0xFB, 0x02]))
        assert tel[9] == 0 and tel[17] == 0x00

        resp = send_hid(lib, bytes([0xFB, 0x0A, 0xFF, 1]))  # LED_FLAG_ALL, persist
        assert resp[:5] == bytes([0xFB, 0x0A, 0x00, 0xFF, 0x01])
        assert lib.harness_get_rgb_ee_writes() == rgb_ee_before + 1
        tel = send_hid(lib, bytes([0xFB, 0x02]))
        assert tel[9] == 1 and tel[17] == 0xFF

        # 13. Regression: PK_TOG=On with interleaved perkey_render() between non-preview WRITE_CHUNK and COMMIT.
        lib.harness_set_now(50000)
        lib.harness_set_layer(0)
        lib.harness_set_devs(0)
        # Seed profile 0, layer 0 in flash and enable PK_TOG on profile 0.
        orig_rgb = bytearray(300)
        orig_rgb[0:3] = bytes([0, 0, 200])
        for offset in range(0, 100, 8):
            cnt = min(8, 100 - offset)
            pkt = bytearray(32)
            pkt[0:8] = bytes([0xFB, 0x07, 0, 0, 1, offset, cnt, 0])
            pkt[8 : 8 + cnt * 3] = orig_rgb[offset * 3 : (offset + cnt) * 3]
            assert send_hid(lib, bytes(pkt))[2] == 0x00
        orig_crc = zlib.crc32(bytes([1]) + bytes(orig_rgb)) & 0xFFFFFFFF
        c_orig = bytearray(32)
        c_orig[0:4] = bytes([0xFB, 0x08, 0, 0])
        struct.pack_into("<I", c_orig, 4, orig_crc)
        assert send_hid(lib, bytes(c_orig))[2] == 0x00

        # Enable PK_TOG on profile 0 (mask bits 13 & 14).
        en_pkt = bytearray(32)
        en_pkt[0:2] = bytes([0xFB, 0x04])
        en_pkt[2] = 1
        struct.pack_into("<H", en_pkt, 3, (1 << 13) | (1 << 14))
        en_pkt[21] = 1  # per_key_enable = 1
        en_pkt[22] = 0  # per_key_profile = 0
        assert send_hid(lib, bytes(en_pkt))[2] == 0x00
        lib.perkey_render(0, 100)  # populate active cache with orig_rgb

        # Now upload new colors with live_preview=0 while perkey_render() runs after EVERY chunk.
        new_rgb = bytearray(300)
        new_rgb[0:3] = bytes([255, 220, 0])
        new_rgb[150:153] = bytes([200, 200, 200])
        for offset in range(0, 100, 8):
            cnt = min(8, 100 - offset)
            pkt = bytearray(32)
            pkt[0:8] = bytes([0xFB, 0x07, 0, 0, 2, offset, cnt, 0])  # live_preview=0
            pkt[8 : 8 + cnt * 3] = new_rgb[offset * 3 : (offset + cnt) * 3]
            assert send_hid(lib, bytes(pkt))[2] == 0x00
            lib.perkey_render(0, 100)

        new_crc = zlib.crc32(bytes([2]) + bytes(new_rgb)) & 0xFFFFFFFF
        c_new = bytearray(32)
        c_new[0:4] = bytes([0xFB, 0x08, 0, 0])
        struct.pack_into("<I", c_new, 4, new_crc)
        resp = send_hid(lib, bytes(c_new))
        assert resp[2] == 0x00, f"Expected OK on commit with PK_TOG=On, got status={resp[2]:#x}"
        assert struct.unpack_from("<I", resp, 5)[0] == new_crc

        # Verify committed layer renders with new colors.
        lib.harness_set_rgb_val(180)
        lib.harness_fill_bg_leds(10, 10, 10)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == ((255 * 180) >> 8, (220 * 180) >> 8, 0)
        assert get_led(lib, 50) == ((200 * 180) >> 8, (200 * 180) >> 8, (200 * 180) >> 8)

        # Verify abandoned non-preview staging times out after 30s and restores flash render.
        abandoned = bytearray(32)
        abandoned[0:8] = bytes([0xFB, 0x07, 0, 0, 2, 0, 1, 0])
        abandoned[8:11] = bytes([1, 2, 3])
        assert send_hid(lib, bytes(abandoned))[2] == 0x00
        lib.harness_set_now(85000)  # > 30000 ms later
        lib.harness_fill_bg_leds(10, 10, 10)
        lib.perkey_render(0, 100)
        assert get_led(lib, 0) == ((255 * 180) >> 8, (220 * 180) >> 8, 0)

        print("[OK] All 13 protocol 0xFB & Per-Key C-harness integration tests passed")


if __name__ == "__main__":
    run_tests()
