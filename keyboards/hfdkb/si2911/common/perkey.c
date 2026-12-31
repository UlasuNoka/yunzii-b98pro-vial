#include "perkey.h"
#include "bt_task.h"
#include "ext_cfg.h"
#include "flash.h"
#include "lib/lib8tion/lib8tion.h"
#include <string.h>

// Single active-layer RAM buffer (~320 B total in .bss) to stay well within
// WB32FQ95xB SRAM and 2 KB .pstack budgets.
static uint8_t  pk_rgb[PK_RGB_BYTES];
static uint8_t  pk_valid_layer_mask[PK_MAX_PROFILES];
static uint8_t  pk_loaded_profile = 0xFF;
static uint8_t  pk_loaded_layer   = 0xFF;
static uint8_t  pk_loaded_flags   = 0;
static bool     pk_loaded_valid   = false;
static bool     pk_staging_dirty  = false;
static bool     pk_preview_active = false;
static uint32_t pk_preview_timer  = 0;
static uint32_t pk_staging_timer  = 0;

static inline uint32_t pk_sector_addr(uint8_t profile, uint8_t layer) {
    return PK_FLASH_BASE_ADDR + ((uint32_t)profile * PK_PROFILE_STRIDE) + ((uint32_t)layer * PK_SECTOR_SIZE);
}

static bool pk_header_is_valid(const pk_flash_header_t *hdr) {
    if (hdr->magic[0] != PK_FLASH_MAGIC_0 || hdr->magic[1] != PK_FLASH_MAGIC_1 ||
        hdr->magic[2] != PK_FLASH_MAGIC_2 || hdr->magic[3] != PK_FLASH_MAGIC_3) {
        return false;
    }
    if (hdr->version != PK_FLASH_VERSION || hdr->led_count != PK_KEY_LED_COUNT) {
        return false;
    }
    if ((hdr->layer_flags & PK_LAYER_FLAGS_RESERVED_MASK) != 0 || (hdr->layer_flags & 0x03U) > PK_OPAQUE_FORCE) {
        return false;
    }
    return true;
}

static uint32_t crc32_update(uint32_t crc, const uint8_t *buf, size_t len) {
    for (size_t i = 0; i < len; i++) {
        crc ^= buf[i];
        for (uint8_t b = 0; b < 8; b++) {
            uint32_t mask = -(crc & 1U);
            crc           = (crc >> 1) ^ (0xEDB88320UL & mask);
        }
    }
    return crc;
}

uint32_t perkey_crc32_layer(uint8_t layer_flags, const uint8_t *rgb, size_t rgb_len) {
    uint32_t crc = 0xFFFFFFFFUL;
    crc          = crc32_update(crc, &layer_flags, 1);
    crc          = crc32_update(crc, rgb, rgb_len);
    return ~crc;
}

static bool pk_load_flash_into_buf(uint8_t profile, uint8_t layer) {
    pk_flash_header_t hdr;
    uint32_t          addr = pk_sector_addr(profile, layer);
    if (flash_read_range(addr, &hdr, sizeof(hdr)) != FLASH_STATUS_SUCCESS) {
        return false;
    }
    if (!pk_header_is_valid(&hdr)) {
        pk_valid_layer_mask[profile] &= (uint8_t)~(1U << layer);
        return false;
    }
    if (flash_read_range(addr + sizeof(hdr), pk_rgb, sizeof(pk_rgb)) != FLASH_STATUS_SUCCESS) {
        return false;
    }
    uint32_t calc = perkey_crc32_layer(hdr.layer_flags, pk_rgb, sizeof(pk_rgb));
    if (calc != hdr.crc32) {
        pk_valid_layer_mask[profile] &= (uint8_t)~(1U << layer);
        return false;
    }
    pk_loaded_profile = profile;
    pk_loaded_layer   = layer;
    pk_loaded_flags   = hdr.layer_flags;
    pk_loaded_valid   = true;
    pk_staging_dirty  = false;
    return true;
}

void perkey_invalidate_cache(void) {
    pk_loaded_profile = 0xFF;
    pk_loaded_layer   = 0xFF;
    pk_loaded_flags   = 0;
    pk_loaded_valid   = false;
    pk_staging_dirty  = false;
}

