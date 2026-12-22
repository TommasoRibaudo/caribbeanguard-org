/* Beside the verdict: only the time, "Actualizado HH:MM" (Daniel, 2026-12-16,
   v4). Who reviewed the beach, the source and the base level live in ONE place,
   "Fuentes y datos" at the bottom of the beach sheet. No per-section folds. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

await import('../../web/forecast.js');
const {CGForecast} = globalThis;
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const fn = name => {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} is in the map`);
  return html.slice(start, html.indexOf('\n}\n', start) + 3);
};

const FETCHED = Date.parse('2026-12-16T19:08:00Z') / 1000;   // 13:08 in Costa Rica
function prov({lang = 'es', fetched = FETCHED} = {}) {
  const ctx = {CGForecast, lang, windFetchedAt: fetched};
  runInNewContext(`${fn('verdictProv')}\nglobalThis.out = verdictProv('cg:zone/cocles');`, ctx);
  return ctx.out;
}

test('beside the verdict: the update time and nothing else', () => {
  assert.equal(prov(), '<p class="prov-short">Actualizado 13:08</p>');
  assert.equal(prov({lang: 'en'}), '<p class="prov-short">Updated 13:08</p>');
  // Every sheet that shows a verdict shows this line right under the beach name.
  for (const name of ['openZone', 'openUnassessedBeach']) {
    assert.match(fn(name), /<h2 id="sheet-title"[^>]*>[^\n]*<\/h2>\s*<div class="prov" data-rating-prov="[^"]+">\$\{verdictProv\(/, name);
  }
});

test('the time line never carries the review status, the source or the level', () => {
  const out = prov();
  assert.doesNotMatch(out, /revisi|Revisado|Guía|Nivel|base|Open-Meteo|<details/i);
  // And when nothing has been fetched it says so instead of inventing a time.
  assert.equal(prov({fetched: 0}), '<p class="prov-short">Sin actualizar</p>');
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
