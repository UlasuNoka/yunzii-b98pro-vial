#!/usr/bin/env bash
set -euo pipefail

# Runs inside the pinned QMK CLI container with:
#   /qmk_firmware -> patched vial-qmk workspace
#   /out          -> output artifact directory

QMK_DIR="${QMK_DIR:-/qmk_firmware}"
OUT_DIR="${OUT_DIR:-/out}"
KEYBOARD="${KEYBOARD:-hfdkb/si2911}"
KEYMAP="${KEYMAP:-vial}"
OUT_PREFIX="${OUT_PREFIX:-b98pro_vial}"

TARGET="${KEYBOARD//\//_}_${KEYMAP}"

printf '[INFO] Compiling %s:%s inside %s\n' "$KEYBOARD" "$KEYMAP" "$QMK_DIR"
printf '[INFO] Toolchain: %s\n' "$(arm-none-eabi-gcc --version | head -n 1)"

mkdir -p "$OUT_DIR"
cd "$QMK_DIR"

# Explicitly clear QMK_USERSPACE so builds never pick up host external trees,
# and do not pass -Wno-error so warnings fail the build.
export QMK_USERSPACE=""
export SKIP_GIT="yes"

make "${KEYBOARD}:${KEYMAP}:clean" >/dev/null 2>&1 || true
make -j"$(nproc)" "${KEYBOARD}:${KEYMAP}" EXTRALDFLAGS="-Wl,-Map=.build/${TARGET}.map,--cref"

for ext in bin hex elf; do
    src="${QMK_DIR}/.build/${TARGET}.${ext}"
    if [[ ! -f "$src" && -f "${QMK_DIR}/${TARGET}.${ext}" ]]; then
        src="${QMK_DIR}/${TARGET}.${ext}"
    fi
    [[ -f "$src" ]] || {
        printf '[ERROR] Expected build output missing: %s\n' "$src" >&2
        exit 1
    }
    cp -f "$src" "${OUT_DIR}/${OUT_PREFIX}.${ext}"
done

map_src="${QMK_DIR}/.build/${TARGET}.map"
[[ -f "$map_src" ]] || {
    printf '[ERROR] Expected linker map missing: %s\n' "$map_src" >&2
    exit 1
}
cp -f "$map_src" "${OUT_DIR}/${OUT_PREFIX}.map"

# Export section sizes and ELF symbols from the container toolchain so host
# verification scripts do not require arm-none-eabi-binutils.
arm-none-eabi-size -A "${OUT_DIR}/${OUT_PREFIX}.elf" > "${OUT_DIR}/${OUT_PREFIX}.sections.txt"
arm-none-eabi-nm -n "${OUT_DIR}/${OUT_PREFIX}.elf" > "${OUT_DIR}/${OUT_PREFIX}.nm.txt"

vial_json="${QMK_DIR}/keyboards/${KEYBOARD}/keymaps/${KEYMAP}/vial.json"
if [[ -f "$vial_json" ]]; then
    cp -f "$vial_json" "${OUT_DIR}/${OUT_PREFIX}.vial.json"
fi

version_h="${QMK_DIR}/.build/obj_${TARGET}/src/version.h"
if [[ -f "$version_h" ]]; then
    build_id_hex="$(sed -n 's/^#define BUILD_ID ((uint32_t)\(0x[0-9A-Fa-f]\{8\}\))/\1/p' "$version_h" | tail -n 1)"
    if [[ -n "$build_id_hex" ]]; then
        printf '%s\n' "$build_id_hex" > "${OUT_DIR}/${OUT_PREFIX}.build_id.txt"
        printf '[INFO] Compiled BUILD_ID: %s\n' "$build_id_hex"
    fi
fi

printf '[OK] Artifacts written to %s (%s.{bin,hex,elf,map})\n' "$OUT_DIR" "$OUT_PREFIX"
