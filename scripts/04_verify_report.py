#!/usr/bin/env python3
"""Verify compiled WB32FQ95xB firmware binary and generate a Markdown summary."""

import hashlib
import os
import re
import struct
import sys
from pathlib import Path


def load_pins(pins_path: Path) -> dict[str, str]:
    pins: dict[str, str] = {}
    for raw_line in pins_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        val = val.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
            val = val[1:-1]
        pins[key.strip()] = val
    return pins


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_sections(sections_path: Path) -> dict[str, int]:
    sections: dict[str, int] = {}
    if not sections_path.is_file():
        return sections
    for line in sections_path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^(\.[A-Za-z0-9_.\-]+)\s+(\d+)\s+(\d+)\s*$", line.strip())
        if m:
            sections[m.group(1)] = int(m.group(2))
    return sections


def parse_nm(nm_path: Path) -> dict[str, int]:
    symbols: dict[str, int] = {}
    if not nm_path.is_file():
        return symbols
    for line in nm_path.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split()
        if len(parts) >= 3 and re.fullmatch(r"[0-9a-fA-F]+", parts[0]):
            symbols[parts[2]] = int(parts[0], 16)
    return symbols


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    pins = load_pins(root / "config" / "pins.env")

    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "out"
    prefix = pins["OUT_PREFIX"]
    flash_min = int(pins["FLASH_MIN_BYTES"])
    flash_limit = int(pins["FLASH_LIMIT_BYTES"])
    sram_limit = int(pins["SRAM_LIMIT_BYTES"])

    bin_path = out_dir / f"{prefix}.bin"
    sections_path = out_dir / f"{prefix}.sections.txt"
    nm_path = out_dir / f"{prefix}.nm.txt"

    if not bin_path.is_file():
        print(f"[ERROR] Firmware binary not found: {bin_path}", file=sys.stderr)
        return 1

    data = bin_path.read_bytes()
    bin_size = len(data)
    bin_sha256 = sha256_file(bin_path)

    if bin_size < flash_min or bin_size > flash_limit:
        print(
            f"[ERROR] Binary size {bin_size} B outside [{flash_min}, {flash_limit}] B",
            file=sys.stderr,
        )
        return 1

    if bin_size < 8:
        print("[ERROR] Binary too small for ARM Cortex-M vector table", file=sys.stderr)
        return 1

    initial_sp, reset_vec = struct.unpack_from("<II", data, 0)
    if not (0x20000000 <= initial_sp <= 0x20000000 + sram_limit):
        print(
            f"[ERROR] Invalid ARM initial SP: 0x{initial_sp:08X} (expected 0x20000000..0x{0x20000000 + sram_limit:08X})",
            file=sys.stderr,
        )
        return 1

    if not (0x08000000 <= reset_vec < 0x08000000 + flash_limit) or (reset_vec & 1) == 0:
        print(
            f"[ERROR] Invalid ARM Reset_Handler vector: 0x{reset_vec:08X} (expected Thumb address in 0x08000000..0x{0x08000000 + flash_limit:08X})",
            file=sys.stderr,
        )
        return 1

    sections = parse_sections(sections_path)
    symbols = parse_nm(nm_path)

    data_size = sections.get(".data", 0)
    bss_size = sections.get(".bss", 0)
    mstack_size = sections.get(".mstack", 0)
    pstack_size = sections.get(".pstack", 0)
    sram_static = data_size + bss_size + mstack_size + pstack_size

    heap_base = symbols.get("__heap_base__")
    heap_end = symbols.get("__heap_end__")
    if heap_base is not None and heap_end is not None and heap_end >= heap_base:
        heap_free = heap_end - heap_base
    else:
        heap_free = max(0, sram_limit - sram_static)

    if sram_static > sram_limit:
        print(
            f"[ERROR] Static SRAM usage {sram_static} B exceeds limit {sram_limit} B",
            file=sys.stderr,
        )
        return 1

    flash_free = flash_limit - bin_size
    flash_pct = (bin_size / flash_limit) * 100.0
    sram_used_pct = (sram_static / sram_limit) * 100.0

    build_id_file = out_dir / f"{prefix}.build_id.txt"
    build_id_val = build_id_file.read_text(encoding="utf-8").strip() if build_id_file.is_file() else "random (upstream default)"

    summary_lines = [
        "### YUNZII B98 PRO Vial Firmware Build Summary",
        "",
        "| Metric | Value |",
        "| :--- | :--- |",
        f"| Target | `{pins['KEYBOARD']}:{pins['KEYMAP']}` |",
        f"| Upstream `vial-qmk` | `{pins['VIAL_QMK_SHA'][:12]}` |",
        f"| Binary | `{prefix}.bin` |",
        f"| SHA256 | `{bin_sha256}` |",
        f"| `BUILD_ID` | `{build_id_val}` |",
        f"| Flash used | `{bin_size:,} / {flash_limit:,} B` ({flash_pct:.2f}%, `{flash_free:,} B` free) |",
        f"| Static SRAM (`.data` + `.bss` + stacks) | `{sram_static:,} / {sram_limit:,} B` ({sram_used_pct:.2f}%) |",
        f"| SRAM breakdown | `.data={data_size:,}`, `.bss={bss_size:,}`, `.mstack={mstack_size:,}`, `.pstack={pstack_size:,}` |",
        f"| Free `.heap` | `{heap_free:,} B` |",
        f"| ARM vectors | `SP=0x{initial_sp:08X}`, `Reset=0x{reset_vec:08X}` |",
        "",
    ]
    summary_text = "\n".join(summary_lines)

    summary_path = out_dir / "summary.md"
    summary_path.write_text(summary_text, encoding="utf-8")

    sha_path = out_dir / "SHA256SUMS.txt"
    sha_lines = []
    for ext in ("bin", "hex"):
        art = out_dir / f"{prefix}.{ext}"
        if art.is_file():
            sha_lines.append(f"{sha256_file(art)}  {art.name}")
    sha_path.write_text("\n".join(sha_lines) + "\n", encoding="utf-8")

    gh_summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if gh_summary:
        with Path(gh_summary).open("a", encoding="utf-8") as fh:
            fh.write(summary_text + "\n")

    print(f"[OK] Binary size: {bin_size} / {flash_limit} B ({flash_pct:.2f}%, {flash_free} B free)")
    print(f"[OK] Static SRAM: {sram_static} / {sram_limit} B ({sram_used_pct:.2f}%), free heap: {heap_free} B")
    print(f"[OK] ARM vectors: SP=0x{initial_sp:08X} Reset=0x{reset_vec:08X}")
    print(f"[OK] SHA256 ({prefix}.bin): {bin_sha256}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