void perkey_exit_preview(void) {
    if (!pk_preview_active) {
        return;
    }
    pk_preview_active = false;
    if (pk_staging_dirty) {
        perkey_invalidate_cache();
    }
}

void perkey_init(void) {
    memset(pk_valid_layer_mask, 0, sizeof(pk_valid_layer_mask));
    perkey_invalidate_cache();
    pk_preview_active = false;

    pk_flash_header_t hdr;
    for (uint8_t p = 0; p < PK_MAX_PROFILES; p++) {
        for (uint8_t l = 0; l < PK_MAX_LAYERS; l++) {
            if (flash_read_range(pk_sector_addr(p, l), &hdr, sizeof(hdr)) == FLASH_STATUS_SUCCESS && pk_header_is_valid(&hdr)) {
                pk_valid_layer_mask[p] |= (uint8_t)(1U << l);
            }
        }
    }
}

uint8_t perkey_get_valid_profile_mask(void) {
    uint8_t mask = 0;
    for (uint8_t p = 0; p < PK_MAX_PROFILES; p++) {
        if (pk_valid_layer_mask[p] != 0) {
            mask |= (uint8_t)(1U << p);
        }
    }
    return mask;
}

uint8_t perkey_get_valid_layer_mask(uint8_t profile) {
    if (profile >= PK_MAX_PROFILES) {
        return 0;
    }
    return pk_valid_layer_mask[profile];
}

bool perkey_is_preview_active(void) {
    return pk_preview_active;
}

void perkey_cycle_toggle(void) {
    perkey_exit_preview();

    uint8_t start = ext_cfg.per_key_enable ? (uint8_t)(ext_cfg.per_key_profile + 1U) : 0U;
    for (uint8_t p = start; p < PK_MAX_PROFILES; p++) {
        if (pk_valid_layer_mask[p] != 0) {
            ext_cfg.per_key_enable  = 1;
            ext_cfg.per_key_profile = p;
            perkey_invalidate_cache();
            ext_cfg_save();
            return;
        }
    }

    if (ext_cfg.per_key_enable) {
        ext_cfg.per_key_enable = 0;
        perkey_invalidate_cache();
        ext_cfg_save();
    }
}

void perkey_render(uint8_t led_min, uint8_t led_max) {
    if (!rgb_matrix_get_flags() || backlight_sleep_flag) {
        return;
    }

    if (pk_preview_active) {
        if (dev_info.devs != DEVS_USB || timer_elapsed32(pk_preview_timer) >= PK_PREVIEW_TIMEOUT_MS) {
            perkey_exit_preview();
        }
    }

    if (!pk_preview_active) {
        if (pk_staging_dirty) {
            // Keep dirty staging buffer intact between non-preview WRITE_CHUNK packets and COMMIT.
            if (dev_info.devs == DEVS_USB && timer_elapsed32(pk_staging_timer) < PK_PREVIEW_TIMEOUT_MS) {
                return;
            }
            perkey_invalidate_cache();
        }
        if (!ext_cfg.per_key_enable || ext_cfg.per_key_profile >= PK_MAX_PROFILES) {
            return;
        }
        uint8_t active_layer = get_highest_layer(layer_state | default_layer_state);
        if (active_layer >= PK_MAX_LAYERS) {
            return;
        }
        if ((pk_valid_layer_mask[ext_cfg.per_key_profile] & (uint8_t)(1U << active_layer)) == 0) {
            return;
        }
        if (!pk_loaded_valid || pk_loaded_profile != ext_cfg.per_key_profile || pk_loaded_layer != active_layer) {
            if (!pk_load_flash_into_buf(ext_cfg.per_key_profile, active_layer)) {
                perkey_invalidate_cache();
                return;
            }
        }
    }

    uint8_t limit = (led_max < PK_KEY_LED_COUNT) ? led_max : PK_KEY_LED_COUNT;
    if (led_min >= limit) {
        return;
    }

    uint8_t opaque_mode = pk_loaded_flags & 0x03U;
    bool    opaque      = (opaque_mode == PK_OPAQUE_FORCE) ? true : ((opaque_mode == PK_OPAQUE_TRANSPARENT) ? false : (ext_cfg.per_key_opaque != 0));
    uint8_t val         = rgb_matrix_get_val();

    for (uint8_t i = led_min; i < limit; i++) {
        uint16_t base = (uint16_t)i * 3U;
        uint8_t  r    = pk_rgb[base];
        uint8_t  g    = pk_rgb[base + 1U];
        uint8_t  b    = pk_rgb[base + 2U];
        if (!opaque && (r | g | b) == 0) {
            continue;
        }
        rgb_matrix_set_color(i, scale8(r, val), scale8(g, val), scale8(b, val));
    }
}

