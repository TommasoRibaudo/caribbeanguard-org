/* The verdict keeps one short who-and-when line beside it (the standing safety
   rule), and every source sits in ONE place: "Fuentes y datos" at the bottom of
   the beach sheet (Daniel, 2026-12-16, v4). No per-section disclosures. */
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

const FETCHED = Date.parse('2026-12-16T19:08:00Z') / 1000;   // 13:08 in Costa Rica
function prov({status = 'ok', reviewed = null, lang = 'es', id = 'cg:zone/cocles'} = {}) {
  const ctx = {CGForecast, CGDanger, lang, windFetchedAt: FETCHED, ZONES: [{id, character: {reviewed}}], CHARACTER_VALID_DAYS: 365,
    ratingDays: () => [{status}], Date, Math};
  runInNewContext(`${['localDate', 'fmtDate', 'characterState', 'verdictWho', 'verdictProv'].map(fn).join('\n')}
globalThis.out = verdictProv(${JSON.stringify(id)});`, ctx);
  return ctx.out;
}

test('who and when sit beside the verdict as one short line, with nothing folded there', () => {
  const out = prov();
  assert.equal(out, '<p class="prov-short">Sin revisión en la playa · 13:08</p>');
  assert.doesNotMatch(out, /<details/);
});

test('a named reviewer, a storm and unconfirmed weather are all said in that line', () => {
  assert.match(prov({reviewed: {by: 'Guardavidas Cocles', on: new Date().toISOString().slice(0, 10)}}), /Revisado por Guardavidas Cocles, \d/);
  assert.match(prov({status: 'storm'}), /tormentas previstas · 13:08/);
  assert.match(prov({status: 'unknown'}), /clima sin confirmar/);
  assert.match(prov({lang: 'en'}), /Not reviewed on the beach · 13:08/);
});

test('both beach sheets carry exactly one sources disclosure, Fuentes y datos, holding the data', () => {
  for (const name of ['openZone', 'openUnassessedBeach']) {
    const body = fn(name);
    const disclosures = body.match(/<details\b[^>]*>/g) || [];
    assert.equal(disclosures.length, 1, `${name}: one disclosure`);
    assert.match(body, /<details class="beach-background sources-and-data"><summary>\$\{lang==='es'\?'Fuentes y datos':'Sources and data'\}<\/summary>[\s\S]*?renderSourcesData\(/, `${name}: Fuentes y datos holds renderSourcesData`);
  }
  // The tiles and the verdict line render no disclosure of their own.
  for (const name of ['renderSeaTiles', 'verdictProv']) assert.doesNotMatch(fn(name), /<details/, name);
});

test('Fuentes y datos re-renders with the tiles when the forecast changes', () => {
  assert.match(fn('refreshBeachConditions'), /^\s*sheetBody\.querySelectorAll\('\[data-sources-data\]'\)\.forEach\([^\n]*renderSourcesData/m);
});
