import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseDonationCopy} from '../src/lib/donation.ts';

// The real /donar copy, read from the content module so the test follows edits to it.
const source=readFileSync(new URL('../src/content/donar.ts',import.meta.url),'utf8');
const html=source.match(/'(<h1>[\s\S]*?)',\s*\]/)[1];
const paragraphs=[...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(m=>m[1].replace(/&nbsp;/g,' '));

test('every line of the organisation copy reaches the page, in order',()=>{
  const copy=parseDonationCopy(html);
  assert.ok(copy,'the current /donar copy must parse');
  const shown=[...copy.intro,...copy.groups.flatMap(g=>[g.label,...g.lines])];
  assert.deepEqual(shown,paragraphs);
  assert.equal(copy.title,'Apoya a Caribbean Guard');
  assert.equal(copy.heading,'Cómo donar');
});

test('each payment method keeps its own details',()=>{
  const groups=Object.fromEntries(parseDonationCopy(html).groups.map(g=>[g.label,g.lines]));
  assert.deepEqual(groups['Paypal'],['caribbeanguard.pv@gmail.com']);
  assert.deepEqual(groups['Sinpe Móvil'],['+506 8339 6566']);
  assert.equal(groups['Cuenta en Colones'].length,2);
});

test('copy that no longer matches the expected shape falls back instead of dropping lines',()=>{
  assert.equal(parseDonationCopy(html.replace('Banco Nacional de Costa Rica','Banco Popular')),null);
  assert.equal(parseDonationCopy(html.replace(/<h2>[\s\S]*$/,'')),null);
  assert.equal(parseDonationCopy(html.replace('<p style="white-space:pre-wrap;">+506 8339 6566</p>','')),null);
});
