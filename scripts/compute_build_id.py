#!/usr/bin/env python3
"""Compute a deterministic 24-bit Vial BUILD_ID from EEPROM-layout parameters.

Maps the truncated SHA-256 digest into 0x000001..0xFFFFFE (excluding 0x000000
and 0xFFFFFF which represent erased/uninitialized EEPROM). Intentionally does
not hash vial.json so cosmetic UI/label edits do not wipe user EEPROM data.
"""

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

INT_DEFINE_RE = re.compile(r"^\s*#\s*define\s+([A-Z0-9_]+)\s+(0x[0-9A-Fa-f]+|\d+)\b")
UID_DEFINE_RE = re.compile(
    r"^\s*#\s*define\s+VIAL_KEYBOARD_UID\s*\{([^}]+)\}", re.MULTILINE
)
RULE_ASSIGN_RE = re.compile(r"^\s*([A-Z0-9_]+)\s*[:+?]?=\s*([^\s#]+)")

EEPROM_RULE_KEYS = (
    "VIA_ENABLE",
    "VIAL_ENABLE",
    "VIALRGB_ENABLE",
    "ENCODER_MAP_ENABLE",
    "QMK_SETTINGS",
    "TAP_DANCE_ENABLE",
    "COMBO_ENABLE",
    "KEY_OVERRIDE_ENABLE",
)


def parse_pins(pins_path: Path) -> dict[str, str]:
    pins: dict[str, str] = {}
    for raw in pins_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        v = v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in ('"', "'"):
            v = v[1:-1]
        pins[k.strip()] = v
    return pins


def strip_c_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    text = re.sub(r"//[^\n]*", "", text)
    return text


def parse_c_defines(paths: list[Path]) -> tuple[dict[str, int], list[int]]:
    ints: dict[str, int] = {}
    uid: list[int] = []
    for path in paths:
        if not path.is_file():
            continue
        cleaned = strip_c_comments(path.read_text(encoding="utf-8"))
        for line in cleaned.splitlines():
            m = INT_DEFINE_RE.match(line)
            if m:
                ints[m.group(1)] = int(m.group(2), 0)
        um = UID_DEFINE_RE.search(cleaned)
        if um:
            uid = [int(tok.strip(), 0) for tok in um.group(1).split(",") if tok.strip()]
    return ints, uid


def parse_rules_mk(paths: list[Path]) -> dict[str, str]:
    rules: dict[str, str] = {}
    for path in paths:
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            m = RULE_ASSIGN_RE.match(line)
            if m:
                rules[m.group(1)] = m.group(2).lower()
    return rules


def collect_schema(root: Path) -> dict[str, object]:
    pins = parse_pins(root / "config" / "pins.env")
    kb_dir = root / "keyboards" / pins["KEYBOARD"]
    km_dir = kb_dir / "keymaps" / pins["KEYMAP"]

    kb_json = json.loads((kb_dir / "keyboard.json").read_text(encoding="utf-8"))
    defines, uid = parse_c_defines([kb_dir / "config.h", km_dir / "config.h"])
    rules = parse_rules_mk([kb_dir / "rules.mk", km_dir / "rules.mk"])

    if len(uid) != 8:
        raise SystemExit(f"[ERROR] Expected 8-byte VIAL_KEYBOARD_UID, got: {uid}")
    if "SI2911_EEPROM_SCHEMA_VERSION" not in defines:
        raise SystemExit("[ERROR] Missing SI2911_EEPROM_SCHEMA_VERSION in config.h")

    eeprom_cfg = kb_json.get("eeprom", {})
    wl_cfg = eeprom_cfg.get("wear_leveling", {})
    matrix_pins = kb_json.get("matrix_pins", {})
    encoder_cfg = kb_json.get("encoder", {})
    num_encoders = (
        len(encoder_cfg.get("rotary", [])) if encoder_cfg.get("enabled") else 0
    )

    schema: dict[str, object] = {
        "schema_version": defines["SI2911_EEPROM_SCHEMA_VERSION"],
        "vial_keyboard_uid": [f"0x{b:02X}" for b in uid],
        "eeprom_driver": eeprom_cfg.get("driver", ""),
        "wear_leveling_logical_size": wl_cfg.get("logical_size", 0),
        "matrix_rows": len(matrix_pins.get("rows", [])),
        "matrix_cols": len(matrix_pins.get("cols", [])),
        "num_encoders": num_encoders,
        "dynamic_keymap_layer_count": defines.get("DYNAMIC_KEYMAP_LAYER_COUNT", 4),
        "dynamic_keymap_macro_count": defines.get("DYNAMIC_KEYMAP_MACRO_COUNT", 16),
        "vial_tap_dance_entries": defines.get("VIAL_TAP_DANCE_ENTRIES", 0),
        "vial_combo_entries": defines.get("VIAL_COMBO_ENTRIES", 0),
        "vial_key_override_entries": defines.get("VIAL_KEY_OVERRIDE_ENTRIES", 0),
        "vial_alt_repeat_key_entries": defines.get("VIAL_ALT_REPEAT_KEY_ENTRIES", 0),
        "eeconfig_kb_data_size": defines.get("EECONFIG_KB_DATA_SIZE", 0),
        "eeconfig_user_data_size": defines.get("EECONFIG_USER_DATA_SIZE", 0),
        "via_eeprom_layout_options_size": defines.get("VIA_EEPROM_LAYOUT_OPTIONS_SIZE", 1),
        "via_eeprom_custom_config_size": defines.get("VIA_EEPROM_CUSTOM_CONFIG_SIZE", 0),
        "features": {k: rules.get(k, "no") for k in EEPROM_RULE_KEYS},
    }
    return schema


def compute_build_id(schema: dict[str, object]) -> tuple[int, str]:
    canonical = json.dumps(schema, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(canonical.encode("ascii")).digest()
    raw24 = int.from_bytes(digest[:3], "big")
    build_id = (raw24 % 0xFFFFFE) + 1
    return build_id, canonical


def main() -> int:
    parser = argparse.ArgumentParser(description="Compute deterministic Vial BUILD_ID")
    parser.add_argument("--verbose", action="store_true", help="Print canonical schema JSON to stderr")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    schema = collect_schema(root)
    build_id, canonical = compute_build_id(schema)
    if args.verbose:
        print(f"[INFO] EEPROM schema payload: {canonical}", file=sys.stderr)
    print(f"0x{build_id:08X}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