pk_status_t perkey_get_layer_info(uint8_t profile, uint8_t layer, bool *valid, uint8_t *layer_flags, uint32_t *crc32) {
    if (profile >= PK_MAX_PROFILES || layer >= PK_MAX_LAYERS) {
        return PK_ERR_INVALID_ARG;
    }
    *valid       = false;
    *layer_flags = 0;
    *crc32       = 0;

    if ((pk_valid_layer_mask[profile] & (uint8_t)(1U << layer)) == 0) {
        return PK_OK;
    }

    pk_flash_header_t hdr;
    if (flash_read_range(pk_sector_addr(profile, layer), &hdr, sizeof(hdr)) != FLASH_STATUS_SUCCESS) {
        return PK_ERR_FLASH_IO;
    }
    if (!pk_header_is_valid(&hdr)) {
        pk_valid_layer_mask[profile] &= (uint8_t)~(1U << layer);
        return PK_OK;
    }

    *valid       = true;
    *layer_flags = hdr.layer_flags;
    *crc32       = hdr.crc32;
    return PK_OK;
}

pk_status_t perkey_read_chunk(uint8_t profile, uint8_t layer, uint8_t offset, uint8_t count, uint8_t *layer_flags, uint8_t *out_rgb) {
    if (profile >= PK_MAX_PROFILES || layer >= PK_MAX_LAYERS || count == 0 || count > PK_MAX_CHUNK_LEDS || (uint16_t)offset + count > PK_KEY_LED_COUNT) {
        return PK_ERR_INVALID_ARG;
    }

    if (pk_loaded_profile == profile && pk_loaded_layer == layer && (pk_staging_dirty || pk_loaded_valid)) {
        *layer_flags = pk_loaded_flags;
        memcpy(out_rgb, &pk_rgb[(uint16_t)offset * 3U], (size_t)count * 3U);
        return PK_OK;
    }

    if ((pk_valid_layer_mask[profile] & (uint8_t)(1U << layer)) == 0) {
        return PK_ERR_EMPTY;
    }

    pk_flash_header_t hdr;
    uint32_t          addr = pk_sector_addr(profile, layer);
    if (flash_read_range(addr, &hdr, sizeof(hdr)) != FLASH_STATUS_SUCCESS) {
        return PK_ERR_FLASH_IO;
    }
    if (!pk_header_is_valid(&hdr)) {
        pk_valid_layer_mask[profile] &= (uint8_t)~(1U << layer);
        return PK_ERR_EMPTY;
    }

    if (flash_read_range(addr + sizeof(hdr) + ((uint32_t)offset * 3UL), out_rgb, (size_t)count * 3U) != FLASH_STATUS_SUCCESS) {
        return PK_ERR_FLASH_IO;
    }
    *layer_flags = hdr.layer_flags;
    return PK_OK;
}

pk_status_t perkey_write_chunk(uint8_t profile, uint8_t layer, uint8_t layer_flags, uint8_t offset, uint8_t count, bool live_preview, const uint8_t *in_rgb) {
    if (profile >= PK_MAX_PROFILES || layer >= PK_MAX_LAYERS) {
        return PK_ERR_INVALID_ARG;
    }
    if ((layer_flags & PK_LAYER_FLAGS_RESERVED_MASK) != 0 || (layer_flags & 0x03U) > PK_OPAQUE_FORCE) {
        return PK_ERR_INVALID_ARG;
    }
    if (count > PK_MAX_CHUNK_LEDS || (count > 0 && ((uint16_t)offset + count > PK_KEY_LED_COUNT))) {
        return PK_ERR_INVALID_ARG;
    }

    // Explicit preview exit via control packet (count == 0, live_preview == 0).
    if (count == 0 && !live_preview) {
        perkey_exit_preview();
        return PK_OK;
    }

    // Switching staging target preloads existing flash content so partial edits preserve untouched LEDs.
    if (pk_loaded_profile != profile || pk_loaded_layer != layer || (!pk_staging_dirty && !pk_loaded_valid)) {
        bool loaded = false;
        if ((pk_valid_layer_mask[profile] & (uint8_t)(1U << layer)) != 0) {
            loaded = pk_load_flash_into_buf(profile, layer);
        }
        if (!loaded) {
            memset(pk_rgb, 0, sizeof(pk_rgb));
            pk_loaded_profile = profile;
            pk_loaded_layer   = layer;
            pk_loaded_valid   = false;
        }
    }

    pk_loaded_flags  = layer_flags;
    pk_staging_dirty = true;
    pk_staging_timer = timer_read32();

    if (count > 0) {
        memcpy(&pk_rgb[(uint16_t)offset * 3U], in_rgb, (size_t)count * 3U);
    }

    if (live_preview) {
        pk_preview_active = true;
        pk_preview_timer  = timer_read32();
    } else {
        pk_preview_active = false;
    }

    return PK_OK;
}

