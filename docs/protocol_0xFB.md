# YUNZII B98 PRO Custom Raw HID Protocol (`0xFB`)

Binary 32-byte Raw HID subprotocol living alongside VIA (`0x01..0x13`) and Vial (`0xFE`) on the standard QMK Raw HID interface (`VID: 0xFFFE`, `PID: 0x00AA`, `usagePage: 0xFF60`, `usage: 0x61`).

All multi-byte integer fields are **little-endian**. Unused bytes in requests and responses MUST be zero-padded to 32 bytes.

## Transport & Routing

- `quantum/via.c` routes unknown command IDs (`0xFB`) to `raw_hid_receive_kb(data, length)` and transmits the modified 32-byte buffer back via `raw_hid_send()` after return.
- Non-`0xFB` packets received by `raw_hid_receive_kb()` set `data[0] = 0xFF` (`id_unhandled`).
- While Vial unlock is in progress (`vial_unlock_in_progress`), `quantum/via.c` drops non-Vial packets; clients should not issue `0xFB` commands during unlock.

## Framing

Request (Host -> Keyboard, 32 bytes):

| Offset | Size | Field | Description |
| :--- | :---: | :--- | :--- |
| `0` | 1 | `prefix` | Always `0xFB` |
| `1` | 1 | `cmd` | Command ID (`0x01..0x0A`) |
| `2..31` | 30 | `args` | Command-specific arguments |

Response (Keyboard -> Host, 32 bytes):

| Offset | Size | Field | Description |
| :--- | :---: | :--- | :--- |
| `0` | 1 | `prefix` | Always `0xFB` |
| `1` | 1 | `cmd` | Echoed command ID |
| `2` | 1 | `status` | Result status code |
| `3..31` | 29 | `payload` | Command-specific response payload |

### Status Codes

| Code | Name | Meaning |
| :---: | :--- | :--- |
| `0x00` | `OK` | Success |
| `0x01` | `ERR_UNKNOWN_CMD` | Unsupported command ID |
| `0x02` | `ERR_INVALID_ARG` | Parameter out of bounds or invalid value |
| `0x03` | `ERR_FLASH_IO` | External SPI Flash erase/read/write failure |
| `0x04` | `ERR_CRC_MISMATCH` | CRC32 mismatch on commit or corrupted flash sector |
| `0x05` | `ERR_EMPTY` | Requested `(profile, layer)` sector is empty/unwritten |
| `0x06` | `ERR_INVALID_STATE` | Operation invalid for current staging state |

## External SPI Flash Layout (`ZB25VQ80`, 1024 KB)

- `0x000000..0x00FFFF` (64 KB, Block 0): Reserved exclusively for QMK `wear_leveling` (which erases Block 0 via `0xD8`). Never touched by Per-Key storage.
- `0x010000..0x04FFFF` (256 KB, 8 profiles x 32 KB): Per-Key RGB storage.
  - Profile stride: `0x8000` (8 x 4 KB sectors per profile; layers `0..5` occupy sectors `0..5`, sectors `6..7` reserved for future metadata/layers).
  - Sector address: `addr(profile, layer) = 0x010000 + profile * 0x8000 + layer * 0x1000`.
- `0x050000..0x0FEFFF` (700 KB): Free space for future features. (`0x0FF000` is avoided due to upstream `flash_spi.c` `>= EXTERNAL_FLASH_SIZE` guard.)

### Sector Record Layout (316 bytes)

| Offset | Size | Field | Description |
| :--- | :---: | :--- | :--- |
| `0..3` | 4 | `magic` | ASCII `"PKL1"` (`0x50 0x4B 0x4C 0x31`) |
| `4` | 1 | `version` | Record format version (`1`) |
| `5` | 1 | `layer_flags` | Bits `1:0` opaque mode: `0` = inherit `ext_cfg.per_key_opaque`, `1` = force transparent (`RGB(0,0,0)` shows QMK animation), `2` = force opaque (`RGB(0,0,0)` blanks key). Bits `7:2` reserved (`0`). |
| `6` | 1 | `led_count` | Key LED count (`100`, indices `0..99`) |
| `7..11` | 5 | `reserved` | Zero bytes |
| `12..15` | 4 | `crc32` | Standard IEEE 802.3 CRC32 (poly `0xEDB88320`, init `0xFFFFFFFF`, final XOR `0xFFFFFFFF`) computed over 301 bytes: `[layer_flags (1B) || rgb[300]]` |
| `16..315` | 300 | `rgb` | Packed `[R0, G0, B0, ..., R99, G99, B99]` (`0..255` per channel; scaled at render time by `rgb_matrix_get_val()`) |

