"""The way back from a beach sheet (Daniel, 2026-12-16).

Phones: no visible Volver row; the handle, swipe-down, the system Back gesture
and Escape close the sheet, and the back button stays in the DOM, appearing
only when it takes keyboard focus. Desktop: a small icon-only chevron.

Runs the real page in Chromium against web/ served from a local port, with
every outside request refused, so it needs no network and no dev server.
"""
import functools
import http.server
import pathlib
import threading

import pytest

sync_api = pytest.importorskip("playwright.sync_api")

WEB = pathlib.Path(__file__).resolve().parents[2] / "web"
PHONE = {"width": 390, "height": 844}
DESKTOP = {"width": 1440, "height": 900}


@pytest.fixture(scope="module")
def base_url():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    handler = functools.partial(Quiet, directory=str(WEB))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}/"
    server.shutdown()


@pytest.fixture(scope="module")
def browser():
    with sync_api.sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def open_beach(browser, base_url, viewport):
    phone = viewport["width"] < 820
    ctx = browser.new_context(viewport=viewport, is_mobile=phone, has_touch=phone, service_workers="block")
    page = ctx.new_page()
    local = base_url.rstrip("/")
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(local) else r.abort())
    page.goto(base_url)
    page.wait_for_function("typeof openBeach === 'function' && typeof ZONES !== 'undefined' && ZONES.length > 0", timeout=15000)
    # A real gesture first: without user activation the sheet takes no history
    # entry (Chrome's history intervention), and Back would have nothing to pop.
    page.mouse.click(viewport["width"] // 2, 8)
    page.evaluate("openBeach(ZONES.find(z => z.id === 'cg:zone/cocles'))")
    page.wait_for_selector("#sheet.open .sheet-back", state="attached")
    page.wait_for_timeout(500)
    return ctx, page


def back_box(page):
    return page.evaluate("""(() => {
      const b = document.querySelector('.sheet-back'), r = b.getBoundingClientRect();
      return {w: r.width, h: r.height, label: b.getAttribute('aria-label'), text: b.textContent.trim()};
    })()""")


def is_open(page):
    return page.evaluate("document.getElementById('sheet').classList.contains('open')")


def test_phone_has_no_visible_volver(browser, base_url):
    ctx, page = open_beach(browser, base_url, PHONE)
    try:
        box = back_box(page)
        assert box["label"] == "Volver" and box["text"] == ""
        assert box["w"] <= 1 and box["h"] <= 1, f"back is visible on a phone: {box}"
    finally:
        ctx.close()


def test_desktop_keeps_a_quiet_icon_only_chevron(browser, base_url):
    ctx, page = open_beach(browser, base_url, DESKTOP)
    try:
        box = back_box(page)
        assert box["label"] == "Volver" and box["text"] == "", "icon only, named by its label"
        assert 24 <= box["w"] <= 44 and 24 <= box["h"] <= 44, f"a small visible chevron: {box}"
    finally:
        ctx.close()


def test_a_focused_hidden_back_appears_on_a_phone(browser, base_url):
    ctx, page = open_beach(browser, base_url, PHONE)
    try:
        for _ in range(40):
            if page.evaluate("document.activeElement?.classList.contains('sheet-back')"):
                break
            page.keyboard.press("Shift+Tab")
        assert page.evaluate("document.activeElement?.classList.contains('sheet-back')"), "reachable by keyboard"
        box = back_box(page)
        assert box["w"] >= 44 and box["h"] >= 44, f"focused back must show, 44 px: {box}"
        page.keyboard.press("Enter")
        page.wait_for_timeout(800)
        assert not is_open(page)
    finally:
        ctx.close()


@pytest.mark.parametrize("viewport", [PHONE, DESKTOP], ids=["phone", "desktop"])
def test_the_system_back_gesture_closes_the_sheet(browser, base_url, viewport):
    ctx, page = open_beach(browser, base_url, viewport)
    try:
        assert page.evaluate("history.state && history.state.cgSheet"), "the sheet owns a history entry"
        page.go_back()
        page.wait_for_timeout(800)
        assert not is_open(page)
        assert page.url.startswith(base_url), "Back stays on the map, it does not leave the site"
    finally:
        ctx.close()


@pytest.mark.parametrize("viewport", [PHONE, DESKTOP], ids=["phone", "desktop"])
def test_escape_closes_the_sheet(browser, base_url, viewport):
    ctx, page = open_beach(browser, base_url, viewport)
    try:
        page.keyboard.press("Escape")
        page.wait_for_timeout(800)
        assert not is_open(page)
    finally:
        ctx.close()
