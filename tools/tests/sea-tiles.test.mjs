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
function marine({h = 1.8, p = 8, d = 55} = {}) {
  return {time: series(48, i => HOUR0 + i * 3600), swell_wave_height: series(48, () => h),
    swell_wave_period: series(48, () => p), swell_wave_direction: series(48, () => d)};
}
const wind = (code = 2) => ({time: series(48, i => HOUR0 + i * 3600), wind_speed_10m: series(48, () => 14),
  wind_direction_10m: series(48, () => 40), wind_gusts_10m: series(48, () => 22), weather_code: series(48, () => code)});
const T = {es: {seaDirs: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']}, en: {seaDirs: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']}};
function tiles({models = {}, windHourly = wind(), windFetchedAt = NOW, lang = 'es', id = 'cg:zone/cocles'} = {}) {
  const ctx = {CGSea, CGForecast, T, lang, seaModels: models, windHourly, windFetchedAt, forecastBusy: false,
    CGSymbols: {svg: () => ''}, Date, Math, Number, JSON};
  runInNewContext(`${slice('const SEA_REL=', '\n};\n')}
${['quietDetails', 'seaDir', 'seaModelRows', 'seaArrow', 'seaSpark', 'seaArrowStrip', 'stormStrip', 'seaTile', 'renderSeaTiles'].map(fn).join('\n')}
globalThis.out = renderSeaTiles(${JSON.stringify(id)});`, ctx);
  return ctx.out;
}
const tileOf = (out, key) => {
  const m = out.match(new RegExp(`<div class="sea-tile[^"]*" data-tile="${key}">([\\s\\S]*?)</div>`));
  assert.ok(m, `tile ${key} rendered`);
  return {html: m[0], value: m[1].match(/<strong class="sea-tile-value">([\s\S]*?)<\/strong>/)[1]};
};
/* What a reader sees without opening anything: the markup minus every <details>
   body. A warning that must stay visible has to survive this. */
const visible = out => out.replace(/<div class="quiet-body">[\s\S]*?<\/div><\/details>/g, '</details>');
const detailsOf = out => (out.match(/<div class="quiet-body">[\s\S]*?<\/div><\/details>/g) || []).join('');

test('two models within tolerance show one value; agreement is quiet, kept in Detalles', () => {
  const out = tiles({models: {meteofrance_wave: {hourly: marine({h: 1.8}), fetchedAt: NOW}, ncep_gfswave025: {hourly: marine({h: 2.0}), fetchedAt: NOW}}});
  const swell = tileOf(out, 'swell');
  assert.match(swell.value, /^1\.9 /);
  assert.match(swell.html, /<span class="sea-tile-detail"><\/span>/, 'agreement adds no caption to the tile');
  assert.doesNotMatch(out, /no coinciden/);
  // The per-model numbers are not lost, only folded away.
  assert.match(detailsOf(out), /MFWAM 1\.8/); assert.match(detailsOf(out), /GFS-Wave 2\.0/);
  assert.doesNotMatch(visible(out), /MFWAM|GFS-Wave/, 'model names are detail, not headline');
});

test('models past tolerance show a range and "Los modelos no coinciden"', () => {
  const out = tiles({models: {meteofrance_wave: {hourly: marine({h: 1.7, p: 7.6}), fetchedAt: NOW}, ncep_gfswave025: {hourly: marine({h: 2.4, p: 9.8}), fetchedAt: NOW}}});
  for (const key of ['swell', 'period']) {
    const t = tileOf(out, key);
    assert.match(t.html, /is-disagree/);
    assert.match(t.html, /Los modelos no coinciden/);
    assert.match(t.value, / a /, `${key} shows a range`);
    assert.match(visible(out), new RegExp(`data-tile="${key}">[\\s\\S]*?Los modelos no coinciden`), `${key}: the disagreement is never folded away`);
  }
  assert.match(tileOf(out, 'swell').value, /1\.7 a 2\.4/);
});

