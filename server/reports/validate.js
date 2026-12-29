/* One gate for every report, whether a phone sent it or the importer read it. */
import "../../web/report-vocab.js";
import "../../web/stations.js";
const { CGVocab: V, CGStations: S } = globalThis;

const has = (list, key) => typeof key === "string" && !!V.get(list, key);
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* Two things Postgres refuses inside text: the null character and half an emoji. */
export const plain = v => typeof v === "string" ? v.replaceAll("\0", "").toWellFormed() : v;

/* Returns {event} or {errors:{field:reason}}. Only known fields come through. */
export function checkEvent(b, now = Date.now()) {
  const errors = {}, no = (f, why) => { errors[f] = why; };
  if (!has("kind", b.kind)) no("kind", "unknown");
  if (b.severity != null && !has("severity", b.severity)) no("severity", "unknown");
  if (b.cause != null && !has("cause", b.cause)) no("cause", "unknown");
  if (b.equipment != null && !has("equipment", b.equipment)) no("equipment", "unknown");
  const helpers = b.helpers ?? [];
  if (!Array.isArray(helpers) || helpers.length > 6 || !helpers.every(h => has("helper", h))) no("helpers", "unknown");
  const int = (f, max) => { if (b[f] != null && !(Number.isInteger(b[f]) && b[f] >= 1 && b[f] <= max)) no(f, "range"); };
  int("people", 9999); int("quantity", 9999);
  const at = typeof b.occurred_at === "string" && /T.*(Z|[+-]\d\d:\d\d)$/.test(b.occurred_at) ? Date.parse(b.occurred_at) : NaN;
  if (!Number.isFinite(at)) no("occurred_at", "format");
  else if (at > now + 10 * 60e3) no("occurred_at", "future");
  else if (at < Date.UTC(2010, 0, 1)) no("occurred_at", "too_old");
  if (b.time_precision != null && !["minute", "day", "month"].includes(b.time_precision)) no("time_precision", "unknown");
  if (b.note != null && (typeof b.note !== "string" || b.note.length > 1000)) no("note", "length");
  let row = null, beach = b.beach ?? null;
  if (b.station != null) {
    row = S.resolve(b.station);
    if (!row) no("station", "unknown"); else beach = row.beach;
  } else if (beach != null && !has("beach", beach)) no("beach", "unknown");
  if (Object.keys(errors).length) return { errors };
  return { event: {
    kind: b.kind, severity: b.severity ?? null, occurred_at: new Date(at).toISOString(), time_precision: b.time_precision ?? "minute",
    station: row ? row.n : null, beach, lat: row?.ll ? row.ll[0] : null, lon: row?.ll ? row.ll[1] : null,
    helpers: [...new Set(helpers)], equipment: b.equipment ?? "unknown", people: b.people ?? null, quantity: b.quantity ?? 1,
    cause: b.cause ?? null, note: b.note?.trim() || null
  } };
}
/* A patrol: one beach, one stretch of time. */
export function checkShift(b, now = Date.now()) {
  const errors = {}, time = f => typeof b[f] === "string" && /T.*(Z|[+-]\d\d:\d\d)$/.test(b[f]) ? Date.parse(b[f]) : NaN;
  const from = time("started_at"), to = time("ended_at");
  if (!Number.isFinite(from) || from < Date.UTC(2010, 0, 1)) errors.started_at = "format";
  if (!Number.isFinite(to)) errors.ended_at = "format";
  else if (to > now + 10 * 60e3) errors.ended_at = "future";
  else if (to <= from) errors.ended_at = "order";
  else if (to - from > 16 * 3600e3) errors.ended_at = "too_long";
  if (!has("beach", b.beach)) errors.beach = b.beach ? "unknown" : "missing";
  if (!(Number.isInteger(b.guards) && b.guards >= 1 && b.guards <= 99)) errors.guards = "range";
  if (Object.keys(errors).length) return { errors };
  return { shift: { started_at: new Date(from).toISOString(), ended_at: new Date(to).toISOString(), beach: b.beach, guards: b.guards } };
}
export const EVENT_FIELDS = ["kind", "severity", "occurred_at", "time_precision", "station", "beach", "lat", "lon", "helpers", "equipment", "people", "quantity", "cause", "note"];
