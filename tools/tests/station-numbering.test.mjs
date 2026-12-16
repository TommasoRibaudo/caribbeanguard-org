import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {registryRows, renderModule} from '../build_station_registry.mjs';

await import('../../web/stations.js');
const S = globalThis.CGStations;
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = read('web/index.html');
const mapFunction = name => {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} is defined in the map`);
  return html.slice(start, html.indexOf('\n}\n', start) + 3);
};
// The live POSTS array, evaluated as the map evaluates it (proposed filtered out).
const postsSource = html.slice(html.indexOf('const POSTS = ['), html.indexOf('].filter(post => !post.proposed);') + 33);
const POSTS = runInNewContext(postsSource.replace('const POSTS =', '') , {});
// The source records the map draws, merged the way featureReviewReady merges them.
const features = new Map();
for (const file of ['web/data/full-map-geographic.geojson', 'web/data/review-features.geojson'])
  for (const f of JSON.parse(read(file)).features) features.set(f.id, {...features.get(f.id), ...f});
const hazards = new Set(JSON.parse(read('web/data/cg-hazards.geojson')).features.map(f => f.id));

const OLD_ALIASES = {est1: '19', est2: '20', est3: '23', est4: '24'};

test('stations.js is exactly what the generator writes from the registry CSV', () => {
  assert.equal(read('web/stations.js'), renderModule(registryRows(read('docs/data/station-registry.csv'))));
  assert.equal(S.rows.length, 40);
  assert.deepEqual(S.rows.map(r => r.n), Array.from({length: 40}, (_, i) => String(i + 1).padStart(2, '0')));
});

test('every old station id still resolves, as a QR value and as a full id', () => {
  assert.deepEqual([...S.aliases].sort(), Object.keys(OLD_ALIASES));
  for (const [alias, number] of Object.entries(OLD_ALIASES)) {
    assert.equal(S.resolve(alias)?.n, number, `?p=${alias}`);
    assert.equal(S.resolve(alias.toUpperCase())?.n, number, `?p=${alias.toUpperCase()}`);
    assert.equal(S.resolve(`cg:station/${alias}`)?.n, number, `cg:station/${alias}`);
    assert.equal(S.byId(`cg:station/${alias}`)?.n, number);
  }
});

test('every old alias and every public number opens something that is on the map', () => {
  const target = runInNewContext(mapFunction('stationLinkTarget') + 'stationLinkTarget', {CGStations: S, POSTS});
  const values = [...Object.keys(OLD_ALIASES), ...S.rows.filter(S.isPublic).map(r => r.n)];
  for (const value of values) {
    const t = target(value, features);
    assert.ok(t, `?p=${value} resolves`);
    assert.ok(t.post || t.feature, `?p=${value} opens a POSTS sheet or a drawn source record`);
  }
  // est2 is proposed: it has no POSTS sheet, so it must land on its review pin.
  assert.equal(target('est2', features).feature.id, 'cg:rescue/review-08');
  assert.equal(target('est1', features).post.id, 'cg:station/est1');
});

test('numbers resolve with or without the leading zero; source ids are not links', () => {
  for (const r of S.rows) {
    assert.equal(S.resolve(r.n)?.n, r.n);
    assert.equal(S.resolve(String(Number(r.n)))?.n, r.n);
  }
  for (const v of ['', '0', '41', '100', 'est9', 'pdf:rescue_station/278', 'aj:rescue_station/03', '1.2', '<b>'])
    assert.equal(S.resolve(v), null, v);
});

test('every id in the registry exists in the map data, so no alias points at nothing', () => {
  const postIds = new Set(POSTS.map(p => p.id));
  for (const r of S.rows) for (const id of r.ids)
    assert.ok(features.has(id) || hazards.has(id) || postIds.has(id), `${r.n}: ${id}`);
});

test('public display: "Estación NN · Beach" only for installed or shown stations', () => {
  assert.equal(S.label(S.resolve('19'), 'es'), 'Estación 19 · Chiquita');
  assert.equal(S.label(S.resolve('19'), 'en'), 'Station 19 · Chiquita');
  for (const r of S.rows) {
    const shown = ['installed_reported', 'shown_existing'].includes(r.status);
    assert.equal(S.isPublic(r), shown, r.n);
    assert.equal(S.label(r, 'es'), shown ? `Estación ${r.n} · ${r.beach}` : null, r.n);
  }
});

test('both deep-link routers go through the number line, never straight to POSTS', () => {
  assert.equal((html.match(/openStationLink\(p\)/g) || []).length, 2);
  assert.doesNotMatch(html, /POSTS\.find\([^)]*q\.get\(["']p["']\)/);
});

test('no station sheet or marker shows the old print-map X.Y number', () => {
  for (const name of ['openPost', 'stationHead', 'stationPennant']) assert.doesNotMatch(mapFunction(name), /\bp\.n\b|\.source\b/);
});
