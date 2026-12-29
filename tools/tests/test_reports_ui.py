"""The report form and the lifeguard map in a real browser, against the real
API and a Postgres in memory (tools/reports/dev.mjs). Core code AP10, guard BP20."""
import pathlib
import re
import socket
import subprocess
import time
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def site():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    p = subprocess.Popen(["node", "tools/reports/dev.mjs", "--port", str(port)], cwd=ROOT, stdout=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}"
    for _ in range(100):
        try:
            urllib.request.urlopen(url + "/api/status")
            break
        except OSError:
            time.sleep(.2)
    yield url
    p.kill()


@pytest.fixture
def open_page(browser, site):
    made = []

    def go(path, w=390, h=844, **kw):
        c = browser.new_context(viewport={"width": w, "height": h}, service_workers="block", **kw)
        c.on("weberror", lambda e: made.append(str(e.error)))
        p = c.new_page()
        p.on("console", lambda m: made.append(m.text) if "Content Security" in m.text else None)
        p.goto(site + path)
        return p
    yield go
    assert made == []


def pick(p, **answers):
    for name, value in answers.items():
        p.locator(f"label:has(input[name={name}][value={value}])").click()


def rescue(p, **more):
    p.click("[data-kind=rescue]")
    pick(p, cause="rip_current", helpers="passerby", equipment="yes", **more)


def heading(p, text):
    p.wait_for_function("t => document.querySelector('h1')?.textContent === t", arg=text)


def sign_in(p, code):
    p.fill("#code", code)
    p.press("#code", "Enter")


def test_five_taps_from_the_sign_and_the_report_waits(open_page):
    p = open_page("/reportar?p=12")
    assert "Estación 12, Cocles" in p.inner_text(".where")
    rescue(p)
    p.click("[data-do=send]")
    heading(p, "Gracias")


def test_missing_answers_are_named_where_they_are(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-kind=rescue]")
    p.click("[data-do=send]")
    assert p.locator("#q-cause .wrong").is_visible()
    assert p.evaluate("document.activeElement.name") == "cause"
    pick(p, cause="waves")
    assert p.locator("#q-cause .wrong").count() == 0


def test_without_a_sign_the_place_is_asked_first(open_page):
    p = open_page("/reportar")
    p.click("[data-kind=rescue]")
    assert p.locator("#place-error").is_visible()
    p.select_option("#place", "b:Punta Uva")
    rescue(p)
    assert "Punta Uva" in p.inner_text(".where")


def test_code_wrong_then_right_and_guard_questions(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-do=code]")
    sign_in(p, "XX10")
    p.wait_for_selector("#code-error")
    sign_in(p, "bp-20")
    p.wait_for_selector("text=Beto Prueba")
    p.click("[data-kind=incident]")
    assert p.locator("input[name=severity]").count() == 2 and p.locator("input[value=patrol]").count() == 1
    pick(p, cause="sting", helpers="patrol", equipment="no", severity="serious")
    p.click("[data-do=send]")
    heading(p, "Reporte registrado")


def test_bystander_is_not_asked_how_serious_it_was(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-kind=incident]")
    assert p.locator("input[name=severity]").count() == 0 and p.locator("input[value=patrol]").count() == 0


def test_no_signal_keeps_the_report_and_sends_it_once(open_page, site):
    p = open_page("/reportar?p=19")
    rescue(p)
    p.context.set_offline(True)
    p.click("[data-do=send]")
    heading(p, "Falta enviarlo")
    sent = []
    p.on("response", lambda r: sent.append(r.status) if r.url.endswith("/api/reports") else None)
    p.context.set_offline(False)
    p.wait_for_function("() => localStorage.getItem('cg-report-outbox') === null")
    assert sent == [201]
    heading(p, "Gracias")  # the page says so when it leaves


def test_another_sign_wins_over_an_unfinished_report(open_page, site):
    p = open_page("/reportar?p=01")
    rescue(p)
    p.goto(site + "/reportar?p=12")
    assert "Estación 12" in p.inner_text(".where") and p.inner_text("h1").lower() == "¿qué pasó?"
    p.click("[data-do=resume]")
    assert "Estación 01" in p.inner_text(".where") and p.locator("input[value=rip_current]").is_checked()


def test_a_typed_code_counts_without_pressing_enter(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-kind=incident]")
    pick(p, cause="sting", helpers="passerby", equipment="no")
    p.click("[data-do=code]")
    p.fill("#code", "BP20")
    p.click("[data-do=send]")
    p.wait_for_selector("#q-severity .wrong")  # guards are asked one more thing
    assert p.locator("input[value=passerby]").is_checked()
    pick(p, severity="minor")
    p.click("[data-do=send]")
    heading(p, "Reporte registrado")


