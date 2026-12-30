#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "${SCRIPT_DIR}/lib/common.sh"

ROOT="$(repo_root)"
load_pins "$ROOT"
require_cmd git

WORK_DIR="${1:-${ROOT}/work/vial-qmk}"

fetch_repo_at_sha() {
    local dest="$1"
    local url="$2"
    local sha="$3"
    local label="$4"

    if [[ -d "${dest}/.git" ]]; then
        local current_sha=""
        current_sha="$(git -C "$dest" rev-parse HEAD 2>/dev/null || true)"
        if [[ "$current_sha" == "$sha" ]]; then
            log_ok "${label} already at ${sha}"
            return 0
        fi
        log_info "Updating ${label} to ${sha}"
        git -C "$dest" fetch --depth=1 "$url" "$sha"
        git -C "$dest" checkout --detach FETCH_HEAD
    else
        rm -rf "$dest"
        mkdir -p "$dest"
        log_info "Fetching ${label} at ${sha}"
        git -C "$dest" init -q
        git -C "$dest" remote add origin "$url"
        git -C "$dest" fetch --depth=1 origin "$sha"
        git -C "$dest" checkout --detach FETCH_HEAD
    fi

    local actual_sha
    actual_sha="$(git -C "$dest" rev-parse HEAD)"
    [[ "$actual_sha" == "$sha" ]] || die "${label} SHA mismatch: expected ${sha}, got ${actual_sha}"
    log_ok "${label} verified at ${actual_sha}"
}

# Support optional local reference repo (e.g. VIAL_QMK_LOCAL_REF) for offline testing,
# while always validating the exact pinned commit SHAs.
vial_url="${VIAL_QMK_LOCAL_REF:-$VIAL_QMK_REPO}"
fetch_repo_at_sha "$WORK_DIR" "$vial_url" "$VIAL_QMK_SHA" "vial-qmk"

# Only the 4 submodules required by WB32FQ95/ChibiOS USB builds are fetched;
# unused submodules (googletest, vusb, pico-sdk, lvgl) are intentionally skipped.
sub_chibios="${VIAL_QMK_LOCAL_REF:+${VIAL_QMK_LOCAL_REF}/lib/chibios}"
sub_chibios_contrib="${VIAL_QMK_LOCAL_REF:+${VIAL_QMK_LOCAL_REF}/lib/chibios-contrib}"
sub_printf="${VIAL_QMK_LOCAL_REF:+${VIAL_QMK_LOCAL_REF}/lib/printf}"
sub_lufa="${VIAL_QMK_LOCAL_REF:+${VIAL_QMK_LOCAL_REF}/lib/lufa}"

fetch_repo_at_sha "${WORK_DIR}/lib/chibios" "${sub_chibios:-$CHIBIOS_REPO}" "$CHIBIOS_SHA" "lib/chibios"
fetch_repo_at_sha "${WORK_DIR}/lib/chibios-contrib" "${sub_chibios_contrib:-$CHIBIOS_CONTRIB_REPO}" "$CHIBIOS_CONTRIB_SHA" "lib/chibios-contrib"
fetch_repo_at_sha "${WORK_DIR}/lib/printf" "${sub_printf:-$PRINTF_REPO}" "$PRINTF_SHA" "lib/printf"
fetch_repo_at_sha "${WORK_DIR}/lib/lufa" "${sub_lufa:-$LUFA_REPO}" "$LUFA_SHA" "lib/lufa"

log_ok "QMK workspace ready: ${WORK_DIR}"