## Commands

### `0x01` `CMD_GET_INFO`

Returns device capabilities, firmware `BUILD_ID`, and cached valid-layer bitmasks for all 8 profiles.

- Request: `[0xFB, 0x01]`
- Response (`status = 0x00`):

| Offset | Size | Field | Value / Description |
| :--- | :---: | :--- | :--- |
| `3` | 1 | `proto_ver` | `1` |
| `4` | 1 | `key_led_count` | `100` |
| `5` | 1 | `aux_led_count` | `7` (`2` Type-C + `5` side) |
| `6` | 1 | `layer_count` | `6` |
| `7` | 1 | `profile_count` | `8` |
| `8` | 1 | `max_brightness` | `180` (`RGB_MATRIX_MAXIMUM_BRIGHTNESS`) |
| `9..12` | 4 | `build_id` | `BUILD_ID` (`u32 LE`) |
| `13..14` | 2 | `flash_size_kb` | `1024` (`u16 LE`) |
| `15` | 1 | `ext_cfg_ver` | `SI2911_EXT_CFG_VERSION` (`1`) |
| `16` | 1 | `valid_profile_mask` | Bit `p` (`0..7`) set if profile `p` has at least one valid layer |
| `17..24` | 8 | `valid_layer_masks[8]` | Byte `p`: bit `l` (`0..5`) set if `(p, l)` is valid in flash |

### `0x02` `CMD_GET_TELEMETRY`

Returns live battery, wireless link, layer, RGB, and uptime state.

- Request: `[0xFB, 0x02]`
- Response (`status = 0x00`):

| Offset | Size | Field | Description |
| :--- | :---: | :--- | :--- |
| `3` | 1 | `pvol` | Battery percentage (`0..100`) |
| `4` | 1 | `charge_flags` | `bit0`: USB cable present, `bit1`: charging, `bit2`: fully charged, `bit3`: `low_vol` warning active |
| `5` | 1 | `devs` | Active transport (`0=USB`, `1=BT1`, `2=BT2`, `3=BT3`, `4=2.4G`) |
| `6` | 1 | `bt_flags` | `bit0`: wireless paired, `bit1`: pairing active |
| `7` | 1 | `active_layer` | Highest active layer (`0..5`) |
| `8` | 1 | `default_layer` | Default base layer (`0` Win, `2` Mac) |
| `9` | 1 | `rgb_enabled` | `1` if RGB matrix flags != `LED_FLAG_NONE` and not sleeping, else `0` |
| `10` | 1 | `rgb_mode` | Current `rgb_matrix_config.mode` |
| `11` | 1 | `rgb_val` | Current `rgb_matrix_get_val()` (`0..180`) |
| `12..15` | 4 | `uptime_ms` | `timer_read32()` (`u32 LE`) |
| `16` | 1 | `locks` | `bit0`: Caps Lock, `bit1`: Num Lock, `bit2`: Scroll Lock, `bit3`: Win Lock (`no_gui`), `bit4`: NKRO, `bit5`: Caps Word, `bit6`: Combos enabled |
| `17` | 1 | `rgb_flags` | Current `rgb_matrix_get_flags()` (`0x00` = `LED_FLAG_NONE`, `0xFF` = `LED_FLAG_ALL`) |

### `0x03` `CMD_GET_CFG`

Returns the 19-byte board configuration snapshot combining `dev_info` (`bled`/`sled` mode & color) and `ext_cfg`.

- Request: `[0xFB, 0x03]`
- Response (`status = 0x00`, `data[3..21]`):

