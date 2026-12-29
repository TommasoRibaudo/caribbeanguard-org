/* The lifeguard map: every report, on the coast, sorted by where, when and why.
   Filters and charts are the same thing: each row shows how many reports it
   holds and pressing it narrows everything else. Counts only, never a rate or a
   heat map: without patrol hours, more reports does not mean more danger. */
(function () {
  "use strict";
  const { esc, api, place, when, metres } = CGReport, V = CGVocab, C = CGCalendar, S = CGStations;
  const T = {
    es: { title: "Mapa de guardavidas", enterT: "Entra con tu código", code: "Código de guardavidas", eg: "Tus iniciales y tu número", go: "Entrar", bad: "Ese código no existe. Revísalo.", many: "Demasiados intentos. Prueba más tarde o pide ayuda al equipo central.", net: "Sin señal. Inténtalo otra vez.", off: "Los reportes todavía no están activos en este sitio.", out: "Salir", loading: "Abriendo los reportes",
      list: "Reportes", filters: "Filtros", review: "Por revisar", clear: "Quitar filtros", kind: "Evento", month: "Mes", year: "Año", hour: "Parte del día", season: "Fecha especial", beach: "Playa", cause: "Causa", helper: "Quién ayudó", equipment: "Equipo de la estación", moreF: "Más filtros", weekday: "Día de la semana", station: "Estación", severity: "Gravedad", size: "Personas", origin: "Cómo llegó", comment: "Comentario", people3: ["1 persona", "2 o 3 personas", "4 personas o más"], origins: ["Con código de guardavidas", "Sin código", "De un archivo"], comments: ["Con comentario", "Sin comentario"],
      period: "Fechas", all4: "Todo el tiempo", last: n => `Últimos ${n} días`, thisYear: "Este año", holy: y => `Semana Santa ${y}`, end: y => `Fin de año ${y}`, own: "Otras fechas", from: "Desde", to: "Hasta", clockF: "De", clockT: "A", clock: "Horas", any: "Todas", turned: "La fecha final va antes que la inicial.", drop: x => `Quitar ${x}`, range: (a, b) => a && b ? `${a} a ${b}` : a ? `Desde ${a}` : `Hasta ${b}`, left: n => n === 1 ? "1 reporte sin fecha u hora exacta queda fuera." : `${n} reportes sin fecha u hora exacta quedan fuera.`,
      n: n => n === 1 ? "1 reporte" : `${n} reportes`, ppl: n => n === 1 ? "1 persona" : `${n} personas`, sample: "Son datos de ejemplo, no reportes reales.", fine: "Más reportes no quiere decir más peligro. Falta sumar las horas de patrulla de cada playa.", cut: "Solo se muestran los 10 000 reportes más recientes.",
      none: "Ningún reporte coincide con estos filtros.", noneYet: "Todavía no hay reportes.", more: "Ver más", used: "Usaron el equipo de la estación", helped: "Ayudó", by: "Reportó", layers: "Capas", rips: "Corrientes de resaca", doors: "Accesos a la playa", plans: "Estaciones propuestas", plan: "Propuesta", nowhere: "Lugar sin registrar", copy: "Copiar", copied: "Copiado", door: m => `Acceso más cercano a unos ${m} m`, all: "Ver toda la costa",
      yes: "Confirmar", no: "Descartar", did: { count: "Reporte confirmado", discard: "Reporte descartado" }, undo: "Deshacer", reviewAll: "Son de toda la costa. Los filtros no cambian esta lista.", reviewNone: "No hay reportes por revisar.", fail: "No se guardó. Inténtalo otra vez.", tally: n => `${n} veces` },
    en: { title: "Lifeguard map", enterT: "Enter with your code", code: "Lifeguard code", eg: "Your initials and number", go: "Enter", bad: "That code does not exist. Check it.", many: "Too many tries. Try later or ask the core team for help.", net: "No signal. Try again.", off: "Reports are not active on this site yet.", out: "Sign out", loading: "Opening the reports",
      list: "Reports", filters: "Filters", review: "To review", clear: "Clear filters", kind: "Event", month: "Month", year: "Year", hour: "Part of the day", season: "Special dates", beach: "Beach", cause: "Cause", helper: "Who helped", equipment: "Station equipment", moreF: "More filters", weekday: "Day of the week", station: "Station", severity: "Severity", size: "People", origin: "How it arrived", comment: "Comment", people3: ["1 person", "2 or 3 people", "4 people or more"], origins: ["With a lifeguard code", "Without a code", "From a file"], comments: ["With a comment", "Without a comment"],
      period: "Dates", all4: "All time", last: n => `Last ${n} days`, thisYear: "This year", holy: y => `Holy Week ${y}`, end: y => `Year end ${y}`, own: "Other dates", from: "From", to: "To", clockF: "From", clockT: "To", clock: "Hours", any: "Any", turned: "The end date is before the start date.", drop: x => `Remove ${x}`, range: (a, b) => a && b ? `${a} to ${b}` : a ? `From ${a}` : `Until ${b}`, left: n => n === 1 ? "1 report without an exact date or time is left out." : `${n} reports without an exact date or time are left out.`,
      n: n => n === 1 ? "1 report" : `${n} reports`, ppl: n => n === 1 ? "1 person" : `${n} people`, sample: "This is sample data, not real reports.", fine: "More reports does not mean more danger. Patrol hours for each beach are still missing.", cut: "Only the 10,000 most recent reports are shown.",
      none: "No report matches these filters.", noneYet: "There are no reports yet.", more: "Show more", used: "Station equipment used", helped: "Helped by", by: "Reported by", layers: "Layers", rips: "Rip currents", doors: "Beach accesses", plans: "Proposed stations", plan: "Proposed", nowhere: "Place not recorded", copy: "Copy", copied: "Copied", door: m => `Nearest access about ${m} m away`, all: "See the whole coast",
      yes: "Confirm", no: "Discard", did: { count: "Report confirmed", discard: "Report discarded" }, undo: "Undo", reviewAll: "From the whole coast. Filters do not change this list.", reviewNone: "Nothing to review.", fail: "It was not saved. Try again.", tally: n => `${n} times` }
  };
  const $ = id => document.getElementById(id), sum = l => l.reduce((a, e) => a + e.quantity, 0);
  let lang = CGReport.lang(), t = T[lang], me = null, all = [], info = {}, said = null, shown = 60, open = null, tab = "list", reviewing = false, moreOpen = false, codeError = "", codeText = "";
  const names = l => l.map(x => ({ key: x.key, text: () => x[lang] }));
  const monthName = m => new Date(Date.UTC(2026, m - 1, 15)).toLocaleDateString(lang === "en" ? "en-US" : "es-CR", { month: "long", timeZone: "UTC" });
  const three = k => t[k].map((x, i) => ({ key: String(i), text: () => x }));
  /* where(e) is the list of values a report has for that question. */
  const FACETS = [
    { id: "kind", rows: () => names(V.lists.kind), of: e => [e.kind] },
    { id: "beach", rows: () => names(V.lists.beach), of: e => [e.beach] },
    { id: "cause", rows: () => names(V.lists.cause), of: e => [e.cause], sort: true },
    { id: "month", rows: () => Array.from({ length: 12 }, (_, i) => ({ key: String(i + 1).padStart(2, "0"), text: () => monthName(i + 1) })), of: e => [e.month.slice(5)] },
    { id: "hour", rows: () => names(C.hours), of: e => e.time_precision === "minute" ? [e.hour] : [] },
    { id: "season", rows: () => names(C.seasons), of: e => e.time_precision === "month" ? [] : [e.season] },
    { id: "weekday", more: true, rows: () => names(C.weekdays), of: e => e.time_precision === "month" ? [] : [C.weekday(e.occurred_at)] },
    { id: "station", more: true, rows: () => S.rows.map(r => ({ key: r.n, text: () => place(r.n, r.beach, lang) })), of: e => [e.station], sort: true },
    { id: "severity", more: true, rows: () => names(V.lists.severity), of: e => [e.severity] },
    { id: "size", more: true, rows: () => three("people3"), of: e => e.people ? [e.people > 3 ? "2" : e.people > 1 ? "1" : "0"] : [] },
    { id: "origin", more: true, rows: () => three("origins"), of: e => [e.reported_by ? "0" : ["form", "sample"].includes(e.source) ? "1" : "2"] },
    { id: "comment", more: true, rows: () => three("comments"), of: e => [e.note ? "0" : "1"] },
    { id: "year", more: true, rows: () => [...new Set(all.map(e => e.month.slice(0, 4)))].sort().map(y => ({ key: y, text: () => y })), of: e => [e.month.slice(0, 4)] },
    { id: "helper", more: true, rows: () => names(V.lists.helper), of: e => e.helpers },
    { id: "equipment", more: true, rows: () => names(V.lists.equipment), of: e => [e.equipment] }
  ];
  const picked = Object.fromEntries(FACETS.map(f => [f.id, new Set()]));
  let station = null; // a station number, "b:<beach>" for reports with no station, or "z:<beach>" for all of a beach
  const spotOf = e => e.station || "b:" + e.beach;
  /* Dates are local days, both ends included. Hours run from `h0` up to `h1`, past midnight if h1 is smaller. */
  const time = { preset: "all", from: "", to: "", h0: "", h1: "" };
  const hourOn = () => time.h0 !== "" || time.h1 !== "";
  const dated = e => (!time.from || e.first >= time.from) && (!time.to || e.last <= time.to);
  function clocked(e) {
    if (!hourOn()) return true;
    if (e.time_precision !== "minute") return false;
    const a = +(time.h0 || 0), b = +(time.h1 || 24), h = C.clock(e.occurred_at);
    return a < b ? h >= a && h < b : a === b || h >= a || h < b;
  }
  // Touches the chosen time but does not say exactly when: left out, and the list says so.
  const vague = e => (e.time_precision === "month" && !dated(e) && (!time.from || e.last >= time.from) && (!time.to || e.first <= time.to)) || (hourOn() && e.time_precision !== "minute" && dated(e));
  function presets() {
    const today = C.day(Date.now()), y = +today.slice(0, 4), days = n => [C.addDays(today, 1 - n), today], out = [["all", t.all4, ["", ""]]];
    for (const n of [7, 30, 90]) out.push(["d" + n, t.last(n), days(n)]);
    out.push(["year", t.thisYear, [y + "-01-01", today]]);
    const first = Math.min(y, ...all.map(e => +e.first.slice(0, 4)));
    for (let k = y; k >= Math.max(first - 1, y - 12); k--) {
      const holy = C.holyWeek(k), end = [k + "-12-24", (k + 1) + "-01-02"];
      for (const [id, text, r] of [["end" + k, t.end(k), end], ["holy" + k, t.holy(k), holy]]) if (r[0] <= today && all.some(e => e.last >= r[0] && e.first <= r[1])) out.push([id, text, r]);
    }
    return [...out, ["own", t.own, null]];
  }
  const fits = (e, skip) => dated(e) && clocked(e) && where(e, skip);
  const where = (e, skip) => (skip === "station" || !station || spotOf(e) === station || "z:" + e.beach === station) && FACETS.every(f => f.id === skip || !picked[f.id].size || f.of(e).some(v => picked[f.id].has(v)));
  // Reports waiting for review are listed apart and never enter a total.
  const filtered = skip => all.filter(e => e.status === "counted" && fits(e, skip));
  const anyFilter = () => station || time.from || time.to || hourOn() || FACETS.some(f => picked[f.id].size);

  /* ---- map ---- */
  const COAST = L.latLngBounds([[9.6320, -82.7660], [9.6600, -82.6560]]);
  // Room at both ends for a beach label, which carries its name on a wide map.
  const wholeCoast = () => { const x = map.getSize().x > 620 ? 72 : 32; map.fitBounds(COAST, { animate: false, paddingTopLeft: [x, 40], paddingBottomRight: [x, 16] }); };
  let map, marks, extra = {}, access = [];
  function openMap() {
    map = L.map("map", { zoomControl: false, zoomSnap: .25, minZoom: 10, maxZoom: 18, maxBounds: [[9.0570, -83.1617], [10.2448, -82.2869]] });
    L.tileLayer("tiles/{z}/{x}/{y}.jpg", { minZoom: 10, maxNativeZoom: 17, maxZoom: 18, bounds: [[9.0570, -83.1617], [10.2448, -82.2869]], keepBuffer: 3 }).addTo(map);
    map.attributionControl.setPrefix("").addAttribution('Caribbean Guard, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>');
    L.control.zoom({ position: "topleft" }).addTo(map); // the coast runs from top left to bottom right, see .leaflet-top.leaflet-left
    L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
    wholeCoast();
    marks = L.layerGroup().addTo(map); near();
    map.on("zoomend", () => { drawMarks(); near(); });
    new ResizeObserver(() => map.invalidateSize({ pan: false })).observe($("mapbox"));
    const json = f => fetch(f).then(r => r.ok ? r.json() : null).catch(() => null);
    json("data/full-map-geographic.geojson").then(g => {
      if (!g) return;
      const lines = g.features.filter(f => f.properties.kind === "rip_current");
      extra.rips = L.layerGroup([L.geoJSON(lines, { interactive: false, className: "rip", style: { color: "#fff", weight: 5, opacity: .55 } }), L.geoJSON(lines, { interactive: false, className: "rip", style: { color: "#E5483B", weight: 2.5, dashArray: "7 5" } })]).addTo(map); drawLayers();
    });
    json("data/access-points.json").then(a => {
      if (!a) return;
      access = a.entries.map(x => ({ at: [x.point[1], x.point[0]], name: x.name }));
      extra.doors = L.layerGroup(access.map(x => L.marker(x.at, { keyboard: false, interactive: false, icon: L.divIcon({ className: "", iconSize: [0, 0], html: '<span class="door"></span>' }) }))); drawLayers();
      if (station) drawList();
    });
    extra.plans = L.layerGroup(S.rows.filter(r => r.status === "proposed").map(r => L.marker(r.ll, { icon: L.divIcon({ className: "", iconSize: [0, 0], html: '<span class="zero plan"></span>' }) }).bindTooltip(() => `${place(r.n, r.beach, lang)}. ${t.plan}`, { className: "tip" })));
    drawLayers();
  }
  // From far away the rip arrows are noise under the beach counts.
  const near = () => $("mapbox").classList.toggle("far", map.getZoom() < 14);
  function drawLayers() {
    const was = $("layers").querySelector("details")?.open;
    $("layers").innerHTML = `<details${was ? " open" : ""}><summary>${t.layers}</summary>${["rips", "doors", "plans"].filter(k => extra[k]).map(k => `<label><input type="checkbox" data-layer="${k}"${map.hasLayer(extra[k]) ? " checked" : ""}>${t[k]}</label>`).join("")}</details>`;
  }
  function drawMarks() {
    if (!marks) return;
    const focus = document.activeElement?.closest?.(".leaflet-marker-icon")?.dataset.spot;
    marks.clearLayers();
    const far = map.getZoom() < 14, count = new Map();
    for (const e of filtered("station")) { if (!e.beach) continue; const k = far ? "z:" + e.beach : spotOf(e); count.set(k, (count.get(k) || 0) + e.quantity); }
    const add = (key, at, html, name, press) => {
      const m = L.marker(at, { icon: L.divIcon({ className: station && key === station ? "on" : "", iconSize: [0, 0], html }), keyboard: true, title: "", riseOnHover: true, zIndexOffset: html.includes('"n"') ? 1000 : 0 }).on("click", press).on("keypress", ev => { if (ev.originalEvent.key === "Enter") press(); }).addTo(marks);
      const el = m.getElement(); el.setAttribute("role", "button"); el.setAttribute("aria-label", name); el.dataset.spot = key;
      if (!html.includes("small")) m.bindTooltip(name, { className: "tip", direction: "bottom", offset: [0, 6] });
      if (key === focus) el.focus({ preventScroll: true });
    };
    if (far) for (const b of V.lists.beach) { const n = count.get("z:" + b.key); if (n) add("z:" + b.key, b.at, `<span class="n">${map.getSize().x > 620 ? `<small>${b[lang]}</small>` : ""}${n}</span>`, `${b[lang]}, ${t.n(n)}`, () => pickSpot("z:" + b.key)); }
    if (far) { // two labels that touch: the second keeps its number and drops its name
      let last = null;
      for (const el of [...document.querySelectorAll("#map .n")].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)) {
        let r = el.getBoundingClientRect();
        if (last && r.left < last.right + 6 && r.top < last.bottom && last.top < r.bottom) { el.querySelector("small")?.remove(); r = el.getBoundingClientRect(); }
        last = r;
      }
    } else {
      for (const r of S.rows) if (S.isPublic(r) || count.has(r.n)) { const n = count.get(r.n), name = place(r.n, r.beach, lang); add(r.n, r.ll, n ? `<span class="n">${n}</span>` : '<span class="zero"></span>', n ? `${name}, ${t.n(n)}` : name, () => pickSpot(r.n)); }
      for (const b of V.lists.beach) { const n = count.get("b:" + b.key); if (n) add("b:" + b.key, b.at, `<span class="n"><small>${b[lang]}</small>${n}</span>`, `${b[lang]}, ${t.n(n)}`, () => pickSpot("b:" + b.key)); }
    }
  }
  const atSpot = k => /^[bz]:/.test(k) ? V.get("beach", k.slice(2))?.at : S.resolve(k)?.ll;
  function pickSpot(k) { station = station === k ? null : k; open = null; shown = 60; reviewing = false; tab = "list"; draw(); $("list").scrollTop = 0; if (!station) return;
    if (!k.startsWith("z:")) return map.setView(atSpot(k), Math.max(map.getZoom(), 15.5), { animate: false });
    const box = L.latLngBounds([atSpot(k), ...S.rows.filter(r => r.beach === k.slice(2) && S.isPublic(r)).map(r => r.ll)]);
    map.setView(box.getCenter(), Math.min(15.5, Math.max(14.75, map.getBoundsZoom(box, false, L.point(80, 90)))), { animate: false });
  }

  /* ---- side panels ---- */
  function facet(f) {
    const base = filtered(f.id), n = new Map();
    for (const e of base) for (const v of f.of(e)) n.set(v, (n.get(v) || 0) + e.quantity);
    let rows = f.rows().map(r => ({ ...r, n: n.get(r.key) || 0 }));
    // A word that left the list still shows under its key, so the rows always add up.
    for (const [key, x] of n) if (key && !rows.some(r => r.key === key)) rows.push({ key, n: x, text: () => key });
    rows = rows.filter(r => r.n || picked[f.id].has(r.key));
    if (f.sort) rows.sort((a, b) => b.n - a.n);
    const top = Math.max(1, ...rows.map(r => r.n));
    return rows.length ? `<h3 id="h-${f.id}">${t[f.id]}</h3><div role="group" aria-labelledby="h-${f.id}">${rows.map(r => `<button type="button" class="f" style="--n:${(r.n / top).toFixed(3)}" data-f="${f.id}" data-v="${esc(r.key)}" aria-pressed="${picked[f.id].has(r.key)}"><span>${esc(r.text())}</span><b>${r.n}</b></button>`).join("")}</div>` : "";
  }
  // Drawn only when it must change, so a half typed date is never wiped.
  function drawPeriod() {
    const o = (v, x, on) => `<option value="${v}"${on ? " selected" : ""}>${x}</option>`, hour = (id, label, from, to) => `<label><span class="name">${label}</span><select class="field" id="${id}">${o("", t.any, time[id] === "")}${Array.from({ length: to - from + 1 }, (_, i) => o(i + from, `${i + from}:00`, time[id] === String(i + from))).join("")}</select></label>`;
    const day = (id, label) => `<label><span class="name">${label}</span><input class="field" type="date" id="${id}" value="${time[id]}" max="${C.day(Date.now())}"></label>`;
    $("period").innerHTML = `<h3 id="h-period">${t.period}</h3><div class="period" role="group" aria-labelledby="h-period"><select class="field wide" id="preset" aria-label="${t.period}">${presets().map(([k, x]) => o(k, x, time.preset === k)).join("")}</select>${day("from", t.from)}${day("to", t.to)}<p class="wrong wide" id="turned" role="alert" hidden>${t.turned}</p></div>
      <h3 id="h-clock">${t.clock}</h3><div class="period" role="group" aria-labelledby="h-clock">${hour("h0", t.clockF, 0, 23)}${hour("h1", t.clockT, 1, 24)}</div>`;
    turned();
  }
  const turned = () => { $("turned").hidden = !(time.from && time.to && time.from > time.to); };
  function setTime(id, value) {
    if (id === "preset") { const p = presets().find(p => p[0] === value); time.preset = value; if (p[2]) [time.from, time.to] = p[2]; for (const k of ["from", "to"]) $(k).value = time[k]; if (!p[2]) $("from").focus(); }
    else if (id === "from" || id === "to") { if (value && value < "2000") return; time[id] = value; time.preset = time.from || time.to ? "own" : "all"; $("preset").value = time.preset; }
    else time[id] = value;
    turned(); open = null; shown = 60; reviewing = false; draw();
  }
  /* What is on, each with its own way off. */
  function chips() {
    const day = s => s && when(C.fromField(s), lang, "day"), h = x => `${x}:00`, list = [];
    if (time.from || time.to) list.push(["dates", time.preset === "own" ? t.range(day(time.from), day(time.to)) : presets().find(p => p[0] === time.preset)?.[1]]);
    if (hourOn()) list.push(["hours", t.range(time.h0 && h(time.h0), time.h1 && h(time.h1))]);
    for (const f of FACETS) for (const k of picked[f.id]) list.push([f.id, f.rows().find(r => r.key === k)?.text() ?? k, k]);
    return list.length ? `<div class="chips">${list.map(([f, x, k]) => `<button type="button" class="chip" data-off="${f}" data-k="${esc(k ?? "")}" aria-label="${esc(t.drop(x))}">${esc(x)}<span aria-hidden="true">×</span></button>`).join("")}<button type="button" class="link" data-do="clear">${t.clear}</button></div>` : "";
  }
  function drawFilters() {
    const y = $("filters").scrollTop;
    $("filters-head").innerHTML = `<div class="head"><h2>${t.filters}</h2>${anyFilter() ? `<button type="button" class="link" data-do="clear">${t.clear}</button>` : ""}</div>`;
    $("facets").innerHTML = `${FACETS.filter(f => !f.more).map(facet).join("")}<details class="fold"${moreOpen ? " open" : ""}><summary>${t.moreF}</summary>${FACETS.filter(f => f.more).map(facet).join("")}</details><p class="fine">${t.fine}</p>`;
    $("filters").scrollTop = y;
  }
  function row(e) {
    const who = e.helpers.filter(h => h !== "unknown").map(h => V.label("helper", h, lang).toLowerCase()).join(", ");
    const what = [e.cause !== "unknown" && V.label("cause", e.cause, lang), e.severity && V.label("severity", e.severity, lang).toLowerCase(), e.people && t.ppl(e.people)].filter(Boolean).join(", ");
    const facts = [what, who && `${t.helped}: ${who}`, e.equipment === "yes" && t.used].filter(Boolean).map(x => x + ".").join(" ");
    return `<button type="button" class="r" data-r="${e.id}" aria-current="${open === e.id}"><span class="a"><b>${V.label("kind", e.kind, lang)}</b><span>${esc(when(e.occurred_at, lang, e.time_precision))}</span></span>
      <p>${esc(e.beach ? place(e.station, e.beach, lang) : t.nowhere)}${e.quantity > 1 ? `, ${t.tally(e.quantity)}` : ""}</p><p>${esc(facts)}</p>${e.note ? `<p class="note${reviewing || open === e.id ? "" : " short"}">${esc(e.note)}</p>` : ""}${open === e.id && e.reported_by ? `<p>${t.by}: ${esc(e.reported_by)}</p>` : ""}</button>`;
  }
  function spotCard() {
    if (!station) return "";
    const at = atSpot(station), near = access.map(a => metres(at, a.at)).sort((a, b) => a - b)[0], beach = /^[bz]:/.test(station);
    return `<div class="spot"><div class="head"><h2>${esc(beach ? place(null, station.slice(2), lang) : place(station, S.resolve(station).beach, lang))}</h2></div>${beach ? "" : `<p>${at[0].toFixed(5)}, ${at[1].toFixed(5)} <button type="button" class="link" data-do="copy" data-text="${at.join(", ")}">${t.copy}</button></p>${near < 1500 ? `<p>${t.door(Math.max(10, Math.round(near / 10) * 10))}</p>` : ""}`}<button type="button" class="link" data-do="coast">${t.all}</button></div>`;
  }
  function drawList() {
    const core = me.role === "core", waiting = all.filter(e => e.status === "pending"), rows = reviewing ? waiting : filtered(), out = time.from || time.to || hourOn() ? sum(all.filter(e => e.status === "counted" && vague(e) && where(e))) : 0, y = $("list").scrollTop;
    const head = reviewing ? `<div class="head"><h2>${t.review}</h2><button type="button" class="link" data-do="list">${t.list}</button></div>`
      : `<div class="head"><h2>${t.n(sum(rows))}</h2>${waiting.length ? `<button type="button" class="link" data-do="review">${t.review} (${waiting.length})</button>` : ""}</div>${chips()}`;
    $("list").innerHTML = `${said ? `<div class="said" role="status"><span>${said.text}</span>${said.id ? `<button type="button" class="link" data-do="undo">${t.undo}</button>` : ""}</div>` : ""}${head}
      ${info.sample ? `<p class="quiet">${t.sample}</p>` : ""}${info.complete === false ? `<p class="quiet">${t.cut}</p>` : ""}${reviewing ? `<p class="quiet">${t.reviewAll}</p>` : (out ? `<p class="quiet">${t.left(out)}</p>` : "") + spotCard()}
      ${rows.slice(0, shown).map(e => row(e) + (reviewing && core ? `<div class="act"><button type="button" class="go" data-yes="${e.id}">${t.yes}</button><button type="button" class="no" data-no="${e.id}">${t.no}</button></div>` : "")).join("") || `<p class="empty">${reviewing ? t.reviewNone : all.length ? t.none : t.noneYet}</p>`}
      ${rows.length > shown ? `<button type="button" class="link" data-do="more">${t.more}</button>` : ""}`;
    $("list").scrollTop = y;
    $("tabs").innerHTML = [["list", t.list], ["filters", t.filters]].map(([k, x]) => `<button type="button" data-tab-to="${k}" aria-pressed="${tab === k}">${x}</button>`).join("");
    document.querySelector(".guard").dataset.tab = tab;
  }
  function draw() { drawFilters(); drawList(); drawMarks(); }

  /* ---- signing in ---- */
  function chrome() {
    t = T[lang]; document.documentElement.lang = lang; $("title").textContent = t.title; document.title = t.title + " · Caribbean Guard";
    document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    $("me").innerHTML = me ? `<span class="nm">${esc(me.name)}</span> <button type="button" class="link" data-do="out">${t.out}</button>` : "";
    $("enter").hidden = !!me; $("work").hidden = !me;
  }
  function door(message) {
    chrome();
    $("enter").innerHTML = message ? `<p role="status">${message}</p>` : `<h1>${t.enterT}</h1><form id="code-form" novalidate><div><label class="name" for="code">${t.code}</label><input class="field code" id="code" value="${esc(codeText)}" placeholder="${t.eg}" maxlength="12" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go"${codeError ? ' aria-invalid="true" aria-describedby="code-error"' : ""}>${codeError ? `<p class="wrong" id="code-error" role="alert">${codeError}</p>` : ""}</div><button class="go">${t.go}</button></form>`;
  }
  async function load() {
    door(t.loading);
    let r; try { r = await api("GET", "reports"); } catch { r = { status: 0 }; }
    if (r.status !== 200) { me = null; codeError = r.status === 0 ? t.net : ""; return door(r.status === 503 || r.status === 404 ? t.off : ""); }
    me = r.body.member; info = r.body;
    all = r.body.events.map(e => ({ ...e, month: C.month(e.occurred_at), hour: C.hour(e.occurred_at), season: C.season(e.occurred_at), first: C.span(e.occurred_at, e.time_precision)[0], last: C.span(e.occurred_at, e.time_precision)[1] }));
    chrome(); if (!map) openMap(); else map.invalidateSize(); drawPeriod(); draw();
  }
  async function review(id, action, undoing) {
    const e = all.find(x => x.id === id) || said?.event; let r;
    try { r = await api("PATCH", "reports", { id, action }); } catch { r = { status: 0 }; }
    if (r.status !== 200) { said = { text: t.fail }; return drawList(); }
    all = all.filter(x => x.id !== id);
    if (action !== "discard") { all.push({ ...e, status: action === "count" ? "counted" : "pending" }); all.sort((a, b) => b.occurred_at < a.occurred_at ? -1 : 1); }
    said = undoing ? null : { text: t.did[action], id, event: e }; draw();
  }

  const acts = {
    clear() { FACETS.forEach(f => picked[f.id].clear()); Object.assign(time, { preset: "all", from: "", to: "", h0: "", h1: "" }); drawPeriod(); station = null; open = null; draw(); }, coast() { station = null; draw(); wholeCoast(); },
    review() { reviewing = true; said = null; shown = 60; $("list").scrollTop = 0; drawList(); }, list() { reviewing = false; said = null; drawList(); }, more() { shown += 60; drawList(); },
    undo() { review(said.id, "reopen", true); }, async out() { try { await api("DELETE", "session"); } catch { return; } CGReport.put("cg-report-guard", null); location.reload(); },
    copy(b) { navigator.clipboard?.writeText(b.dataset.text).then(() => { b.textContent = t.copied; }).catch(() => {}); }
  };
  document.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.lang) { lang = d.lang; CGReport.setLang(lang); codeError = ""; chrome(); if (me) { said = null; drawPeriod(); draw(); drawLayers(); } else door(); return; }
    if (d.off) {
      if (d.off === "dates") Object.assign(time, { preset: "all", from: "", to: "" }); else if (d.off === "hours") time.h0 = time.h1 = ""; else picked[d.off].delete(d.k);
      drawPeriod(); open = null; shown = 60; draw(); return ($("list").querySelector(".chip") || $("list")).focus({ preventScroll: true });
    }
    if (d.tabTo) { tab = d.tabTo; return drawList(); }
    if (d.f) { const s = picked[d.f]; s.has(d.v) ? s.delete(d.v) : s.add(d.v); open = null; shown = 60; reviewing = false; draw(); return document.querySelector(`[data-f="${d.f}"][data-v="${CSS.escape(d.v)}"]`)?.focus({ preventScroll: true }); }
    if (d.r) { const e = all.find(x => x.id === +d.r); open = open === e.id ? null : e.id; drawList(); if (open && e.beach) map.setView(atSpot(spotOf(e)), 15.5, { animate: false }); return document.querySelector(`[data-r="${d.r}"]`)?.focus({ preventScroll: true }); }
    if (d.yes) return review(+d.yes, "count");
    if (d.no) return review(+d.no, "discard");
    acts[d.do]?.(b);
  });
  document.addEventListener("change", ev => { if (["preset", "from", "to", "h0", "h1"].includes(ev.target.id)) return setTime(ev.target.id, ev.target.value); const k = ev.target.dataset.layer; if (k) ev.target.checked ? extra[k].addTo(map) : extra[k].remove(); });
  document.addEventListener("toggle", ev => { if (ev.target.matches?.(".fold")) moreOpen = ev.target.open; }, true);
  document.addEventListener("submit", async ev => {
    ev.preventDefault(); codeText = $("code").value.trim(); if (!codeText) return $("code").focus();
    let r; try { r = await api("POST", "session", { code: codeText }); } catch { r = { status: 0 }; }
    if (r.status === 200) { codeText = ""; codeError = ""; CGReport.put("cg-report-guard", JSON.stringify(r.body.member)); return load(); }
    codeError = { 401: t.bad, 429: t.many, 0: t.net }[r.status] || t.off; door(); $("code").focus();
  });
  load();
})();
