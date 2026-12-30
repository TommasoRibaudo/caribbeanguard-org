import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { localDb, migrate } from "../../server/reports/db.js";
import { importRows } from "../../server/reports/importer.js";
import { readDate, readStation, transformRow } from "../../server/reports/transform.js";
import "../../web/report-calendar.js";
const C = globalThis.CGCalendar, dir = new URL("../reports/mappings/", import.meta.url);
const load = name => [parse(readFileSync(new URL(name + ".csv", dir)), { columns: true, bom: true, trim: true }), JSON.parse(readFileSync(new URL(name + ".json", dir), "utf8"))];
const fresh = async () => { const db = await localDb(); await migrate(db); return db; };

test("one row per event: Spanish words, old station numbers and missing hours are read", () => {
  const [rows, map] = load("example-patrol"), [a, b, c] = rows.map(r => transformRow(r, map));
  assert.deepEqual([a.items[0].event.kind, a.items[0].event.station, a.items[0].event.cause, a.items[0].event.occurred_at], ["rescue", "12", "rip_current", "2025-12-14T19:40:00.000Z"]);
  assert.deepEqual([b.items[0].event.kind, b.items[0].event.station, b.items[0].event.time_precision, b.items[0].event.helpers], ["incident", "19", "day", ["mobile", "passerby"]]);
  assert.deepEqual([c.items[0].event.cause, c.items[0].extra.cause_original, c.items[0].extra.Bandera], ["other", "niños solos", "verde"]);
});
test("one row per patrol: tallies become counted events and the shift becomes hours", async () => {
  const [rows, map] = load("example-tally"), db = await fresh();
  const dry = await importRows(null, rows, map);
  assert.deepEqual(dry.totals, { rescue: 1, incident: 3, prevention: 23 });
  await importRows(db, rows, map, { commit: true });
  assert.equal((await db.query("select sum(extract(epoch from ended_at-started_at)/3600*guards)::int h from shifts")).rows[0].h, 24);
  await db.close();
});
test("importing again updates reports, drops removed ones and keeps a person's decision", async () => {
  const [rows, map] = load("example-tally"), db = await fresh(), all = () => db.query("select kind, quantity, status from events order by raw_id, seq").then(r => r.rows);
  await importRows(db, rows, map, { commit: true });
  await db.query("insert into members (name, initials, code_hash) values ('A','A','x')");
  await db.query("update events set status='discarded', reviewed_by=1 where kind='incident'");
  rows[0].Rescates = "2"; rows[1].Prevenciones = "0";
  await importRows(db, rows, map, { commit: true });
  assert.deepEqual(await all(), [{ kind: "rescue", quantity: 2, status: "counted" }, { kind: "incident", quantity: 3, status: "discarded" }, { kind: "prevention", quantity: 14, status: "counted" }]);
  assert.equal((await db.query("select count(*)::int n from raw_reports")).rows[0].n, 2);
  await db.close();
});
test("a decision stays with its own event when another total goes to zero", async () => {
  const [rows, map] = load("example-tally"), db = await fresh(), row = rows.find(r => +r.Rescates && +r.Intervenciones && +r.Prevenciones);
  const all = () => db.query("select kind, quantity, status from events order by seq").then(r => r.rows);
  await importRows(db, [row], map, { commit: true });
  await db.query("insert into members (name, initials, code_hash) values ('A','A','x')");
  await db.query("update events set status='discarded', reviewed_by=1 where kind='incident'");
  row.Rescates = "0";
  await importRows(db, [row], map, { commit: true });
  const now = await all();
  assert.deepEqual(now.map(e => e.kind).sort(), ["incident", "prevention"]);
  assert.deepEqual(now.filter(e => e.status === "discarded").map(e => e.kind), ["incident"]);
  row.Rescates = "2"; await importRows(db, [row], map, { commit: true });
  assert.deepEqual((await all()).filter(e => e.status === "discarded").map(e => e.kind), ["incident"]);
  await db.close();
});
test("a cell that breaks later does not erase a person's decision", async () => {
  const [rows, map] = load("example-tally"), db = await fresh(), row = rows[0];
  await importRows(db, [row], map, { commit: true });
  await db.query("insert into members (name, initials, code_hash) values ('A','A','x')");
  await db.query("update events set status='discarded', reviewed_by=1 where kind='rescue'");
  await importRows(db, [{ ...row, Rescates: "1?" }], map, { commit: true }).then(r => assert.match(JSON.stringify(r.problems), /reviewed it/));
  await importRows(db, [row], map, { commit: true });
  assert.deepEqual((await db.query("select status from events where kind='rescue'")).rows, [{ status: "discarded" }]);
  await db.close();
});
test("a patrol a person removed stays removed when its hours break and come back", async () => {
  const [rows, map] = load("example-tally"), db = await fresh(), row = rows[0];
  const counted = async () => (await db.query("select count(*)::int n from shifts where removed_at is null")).rows[0].n;
  await importRows(db, [row], map, { commit: true });
  await db.query("insert into members (name, initials, role, code_hash) values ('A','A','core','x')");
  await db.query("update shifts set removed_at=now(), removed_by=1");
  await importRows(db, [{ ...row, Salida: "16:00?" }], map, { commit: true }).then(r => assert.match(JSON.stringify(r.problems), /a person removed it/));
  await importRows(db, [row], map, { commit: true });
  assert.equal(await counted(), 0);
  assert.deepEqual((await db.query("select removed_by::int from shifts")).rows, [{ removed_by: 1 }]);
  // A patrol nobody touched still leaves with its hours.
  await db.query("update shifts set removed_at=null, removed_by=null");
  await importRows(db, [{ ...row, Salida: "16:00?" }], map, { commit: true });
  assert.equal((await db.query("select count(*)::int n from shifts")).rows[0].n, 0);
  await db.close();
});
test("what the preview accepts, the import can write", async () => {
  const [rows, map] = load("example-tally"), db = await fresh(), col = map.columns.guards.from || map.columns.guards;
  rows[0][col] = "0"; rows[0].Notas = "a\u0000b";
  assert.match(JSON.stringify((await importRows(null, rows, map)).problems), /guards/);
  await importRows(db, rows, map, { commit: true });
  assert.equal((await db.query("select min(guards)::int g from shifts")).rows[0].g, 1);
  await db.close();
});
test("what cannot be read is reported, never guessed", () => {
  const [[row], map] = load("example-patrol");
  const r = transformRow({ ...row, Tipo: "paseo", Fecha: "31/02/2025", "Estación": "77", Personas: "varios" }, map);
  assert.equal(r.items.length, 0); assert.equal(r.problems.length, 4);
  assert.throws(() => transformRow({ Fecha: "x" }, map), /no column/);
  assert.equal(readStation("4.1"), null, "two stations shared this old number");
  assert.equal(readDate("2025-13-01", "YYYY-MM-DD"), null);
  assert.equal(readDate("03/2025", "MM/YYYY").precision, "month");
});
test("the calendar knows Semana Santa, year end and Costa Rica time", () => {
  assert.deepEqual([C.easter(2025), C.easter(2026), C.easter(2027)], ["2025-04-20", "2026-04-05", "2027-03-28"]);
  assert.equal(C.season("2026-04-02T18:00:00Z"), "semana_santa");
  assert.equal(C.season("2026-01-01T03:00:00Z"), "year_end");
  assert.equal(C.season("2026-07-25T18:00:00Z"), "holiday");
  assert.equal(C.season("2026-06-06T18:00:00Z"), "weekend");
  assert.equal(C.month("2026-02-01T03:00:00Z"), "2026-01"); assert.equal(C.hour("2026-02-01T21:00:00Z"), "h15");
  assert.equal(C.fromField(C.toField("2026-02-01T21:00:00Z")), "2026-02-01T15:00:00-06:00");
});
