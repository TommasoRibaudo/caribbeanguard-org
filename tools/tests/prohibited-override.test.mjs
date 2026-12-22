/* Daniel, 2026-12-16: a beach Caribbean Guard marks as no swimming always
   shows NO ENTRES AL AGUA, whatever its level, and triggers the standing
   "no swimming" swim advisory. The level still drives every other beach.

   Which beaches? The test does not trust the flag to answer that. It reads
   each beach's own whole-beach copy (why and facts, both languages) for
   prohibition wording, and every beach that says it must render no-swim in
   the band, on the dock card and in the advisory, under baseline, storm and
   unknown weather. Fails on 5f90da6, where Puerto Viejo (level 2, "Prohibido
   nadar") rendered IGUAL, TEN CUIDADO and no standing warning. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

await import('../../web/danger.js');
await import('../../web/forecast.js');
await import('../../web/lifeguard.js');
await import('../../web/seastate.js');
await import('../../web/advisory.js');
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slice = (from, to) => {
  const start = html.indexOf(from);
  assert.notEqual(start, -1, `${from} is in the map`);
  return html.slice(start, html.indexOf(to, start) + to.length);
};
const fn = name => slice(`function ${name}(`, '\n}\n');

// Whole-beach prohibition wording. A caveat about one channel or one tide is
// not a prohibition of the beach, so caveats are not read.
const PROHIBITION = /prohibido|no nadar|no apto|no swimming|swimming (is )?prohibited|not suitable for swimming/i;
const T = new Proxy({}, {get: () => new Proxy({}, {get: (_, key) => `[${String(key)}]`})});
const STANDING_ES = 'La guía de esta playa indica no entrar al agua.';
const NOON = Date.parse('2026-12-16T18:00:00Z');

function load(status) {
  const ctx = {lang: 'es', T, CGDanger: globalThis.CGDanger, CGForecast: globalThis.CGForecast,
    CGLifeguard: globalThis.CGLifeguard, CGAdvisory: globalThis.CGAdvisory, CGSymbols: {svg: () => ''},
    ratingDays: () => [{status}, {status}], hoursLine: () => '', ratingBadge: () => '', ratingStyle: () => '',
    seaData: null, weatherData: null, windHourly: null, marineFetchedAt: 0, windFetchedAt: 0, forecastBusy: false, Date, CGSea: globalThis.CGSea, TODAY_VALID_HOURS: 12};
  const names = ['shownStatus', 'beachClass', 'instructionKey', 'ratingDetail', 'cardHTML', 'renderSwimAdvisory']
    .filter(name => html.includes(`function ${name}(`));
  runInNewContext(`${slice('const ZONES = [', '\n];\n')}
${slice('const UNASSESSED_BEACHES = [', '\n];\n')}
${(html.includes('const INSTRUCTION_TONE') ? html.slice(html.indexOf('const INSTRUCTION_TONE'), html.indexOf('\n', html.indexOf('const INSTRUCTION_TONE')) + 1) : '')}
${names.map(fn).join('\n')}
globalThis.ZONES = ZONES; globalThis.UNASSESSED_BEACHES = UNASSESSED_BEACHES;`, ctx);
  return ctx;
}
const copyOf = z => {
  const c = z.character || {};
  return [c.why?.es, c.why?.en, ...(c.facts?.es || []), ...(c.facts?.en || [])].filter(Boolean).join(' \n ');
};
const shown = (rendered, cls) => rendered.match(new RegExp(`class="${cls}"[^>]*>\\[([\\w-]+)\\]`))?.[1] ?? null;

test('the copy names at least one no-swimming beach, so this test can go red', () => {
  const named = load('baseline').ZONES.filter(z => PROHIBITION.test(copyOf(z))).map(z => z.id);
  assert.ok(named.includes('cg:zone/salsa-brava'), 'Puerto Viejo says "Prohibido nadar"');
});

test('every beach whose copy prohibits swimming is flagged, with a source and a date', () => {
  const ctx = load('baseline');
  const prohibited = globalThis.CGDanger.prohibited || {};
  for (const z of ctx.ZONES.filter(z => PROHIBITION.test(copyOf(z)))) {
    assert.ok(prohibited[z.id], `${z.id} copy prohibits swimming but is not flagged`);
    assert.ok(prohibited[z.id].source && /^\d{4}-\d\d-\d\d$/.test(prohibited[z.id].on), `${z.id} flag has a source and date`);
  }
});

test('no beach whose copy prohibits swimming renders a milder instruction or loses the standing warning, in any weather', () => {
  const wrong = [];
  for (const status of ['baseline', 'storm', 'unknown']) {
    const ctx = load(status);
    for (const z of ctx.ZONES.filter(z => PROHIBITION.test(copyOf(z)))) {
      const level = globalThis.CGDanger.score(z.id, status);
      const band = runInNewContext(`ratingDetail(${JSON.stringify(z.id)}, ${NOON})`, ctx);
      if (shown(band, 'ins') !== 'no-swim') wrong.push(`${z.id} ${status} level ${level}: band says ${shown(band, 'ins')}`);
      if (!/class="lv l5\b/.test(band)) wrong.push(`${z.id} ${status}: band is drawn milder than level 5`);
      if (!band.includes(`>${level}<`)) wrong.push(`${z.id} ${status}: band lost its level number ${level}`);
      ctx.__z = z;
      const card = shown(runInNewContext('cardHTML(__z)', ctx), 'beach-status');
      if (card !== 'no-swim') wrong.push(`${z.id} ${status}: dock card says ${card}`);
      const advisory = runInNewContext(`renderSwimAdvisory(${JSON.stringify(z.id)}, true, 'beach')`, ctx);
      if (!advisory.includes(STANDING_ES)) wrong.push(`${z.id} ${status}: standing no-swimming advisory missing`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('the override is only for flagged beaches: the level still drives every other beach', () => {
  const ctx = load('baseline');
  const others = ctx.ZONES.filter(z => !globalThis.CGDanger.prohibited?.[z.id]);
  assert.ok(others.length >= 4);
  const tier = l => l >= 5 ? 'no-swim' : l === 4 ? 'high-risk' : l === 3 ? 'conditional' : 'lower-risk';
  for (const z of others) {
    const band = runInNewContext(`ratingDetail(${JSON.stringify(z.id)}, ${NOON})`, ctx);
    assert.equal(shown(band, 'ins'), tier(globalThis.CGDanger.score(z.id, 'baseline')), z.id);
    assert.doesNotMatch(band, /is-prohibited/, `${z.id} is not drawn as prohibited`);
  }
});
