/* Shared by the report form and the guard map. */
(function (root) {
  "use strict";
  const KEY = "cg-lang"; // the live map's own setting, so the language follows you
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const get = (k, store = localStorage) => { try { return store.getItem(k); } catch { return null; } };
  const put = (k, v, store = localStorage) => { try { v == null ? store.removeItem(k) : store.setItem(k, v); return true; } catch { return false; } };
  /* An answer from here is private. The first version of the offline worker saves any
     repeated address, so each reading gets its own.
     Throws only when there is no answer at all, which is the "no signal" case. */
  async function api(method, path, body) {
    const res = await fetch("/api/" + path + (method === "GET" ? "?" + uuid() : ""), { method, credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(12000),
      ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  }
  const lang = () => get(KEY) === "en" ? "en" : "es";
  const place = (station, beach, l) => {
    const b = CGVocab.label("beach", beach, l);
    return station ? `${l === "en" ? "Station" : "Estación"} ${station}, ${b}` : b;
  };
  const DAY = { timeZone: "America/Costa_Rica", day: "numeric", month: "short" };
  function when(at, l, precision = "minute") {
    const loc = l === "en" ? "en-US" : "es-CR", d = new Date(at), tz = "America/Costa_Rica";
    if (precision === "month") return d.toLocaleDateString(loc, { timeZone: tz, month: "long", year: "numeric" });
    const day = x => x.toLocaleDateString("en-CA", { timeZone: tz }), now = new Date();
    const text = day(d) === day(now) ? (l === "en" ? "Today" : "Hoy") : day(d) === day(new Date(now - 864e5)) ? (l === "en" ? "Yesterday" : "Ayer")
      : d.toLocaleDateString(loc, day(d).slice(0, 4) === day(now).slice(0, 4) ? DAY : { ...DAY, year: "numeric" });
    return precision === "day" ? text : text + ", " + d.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  }
  function metres(a, b) {
    const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r;
    return Math.hypot(x, y) * 6371e3;
  }
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
  root.CGReport = { uuid, esc, get, put, api, lang, setLang: l => put(KEY, l), place, when, metres };
})(window);
