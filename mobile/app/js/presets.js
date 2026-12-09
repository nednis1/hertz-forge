/* ============================================================
   Hertz Forge — built-in starter .hfc presets
   ------------------------------------------------------------
   Each entry's `config` follows the exact .hfc v1 JSON schema
   (playlist_forge/config.py) so presets round-trip identically
   between mobile and desktop.
   ============================================================ */
(function (global) {
  'use strict';

  function ch(carrier, wave, bw, amp, bi, fm, fmLo, fmHi, vol) {
    return {
      carrier: carrier,
      wave: wave,
      bw_freq: bw,
      amp_val: amp,
      bi_val: bi,
      fm_on: fm,
      fm_offset_lo: fmLo,
      fm_offset_hi: fmHi,
      vol: vol
    };
  }

  var PRESETS = [
    {
      id: 'delta-sleep',
      title: 'Delta — Deep Sleep',
      subtitle: '2 Hz binaural · 136 Hz sine · 10:00',
      config: {
        hertz_forge_config: 1,
        name: '2_b_136csi_600s',
        row: {
          duration: 600,
          binaural_on: true,
          bi_carrier: 136,
          bi_wave: 'sine',
          bi_bw: 2,
          bi_left_amp: 0,
          bi_right_amp: 0,
          sync_on: true,
          adv_on: false,
          left: ch(135, 'sine', 2, 100, 0, false, -30, 40, 100),
          right: ch(137, 'sine', 2, 100, 0, false, -30, 40, 100)
        }
      }
    },
    {
      id: 'theta-meditation',
      title: 'Theta — Meditation',
      subtitle: '6 Hz binaural · 180 Hz sine · 10:00',
      config: {
        hertz_forge_config: 1,
        name: '6_b_180csi_600s',
        row: {
          duration: 600,
          binaural_on: true,
          bi_carrier: 180,
          bi_wave: 'sine',
          bi_bw: 6,
          bi_left_amp: 0,
          bi_right_amp: 0,
          sync_on: true,
          adv_on: false,
          left: ch(177, 'sine', 6, 100, 0, false, -30, 40, 100),
          right: ch(183, 'sine', 6, 100, 0, false, -30, 40, 100)
        }
      }
    },
    {
      id: 'schumann-grounding',
      title: 'Schumann — Grounding',
      subtitle: '7.83 Hz binaural + gentle AM · 216 Hz sine · 10:00',
      config: {
        hertz_forge_config: 1,
        name: '7.8_b_216csi_600s_amp30',
        row: {
          duration: 600,
          binaural_on: true,
          bi_carrier: 216,
          bi_wave: 'sine',
          bi_bw: 7.83,
          bi_left_amp: 30,
          bi_right_amp: 30,
          sync_on: true,
          adv_on: false,
          left: ch(212.085, 'sine', 7.83, 100, 0, false, -30, 40, 100),
          right: ch(219.915, 'sine', 7.83, 100, 0, false, -30, 40, 100)
        }
      }
    },
    {
      id: 'alpha-focus',
      title: 'Alpha — Calm Focus',
      subtitle: '10 Hz AM + bilateral · 256 Hz sine · 10:00',
      config: {
        hertz_forge_config: 1,
        name: '10_st_256csi_600s_amp80',
        row: {
          duration: 600,
          binaural_on: false,
          bi_carrier: 110,
          bi_wave: 'sine',
          bi_bw: 40,
          bi_left_amp: 0,
          bi_right_amp: 0,
          sync_on: true,
          adv_on: true,
          left: ch(256, 'sine', 10, 80, 40, false, -30, 40, 100),
          right: ch(256, 'sine', 10, 80, 40, false, -30, 40, 100)
        }
      }
    },
    {
      id: 'gamma-alert',
      title: 'Gamma — Alertness',
      subtitle: '40 Hz AM · 440 Hz sine · 5:00',
      config: {
        hertz_forge_config: 1,
        name: '40_a_440csi_300s',
        row: {
          duration: 300,
          binaural_on: false,
          bi_carrier: 110,
          bi_wave: 'sine',
          bi_bw: 40,
          bi_left_amp: 0,
          bi_right_amp: 0,
          sync_on: true,
          adv_on: false,
          left: ch(440, 'sine', 40, 100, 0, false, -30, 40, 100),
          right: ch(440, 'sine', 40, 100, 0, false, -30, 40, 100)
        }
      }
    }
  ];

  function findPreset(id) {
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id === id) return PRESETS[i];
    }
    return null;
  }

  global.HFPresets = {
    LIST: PRESETS,
    find: findPreset
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
