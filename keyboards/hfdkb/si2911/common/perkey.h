#pragma once

#include "quantum.h"

#define PK_FLASH_MAGIC_0 'P'
#define PK_FLASH_MAGIC_1 'K'
#define PK_FLASH_MAGIC_2 'L'
#define PK_FLASH_MAGIC_3 '1'
#define PK_FLASH_VERSION 1

// Block 0 (0x000000..0x00FFFF) is owned by QMK wear_leveling (64 KB block erase).
// Per-Key profiles occupy 8 x 32 KB (0x010000..0x04FFFF), 1 x 4 KB sector per layer.
#define PK_FLASH_BASE_ADDR 0x010000UL
#define PK_PROFILE_STRIDE 0x008000UL
#define PK_SECTOR_SIZE 0x001000UL
#define PK_MAX_PROFILES 8
#define PK_MAX_LAYERS 6
#define PK_KEY_LED_COUNT 100
#define PK_RGB_BYTES (PK_KEY_LED_COUNT * 3)
#define PK_MAX_CHUNK_LEDS 8

#define PK_PREVIEW_TIMEOUT_MS 30000UL

// layer_flags bits[1:0]
#define PK_OPAQUE_INHERIT 0
#define PK_OPAQUE_TRANSPARENT 1
#define PK_OPAQUE_FORCE 2
#define PK_LAYER_FLAGS_RESERVED_MASK 0xFC

typedef struct PACKED {
    uint8_t  magic[4];    // "PKL1"
    uint8_t  version;     // PK_FLASH_VERSION
    uint8_t  layer_flags; // bits[1:0]: 0=inherit, 1=transparent, 2=opaque
    uint8_t  led_count;   // PK_KEY_LED_COUNT (100)
    uint8_t  reserved[5]; // zero
    uint32_t crc32;       // IEEE 802.3 CRC32 over [layer_flags || rgb[300]]
} pk_flash_header_t;

STATIC_ASSERT(sizeof(pk_flash_header_t) == 16, "pk_flash_header_t must be 16 bytes");

typedef enum {
    PK_OK                = 0x00,
    PK_ERR_INVALID_ARG   = 0x02,
    PK_ERR_FLASH_IO      = 0x03,
    PK_ERR_CRC_MISMATCH  = 0x04,
    PK_ERR_EMPTY         = 0x05,
    PK_ERR_INVALID_STATE = 0x06,
} pk_status_t;

void perkey_init(void);
void perkey_render(uint8_t led_min, uint8_t led_max);
void perkey_cycle_toggle(void);
void perkey_exit_preview(void);
void perkey_invalidate_cache(void);

uint8_t perkey_get_valid_profile_mask(void);
uint8_t perkey_get_valid_layer_mask(uint8_t profile);
bool    perkey_is_preview_active(void);

uint32_t perkey_crc32_layer(uint8_t layer_flags, const uint8_t *rgb, size_t rgb_len);

pk_status_t perkey_get_layer_info(uint8_t profile, uint8_t layer, bool *valid, uint8_t *layer_flags, uint32_t *crc32);
pk_status_t perkey_read_chunk(uint8_t profile, uint8_t layer, uint8_t offset, uint8_t count, uint8_t *layer_flags, uint8_t *out_rgb);
pk_status_t perkey_write_chunk(uint8_t profile, uint8_t layer, uint8_t layer_flags, uint8_t offset, uint8_t count, bool live_preview, const uint8_t *in_rgb);
pk_status_t perkey_commit(uint8_t profile, uint8_t layer, uint32_t expected_crc32, uint32_t *out_crc32);
pk_status_t perkey_erase(uint8_t profile, uint8_t layer);
