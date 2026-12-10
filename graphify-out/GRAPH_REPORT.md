# Graph Report - hertz-forge  (2026-12-10)

## Corpus Check
- 50 files · ~47,661 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .xml 1, .webmanifest 1)

## Summary
- 664 nodes · 1298 edges · 36 communities (23 shown, 13 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 113 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0434e058`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ui.js
- Desktop Single-Generator DSP Engine
- subprocess
- Android WebView Shell Activity
- Desktop Playlist Model & UI
- Desktop Playlist Engine & Transport
- Desktop Row Parameter Controls
- test_dsp_parity.py
- Desktop Drag-Drop & File Loading
- Mobile State & HFC Model
- Mobile Shared DSP Core
- Mobile WebAudio Player & WAV
- Mobile Ergonomics & PWA Shell
- Project Docs & Audio Features
- ui-drag.js
- HelperMixin
- Maskable 512px App Icon
- Standard 512px App Icon
- Mobile AudioWorklet Processor
- Standard 192px App Icon
- Android APK Build Script
- Graphify Usage Guidelines
- Mobile Script Load Order
- SpinEntry
- ui-render.js
- ui-playback.js
- ui-sheets.js
- ui-io.js
- test_dsp_parity.py

## God Nodes (most connected - your core abstractions)
1. `App` - 48 edges
2. `SpinEntry` - 29 edges
3. `PlaylistMixin` - 27 edges
4. `InteractionMixin` - 25 edges
5. `PlaylistEngine` - 21 edges
6. `Engine` - 20 edges
7. `TransportMixin` - 17 edges
8. `RowMixin` - 16 edges
9. `Playlist` - 16 edges
10. `saveNow()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Vanilla Mobile App Convention` --semantically_similar_to--> `Mobile UI Refactor Scope Boundary`  [INFERRED] [semantically similar]
  AGENTS.md → mobile/ERGONOMICS_PLAN.md
- `PlaylistMixin` --uses--> `SpinEntry`  [INFERRED]
  playlist_forge/gui/playlist_ui.py → hertz_forge/widgets.py
- `RowMixin` --uses--> `SpinEntry`  [INFERRED]
  playlist_forge/gui/row_ui.py → hertz_forge/widgets.py
- `_make_sample_rows()` --calls--> `RowConfig`  [EXTRACTED]
  tests/test_hfc_parity.py → playlist_forge/engine.py
- `test_oscillator_parity_across_python_and_js()` --calls--> `Engine`  [EXTRACTED]
  tests/test_dsp_parity.py → hertz_forge/audio.py

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Hertz Forge Sound Synthesis Features** — readme_carrier_frequency, readme_brainwave_frequency, readme_amplitude_modulation, readme_bilateral_panning, readme_binaural_beats, readme_frequency_modulation, readme_wav_export [EXTRACTED 1.00]
- **Hertz Forge 512px Icon Visual Composition** — mobile_app_icons_icon_512_app_icon, mobile_app_icons_icon_512_rounded_dark_canvas, mobile_app_icons_icon_512_primary_glowing_sine_wave, mobile_app_icons_icon_512_secondary_harmonic_sine_wave, mobile_app_icons_icon_512_frequency_synthesis_motif [EXTRACTED 1.00]
- **Hertz Forge Maskable Icon Visual Composition** — mobile_app_icons_icon_maskable_512_app_icon, mobile_app_icons_icon_maskable_512_dual_sine_wave_motif, mobile_app_icons_icon_maskable_512_glowing_cyan_primary_wave, mobile_app_icons_icon_maskable_512_emerald_harmonic_wave, mobile_app_icons_icon_maskable_512_dark_navy_backdrop, mobile_app_icons_icon_maskable_512_maskable_safe_zone [EXTRACTED 1.00]
- **Mobile Release and Verification Workflow** — agents_mobile_verification_checklist, mobile_readme_android_apk_wrapping, mobile_readme_hosting_deployment, mobile_ergonomics_plan_phase_3_device_polish [INFERRED 0.85]
- **Hertz Forge 192px PWA Icon Design System** — mobile_app_icons_icon_192_app_icon, mobile_app_icons_icon_192_dual_sine_wave_motif, mobile_app_icons_icon_192_dark_rounded_square_palette, mobile_app_icons_icon_192_pwa_launcher_purpose [INFERRED 0.95]
- **Mobile Bottom-Dock Architecture** — mobile_app_index_bottom_dock, mobile_app_index_svg_sprite, mobile_app_index_action_sheet, mobile_ergonomics_plan_phase_1_layout_dock, mobile_ergonomics_plan_phase_2_interaction_model, mobile_ergonomics_plan_phase_3_device_polish [INFERRED 0.95]

## Communities (36 total, 13 thin omitted)

### Community 0 - "ui.js"
Cohesion: 0.12
Nodes (39): addPlaylist(), addPresetPlaylist(), addPresetRow(), addRow(), bind(), buzz(), carryBinToNormal(), carryNormalToBin() (+31 more)

### Community 1 - "Desktop Single-Generator DSP Engine"
Cohesion: 0.06
Nodes (3): Engine, App, go()

### Community 2 - "subprocess"
Cohesion: 0.11
Nodes (13): _bootstrap(), blend(), main(), render(), write_png(), check_js_syntax(), check_sw_precache(), main() (+5 more)

### Community 3 - "Android WebView Shell Activity"
Cohesion: 0.07
Nodes (3): MainActivity, AssetServer, Bridge

### Community 4 - "Desktop Playlist Model & UI"
Cohesion: 0.17
Nodes (4): _play_rows_hint(), PlaylistMixin, on_play_rows(), _toggle_pl_include()

### Community 5 - "Desktop Playlist Engine & Transport"
Cohesion: 0.10
Nodes (4): browser(), mobile_server_url(), _QuietHandler, test_mobile_viewport_layout_targets_and_interactions()

### Community 6 - "Desktop Row Parameter Controls"
Cohesion: 0.14
Nodes (20): RowMixin, on_bi(), on_fm(), on_hi(), on_lo(), on_bw(), on_carrier(), on_l_amp() (+12 more)

### Community 7 - "test_dsp_parity.py"
Cohesion: 0.11
Nodes (19): _ch_to_dict(), dict_to_row(), generate_row_name(), load_row(), load_rows(), row_to_dict(), save_row(), suggested_filename() (+11 more)

### Community 9 - "Mobile State & HFC Model"
Cohesion: 0.18
Nodes (13): channelDict(), dictToRow(), fmtNum(), loadState(), newPlaylist(), newRow(), normRow(), parseConfig() (+5 more)

### Community 10 - "Mobile Shared DSP Core"
Cohesion: 0.17
Nodes (16): aWeightLinear(), channelSample(), clamp(), equalizeRowsDb(), lcg(), normChannel(), normRow(), num() (+8 more)

### Community 11 - "Mobile WebAudio Player & WAV"
Cohesion: 0.16
Nodes (3): encodeWav(), loadWorkletUrl(), Player()

### Community 12 - "Mobile Ergonomics & PWA Shell"
Cohesion: 0.18
Nodes (13): Bottom Action Sheet Dialog, Bottom Transport Dock, Playlists Container, Inline SVG Icon Sprite, PWA HTML Shell & Viewport Meta, Phase 1: Layout, Density and Reachability, Phase 2: Interaction Model, Phase 3: Device Polish (+5 more)

### Community 13 - "Project Docs & Audio Features"
Cohesion: 0.08
Nodes (24): Repository Layout, GNU General Public License v3, Desktop DSP and .hfc Parity, Mobile Known Limits, Hertz Forge, Amplitude Modulation, Bilateral Panning, Binaural Beats (+16 more)

### Community 14 - "ui-drag.js"
Cohesion: 0.33
Nodes (10): beginDrag(), bindRowDrag(), cleanupDrag(), clearDropMarks(), onPointerCancel(), onPointerDown(), onPointerMove(), onPointerUp() (+2 more)

### Community 16 - "Maskable 512px App Icon"
Cohesion: 0.38
Nodes (5): Hertz Forge Maskable App Icon (512x512), Solid Dark Navy-Black Background Canvas, Dual Overlapping Sine Waveform Motif, Darker Emerald Harmonic Secondary Wave, Glowing Mint-Cyan Primary Sine Wave

### Community 17 - "Standard 512px App Icon"
Cohesion: 0.40
Nodes (4): Hertz Forge 512px PWA App Icon, Primary Glowing Mint-Cyan Sine Wave, Rounded-Square Dark Navy Canvas (#0B0D14), Secondary Muted-Emerald Higher-Frequency Sine Wave

### Community 19 - "Standard 192px App Icon"
Cohesion: 0.67
Nodes (3): Hertz Forge PWA App Icon (192x192), Dark Navy-Black Rounded-Square Icon Background & Bioluminescent Teal Palette, Dual Overlapping Sine Wave Visual Motif (Glowing Mint-Cyan Primary & Emerald-Green Secondary)

### Community 29 - "SpinEntry"
Cohesion: 0.07
Nodes (8): SpinEntry, PlaylistEngine, App, BuildMixin, _fmt_dur(), StyleMixin, TransportMixin, go()

### Community 30 - "ui-render.js"
Cohesion: 0.18
Nodes (22): advBody(), side(), binBody(), captureFocus(), ctlAttrs(), ensureFieldVisible(), followActive(), numField() (+14 more)

### Community 31 - "ui-playback.js"
Cohesion: 0.23
Nodes (20): bindMediaSession(), buildQueue(), canStep(), engineOpts(), engineRows(), navOrder(), onDockPrimary(), onFinished() (+12 more)

### Community 32 - "ui-sheets.js"
Cohesion: 0.35
Nodes (8): closeSheet(), confirmDelete(), onSheetClick(), openPresetSheet(), openSheet(), performAction(), sheetAction(), showSheet()

### Community 33 - "ui-io.js"
Cohesion: 0.43
Nodes (4): deliverFile(), download(), exportPlaylist(), saveRowConfig()

### Community 35 - "test_dsp_parity.py"
Cohesion: 0.10
Nodes (16): get_output_devices(), osc(), test_device_stereo(), _dict_to_ch(), ChannelConfig, Playlist, RowConfig, go() (+8 more)

## Knowledge Gaps
- **21 isolated node(s):** `JAVA_HOME`, `PWA HTML Shell & Viewport Meta`, `PWA Hosting Deployment`, `Amplitude Modulation`, `Bilateral Panning` (+16 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 174 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `SpinEntry` connect `SpinEntry` to `Desktop Single-Generator DSP Engine`, `test_dsp_parity.py`, `Desktop Playlist Model & UI`, `Desktop Row Parameter Controls`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `App` (e.g. with `Engine` and `SpinEntry`) actually correct?**
  _`App` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `JAVA_HOME`, `PWA HTML Shell & Viewport Meta`, `PWA Hosting Deployment` to the rest of the system?**
  _21 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.1173054587688734 - nodes in this community are weakly interconnected._
- **Why does `App` connect `Desktop Single-Generator DSP Engine` to `subprocess`, `test_dsp_parity.py`, `SpinEntry`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `SpinEntry` (e.g. with `App` and `BuildMixin`) actually correct?**
  _`SpinEntry` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `Desktop Single-Generator DSP Engine` be split into smaller, more focused modules?**
  _Cohesion score 0.057859703020993344 - nodes in this community are weakly interconnected._