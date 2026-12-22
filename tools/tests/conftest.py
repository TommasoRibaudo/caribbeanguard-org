"""Shared browser fixtures: web/ served on a free local port, one Chromium.

Pages under test refuse every outside request (see open_page), so these
tests need no network and no dev server.
"""
import functools
import http.server
import pathlib
import threading

import pytest

WEB = pathlib.Path(__file__).resolve().parents[2] / "web"


@pytest.fixture(scope="session")
def base_url():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(WEB)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}/"
    server.shutdown()


@pytest.fixture(scope="session")
def browser():
    sync_api = pytest.importorskip("playwright.sync_api")
    with sync_api.sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()
