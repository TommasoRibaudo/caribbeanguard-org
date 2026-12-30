/* Invented reports for local work, always marked source "sample" so the map can
   say so. Same numbers every run. Never load these into the hosted database. */
import { addReport, addShift } from "../../server/reports/store.js";
import { checkEvent } from "../../server/reports/validate.js";
import "../../web/stations.js";
const DAY = 864e5;
export async function addSample(db, count = 180, until = Date.now()) {
  let s = 20261229; const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = pairs => { let x = r() * pairs.reduce((a, p) => a + p[1], 0); return pairs.find(p => (x -= p[1]) < 0)?.[0] ?? pairs[0][0]; };
  const stations = globalThis.CGStations.rows.filter(globalThis.CGStations.isPublic);
  const weight = { Cocles: 9, Chiquita: 3, "Salsa Brava": 3, "Playa Negra": 1.5, "Playa Grande": 2, Manzanillo: 2 };
  for (let i = 0; i < count; i++) {
    let at; do { at = new Date(until - r() * 365 * 864e5); } while (r() > ([0, 1, 11].includes(at.getUTCMonth()) ? 1 : [2, 3, 6].includes(at.getUTCMonth()) ? .75 : .4));
    at.setUTCHours(6 + pick([[7, 1], [9, 3], [11, 5], [13, 8], [15, 7], [17, 2]]) + (r() < .5 ? 1 : 0), Math.floor(r() * 60), 0, 0);
    if (at > until) at = new Date(at - 864e5);
    const kind = pick([["prevention", 11], ["incident", 4], ["rescue", 3]]);
    const cause = kind === "incident" ? pick([["sting", 4], ["wound", 4], ["injury", 3], ["heat", 2], ["unknown", 1]]) : pick([["rip_current", 9], ["waves", 4], ["reef", 2], ["other", 1]]);
    const off = r() < .1, helper = pick([["patrol", 6], ["mobile", 2], ["off_duty", 2], ["passerby", 3]]);
    const { event, errors } = checkEvent({ kind, cause, occurred_at: at.toISOString(), helpers: [helper], people: 1 + Math.floor(r() * (kind === "prevention" ? 6 : 2)),
      equipment: kind === "rescue" && r() < .6 ? "yes" : "no", severity: kind === "incident" ? (r() < .2 ? "serious" : "minor") : null,
      ...(off ? { beach: "Punta Uva" } : { station: pick(stations.map(x => [x.n, weight[x.beach]])) }) }, until + 1);
    if (errors) throw new Error(JSON.stringify(errors));
    await addReport(db, { source: "sample", ref: String(i), payload: { sample: true }, event, status: helper === "passerby" && r() < .3 ? "pending" : "counted" });
  }
  // Cocles is patrolled most, so it also reports most. The rates show the difference.
  const often = { Cocles: .8, Chiquita: .25, "Playa Negra": .2, "Salsa Brava": .1, "Playa Grande": .12, Manzanillo: .15 };
  const start = Math.floor((until - 6 * 3600e3) / DAY) * DAY + 6 * 3600e3; // midnight in Costa Rica
  for (let d = 1; d < 365; d++) for (const [beach, p] of Object.entries(often)) if (r() < p) {
    const from = start - d * DAY + (8 + Math.floor(r() * 3)) * 3600e3, shift = { started_at: new Date(from).toISOString(), ended_at: new Date(from + (5 + Math.floor(r() * 4)) * 3600e3).toISOString(), beach, guards: 1 + Math.floor(r() * 3) };
    await addShift(db, { source: "sample", ref: `shift ${d} ${beach}`, payload: { sample: true }, shift });
  }
}