| Offset | Field | Valid Range |
| :--- | :--- | :--- |
| `3` | `bled_mode` | `0..3` |
| `4` | `bled_color` | `1..8` |
| `5` | `bled_val` | `0..180` |
| `6` | `bled_speed` | `0..255` |
| `7` | `sled_mode` | `0..4` |
| `8` | `sled_color` | `0..8` |
| `9` | `sled_val` | `0..180` |
| `10` | `sled_speed` | `0..255` |
| `11` | `ind_mode` | `0=ALWAYS`, `1=FN_ONLY`, `2=OFF` |
| `12` | `ind_color_idx` | `0..7` preset, `0xFF` custom RGB |
| `13` | `ind_r` | `0..255` |
| `14` | `ind_g` | `0..255` |
| `15` | `ind_b` | `0..255` |
| `16` | `react_mode` | `0=Release`, `1=Press`, `2=Hold Glow` |
| `17` | `led_off_min` | `0..255` (`0` = disabled) |
| `18` | `deep_sleep_min` | `0..255` (`0` = disabled) |
| `19` | `per_key_enable` | `0..1` |
| `20` | `per_key_profile` | `0..7` |
| `21` | `per_key_opaque` | `0=transparent`, `1=opaque` |

### `0x04` `CMD_SET_CFG`

Updates any subset of configuration fields atomically (all selected fields are validated before applying).

- Request:
  - `data[2]`: `persist` (`0` = update RAM only for live slider preview, `1` = persist to EEPROM).
  - `data[3..4]`: `field_mask` (`u16 LE`).
  - `data[5..23]`: fixed-offset field slots matching `CMD_GET_CFG` order:

| Mask Bit | Request Offset(s) | Field(s) |
| :---: | :--- | :--- |
| `0` | `5` | `bled_mode` (`0..3`) |
| `1` | `6` | `bled_color` (`1..8`) |
| `2` | `7` | `bled_val` (`0..180`) |
| `3` | `8` | `bled_speed` (`0..255`) |
| `4` | `9` | `sled_mode` (`0..4`) |
| `5` | `10` | `sled_color` (`0..8`) |
| `6` | `11` | `sled_val` (`0..180`) |
| `7` | `12` | `sled_speed` (`0..255`) |
| `8` | `13` | `ind_mode` (`0..2`) |
| `9` | `14..17` | `ind_color_idx`, `ind_r`, `ind_g`, `ind_b` (if `ind_color_idx < 8`, firmware applies the preset RGB; if `0xFF`, stores `ind_r/g/b`) |
| `10` | `18` | `react_mode` (`0..2`) |
| `11` | `19` | `led_off_min` (`0..255`) |
| `12` | `20` | `deep_sleep_min` (`0..255`) |
| `13` | `21` | `per_key_enable` (`0..1`) |
| `14` | `22` | `per_key_profile` (`0..7`) |
| `15` | `23` | `per_key_opaque` (`0..1`) |

- Response: on `OK`, `data[3..21]` returns the updated 19-byte config snapshot (same layout as `CMD_GET_CFG`).

### `0x05` `CMD_PERKEY_GET_LAYER_INFO`

Reads metadata and stored CRC32 of a single `(profile, layer)` without transferring RGB data.

- Request: `data[2] = profile (0..7)`, `data[3] = layer (0..5)`.
- Response (`status = 0x00`):
  - `data[3]`: `valid` (`0` = empty, `1` = valid)
  - `data[4]`: `layer_flags` (`0` if empty)
  - `data[5..8]`: `crc32` (`u32 LE`, `0` if empty)

### `0x06` `CMD_PERKEY_READ_CHUNK`

Reads up to 8 LED RGB triples (24 bytes) from `(profile, layer)`. Does not disturb the active render cache when reading another layer.

- Request: `data[2] = profile (0..7)`, `data[3] = layer (0..5)`, `data[4] = led_offset (0..99)`, `data[5] = count (1..8, offset + count <= 100)`.
- Response (`status = 0x00`; returns `ERR_EMPTY` if unwritten):
  - `data[3] = profile`, `data[4] = layer`, `data[5] = layer_flags`, `data[6] = led_offset`, `data[7] = count`
  - `data[8 .. 8 + count*3 - 1] = rgb_data`

### `0x07` `CMD_PERKEY_WRITE_CHUNK`

Stages up to 8 LED RGB triples into the 300-byte RAM buffer for `(profile, layer)` and controls live preview.

