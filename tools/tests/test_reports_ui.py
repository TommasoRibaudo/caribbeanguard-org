"""The report form and the lifeguard map in a real browser, against the real
API and a Postgres in memory (tools/reports/dev.mjs). Core code AP10, guard BP20."""
import pathlib
import re
import socket
import subprocess
import time
import urllib.request
import zipfile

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
    p.route("**/api/reports?*", lambda r: r.fulfill(json={"member": {"name": "Ana", "role": "core"}, "sample": False, "complete": True, "events": events}))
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


def test_a_station_filter_narrows_the_map_too(open_page):
    p = open_page("/guardavidas", 1440, 900)
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    p.click(".fold summary")
    row = p.locator("[data-f=station]").first
    n = row.locator("b").inner_text()
    row.click()
    assert [x.split()[-1] for x in p.locator("#map .n").all_inner_texts()] == [n]


def test_a_guard_logs_a_patrol_and_can_take_it_back(open_page):
    p = open_page("/guardavidas", 390, 844)
    sign_in(p, "BP20")
    p.wait_for_selector(".r")
    p.click("[data-tab-to=patrols]")
    assert p.locator("[data-drop]").count() == 0  # somebody else's patrols
    p.click("#patrol .go")
    assert p.evaluate("document.activeElement.id") == "p-beach" and p.locator("#patrol .wrong").count() == 3
    p.select_option("#p-beach", "Manzanillo")
    p.fill("#p-day", "2026-02-03")
    p.fill("#p-from", "14:00")
    p.fill("#p-to", "08:00")
    p.fill("#p-guards", "3")
    p.click("#patrol .go")
    p.wait_for_selector("#p-to-e")
    p.fill("#p-to", "18:00")
    p.click("#patrol .go")
    p.wait_for_selector(".patrols .said")
    assert p.input_value("#p-beach") == "Manzanillo" and p.input_value("#p-from") == ""
    while p.locator("[data-drop]").count() == 0:
        p.click("[data-do=morePatrols]")
    assert "14:00 a 18:00, 3 guardavidas" in p.locator(".p:has([data-drop])").inner_text()
    p.click("[data-drop]")
    p.wait_for_selector("[data-do=unpatrol]")
    assert p.locator("[data-drop]").count() == 0
    p.click("[data-do=unpatrol]")
    p.wait_for_selector("[data-do=unpatrol]", state="detached")


def test_rates_follow_the_dates_and_wait_for_enough_hours(open_page):
    p = open_page("/guardavidas", 1440, 900)
    ev = lambda i, at, beach="Cocles", **k: dict(dict(id=i, kind="rescue", severity=None, occurred_at=at, time_precision="minute", station=None, beach=beach, helpers=["patrol"], equipment="no", people=1, quantity=1, cause="waves", note=None, status="counted", source="form", reported_by=None), **k)
    shift = lambda i, d, beach="Cocles": dict(id=i, started_at=f"2026-03-{d:02}T14:00:00Z", ended_at=f"2026-03-{d:02}T22:00:00Z", beach=beach, guards=1, reported_by=None, mine=False)
    data = {"member": {"name": "Ana", "role": "core"}, "sample": False, "complete": True, "events": [ev(1, "2026-03-02T15:00:00Z"), ev(2, "2026-03-03T15:00:00Z", kind="prevention"), ev(3, "2026-03-03T23:00:00Z"), ev(4, "2026-03-02T15:00:00Z", "Manzanillo")],
            "shifts": [shift(i, i) for i in range(1, 6)] + [shift(9, 2, "Manzanillo")]}
    p.route("**/api/reports?*", lambda r: r.fulfill(json=data))
    p.reload()
    p.wait_for_selector(".rates")
    assert p.locator(".rates li").all_inner_texts() == ["Cocles\n2 reportes en 40 h\n5", "Manzanillo\n8 h de patrulla. Hacen falta 20 para comparar."]
    p.click("[data-f=kind][data-v=rescue]")
    assert "1 reporte en 40 h" in p.inner_text(".rates")
    p.fill("#to", "2026-03-03")
    assert "1 reporte en 24 h\n4,2" in p.inner_text(".rates")


