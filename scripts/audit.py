#!/usr/bin/env python3
"""Static hygiene, pin integrity, JSON schema, and patch queue audit."""

import argparse
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
from pathlib import Path

SHA40_RE = re.compile(r"^[0-9a-f]{40}$")
IMAGE_DIGEST_RE = re.compile(r"^[a-z0-9._/-]+@sha256:[0-9a-f]{64}$")
VIAL_UID_RE = re.compile(
    r"#\s*define\s+VIAL_KEYBOARD_UID\s*\{\s*(0x[0-9A-Fa-f]{2}\s*,\s*){7}0x[0-9A-Fa-f]{2}\s*\}"
)
CURL_PIPE_RE = re.compile(r"\bcurl\b[^\n|]*\|\s*(ba)?sh\b")
WEB_EXT_URL_RE = re.compile(
    r"""(?:(?:src|href)\s*=\s*["']|@import\s+["']|url\(\s*["']?|fetch\(\s*["'])https?://""",
    re.IGNORECASE,
)

REQUIRED_PINS = (
    "VIAL_QMK_REPO",
    "VIAL_QMK_SHA",
    "CHIBIOS_REPO",
    "CHIBIOS_SHA",
    "CHIBIOS_CONTRIB_REPO",
    "CHIBIOS_CONTRIB_SHA",
    "PRINTF_REPO",
    "PRINTF_SHA",
    "LUFA_REPO",
    "LUFA_SHA",
    "QMK_CLI_IMAGE",
    "KEYBOARD",
    "KEYMAP",
    "OUT_PREFIX",
    "FLASH_MIN_BYTES",
    "FLASH_LIMIT_BYTES",
    "SRAM_LIMIT_BYTES",
)

EXECUTABLE_SCRIPTS = (
    "build.sh",
    "scripts/01_fetch_qmk.sh",
    "scripts/02_apply_overlay.sh",
    "scripts/03_compile.sh",
    "scripts/04_verify_report.py",
    "scripts/audit.py",
    "scripts/compute_build_id.py",
)

TEXT_EXTS = {
    ".sh",
    ".py",
    ".yml",
    ".yaml",
    ".env",
    ".json",
    ".c",
    ".h",
    ".mk",
    ".md",
    ".patch",
    ".html",
    ".css",
    ".js",
    ".mjs",
    ".svg",
}

ASCII_ONLY_DIRS = (
    "config",
    "scripts",
    ".github",
)


def parse_pins(path: Path) -> dict[str, str]:
    pins: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        v = v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in ('"', "'"):
            v = v[1:-1]
        pins[k.strip()] = v
    return pins


