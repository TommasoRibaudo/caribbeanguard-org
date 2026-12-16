/* Regression: stale or incomplete weather ("unknown" in CGDanger.outlook) used
   to draw exactly like a checked baseline day, on the map and on the beach
   card. Daniel's rule: stale defaults to unknown, never to calm, and a missing
   state is a visible warning, not a blank. These tests fail on cca4c96. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

await import('../../web/danger.js');
await import('../../web/forecast.js');
await import('../../web/lifeguard.js');
await import('../../web/seastate.js');
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const mapFunction = name => {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} is defined in the map`);
  return html.slice(start, html.indexOf('\n}\n', start) + 3);
};
const ID = 'cg:zone/cocles';
const T = {
  es: {'high-risk': 'SOLO CON GUARDAVIDAS', unassessedStatus: 'Sin guía local revisada'},
  en: {'high-risk': 'ONLY WITH LIFEGUARDS', unassessedStatus: 'No reviewed local guidance'}
};
function context(status, extra = {}) {
  return {
    lang: 'es', T, CGDanger: globalThis.CGDanger, CGForecast: globalThis.CGForecast,
    ratingDays: () => [{status}, {status}], bandZone: null,
    ZONES: [{id: ID, character: {}}], UNASSESSED_BEACHES: [], CGLifeguard: globalThis.CGLifeguard,
    hoursLine: () => '', CGSea: globalThis.CGSea, TODAY_VALID_HOURS: 12,
    windFetchedAt: status === 'unknown' ? 0 : 1765900000, forecastBusy: false,
    ratingStyle: level => `style="--rating:${globalThis.CGDanger.colors[level - 1]}"`,
    ...extra
  };
}
// Every status surface reads shownStatus(), so every run carries it.
const TONE = (html.includes('const INSTRUCTION_TONE') ? html.slice(html.indexOf('const INSTRUCTION_TONE'), html.indexOf('\n', html.indexOf('const INSTRUCTION_TONE')) + 1) : '');
const run = (names, call, ctx) => runInNewContext(TONE + (html.includes('function shownStatus(') ? mapFunction('shownStatus') : '') + '\n' + names.map(mapFunction).join('\n') + '\n' + call, ctx);

test('an unknown day draws a different band from a checked baseline day', () => {
  const style = status => run(['bandStyle'], `bandStyle(${JSON.stringify(ID)}, ${JSON.stringify(status)})`, context(status));
  const known = style('baseline'), unknown = style('unknown');
  assert.notDeepEqual({...unknown}, {...known}, 'unknown must not render as baseline');
  assert.ok(unknown.dashArray, 'unknown bands have a dashed edge');
  assert.notEqual(unknown.color, known.color, 'and a non-hazard edge colour');
  assert.ok(unknown.fillOpacity < known.fillOpacity);
  // Leaflet's setStyle merges: baseline must clear the dashes explicitly.
  assert.ok('dashArray' in known && known.dashArray === null);
  // Unknown keeps the baseline hue as its floor; it never borrows a calmer one.
  assert.equal(unknown.fillColor, known.fillColor);
});

test('the beach card says the weather is unconfirmed and the level may be higher', () => {
  const card = status => run(['beachClass', 'instructionKey', 'ratingDetail'], `ratingDetail(${JSON.stringify(ID)})`, context(status));
  const known = card('baseline'), unknown = card('unknown');
  assert.notEqual(unknown, known);
  assert.match(unknown, /class="lv l4 is-unknown"/);
  assert.match(unknown, /role="status"/);
  assert.match(unknown, /Clima sin confirmar/);
  assert.match(unknown, /o más/);
  assert.doesNotMatch(known, /is-unknown|Clima sin confirmar|o más/);
  // The instruction stays on screen in both states.
  for (const html of [known, unknown]) assert.match(html, /SOLO CON GUARDAVIDAS/);
});

test('the map labels and the list mark an unknown level', () => {
  const badge = status => run(['ratingBadge'], `ratingBadge(${JSON.stringify(ID)})`, context(status));
  assert.match(badge('unknown'), /is-unknown/);
  assert.match(badge('unknown'), /aria-label="Nivel de peligro 4\/5 o más, clima sin confirmar"/);
  assert.doesNotMatch(badge('baseline'), /is-unknown/);
});

test('the dock shows a map-wide warning while the weather is unconfirmed', () => {
  const sea = status => {
    const seaEl = {};
    run(['forecastReading', 'loadingValue', 'renderSea'], 'renderSea()', {
      ...context(status), seaEl, seaData: null, weatherData: null,
      forecastIsReading: () => false, CGSymbols: {svg: () => ''}
    });
    return seaEl.innerHTML;
  };
  assert.match(sea('unknown'), /summary-unknown/);
  assert.doesNotMatch(sea('baseline'), /summary-unknown/);
});

test('stale model data is unknown, never baseline (the outlook the map trusts)', () => {
  const now = Date.parse('2026-12-16T15:00:00Z') / 1000, hour = Math.floor(now / 3600) * 3600;
  const time = Array.from({length: 48}, (_, i) => hour + i * 3600);
  const hourly = {time, weather_code: time.map(() => 2)};
  assert.equal(globalThis.CGDanger.outlook(hourly, now, now)[0].status, 'baseline');
  assert.equal(globalThis.CGDanger.outlook(hourly, now - 4 * 3600, now)[0].status, 'unknown');
  assert.equal(globalThis.CGDanger.outlook(null, 0, now)[0].status, 'unknown');
});
