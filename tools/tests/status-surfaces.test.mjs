/* Every surface that shows a beach's status is drawn at the strength of the
   instruction it shows, never milder (Daniel, 2026-12-16). A no-swimming beach
   drawn green on the map is a polarity inversion: the band says NO ENTRES and
   the colour says calm.

   This walks every rendered status surface for every beach, under baseline,
   storm and unknown weather, with and without a guard report: the sheet band,
   the dock pill, the beach list row, the map band, the pin label and the
   safety block colour. The instruction is read from what the sheet renders;
   the strength it requires comes from this test's own table. Fails on
   e546484, where Puerto Viejo said NO ENTRES on a green pill and band.

   Guard reports: a signed, current report can RAISE the instruction, never
   lower it, and an expired one changes nothing. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

await import('../../web/danger.js');
await import('../../web/forecast.js');
await import('../../web/lifeguard.js');
await import('../../web/seastate.js');
const {CGDanger} = globalThis;
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slice = (from, to) => {
  const start = html.indexOf(from);
  assert.notEqual(start, -1, `${from} is in the map`);
  return html.slice(start, html.indexOf(to, start) + to.length);
};
const has = name => html.includes(`function ${name}(`);
const fn = name => slice(`function ${name}(`, '\n}\n');
const tone = html.includes('const INSTRUCTION_TONE') ? slice('const INSTRUCTION_TONE', '\n') : '';

// The strength each instruction demands, stated here, not read from the code.
const REQUIRED = {'no-swim': 5, 'high-risk': 4, 'conditional': 3, 'lower-risk': 1, offDuty: 4};
const T = new Proxy({}, {get: () => new Proxy({}, {get: (_, key) => `[${String(key)}]`})});
const NOON = Date.parse('2026-12-16T18:00:00Z');   // every post open
const levelOf = colour => CGDanger.colors.findIndex(c => c.toLowerCase() === String(colour).toLowerCase()) + 1;
const H = 3600000;

function load(status, reports = {}) {
  const labels = [];
  const marker = () => ({setIcon(icon) { this.html = icon.html; }, fire() {}});
  const ctx = {lang: 'es', T, CGDanger, CGForecast: globalThis.CGForecast, CGLifeguard: globalThis.CGLifeguard,
    CGSea: globalThis.CGSea, CGSymbols: {svg: () => ''}, TODAY_VALID_HOURS: 12, Date,
    ratingDays: () => [{status}, {status}], bandZone: null, hoursLine: () => '', windFetchedAt: 1765900000,
    forecastBusy: false, sourceEsc: v => String(v), restyleLabels() {}, L: {divIcon: o => o}, labels};
  const names = ['shownStatus', 'beachClass', 'instructionKey', 'ratingStyle', 'ratingColor', 'ratingBadge',
    'ratingDetail', 'cardHTML', 'bandStyle', 'refreshDangerLabels'].filter(has);
  runInNewContext(`${slice('const ZONES = [', '\n];\n')}
${slice('const UNASSESSED_BEACHES = [', '\n];\n')}
${tone}
${names.map(fn).join('\n')}
globalThis.ZONES = ZONES; globalThis.UNASSESSED_BEACHES = UNASSESSED_BEACHES;`, ctx);
  for (const z of ctx.ZONES) if (reports[z.id]) z.today = reports[z.id];
  ctx.zoneLabels = ctx.ZONES.map(marker);
  ctx.unassessedLabels = ctx.UNASSESSED_BEACHES.map(marker);
  return ctx;
}
const run = (ctx, code) => runInNewContext(code, ctx);
const instructionIn = band => band.match(/class="ins"[^>]*>\[([\w-]+)\]/)?.[1];
const pillLevel = pill => levelOf(pill.match(/--rating:(#[0-9a-f]{6})/i)?.[1]);

function surfaces(ctx, id) {
  const q = JSON.stringify(id);
  const band = run(ctx, `ratingDetail(${q}, ${NOON})`);
  const beach = [...ctx.ZONES, ...ctx.UNASSESSED_BEACHES].find(b => b.id === id);
  ctx.__b = beach;
  run(ctx, 'refreshDangerLabels()');
  const labelIndex = [...ctx.ZONES, ...ctx.UNASSESSED_BEACHES].indexOf(beach);
  const label = [...ctx.zoneLabels, ...ctx.unassessedLabels][labelIndex].html;
  return {
    instruction: instructionIn(band),
    'sheet band': Number(band.match(/class="lv l(\d)/)?.[1]),
    'sheet band colour': pillLevel(band),
    'dock pill': pillLevel(run(ctx, `ratingBadge(${q})`)),
    'beach list row': ctx.ZONES.includes(beach) ? pillLevel(run(ctx, 'cardHTML(__b)')) : null,
    'map band': levelOf(run(ctx, `bandStyle(${q}, ratingDays()[0].status)`).fillColor),
    'pin label': pillLevel(label),
    'safety block': levelOf(run(ctx, `ratingColor(${q})`))
  };
}

function milder(status, reports = {}) {
  const ctx = load(status, reports), wrong = [];
  for (const id of Object.keys(CGDanger.beaches)) {
    const s = surfaces(ctx, id);
    const need = REQUIRED[s.instruction];
    assert.ok(need, `${id} renders an instruction (${s.instruction})`);
    for (const [surface, level] of Object.entries(s)) {
      if (surface === 'instruction' || level === null) continue;
      if (!(level >= need)) wrong.push(`${id} ${status}: ${surface} drawn ${level}, instruction ${s.instruction} needs ${need}`);
    }
  }
  return wrong;
}

test('no status surface is milder than the instruction it shows, for any beach in any weather', () => {
  const wrong = ['baseline', 'storm', 'unknown'].flatMap(status => milder(status));
  assert.deepEqual(wrong, []);
});

test('the same holds with a current guard report on every assessed beach', () => {
  const at = new Date(NOON - 2 * H).toISOString();
  const reports = Object.fromEntries(Object.keys(CGDanger.beaches).filter(id => id.startsWith('cg:zone/'))
    .map(id => [id, {notice: 'no-swim', by: 'Prueba', org: 'Caribbean Guard', at}]));
  const realNow = Date.now;
  Date.now = () => NOON;
  try {
    assert.deepEqual(['baseline', 'storm', 'unknown'].flatMap(status => milder(status, reports)), []);
  } finally { Date.now = realNow; }
});

/* ------------------------------------------------------- guard: raise, never lower */

