#!/usr/bin/env bash
# Shared logging and pin-loading helpers for build scripts.

log_info() {
    printf '[INFO] %s\n' "$*"
}

log_ok() {
    printf '[OK] %s\n' "$*"
}

log_warn() {
    printf '[WARN] %s\n' "$*" >&2
}

log_error() {
    printf '[ERROR] %s\n' "$*" >&2
}

die() {
    log_error "$*"
    exit 1
}

repo_root() {
    local script_dir
    script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
    printf '%s\n' "$script_dir"
}

load_pins() {
    local root="${1:-$(repo_root)}"
    local pins_file="${root}/config/pins.env"
    [[ -f "$pins_file" ]] || die "Missing pins file: $pins_file"
    # shellcheck source=/dev/null
    source "$pins_file"
}

require_cmd() {
    local cmd
    for cmd in "$@"; do
        command -v "$cmd" >/dev/null 2>&1 || die "Required command not found: $cmd"
    done
}
