import { transformRow } from "./transform.js";
import { putEvent } from "./store.js";

/* Reads every row first. With commit=false nothing is written. */
export async function importRows(db, rows, mapping, { commit = false } = {}) {
  if (!mapping.source || mapping.source === "form") throw new Error('Give the mapping its own "source" name.');
  const seen = new Map(), read = rows.map((row, i) => {
    const r = transformRow(row, mapping);
    // Two identical rows are two events, so the second needs its own reference.
    const n = (seen.get(r.ref) || 0) + 1; seen.set(r.ref, n);
    if (n > 1) { if (mapping.id) r.problems.push(`id: "${r.ref}" appears twice`); r.ref += "#" + n; }
    return { line: i + 2, row, ...r };
  });
  const events = read.flatMap(r => r.items.map(i => i.event));
  const by = {}; for (const e of events) by[e.kind] = (by[e.kind] || 0) + e.quantity;
  const report = { rows: rows.length, events: events.length, shifts: read.filter(r => r.shift).length, totals: by,
    problems: read.filter(r => r.problems.length).map(r => ({ line: r.line, problems: r.problems })), kept: [...new Set(read.flatMap(r => r.items.flatMap(i => Object.keys(i.extra))))] };
  if (commit) await db.tx(async t => {
    for (const r of read) {
      const { rows: [raw] } = await t.query(`insert into raw_reports (source, source_ref, payload) values ($1,$2,$3::jsonb)
        on conflict (source, source_ref) do update set payload=excluded.payload returning id`, [mapping.source, r.ref, JSON.stringify(r.row)]);
      for (const [seq, i] of r.items.entries()) await putEvent(t, raw.id, seq, i.event, { status: mapping.status || "pending", extra: i.extra });
      await t.query("delete from events where raw_id=$1 and seq >= $2", [raw.id, r.items.length]);
      await t.query("delete from shifts where raw_id=$1", [raw.id]);
      if (r.shift) await t.query("insert into shifts (raw_id, started_at, ended_at, station, beach, guards) values ($1,$2,$3,$4,$5,$6)", [raw.id, r.shift.started_at, r.shift.ended_at, r.shift.station, r.shift.beach, r.shift.guards]);
    }
  });
  return report;
}
