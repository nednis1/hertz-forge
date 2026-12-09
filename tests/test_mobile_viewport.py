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
            "/js/audio.js",
            "/js/processor.js",
            "/js/ui-render.js",
            "/js/ui-sheets.js",
            "/js/ui-playback.js",
            "/js/ui-io.js",
            "/js/ui.js",
            "/manifest.webmanifest",
        ):
            assert required in cached_paths, f"{required} was not precached by sw.js: {cached_paths}"
    finally:
        context.close()
