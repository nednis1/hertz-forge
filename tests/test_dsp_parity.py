"""Python <-> JS DSP and scheduler parity tests."""

import numpy as np
import pytest

from hertz_forge.audio import Engine as SingleEngine
from playlist_forge.config import row_to_dict
from playlist_forge.engine import ChannelConfig, Playlist, PlaylistEngine, RowConfig
from tests._node_bridge import MOBILE_APP, run_node_json

DSP_CORE_PATH = str(MOBILE_APP / "js" / "dsp-core.js").replace("\\", "/")
MODEL_PATH = str(MOBILE_APP / "js" / "model.js").replace("\\", "/")


def _js_eval(body: str, payload):
    script = f"""
const fs = require('fs');
const vm = require('vm');
const ctx = {{ Math, Number, String, Array, Object, Boolean, JSON, isFinite, isNaN }};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync({DSP_CORE_PATH!r}, 'utf8'), ctx);
vm.runInContext(fs.readFileSync({MODEL_PATH!r}, 'utf8'), ctx);
const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
const result = (function(HFDSP, HFModel, payload) {{
{body}
}})(ctx.HFDSP, ctx.HFModel, payload);
process.stdout.write(JSON.stringify(result));
"""
    return run_node_json(script, payload)


@pytest.mark.parametrize("wave", ["sine", "triangle", "sawtooth", "square"])
def test_oscillator_parity_across_python_and_js(wave):
    # Avoid exact integer-period discontinuities (e.g. phase=0 for sawtooth/square)
    # where floating-point rounding flips +/-1.
    sr = 44100
    freq = 220.0
    t = (np.arange(1, 257, dtype=np.float64) + 0.13) / sr

    from hertz_forge.audio import osc as shared_osc
    from playlist_forge.engine import _osc as playlist_osc

    assert playlist_osc is shared_osc
    py_playlist = playlist_osc(t, wave, freq)

    single = SingleEngine()
    single.wave = wave
    py_single = single._osc(t, freq)

    js_vals = _js_eval(
        """
        return payload.t.map((x) => HFDSP.osc(x, payload.wave, payload.freq));
        """,
        {"t": t.tolist(), "wave": wave, "freq": freq},
    )

    np.testing.assert_allclose(py_playlist, py_single, atol=1e-12, rtol=1e-12)
    np.testing.assert_allclose(py_playlist, np.array(js_vals), atol=1e-12, rtol=1e-12)


@pytest.mark.parametrize(
    "case",
    [
        {"name": "flat_bw0", "bw_freq": 0.0, "amp_val": 100.0, "bi_val": 0.0, "fm_on": False, "vol": 80.0, "wave": "sine"},
        {"name": "am_pulse", "bw_freq": 10.0, "amp_val": 65.0, "bi_val": 0.0, "fm_on": False, "vol": 75.0, "wave": "triangle"},
        {"name": "bilateral", "bw_freq": 6.5, "amp_val": 100.0, "bi_val": 70.0, "fm_on": False, "vol": 90.0, "wave": "sawtooth"},
        {"name": "fm_no_am", "bw_freq": 7.83, "amp_val": 0.0, "bi_val": 0.0, "fm_on": True, "fm_offset_lo": -25.0, "fm_offset_hi": 40.0, "vol": 60.0, "wave": "sine"},
        {"name": "fm_with_am_and_bi", "bw_freq": 14.0, "amp_val": 50.0, "bi_val": 45.0, "fm_on": True, "fm_offset_lo": -15.0, "fm_offset_hi": 30.0, "vol": 50.0, "wave": "square"},
    ],
    ids=lambda c: c["name"],
)
@pytest.mark.parametrize("side", ["left", "right"])
def test_channel_render_parity(case, side):
    ch = ChannelConfig(side)
    ch.carrier = 320.0
    ch.wave = case["wave"]
    ch.bw_freq = case["bw_freq"]
    ch.amp_val = case["amp_val"]
    ch.bi_val = case["bi_val"]
    ch.fm_on = case["fm_on"]
    ch.fm_offset_lo = case.get("fm_offset_lo", -20.0)
    ch.fm_offset_hi = case.get("fm_offset_hi", 20.0)
    ch.vol = case["vol"]

    sr = 44100
    t = (np.arange(1, 200, dtype=np.float64) + 0.17) / sr
    py_l, py_r = ch.render(t, side)

    ch_dict = {
        "carrier": ch.carrier,
        "wave": ch.wave,
        "bw_freq": ch.bw_freq,
        "amp_val": ch.amp_val,
        "bi_val": ch.bi_val,
        "fm_on": ch.fm_on,
        "fm_offset_lo": ch.fm_offset_lo,
        "fm_offset_hi": ch.fm_offset_hi,
        "vol": ch.vol,
    }
    js_pairs = _js_eval(
        """
        return payload.t.map((x) => HFDSP.channelSample(payload.ch, x, payload.side, null));
        """,
        {"t": t.tolist(), "ch": ch_dict, "side": side},
    )
    js_arr = np.array(js_pairs, dtype=np.float64)

    np.testing.assert_allclose(py_l, js_arr[:, 0], atol=1e-6, rtol=1e-6)
    np.testing.assert_allclose(py_r, js_arr[:, 1], atol=1e-6, rtol=1e-6)


