/* The reports API. Web-standard Request in, Response out, so the same code runs
   on the host, in the local server and in tests. */
import { COOKIE, cleanCode, hashCode, keyed, readSession, sessionCookie, signSession } from "./codes.js";
import { UUID, checkEvent } from "./validate.js";
import { addReport } from "./store.js";

const MAX_BODY = 8192;
const LIMITS = {
  codeByAddress: [5, 15 * 60],      // wrong codes from one connection
  codeByInitials: [10, 24 * 3600],  // wrong codes against one set of initials, from anywhere
  reportByAddress: [30, 3600]       // reports without a code from one connection
};
const json = (status, body, headers = {}) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const problem = (status, code, more = {}, headers) => json(status, { error: code, ...more }, headers);
class Stop extends Error { constructor(response) { super("stop"); this.response = response; } }

const address = req => req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
const isSecure = req => new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";

/* Recorded first, then counted, so parallel guesses cannot slip under the limit.
   A refused try is taken back out: guessing on cannot keep a guard locked out. */
async function spend(db, bucket, [max, seconds]) {
  await db.query("delete from attempts where at < now() - interval '2 days'");
  const { rows } = await db.query("insert into attempts (bucket) values ($1) returning id", [bucket]);
  const seen = await db.query("select count(*)::int as n from attempts where bucket=$1 and at > now() - make_interval(secs => $2)", [bucket, seconds]);
  const ok = seen.rows[0].n <= max;
  if (!ok) await db.query("delete from attempts where id=$1", [rows[0].id]);
  return { ok, id: rows[0].id, retry: seconds };
}
async function readBody(req) {
  // A form on another website cannot send JSON or this origin.
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) throw new Stop(problem(403, "origin"));
  if (!(req.headers.get("content-type") || "").startsWith("application/json")) throw new Stop(problem(415, "json_only"));
  if (Number(req.headers.get("content-length")) > MAX_BODY) throw new Stop(problem(413, "too_large"));
  const text = await req.text();
  if (text.length > MAX_BODY) throw new Stop(problem(413, "too_large"));
  try { const b = JSON.parse(text); if (b && typeof b === "object" && !Array.isArray(b)) return b; } catch { /* below */ }
  throw new Stop(problem(400, "bad_json"));
}

