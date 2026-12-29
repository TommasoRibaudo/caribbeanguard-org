import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { localDb, migrate } from "../../server/reports/db.js";
import { createApi } from "../../server/reports/handlers.js";
import { loadMembers, roleFor } from "../../server/reports/members.js";
import { cleanCode, initials, makeCodes, readSession, signSession } from "../../server/reports/codes.js";

const secret = "test-secret-test-secret-test-secret-1";
let db, api, clock;
const MEMBERS = [{ name: "Core One", initials: "CO", role: "core", code: "CO11" }, { name: "Guard Two", initials: "GT", role: "guard", code: "GT22" }];
before(async () => { db = await localDb(); await migrate(db); await loadMembers(db, secret, MEMBERS); api = createApi({ db, secret, now: () => clock ?? Date.now() }); });
after(() => db.close());

let ip = 0;
async function call(method, path, body, { cookie, from = "10.0.0." + ++ip, headers = {} } = {}) {
  const res = await api(new Request("https://cg.test" + path, { method, headers: { host: "cg.test", "x-real-ip": from, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: res.status, body: await res.json(), cookie: res.headers.get("set-cookie") };
}
const report = more => ({ id: randomUUID(), kind: "rescue", occurred_at: new Date(Date.now() - 3600e3).toISOString(), station: "12", people: 2, cause: "rip_current", helpers: ["passerby"], equipment: "yes", ...more });
const signIn = async code => (await call("POST", "/api/session", { code })).cookie.split(";")[0];

test("a report without a code waits, a report with a code counts and signs the phone in", async () => {
  const a = await call("POST", "/api/reports", report());
  assert.deepEqual([a.status, a.body.status, a.body.member, a.cookie], [201, "pending", null, null]);
  const b = await call("POST", "/api/reports", report({ code: "gt-22" }));
  assert.deepEqual([b.status, b.body.status, b.body.member.name], [201, "counted", "Guard Two"]);
  assert.match(b.cookie, /HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/);
  const c = await call("POST", "/api/reports", report(), { cookie: b.cookie.split(";")[0] });
  assert.equal(c.body.status, "counted");
});
test("sending the same report twice stores it once", async () => {
  const r = report(); await call("POST", "/api/reports", r);
  const again = await call("POST", "/api/reports", r);
  assert.equal(again.status, 200);
  assert.equal((await db.query("select count(*)::int n from raw_reports where source_ref=$1", [r.id])).rows[0].n, 1);
});
test("the code is never stored, in the report or in the member list", async () => {
  const r = report({ code: "GT22" }); await call("POST", "/api/reports", r);
  const { payload } = (await db.query("select payload from raw_reports where source_ref=$1", [r.id])).rows[0];
  assert.ok(!("code" in payload)); assert.equal(payload.cause, "rip_current");
  assert.ok(!JSON.stringify((await db.query("select * from members")).rows).includes("GT22"));
});
test("a wrong code saves nothing", async () => {
  const r = report({ code: "GT99" }), a = await call("POST", "/api/reports", r);
  assert.deepEqual([a.status, a.body.error], [401, "code"]);
  assert.equal((await db.query("select 1 from raw_reports where source_ref=$1", [r.id])).rows.length, 0);
});
test("station fills in beach and position, and nonsense is refused by field", async () => {
  const r = report({ station: "19", beach: "Manzanillo" }); await call("POST", "/api/reports", r);
  const e = (await db.query("select e.beach, e.lat from events e join raw_reports r on r.id=e.raw_id where source_ref=$1", [r.id])).rows[0];
  assert.equal(e.beach, "Chiquita"); assert.ok(e.lat > 9);
  const bad = await call("POST", "/api/reports", report({ kind: "x", station: "99", people: 0, helpers: ["me"], cause: "y", occurred_at: new Date(Date.now() + 864e5).toISOString() }));
  assert.equal(bad.status, 422);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ["cause", "helpers", "kind", "occurred_at", "people", "station"]);
  assert.equal((await call("POST", "/api/reports", report({ station: null }))).body.fields.beach, "missing");
});
test("only a signed in guard can read, only the core team can review", async () => {
  assert.equal((await call("GET", "/api/reports")).status, 401);
  const guard = await signIn("GT22"), core = await signIn("CO11");
  const seen = await call("GET", "/api/reports", undefined, { cookie: guard });
  assert.equal(seen.status, 200);
  const waiting = seen.body.events.find(e => e.status === "pending");
  assert.equal((await call("PATCH", "/api/reports", { id: waiting.id, action: "count" })).status, 401);
  assert.equal((await call("PATCH", "/api/reports", { id: waiting.id, action: "count" }, { cookie: guard })).status, 403);
  assert.equal((await call("PATCH", "/api/reports", { id: waiting.id, action: "discard" }, { cookie: core })).body.status, "discarded");
  assert.ok(!(await call("GET", "/api/reports", undefined, { cookie: guard })).body.events.some(e => e.id === waiting.id));
  assert.equal((await call("PATCH", "/api/reports", { id: waiting.id, action: "reopen" }, { cookie: core })).body.status, "pending");
  assert.equal((await db.query("select count(*)::int n from event_log where event_id=$1", [waiting.id])).rows[0].n, 2);
});
test("guessing is stopped per connection, and per initials across many connections", async () => {
  await db.query("delete from attempts");
  const tries = []; for (let i = 0; i < 7; i++) tries.push((await call("POST", "/api/session", { code: "ZZ" + (10 + i) }, { from: "9.9.9.9" })).status);
  assert.deepEqual(tries, [401, 401, 401, 401, 401, 429, 429]);
  await db.query("delete from attempts");
  const burst = await Promise.all(Array.from({ length: 40 }, (_, i) => call("POST", "/api/session", { code: "GT" + (50 + i) }, { from: "8.8.8." + i })));
  assert.ok(burst.filter(r => r.status === 401).length <= 10, "all at once");
  await db.query("delete from attempts");
  const spread = []; for (let i = 0; i < 20; i++) spread.push((await call("POST", "/api/session", { code: "GT" + (50 + i) }, { from: "8.8.9." + i })).status);
  assert.equal(spread.filter(s => s === 401).length, 10, "one after another");
  assert.equal((await call("POST", "/api/session", { code: "GT22" })).status, 429, "even the right code waits");
  assert.equal((await call("POST", "/api/reports", report())).status, 201, "reporting without a code still works");
  await db.query("update attempts set at = at - interval '25 hours'");
  assert.equal((await call("POST", "/api/session", { code: "GT22" })).status, 200, "refused tries did not extend the wait");
  await db.query("delete from attempts");
});
test("right codes do not use up the limit", async () => {
  for (let i = 0; i < 12; i++) assert.equal((await call("POST", "/api/session", { code: "CO11" }, { from: "7.7.7.7" })).status, 200);
});
test("floods without a code are stopped", async () => {
  let last; for (let i = 0; i < 31; i++) last = await call("POST", "/api/reports", report(), { from: "6.6.6.6" });
  assert.equal(last.status, 429);
});
test("a session cannot be forged, expires, and ends when the code is replaced", async () => {
  const good = signSession(secret, { id: 1, session_epoch: 1 });
  assert.equal(readSession(secret, good).m, 1);
  const [body, mac] = good.split("."), forged = Buffer.from(JSON.stringify({ m: 2, e: 1, x: 9e15 })).toString("base64url") + "." + mac;
  assert.equal(readSession(secret, forged), null); assert.equal(readSession("another-secret", good), null); assert.equal(readSession(secret, body), null);
  const cookie = await signIn("GT22");
  clock = Date.now() + 31 * 864e5; assert.equal((await call("GET", "/api/reports", undefined, { cookie })).status, 401); clock = undefined;
  assert.equal((await call("GET", "/api/reports", undefined, { cookie })).status, 200);
  await loadMembers(db, secret, [{ ...MEMBERS[1], code: "GT33" }]);
  assert.equal((await call("GET", "/api/reports", undefined, { cookie })).status, 401);
});
test("other websites, wrong types and oversized bodies are refused", async () => {
  for (const origin of ["https://evil.test", "null"]) assert.equal((await call("POST", "/api/reports", report(), { headers: { origin } })).status, 403);
  assert.equal((await call("POST", "/api/reports", report(), { headers: { origin: "https://cg.test" } })).status, 201);
  assert.equal((await call("POST", "/api/reports", JSON.stringify(report()), { headers: { "content-type": "text/plain" } })).status, 415);
  assert.equal((await call("POST", "/api/reports", report({ note: "x".repeat(9000) }))).status, 413);
  assert.equal((await call("POST", "/api/reports", "{")).status, 400);
  assert.equal((await call("PUT", "/api/reports", {})).status, 405);
});
test("initials skip nicknames and accents, and three people named MG get three codes", () => {
  assert.deepEqual(["Andrés “Tapas” Hernández", "AJ Smith", "Georgina De Puch", "Elías Brown"].map(initials), ["AH", "AJS", "GDP", "EB"]);
  const codes = makeCodes(Array(90).fill("Mike Geist")).map(c => c.code);
  assert.equal(new Set(codes).size, 90); assert.ok(codes.every(c => /^MG[1-9]\d$/.test(c)));
  assert.throws(() => makeCodes(Array(91).fill("Mike Geist")), /No free code/);
  assert.equal(cleanCode(" mg-42 "), "MG42");
});
test("leaders on the team page are core, lifeguards are not", () => {
  assert.deepEqual(["Fundador y Presidente", "Vicepresidente", "Jefa de Patrullajes, Guardavidas"].map(roleFor), ["core", "core", "core"]);
  assert.equal(roleFor("Guardavidas e Instructora de Natación"), "guard");
});