def test_the_core_team_corrects_and_downloads(open_page, tmp_path):
    p = open_page("/reportar?p=12")
    rescue(p)
    p.click("[data-do=note]")
    p.fill("#note", '=HYPERLINK("x") corregir')
    p.click("[data-do=code]")
    sign_in(p, "BP20")
    p.wait_for_selector("text=Beto Prueba")
    p.click("[data-do=send]")
    heading(p, "Reporte registrado")
    g = open_page("/guardavidas", 390, 844, accept_downloads=True)
    sign_in(g, "AP10")
    g.wait_for_selector(".r")
    g.click(".r:has-text('corregir')")
    g.click("[data-do=fix]")
    g.fill("#e-people", "0")
    g.click("#edit .go")
    g.wait_for_selector("#edit .wrong")
    g.fill("#e-people", "4")
    g.select_option("#e-beach", "19")
    g.click("#edit .go")
    g.wait_for_selector("#edit", state="detached")
    fixed = g.inner_text(".r:has-text('corregir')")
    assert "Estación 19, Playa Chiquita" in fixed and "4 personas" in fixed
    with g.expect_download() as d:
        g.click("[data-do=sheet]")
    text = zipfile.ZipFile(d.value.path()).read("xl/worksheets/sheet1.xml").decode()
    assert d.value.suggested_filename.endswith(".xlsx") and '=HYPERLINK(&quot;x&quot;) corregir</t>' in text and "<f>" not in text
    assert text.count("<row>") == total(g) + 1
    b = open_page("/guardavidas", 390, 844)
    sign_in(b, "BP20")
    b.locator(".r").first.click()
    assert b.locator("[data-do=fix]").count() == 0 and b.locator("[data-do=sheet]").count() == 0


def test_two_people_can_correct_the_same_report(open_page):
    r = open_page("/reportar?p=12")
    rescue(r)
    r.click("[data-do=note]")
    r.fill("#note", "dos personas corrigen")
    r.click("[data-do=code]")
    sign_in(r, "BP20")
    r.wait_for_selector("text=Beto Prueba")
    r.click("[data-do=send]")
    heading(r, "Reporte registrado")
    a, b = open_page("/guardavidas", 1440, 900), open_page("/guardavidas", 1440, 900)
    for p in (a, b):
        sign_in(p, "AP10")
        p.click(".r:has-text('dos personas')")
        p.click("[data-do=fix]")
    a.fill("#e-people", "7")
    b.select_option("#e-cause", "waves")
    for p in (a, b):
        p.click("#edit .go")
        p.wait_for_selector("#edit", state="detached")
    assert "7 personas" in b.inner_text(".r:has-text('dos personas')")


def test_a_typed_correction_survives_no_signal_and_filters(open_page):
    p = open_page("/guardavidas", 1440, 900)
    sign_in(p, "AP10")
    p.locator(".r").first.click()
    p.click("[data-do=fix]")
    p.fill("#e-people", "8")
    p.fill("#e-note", "a medias")
    p.context.set_offline(True)
    p.click("#edit .go")
    p.wait_for_selector(".said")
    assert p.input_value("#e-people") == "8" and p.input_value("#e-note") == "a medias"
    p.context.set_offline(False)
    p.fill("#e-occurred_at", "")
    p.click("#edit .go")
    p.wait_for_selector("#edit .wrong")
    assert p.input_value("#e-occurred_at") == "" and p.input_value("#e-people") == "8"
    p.click("[data-do=cancel]")
    assert "a medias" not in p.inner_text("#list")


def test_a_form_left_open_never_reports_as_the_next_person(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-do=code]")
    sign_in(p, "AP10")
    p.wait_for_selector("text=Ana Prueba")
    rescue(p)
    assert p.context.request.post(p.url.split("/reportar")[0] + "/api/session", data={"code": "BP20"}).ok  # another tab
    with p.expect_response(lambda r: r.url.endswith("/api/reports")) as sent:
        p.click("[data-do=send]")
    assert sent.value.json() == {"status": "pending", "member": None}


