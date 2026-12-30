/* Old records to events. A MAPPING (a small JSON file) says which column is
   which; nothing about a particular spreadsheet is written in code.

   A row is never guessed at. What cannot be read is listed as a problem, what
   has no column is kept in `extra`, and the original row is stored either way. */
import "../../web/report-vocab.js";
import "../../web/report-calendar.js";
import "../../web/stations.js";
import { createHash } from "node:crypto";
import { checkEvent } from "./validate.js";
const { CGVocab: V, CGStations: S, CGCalendar: C } = globalThis;

const DATE_PARTS = { YYYY: "(?<Y>\\d{4})", YY: "(?<y>\\d{2})", MM: "(?<M>\\d{1,2})", DD: "(?<D>\\d{1,2})", HH: "(?<h>\\d{1,2})", mm: "(?<m>\\d{2})" };
/* Costa Rica time. A date with no hour is stored at noon and marked "day". */
export function readDate(text, formats) {
  for (const f of [].concat(formats)) {
    const re = new RegExp("^" + f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/YYYY|YY|MM|DD|HH|mm/g, k => DATE_PARTS[k]) + "$");
    const g = re.exec(String(text).trim())?.groups;
    if (!g) continue;
    const Y = +(g.Y || "20" + g.y), M = +g.M, D = +(g.D || 1), h = g.h === undefined ? 12 : +g.h, m = +(g.m || 0);
    const d = new Date(Date.UTC(Y, M - 1, D, h, m));
    if (d.getUTCMonth() !== M - 1 || d.getUTCDate() !== D || h > 23 || m > 59) return null;
    return { at: C.fromField(d.toISOString()), precision: g.h !== undefined ? "minute" : g.D ? "day" : "month" };
  }
  return null;
}
/* "12", "Estación 12", or the old sheet numbers such as "3.2" when only one station had them. */
export function readStation(text) {
  const n = /(\d{1,2}(?:\.\d)?)/.exec(String(text))?.[1];
  if (!n) return null;
  if (!n.includes(".")) return S.resolve(n)?.n ?? null;
  const old = S.rows.filter(r => r.source.includes(n));
  return old.length === 1 ? old[0].n : null;
}

/* mapping: { source, id?, columns:{field:"Column"|{from,format,map}}, tallies?:{"Column":"kind"}, defaults?, status? }
   returns { ref, items:[{seq, event, extra}], shift, problems }
   seq is the row's own event (0) or the place of the tally column in the mapping (1, 2...). It never
   depends on the numbers in the file, so a review stays with its event. Add new tallies at the end. */
export function transformRow(row, mapping) {
  const problems = [], used = new Set(), cell = c => String(row[c] ?? "").trim();
  const read = field => {
    const spec = mapping.columns[field];
    if (!spec) return undefined;
    const from = typeof spec === "string" ? spec : spec.from;
    if (!(from in row)) throw new Error(`The file has no column "${from}" (used for ${field})`);
    used.add(from);
    const text = cell(from);
    if (!text) return undefined;
    const own = spec.map && Object.entries(spec.map).find(([k]) => V.fold(k) === V.fold(text));
    return own ? { text, value: own[1] } : { text };
  };
  const extra = {}, base = { ...mapping.defaults };
  const word = (field, list) => {
    const r = read(field); if (!r) return;
    const key = r.value ?? V.match(list, r.text);
    if (key) base[field] = key; else { extra[field + "_original"] = r.text; problems.push(`${field}: "${r.text}" is not in the word list`); }
  };
  word("kind", "kind"); word("severity", "severity"); word("equipment", "equipment"); word("beach", "beach");
  const cause = read("cause");
  if (cause) { const k = cause.value ?? V.match("cause", cause.text); base.cause = k || "other"; if (!k) extra.cause_original = cause.text; }
  const help = read("helpers");
  if (help) {
    const parts = help.value ? [].concat(help.value) : help.text.split(/[,;/+]| y | and /).map(p => ({ p, k: V.match("helper", p) }));
    base.helpers = [...new Set(parts.map(p => typeof p === "string" ? p : p.k).filter(Boolean))];
    if (parts.some(p => p.p && !p.k)) extra.helpers_original = help.text;
  }
  const st = read("station");
  if (st) { const n = st.value ?? readStation(st.text); if (n) base.station = n; else { extra.station_original = st.text; problems.push(`station: "${st.text}" was not recognised`); } }
  for (const f of ["people", "quantity"]) { const r = read(f); if (r) { if (/^\d+$/.test(r.text)) { if (+r.text) base[f] = +r.text; } else { extra[f + "_original"] = r.text; problems.push(`${f}: "${r.text}" is not a number`); } } }
  const note = read("note"); if (note) base.note = note.text.slice(0, 1000);

  const when = read("occurred_at");
  if (when) {
    const time = read("time"), formats = mapping.columns.occurred_at.format || "YYYY-MM-DD";
    const d = (time && readDate(`${when.text} ${time.text}`, formats)) || readDate(when.text, formats);
    if (d) { base.occurred_at = d.at; base.time_precision = d.precision; } else problems.push(`occurred_at: "${when.text}" does not fit the date format`);
    if (d && time && d.precision !== "minute") { extra.time_original = time.text; problems.push(`time: "${time.text}" was not read, only the day was kept`); }
  } else problems.push("occurred_at: empty");

  let shift = null;
  const a = read("shift_start"), b = read("shift_end"), guards = read("guards");
  if (a && b && base.occurred_at) {
    const day = C.toField(base.occurred_at).slice(0, 10), t = x => { const m = /^(\d{1,2})[:.h]?(\d{2})?$/.exec(x); return m && +m[1] < 24 ? `${day}T${m[1].padStart(2, "0")}:${m[2] || "00"}:00-06:00` : null; };
    const from = t(a.text), to = t(b.text);
    if (from && to && Date.parse(to) > Date.parse(from)) shift = { started_at: from, ended_at: to, station: base.station ?? null, beach: base.station ? S.resolve(base.station).beach : base.beach ?? null, guards: 1 };
    else problems.push(`shift: "${a.text}" to "${b.text}" was not read`);
    if (shift && guards) { if (/^[1-9]\d?$/.test(guards.text)) shift.guards = +guards.text; else problems.push(`guards: "${guards.text}" is not a number from 1 to 99, so 1 was used`); }
  }
  for (const c of Object.keys(mapping.tallies || {})) { if (!(c in row)) throw new Error(`The file has no column "${c}" (used as a tally)`); used.add(c); }
  if (mapping.id) used.add(mapping.id);
  for (const c of Object.keys(row)) if (!used.has(c) && cell(c)) extra[c] = cell(c);

  const items = [];
  const push = (seq, more) => { const { event, errors } = checkEvent({ ...base, ...more }); if (event) items.push({ seq, event, extra }); else problems.push(...Object.entries(errors).map(([f, w]) => `${f}: ${w}`)); };
  for (const [i, [c, kind]] of Object.entries(mapping.tallies || {}).entries()) {
    const text = cell(c); if (!text || text === "0") continue;
    if (/^\d+$/.test(text)) push(i + 1, { kind, quantity: +text }); else problems.push(`${c}: "${text}" is not a number`);
  }
  if (mapping.columns.kind || (mapping.defaults || {}).kind) { if (base.occurred_at) push(0, {}); }
  const ref = mapping.id ? cell(mapping.id) : createHash("sha256").update(JSON.stringify(row)).digest("hex").slice(0, 32);
  if (!ref) problems.push(`id: column "${mapping.id}" is empty`);
  return { ref, items, shift, problems: [...new Set(problems)] };
}
