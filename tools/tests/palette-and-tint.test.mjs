/* Round 5 (Daniel, 2026-12-16): softer colours and a blue tint for blocks.
   The danger palette may soften only within three limits: white text stays at
   4.5:1 or more on every level, the ladder keeps its lightness order, and the
   patterns stay. The block tint is a near-white of the logo's blue, readable
   for every text colour on it, and never near the level-1 or level-2 hue. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

await import('../../web/danger.js');
const {CGDanger} = globalThis;
const css = readFileSync(new URL('../../web/brand-b.css', import.meta.url), 'utf8');
const token = name => css.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1];

const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(1 + i, 3 + i), 16) / 255);
const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const lum = h => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
function oklch(h) {
  const [r, g, b] = rgb(h).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return {L, C: Math.hypot(A, B), H: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360};
}
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// The palette as it stood before round 5, kept here as the reference.
const BEFORE = ['#247462', '#497329', '#875900', '#b14b1d', '#ad2439'];
const order = list => list.map((h, i) => [oklch(h).L, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

test('white text stays at 4.5:1 or more on every danger level', () => {
  for (const [i, colour] of CGDanger.colors.entries()) {
    assert.ok(contrast('#FFFFFF', colour) >= 4.5, `level ${i + 1} ${colour}: ${contrast('#FFFFFF', colour).toFixed(2)}`);
  }
});

test('the softened ladder keeps its lightness order, hue and level count, and is not more saturated', () => {
  assert.equal(CGDanger.colors.length, 5);
  assert.deepEqual(order(CGDanger.colors), order(BEFORE), 'same order in lightness');
  CGDanger.colors.forEach((colour, i) => {
    const now = oklch(colour), was = oklch(BEFORE[i]);
    assert.ok(now.C <= was.C + 1e-3, `level ${i + 1} is not more saturated`);
    assert.ok(now.C >= was.C * 0.75, `level ${i + 1} softened a little, not washed out`);
    assert.ok(hueGap(now.H, was.H) < 6, `level ${i + 1} keeps its hue`);
  });
});

test('the level patterns are still there for levels 3, 4 and 5', () => {
  for (const n of [3, 4, 5]) assert.match(css, new RegExp(`\\.l${n}\\{--w:\\d+px;--pat:repeating-linear-gradient`), `level ${n} pattern`);
});

test('the block tint is a near-white of the logo blue, readable, and never reads as a level', () => {
  const tint = token('b-sand');
  const t = oklch(tint);
  assert.ok(contrast('#FFFFFF', tint) < 1.15, `nearly white: ${contrast('#FFFFFF', tint).toFixed(3)}`);
  assert.ok(contrast('#FFFFFF', tint) > 1.03, 'but visibly a block');
  assert.ok(hueGap(t.H, oklch('#4CCCF4').H) < 10, 'the logo sky blue, not beige or grey');
  for (const level of [0, 1]) {
    assert.ok(hueGap(t.H, oklch(CGDanger.colors[level]).H) > 30, `far from the level ${level + 1} hue`);
  }
  for (const ground of ['b-sand', 'b-tint']) {   // the block tint and the pills on it, shared with the site
    for (const name of ['b-ink', 'b-muted', 'b-focus']) {
      assert.ok(contrast(token(name), token(ground)) >= 4.5, `${name} on ${ground}: ${contrast(token(name), token(ground)).toFixed(2)}`);
    }
  }
});
