/* The beach sheet's middle (2026-12-16): Hoy en la playa, Mar y viento.
   Shore-relative direction, model spread, guard report expiry, stale tiles.
   The rules under test, not the strings: a stale number never shows, one
   model is never shown as agreement, an expired report never reads as today. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {computeNormals} from '../shore_normals.mjs';

await import('../../web/forecast.js');
await import('../../web/seastate.js');
await import('../../web/danger.js');
const {CGSea, CGForecast, CGDanger} = globalThis;
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slice = (from, to) => {
  const start = html.indexOf(from);
  assert.notEqual(start, -1, `${from} is in the map`);
  return html.slice(start, html.indexOf(to, start) + to.length);
};
const fn = name => slice(`function ${name}(`, '\n}\n');

/* ------------------------------------------------------------ shore normals */

test('every recorded shore normal matches the geometry it was derived from', () => {
  assert.deepEqual({...CGSea.normals}, computeNormals());
});

test('every beach faces the sea, which on this coast is northward', () => {
  for (const [id, bearing] of Object.entries(CGSea.normals)) {
    assert.ok(bearing >= 300 || bearing <= 60, `${id} faces ${bearing}`);
  }
  assert.deepEqual(Object.keys(CGSea.normals).sort(), Object.keys(CGDanger.beaches).sort(), 'one normal per rated beach');
});

test('direction is read relative to the beach, cut at 60 and 120 degrees', () => {
  const n = 38;
  assert.equal(CGSea.relation(38, n), 'onshore');
  assert.equal(CGSea.relation(38 + 60, n), 'onshore');
  assert.equal(CGSea.relation(38 + 61, n), 'side');
  assert.equal(CGSea.relation(38 - 119, n), 'side');
  assert.equal(CGSea.relation(38 + 120, n), 'offshore');
  assert.equal(CGSea.relation(218, n), 'offshore');
  // Across north: a beach facing 351 meets a swell from 10 head-on.
  assert.equal(CGSea.angleOff(10, 351), 19);
  assert.equal(CGSea.relation(10, 351), 'onshore');
  assert.equal(CGSea.relation(null, 351), null);
  // The same swell is head-on at one beach and side-on at another.
  assert.notEqual(CGSea.relation(80, CGSea.normals['cg:zone/cocles']), CGSea.relation(80, CGSea.normals['cg:zone/salsa-brava']));
});

/* ------------------------------------------------------------- model spread */

test('models disagree only past the stated tolerance, and one model never agrees with itself', () => {
  assert.equal(CGSea.spread([1.7, 2.2], 0.5).disagree, false, '0.5 m exactly is within tolerance');
  assert.equal(CGSea.spread([1.7, 2.21], 0.5).disagree, true);
  assert.equal(CGSea.spread([7.6, 9.75], 2).disagree, true);
  const one = CGSea.spread([1.9, null], 0.5);
  assert.equal(one.n, 1); assert.equal(one.disagree, false);
  assert.equal(CGSea.spread([null, undefined], 0.5).n, 0);
  // Circular: 350 and 20 are 30 degrees apart, not 330.
  const dir = CGSea.spread([350, 20], 45, true);
  assert.equal(dir.disagree, false); assert.ok(Math.abs(dir.mid - 5) < 1e-6, `mean of 350 and 20 is 5, got ${dir.mid}`);
  assert.equal(CGSea.spread([10, 70], 45, true).disagree, true);
});

/* ------------------------------------------------------------ tile renderer */

const NOW = Date.now() / 1000;
const HOUR0 = Math.floor(NOW / 3600) * 3600 - 2 * 3600;
const series = (count, f) => Array.from({length: count}, (_, i) => f(i));
function marine({h = 1.8, p = 8, d = 55, rise = 0} = {}) {
  return {time: series(48, i => HOUR0 + i * 3600), swell_wave_height: series(48, i => h + rise * Math.max(0, i - 2)),
    swell_wave_period: series(48, () => p), swell_wave_direction: series(48, () => d)};
}
const wind = (code = 2) => ({time: series(48, i => HOUR0 + i * 3600), wind_speed_10m: series(48, () => 14),
  wind_direction_10m: series(48, () => 40), wind_gusts_10m: series(48, () => 22), weather_code: series(48, () => code)});
