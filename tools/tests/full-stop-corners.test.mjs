/* At full height the sheet and the beach list meet the white top bar. Rounded
   top corners there let the dark map show through as two wedges (v3 review,
   2026-12-16). The rule: square at full, round at peek and half. brand-b.css
   loads last, so its rule is the one that applies. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../../web/brand-b.css', import.meta.url), 'utf8');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({sel: m[1].trim(), body: m[2]}));
const squares = sel => rules.some(r => r.sel.split(',').map(s => s.trim()).includes(sel)
  && /border-top-left-radius:0/.test(r.body) && /border-top-right-radius:0/.test(r.body));

test('a panel at full height has square top corners where it meets the bar', () => {
  for (const sel of ['.sheet[data-stop=full]', '.dock-full .dock', '.list-expanded .dock']) {
    assert.ok(squares(sel), `${sel} squares its top corners`);
  }
});

test('peek and half keep their rounded corners over the map', () => {
  assert.ok(!squares('.sheet'), 'the base sheet is not squared');
  assert.ok(!rules.some(r => /\.sheet\[data-stop=(peek|half)\]/.test(r.sel) && /radius:0/.test(r.body)));
});