test('one model failing degrades to that model, labelled as one model, never as agreement', () => {
  const out = tiles({models: {meteofrance_wave: {hourly: marine({h: 1.8}), fetchedAt: NOW}}});
  const swell = tileOf(out, 'swell');
  assert.match(swell.value, /^1\.8 /);
  assert.match(swell.html, /Solo 1 modelo respondió/);
  assert.match(visible(out), /Solo 1 modelo respondió/, 'a degraded source is said where it is read');
  assert.doesNotMatch(swell.html, /coinciden/);
  assert.match(out, /oleaje MFWAM ·|oleaje MFWAM,/);
  assert.doesNotMatch(out, /GFS-Wave/);
});

test('stale data shows dashes and "sin datos recientes", never the old numbers', () => {
  const old = NOW - 4 * 3600;   // past the 3 h freshness window
  const out = tiles({models: {meteofrance_wave: {hourly: marine({h: 3.3, p: 13}), fetchedAt: old}, ncep_gfswave025: {hourly: marine({h: 3.3, p: 13}), fetchedAt: old}},
    windFetchedAt: old});
  for (const key of ['swell', 'period', 'swellFrom', 'wind', 'gust', 'storm']) {
    const t = tileOf(out, key);
    assert.match(t.value, /^-/, `${key} shows a dash`);
  }
  assert.doesNotMatch(out, /3\.3|\b13\b|\b14\b|\b22\b/, 'no stale number anywhere, not even in Detalles');
  // One warning for the whole group, visible without opening anything.
  assert.match(visible(out), /class="sea-stale" role="status">[^<]*No mostramos números viejos/);
  assert.match(visible(out), /class="sea-prov">[^<]*sin datos recientes/i, 'the short line says it too');
});

test('the direction tile reads the swell against this beach, with an arrow that travels toward it', () => {
  const at = (from, id) => tiles({id, models: {meteofrance_wave: {hourly: marine({d: from}), fetchedAt: NOW}}});
  const cocles = CGSea.normals['cg:zone/cocles'];
  assert.match(tileOf(at(cocles, 'cg:zone/cocles'), 'swellFrom').value, /De frente/);
  assert.match(tileOf(at(cocles, 'cg:zone/cocles'), 'swellFrom').value, /rotate\(180 /, 'head-on travels straight down onto the beach');
  assert.match(tileOf(at(cocles + 90, 'cg:zone/cocles'), 'swellFrom').value, /De lado/);
  const en = tiles({lang: 'en', models: {meteofrance_wave: {hourly: marine({d: cocles}), fetchedAt: NOW}}});
  assert.match(tileOf(en, 'swellFrom').value, /Head-on/);
});

test('wind is read relative to the shore and converted in English', () => {
  const out = tiles({models: {}});
  assert.match(tileOf(out, 'wind').html, /Hacia la costa/);   // 40 vs Cocles 38
  const en = tiles({lang: 'en', models: {meteofrance_wave: {hourly: marine({h: 1.8}), fetchedAt: NOW}}});
  assert.match(tileOf(en, 'wind').value, /9 <small>mph/);       // 14 km/h
  assert.match(tileOf(en, 'swell').value, /5\.9 <small>ft/);     // 1.8 m
});

test('a thunderstorm code in the next 3 hours says yes; a gap is never read as no', () => {
  assert.match(tileOf(tiles({windHourly: wind(95)}), 'storm').value, /Sí/);
  assert.match(tileOf(tiles({windHourly: wind(2)}), 'storm').value, /^No prevista$/, 'never a bare NO');
  const gap = wind(2); gap.weather_code[gap.time.indexOf(Math.floor(NOW / 3600) * 3600 + 3600)] = null;
  assert.equal(CGSea.stormSoon(gap, NOW, 3), null);
  assert.match(tileOf(tiles({windHourly: gap}), 'storm').value, /^-$/);
});

test('tiles carry no level words and no danger colours', () => {
  const out = tiles({models: {meteofrance_wave: {hourly: marine(), fetchedAt: NOW}, ncep_gfswave025: {hourly: marine({h: 2.5}), fetchedAt: NOW}}});
  assert.doesNotMatch(out, /\b(Low|Moderate|High|Extreme|Bajo|Moderado|Alto|Extremo|Peligroso|safe|seguro)\b/i);
  for (const colour of CGDanger.colors) assert.ok(!out.toLowerCase().includes(colour.toLowerCase()), colour);
  assert.doesNotMatch(out, /--rating/);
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
