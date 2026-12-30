#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "${SCRIPT_DIR}/lib/common.sh"

ROOT="$(repo_root)"
load_pins "$ROOT"
require_cmd git cp

WORK_DIR="${1:-${ROOT}/work/vial-qmk}"
[[ -d "${WORK_DIR}/.git" ]] || die "QMK workspace not found: ${WORK_DIR} (run scripts/01_fetch_qmk.sh first)"

actual_sha="$(git -C "$WORK_DIR" rev-parse HEAD)"
[[ "$actual_sha" == "$VIAL_QMK_SHA" ]] || die "Expected vial-qmk at ${VIAL_QMK_SHA}, got ${actual_sha}"

# Reset tracked files and remove untracked overlay remnants while preserving lib/* submodules.
log_info "Resetting QMK workspace to clean ${VIAL_QMK_SHA}"
git -C "$WORK_DIR" reset --hard "$VIAL_QMK_SHA" >/dev/null
git -C "$WORK_DIR" clean -fd -e /lib/ >/dev/null

# Apply patch series strictly with zero fuzz.
SERIES_FILE="${ROOT}/patches/series"
[[ -f "$SERIES_FILE" ]] || die "Missing patch series file: ${SERIES_FILE}"

patch_count=0
while IFS= read -r patch_name || [[ -n "$patch_name" ]]; do
    [[ -z "$patch_name" || "$patch_name" == \#* ]] && continue
    patch_path="${ROOT}/patches/${patch_name}"
    [[ -f "$patch_path" ]] || die "Patch listed in series not found: ${patch_path}"
    log_info "Applying patch: ${patch_name}"
    git -C "$WORK_DIR" apply --check "$patch_path"
    git -C "$WORK_DIR" apply "$patch_path"
    patch_count=$((patch_count + 1))
done < "$SERIES_FILE"
log_ok "Applied ${patch_count} patch(es) cleanly"

# Overlay keyboard directory cleanly.
KB_SRC="${ROOT}/keyboards/${KEYBOARD}"
KB_DST="${WORK_DIR}/keyboards/${KEYBOARD}"
[[ -d "$KB_SRC" ]] || die "Keyboard overlay directory not found: ${KB_SRC}"
rm -rf "$KB_DST"
mkdir -p "$(dirname "$KB_DST")"
cp -a "$KB_SRC" "$KB_DST"
log_ok "Installed keyboard overlay: keyboards/${KEYBOARD}"

# Overlay QMK Community Modules if any real module subdirectories exist under modules/.
module_count=0
if [[ -d "${ROOT}/modules" ]]; then
    for mod_dir in "${ROOT}/modules"/*; do
        [[ -d "$mod_dir" ]] || continue
        mod_name="$(basename "$mod_dir")"
        rm -rf "${WORK_DIR}/modules/${mod_name}"
        mkdir -p "${WORK_DIR}/modules"
        cp -a "$mod_dir" "${WORK_DIR}/modules/${mod_name}"
        log_info "Installed module overlay: modules/${mod_name}"
        module_count=$((module_count + 1))
    done
fi
if [[ "$module_count" -gt 0 ]]; then
    log_ok "Installed ${module_count} community module(s)"
fi