export function createApi({ db, secret, now = () => Date.now() }) {
  const me = m => ({ name: m.name, role: m.role });

  async function byCookie(req) {
    const token = (req.headers.get("cookie") || "").split(/;\s*/).find(c => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
    const s = readSession(secret, token, now());
    if (!s) return null;
    const { rows } = await db.query("select id, name, role, session_epoch from members where id=$1 and active and session_epoch=$2", [s.m, s.e]);
    return rows[0] || null;
  }
  async function byCode(req, input) {
    const code = cleanCode(input), letters = code.replace(/\d+$/, "");
    const a = await spend(db, keyed(secret, "code-address", address(req)), LIMITS.codeByAddress);
    const b = await spend(db, keyed(secret, "code-initials", letters), LIMITS.codeByInitials);
    if (!a.ok || !b.ok) throw new Stop(problem(429, "too_many_codes", {}, { "retry-after": String(a.ok ? b.retry : a.retry) }));
    const { rows } = await db.query("select id, name, role, session_epoch from members where code_hash=$1 and active", [hashCode(secret, code)]);
    if (!rows.length) throw new Stop(problem(401, "code"));
    await db.query("delete from attempts where id = any($1::bigint[])", [[a.id, b.id]]);
    return rows[0];
  }
  const cookieFor = (req, m) => ({ "set-cookie": sessionCookie(m ? signSession(secret, m, now()) : "", isSecure(req)) });
  const guard = async (req, role) => {
    const m = await byCookie(req);
    if (!m) throw new Stop(problem(401, "sign_in"));
    if (role === "core" && m.role !== "core") throw new Stop(problem(403, "core_only"));
    return m;
  };

  const routes = {
    "GET /api/status": async () => { await db.query("select 1 from events limit 1"); return json(200, { ready: true }); },

    "GET /api/session": async req => json(200, { member: await byCookie(req).then(m => m && me(m)) }),
    "POST /api/session": async req => { const m = await byCode(req, (await readBody(req)).code); return json(200, { member: me(m) }, cookieFor(req, m)); },
    "DELETE /api/session": async req => json(200, { member: null }, cookieFor(req, null)),

    "POST /api/reports": async req => {
      const body = await readBody(req);
      if (!UUID.test(body.id || "")) return problem(422, "fields", { fields: { id: "format" } });
      const { event, errors } = checkEvent(body, now());
      if (!errors && !event.station && !event.beach) return problem(422, "fields", { fields: { beach: "missing" } });
      if (errors) return problem(422, "fields", { fields: errors });
      const typed = cleanCode(body.code);
      const member = typed ? await byCode(req, typed) : await byCookie(req);
      if (!member) {
        const s = await spend(db, keyed(secret, "report-address", address(req)), LIMITS.reportByAddress);
        if (!s.ok) return problem(429, "too_many_reports", {}, { "retry-after": String(s.retry) });
      }
      // The code is a password. It never reaches the stored copy.
      const { code: _code, ...payload } = body;
      const saved = await addReport(db, { source: "form", ref: body.id.toLowerCase(), payload, event, status: member ? "counted" : "pending", memberId: member?.id });
      return json(saved.repeated ? 200 : 201, { status: saved.status, member: member && me(member) }, typed ? cookieFor(req, member) : {});
    },

    "GET /api/reports": async req => {
      const m = await guard(req);
      const { rows } = await db.query(`select e.id::int, e.kind, e.severity, e.occurred_at, e.time_precision, e.station, e.beach, e.helpers, e.equipment, e.people, e.quantity,
          e.cause, e.note, e.status, r.source, g.name as reported_by
        from events e join raw_reports r on r.id = e.raw_id left join members g on g.id = e.member_id
        where e.status <> 'discarded' order by e.occurred_at desc, e.id desc limit 10001`);
      return json(200, { member: me(m), sample: rows.some(r => r.source === "sample"), complete: rows.length <= 10000, events: rows.slice(0, 10000) });
    },
    "PATCH /api/reports": async req => {
      const m = await guard(req, "core"), b = await readBody(req);
      const status = { count: "counted", discard: "discarded", reopen: "pending" }[b.action];
      if (!status || !Number.isInteger(b.id)) return problem(422, "fields", { fields: { action: "unknown" } });
      if (b.severity != null && !["minor", "serious"].includes(b.severity)) return problem(422, "fields", { fields: { severity: "unknown" } });
      const done = await db.tx(async t => {
        const old = (await t.query("select status, severity from events where id=$1 for update", [b.id])).rows[0];
        if (!old) return null;
        await t.query("update events set status=$2, severity=coalesce($3, severity), reviewed_by=$4, reviewed_at=now() where id=$1", [b.id, status, b.severity ?? null, m.id]);
        await t.query("insert into event_log (event_id, member_id, action, before) values ($1,$2,$3,$4::jsonb)", [b.id, m.id, b.action, JSON.stringify(old)]);
        return { id: b.id, status };
      });
      return done ? json(200, done) : problem(404, "not_found");
    }
  };

  return async function handle(req) {
    const path = new URL(req.url).pathname.replace(/\/$/, "");
    const run = routes[`${req.method} ${path}`];
    if (!run) return problem(Object.keys(routes).some(r => r.endsWith(" " + path)) ? 405 : 404, "no_route");
    try { return await run(req); }
    catch (e) {
      if (e instanceof Stop) return e.response;
      console.error("reports:", req.method, path, e.code || e.name, e.message);
      return problem(500, "server");
    }
  };
}