@pytest.mark.parametrize("binaural_on", [False, True])
def test_row_render_stereo_parity(binaural_on):
    rc = RowConfig()
    rc.duration = 5.0
    rc.binaural_on = binaural_on
    rc.bi_carrier = 216.0
    rc.bi_wave = "sine"
    rc.bi_bw = 7.83
    rc.bi_left_amp = 40.0
    rc.bi_right_amp = 25.0
    rc.left.carrier = 432.0
    rc.left.wave = "sine"
    rc.left.bw_freq = 10.0
    rc.left.amp_val = 80.0
    rc.left.bi_val = 30.0
    rc.left.vol = 45.0
    rc.right.carrier = 440.0
    rc.right.wave = "triangle"
    rc.right.bw_freq = 12.0
    rc.right.amp_val = 70.0
    rc.right.bi_val = 20.0
    rc.right.vol = 45.0

    pl = Playlist()
    pl.rows.append(rc)
    pl.row_shuffle = False
    pl.prepare_playback()

    eng = PlaylistEngine()
    eng.playlist = pl
    eng.vol = 1.0
    eng._pos = 0.0

    sr = 44100
    frames = 256
    t = np.arange(frames, dtype=np.float64) / sr
    # Avoid exact zero-crossing edge on sample 0 if square; here sine/triangle.
    py_stereo = eng._render_stereo(t).astype(np.float64)

    row_payload = row_to_dict(rc)["row"]
    js_out = _js_eval(
        """
        const row = HFDSP.normRow(payload.row);
        const runner = new HFDSP.Runner(payload.sr, [row], { loop: false, shuffle: false, playRows: 0 });
        const L = new Float64Array(payload.frames);
        const R = new Float64Array(payload.frames);
        runner.process(L, R, payload.frames);
        return { L: Array.from(L), R: Array.from(R) };
        """,
        {"row": row_payload, "sr": sr, "frames": frames},
    )

    np.testing.assert_allclose(py_stereo[:, 0], np.array(js_out["L"]), atol=1e-5, rtol=1e-5)
    np.testing.assert_allclose(py_stereo[:, 1], np.array(js_out["R"]), atol=1e-5, rtol=1e-5)


def test_scheduler_play_rows_and_loop_behavior():
    res = _js_eval(
        """
        const rows = [
          HFDSP.normRow({ duration: 1.0, included: true }),
          HFDSP.normRow({ duration: 2.0, included: true }),
          HFDSP.normRow({ duration: 3.0, included: false }),
          HFDSP.normRow({ duration: 4.0, included: true }),
        ];
        const s1 = new HFDSP.Scheduler(rows, { loop: false, shuffle: false, playRows: 2 });
        const tl1 = s1.timeline.map((x) => ({ idx: x.idx, start: x.start, end: x.end }));

        // Advance past total without loop -> finishes
        s1.pos = 3.01;
        const afterEnd = s1.step();

        // With loop -> wraps and stays active
        const s2 = new HFDSP.Scheduler(rows, { loop: true, shuffle: false, playRows: 2 });
        s2.pos = 3.5;
        const wrappedIdx = s2.step();

        return {
          tl1,
          total1: s1.total,
          afterEnd,
          finished1: s1.finished,
          wrappedIdx,
          wrappedPos: s2.pos,
        };
        """,
        {},
    )

    assert res["tl1"] == [
        {"idx": 0, "start": 0, "end": 1},
        {"idx": 1, "start": 1, "end": 3},
    ]
    assert res["total1"] == pytest.approx(3.0)
    assert res["afterEnd"] == -1
    assert res["finished1"] is True
    assert res["wrappedIdx"] == 0
    assert res["wrappedPos"] == pytest.approx(0.5)