- Request:
  - `data[2] = profile (0..7)`
  - `data[3] = layer (0..5)`
  - `data[4] = layer_flags` (bits `1:0` in `0..2`, bits `7:2` must be `0`)
  - `data[5] = led_offset` (`0..99` when `count > 0`)
  - `data[6] = count` (`0..8`, `led_offset + count <= 100`)
  - `data[7] = flags`: `bit0 = live_preview` (`1` = display staging buffer immediately even if `layer` is inactive or `per_key_enable == 0`; `0` = disable live preview)
  - `data[8 .. 8 + count*3 - 1] = rgb_data`
- Behavior:
  - Switching staging to a new `(profile, layer)` preloads its existing flash contents (or zeros if empty) before applying the chunk, preserving untouched LEDs.
  - `count == 0` acts as a preview control packet: `flags=1` keeps live preview alive for `(profile, layer)` (and updates `layer_flags`); `flags=0` exits live preview immediately and restores normal layer rendering.
  - Live preview automatically times out after 30 seconds without `PERKEY_WRITE_CHUNK` activity, on `CMD_PERKEY_COMMIT`, on `CMD_PERKEY_ERASE`, or upon leaving USB mode (`devs != DEVS_USB`).
- Response (`status = 0x00`): `data[3] = profile`, `data[4] = layer`, `data[5] = led_offset`, `data[6] = count`, `data[7] = preview_active`.

### `0x08` `CMD_PERKEY_COMMIT`

Persists the staged `(profile, layer)` RAM buffer to its 4 KB flash sector and exits live preview.

- Request:
  - `data[2] = profile (0..7)`
  - `data[3] = layer (0..5)`
  - `data[4..7] = expected_crc32` (`u32 LE`; `0` skips host CRC comparison)
- Behavior:
  - Returns `ERR_INVALID_STATE` if the staging buffer does not match `(profile, layer)`.
  - Computes IEEE 802.3 CRC32 over `[layer_flags || rgb[300]]`. If `expected_crc32 != 0` and differs, returns `ERR_CRC_MISMATCH` without erasing flash.
  - Erases sector `addr(profile, layer)`, writes the 316-byte record, updates `valid_layer_mask[profile]`, clears staging dirty and live preview flags.
- Response (`status = 0x00`): `data[3] = profile`, `data[4] = layer`, `data[5..8] = crc32` (`u32 LE`), `data[9] = valid_layer_mask[profile]`.

### `0x09` `CMD_PERKEY_ERASE`

Erases a single `(profile, layer)` sector or all 6 layers of a profile.

- Request: `data[2] = profile (0..7)`, `data[3] = layer` (`0..5` or `0xFF` to erase all 6 layers of `profile`).
- Behavior: erases sector(s), clears matching bit(s) in `valid_layer_mask[profile]`, and exits live preview if it targeted erased data. Preserves `ext_cfg.per_key_enable` so users can immediately repaint an erased layer without re-enabling `PK_TOG` (empty layers transparently pass through the background animation).
- Response (`status = 0x00`): `data[3] = profile`, `data[4] = layer`, `data[5] = valid_layer_mask[profile]`.

### `0x0A` `CMD_SET_RGB_FLAGS`

Safely toggles main matrix LEDs (`LED_FLAG_NONE` / `LED_FLAG_ALL`) without disabling `rgb_matrix_config.enable`, preserving `rgb_matrix_indicators_advanced_user()` for BLED, SLED, and status indicators.

- Request:
  - `data[2] = flags`: `0x00` (`LED_FLAG_NONE`, matrix off) or `0xFF` (`LED_FLAG_ALL`, matrix on). Any other value returns `ERR_INVALID_ARG`.
  - `data[3] = persist`: `0` (RAM only) or `1` (persist to EEPROM).
- Behavior:
  - Ensures `rgb_matrix_config.enable` is active (re-enabling via `rgb_matrix_enable()` or `rgb_matrix_enable_noeeprom()` if it was disabled externally).
  - Applies `flags` via `rgb_matrix_set_flags()` / `rgb_matrix_set_flags_noeeprom()`.
  - When `flags == 0x00`, immediately clears all matrix LEDs (`rgb_matrix_set_color_all(0, 0, 0)`).
- Response (`status = 0x00`): `data[3] = rgb_flags`, `data[4] = rgb_enabled` (`1` if `rgb_flags != 0x00` and not sleeping, else `0`).
