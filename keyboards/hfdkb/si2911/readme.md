# YUNZII B98 PRO (`hfdkb/si2911`)

Tri-mode (USB / Bluetooth / 2.4G) 98% mechanical keyboard based on the Westberry WB32FQ95 MCU (Cortex-M3, 128 KB Flash, 28 KB SRAM) with dual SNLED27351 RGB matrix drivers (107 LEDs) and external SPI NOR flash (Zbit ZB25VQ80) for wear-leveling EEPROM.

- Keyboard Maintainer: UlasuNoka (Vial port), originally by jonylee@hfd
- Hardware Supported: YUNZII B98 PRO (`hfdkb/si2911`, VID `0xFFFE`, PID `0x00AA`)
- Firmware Target: `hfdkb/si2911:vial` (VialRGB, 6 layers, native QMK `host_driver_t` wireless stack)

## Building

Build inside the pinned QMK CLI container (or a local QMK environment with `arm-none-eabi-gcc`):

```bash
make hfdkb/si2911:vial
```

Output binary: `hfdkb_si2911_vial.bin` (must fit within the 128 KB `WB32FQ95xB` flash region).

## Bootloader and Flashing

Enter `wb32-dfu` bootloader mode:

- `QK_BOOT` keycode (recommended): enters DFU while preserving EEPROM configuration.
- Bootmagic (`Esc` held while plugging in USB): clears EEPROM (`eeconfig_disable()`) and enters DFU.

Flash using `wb32-dfu-updater_cli`:

```bash
make hfdkb/si2911:vial:flash
```

## Notes

- Vial RawHID configuration works in USB mode only.
- Vial unlock combo: `Esc + Enter`.