def test_a_wrong_code_never_sends_quietly(open_page):
    p = open_page("/reportar?p=12")
    rescue(p)
    p.click("[data-do=code]")
    p.fill("#code", "ZZ99")
    p.click("[data-do=send]")
    p.wait_for_selector("#code-error")
    p.click("[data-do=plain]")
    heading(p, "Gracias")


def test_a_refused_report_can_be_corrected(open_page):
    p = open_page("/reportar?p=12")
    rescue(p)
    p.context.set_offline(True)
    p.click("[data-do=send]")
    heading(p, "Falta enviarlo")
    p.route("**/api/reports", lambda r: r.fulfill(status=422, json={"error": "fields"}))
    p.context.set_offline(False)
    p.wait_for_function("() => (localStorage.getItem('cg-report-outbox') || '').includes('refused')")
    p.unroute("**/api/reports")
    p.click("[data-do=again]")
    p.click("[data-do=fix]")
    assert p.locator("input[value=rip_current]").is_checked()
    p.click("[data-do=send]")
    heading(p, "Gracias")
    assert p.evaluate("localStorage.getItem('cg-report-outbox')") is None


def test_no_beach_count_sits_under_a_map_button(open_page):
    g = open_page("/guardavidas", 390, 844)
    sign_in(g, "AP10")
    g.wait_for_selector("#map .n")
    for spot in (None, "z:Cocles", "z:Manzanillo", "z:Playa Negra"):
        if spot:
            g.evaluate("() => document.querySelector('[data-do=coast]')?.click()")
            g.locator(f"[data-spot='{spot}'] .n").click()
            assert spot[2:].lower() in g.inner_text(".spot").lower()
        hidden = g.evaluate("""() => [...document.querySelectorAll('#map .n')].filter(e => { const r = e.getBoundingClientRect(), m = document.getElementById('map').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            return x > m.left && x < m.right && y > m.top && y < m.bottom && !document.elementFromPoint(x, y)?.closest('.leaflet-marker-icon'); }).map(e => e.textContent)""")
        assert hidden == [], spot


def test_phone_back_button_and_language_keep_the_answers(open_page):
    p = open_page("/reportar?p=12")
    rescue(p)
    p.click("[data-people='1']")
    p.click("[data-lang=en]")
    assert p.inner_text("h1").lower() == "rescue" and p.input_value("#people") == "2"
    p.reload()
    assert p.locator("input[value=rip_current]").is_checked()
    p.go_back()
    heading(p, "What happened?")


@pytest.mark.parametrize("w,h", [(320, 568), (390, 844), (844, 390), (1440, 900)])
def test_nothing_spills_sideways_and_send_stays_in_view(open_page, w, h):
    p = open_page("/reportar?p=12", w, h)
    for step in ("one", "two"):
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if step == "one":
            p.click("[data-kind=rescue]")
    box = p.locator("[data-do=send]").bounding_box()
    assert box["y"] + box["height"] <= h
    g = open_page("/guardavidas", w, h)
    sign_in(g, "AP10")
    g.wait_for_selector(".r")
    assert g.evaluate("document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight")
    assert g.locator("#map").bounding_box()["height"] >= 150


def total(p):
    return int(re.match(r"\d+", p.inner_text("#list h2")).group())


def test_review_moves_a_report_into_the_totals_and_can_be_undone(open_page):
    p = open_page("/guardavidas", 1440, 900)
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    before = total(p)
    p.click("[data-do=review]")
    p.locator("[data-yes]").first.click()
    p.wait_for_selector("[data-do=undo]")
    p.click("[data-do=list]")
    assert total(p) == before + 1
    p.click("[data-do=review]")
    p.locator("[data-no]").first.click()
    p.wait_for_selector("[data-do=undo]")
    p.click("[data-do=undo]")
    p.wait_for_selector("[data-do=undo]", state="detached")
    p.click("[data-do=list]")
    assert total(p) == before + 1


def test_a_guard_sees_waiting_reports_but_cannot_decide(open_page):
    p = open_page("/guardavidas", 1440, 900)
    sign_in(p, "BP20")
    p.wait_for_selector(".r")
    p.click("[data-do=review]")
    assert p.locator(".r").count() > 0 and p.locator("[data-yes]").count() == 0


