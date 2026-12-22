/* Sea and wind context for one beach, and the guard's report for today.

   RAW CONTEXT, NEVER A RATING. Nothing here changes a danger level or an
   instruction: swell and wind thresholds for this coast are uncalibrated (see
   docs/design/2026-12-16-rip-risk-hypothesis.md). No level words, no danger
   colours. These functions only turn model numbers into things a reader on the
   sand can use: where the swell comes from relative to THIS beach, whether the
   models agree, and whether a guard's report is still current. */
(function (root) {
  'use strict';
  const finite = v => typeof v === 'number' && Number.isFinite(v);

  /* The bearing each beach faces, sand to sea, in compass degrees. Derived by
     tools/shore_normals.mjs from the shoreline in data/zones-geometry.json and
     the offshore line in data/coast-bands.geojson; the sea-tiles test
     recomputes them and fails if they drift. */
  const normals = Object.freeze({
    'cg:zone/playa-negra': 12, 'cg:zone/salsa-brava': 329, 'cg:zone/cocles': 38,
    'cg:zone/chiquita': 15, 'cg:zone/punta-uva': 351,
    'cg:beach/playa-grande': 35, 'cg:beach/manzanillo': 338
  });

  /* Wave models requested separately, so one failing never blanks the other.
     ECMWF WAM 0.25 is not here: on 2026-12-16 it returned no swell partition
     at this point (all swell fields null), so it could never take part. */
  const models = Object.freeze([
    Object.freeze({id: 'meteofrance_wave', name: 'MFWAM'}),
    Object.freeze({id: 'ncep_gfswave025', name: 'GFS-Wave'})
  ]);

  /* Past these, models "disagree" and the tile shows a range, not a number.
     0.5 m and 2 s are the 2026-12-16 weather review's cut points; 45 degrees is
     half of the 90 that separates head-on from side-on. */
  const tolerance = Object.freeze({swell: 0.5, period: 2, swellFrom: 45});

  /* Angle between where something comes FROM and the way the beach faces.
     0 = straight at the beach from the sea, 180 = from behind, off the land. */
  function angleOff(from, normal) {
    if (!finite(from) || !finite(normal)) return null;
    const d = Math.abs((((from - normal) % 360) + 540) % 360 - 180);
    return d;
  }
  /* Three words, cut at 60 and 120 degrees: within 60 of the normal it comes
     from the sea onto the beach; past 120 it comes off the land. */
  function relation(from, normal) {
    const off = angleOff(from, normal);
    if (off === null) return null;
    return off <= 60 ? 'onshore' : off >= 120 ? 'offshore' : 'side';
  }

  function circularMean(values) {
    const s = values.reduce((a, v) => a + Math.sin(v * Math.PI / 180), 0);
    const c = values.reduce((a, v) => a + Math.cos(v * Math.PI / 180), 0);
    return ((Math.atan2(s, c) * 180 / Math.PI) + 360) % 360;
  }
  /* What the models say together. n = how many answered. A single answer is
     never "agreement": the caller must say only one model answered. */
  function spread(values, tol, circular = false) {
    const v = values.filter(finite);
    if (!v.length) return {n: 0, min: null, max: null, mid: null, disagree: false};
    if (circular) {
      const mid = circularMean(v);
      const width = Math.max(...v.map(x => angleOff(x, mid))) * 2;
      return {n: v.length, min: null, max: null, mid, width, disagree: v.length > 1 && width > tol};
    }
    const min = Math.min(...v), max = Math.max(...v);
    return {n: v.length, min, max, mid: v.reduce((a, x) => a + x, 0) / v.length,
      disagree: v.length > 1 && max - min > tol + 1e-9};   // 2.2 - 1.7 is 0.5000000000000002
  }

  const storms = new Set([95, 96, 97, 99]);
  /* Thunderstorm in the next `hours` hours: true, false, or null when any of
     those hours is missing. A gap is never read as "no storm". */
  function stormSoon(hourly, now = Date.now() / 1000, hours = 3) {
    if (!Array.isArray(hourly?.time)) return null;
    const start = Math.floor(now / 3600) * 3600;
    let seen = 0, storm = false;
    for (let h = 0; h < hours; h++) {
      const i = hourly.time.indexOf(start + h * 3600);
      const code = i >= 0 ? hourly.weather_code?.[i] : null;
      if (!finite(code)) continue;
      seen++;
      if (storms.has(code)) storm = true;
    }
    if (storm) return true;
    return seen === hours ? false : null;
  }
  /* 24 hourly storm flags from the next hour: true, false or null per hour. */
  function stormHours(hourly, now = Date.now() / 1000, count = 24) {
    const start = Math.ceil(now / 3600) * 3600;
    return Array.from({length: count}, (_, n) => {
      const i = Array.isArray(hourly?.time) ? hourly.time.indexOf(start + n * 3600) : -1;
      const code = i >= 0 ? hourly.weather_code?.[i] : null;
      return finite(code) ? storms.has(code) : null;
    });
  }

  /* A guard's report for today: {notice, by, org, at, flag?, note?}.
     current  signed, dated, not in the future, younger than validHours.
     expired  older than validHours: it must NOT render as today's report.
     invalid  unknown notice, no signer, a bad or future date.
     none     no report. */
  const NOTICES = new Set(['no-swim', 'care', 'normal']);
  const FLAGS = new Set(['red', 'yellow', 'green', 'purple']);
  function report(today, now = Date.now(), validHours = 12) {
    if (!today) return {state: 'none'};
    const at = Date.parse(today.at);
    if (!NOTICES.has(today.notice) || !today.by || !today.org || !Number.isFinite(at)) return {state: 'invalid'};
    if (at > now + 5 * 60000) return {state: 'invalid'};
    const expires = at + validHours * 3600000;
    if (now >= expires) return {state: 'expired', at, expires};
    return {state: 'current', at, expires, notice: today.notice, by: today.by, org: today.org,
      flag: FLAGS.has(today.flag) ? today.flag : null,
      note: today.note && typeof today.note === 'object' ? today.note : null};
  }

  root.CGSea = Object.freeze({normals, models, tolerance, angleOff, relation, spread, stormSoon, stormHours, report});
})(typeof window === 'undefined' ? globalThis : window);
