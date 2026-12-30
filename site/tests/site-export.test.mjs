import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';

const out = fileURLToPath(new URL('../out/', import.meta.url));
const files = readdirSync(out).filter(name => name.endsWith('.html'));
const documents = files.map(file => ({ file, $: load(readFileSync(join(out, file), 'utf8')) }));
const origin = 'https://caribbeanguard.org';

test('map assets resolve inside the app at production clean URLs', () => {
  const $ = load(readFileSync(join(out, 'mapa/app/index.html'), 'utf8'));
  const references = $('script[src],link[href],img[src]').toArray()
    .map(el => $(el).attr('src') || $(el).attr('href'))
    .filter(ref => ref && !/^(https?:|data:|\/)/.test(ref));
  // These are runtime fetch/registration paths, resolved using the same base.
  references.push('sw.js', 'geometry.js', 'symbols.js');
  for (const route of ['/mapa/app', '/mapa/app/', '/mapa/app/index.html', '/mapa/app?z=cocles']) {
    const documentUrl = new URL(route, origin);
    const base = new URL($('base[href]').attr('href') || documentUrl.href, documentUrl);
    for (const ref of references) {
      const url = new URL(ref, base);
      assert.ok(url.pathname.startsWith('/mapa/app/'), `${route}: ${ref} escaped its asset directory`);
      assert.ok(existsSync(join(out, url.pathname.slice(1))), `${route}: missing ${url.pathname}`);
    }
  }
});
function targetFile(pathname) {
  const path = decodeURIComponent(pathname).replace(/^\/+/, '');
  return [resolve(out, path || 'index.html'), resolve(out, `${path}.html`), resolve(out, path, 'index.html')]
    .find(file => existsSync(file) && file.endsWith('.html'));
}

test('every exported content page has one main heading and a title', () => {
  assert.ok(files.length >= 20, 'Run the production build before this audit');
  for (const { file, $ } of documents) {
    if ($('meta[http-equiv="refresh"]').length) continue;
    assert.equal($('main h1').length, 1, `${file}: expected one H1`);
    assert.ok($('title').text().trim(), `${file}: missing document title`);
  }
});

test('internal links, anchor targets and local images resolve in the static export', () => {
  const failures = [];
  for (const { file, $ } of documents) {
    const current = `${origin}/${file === 'index.html' ? '' : file.replace(/\.html$/, '')}`;
    $('a[href],img[src],iframe[src],video source[src]').each((_, el) => {
      const raw = $(el).attr('href') || $(el).attr('src');
      if (!raw || /^(mailto:|tel:|data:)/.test(raw)) return;
      const url = new URL(raw, current);
      if (url.origin !== origin) return;
      const html = targetFile(url.pathname);
      const asset = resolve(out, decodeURIComponent(url.pathname).replace(/^\/+/, ''));
      if (!html && !existsSync(asset)) failures.push(`${file}: missing ${raw}`);
      if (html && url.hash) {
        const target = load(readFileSync(html, 'utf8'));
        const id = decodeURIComponent(url.hash.slice(1));
        if (!target('[id]').toArray().some(el => target(el).attr('id') === id)) failures.push(`${file}: missing anchor ${raw}`);
      }
    });
  }
  assert.deepEqual(failures, []);
});

test('the site packages the map and no longer redirects to an external host', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  assert.ok(!(config.redirects || []).some(rule => rule.source.startsWith('/mapa')));
  for (const path of ['mapa.html', 'mapa/overview.html', 'mapa/app/index.html', 'mapa/app/overview-places.json']) {
    assert.ok(existsSync(join(out, path)), `Missing ${path}`);
  }
  const places = JSON.parse(readFileSync(join(out, 'mapa/app/overview-places.json'), 'utf8'));
  assert.equal(places.length, 7);
  assert.ok(places.every(place => place.href.startsWith('/mapa?')));
  const worker = readFileSync(join(out, 'mapa/app/sw.js'), 'utf8');
  assert.match(worker, /k\.startsWith\("cg-website-map-"\) && k !== CACHE/);
  assert.ok(!worker.includes('caches.match('), 'Embedded map must not read stale caches from another app');
  const map = readFileSync(join(out, 'mapa/app/index.html'), 'utf8');
  assert.match(map, /const CG_HOME = "\/";/);
  assert.match(map, /href="\$\{CG_HOME\}" target="_top"/);
});

