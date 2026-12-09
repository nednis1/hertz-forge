#!/usr/bin/env python3
"""Verify mobile PWA assets and stage mobile/dist/ from mobile/app/.

Usage:
    python mobile/stage.py               # check JS + sw.js precache + stage mobile/dist/
    python mobile/stage.py --check-only  # check only, do not touch mobile/dist/
    python mobile/stage.py --test        # check + stage + run pytest
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

MOBILE_DIR = Path(__file__).resolve().parent
REPO_ROOT = MOBILE_DIR.parent
APP_DIR = MOBILE_DIR / "app"
DIST_DIR = MOBILE_DIR / "dist"

PUBLIC_ITEMS = (
    "index.html",
    "css",
    "js",
    "icons",
    "manifest.webmanifest",
    "sw.js",
)


def check_js_syntax() -> int:
    js_files = sorted((APP_DIR / "js").glob("*.js")) + [APP_DIR / "sw.js"]
    for js_file in js_files:
        proc = subprocess.run(
            ["node", "--check", str(js_file)],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            sys.stderr.write(f"FAIL node --check {js_file.relative_to(REPO_ROOT)}:\n{proc.stderr}\n")
            sys.exit(1)
    print(f"OK: node --check passed for {len(js_files)} JS files")
    return len(js_files)


def check_sw_precache() -> str:
    sw_path = str(APP_DIR / "sw.js").replace("\\", "/")
    node_script = (
        "const fs=require('fs'), vm=require('vm');"
        "const ctx={self:{addEventListener(){}}, URL};"
        "vm.createContext(ctx);"
        f"vm.runInContext(fs.readFileSync({sw_path!r}, 'utf8'), ctx);"
        "process.stdout.write(JSON.stringify({cache:ctx.CACHE, assets:ctx.ASSETS}));"
    )
    proc = subprocess.run(
        ["node", "-e", node_script],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        sys.stderr.write(f"FAIL reading sw.js metadata:\n{proc.stderr}\n")
        sys.exit(1)

    meta = json.loads(proc.stdout)
    cache_name = meta.get("cache", "")
    assets = meta.get("assets", [])
    if not isinstance(cache_name, str) or not cache_name.startswith("hertz-forge-"):
        sys.stderr.write(f"FAIL invalid sw.js CACHE name: {cache_name!r}\n")
        sys.exit(1)

    normalized = set()
    for entry in assets:
        if entry == "./":
            if not (APP_DIR / "index.html").is_file():
                sys.stderr.write("FAIL index.html missing for './' precache entry\n")
                sys.exit(1)
            continue
        rel = entry.lstrip("./")
        normalized.add(rel)
        if not (APP_DIR / rel).is_file():
            sys.stderr.write(f"FAIL sw.js ASSETS entry missing on disk: {entry}\n")
            sys.exit(1)

    html = (APP_DIR / "index.html").read_text(encoding="utf-8")
    referenced = set(re.findall(r'(?:src|href)="(?!#|https?:)([^"]+)"', html))
    for ref in sorted(referenced):
        if ref not in normalized:
            sys.stderr.write(f"FAIL index.html asset not precached in sw.js: {ref}\n")
            sys.exit(1)

    if "js/processor.js" not in normalized:
        sys.stderr.write("FAIL js/processor.js missing from sw.js ASSETS\n")
        sys.exit(1)

    manifest = json.loads((APP_DIR / "manifest.webmanifest").read_text(encoding="utf-8"))
    for icon in manifest.get("icons", []):
        src = icon["src"].lstrip("./")
        if not (APP_DIR / src).is_file() or src not in normalized:
            sys.stderr.write(f"FAIL manifest icon missing on disk or sw.js ASSETS: {src}\n")
            sys.exit(1)

    print(f"OK: sw.js cache {cache_name!r} precaches {len(assets)} valid entries")
    return cache_name


def stage_dist() -> int:
    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    copied = 0
    for item in PUBLIC_ITEMS:
        src = APP_DIR / item
        dst = DIST_DIR / item
        if src.is_dir():
            shutil.copytree(src, dst)
            copied += sum(1 for p in dst.rglob("*") if p.is_file())
        else:
            shutil.copy2(src, dst)
            copied += 1

    print(f"OK: staged {copied} files into {DIST_DIR.relative_to(REPO_ROOT)}")
    return copied


def run_pytest() -> None:
    proc = subprocess.run([sys.executable, "-m", "pytest", "-q"], cwd=REPO_ROOT, check=False)
    if proc.returncode != 0:
        sys.exit(proc.returncode)


def main() -> None:
    parser = argparse.ArgumentParser(description="Check mobile PWA assets and stage mobile/dist/.")
    parser.add_argument("--check-only", action="store_true", help="Run checks without writing mobile/dist/.")
    parser.add_argument("--test", action="store_true", help="Also run the pytest suite.")
    args = parser.parse_args()

    check_js_syntax()
    check_sw_precache()
    if not args.check_only:
        stage_dist()
    if args.test:
        run_pytest()


if __name__ == "__main__":
    main()
