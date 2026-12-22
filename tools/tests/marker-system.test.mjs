/* One marker system (Daniel, 2026-12-16). Static guards; the browser side is
   tools/tests/test_markers.py. Every point marker comes from one factory,
   CGSymbols.marker; stations carry no digits; the legend covers every type;
   proposed is never solid; every marker icon is the same Phosphor duotone set. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const html = read('web/index.html');
const css = read('web/brand-b.css');
const context = {window: {}};
runInNewContext(read('web/symbols.js'), context);
const S = context.window.CGSymbols;

// divIcons that are not point markers: text labels, the beach name pills,
// the reader's own location dot, and the review tool's pin.
const NOT_POINTS = new Set(['lbl', 'lbl zone area-label', 'cg-gps-marker', 'review-pin']);

test('every point marker on the map is built by the one marker factory', () => {
  const icons = [...html.matchAll(/L\.divIcon\(\{([\s\S]*?)\}\)/g)].map(m => m[1]);
  assert.ok(icons.length >= 8, 'found the divIcons');
  let points = 0;
  for (const body of icons) {
    const cls = (body.match(/className\s*:\s*(["'`])([^"'`]*)\1/) || [])[2] ?? '';
    const base = cls.replace(/\$\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
    if (NOT_POINTS.has(base) || base.startsWith('lbl ')) continue;
    points++;
    assert.match(body, /CGSymbols\.marker\(|stationMark\(/, `point marker "${base}" uses the factory`);
    assert.doesNotMatch(body, /CGSymbols\.badge\(|projected-number|pennant/, `no old disc, number or pennant in "${base}"`);
  }
  assert.ok(points >= 4, `station, projected, access and reference markers checked (${points})`);
  assert.doesNotMatch(html, /rescue-count|class="pennant|projected-number"/, 'the count badge, pennant and number badge are gone');
});

test('every marker type is the same shield; types differ by size, fill and icon only', () => {
  for (const type of S.markerTypes) {
    const out = S.marker(type);
    const bodies = [...out.matchAll(/class="mk-body" d="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(bodies, [S.shield], `${type}: the one shape`);
    assert.doesNotMatch(out.replace(/<[^>]+>/g, ''), /\d/, `${type}: no digits`);
  }
  assert.notEqual(S.marker('rescue').match(/data-icon="([^"]+)"/)[1], S.marker('medical').match(/data-icon="([^"]+)"/)[1]);
});

test('every marker icon is Phosphor duotone on the same 256 grid, so strokes match', () => {
  for (const type of S.markerTypes) {
    const icon = S.marker(type).match(/<svg class="cg-icon[^>]*>/)[0];
    assert.match(icon, /cg-duotone/, `${type} is duotone`);
    assert.match(icon, /viewBox="0 0 256 256"/, `${type} is on the Phosphor grid`);
  }
});

test('proposed is never solid: white fill and a dashed outline', () => {
  const rule = css.match(/\.mk-proposed\{([^}]*)\}/)[1];
  assert.match(rule, /--mk-fill:(#fff|#FFFFFF|transparent)/i);
  assert.match(css, /\.mk-proposed \.mk-body\{stroke-dasharray:\s*\d/);
  assert.doesNotMatch(css, /\.mk-proposed[^{]*\{[^}]*stroke-dasharray:\s*none/);
});

test('the legend has a marker for every map marker type', () => {
  const block = html.match(/const LEGEND_MARKER = \{([\s\S]*?)\};/)[1];
  const legend = new Set([...block.matchAll(/:'([a-z_]+)'/g)].map(m => m[1]));
  legend.add('access');   // drawn next to the road swatch in the access row
  for (const type of S.markerTypes.filter(t => t !== 'proposed')) assert.ok(legend.has(type), `legend teaches ${type}`);
  assert.match(html, /CGSymbols\.marker\('access'\)/);
});
