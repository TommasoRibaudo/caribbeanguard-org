/* Reports for every 100 hours of patrol. A patrolled beach always reports more,
   so a count alone says where the guards are, not where the danger is.

   Hours are hours with at least one patrol on that beach: two patrols at the
   same time are one hour, not two. Only reports that happened during a patrol
   enter the rate, because the rest has no hours to compare with. */
(function (root) {
  "use strict";
  const C = root.CGCalendar, QUARTER = 9e5, HOUR = 36e5;
  const MIN_HOURS = 20; // under this one report moves the rate too much to read it
  function build(shifts) {
    const quarters = new Set(), days = new Set(), hours = new Map();
    for (const s of shifts) if (s.beach) for (let q = Math.round(Date.parse(s.started_at) / QUARTER), end = Math.round(Date.parse(s.ended_at) / QUARTER); q < end; q++) {
      const key = s.beach + "|" + q; if (quarters.has(key)) continue;
      quarters.add(key);
      const h = Math.floor(q * QUARTER / HOUR), k = s.beach + "|" + h, row = hours.get(k);
      if (row) { row.hours += .25; continue; }
      const at = new Date(h * HOUR).toISOString(), day = C.day(at);
      days.add(s.beach + "|" + day);
      hours.set(k, { beach: s.beach, occurred_at: at, time_precision: "minute", first: day, last: day, month: C.month(at), hour: C.hour(at), season: C.season(at), hours: .25 });
    }
    const during = e => e.time_precision === "minute" ? quarters.has(e.beach + "|" + Math.floor(Date.parse(e.occurred_at) / QUARTER)) : e.time_precision === "day" && days.has(e.beach + "|" + e.first);
    return { rows: [...hours.values()], during };
  }
  /* events and rows arrive already filtered. Highest rate first, beaches short of hours last. */
  function rates(events, rows, during) {
    const by = new Map(), at = b => by.get(b) || by.set(b, { beach: b, hours: 0, reports: 0 }).get(b);
    for (const r of rows) at(r.beach).hours += r.hours;
    for (const e of events) if (during(e) && by.has(e.beach)) at(e.beach).reports += e.quantity;
    return [...by.values()].map(x => ({ ...x, rate: x.hours >= MIN_HOURS ? x.reports / x.hours * 100 : null })).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.hours - a.hours);
  }
  root.CGHours = Object.freeze({ build, rates, MIN_HOURS });
})(typeof window === "undefined" ? globalThis : window);