test('every page is sent with the basic security headers', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const all = (config.headers || []).find(rule => rule.source === '/(.*)');
  assert.ok(all, 'Missing the rule that covers every page');
  const sent = Object.fromEntries(all.headers.map(header => [header.key.toLowerCase(), header.value]));
  assert.equal(sent['x-content-type-options'], 'nosniff');
  // The website frames its own map, so framing stays allowed from this site only.
  assert.equal(sent['x-frame-options'], 'SAMEORIGIN');
  // The map asks where you are; nothing here needs a camera or a microphone.
  assert.match(sent['permissions-policy'], /geolocation=\(self\)/);
  assert.match(sent['permissions-policy'], /camera=\(\)/);
});

test('beach cards carry the map level band, point to today on the map, and hold no business content', () => {
  const $ = load(readFileSync(join(out, 'playas.html'), 'utf8'));
  const cards = $('main .beach-card').toArray();
  assert.equal(cards.length, 7);
  for (const card of cards) {
    const c = $(card);
    assert.match(c.find('.lv-num b').text(), /^[1-5]$/);
    assert.ok(c.find('.lv-ins .ins').text().trim(), 'instruction missing');
    // One short line under the band: the base-level label and the link to today.
    const foot = c.find('.lv-foot');
    assert.equal(foot.length, 1);
    assert.match(foot.find('.lv-prov').text(), /^Nivel base/);
    assert.match(foot.find('a.beach-today').attr('href'), /^\/mapa\?[zb]=[a-z-]+$/);
  }
  const main = $('main');
  assert.equal(main.find('a[href*="alianzas"], .ally-card, .ally-badge').length, 0);
  assert.doesNotMatch(main.text(), /aliad|patrocin/i);
});

