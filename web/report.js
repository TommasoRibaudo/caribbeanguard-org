/* The report form. Two screens: what happened, then the details, then Send.
   Station and time arrive filled in. A report that finds no signal waits on
   this phone and goes out by itself later. */
(function () {
  "use strict";
  const { esc, get, put, api, place, when, metres, uuid } = CGReport, V = CGVocab, C = CGCalendar, S = CGStations;
  const T = {
    es: { sos: "¿Hay una emergencia?", call: "Llama al 911", title: "¿Qué pasó?", change: "Cambiar", ok: "Listo", where: "Lugar", time: "Fecha y hora", pick: "Elige el lugar", stations: "Con estación de rescate", none: "Sin estación cerca", near: "Usar mi ubicación", nearNo: "No pudimos ver tu ubicación. Elige el lugar en la lista.", nearFar: "Estás lejos de estas playas. Elige el lugar en la lista.",
      isGuard: "¿Eres guardavidas? Escribe tu código", code: "Código de guardavidas", codeEg: "Tus iniciales y tu número", enter: "Entrar", as: "Reportas como", out: "Salir", outNo: "No pudimos cerrar tu sesión. Inténtalo otra vez con señal.", bad: "Ese código no existe. Revísalo.", many: "Demasiados intentos con código.", noNet: "Sin señal, no pudimos revisar tu código.", noCode: "Enviar sin código", old: p => `Dejaste un reporte sin enviar en ${p}.`, oldGo: "Continuarlo",
      who: "¿Quién ayudó?", whoMany: "Puedes marcar varias", eq: "¿Usaron equipo de la estación?", sev: "¿Fue grave?", less: "Una menos", more: "Una más", note: "Agregar un comentario", noteName: "Comentario", noteTip: "No escribas nombres ni datos personales.", back: "Atrás", send: "Enviar", sending: "Enviando", need: "Elige una respuesta.", needPlace: "Elige el lugar.", future: "Esa hora todavía no ha pasado.",
      counted: "Reporte registrado", countedP: "Ya aparece en el mapa de guardavidas.", got: "Gracias", gotP: "Recibimos tu reporte. El equipo de Caribbean Guard lo va a revisar.", saved: "Falta enviarlo", savedP: "No hay señal. Guardamos el reporte en este teléfono. Se envía solo si dejas esta página abierta. Si la cierras, ábrela otra vez cuando tengas señal.", retry: "Enviar ahora", again: "Hacer otro reporte", see: "Ver el mapa", seeG: "Ver el mapa de guardavidas",
      waiting: n => n === 1 ? "1 reporte espera señal en este teléfono." : `${n} reportes esperan señal en este teléfono.`, busy: "Llegaron muchos reportes desde esta conexión. Guardamos el tuyo en este teléfono. Abre esta página más tarde para enviarlo.", refused: "Un reporte no se pudo enviar. Revisa sus datos.", fix: "Revisarlo", fail: "No pudimos enviar el reporte. Tus respuestas siguen aquí. Inténtalo otra vez." },
    en: { sos: "Is this an emergency?", call: "Call 911", title: "What happened?", change: "Change", ok: "Done", where: "Place", time: "Date and time", pick: "Choose the place", stations: "With a rescue station", none: "No station nearby", near: "Use my location", nearNo: "We could not see your location. Choose the place from the list.", nearFar: "You are far from these beaches. Choose the place from the list.",
      isGuard: "Are you a lifeguard? Enter your code", code: "Lifeguard code", codeEg: "Your initials and number", enter: "Enter", as: "Reporting as", out: "Sign out", outNo: "We could not sign you out. Try again when you have signal.", bad: "That code does not exist. Check it.", many: "Too many tries with a code.", noNet: "No signal, so we could not check your code.", noCode: "Send without a code", old: p => `You left an unsent report at ${p}.`, oldGo: "Continue it",
      who: "Who helped?", whoMany: "You can choose more than one", eq: "Was the station's equipment used?", sev: "Was it serious?", less: "One less", more: "One more", note: "Add a comment", noteName: "Comment", noteTip: "Do not write names or personal details.", back: "Back", send: "Send", sending: "Sending", need: "Choose an answer.", needPlace: "Choose the place.", future: "That time has not happened yet.",
      counted: "Report saved", countedP: "It is already on the lifeguard map.", got: "Thank you", gotP: "We have your report. The Caribbean Guard team will check it.", saved: "Not sent yet", savedP: "There is no signal. We kept the report on this phone. It sends itself if you leave this page open. If you close it, open it again when you have signal.", retry: "Send now", again: "Make another report", see: "See the map", seeG: "See the lifeguard map",
      waiting: n => n === 1 ? "1 report is waiting for signal on this phone." : `${n} reports are waiting for signal on this phone.`, busy: "Many reports came from this connection. We kept yours on this phone. Open this page later to send it.", refused: "One report could not be sent. Check its details.", fix: "Check it", fail: "We could not send the report. Your answers are still here. Try again." }
  };
  const $ = id => document.getElementById(id), OUTBOX = "cg-report-outbox", DRAFT = "cg-report-draft", BEFORE = "cg-report-draft-before", ME = "cg-report-guard";
  let lang = CGReport.lang(), t = T[lang], member = null;
  try { member = JSON.parse(get(ME)); } catch { /* not signed in */ }

  // A printed QR carries ?p=12. A beach link carries ?z=cocles or ?b=manzanillo.
  const q = new URLSearchParams(location.search), linked = S.resolve(q.get("p"));
  const slug = V.fold(q.get("z") || q.get("b") || "").replace(/ /g, "");
  const from = linked ? (S.isPublic(linked) ? linked.n : "b:" + linked.beach) : (b => b ? "b:" + b.key : "")(slug && V.lists.beach.find(b => V.fold(b.key).replace(/ /g, "").endsWith(slug)));
  const blank = () => ({ id: uuid(), step: 1, from, place: from, at: null, kind: null, people: 1, cause: null, helpers: [], equipment: null, severity: null, note: "", noteOpen: false, by: member?.name ?? null });
  /* A report carries the lifeguard it was written under. Answers only a lifeguard gives leave with the lifeguard. */
  const settle = () => { d.helpers = d.helpers.filter(h => ["both", member ? "guard" : "public"].includes(V.get("helper", h)?.ask)); if (!member) d.severity = null; d.by = member?.name ?? null; };
  let d = blank(), ui = { place: !from, code: false, codeText: "", codeError: "", placeError: "", missing: null, error: "", busy: false };
  try { const old = JSON.parse(get(DRAFT, sessionStorage)); if (old?.id && old.step === 2) {
    // Another sign was scanned: that station wins, and the unfinished report is offered back.
    if (from && old.from !== from) put(BEFORE, JSON.stringify(old), sessionStorage); else d = { ...blank(), ...old };
  } } catch { /* start clean */ }
  // An open report never changes hands. If this phone now belongs to somebody else, the report goes on without a lifeguard.
  const keep = () => { if ((d.by ?? null) !== (member?.name ?? null)) member = null; settle(); };
  if (d.step === 2) keep();
  const before = () => { try { return JSON.parse(get(BEFORE, sessionStorage)); } catch { return null; } };
  const save = () => put(DRAFT, d.step === 2 ? JSON.stringify(d) : null, sessionStorage);
  const at = () => d.at ? C.fromField(d.at) : new Date().toISOString();
  const spot = (at = d.place) => at.startsWith("b:") ? { station: null, beach: at.slice(2) } : { station: at || null, beach: S.resolve(at)?.beach || null };

  /* ---- pieces ---- */
  function placeBlock() {
    const p = spot();
    if (!ui.place) return `<div class="where"><p><b>${esc(place(p.station, p.beach, lang))}</b><br>${esc(when(at(), lang))}</p><button type="button" class="link" data-do="place">${t.change}</button></div>`;
    const opt = (v, text) => `<option value="${esc(v)}"${d.place === v ? " selected" : ""}>${esc(text)}</option>`;
    return `<div class="panel"><div><label class="name" for="place">${t.where}</label><select class="field" id="place"${ui.placeError ? ' aria-invalid="true" aria-describedby="place-error"' : ""}><option value="">${t.pick}</option>
      <optgroup label="${t.stations}">${S.rows.filter(S.isPublic).map(r => opt(r.n, place(r.n, r.beach, lang))).join("")}</optgroup>
      <optgroup label="${t.none}">${V.lists.beach.map(b => opt("b:" + b.key, b[lang])).join("")}</optgroup></select>
      ${ui.placeError ? `<p class="wrong" id="place-error" role="alert">${ui.placeError}</p>` : ""}
      ${navigator.geolocation ? `<button type="button" class="link" data-do="near">${t.near}</button>` : ""}</div>
      <div><label class="name" for="at">${t.time}</label><input class="field" id="at" type="datetime-local" value="${d.at || C.toField(Date.now())}" max="${C.toField(Date.now())}"></div>
      ${d.place ? `<button type="button" class="go" data-do="placed">${t.ok}</button>` : ""}</div>`;
  }
  function codeBlock() {
    if (member) return `<div class="who where"><p>${t.as} <b>${esc(member.name)}</b></p><button type="button" class="link" data-do="out">${t.out}</button></div>${ui.outNo ? `<p class="wrong" role="alert">${t.outNo}</p>` : ""}${d.step === 1 ? `<a class="link" href="guard.html">${t.seeG}</a>` : ""}`;
    if (!ui.code) return `<p class="who"><button type="button" class="link" data-do="code">${t.isGuard}</button></p>`;
    return `<div class="who"><form id="code-form" novalidate><label class="name" for="code">${t.code}</label>
      <input class="field code" id="code" value="${esc(ui.codeText)}" placeholder="${t.codeEg}" maxlength="12" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go"${ui.codeError ? ' aria-invalid="true" aria-describedby="code-error"' : ""}>
      <button class="go">${t.enter}</button>${ui.codeError ? `<p class="wrong" id="code-error" role="alert">${ui.codeError}</p>${d.step === 2 ? `<button type="button" class="link" data-do="plain">${t.noCode}</button>` : ""}` : ""}</form></div>`;
  }
  function choice(name, title, list, { many = false, cls = "", hint = "" } = {}) {
    const on = k => many ? d[name].includes(k) : d[name] === k, miss = ui.missing === name;
    return `<fieldset id="q-${name}"${miss ? ` aria-describedby="e-${name}"` : ""}><legend>${title}${hint ? ` <small>${hint}</small>` : ""}</legend><div class="opts ${cls}">${list.map(x =>
      `<label class="opt"><input type="${many ? "checkbox" : "radio"}" name="${name}" value="${x.key}"${on(x.key) ? " checked" : ""}><span>${esc(x[lang])}</span></label>`).join("")}</div>${miss ? `<p class="wrong" id="e-${name}" role="alert">${t.need}</p>` : ""}</fieldset>`;
  }
  /* A bystander is asked only what a bystander can know. */
  const questions = () => {
    const k = V.get("kind", d.kind), guard = !!member;
    return [
      { name: "cause", html: () => choice("cause", k.why[lang], V.lists.cause.filter(c => c.for.includes(d.kind))) },
      { name: "helpers", html: () => choice("helpers", t.who, V.lists.helper.filter(h => h.ask === "both" || h.ask === (guard ? "guard" : "public")), { many: true, hint: t.whoMany, cls: guard ? "" : "three" }) },
      d.kind !== "prevention" && { name: "equipment", html: () => choice("equipment", t.eq, V.lists.equipment, { cls: "three" }) },
      d.kind === "incident" && guard && { name: "severity", html: () => choice("severity", t.sev, V.lists.severity) }
    ].filter(Boolean);
  };

  const line = (text, go, label) => `<div class="waiting"><p>${text}</p><button type="button" class="link" data-do="${go}">${label}</button></div>`;
  function leftovers() {
    const all = outbox(), n = all.filter(r => !r.refused).length, old = before(), p = old && spot(old.place);
    return (n ? line(t.waiting(n), "flush", t.retry) : "") + (all.length > n ? line(t.refused, "fix", t.fix) : "") + (old ? line(t.old(esc(place(p.station, p.beach, lang))), "resume", t.oldGo) : "");
  }
  function draw(focus) {
    t = T[lang]; document.documentElement.lang = lang;
    $("sos").textContent = t.sos; $("sos-call").textContent = t.call;
    document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    const main = $("main"), foot = $("foot"), y = main.scrollTop;
    if (d.step === 1) {
      main.innerHTML = `${leftovers()}<h1 tabindex="-1">${t.title}</h1>${placeBlock()}
        <div class="signs">${V.lists.kind.map(k => `<button type="button" class="sign" data-kind="${k.key}"><b>${k[lang]}</b><span>${k.ask[lang]}</span></button>`).join("")}</div>${codeBlock()}`;
    } else if (d.step === 2) {
      const k = V.get("kind", d.kind);
      main.innerHTML = `<h1 tabindex="-1">${k[lang]}</h1>${placeBlock()}
        <fieldset><legend id="people-name">${k.people[lang]}</legend><div class="count"><button type="button" data-people="-1" aria-label="${t.less}">−</button><input id="people" type="number" inputmode="numeric" min="1" max="999" value="${d.people}" aria-labelledby="people-name"><button type="button" data-people="1" aria-label="${t.more}">+</button></div></fieldset>
        ${questions().map(x => x.html()).join("")}
        <div class="after">${d.noteOpen ? `<label class="name" for="note">${t.noteName}</label><textarea class="field" id="note" maxlength="1000" aria-describedby="note-tip">${esc(d.note)}</textarea><p id="note-tip" class="quiet">${t.noteTip}</p>` : `<button type="button" class="link" data-do="note">${t.note}</button>`}</div>${codeBlock()}
        ${ui.error ? `<p class="wrong" role="alert">${ui.error}</p>` : ""}`;
      foot.innerHTML = `<button type="button" class="back" data-do="back">${t.back}</button><button type="button" class="go" data-do="send"${ui.busy ? ' aria-busy="true"' : ""}>${ui.busy ? t.sending : t.send}</button>`;
    } else {
      const [h, p] = { counted: [t.counted, t.countedP], pending: [t.got, t.gotP], queued: [t.saved, t.savedP], busy: [t.saved, t.busy] }[d.result];
      main.innerHTML = `<div class="done"><h1 tabindex="-1">${h}</h1><p>${p}</p>${d.result === "queued" ? `<button type="button" class="go" data-do="flush">${t.retry}</button>` : ""}<button type="button" class="go" data-do="again">${t.again}</button><a class="link" href="${member ? "guard.html" : $("home").getAttribute("href")}">${member ? t.seeG : t.see}</a></div>`;
    }
    foot.hidden = d.step !== 2;
    if (focus) { main.scrollTop = 0; main.querySelector("h1").focus({ preventScroll: true }); } else main.scrollTop = y;
    save();
  }
  const show = sel => { const el = document.querySelector(sel); if (!el) return; el.scrollIntoView({ block: "center" }); (el.matches("input,select,textarea") ? el : el.querySelector("input"))?.focus({ preventScroll: true }); };

  /* ---- sending ---- */
  function outbox() { try { return JSON.parse(get(OUTBOX)) || []; } catch { return []; } }
  const setOutbox = list => put(OUTBOX, list.length ? JSON.stringify(list) : null);
  const setMember = m => { member = m || null; put(ME, m ? JSON.stringify(m) : null); };
  let flushing = false;
  async function flush() {
    if (flushing || !outbox().some(r => !r.refused)) return;
    flushing = true; const before = get(OUTBOX);
    try {
      for (const r of outbox().filter(r => !r.refused)) {
        const { status, body } = await api("POST", "reports", r);
        if (status === 429) break; // this connection has to wait
        if (status >= 500) continue; // one stuck report does not hold the others
        if (status !== 200 && status !== 201) { setOutbox(outbox().map(x => x.id === r.id ? { ...x, refused: true } : x)); continue; } // kept, so it can be corrected
        setOutbox(outbox().filter(x => x.id !== r.id));
        if (d.step === 3 && d.id === r.id) { d.result = body.status === "counted" ? "counted" : "pending"; draw(true); }
      }
    } catch { /* still no signal */ } finally { flushing = false; if (get(OUTBOX) !== before && d.step === 1 && !ui.place && !ui.code) draw(); }
  }
  async function send() {
    if (ui.busy) return;
    // A code typed and not entered is still meant for this report.
    if (!member && ui.code && ui.codeText.trim()) { ui.busy = true; draw(); await enter(ui.codeText.trim()); if (!member) return; }
    ui.error = ""; ui.missing = null;
    if (!d.place) { ui.place = true; ui.placeError = t.needPlace; draw(); return show("#place"); }
    if (Date.parse(at()) > Date.now() + 5 * 60e3) { ui.place = true; ui.placeError = t.future; draw(); return show("#at"); }
    const miss = questions().find(x => Array.isArray(d[x.name]) ? !d[x.name].length : !d[x.name]);
    if (miss) { ui.missing = miss.name; draw(); return show("#q-" + miss.name); }
    const body = { id: d.id, kind: d.kind, occurred_at: at(), ...spot(), people: d.people, cause: d.cause, helpers: d.helpers, equipment: d.kind === "prevention" ? null : d.equipment, severity: d.kind === "incident" ? d.severity : null, note: d.note.trim() || null, lang, by: member?.name ?? null };
    ui.busy = true; draw();
    let out;
    try { out = await api("POST", "reports", body); } catch { out = null; }
    ui.busy = false;
    const done = result => { d.step = 3; d.result = result; draw(true); };
    if (out && (out.status === 200 || out.status === 201)) { if (!out.body.member) { member = null; who(); } setOutbox(outbox().filter(x => x.id !== body.id)); return done(out.body.status === "counted" ? "counted" : "pending"); }
    if (!out || out.status >= 500 || out.status === 429) { if (setOutbox([...outbox().filter(x => x.id !== body.id), body])) return done(out?.status === 429 ? "busy" : "queued"); }
    ui.error = t.fail; draw(); show(".wrong");
  }
  // Somebody may have signed in or out on another tab. A report already open never changes hands:
  // it loses its lifeguard, the screen says so at once, and the server keeps it for the core team.
  const who = () => api("GET", "session").then(r => {
    if (r.status !== 200) return;
    put(ME, r.body.member ? JSON.stringify(r.body.member) : null); // what this phone remembers follows the server
    if (r.body.member?.name === member?.name) return;
    // Open: on the second screen, or a step back from it with its answers still waiting.
    if ((d.step === 2 || (d.step === 1 && d.kind)) && r.body.member) { if (!member) return; member = null; } else setMember(r.body.member);
    settle();
    const id = document.activeElement?.id; draw();
    const el = id && $(id); if (el) { el.focus({ preventScroll: true }); if (id === "note" || id === "code") el.setSelectionRange(el.value.length, el.value.length); }
  }).catch(() => {});
  async function enter(code) {
    ui.codeText = code; ui.codeError = "";
    let error = "";
    try {
      const { status, body } = await api("POST", "session", { code });
      if (status === 200) { setMember(body.member); ui.code = false; ui.codeText = ""; settle(); }
      else error = status === 429 ? t.many : status === 401 ? t.bad : t.fail;
    } catch { error = t.noNet; }
    ui.busy = false; ui.codeError = error; draw(); if (ui.codeError) show("#code");
  }
  function near() {
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      const here = [c.latitude, c.longitude], best = list => list.map(x => [metres(here, x.at), x.v]).sort((a, b) => a[0] - b[0])[0];
      const s = best(S.rows.filter(S.isPublic).map(r => ({ at: r.ll, v: r.n }))), b = best(V.lists.beach.map(x => ({ at: x.at, v: "b:" + x.key })));
      if (Math.min(s[0], b[0]) > 5000) ui.placeError = t.nearFar;
      else { d.place = s[0] <= 250 ? s[1] : b[1]; ui.placeError = ""; ui.place = false; }
      draw();
    }, () => { ui.placeError = t.nearNo; draw(); }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }

  /* ---- events ---- */
  const go = step => { d.step = step; ui.error = ""; ui.missing = null; ui.code = !!ui.codeText; draw(true); };
  const openDraft = x => { d = { ...blank(), ...x }; keep(); ui.place = !d.place; history.pushState({ step: 2 }, ""); go(2); };
  const acts = {
    place() { ui.place = true; draw(); show("#place"); }, placed() { ui.place = false; ui.placeError = ""; draw(); }, near,
    code() { ui.code = true; draw(); show("#code"); }, async out() { // only the server can end the session, so it is not over until it answers
      const r = await api("DELETE", "session").catch(() => null); ui.outNo = r?.status !== 200;
      if (!ui.outNo) { setMember(null); d.helpers = []; settle(); } draw();
    },
    plain() { ui.code = false; ui.codeText = ui.codeError = ""; send(); }, flush,
    resume() { const old = before(); put(BEFORE, null, sessionStorage); if (old) openDraft({ ...old, from }); },
    fix() { // a refused report goes back into the form with its answers
      const r = outbox().find(x => x.refused); if (!r) return;
      openDraft({ ...r, from, at: C.toField(r.occurred_at), place: r.station || (r.beach ? "b:" + r.beach : ""), helpers: r.helpers || [], note: r.note || "", noteOpen: !!r.note });
    },
    note() { d.noteOpen = true; draw(); show("#note"); }, back() { history.back(); }, send,
    again() { d = blank(); d.place = d.place || ""; ui.place = !d.place; draw(true); }
  };
  document.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.lang) { lang = b.dataset.lang; CGReport.setLang(lang); return draw(); }
    if (b.dataset.kind) {
      if (!d.place) { ui.placeError = t.needPlace; draw(); return show("#place"); }
      if (d.kind !== b.dataset.kind) Object.assign(d, { kind: b.dataset.kind, cause: null, severity: null });
      ui.place = false; history.pushState({ step: 2 }, ""); return go(2);
    }
    if (b.dataset.people) { d.people = Math.min(999, Math.max(1, d.people + +b.dataset.people)); $("people").value = d.people; return save(); }
    acts[b.dataset.do]?.();
  });
  document.addEventListener("submit", e => { if (e.target.id === "code-form") { e.preventDefault(); const v = $("code").value.trim(); if (v) enter(v); } });
  document.addEventListener("input", e => {
    const x = e.target;
    if (x.id === "note") d.note = x.value;
    else if (x.id === "code") ui.codeText = x.value;
    else if (x.id === "at") d.at = x.value || null;
    else if (x.id === "people") { const n = parseInt(x.value, 10); if (n >= 1) d.people = Math.min(999, n); }
    save();
  });
  document.addEventListener("change", e => {
    const x = e.target;
    if (x.id === "place") { d.place = x.value; ui.placeError = ""; return draw(); }
    if (x.id === "people") { x.value = d.people; return; }
    if (x.type === "radio") d[x.name] = x.value;
    if (x.type === "checkbox") { // "Not sure" and a real answer cannot both be true
      const was = d.helpers.filter(h => h !== x.value && (h === "unknown") === (x.value === "unknown"));
      d.helpers = x.checked ? [...was, x.value] : was;
      document.querySelectorAll("input[name=helpers]").forEach(i => { i.checked = d.helpers.includes(i.value); });
    }
    if (ui.missing === x.name) { ui.missing = null; document.getElementById("e-" + x.name)?.remove(); }
    save();
  });
  addEventListener("popstate", () => { if (d.step === 2) go(1); else if (d.step === 3) { d = blank(); ui.place = !d.place; draw(true); } });
  addEventListener("online", flush); setInterval(flush, 30e3); // phones often miss the signal coming back
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { flush(); who(); } });
  addEventListener("pageshow", e => { if (e.persisted) who(); });
  if (d.step === 2) history.pushState({ step: 2 }, "");
  draw(); flush(); who();
})();
