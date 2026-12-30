#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "${SCRIPT_DIR}/scripts/lib/common.sh"

ROOT="$(repo_root)"
load_pins "$ROOT"
require_cmd git docker python3

CLEAN=0
SKIP_FETCH=0

usage() {
    cat <<'EOF'
Usage: ./build.sh [--clean] [--skip-fetch]

Options:
  --clean       Remove work/ and out/ before fetching and compiling.
  --skip-fetch  Reuse existing work/vial-qmk checkout without fetching.
  -h, --help    Show this help message.
EOF
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --clean)
            CLEAN=1
            shift
            ;;
        --skip-fetch)
            SKIP_FETCH=1
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            die "Unknown argument: $1"
            ;;
    esac
done

WORK_DIR="${ROOT}/work/vial-qmk"
OUT_DIR="${ROOT}/out"

if [[ "$CLEAN" -eq 1 ]]; then
    log_info "Cleaning work/ and out/"
    rm -rf "${ROOT}/work" "$OUT_DIR"
fi

mkdir -p "$OUT_DIR"

if [[ "$SKIP_FETCH" -eq 0 ]]; then
    "${ROOT}/scripts/01_fetch_qmk.sh" "$WORK_DIR"
else
    log_info "Skipping fetch (--skip-fetch)"
fi

"${ROOT}/scripts/02_apply_overlay.sh" "$WORK_DIR"

if [[ -z "${QMK_BUILD_ID:-}" ]]; then
    QMK_BUILD_ID="$(python3 "${ROOT}/scripts/compute_build_id.py")"
fi
log_info "Using deterministic QMK_BUILD_ID=${QMK_BUILD_ID}"

log_info "Running pinned container: ${QMK_CLI_IMAGE}"
docker run --rm \
    -u "$(id -u):$(id -g)" \
    -e HOME=/tmp \
    -e KEYBOARD="$KEYBOARD" \
    -e KEYMAP="$KEYMAP" \
    -e OUT_PREFIX="$OUT_PREFIX" \
    -e QMK_BUILD_ID="$QMK_BUILD_ID" \
    -v "${WORK_DIR}:/qmk_firmware" \
    -v "${OUT_DIR}:/out" \
    -v "${ROOT}/scripts/03_compile.sh:/compile.sh:ro" \
    "$QMK_CLI_IMAGE" \
    bash -c "bash /compile.sh"

python3 "${ROOT}/scripts/04_verify_report.py" "$OUT_DIR"
log_ok "Build pipeline finished: ${OUT_DIR}/${OUT_PREFIX}.bin"