def iter_repo_files(root: Path) -> list[Path]:
    files: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [
            d for d in sorted(dirnames) if d not in (".git", "work", "out", "__pycache__")
        ]
        for fname in sorted(filenames):
            files.append(Path(dirpath) / fname)
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit yunzii-b98pro-vial repository")
    parser.add_argument(
        "--check-patches",
        metavar="QMK_DIR",
        help="Dry-run sequential git apply --check of patches/series against a clean vial-qmk tree",
    )
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    errors: list[str] = []

    def fail(msg: str) -> None:
        errors.append(msg)
        print(f"[ERROR] {msg}", file=sys.stderr)

    # 1. Verify config/pins.env completeness and immutable SHA/digest pins.
    pins_path = root / "config" / "pins.env"
    if not pins_path.is_file():
        fail("Missing config/pins.env")
        pins: dict[str, str] = {}
    else:
        pins = parse_pins(pins_path)
        for key in REQUIRED_PINS:
            if not pins.get(key):
                fail(f"Missing or empty key in config/pins.env: {key}")
        for key in (
            "VIAL_QMK_SHA",
            "CHIBIOS_SHA",
            "CHIBIOS_CONTRIB_SHA",
            "PRINTF_SHA",
            "LUFA_SHA",
        ):
            val = pins.get(key, "")
            if val and not SHA40_RE.fullmatch(val):
                fail(f"{key} must be a 40-char lowercase hex SHA, got: {val}")
        img = pins.get("QMK_CLI_IMAGE", "")
        if img and not IMAGE_DIGEST_RE.fullmatch(img):
            fail(f"QMK_CLI_IMAGE must be pinned by @sha256 digest, got: {img}")

    # 2. Verify executable bits on scripts.
    for rel in EXECUTABLE_SCRIPTS:
        p = root / rel
        if not p.is_file():
            fail(f"Expected script missing: {rel}")
            continue
        mode = p.stat().st_mode
        if not (mode & stat.S_IXUSR):
            fail(f"Script is not executable (chmod +x required): {rel}")

    # 3. Verify text hygiene (no UTF-8 BOM, no CRLF, ASCII-only in infra files, no curl|bash).
    for path in iter_repo_files(root):
        rel = path.relative_to(root).as_posix()
        if path.suffix not in TEXT_EXTS and path.name not in ("series", ".gitignore"):
            continue
        raw = path.read_bytes()
        if raw.startswith(b"\xef\xbb\xbf"):
            fail(f"UTF-8 BOM detected: {rel}")
        if b"\r\n" in raw:
            fail(f"CRLF line endings detected: {rel}")

        top = rel.split("/", 1)[0]
        if top in ASCII_ONLY_DIRS or rel == "build.sh":
            try:
                text = raw.decode("ascii")
            except UnicodeDecodeError:
                fail(f"Non-ASCII character in infrastructure file: {rel}")
                continue
            if rel != "scripts/audit.py" and CURL_PIPE_RE.search(text):
                fail(f"Disallowed curl | sh pattern detected in: {rel}")

    # 4. Verify GitHub Actions workflows pin third-party actions to 40-char SHAs.
    workflows_dir = root / ".github" / "workflows"
    if workflows_dir.is_dir():
        for wf in sorted(workflows_dir.glob("*.yml")):
            rel = wf.relative_to(root).as_posix()
            for lineno, line in enumerate(wf.read_text(encoding="utf-8").splitlines(), 1):
                m = re.search(r"\buses:\s*([^\s#]+)", line)
                if not m:
                    continue
                ref = m.group(1).strip("\"'")
                if ref.startswith("./"):
                    continue
                if "@" not in ref or not SHA40_RE.fullmatch(ref.split("@", 1)[1]):
                    fail(f"Action not pinned to 40-char SHA at {rel}:{lineno}: {ref}")

    # 5. Verify keyboard.json, vial.json, and VIAL_KEYBOARD_UID.
    kb_rel = pins.get("KEYBOARD", "hfdkb/si2911")
    km_rel = pins.get("KEYMAP", "vial")
    kb_dir = root / "keyboards" / kb_rel
    for json_file in (kb_dir / "keyboard.json", kb_dir / "keymaps" / km_rel / "vial.json"):
        if not json_file.is_file():
            fail(f"Missing required JSON file: {json_file.relative_to(root)}")
        else:
            try:
                json.loads(json_file.read_text(encoding="utf-8"))
            except json.JSONDecodeError as exc:
                fail(f"Invalid JSON in {json_file.relative_to(root)}: {exc}")

    km_cfg = kb_dir / "keymaps" / km_rel / "config.h"
    if not km_cfg.is_file():
        fail(f"Missing keymap config.h: {km_cfg.relative_to(root)}")
    else:
        km_cfg_text = km_cfg.read_text(encoding="utf-8")
        if not VIAL_UID_RE.search(km_cfg_text):
            fail(f"Invalid or missing 8-byte VIAL_KEYBOARD_UID in {km_cfg.relative_to(root)}")
        if not re.search(r"#\s*define\s+SI2911_EEPROM_SCHEMA_VERSION\s+\d+", km_cfg_text):
            fail(f"Missing SI2911_EEPROM_SCHEMA_VERSION in {km_cfg.relative_to(root)}")

    bid_script = root / "scripts" / "compute_build_id.py"
    if bid_script.is_file():
        res = subprocess.run(
            [sys.executable, str(bid_script)],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            fail(f"compute_build_id.py failed: {res.stderr.strip()}")
        else:
            val = res.stdout.strip()
            if not re.fullmatch(r"0x00[0-9A-F]{6}", val) or not (0x000001 <= int(val, 16) <= 0xFFFFFE):
                fail(f"compute_build_id.py returned out-of-range value: {val}")

    # 6. Verify patches/series matches all *.patch files in patches/.
    patches_dir = root / "patches"
    series_path = patches_dir / "series"
    if not series_path.is_file():
        fail("Missing patches/series")
    else:
        series_entries = [
            line.strip()
            for line in series_path.read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.strip().startswith("#")
        ]
        if len(series_entries) != len(set(series_entries)):
            fail("Duplicate entries in patches/series")
        on_disk = sorted(p.name for p in patches_dir.glob("*.patch"))
        for entry in series_entries:
            if not (patches_dir / entry).is_file():
                fail(f"Patch listed in patches/series missing on disk: {entry}")
        for disk_patch in on_disk:
            if disk_patch not in series_entries:
                fail(f"Unlisted patch file in patches/: {disk_patch}")

        if args.check_patches:
            qmk_dir = Path(args.check_patches)
            if not (qmk_dir / ".git").exists():
                fail(f"--check-patches target is not a git repo: {qmk_dir}")
            else:
                patch_paths = [patches_dir / e for e in series_entries]
                touched: set[str] = set()
                for p in patch_paths:
                    for line in p.read_text(encoding="utf-8").splitlines():
                        if line.startswith("--- a/"):
                            touched.add(line[6:].strip())
                with tempfile.TemporaryDirectory() as tmpdir:
                    tmp_path = Path(tmpdir)
                    if touched:
                        arch = subprocess.run(
                            ["git", "-C", str(qmk_dir), "archive", "HEAD", "--", *sorted(touched)],
                            capture_output=True,
                        )
                        if arch.returncode != 0:
                            fail(f"Failed to extract base files from {qmk_dir}: {arch.stderr.decode(errors='replace').strip()}")
                        else:
                            tar_res = subprocess.run(
                                ["tar", "-x", "-C", str(tmp_path)],
                                input=arch.stdout,
                                capture_output=True,
                            )
                            if tar_res.returncode != 0:
                                fail(f"Failed to unpack base files: {tar_res.stderr.decode(errors='replace').strip()}")
                    if not errors:
                        apply_ok = True
                        for p in patch_paths:
                            chk = subprocess.run(
                                ["git", "apply", "--check", str(p)],
                                cwd=str(tmp_path),
                                capture_output=True,
                                text=True,
                            )
                            if chk.returncode != 0:
                                fail(f"Sequential patch check failed on {p.name}:\n{chk.stderr.strip()}")
                                apply_ok = False
                                break
                            app = subprocess.run(
                                ["git", "apply", str(p)],
                                cwd=str(tmp_path),
                                capture_output=True,
                                text=True,
                            )
                            if app.returncode != 0:
                                fail(f"Sequential patch apply failed on {p.name}:\n{app.stderr.strip()}")
                                apply_ok = False
                                break
                        if apply_ok:
                            print(f"[OK] Sequential git apply --check passed for {len(patch_paths)} patch(es)")

    # 7. Verify web/ offline frontend has zero external CDN or remote asset references.
    web_dir = root / "web"
    if web_dir.is_dir():
        for wf in sorted(web_dir.rglob("*")):
            if not wf.is_file() or wf.suffix not in (".html", ".css", ".js", ".mjs", ".svg"):
                continue
            rel = wf.relative_to(root).as_posix()
            text = wf.read_text(encoding="utf-8")
            m = WEB_EXT_URL_RE.search(text)
            if m:
                fail(f"External network/CDN reference disallowed in offline web/: {rel} ({m.group(0)})")

    if errors:
        print(f"[ERROR] Audit failed with {len(errors)} error(s)", file=sys.stderr)
        return 1

    print("[OK] Repository audit passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