test('Puerto Viejo, marked no-swimming, renders NO ENTRES AL AGUA with the level-5 band', () => {
  const $ = load(readFileSync(join(out, 'playas.html'), 'utf8'));
  const card = $('main .beach-card').filter((_, el) => $(el).find('h2').text().trim() === 'Puerto Viejo');
  assert.equal(card.length, 1);
  assert.equal(card.find('.lv-ins .ins').text().trim(), 'NO ENTRES AL AGUA');
  assert.ok(card.find('.lv').hasClass('l5') && card.find('.lv').hasClass('is-prohibited'));
  // The band must use whatever the map currently defines as level 5, not a pinned hex.
  const dangerJs = readFileSync(fileURLToPath(new URL('../../web/danger.js', import.meta.url)), 'utf8');
  const level5 = dangerJs.match(/colors\s*=\s*Object\.freeze\(\[([^\]]+)\]/)[1].match(/#[0-9a-f]{6}/gi)[4];
  const rating = card.find('.lv').attr('style').match(/--rating:\s*(#[0-9a-f]{6})/i)[1];
  assert.equal(rating.toLowerCase(), level5.toLowerCase());
  assert.match(card.find('.beach-card-head small').text(), /Prohibido nadar/);
});

test('folded copy stays in the page, and safety text is never folded', () => {
  const folded = {
    'donar.html': 'Tu donación nos ayuda a salvar vidas',
    'alianzas.html': 'La organización debe confirmar el alcance operativo',
  };
  for (const [file, phrase] of Object.entries(folded)) {
    const $ = load(readFileSync(join(out, file), 'utf8'));
    const fold = $('main details.fold').filter((_, el) => $(el).text().includes(phrase));
    assert.equal(fold.length, 1, `${file}: "${phrase}" is not in a fold`);
    assert.ok(fold.children('summary').text().trim(), `${file}: fold has no summary`);
  }
  for (const { file, $ } of documents) {
    $('main details.fold').each((_, el) => {
      assert.doesNotMatch($(el).text(), /NO ENTRES|GUARDAVIDAS|Nivel base|tienen prioridad|no confirma las condiciones/, `${file}: safety text folded away`);
    });
  }
  const $ = load(readFileSync(join(out, 'playas.html'), 'utf8'));
  assert.equal($('main details').length, 0);
});

test('page and header backgrounds are white; beige is for blocks only', () => {
  const css = [];
  const walk = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.css')) css.push(path);
    }
  };
  walk(join(out, '_next'));
  assert.ok(css.length > 0, 'no built stylesheet found');
  const sheets = css.map(path => readFileSync(path, 'utf8')).join('\n');
  const token = name => sheets.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{3,8})\\b`, 'i'))?.[1].toLowerCase();
  const isWhite = value => /^#(?:fff|ffffff|ffffff[0-9a-f]{2})$/i.test(value ?? '');
  assert.ok(isWhite(token('cg-page')), `--cg-page is ${token('cg-page')}, not white`);
  // Every rule that paints the page or the header: body, html, .site-header and
  // the open mobile menu. Each background must be white or the white page token.
  const surfaces = /^(?:html|body|\.site-header|\.mobile-nav)$/;
  let checked = 0;
  for (const [, selectors, body] of sheets.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(',').some(sel => surfaces.test(sel.trim()))) continue;
    for (const [, value] of body.matchAll(/background(?:-color)?:\s*([^;]+)/g)) {
      checked++;
      const v = value.trim().toLowerCase();
      const ok = isWhite(v) || v === 'var(--cg-page)' || v === 'var(--background)' || /^rgba\(255,\s*255,\s*255,/.test(v) || v === 'transparent';
      assert.ok(ok, `${selectors.trim()} paints ${v}`);
    }
  }
  assert.ok(checked >= 3, `only ${checked} page or header backgrounds found`);
  // --background feeds body in the base layer; it must resolve to the page token.
  assert.match(sheets, /:root\{[^}]*--background:\s*var\(--cg-page\)/);
  // Blocks use Bruma, the near-white logo-blue tint shared with the map.
  assert.equal(token('cg-card'), '#eef6fa');
  assert.equal(token('cg-tint'), '#eef6fa');
});

// Beige: a warm hue (20 to 60 degrees), some saturation, light. Catches the
// board's Arena, Tarjeta and Tint and any new warm off-white, not just a list.
function isBeige(hex) {
  let h = hex.replace('#', '').toLowerCase();
  if (h.length <= 4) h = h.slice(0, 3).split('').map(c => c + c).join('');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return false;
  const sat = d / (1 - Math.abs(2 * l - 1));
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  return hue >= 20 && hue <= 60 && sat >= 0.15 && l >= 0.7;
}

test('no beige token or colour anywhere on the site', () => {
  for (const hex of ['#F3EBDC', '#E8DDC8', '#FFFDF8', '#E2D5BC']) assert.ok(isBeige(hex), `${hex} should count as beige`);
  for (const hex of ['#FFFFFF', '#EEF6FA', '#DCEBF2', '#0D1F2D', '#875900', '#b14b1d']) assert.ok(!isBeige(hex), `${hex} is not beige`);
  const css = [];
  const walk = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.css')) css.push(path);
    }
  };
  walk(join(out, '_next'));
  const sources = css.map(path => [path, readFileSync(path, 'utf8')]);
  sources.push(['mapa/overview.html', readFileSync(join(out, 'mapa/overview.html'), 'utf8')]);
  for (const { file, $ } of documents) sources.push([file, $('[style]').toArray().map(el => $(el).attr('style')).join(';')]);
  let tokens = 0;
  for (const [name, text] of sources) {
    for (const [, prop, value] of text.matchAll(/(--[\w-]+):\s*([^;}]+)/g)) {
      tokens++;
      for (const hex of value.match(/#[0-9a-f]{3,8}\b/gi) ?? []) assert.ok(!isBeige(hex), `${name}: token ${prop} is beige (${hex})`);
    }
    for (const hex of text.match(/#[0-9a-f]{3,8}\b/gi) ?? []) assert.ok(!isBeige(hex), `${name}: beige colour ${hex}`);
  }
  assert.ok(tokens > 10, `only ${tokens} tokens scanned`);
});
