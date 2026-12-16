/* Daniel, 2026-12-16: the beach instruction follows the danger level; it is
   not a separate axis. The level is the EFFECTIVE one (baseline plus the storm
   step), and on an unknown weather day it is the base level. This tests the
   rule over every beach and every status, not the strings: whatever the map
   renders as the instruction must be the key tier(level) picks. Fails on
   b8caad9, where each beach stored its own class (Puerto Viejo 2 said NO
   ENTRES, Chiquita 5 said REVISA). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

await import('../../web/danger.js');
await import('../../web/forecast.js');
await import('../../web/lifeguard.js');
await import('../../web/seastate.js');
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slice = (from, to) => {
  const start = html.indexOf(from);
  assert.notEqual(start, -1, `${from} is in the map`);
  return html.slice(start, html.indexOf(to, start) + to.length);
};
const has = name => html.includes(`function ${name}(`);
const fn = name => slice(`function ${name}(`, '\n}\n');

// The rule, stated independently of the code under test.
const tier = level => level >= 5 ? 'no-swim' : level === 4 ? 'high-risk' : level === 3 ? 'conditional' : 'lower-risk';
// The one exception (Daniel, 2026-12-16): a no-swimming beach always says no-swim.
// Its own test is prohibited-override.test.mjs.
const PROHIBITED = new Set(Object.keys(globalThis.CGDanger.prohibited || {}));
const STATUSES = ['baseline', 'storm', 'unknown'];
// Every key renders as itself, so the test reads the key the map chose.
const T = new Proxy({}, {get: () => new Proxy({}, {get: (_, key) => `[${String(key)}]`})});
// 12:00 in Costa Rica (UTC-6): every lifeguard post is open.
const NOON = Date.parse('2026-12-16T18:00:00Z');
// 20:00 in Costa Rica: every lifeguard post is closed.
const NIGHT = Date.parse('2026-12-17T02:00:00Z');

function load(status) {
  const ctx = {
    lang: 'es', T, CGDanger: globalThis.CGDanger, CGForecast: globalThis.CGForecast,
    CGLifeguard: globalThis.CGLifeguard, CGSymbols: {svg: () => ''},
    ratingDays: () => [{status}, {status}], bandZone: null,
    hoursLine: () => '', ratingBadge: () => '', windFetchedAt: 1765900000, forecastBusy: false,
    ratingStyle: () => '', Date, CGSea: globalThis.CGSea, TODAY_VALID_HOURS: 12
  };
  const names = ['shownStatus', 'beachClass', 'instructionKey', 'ratingDetail', 'cardHTML'].filter(has);
  runInNewContext(`${slice('const ZONES = [', '\n];\n')}
${slice('const UNASSESSED_BEACHES = [', '\n];\n')}
${(html.includes('const INSTRUCTION_TONE') ? html.slice(html.indexOf('const INSTRUCTION_TONE'), html.indexOf('\n', html.indexOf('const INSTRUCTION_TONE')) + 1) : '')}
${names.map(fn).join('\n')}
globalThis.ZONES = ZONES; globalThis.UNASSESSED_BEACHES = UNASSESSED_BEACHES;`, ctx);
  return ctx;
}
const shown = (rendered, cls) => {
  const m = rendered.match(new RegExp(`class="${cls}"[^>]*>\\[([\\w-]+)\\]`));
  assert.ok(m, `an instruction is rendered in .${cls}`);
  return m[1];
};
const BEACHES = Object.keys(globalThis.CGDanger.beaches);

test('every beach under every weather status shows the instruction its level gives', () => {
  const wrong = [];
  for (const status of STATUSES) {
    const ctx = load(status);
    const all = [...ctx.ZONES, ...ctx.UNASSESSED_BEACHES];
    assert.ok(all.length >= 7, 'the map lists every rated beach');
    for (const beach of all) {
      const level = globalThis.CGDanger.score(beach.id, status);
      assert.ok(level >= 1 && level <= 5, `${beach.id} has a level`);
      const expected = PROHIBITED.has(beach.id) ? 'no-swim' : tier(level);
      const sheet = shown(runInNewContext(`ratingDetail(${JSON.stringify(beach.id)}, ${NOON})`, ctx), 'ins');
      if (sheet !== expected) wrong.push(`${beach.id} ${status} level ${level}: sheet says ${sheet}, rule says ${expected}`);
      if (ctx.ZONES.includes(beach)) {
        ctx.__z = beach;
        const card = shown(runInNewContext('cardHTML(__z)', ctx), 'beach-status');
        // The dock card has no clock argument; a closed post turns high-risk into offDuty.
        const ok = card === expected || (expected === 'high-risk' && card === 'offDuty');
        if (!ok) wrong.push(`${beach.id} ${status} level ${level}: dock card says ${card}, rule says ${expected}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('the rule covers every rated beach in the danger table', () => {
  const ctx = load('baseline');
  const ids = [...ctx.ZONES, ...ctx.UNASSESSED_BEACHES].map(b => b.id).sort();
  assert.deepEqual(ids, [...BEACHES].sort());
});

test('a storm that lifts a beach a level lifts its instruction too', () => {
  const lifted = BEACHES.filter(id => !PROHIBITED.has(id) && tier(globalThis.CGDanger.score(id, 'storm')) !== tier(globalThis.CGDanger.score(id, 'baseline')));
  assert.ok(lifted.length > 0, 'at least one beach changes tier in a storm, so this test can go red');
  for (const id of lifted) {
    const at = status => shown(runInNewContext(`ratingDetail(${JSON.stringify(id)}, ${NOON})`, load(status)), 'ins');
    assert.notEqual(at('storm'), at('baseline'), `${id} storm instruction differs from baseline`);
  }
});

test('the lifeguard clock still overrides SOLO CON GUARDAVIDAS when the post is closed', () => {
  const ctx = load('baseline');
  const guarded = ctx.ZONES.filter(z => z.post && tier(globalThis.CGDanger.score(z.id, 'baseline')) === 'high-risk');
  assert.ok(guarded.length > 0, 'a guarded level-4 beach exists');
  for (const z of guarded) {
    assert.equal(shown(runInNewContext(`ratingDetail(${JSON.stringify(z.id)}, ${NIGHT})`, ctx), 'ins'), 'offDuty');
    // In a storm the level is 5 and the instruction is NO ENTRES, guard or not.
    assert.equal(shown(runInNewContext(`ratingDetail(${JSON.stringify(z.id)}, ${NIGHT})`, load('storm')), 'ins'), 'no-swim');
  }
});

test('beach data stores no instruction of its own', () => {
  const zones = slice('const ZONES = [', '\n];\n');
  assert.doesNotMatch(zones, /\bclass:\s*"(no-swim|high-risk|conditional|lower-risk)"/);
});
