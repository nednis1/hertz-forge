"""Playwright viewport, tap-target, interaction, and offline-cache smoke tests."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import threading

import pytest
from playwright.sync_api import sync_playwright

from tests._node_bridge import MOBILE_APP

VIEWPORTS = [
    (320, 568),
    (360, 800),
    (393, 852),
    (412, 915),
]


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


@pytest.fixture(scope="module")
def mobile_server_url():
    handler = partial(_QuietHandler, directory=str(MOBILE_APP))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{port}/"
    finally:
        server.shutdown()
        server.server_close()


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as pw:
        launched = None
        last_err = None
        for kwargs in ({"channel": "chrome"}, {"channel": "msedge"}, {}):
            try:
                launched = pw.chromium.launch(headless=True, **kwargs)
                break
            except Exception as exc:  # pragma: no cover - fallback chain
                last_err = exc
        if launched is None:  # pragma: no cover
            raise RuntimeError(f"Could not launch Chromium/Chrome/Edge: {last_err}")
        try:
            yield launched
        finally:
            launched.close()


@pytest.mark.parametrize("width,height", VIEWPORTS, ids=[f"{w}x{h}" for w, h in VIEWPORTS])
def test_mobile_viewport_layout_targets_and_interactions(browser, mobile_server_url, width, height):
    context = browser.new_context(
        viewport={"width": width, "height": height},
        has_touch=True,
        is_mobile=True,
    )
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
    page.on(
        "console",
        lambda msg: errors.append(f"console.error: {msg.text}") if msg.type == "error" else None,
    )

    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        # 1. No horizontal overflow on initial load
        overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert overflow["sw"] <= overflow["iw"], f"Horizontal overflow at {width}px: {overflow}"

        # 2. Visible primary dock and header buttons meet 44x44px touch target floor
        small_targets = page.evaluate(
            """() => {
              const sel = '#dock .dock-btn:not([hidden]), .pl-head .btn, .pl-head .icon, .row-head .icon, .row-head .caret-btn';
              const bad = [];
              for (const el of document.querySelectorAll(sel)) {
                const r = el.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                if (r.width < 43.5 || r.height < 43.5) {
                  bad.push({
                    tag: el.tagName,
                    id: el.id,
                    cls: el.className,
                    act: el.getAttribute('data-act'),
                    w: Math.round(r.width * 10) / 10,
                    h: Math.round(r.height * 10) / 10,
                  });
                }
              }
              return bad;
            }"""
        )
        assert not small_targets, f"Tap targets below 44px at {width}px: {small_targets}"

        # 3. Expand a collapsed row and re-verify zero horizontal overflow
        toggle = page.locator('[data-act="row-toggle"]').first
        assert toggle.get_attribute("aria-expanded") == "false"
        toggle.click()
        assert page.locator('[data-act="row-toggle"]').first.get_attribute("aria-expanded") == "true"
        assert page.locator("article.row .row-body").first.is_visible()

        expanded_overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert expanded_overflow["sw"] <= expanded_overflow["iw"], (
            f"Horizontal overflow with expanded row at {width}px: {expanded_overflow}"
        )

        # 4. Open row bottom action sheet and dismiss with Escape
        page.locator('[data-act="row-more"]').first.click()
        assert page.locator("#sheetWrap").is_visible()
        page.keyboard.press("Escape")
        assert not page.locator("#sheetWrap").is_visible()

        # 5. Open dock overflow menu and verify no overflow
        page.locator("#btnMenu").click()
        assert page.locator("#topMenu").is_visible()
        menu_overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert menu_overflow["sw"] <= menu_overflow["iw"], (
            f"Horizontal overflow with dock menu open at {width}px: {menu_overflow}"
        )
        page.keyboard.press("Escape")

        # 6. Edit a numeric parameter and verify slider/model twin stays in sync
        carrier_num = page.locator(
            'article.row[data-pi="0"][data-ri="0"] input[data-scope="ch"][data-field="carrier"][data-side="left"][data-num]'
        )
        carrier_num.fill("432")
        carrier_range = page.locator(
            'article.row[data-pi="0"][data-ri="0"] input[type="range"][data-scope="ch"][data-field="carrier"][data-side="left"]'
        )
        assert carrier_range.input_value() == "432"

        # 7. Add a row and open the playlist action sheet
        before_rows = page.locator('section.pl[data-pi="0"] article.row').count()
        page.locator('[data-act="row-add"]').first.click()
        assert page.locator('section.pl[data-pi="0"] article.row').count() == before_rows + 1

        page.locator('[data-act="pl-more"]').first.click()
        assert page.locator("#sheetWrap").is_visible()
        page.locator("#sheetCancel").click()
        assert not page.locator("#sheetWrap").is_visible()

        assert not errors, f"Runtime errors at {width}x{height}: {errors}"
    finally:
        context.close()


def test_mobile_service_worker_precaches_shell_and_worklet(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 393, "height": 852})
    page = context.new_page()
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        cached_paths = page.evaluate(
            """async () => {
              await navigator.serviceWorker.ready;
              const names = await caches.keys();
              const out = [];
              for (const name of names) {
                const cache = await caches.open(name);
                const reqs = await cache.keys();
                for (const req of reqs) {
                  out.push(new URL(req.url).pathname);
                }
              }
              return out;
            }"""
        )
        for required in (
            "/",
            "/index.html",
            "/css/app.css",
            "/js/dsp-core.js",
            "/js/model.js",
            "/js/presets.js",
            "/js/audio.js",
            "/js/processor.js",
            "/js/ui-render.js",
            "/js/ui-sheets.js",
            "/js/ui-playback.js",
            "/js/ui-io.js",
            "/js/ui-drag.js",
            "/js/ui.js",
            "/manifest.webmanifest",
        ):
            assert required in cached_paths, f"{required} was not precached by sw.js: {cached_paths}"
    finally:
        context.close()


def test_mobile_media_session_handlers_and_metadata(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 393, "height": 852})
    page = context.new_page()
    # Spy on navigator.mediaSession.setActionHandler before app scripts run
    page.add_init_script(
        """(() => {
          window.__msHandlers = {};
          if ('mediaSession' in navigator) {
            const orig = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
            navigator.mediaSession.setActionHandler = function (action, handler) {
              window.__msHandlers[action] = typeof handler === 'function';
              return orig(action, handler);
            };
          }
        })();"""
    )
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        res = page.evaluate(
            """() => {
              const supported = 'mediaSession' in navigator;
              if (!supported) return { supported: false };
              // Simulate active playback state and trigger syncMediaSession
              window.HFUI.state.play = { pi: 0, mode: 'single' };
              window.HFUI.state.active = { pi: 0, ri: 0 };
              window.HFUI.state.paused = false;
              window.HFUI.syncMediaSession();
              const playingState = navigator.mediaSession.playbackState;
              const playingMeta = navigator.mediaSession.metadata
                ? { title: navigator.mediaSession.metadata.title, artist: navigator.mediaSession.metadata.artist, album: navigator.mediaSession.metadata.album }
                : null;

              window.HFUI.state.paused = true;
              window.HFUI.syncMediaSession();
              const pausedState = navigator.mediaSession.playbackState;

              window.HFUI.state.play = null;
              window.HFUI.syncMediaSession();
              const stoppedState = navigator.mediaSession.playbackState;

              return {
                supported: true,
                handlers: window.__msHandlers,
                playingState,
                playingMeta,
                pausedState,
                stoppedState,
              };
            }"""
        )
        assert res["supported"] is True
        assert res["handlers"].get("play") is True
        assert res["handlers"].get("pause") is True
        assert res["handlers"].get("stop") is True
        assert res["playingState"] == "playing"
        assert res["playingMeta"]["album"] == "Hertz Forge"
        assert "Playlist 1" in res["playingMeta"]["artist"]
        assert res["pausedState"] == "paused"
        assert res["stoppedState"] == "none"
    finally:
        context.close()


def test_mobile_starter_presets_sheet_adds_row_and_playlist(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True)
    page = context.new_page()
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        # Open Starter presets from the dock overflow menu and add one preset row
        before_rows = page.locator('section.pl[data-pi="0"] article.row').count()
        page.locator("#btnMenu").click()
        page.locator("#btnPresets").click()
        assert page.locator("#sheetWrap").is_visible()
        overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert overflow["sw"] <= overflow["iw"], f"Preset sheet overflow at 320px: {overflow}"

        page.locator('[data-sheet-preset="delta-sleep"]').click()
        assert not page.locator("#sheetWrap").is_visible()
        assert page.locator('section.pl[data-pi="0"] article.row').count() == before_rows + 1

        # Add all presets as a new playlist
        before_pls = page.locator("section.pl").count()
        page.locator("#btnMenu").click()
        page.locator("#btnPresets").click()
        page.locator('[data-sheet-preset="all"]').click()
        assert page.locator("section.pl").count() == before_pls + 1
        assert page.locator(f'section.pl[data-pi="{before_pls}"] article.row').count() == 5
    finally:
        context.close()


def test_mobile_touch_drag_reorder_rows(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 360, "height": 800}, has_touch=True, is_mobile=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        # Seed two distinct rows via starter presets (Delta 136 Hz, then Gamma 440 Hz)
        page.locator("#btnMenu").click()
        page.locator("#btnPresets").click()
        page.locator('[data-sheet-preset="delta-sleep"]').click()

        # Verify rows 0 and 1 have distinct summaries before dragging
        sum_before = [
            page.locator('section.pl[data-pi="0"] article.row[data-ri="0"] .row-sum').inner_text(),
            page.locator('section.pl[data-pi="0"] article.row[data-ri="1"] .row-sum').inner_text(),
        ]
        assert sum_before[0] != sum_before[1]

        r0 = page.locator('section.pl[data-pi="0"] article.row[data-ri="0"] .row-text').bounding_box()
        r1 = page.locator('section.pl[data-pi="0"] article.row[data-ri="1"] .row-text').bounding_box()
        assert r0 and r1

        # Long-press row 0 (>350ms), drag below row 1 midpoint, and release
        page.mouse.move(r0["x"] + r0["width"] / 2, r0["y"] + r0["height"] / 2)
        page.mouse.down()
        page.wait_for_timeout(420)
        assert page.locator('section.pl[data-pi="0"] article.row[data-ri="0"]').evaluate(
            "el => el.classList.contains('dragging')"
        )
        page.mouse.move(r1["x"] + r1["width"] / 2, r1["y"] + r1["height"] * 0.8, steps=6)
        page.mouse.up()

        sum_after = [
            page.locator('section.pl[data-pi="0"] article.row[data-ri="0"] .row-sum').inner_text(),
            page.locator('section.pl[data-pi="0"] article.row[data-ri="1"] .row-sum').inner_text(),
        ]
        assert sum_after == [sum_before[1], sum_before[0]]

        # Releasing drag must not accidentally expand the dropped row
        assert (
            page.locator('section.pl[data-pi="0"] article.row[data-ri="1"] [data-act="row-toggle"]').get_attribute(
                "aria-expanded"
            )
            == "false"
        )
        assert not errors, f"Runtime errors during drag reorder: {errors}"
    finally:
        context.close()


def test_mobile_equalize_db_sheet_action(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        # Add a low-carrier binaural preset (136 Hz) alongside the default 440 Hz row
        page.locator("#btnMenu").click()
        page.locator("#btnPresets").click()
        page.locator('[data-sheet-preset="delta-sleep"]').click()

        # Trigger Equalize dB from the playlist bottom action sheet
        page.locator('[data-act="pl-more"]').first.click()
        assert page.locator('[data-sheet-act="pl-eq"]').is_enabled()
        page.locator('[data-sheet-act="pl-eq"]').click()
        assert not page.locator("#sheetWrap").is_visible()

        vols = page.evaluate(
            "() => window.HFUI.state.playlists[0].rows.map((r) => [r.left.vol, r.right.vol])"
        )
        # Quietest (136 Hz binaural) keeps 100%; louder 440 Hz row is brought down
        assert vols[1] == [100, 100]
        assert vols[0][0] == vols[0][1] < 100
        assert "Equalized dB" in page.locator("#dockInfo").inner_text()

        overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert overflow["sw"] <= overflow["iw"]
        assert not errors, f"Runtime errors during Equalize dB: {errors}"
    finally:
        context.close()


def test_mobile_test_stereo_headphone_check(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on(
        "console",
        lambda msg: errors.append(f"console.error: {msg.text}") if msg.type == "error" else None,
    )
    # Capture the AudioBuffer passed to AudioBufferSourceNode so we verify L-then-R separation.
    page.add_init_script(
        """(() => {
          window.__stereoCheck = null;
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (!OrigCtx) return;
          const origCreate = OrigCtx.prototype.createBufferSource;
          OrigCtx.prototype.createBufferSource = function () {
            const src = origCreate.call(this);
            const origStart = src.start.bind(src);
            src.start = function (...args) {
              const b = src.buffer;
              if (b && b.numberOfChannels === 2) {
                const sr = b.sampleRate;
                const l = b.getChannelData(0);
                const r = b.getChannelData(1);
                const t1 = Math.floor(sr * 0.25);
                const gap = Math.floor(sr * 0.15);
                let lFirst = 0, rFirst = 0, lLast = 0, rLast = 0;
                for (let i = 0; i < t1; i++) {
                  lFirst = Math.max(lFirst, Math.abs(l[i]));
                  rFirst = Math.max(rFirst, Math.abs(r[i]));
                }
                for (let i = t1 + gap; i < b.length; i++) {
                  lLast = Math.max(lLast, Math.abs(l[i]));
                  rLast = Math.max(rLast, Math.abs(r[i]));
                }
                window.__stereoCheck = {
                  channels: b.numberOfChannels,
                  dur: b.length / sr,
                  lFirst,
                  rFirst,
                  lLast,
                  rLast,
                };
              }
              return origStart(...args);
            };
            return src;
          };
        })();"""
    )
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        page.locator("#btnMenu").click()
        assert page.locator("#btnTestStereo").is_visible()
        overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert overflow["sw"] <= overflow["iw"], f"Menu overflow at 320px: {overflow}"

        page.locator("#btnTestStereo").click()
        page.wait_for_function(
            "() => document.getElementById('dockInfo').textContent.includes('Stereo test done')",
            timeout=3000,
        )

        check = page.evaluate("() => window.__stereoCheck")
        assert check is not None
        assert check["channels"] == 2
        assert 0.60 <= check["dur"] <= 0.70
        assert check["lFirst"] > 0.35 and check["rFirst"] == 0.0
        assert check["lLast"] == 0.0 and check["rLast"] > 0.35
        assert not errors, f"Runtime errors during Test Stereo: {errors}"
    finally:
        context.close()


def test_mobile_playlist_reorder_keeps_playback_in_sync(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        # Add a second playlist so we have Playlist 1 and Playlist 2
        page.locator("#btnMenu").click()
        page.locator("#btnAdd").click()
        assert page.locator("section.pl").count() == 2

        # Simulate active Play-All playback on Playlist 1 (index 0) with queue [0, 1]
        page.evaluate(
            """() => {
              window.HFUI.state.play = { pi: 0, mode: 'all' };
              window.HFUI.state.active = { pi: 0, ri: 0 };
              window.HFUI.state.queue = [0, 1];
              window.HFUI.state.queuePos = 0;
            }"""
        )

        # Open Playlist 1 sheet: Move up disabled, Move down enabled
        page.locator('section.pl[data-pi="0"] [data-act="pl-more"]').click()
        assert page.locator('[data-sheet-act="pl-up"]').is_disabled()
        assert page.locator('[data-sheet-act="pl-down"]').is_enabled()
        page.locator('[data-sheet-act="pl-down"]').click()

        after_down = page.evaluate(
            """() => ({
              names: window.HFUI.state.playlists.map((p) => p.name),
              playPi: window.HFUI.state.play.pi,
              activePi: window.HFUI.state.active.pi,
              queue: window.HFUI.state.queue,
            })"""
        )
        assert after_down["names"] == ["Playlist 2", "Playlist 1"]
        assert after_down["playPi"] == 1
        assert after_down["activePi"] == 1
        assert after_down["queue"] == [1, 0]

        # Move Playlist 1 back up via its sheet (now at index 1)
        page.locator('section.pl[data-pi="1"] [data-act="pl-more"]').click()
        assert page.locator('[data-sheet-act="pl-up"]').is_enabled()
        assert page.locator('[data-sheet-act="pl-down"]').is_disabled()
        page.locator('[data-sheet-act="pl-up"]').click()

        after_up = page.evaluate(
            """() => ({
              names: window.HFUI.state.playlists.map((p) => p.name),
              playPi: window.HFUI.state.play.pi,
              activePi: window.HFUI.state.active.pi,
              queue: window.HFUI.state.queue,
            })"""
        )
        assert after_up["names"] == ["Playlist 1", "Playlist 2"]
        assert after_up["playPi"] == 0
        assert after_up["activePi"] == 0
        assert after_up["queue"] == [0, 1]

        overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert overflow["sw"] <= overflow["iw"]
        assert not errors, f"Runtime errors during playlist reorder: {errors}"
    finally:
        context.close()


def test_mobile_move_row_across_playlists(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        # With only 1 playlist, Move to playlist… must be disabled
        page.locator('section.pl[data-pi="0"] [data-act="row-more"]').first.click()
        assert page.locator('[data-sheet-act="row-move-pl"]').is_disabled()
        page.locator("#sheetCancel").click()

        # Add a distinct preset row to Playlist 1, then create Playlist 2
        page.locator("#btnMenu").click()
        page.locator("#btnPresets").click()
        page.locator('[data-sheet-preset="delta-sleep"]').click()
        page.locator("#btnMenu").click()
        page.locator("#btnAdd").click()

        # Simulate active playback on Playlist 1 Row 2 (index 1, Delta 136 Hz)
        page.evaluate(
            """() => {
              window.HFUI.state.play = { pi: 0, mode: 'single' };
              window.HFUI.state.active = { pi: 0, ri: 1 };
            }"""
        )

        # Move Row 1 (index 0) from Playlist 1 into Playlist 2
        page.locator('section.pl[data-pi="0"] article.row[data-ri="0"] [data-act="row-more"]').click()
        assert page.locator('[data-sheet-act="row-move-pl"]').is_enabled()
        page.locator('[data-sheet-act="row-move-pl"]').click()
        assert page.locator('[data-sheet-move-pl="1"]').is_visible()
        page.locator('[data-sheet-move-pl="1"]').click()

        state = page.evaluate(
            """() => ({
              p0Rows: window.HFUI.state.playlists[0].rows.map((r) => ({ name: r.name, bi: r.binaural_on })),
              p1Rows: window.HFUI.state.playlists[1].rows.map((r) => ({ name: r.name, bi: r.binaural_on })),
              active: window.HFUI.state.active,
              status: document.getElementById('dockInfo').textContent,
            })"""
        )
        # Playlist 1 now has 1 row (Delta binaural, renumbered to Row 1) and active.ri shifted 1 -> 0
        assert state["p0Rows"] == [{"name": "Row 1", "bi": True}]
        assert state["active"] == {"pi": 0, "ri": 0}
        # Playlist 2 now has 2 rows (original Row 1 + moved normal Row 2)
        assert [r["name"] for r in state["p1Rows"]] == ["Row 1", "Row 2"]
        assert "Moved row to Playlist 2" in state["status"]

        overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert overflow["sw"] <= overflow["iw"]
        assert not errors, f"Runtime errors during cross-playlist row move: {errors}"
    finally:
        context.close()


def test_mobile_keep_screen_on_toggle_and_android_bridge(browser, mobile_server_url):
    context = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.add_init_script(
        """(() => {
          window.__bridgeCalls = { playback: [], keepScreen: [] };
          window.AndroidBridge = {
            setPlaybackState(playing, title, sub) {
              window.__bridgeCalls.playback.push({ playing, title, sub });
            },
            setKeepScreenOn(on) {
              window.__bridgeCalls.keepScreen.push(on);
            },
          };
        })();"""
    )
    try:
        page.goto(mobile_server_url, wait_until="networkidle")
        page.wait_for_selector("section.pl article.row")

        # Initial load syncs keepScreenOn=true to AndroidBridge
        initial_calls = page.evaluate("() => window.__bridgeCalls.keepScreen")
        assert initial_calls[-1] is True

        # Toggle Keep screen on off via the dock menu
        page.locator("#btnMenu").click()
        assert page.locator("#btnKeepScreen").get_attribute("aria-checked") == "true"
        overflow = page.evaluate(
            "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
        )
        assert overflow["sw"] <= overflow["iw"], f"Menu overflow at 320px: {overflow}"

        page.locator("#btnKeepScreen").click()
        assert page.locator("#btnKeepScreen").get_attribute("aria-checked") == "false"
        assert "Off" in page.locator("#keepScreenLabel").inner_text()

        # Verify AndroidBridge receives keepScreenOn=false and playback state updates
        res = page.evaluate(
            """() => {
              window.HFUI.state.play = { pi: 0, mode: 'single' };
              window.HFUI.state.active = { pi: 0, ri: 0 };
              window.HFUI.state.paused = false;
              window.HFUI.syncMediaSession();
              window.HFUI.state.play = null;
              window.HFUI.syncMediaSession();
              return window.__bridgeCalls;
            }"""
        )
        assert res["keepScreen"][-1] is False
        assert any(c["playing"] is True and "Playlist 1" in c["sub"] for c in res["playback"])
        assert res["playback"][-1]["playing"] is False
        assert not errors, f"Runtime errors during keep-screen/bridge test: {errors}"
    finally:
        context.close()
