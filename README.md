# YUNZII B98 PRO Vial Firmware Builder

Standalone overlay and patch-queue builder for YUNZII B98 PRO (`hfdkb/si2911`, WB32FQ95 MCU, 128 KB Flash / 28 KB SRAM, Zbit ZB25VQ80 1 MB SPI Flash) built on top of a pinned upstream `vial-qmk` revision.

## Repository Layout

- `config/pins.env` -- pinned commit SHAs for `vial-qmk` and required ChibiOS/LUFA/printf submodules, immutable QMK CLI container digest, and memory limits.
- `keyboards/hfdkb/si2911/` -- board, tri-mode (USB / 2.4G / Bluetooth) driver, `bled` lighting controller, and `vial` keymap overlay.
- `patches/` -- ordered patch series (`patches/series`) applied to upstream `vial-qmk` with zero fuzz.
- `modules/` -- reserved directory for QMK Community Modules.
- `scripts/` -- modular fetch, overlay, container compile, binary verification, and static audit scripts.
- `build.sh` -- single local entrypoint running the full pipeline in the pinned Docker image.
- `.github/workflows/` -- automated `lint.yml` (`actionlint`, `shellcheck`, `audit.py`) and `build.yml` (CI build + optional draft release).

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

## Static Audit

```bash
python3 scripts/audit.py
```