def test_dsp_core_and_model_norm_row_parity():
    # For valid in-range rows (with explicit duration), dsp-core.js and model.js
    # must produce identical DSP fields.
    valid_cases = [
        {"duration": 1},
        {
            "duration": 45,
            "binaural_on": True,
            "bi_carrier": 180,
            "bi_wave": "triangle",
            "bi_bw": 6.5,
            "bi_left_amp": 20,
            "bi_right_amp": 30,
            "left": {"carrier": 528, "wave": "sawtooth", "bw_freq": 8, "amp_val": 75, "bi_val": 40, "fm_on": True, "fm_offset_lo": -15, "fm_offset_hi": 25, "vol": 90},
            "right": {"carrier": 432, "wave": "square", "bw_freq": 12, "amp_val": 50, "bi_val": 10, "fm_on": False, "fm_offset_lo": -5, "fm_offset_hi": 10, "vol": 85},
        },
        {
            "duration": 10,
            "bi_wave": "invalid_wave",
            "left": {"wave": "bogus", "carrier": "not-a-number"},
            "right": {"vol": 50},
        },
    ]

    # Both dsp-core.js and model.js share the same clamping and normalization;
    # the only deliberate difference is missing duration default (0 vs 1).
    clamped_case = {
        "duration": -5,
        "bi_wave": "invalid_wave",
        "left": {"wave": "bogus", "carrier": "not-a-number"},
        "right": {"vol": 250},
    }

    res = _js_eval(
        """
        const dspKeys = ['duration', 'binaural_on', 'bi_carrier', 'bi_wave', 'bi_bw', 'bi_left_amp', 'bi_right_amp', 'included'];
        const chKeys = ['carrier', 'wave', 'bw_freq', 'amp_val', 'bi_val', 'fm_on', 'fm_offset_lo', 'fm_offset_hi', 'vol'];
        function pick(r) {
          const out = {};
          for (const k of dspKeys) out[k] = r[k];
          out.left = {};
          out.right = {};
          for (const k of chKeys) {
            out.left[k] = r.left[k];
            out.right[k] = r.right[k];
          }
          return out;
        }
        const valid = payload.valid.map((raw) => ({
          dsp: pick(HFDSP.normRow(raw)),
          model: pick(HFModel.normRow(raw)),
        }));
        return {
          valid,
          dspClamped: pick(HFDSP.normRow(payload.clamped)),
          modelClamped: pick(HFModel.normRow(payload.clamped)),
          dspEmptyDuration: HFDSP.normRow({}).duration,
          modelEmptyDuration: HFModel.normRow({}).duration,
          // Verify Array.prototype.map(normRow) does not leak array index into duration
          mappedDurations: [{}, {}, {}].map(HFDSP.normRow).map((r) => r.duration),
        };
        """,
        {"valid": valid_cases, "clamped": clamped_case},
    )

    for pair in res["valid"]:
        assert pair["dsp"] == pair["model"]

    assert res["dspClamped"] == res["modelClamped"]
    assert res["modelClamped"]["duration"] == 0
    assert res["modelClamped"]["right"]["vol"] == 100
    assert res["modelClamped"]["bi_wave"] == "sine"
    assert res["modelClamped"]["left"]["wave"] == "sine"
    assert res["modelClamped"]["left"]["carrier"] == 440
    assert res["dspEmptyDuration"] == 0
    assert res["modelEmptyDuration"] == 1
    assert res["mappedDurations"] == [0, 0, 0]


def test_a_weight_linear_parity():
    from playlist_forge.gui.playlist_ui import PlaylistMixin

    freqs = [0.0, 40.0, 110.0, 136.0, 256.0, 440.0, 1000.0, 2000.0]
    py_vals = [PlaylistMixin._a_weight_linear(f) for f in freqs]
    js_vals = _js_eval(
        "return payload.freqs.map((f) => HFDSP.aWeightLinear(f));",
        {"freqs": freqs},
    )
    np.testing.assert_allclose(py_vals, js_vals, atol=1e-12, rtol=1e-12)
    assert js_vals[freqs.index(1000.0)] == pytest.approx(1.0)


def test_equalize_db_parity_with_desktop():
    from playlist_forge.gui.playlist_ui import PlaylistMixin

    # Mix of low binaural carrier, mid AM sine, high sawtooth, plus one excluded row.
    r1 = RowConfig()
    r1.binaural_on = True
    r1.bi_carrier = 136.0
    r1.bi_wave = "sine"
    r1.bi_bw = 4.0
    r1.bi_left_amp = 0.0
    r1.bi_right_amp = 0.0

    r2 = RowConfig()
    r2.binaural_on = False
    r2.left.carrier = 440.0
    r2.left.wave = "sine"
    r2.left.bw_freq = 40.0
    r2.left.amp_val = 100.0
    r2.right.carrier = 440.0
    r2.right.wave = "sine"
    r2.right.bw_freq = 40.0
    r2.right.amp_val = 100.0

    r3 = RowConfig()
    r3.binaural_on = False
    r3.left.carrier = 880.0
    r3.left.wave = "triangle"
    r3.left.bw_freq = 10.0
    r3.left.amp_val = 60.0
    r3.right.carrier = 880.0
    r3.right.wave = "triangle"
    r3.right.bw_freq = 10.0
    r3.right.amp_val = 60.0

    r_excl = RowConfig()
    r_excl.included = False
    r_excl.left.vol = 33.0
    r_excl.right.vol = 33.0

    pl = Playlist()
    pl.rows = [r1, r2, r3, r_excl]
    js_rows = []
    for r in pl.rows:
        d = row_to_dict(r)["row"]
        d["included"] = r.included
        js_rows.append(d)

    # Run desktop PlaylistMixin._equalize_db directly on a minimal container dict
    dummy = PlaylistMixin()
    dummy._equalize_db({"playlist": pl, "slots": []})
    py_vols = [r1.left.vol, r2.left.vol, r3.left.vol]

    js_res = _js_eval(
        "return HFDSP.equalizeRowsDb(payload.rows);",
        {"rows": js_rows},
    )

    assert [item["index"] for item in js_res] == [0, 1, 2]
    assert [item["vol"] for item in js_res] == pytest.approx(py_vols, abs=0.1)
    assert r_excl.left.vol == 33.0
    assert min(py_vols) < max(py_vols) == 100.0