const T = {es: {seaDirs: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']}, en: {seaDirs: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']}};
const TILE_FNS = ['seaDir', 'seaModelRows', 'seaChart', 'beachDiagram', 'gustMeter', 'stormIcon', 'seaTile', 'seaState', 'renderSeaTiles'];
function context({models = {}, windHourly = wind(), windFetchedAt = NOW, lang = 'es', today = null, status = 'ok', reviewed = null} = {}) {
  return {CGSea, CGForecast, CGDanger, T, lang, seaModels: models, windHourly, windFetchedAt, forecastBusy: false,
    CGSymbols: {svg: () => ''}, Date, Math, Number, JSON, TODAY_VALID_HOURS: 12, CHARACTER_VALID_DAYS: 365,
    ZONES: [{id: 'cg:zone/cocles', character: {reviewed}, today}], UNASSESSED_BEACHES: [],
    ratingDays: () => [{status}]};
}
const prelude = `${slice('const SEA_SVG_W=', ';\n')}
${slice('const svgText=', ';\n')}
${slice('const WIND_STEPS=', ';')}
${slice('const SEA_REL=', '\n};\n')}
${TILE_FNS.map(fn).join('\n')}`;
function tiles(opts = {}) {
  const ctx = context(opts);
  runInNewContext(`${prelude}\nglobalThis.out = renderSeaTiles(${JSON.stringify(opts.id || 'cg:zone/cocles')});`, ctx);
  return ctx.out;
}
function sources(opts = {}) {
  const ctx = context(opts);
  runInNewContext(`${prelude}
${['localDate', 'fmtDate', 'characterState', 'verdictSource', 'crClock', 'renderSourcesData'].map(fn).join('\n')}
globalThis.out = renderSourcesData('cg:zone/cocles');`, ctx);
  return ctx.out;
}
const tileOf = (out, key) => {
  const m = out.match(new RegExp(`<div class="sea-tile[^"]*" data-tile="${key}">([\\s\\S]*?)</span></div>`));
  assert.ok(m, `tile ${key} rendered`);
  return {html: m[0], value: m[1].match(/<strong class="sea-tile-value">([\s\S]*?)<\/strong>/)[1],
    graphic: m[1].match(/<span class="sea-tile-graphic">([\s\S]*)$/)[1]};
};
// Text a reader sees in the tiles: everything but tags and the chart's own tick and peak labels.
const words = html => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const two = (a, b) => ({meteofrance_wave: {hourly: marine(a), fetchedAt: NOW}, ncep_gfswave025: {hourly: marine(b), fetchedAt: NOW}});

test('every tile has one anatomy: label, big number, graphic, and no caption', () => {
  const out = tiles({models: two({h: 1.8}, {h: 2.0})});
  for (const key of ['swell', 'period', 'swellFrom', 'wind', 'gust', 'storm']) {
    const t = tileOf(out, key);
    assert.match(t.html, /^<div class="sea-tile[^"]*" data-tile="\w+">\s*<span class="sea-tile-label">[^<]+<\/span>\s*<strong class="sea-tile-value">/, `${key}: label then number`);
    assert.match(t.graphic, /^<svg /, `${key}: a graphic`);
    assert.doesNotMatch(t.html, /sea-tile-detail/, `${key}: no caption line`);
  }
  // The removed captions stay removed, whatever their wording.
  assert.doesNotMatch(words(out), /coinciden|agree|Desde|Hacia la costa|Máximo|mar adentro|MFWAM|GFS-Wave|Línea/i);
});

test('agreeing models show one value and a single line, no band', () => {
  const out = tiles({models: two({h: 1.8}, {h: 2.0})});
  const swell = tileOf(out, 'swell');
  assert.match(swell.value, /^1\.9 /);
  assert.match(swell.graphic, /class="chart-line"/);
  assert.doesNotMatch(swell.graphic, /sea-band/);
});