def test_back_does_not_bring_the_reports_back(browser, site):
    # The bundled test browser never keeps pages in memory. Chrome and Edge do.
    for name in ("chrome", "msedge"):
        try:
            b = browser.browser_type.launch(channel=name, ignore_default_args=["--disable-back-forward-cache"])
            break
        except Exception:
            continue
    else:
        pytest.skip("needs Chrome or Edge installed")
    p = b.new_context(service_workers="block").new_page()
    p.goto(site + "/guardavidas")
    p.evaluate("addEventListener('pageshow', e => { if (e.persisted) sessionStorage.kept = 1; })")
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    p.goto(site + "/reportar")
    p.click("[data-do=out]")
    p.wait_for_selector("[data-do=code]")
    p.go_back()
    p.wait_for_selector("#code")
    assert p.evaluate("sessionStorage.kept") == "1", "the page came from memory, so this test means something"
    assert p.locator(".r").count() == 0
    b.close()


def test_signing_out_waits_for_the_server(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-do=code]")
    sign_in(p, "BP20")
    p.wait_for_selector("text=Beto Prueba")
    p.route("**/api/session", lambda r: r.fulfill(status=500, body="{}") if r.request.method == "DELETE" else r.continue_())
    p.click("[data-do=out]")
    p.wait_for_selector(".who [role=alert], .wrong[role=alert]")
    assert "Beto Prueba" in p.inner_text("#main")
    p.unroute("**/api/session")
    p.click("[data-do=out]")
    p.wait_for_selector("[data-do=code]")
    p.goto(p.url.split("/reportar")[0] + "/guardavidas")
    assert p.wait_for_selector("#code")


def test_one_stuck_report_does_not_hold_the_others(open_page):
    p = open_page("/reportar?p=12")
    p.clock.install()
    stuck = []

    def answer(r):
        i = r.request.post_data_json["id"]
        stuck.append(i) if not stuck else None
        r.fulfill(status=500, body="{}") if i == stuck[0] or not p.evaluate("window.up") else r.continue_()
    p.route("**/api/reports", answer)
    rescue(p)
    p.click("[data-do=send]")
    heading(p, "Falta enviarlo")
    p.click("[data-do=again]")
    rescue(p)
    p.click("[data-do=send]")
    heading(p, "Falta enviarlo")
    p.evaluate("window.up = true")
    p.clock.run_for(31_000)  # nobody touches the phone
    heading(p, "Gracias")
    assert p.evaluate("JSON.parse(localStorage.getItem('cg-report-outbox')).map(r => r.id)") == stuck


def came_back(p):
    """What the browser tells a tab when somebody returns to it."""
    with p.expect_response(lambda r: "/api/session" in r.url):
        p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")


def test_a_report_on_screen_is_never_stored_under_another_name(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-do=code]")
    sign_in(p, "AP10")
    p.wait_for_selector("text=Ana Prueba")
    rescue(p)  # the last tap leaves an answer in focus
    other = p.context.new_page()
    other.goto(p.url)
    other.click("[data-do=out]")
    other.click("[data-do=code]")
    sign_in(other, "BP20")
    other.wait_for_selector("text=Beto Prueba")
    came_back(p)
    p.wait_for_selector("[data-do=code]")  # the form says nobody is signed in
    assert p.locator(".who b").count() == 0
    assert p.locator("input[name=cause]:checked").get_attribute("value") == "rip_current", "the answers stay"
    with p.expect_response(lambda r: r.url.endswith("/api/reports")) as sent:
        p.click("[data-do=send]")
    assert sent.value.json() == {"status": "pending", "member": None}
    heading(p, "Gracias")


