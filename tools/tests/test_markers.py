"""One marker system on the map (Daniel, 2026-12-16).

Every point marker the map draws, at every zoom, is the same rounded shield
from CGSymbols.marker; types differ by size, fill and icon. Stations carry
the lifebuoy and never a digit; the number lives in text. The legend teaches
the same markers the map shows, proposed is never solid, and safety marks
stay above places.
"""
import re

import pytest

pytest.importorskip("playwright.sync_api")   # browser and base_url: conftest.py

PHONE = {"width": 390, "height": 844}
ZOOMS = {"overview": 13, "mid": 15.4, "close": 17.2}
# Not point markers: text labels, the reader's own location dot, review pins.
NOT_POINTS = ".lbl, .cg-gps-marker, .review-pin"


@pytest.fixture(scope="module")
def page(browser, base_url):
    ctx = browser.new_context(viewport=PHONE, service_workers="block")
    pg = ctx.new_page()
    local = base_url.rstrip("/")
    pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(local) else r.abort())
    pg.goto(base_url)
    pg.wait_for_function("typeof map !== 'undefined' && document.querySelector('#map .mk-rescue')", timeout=15000)
    pg.wait_for_timeout(1500)   # access points and places arrive by fetch
    yield pg
    ctx.close()


def at_zoom(page, zoom):
    page.evaluate(f"map.setView(ZONES.find(z => z.id === 'cg:zone/cocles').at, {zoom}, {{animate: false}})")
    page.wait_for_timeout(500)
    return page.evaluate("""(notPoints) => [...document.querySelectorAll('#map .leaflet-marker-icon')]
      .filter(n => !n.matches(notPoints))
      .map(n => {
        const r = n.getBoundingClientRect(), shown = r.width > 0 && getComputedStyle(n).display !== 'none';
        return {cls: n.className, shown, z: +n.style.zIndex || 0, text: n.textContent,
          marks: [...n.querySelectorAll('.mk')].map(m => ({type: m.dataset.marker,
            d: m.querySelector('.mk-body')?.getAttribute('d')}))};
      })""", NOT_POINTS)


@pytest.mark.parametrize("zoom", list(ZOOMS), ids=list(ZOOMS))
def test_every_point_marker_is_the_one_shield(page, zoom):
    shield = page.evaluate("CGSymbols.shield")
    markers = at_zoom(page, ZOOMS[zoom])
    assert markers, "the map drew point markers"
    for m in markers:
        assert len(m["marks"]) == 1, f"one factory marker per map marker: {m['cls']}"
        assert m["marks"][0]["d"] == shield, f"same shape: {m['cls']}"


@pytest.mark.parametrize("zoom", list(ZOOMS), ids=list(ZOOMS))
def test_no_station_pin_contains_digits(page, zoom):
    stations = [m for m in at_zoom(page, ZOOMS[zoom]) if m["marks"] and m["marks"][0]["type"] in ("rescue", "proposed", "medical")]
    assert stations
    for m in stations:
        assert not re.search(r"\d", m["text"]), f"digits on a station pin: {m['text']!r}"


def test_safety_stays_above_places(page):
    overview = at_zoom(page, ZOOMS["overview"])
    shown = [m["marks"][0]["type"] for m in overview if m["shown"]]
    assert "rescue" in shown, "rescue stays visible at overview zoom"
    assert not any(t.startswith("place_") or t in ("access", "reference") for t in shown), f"places hidden at overview: {shown}"
    close = [m for m in at_zoom(page, ZOOMS["close"]) if m["shown"]]
    safety = [m["z"] for m in close if m["marks"][0]["type"] in ("rescue", "medical")]
    places = [m["z"] for m in close if m["marks"][0]["type"] not in ("rescue", "medical", "proposed")]
    assert safety and places, "both kinds on screen at close zoom"
    assert min(safety) > max(places), f"safety above places: {safety} vs {places}"


def test_places_are_smaller_than_medical_and_medical_smaller_than_rescue(page):
    sizes = page.evaluate("""() => Object.fromEntries(['rescue','medical','place_eat','access'].map(t => {
      const host = document.createElement('div'); host.innerHTML = CGSymbols.marker(t); document.body.append(host);
      const w = host.firstChild.getBoundingClientRect().width; host.remove(); return [t, w];
    }))""")
    assert sizes["rescue"] > sizes["medical"] > sizes["place_eat"] == sizes["access"]


def test_proposed_is_never_solid_and_medical_is_not_rescue(page):
    style = page.evaluate("""() => Object.fromEntries(['rescue','proposed','medical','place_eat'].map(t => {
      const host = document.createElement('div'); host.innerHTML = CGSymbols.marker(t); document.body.append(host);
      const body = getComputedStyle(host.querySelector('.mk-body'));
      const out = [t, {fill: body.fill, dash: body.strokeDasharray, icon: host.querySelector('svg.cg-icon').dataset.icon}];
      host.remove(); return out;
    }))""")
    rescue_fill = style["rescue"]["fill"]
    assert style["proposed"]["fill"] != rescue_fill, "proposed is not the solid station fill"
    assert style["proposed"]["dash"] not in ("none", ""), "proposed is dashed"
    assert style["rescue"]["dash"] in ("none", ""), "an installed station is not dashed"
    assert style["medical"]["fill"] not in (rescue_fill, style["place_eat"]["fill"]), "medical has its own fill"
    assert style["medical"]["icon"] != style["rescue"]["icon"]


def test_the_legend_teaches_every_marker_the_map_draws(page):
    drawn = set()
    for zoom in ZOOMS.values():
        drawn |= {m["marks"][0]["type"] for m in at_zoom(page, zoom) if m["marks"]}
    page.evaluate("openLegend()")
    page.wait_for_selector("#sheet.open .legend-page")
    legend = set(page.evaluate("[...document.querySelectorAll('#sheet [data-marker]')].map(n => n.dataset.marker)"))
    page.evaluate("closeSheet()")
    assert drawn <= legend, f"on the map but not in the legend: {drawn - legend}"
    assert legend <= set(page.evaluate("CGSymbols.markerTypes")), "the legend uses only factory markers"
