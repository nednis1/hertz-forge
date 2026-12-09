"""Python <-> JS .hfc config serialization and naming parity tests."""

import json

import pytest

from playlist_forge.config import (
    dict_to_row,
    generate_row_name,
    load_row,
    row_to_dict,
    save_row,
    suggested_filename,
)
from playlist_forge.engine import RowConfig
from tests._node_bridge import MOBILE_APP, run_node_json

DSP_CORE_PATH = str(MOBILE_APP / "js" / "dsp-core.js").replace("\\", "/")
MODEL_PATH = str(MOBILE_APP / "js" / "model.js").replace("\\", "/")


def _js_model(body: str, payload):
    script = f"""
const fs = require('fs');
const vm = require('vm');
const ctx = {{ Math, Number, String, Array, Object, Boolean, JSON, RegExp, Error, isFinite, isNaN }};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync({DSP_CORE_PATH!r}, 'utf8'), ctx);
vm.runInContext(fs.readFileSync({MODEL_PATH!r}, 'utf8'), ctx);
const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
const result = (function(HFModel, payload) {{
{body}
}})(ctx.HFModel, payload);
process.stdout.write(JSON.stringify(result));
"""
    return run_node_json(script, payload)


def _make_sample_rows():
    # 1. Default normal row
    r_default = RowConfig()

    # 2. Binaural row with non-default amps and volumes
    r_binaural = RowConfig()
    r_binaural.duration = 90
    r_binaural.binaural_on = True
    r_binaural.bi_carrier = 216
    r_binaural.bi_wave = "sine"
    r_binaural.bi_bw = 7.5
    r_binaural.bi_left_amp = 40
    r_binaural.bi_right_amp = 40
    r_binaural.left.vol = 80
    r_binaural.right.vol = 80

    # 3. Split L/R advanced row with bilateral + FM
    r_adv = RowConfig()
    r_adv.duration = 120
    r_adv.binaural_on = False
    r_adv.sync_on = False
    r_adv.adv_on = True
    r_adv.left.carrier = 432
    r_adv.left.wave = "triangle"
    r_adv.left.bw_freq = 40
    r_adv.left.amp_val = 80
    r_adv.left.bi_val = 60
    r_adv.left.fm_on = True
    r_adv.left.fm_offset_lo = -15
    r_adv.left.fm_offset_hi = 35
    r_adv.left.vol = 100
    r_adv.right.carrier = 528
    r_adv.right.wave = "sawtooth"
    r_adv.right.bw_freq = 40
    r_adv.right.amp_val = 65
    r_adv.right.bi_val = 30
    r_adv.right.fm_on = False
    r_adv.right.fm_offset_lo = -10
    r_adv.right.fm_offset_hi = 10
    r_adv.right.vol = 75

    return [
        ("default", r_default),
        ("binaural", r_binaural),
        ("advanced_split", r_adv),
    ]


@pytest.mark.parametrize("label,rc", _make_sample_rows(), ids=lambda x: x if isinstance(x, str) else "")
def test_hfc_roundtrip_python_to_js_to_python(label, rc, tmp_path):
    hfc_path = tmp_path / suggested_filename(rc)
    save_row(rc, str(hfc_path))
    py_loaded = load_row(str(hfc_path))
    py_dict = row_to_dict(py_loaded)

    js_res = _js_model(
        """
        const row = HFModel.parseConfig(payload.text);
        return {
          dict: HFModel.rowToDict(row),
          name: HFModel.rowName(row),
          filename: HFModel.suggestedFilename(row),
        };
        """,
        {"text": hfc_path.read_text(encoding="utf-8")},
    )

    assert js_res["name"] == generate_row_name(rc)
    assert js_res["filename"] == suggested_filename(rc)
    assert js_res["dict"]["hertz_forge_config"] == 1
    assert js_res["dict"] == py_dict

    # And Python can deserialize JS's exported .hfc dict back identically
    roundtripped = dict_to_row(js_res["dict"])
    assert row_to_dict(roundtripped) == py_dict


def test_hfc_partial_dict_uses_consistent_defaults():
    minimal = {"hertz_forge_config": 1, "row": {"duration": 15, "left": {"carrier": 528}}}
    py_row = dict_to_row(minimal)
    py_dict = row_to_dict(py_row)

    js_dict = _js_model(
        """
        return HFModel.rowToDict(HFModel.parseConfig(payload.text));
        """,
        {"text": json.dumps(minimal)},
    )

    assert js_dict == py_dict


def test_js_parse_config_rejects_invalid_json():
    res = _js_model(
        """
        try {
          HFModel.parseConfig('{not valid json');
          return { threw: false };
        } catch (e) {
          return { threw: true, message: e.message };
        }
        """,
        {},
    )
    assert res["threw"] is True


def test_starter_presets_match_python_and_js_hfc_schema():
    presets_path = str(MOBILE_APP / "js" / "presets.js").replace("\\", "/")
    script = f"""
const fs = require('fs');
const vm = require('vm');
const ctx = {{ Math, Number, String, Array, Object, Boolean, JSON, RegExp, Error, isFinite, isNaN }};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync({DSP_CORE_PATH!r}, 'utf8'), ctx);
vm.runInContext(fs.readFileSync({MODEL_PATH!r}, 'utf8'), ctx);
vm.runInContext(fs.readFileSync({presets_path!r}, 'utf8'), ctx);
const out = ctx.HFPresets.LIST.map((p) => {{
  const parsed = ctx.HFModel.parseConfig(JSON.stringify(p.config));
  return {{
    id: p.id,
    title: p.title,
    config: p.config,
    roundtrip: ctx.HFModel.rowToDict(parsed),
  }};
}});
process.stdout.write(JSON.stringify(out));
"""
    presets = run_node_json(script)
    assert len(presets) >= 5
    for p in presets:
        py_row = dict_to_row(p["config"])
        py_dict = row_to_dict(py_row)
        assert p["config"] == py_dict, f"Starter preset {p['id']} drifts from Python row_to_dict"
        assert p["roundtrip"] == py_dict, f"Starter preset {p['id']} drifts after JS parseConfig"