def test_signing_out_in_one_tab_closes_the_map_in_the_other(open_page):
    a = open_page("/guardavidas", 1440, 900)
    sign_in(a, "AP10")
    a.wait_for_selector(".r")
    b = a.context.new_page()
    b.goto(a.url)
    b.wait_for_selector(".r")
    b.click("[data-do=out]")
    b.wait_for_selector("#code")
    a.wait_for_selector("#code")  # nobody had to come back to it
    assert a.locator(".r").count() == 0
    assert a.inner_text("#me") == ""


def test_a_session_ended_elsewhere_closes_the_map_on_return(open_page, site):
    p = open_page("/guardavidas", 1440, 900)
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    assert p.context.request.delete(site + "/api/session").ok  # no tab of this browser hears about it
    came_back(p)
    p.wait_for_selector("#code")
    assert p.locator(".r").count() == 0


def test_no_signal_on_return_keeps_the_map(open_page):
    p = open_page("/guardavidas", 1440, 900)
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    shown = p.locator(".r").count()
    p.route("**/api/session*", lambda r: r.abort())
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    p.wait_for_timeout(500)
    assert p.locator(".r").count() == shown


def sent_by_send(p):
    with p.expect_response(lambda r: r.url.endswith("/api/reports")) as sent:
        p.click("[data-do=send]")
    return sent.value.request.post_data_json, sent.value.json()


def test_a_reload_does_not_hand_an_open_report_to_the_next_person(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-do=code]")
    sign_in(p, "AP10")
    p.wait_for_selector("text=Ana Prueba")
    rescue(p)
    other = p.context.new_page()
    other.goto(p.url)
    other.click("[data-do=out]")
    other.click("[data-do=code]")
    sign_in(other, "BP20")
    other.wait_for_selector("text=Beto Prueba")
    p.reload()  # phones do this by themselves to a tab left in the background
    p.wait_for_selector("[data-do=code]")
    assert p.locator(".who b").count() == 0
    assert sent_by_send(p)[1] == {"status": "pending", "member": None}


def test_answers_only_a_lifeguard_gives_leave_with_the_lifeguard(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-do=code]")
    sign_in(p, "AP10")
    p.wait_for_selector("text=Ana Prueba")
    p.click("[data-kind=incident]")
    pick(p, cause="sting", helpers="patrol", equipment="no", severity="serious")
    other = p.context.new_page()
    other.goto(p.url)
    other.click("[data-do=out]")
    other.wait_for_selector("[data-do=code]")
    p.reload()
    p.wait_for_selector("[data-do=code]")
    pick(p, helpers="passerby")
    body, answer = sent_by_send(p)
    assert (body["helpers"], body["severity"], answer["status"]) == (["passerby"], None, "pending")


def test_a_form_forgetting_its_name_does_not_restart_a_signed_in_map(open_page):
    g = open_page("/guardavidas", 390, 844)
    sign_in(g, "AP10")
    g.wait_for_selector(".r")
    g.click("[data-tab-to=patrols]")
    g.fill("#p-guards", "7")
    g.evaluate("window.same = 1")
    form = g.context.new_page()
    form.goto(g.url.split("/guardavidas")[0] + "/reportar")
    with g.expect_response(lambda r: "/api/session" in r.url):  # the map asks the server, which still knows Ana
        form.evaluate("localStorage.removeItem('cg-report-guard')")
    g.wait_for_timeout(300)
    assert (g.evaluate("window.same"), g.input_value("#p-guards")) == (1, "7")


def test_signing_out_while_the_map_is_still_loading_closes_it(open_page):
    b = open_page("/guardavidas", 1440, 900)
    sign_in(b, "AP10")
    b.wait_for_selector(".r")
    a, held = b.context.new_page(), []

    def first_one_waits(route):  # answered by the server, not yet read by the page
        if held:
            return route.continue_()
        held.append(route)
        held.append(route.fetch())
    a.route("**/api/reports?*", first_one_waits)
    a.goto(b.url)
    for _ in range(50):
        if len(held) == 2:
            break
        a.wait_for_timeout(100)
    b.click("[data-do=out]")
    b.wait_for_selector("#code")
    held[0].fulfill(response=held[1])
    a.wait_for_selector("#code")
    assert a.locator(".r").count() == 0