const report = (notice, ageHours) => ({notice, by: 'Prueba', org: 'Caribbean Guard', at: new Date(NOON - ageHours * H).toISOString()});
function withClock(f) {
  const realNow = Date.now;
  Date.now = () => NOON;
  try { return f(); } finally { Date.now = realNow; }
}

test('a current guard report of no-swim RAISES the shown instruction and its treatment, and keeps the base number', () => withClock(() => {
  const ctx = load('baseline', {'cg:zone/cocles': report('no-swim', 2), 'cg:zone/punta-uva': report('no-swim', 2)});
  for (const [id, base] of [['cg:zone/cocles', 4], ['cg:zone/punta-uva', 2]]) {
    const band = run(ctx, `ratingDetail(${JSON.stringify(id)}, ${NOON})`);
    assert.equal(instructionIn(band), 'no-swim', `${id} raised to NO ENTRES`);
    assert.match(band, /class="lv l5 is-prohibited/, `${id} drawn at the strength of NO ENTRES`);
    assert.match(band, new RegExp(`<b>${base}</b>`), `${id} keeps its number`);
    assert.match(band, new RegExp(`nivel base&nbsp;${base}&nbsp;de&nbsp;5`), `${id} labels the number as the base level`);
    assert.match(band, /Reporte de guardavidas de hoy/);
    assert.equal(pillLevel(run(ctx, `ratingBadge(${JSON.stringify(id)})`)), 5);
  }
}));

test('a guard report never LOWERS: "normal" and "care" leave a stricter instruction as it is', () => withClock(() => {
  const ctx = load('baseline', {'cg:zone/chiquita': report('normal', 1), 'cg:zone/salsa-brava': report('normal', 1),
    'cg:zone/cocles': report('care', 1)});
  assert.equal(instructionIn(run(ctx, `ratingDetail("cg:zone/chiquita", ${NOON})`)), 'no-swim', 'level 5 stays NO ENTRES');
  assert.equal(instructionIn(run(ctx, `ratingDetail("cg:zone/salsa-brava", ${NOON})`)), 'no-swim', 'a no-swimming beach stays NO ENTRES');
  assert.equal(instructionIn(run(ctx, `ratingDetail("cg:zone/cocles", ${NOON})`)), 'high-risk', 'care does not change the instruction');
}));

test('an expired guard report changes nothing', () => withClock(() => {
  const ctx = load('baseline', {'cg:zone/cocles': report('no-swim', 12)});
  const band = run(ctx, `ratingDetail("cg:zone/cocles", ${NOON})`);
  assert.equal(instructionIn(band), 'high-risk');
  assert.match(band, /class="lv l4"/);
  assert.equal(pillLevel(run(ctx, 'ratingBadge("cg:zone/cocles")')), 4);
}));