test('disagreeing models show a range in the number and a band in the chart, with no warning text', () => {
  const out = tiles({models: two({h: 1.7, p: 7.6}, {h: 2.4, p: 9.8})});
  for (const key of ['swell', 'period']) {
    const t = tileOf(out, key);
    assert.match(t.value, / a /, `${key} shows a range`);
    assert.match(t.graphic, /<path class="sea-band" d="M/, `${key} draws a band`);
  }
  assert.match(tileOf(out, 'swell').value, /1\.7 a 2\.4/);
  assert.doesNotMatch(words(out), /no coinciden|disagree/i, 'the range and band say it; no caption');
});

test('the chart marks now and labels a later peak with its value and time', () => {
  const g = tileOf(tiles({models: {meteofrance_wave: {hourly: marine({h: 1.0, rise: 0.1}), fetchedAt: NOW}}}), 'swell').graphic;
  assert.match(g, /class="chart-now"/);
  assert.match(g, /class="chart-area"/, 'a light fill under the line');
  assert.match(g, /class="chart-dot chart-dot-now"[^>]*r="5"/, 'a larger now dot');
  assert.match(g, />ahora</);
  assert.match(g, /class="chart-peak"[^>]*>\d+\.\d m · \d\d:\d\d</, 'peak: value, unit and time');
  const flat = tileOf(tiles({models: {meteofrance_wave: {hourly: marine({h: 1.8}), fetchedAt: NOW}}}), 'swell').graphic;
  assert.doesNotMatch(flat, /chart-peak/, 'a flat sea has no peak to label');
  // A flat line still sits on a scale (0 and a top value), so it reads as steady, not missing.
  assert.match(flat, /class="chart-grid"/);
  assert.match(flat, /class="chart-tick"[^>]*>0</);
  assert.match(flat, /class="chart-line"/);
});

test('one model failing still shows that model, never a range or band', () => {
  const out = tiles({models: {meteofrance_wave: {hourly: marine({h: 1.8}), fetchedAt: NOW}}});
  const swell = tileOf(out, 'swell');
  assert.match(swell.value, /^1\.8 /);
  assert.doesNotMatch(swell.graphic, /sea-band/);
});

test('stale data shows dashes and exactly one visible group line, never an old number', () => {
  const old = NOW - 4 * 3600;   // past the 3 h freshness window
  const staleOut = tiles({models: {meteofrance_wave: {hourly: marine({h: 3.3, p: 13}), fetchedAt: old}, ncep_gfswave025: {hourly: marine({h: 3.3, p: 13}), fetchedAt: old}}, windFetchedAt: old});
  for (const key of ['swell', 'period', 'swellFrom', 'wind', 'gust', 'storm']) {
    assert.match(tileOf(staleOut, key).value, /^-/, `${key} shows a dash`);
  }
  // Everything a reader can see: words outside the graphics plus any text drawn inside them.
  const seen = `${words(staleOut)} ${(staleOut.match(/<text[^>]*>[^<]*<\/text>/g) || []).join(' ')}`;
  assert.doesNotMatch(seen, /3\.3|\b13\b|\b14\b|\b22\b/, 'no stale number anywhere');
  assert.doesNotMatch(staleOut, /chart-line|diag-arrow|meter-wind/, 'no stale line, arrow or bar either');
  assert.doesNotMatch(staleOut, /diag-sea|diag-crests|diag-streams/, 'blank diagrams are the shoreline alone, no sea');
  assert.match(tileOf(staleOut, 'swellFrom').graphic, /class="beach-diagram is-empty"[^>]*><path class="diag-shore"/);
  assert.equal((words(staleOut).match(/sin datos recientes/gi) || []).length, 1, 'said once, for the group');
  assert.match(staleOut, /<p class="sea-stale" role="status">Sin datos recientes<\/p>/);
  assert.doesNotMatch(staleOut, /<details/, 'never folded away');
});

test('the direction diagram turns the arrow to the true angle against this beach', () => {
  const at = (from) => tiles({models: {meteofrance_wave: {hourly: marine({d: from}), fetchedAt: NOW}}});
  const cocles = CGSea.normals['cg:zone/cocles'];
  const head = tileOf(at(cocles), 'swellFrom');
  assert.match(head.value, /De frente/);
  assert.match(head.graphic, /class="diag-shore"/);
  assert.match(head.graphic, /class="diag-arrow" transform="translate\(70\.0 45\.0\) rotate\(180\)"/, 'head-on travels straight down and its head lands on the shoreline');
  assert.match(head.graphic, /class="diag-head" d="M0 0L/, 'a solid head');
  assert.match(head.graphic, /class="diag-crests"[\s\S]*rotate\(180\)/, 'crests turn with the swell, square to its travel');
  assert.match(head.graphic, /class="diag-north"/, 'a north tick');
  const side = tileOf(at(cocles + 90), 'swellFrom');
  assert.match(side.value, /De lado/);
  assert.match(side.graphic, /rotate\(270\)/);
  // Crest spacing follows the period: a longer period spreads the crests.
  const crests = g => g.match(/<g class="diag-crests"[\s\S]*?<\/g><\/g>/)[0].match(/M-90 (-?[\d.]+)/g).map(m => Number(m.slice(4)));
  const spacing = g => { const c = crests(g); return c[1] - c[0]; };
  const longP = tileOf(tiles({models: {meteofrance_wave: {hourly: marine({d: cocles, p: 13}), fetchedAt: NOW}}}), 'swellFrom').graphic;
  assert.ok(spacing(longP) > spacing(head.graphic), 'longer period, wider crest spacing');
  const en = tiles({lang: 'en', models: {meteofrance_wave: {hourly: marine({d: cocles}), fetchedAt: NOW}}});
  assert.match(tileOf(en, 'swellFrom').value, /Head-on/);
  // Disagreeing directions draw a wedge between them.
  const split = tiles({models: two({d: cocles - 40}, {d: cocles + 40})});
  assert.match(tileOf(split, 'swellFrom').graphic, /class="diag-wedge"/);
  assert.doesNotMatch(head.graphic, /diag-wedge/);
});

test('wind draws the same beach with its own arrow, and converts in English', () => {
  const out = tiles({models: {}});
  const w = tileOf(out, 'wind');
  assert.match(w.graphic, /class="diag-shore"/);
  const rot = (((40 - CGSea.normals['cg:zone/cocles'] + 180) % 360) + 360) % 360;
  assert.match(w.graphic, new RegExp(`class="diag-arrow" transform="[^"]*rotate\\(${rot}\\)"`));
  assert.match(w.graphic, /class="diag-streams"/, 'wind draws stream lines, not crests');
  assert.doesNotMatch(w.graphic, /diag-crests/);
  // Arrow length steps with speed: 14 km/h is the 10 to 20 step.
  const len = g => Number(g.match(/class="diag-shaft" d="M0 ([\d.]+)V9"/)[1]);
  assert.equal(len(w.graphic), 24);
  const gale = wind(); gale.wind_speed_10m = gale.wind_speed_10m.map(() => 35);
  assert.equal(len(tileOf(tiles({windHourly: gale}), 'wind').graphic), 40);
  const calm = wind(); calm.wind_speed_10m = calm.wind_speed_10m.map(() => 5);
  assert.equal(len(tileOf(tiles({windHourly: calm}), 'wind').graphic), 16);
  const en = tiles({lang: 'en', models: {meteofrance_wave: {hourly: marine({h: 1.8}), fetchedAt: NOW}}});
  assert.match(tileOf(en, 'wind').value, /9 <small>mph/);       // 14 km/h
  assert.match(tileOf(en, 'swell').value, /5\.9 <small>ft/);     // 1.8 m
});

test('gusts draw as a bar over the sustained wind on one scale', () => {
  const g = tileOf(tiles(), 'gust').graphic;
  const width = cls => Number(g.match(new RegExp(`class="${cls}"[^>]*width="([\\d.]+)"`))[1]);
  assert.ok(width('meter-gust') > width('meter-wind'), 'gust reaches past the steady wind');
  assert.ok(Math.abs(width('meter-gust') / width('meter-wind') - 22 / 14) < 0.01, 'same scale');
  const labels = [...g.matchAll(/class="meter-label"[^>]*>([^<]+)</g)].map(m => m[1]);
  assert.deepEqual(labels, ['22 km/h', '14'], 'plain numbers at both ends, unit once');
  assert.doesNotMatch(labels.join(' '), /viento|wind/i, 'no word on the bar');
});

test('a thunderstorm code in the next 3 hours says yes; a gap is never read as no', () => {
  const yes = tileOf(tiles({windHourly: wind(95)}), 'storm');
  assert.match(yes.value, /Sí/); assert.match(yes.graphic, /is-storm/); assert.match(yes.graphic, /storm-bolt/);
  const no = tileOf(tiles({windHourly: wind(2)}), 'storm');
  assert.match(no.value, /^No prevista$/, 'never a bare NO'); assert.match(no.graphic, /is-clear/);
  const gap = wind(2); gap.weather_code[gap.time.indexOf(Math.floor(NOW / 3600) * 3600 + 3600)] = null;
  assert.equal(CGSea.stormSoon(gap, NOW, 3), null);
  const unknown = tileOf(tiles({windHourly: gap}), 'storm');
  assert.match(unknown.value, /^-$/); assert.match(unknown.graphic, /is-unknown/);
});

test('tiles carry no level words and no danger colours', () => {
  const out = tiles({models: two({}, {h: 2.5})});
  assert.doesNotMatch(out, /\b(Low|Moderate|High|Extreme|Bajo|Moderado|Alto|Extremo|Peligroso|safe|seguro)\b/i);
  for (const colour of CGDanger.colors) assert.ok(!out.toLowerCase().includes(colour.toLowerCase()), colour);
  assert.doesNotMatch(out, /--rating/);
});

/* --------------------------------------------------------- Fuentes y datos */

test('every source the tiles used is named in Fuentes y datos, with its time', () => {
  const out = sources({models: two({h: 1.8}, {h: 2.0})});
  for (const needle of ['MFWAM', 'GFS-Wave', 'Open-Meteo', 'hora de Costa Rica', 'Nivel base 4 de 5', 'mar adentro', 'resacas', '12 horas']) {
    assert.ok(out.includes(needle), `Fuentes y datos names ${needle}`);
  }
  assert.match(out, /\d\d:\d\d/, 'an update time');
  assert.match(out, /Los modelos coinciden/);
});

test('the review status moved off the verdict line and into Fuentes y datos', () => {
  assert.match(sources(), /<li><b>Guía de Caribbean Guard · sin revisión en la playa<\/b><\/li>/, 'first item: who stands behind the verdict');
  const on = new Date().toISOString().slice(0, 10);
  assert.match(sources({reviewed: {by: 'Guardavidas Cocles', on}}), /<li><b>Revisado por Guardavidas Cocles · \d/);
});

test('Fuentes y datos says when the models disagree, which ones answered, and what a report is worth', () => {
  assert.match(sources({models: two({h: 1.7}, {h: 2.4})}), /no coinciden en oleaje/);
  const one = sources({models: {meteofrance_wave: {hourly: marine(), fetchedAt: NOW}}});
  assert.match(one, /Solo respondió un modelo/); assert.match(one, /GFS-Wave sin datos recientes/);
  const signed = sources({today: {notice: 'care', by: 'Prueba', org: 'Caribbean Guard', at: new Date(Date.now() - 3600e3).toISOString()}});
  assert.match(signed, /vale hasta las \d\d:\d\d/);
  assert.match(sources({status: 'storm'}), /tormentas previstas suben un nivel/);
});

/* ------------------------------------------------------- guard report expiry */

const H = 3600000;
const report = (ageHours, extra = {}, now = Date.now()) => ({notice: 'care', by: 'Prueba', org: 'Caribbean Guard',
  at: new Date(now - ageHours * H).toISOString(), ...extra});

test('a report is current for 12 hours and expired from the 12th hour on', () => {
  const now = Date.parse('2026-12-16T18:00:00Z');
  assert.equal(CGSea.report(report(11.99, {}, now), now, 12).state, 'current');
  assert.equal(CGSea.report(report(12, {}, now), now, 12).state, 'expired');
  assert.equal(CGSea.report(report(30, {}, now), now, 12).state, 'expired');
  assert.equal(CGSea.report(null, now, 12).state, 'none');
  assert.equal(CGSea.report(report(-1, {}, now), now, 12).state, 'invalid', 'a report from the future is not current');
  assert.equal(CGSea.report(report(1, {notice: 'safe'}, now), now, 12).state, 'invalid');
  assert.equal(CGSea.report(report(1, {by: ''}, now), now, 12).state, 'invalid', 'an unsigned report is not current');
  assert.equal(CGSea.report(report(1, {at: 'yesterday'}), now, 12).state, 'invalid');
});

const TT = {es: {todayNoSwim: 'Hoy no entres al agua', todayCare: 'Hoy hay que tener más cuidado de lo normal', todayNormal: 'Hoy sin novedad',
  todayNormalRider: 'Sin novedad no quiere decir seguro.', todaySigned: (w, o, t) => `Firmado por ${w}, ${o}, ${t}`,
  todayStale: h => `Este reporte tiene más de ${h} horas.`}};
function today(rec) {
  const ctx = {CGSea, CGForecast, T: TT, lang: 'es', TODAY_VALID_HOURS: 12, Date, z: {id: 'cg:zone/cocles', today: rec},
    sourceEsc: v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)};
  runInNewContext(`${slice('const SEA_FLAGS = {', '\n};\n')}
${['crClock', 'renderBeachToday'].map(fn).join('\n')}
globalThis.out = renderBeachToday(z);`, ctx);
  return ctx.out;
}

test('a current report shows the notice with who and when, and the flag on its own line', () => {
  const out = today(report(2, {flag: 'yellow'}));
  assert.match(out, /has-report/);
  assert.match(out, /<p class="today-notice">Hoy hay que tener más cuidado de lo normal<\/p>/);
  assert.match(out, /Firmado por Prueba, Caribbean Guard, \d\d:\d\d hora de Costa Rica/);
  assert.match(out, /Vale hasta las \d\d:\d\d/);
  assert.match(out, /<p class="today-flag">[\s\S]*Bandera en la playa: amarilla<\/p>/);
  assert.ok(!/today-notice[^<]*amarilla/.test(out), 'the flag is never folded into the notice');
});

test('an expired report never renders as today\'s report', () => {
  const out = today(report(13, {notice: 'no-swim', flag: 'red'}));
  assert.doesNotMatch(out, /has-report|today-notice|Hoy no entres al agua|roja|Prueba/);
  assert.match(out, /Sin reporte de guardavidas hoy\. Si hay un guardavidas o una bandera en la playa, eso manda sobre este mapa\./);
  assert.match(out, /más de 12 horas/);
});

test('no report shows the empty state; an unknown flag is not printed; signer text is escaped', () => {
  assert.match(today(null), /Sin reporte de guardavidas hoy/);
  const out = today(report(1, {flag: 'blue<script>', by: '<b>X</b>'}));
  assert.doesNotMatch(out, /today-flag|blue|<script>|<b>X<\/b>/);
});

test('the shipped beaches carry no invented reports', () => {
  const zones = slice('const ZONES = [', '\n];\n');
  assert.equal((zones.match(/today:null/g) || []).length, 5);
  assert.doesNotMatch(zones, /today:\s*\{/);
});

/* ------------------------------------------------------- fetch degradation */

test('one marine model failing keeps the other and the weather, and marks the refresh failed', async () => {
  const ok = data => ({ok: true, json: async () => data});
  const ctx = {forecastBusy: false, forecastFailed: false, seaData: null, seaHourly: null, weatherData: null, windHourly: null,
    marineFetchedAt: 0, windFetchedAt: 0, seaModels: {}, SEA_URL: 'mf', GFS_URL: 'gfs', WEATHER_URL: 'wx', Date, AbortSignal,
    fetch: async url => url === 'gfs' ? {ok: false} : ok({current: {time: 1}, hourly: {time: [1]}}),
    renderSea() {}, refreshBeachRatings() {}, refreshForecastPanel() {}, refreshWeatherPanel() {}, measureDock() {}};
  await runInNewContext(`${slice('async function refreshForecast(', '\n}\n')};refreshForecast();`, ctx);
  assert.ok(ctx.seaModels.meteofrance_wave, 'MFWAM kept');
  assert.equal(ctx.seaModels.ncep_gfswave025, undefined, 'GFS-Wave absent, not faked');
  assert.ok(ctx.windHourly, 'weather kept');
  assert.equal(ctx.forecastFailed, true);
});
