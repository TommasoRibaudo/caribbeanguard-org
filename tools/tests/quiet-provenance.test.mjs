/* Softer sheet, less text at once (Daniel, 2026-12-16). The long provenance
   block folds into a "Detalles" disclosure, but the standing safety rule holds:
   who stands behind the verdict and when the weather was checked stay visible
   next to it, without opening anything. Tested on the rendered markup with
   every <details> body removed, which is what a reader sees first. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

await import('../../web/forecast.js');
await import('../../web/danger.js');
const {CGForecast, CGDanger} = globalThis;
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const fn = name => {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} is in the map`);
  return html.slice(start, html.indexOf('\n}\n', start) + 3);
};
const visible = out => out.replace(/<div class="quiet-body">[\s\S]*?<\/div><\/details>/g, '</details>');
const detailsOf = out => (out.match(/<div class="quiet-body">[\s\S]*?<\/div><\/details>/g) || []).join('');

const FETCHED = Date.parse('2026-12-16T19:08:00Z') / 1000;   // 13:08 in Costa Rica
function prov({status = 'ok', reviewed = null, lang = 'es', id = 'cg:zone/cocles'} = {}) {
  const zones = [{id, character: {reviewed}}];
  const ctx = {CGForecast, CGDanger, lang, windFetchedAt: FETCHED, ZONES: zones, CHARACTER_VALID_DAYS: 365,
    ratingDays: () => [{status}], CGSymbols: {svg: () => '<svg></svg>'}, Date, Math};
  runInNewContext(`${['localDate', 'fmtDate', 'characterState', 'verdictSource', 'verdictWho', 'quietDetails', 'verdictProv'].map(fn).join('\n')}
globalThis.out = verdictProv(${JSON.stringify(id)});`, ctx);
  return ctx.out;
}

test('who and when stay visible beside the verdict; the rest folds into Detalles', () => {
  const out = prov();
  const shown = visible(out);
  assert.match(shown, /Sin revisión en la playa/, 'who: nobody reviewed it on the beach');
  assert.match(shown, /13:08/, 'when: the time the weather was checked');
  assert.match(shown, /<summary>[\s\S]*Detalles/, 'one quiet disclosure follows');
  // The long form moved, it did not vanish: base level, source and time zone.
  const more = detailsOf(out);
  assert.match(more, /4\/5/); assert.match(more, /Open-Meteo/); assert.match(more, /hora de Costa Rica/);
  assert.doesNotMatch(shown, /Open-Meteo|hora de Costa Rica/, 'the short line stays short');
});

test('a named reviewer and the review date are visible, not folded', () => {
  const out = prov({reviewed: {by: 'Guardavidas Cocles', on: new Date().toISOString().slice(0, 10)}});
  assert.match(visible(out), /Revisado por Guardavidas Cocles, \d/);
});

test('storm and unconfirmed weather are said in the short line, never only in Detalles', () => {
  assert.match(visible(prov({status: 'storm'})), /tormentas previstas · 13:08/);
  assert.match(visible(prov({status: 'unknown'})), /clima sin confirmar/);
});

test('English reads the same way', () => {
  const shown = visible(prov({lang: 'en'}));
  assert.match(shown, /Not reviewed on the beach · 13:08/);
  assert.match(shown, /Details/);
});

test('the disclosure is native details/summary and never animates height', () => {
  assert.match(fn('quietDetails'), /<details[^>]*><summary>/);
  const css = readFileSync(new URL('../../web/brand-b.css', import.meta.url), 'utf8');
  const block = css.slice(css.indexOf('.quiet-details'), css.indexOf('Who and when, one short line'));
  assert.ok(block.length > 0, 'quiet-details styles exist');
  assert.doesNotMatch(block, /transition:[^;}]*(height|max-height|grid-template-rows)/, 'only the chevron turns');
  assert.doesNotMatch(block, /border(-top|-bottom)?:\s*1px/, 'no hairline around the disclosure');
});
