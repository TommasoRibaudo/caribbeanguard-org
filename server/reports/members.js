import { hashCode } from "./codes.js";
/* Who can approve: the people whose public title says they lead (founders,
   president and vice, heads of area). Everyone else can report and look. */
export const roleFor = title => /fundador|president|vicepresident|\bjef[ea]\b/i.test(title) ? "core" : "guard";

/* Adds or replaces codes. A replaced code signs that person out everywhere. */
export async function loadMembers(db, secret, list) {
  await db.tx(async t => {
    for (const m of list) await t.query(`insert into members (name, initials, role, code_hash) values ($1,$2,$3,$4)
      on conflict (name) do update set initials=excluded.initials, role=excluded.role, code_hash=excluded.code_hash, active=true,
        session_epoch = members.session_epoch + case when members.code_hash = excluded.code_hash then 0 else 1 end`,
      [m.name, m.initials, m.role, hashCode(secret, m.code)]);
  });
}
