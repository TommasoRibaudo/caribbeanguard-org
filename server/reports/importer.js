import { transformRow } from "./transform.js";
import { putEvent } from "./store.js";
import { plain } from "./validate.js";

/* Reads every row first. With commit=false nothing is written. */
export async function importRows(db, rows, mapping, { commit = false } = {}) {
  if (!mapping.source || mapping.source === "form") throw new Error('Give the mapping its own "source" name.');
  const seen = new Map(), read = rows.map((original, i) => {
    const row = Object.fromEntries(Object.entries(original).map(([k, v]) => [k, plain(v)]));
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
      for (const i of r.items) await putEvent(t, raw.id, i.seq, i.event, { status: mapping.status || "pending", extra: i.extra });
      // Gone from the file: removed, unless a person already decided on it.
      const gone = [raw.id, r.items.map(i => i.seq)];
      await t.query("delete from events where raw_id=$1 and seq <> all($2::int[]) and reviewed_by is null and edited_at is null", gone);
      const { rows: kept } = await t.query("select kind, quantity from events where raw_id=$1 and seq <> all($2::int[])", gone);
      if (kept.length) report.problems.push({ line: r.line, problems: kept.map(e => `${e.kind} ${e.quantity} is no longer in the file, but a person reviewed it, so it was kept`) });
      // Hours that can no longer be read leave too, unless a person already removed that patrol.
      if (!r.shift) {
        await t.query("delete from shifts where raw_id=$1 and removed_at is null", [raw.id]);
        const { rows: held } = await t.query("select 1 from shifts where raw_id=$1", [raw.id]);
        if (held.length) report.problems.push({ line: r.line, problems: ["the patrol is no longer in the file, but a person removed it, so that was kept"] });
      }
      else await t.query(`insert into shifts (raw_id, started_at, ended_at, station, beach, guards) values ($1,$2,$3,$4,$5,$6) on conflict (raw_id, seq) do update
        set started_at=excluded.started_at, ended_at=excluded.ended_at, station=excluded.station, beach=excluded.beach, guards=excluded.guards`, [raw.id, r.shift.started_at, r.shift.ended_at, r.shift.station, r.shift.beach, r.shift.guards]);
    }
  });
  return report;
}