def test_filters_agree_with_the_list_and_the_map(open_page):
    p = open_page("/guardavidas", 1440, 900)
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    row = p.locator("[data-f=beach][data-v=Cocles]")
    n = int(row.locator("b").inner_text())
    row.click()
    assert total(p) == n
    assert p.locator("#map .n").all_inner_texts()[0].split()[-1] == str(n)
    p.locator("[data-spot='z:Cocles'] .n").click()
    p.wait_for_selector("[data-spot='12'] .n")
    at_12 = int(p.inner_text("[data-spot='12'] .n"))
    p.locator("[data-spot='12'] .n").click()
    assert total(p) == at_12


def test_dates_and_hours_narrow_everything_and_can_be_taken_off(open_page):
    p = open_page("/guardavidas", 1440, 900)
    ev = lambda i, at, prec="minute", **k: dict(id=i, kind="rescue", severity=None, occurred_at=at, time_precision=prec, station="12", beach="Cocles", helpers=["patrol"], equipment="no", people=1, quantity=1, cause="waves", note=None, status="counted", source="form", reported_by=None, **k)
    # 04:30Z on the 11th is 22:30 on the 10th in Costa Rica.
    events = [ev(1, "2026-03-10T18:00:00Z"), ev(2, "2026-03-11T04:30:00Z"), ev(3, "2026-03-11T15:00:00Z"), ev(4, "2026-03-15T18:00:00Z", "month"), ev(5, "2026-04-02T18:00:00Z", "day")]
    p.route("**/api/reports", lambda r: r.fulfill(json={"member": {"name": "Ana", "role": "core"}, "sample": False, "complete": True, "events": events}))
    p.reload()
    p.wait_for_selector(".r")
    assert total(p) == 5
    p.fill("#from", "2026-03-10")
    p.fill("#to", "2026-03-10")
    assert total(p) == 2 and "1 reporte sin fecha u hora exacta" in p.inner_text("#list")
    assert p.input_value("#preset") == "own"
    p.select_option("#h0", "22")
    p.select_option("#h1", "4")  # past midnight
    assert total(p) == 1
    p.click("[data-off=hours]")
    assert total(p) == 2 and p.input_value("#h0") == ""
    p.fill("#to", "2026-03-31")
    assert total(p) == 3
    p.fill("#from", "2026-03-01")
    assert total(p) == 4  # the whole month fits now
    p.select_option("#preset", "holy2026")
    assert p.input_value("#from") == "2026-03-29" and p.input_value("#to") == "2026-04-05" and total(p) == 1
    p.fill("#from", "2026-05-01")
    assert p.locator("#turned").is_visible()
    p.click("#filters-head [data-do=clear]")
    assert total(p) == 5 and p.input_value("#from") == ""


def test_the_finer_filters_work_together(open_page):
    p = open_page("/guardavidas", 390, 844)
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    p.click("[data-tab-to=filters]")
    p.click(".fold summary")
    p.click("[data-f=severity][data-v=serious]")
    row = p.locator("[data-f=weekday]").first
    n, day = int(row.locator("b").inner_text()), row.locator("span").inner_text()
    row.click()
    p.click("[data-tab-to=list]")
    assert total(p) == n and p.locator(".chip").count() == 2 and day in p.inner_text(".chips")
    p.locator(".chip").first.click()
    assert p.locator(".chip").count() == 1


def test_a_comment_is_shown_as_text(open_page):
    p = open_page("/reportar?p=12")
    rescue(p)
    p.click("[data-do=note]")
    p.fill("#note", "<img src=x onerror=alert(1)>" + "W" * 200)
    p.click("[data-do=send]")
    heading(p, "Gracias")
    g = open_page("/guardavidas", 390, 844)
    sign_in(g, "AP10")
    g.wait_for_selector(".r")
    g.click("[data-do=review]")
    assert g.locator(".r img").count() == 0 and "<img" in g.inner_text("#list")
    assert g.evaluate("document.querySelector('#list').scrollWidth <= document.querySelector('#list').clientWidth")


def test_the_map_offers_the_form_only_where_reports_work(open_page):
    p = open_page("/?p=12", 1440, 900)
    p.wait_for_selector(".report-call:not([hidden])")
    assert p.get_attribute(".report-call", "href") == "report.html?p=12"
    q = open_page("/?z=cocles", 1440, 900)
    q.route("**/api/status", lambda r: r.fulfill(status=503, body="{}"))
    q.reload()
    q.wait_for_selector(".report-call", state="attached")
    q.wait_for_function("() => localStorage.getItem('cg-reports-ready') === '0'")
    assert not q.locator(".report-call").is_visible()