def next_person_signs_in(p):
    other = p.context.new_page()
    other.goto(p.url)
    other.click("[data-do=out]")
    other.click("[data-do=code]")
    sign_in(other, "BP20")
    other.wait_for_selector("text=Beto Prueba")


def test_a_report_picked_up_again_keeps_its_own_lifeguard(open_page, site):
    p = open_page("/reportar?p=1")
    p.click("[data-do=code]")
    sign_in(p, "AP10")
    p.wait_for_selector("text=Ana Prueba")
    p.click("[data-kind=incident]")
    pick(p, cause="sting", helpers="patrol", equipment="no", severity="serious")
    p.goto(site + "/reportar?p=12")  # another sign: the unfinished report is offered back
    next_person_signs_in(p)
    p.reload()
    p.wait_for_selector("text=Beto Prueba")
    p.click("[data-do=resume]")
    p.wait_for_selector("[data-do=code]")  # Ana's report is not Beto's
    assert p.locator(".who b").count() == 0
    pick(p, helpers="passerby")
    body, answer = sent_by_send(p)
    assert (body["helpers"], body["severity"], answer) == (["passerby"], None, {"status": "pending", "member": None})


def test_answers_left_behind_a_step_are_not_given_to_the_next_person(open_page):
    p = open_page("/reportar?p=12")
    p.click("[data-do=code]")
    sign_in(p, "AP10")
    p.wait_for_selector("text=Ana Prueba")
    rescue(p)
    p.go_back()
    heading(p, "¿Qué pasó?")
    next_person_signs_in(p)
    came_back(p)
    p.wait_for_selector("[data-do=code]")
    assert p.locator(".who b").count() == 0
    p.click("[data-kind=rescue]")
    assert sent_by_send(p)[1] == {"status": "pending", "member": None}


def test_a_map_that_cannot_ask_closes_when_another_tab_signs_out(open_page):
    a = open_page("/guardavidas", 1440, 900)
    sign_in(a, "AP10")
    a.wait_for_selector(".r")
    b = a.context.new_page()
    b.goto(a.url)
    b.wait_for_selector(".r")
    a.route("**/api/session*", lambda r: r.abort())  # no signal on this tab at that moment
    b.click("[data-do=out]")
    b.wait_for_selector("#code")
    a.wait_for_selector("#code")
    assert a.locator(".r").count() == 0


def test_a_waiting_report_stays_with_whoever_wrote_it(open_page):
    p = open_page("/reportar?p=12")
    rescue(p)
    p.context.set_offline(True)
    p.click("[data-do=send]")
    heading(p, "Falta enviarlo")
    p.route("**/api/reports", lambda r: r.abort())
    p.context.set_offline(False)
    p.click("[data-do=again]")
    p.click("[data-do=code]")
    sign_in(p, "BP20")
    p.wait_for_selector("text=Beto Prueba")
    p.unroute("**/api/reports")
    with p.expect_response(lambda r: r.url.endswith("/api/reports")) as sent:
        p.click("[data-do=flush]")
    assert sent.value.json()["status"] == "pending"


def test_after_signing_out_no_report_is_left_on_the_phone(browser, site):
    c = browser.new_context(viewport={"width": 390, "height": 844})  # with the offline worker on
    p = c.new_page()
    p.goto(site + "/guardavidas")
    p.evaluate("navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)")
    p.reload()
    p.wait_for_function("navigator.serviceWorker.controller")
    sign_in(p, "AP10")
    p.wait_for_selector(".r")
    p.reload()
    p.wait_for_selector(".r")
    p.click("[data-do=out]")
    p.wait_for_selector("#code")
    p.reload()
    p.wait_for_selector("#code")
    assert p.evaluate("""async () => { for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.includes('/api/')) return r.url; }""") is None
    c.close()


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
