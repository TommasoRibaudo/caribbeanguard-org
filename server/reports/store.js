/* Every write to raw_reports and events goes through here. */
import { EVENT_FIELDS } from "./validate.js";

/* First arrival wins: a phone that resends after losing signal gets the same report back. */
export async function addReport(db, { source, ref, payload, event, status, memberId = null }) {
  return db.tx(async t => {
    const raw = await t.query("insert into raw_reports (source, source_ref, payload, member_id) values ($1,$2,$3::jsonb,$4) on conflict (source, source_ref) do nothing returning id",
      [source, ref, JSON.stringify(payload), memberId]);
    if (!raw.rows.length) {
      const old = await t.query("select e.id, e.status from events e join raw_reports r on r.id = e.raw_id where r.source=$1 and r.source_ref=$2 order by e.seq limit 1", [source, ref]);
      return { ...old.rows[0], repeated: true };
    }
    const row = await putEvent(t, raw.rows[0].id, 0, event, { status, memberId });
    return { ...row, repeated: false };
  });
}

/* Importing again rewrites what we understood and keeps what a person decided. */
export async function putEvent(t, rawId, seq, event, { status, memberId = null, extra = {} }) {
  const cols = [...EVENT_FIELDS, "status", "member_id", "extra"];
  const values = [...EVENT_FIELDS.map(f => event[f]), status, memberId, JSON.stringify(extra)];
  const sql = `insert into events (raw_id, seq, ${cols.join(", ")}) values ($1, $2, ${cols.map((_, i) => "$" + (i + 3)).join(", ")})
    on conflict (raw_id, seq) do update set ${[...EVENT_FIELDS, "extra"].map(c => `${c} = case when events.edited_at is null then excluded.${c} else events.${c} end`).join(", ")},
      status = case when events.reviewed_by is null then excluded.status else events.status end
    returning id, status`;
  return (await t.query(sql, [rawId, seq, ...values])).rows[0];
}

export async function addShift(db, { source, ref, payload, shift, memberId = null }) {
  return db.tx(async t => {
    const raw = await t.query("insert into raw_reports (source, source_ref, payload, member_id) values ($1,$2,$3::jsonb,$4) on conflict (source, source_ref) do nothing returning id",
      [source, ref, JSON.stringify(payload), memberId]);
    const cols = "s.id::int, s.started_at, s.ended_at, s.beach, s.guards, s.member_id, s.removed_at";
    if (!raw.rows.length) return { ...(await t.query(`select ${cols} from shifts s join raw_reports r on r.id = s.raw_id where r.source=$1 and r.source_ref=$2`, [source, ref])).rows[0], repeated: true };
    const row = await t.query(`insert into shifts as s (raw_id, started_at, ended_at, beach, guards, member_id) values ($1,$2,$3,$4,$5,$6) returning ${cols}`,
      [raw.rows[0].id, shift.started_at, shift.ended_at, shift.beach, shift.guards, memberId]);
    return { ...row.rows[0], repeated: false };
  });
}
