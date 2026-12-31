# YUNZII B98 PRO Vial Firmware Builder

Standalone overlay and patch-queue builder for YUNZII B98 PRO (`hfdkb/si2911`, WB32FQ95 MCU, 128 KB Flash / 28 KB SRAM, Zbit ZB25VQ80 1 MB SPI Flash) built on top of a pinned upstream `vial-qmk` revision.

## Repository Layout

- `config/pins.env` -- pinned commit SHAs for `vial-qmk` and required ChibiOS/LUFA/printf submodules, immutable QMK CLI container digest, and memory limits.
- `keyboards/hfdkb/si2911/` -- board, tri-mode (USB / 2.4G / Bluetooth) driver, `bled` lighting controller, and `vial` keymap overlay.
- `patches/` -- ordered patch series (`patches/series`) applied to upstream `vial-qmk` with zero fuzz.
- `modules/` -- reserved directory for QMK Community Modules.
- `docs/` -- hardware & protocol specifications (`docs/protocol_0xFB.md`).
- `web/` -- zero-dependency offline WebHID configurator (**YUNZII B98 PRO Studio**) with isolated transport layer ready for future Tauri/Rust `hidapi` packaging.
- `tests/` -- host C-harness protocol tests (`tests/test_proto_fb.py`) and Node.js web codec/geometry tests (`tests/test_web_proto.mjs`).
- `scripts/` -- modular fetch, overlay, container compile, binary verification, and static audit scripts.
- `build.sh` -- single local entrypoint running the full pipeline in the pinned Docker image.
- `.github/workflows/` -- automated `lint.yml` (`actionlint`, `shellcheck`, `audit.py`, C-harness & web tests) and `build.yml` (raw `b98pro_vial.bin` artifact + `b98pro-vial-extras` archive + optional draft release).

## Local Build

Requirements: `git`, `docker`, `python3`.

```bash
./build.sh
```

Options:

- `./build.sh --clean` -- remove `work/` and `out/` before rebuilding from scratch.
- `./build.sh --skip-fetch` -- reuse existing `work/vial-qmk` checkout.

Build outputs are written to `out/`:

- `b98pro_vial.bin` -- WB32 DFU flashable binary
- `b98pro_vial.hex`, `b98pro_vial.elf`, `b98pro_vial.map`
- `b98pro_vial.vial.json`, `SHA256SUMS.txt`, `summary.md`

## Flashing

Enter `wb32-dfu` bootloader mode via the `QK_BOOT` keycode (preserves EEPROM configuration; holding `Esc` at power-on triggers QMK Bootmagic and clears EEPROM), then flash with `wb32-dfu-updater_cli`:

```bash
wb32-dfu-updater_cli -t -s 0x08000000 -D out/b98pro_vial.bin
```

## YUNZII B98 PRO Studio (`web/`)

Run the offline WebHID frontend locally (browsers require `http://localhost` for WebHID and ES modules):

```bash
python3 -m http.server 8080 -d web
```

Open `http://localhost:8080` in Chromium/Edge with the keyboard switched to **USB**, or use **Demo mode** to explore without hardware attached.

## Deterministic BUILD_ID

`scripts/compute_build_id.py` derives a deterministic 24-bit `BUILD_ID` (`0x000001..0xFFFFFE`) from EEPROM-layout parameters (`wear_leveling.logical_size`, matrix/encoder dimensions, layer/macro/Vial table counts, EEPROM feature flags, `VIAL_KEYBOARD_UID`, `EECONFIG_KB_DATA_SIZE`, and `SI2911_EEPROM_SCHEMA_VERSION`) rather than generating a random value per compile. This makes firmware binaries bit-for-bit reproducible and prevents Vial from wiping user EEPROM data across routine firmware updates. Increment `SI2911_EEPROM_SCHEMA_VERSION` in `keyboards/hfdkb/si2911/keymaps/vial/config.h` whenever custom EEPROM structs (`dev_info`/`ext_cfg`) change layout.

## Static Audit & Tests

```bash
python3 scripts/audit.py
python3 tests/test_proto_fb.py
node --test tests/test_web_proto.mjs
```