pk_status_t perkey_commit(uint8_t profile, uint8_t layer, uint32_t expected_crc32, uint32_t *out_crc32) {
    if (profile >= PK_MAX_PROFILES || layer >= PK_MAX_LAYERS) {
        return PK_ERR_INVALID_ARG;
    }
    if (pk_loaded_profile != profile || pk_loaded_layer != layer || (!pk_staging_dirty && !pk_loaded_valid)) {
        return PK_ERR_INVALID_STATE;
    }

    uint32_t crc = perkey_crc32_layer(pk_loaded_flags, pk_rgb, sizeof(pk_rgb));
    if (expected_crc32 != 0 && expected_crc32 != crc) {
        return PK_ERR_CRC_MISMATCH;
    }

    uint32_t addr = pk_sector_addr(profile, layer);
    if (flash_erase_sector(addr) != FLASH_STATUS_SUCCESS) {
        return PK_ERR_FLASH_IO;
    }

    pk_flash_header_t hdr;
    memset(&hdr, 0, sizeof(hdr));
    hdr.magic[0]    = PK_FLASH_MAGIC_0;
    hdr.magic[1]    = PK_FLASH_MAGIC_1;
    hdr.magic[2]    = PK_FLASH_MAGIC_2;
    hdr.magic[3]    = PK_FLASH_MAGIC_3;
    hdr.version     = PK_FLASH_VERSION;
    hdr.layer_flags = pk_loaded_flags;
    hdr.led_count   = PK_KEY_LED_COUNT;
    hdr.crc32       = crc;

    if (flash_write_range(addr, &hdr, sizeof(hdr)) != FLASH_STATUS_SUCCESS ||
        flash_write_range(addr + sizeof(hdr), pk_rgb, sizeof(pk_rgb)) != FLASH_STATUS_SUCCESS) {
        pk_valid_layer_mask[profile] &= (uint8_t)~(1U << layer);
        return PK_ERR_FLASH_IO;
    }

    pk_valid_layer_mask[profile] |= (uint8_t)(1U << layer);
    pk_staging_dirty  = false;
    pk_loaded_valid   = true;
    pk_preview_active = false;
    *out_crc32        = crc;
    return PK_OK;
}

pk_status_t perkey_erase(uint8_t profile, uint8_t layer) {
    if (profile >= PK_MAX_PROFILES || (layer != 0xFF && layer >= PK_MAX_LAYERS)) {
        return PK_ERR_INVALID_ARG;
    }

    uint8_t l_start = (layer == 0xFF) ? 0 : layer;
    uint8_t l_end   = (layer == 0xFF) ? (PK_MAX_LAYERS - 1) : layer;

    for (uint8_t l = l_start; l <= l_end; l++) {
        if (flash_erase_sector(pk_sector_addr(profile, l)) != FLASH_STATUS_SUCCESS) {
            return PK_ERR_FLASH_IO;
        }
        pk_valid_layer_mask[profile] &= (uint8_t)~(1U << l);
        if (pk_loaded_profile == profile && pk_loaded_layer == l) {
            pk_preview_active = false;
            perkey_invalidate_cache();
        }
    }

    if (ext_cfg.per_key_enable && ext_cfg.per_key_profile == profile && pk_valid_layer_mask[profile] == 0) {
        ext_cfg.per_key_enable = 0;
        ext_cfg_save();
    }

    return PK_OK;
}
