"""Static checks for mobile JS syntax and sw.js offline precache integrity."""

import json
import re
import subprocess

from tests._node_bridge import MOBILE_APP, run_node_json


def _sw_metadata():
    sw_path = str(MOBILE_APP / "sw.js").replace("\\", "/")
    script = f"""
const fs = require('fs');
const vm = require('vm');
const ctx = {{
  self: {{ addEventListener() {{}} }},
  URL,
}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync({sw_path!r}, 'utf8'), ctx);
process.stdout.write(JSON.stringify({{ cache: ctx.CACHE, assets: ctx.ASSETS }}));
"""
    return run_node_json(script)


def test_mobile_js_syntax():
    js_files = sorted((MOBILE_APP / "js").glob("*.js")) + [MOBILE_APP / "sw.js"]
    assert js_files, "Expected mobile JS files under mobile/app/js/"
    for js_file in js_files:
        proc = subprocess.run(
            ["node", "--check", str(js_file)],
            capture_output=True,
            text=True,
            check=False,
        )
        assert proc.returncode == 0, f"node --check failed for {js_file}:\n{proc.stderr}"


def test_sw_precache_assets_exist_and_cover_index_and_worklet():
    meta = _sw_metadata()
    cache_name = meta["cache"]
    assets = meta["assets"]

    assert isinstance(cache_name, str) and cache_name.startswith("hertz-forge-")
    assert isinstance(assets, list) and len(assets) > 0

    normalized_assets = set()
    for asset in assets:
        if asset == "./":
            assert (MOBILE_APP / "index.html").is_file()
            continue
        rel = asset.lstrip("./")
        normalized_assets.add(rel)
        assert (MOBILE_APP / rel).is_file(), f"sw.js ASSETS entry missing on disk: {asset}"

    # Every local script/link asset in index.html must be precached for offline use.
    html = (MOBILE_APP / "index.html").read_text(encoding="utf-8")
    referenced = set(re.findall(r'(?:src|href)="(?!#|https?:)([^"]+)"', html))
    for ref in sorted(referenced):
        assert ref in normalized_assets, f"index.html asset {ref!r} is missing from sw.js ASSETS"

    # AudioWorklet processor is loaded dynamically from audio.js and must also be precached.
    assert "js/processor.js" in normalized_assets

    # Every icon listed in manifest.webmanifest must exist and be precached.
    manifest = json.loads((MOBILE_APP / "manifest.webmanifest").read_text(encoding="utf-8"))
    for icon in manifest.get("icons", []):
        src = icon["src"].lstrip("./")
        assert (MOBILE_APP / src).is_file(), f"manifest icon missing on disk: {src}"
        assert src in normalized_assets, f"manifest icon {src!r} missing from sw.js ASSETS"
