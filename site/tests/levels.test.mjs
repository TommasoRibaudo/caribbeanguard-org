import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {baseLevel, loadDanger, readDanger, INSTRUCTIONS, LEVEL_INSTRUCTION} from '../src/lib/levels.ts';
import {beaches, beachFeatureId, beachHref} from '../src/lib/directory.ts';

const root=new URL('../../',import.meta.url);
const dangerSource=readFileSync(new URL('web/danger.js',root),'utf8');
const mapHtml=readFileSync(new URL('web/index.html',root),'utf8');
const danger=readDanger(new URL('.',root).pathname.replace(/^\/([A-Za-z]:)/,'$1'));

test('every listed beach has a base level in the map source',()=>{
  for(const beach of beaches){
    const level=baseLevel(danger,beachFeatureId(beach));
    assert.ok(level,`${beach.name}: no level for ${beachFeatureId(beach)}`);
    assert.equal(level.level,danger.beaches[beachFeatureId(beach)]);
    assert.equal(level.color,danger.colors[level.level-1]);
  }
});

test('levels come from web/danger.js, not from a copy',()=>{
  const edited=loadDanger(dangerSource.replace(/"cg:zone\/cocles":\s*\d/,'"cg:zone/cocles": 1'));
  assert.equal(baseLevel(edited,'cg:zone/cocles').level,1);
  assert.equal(baseLevel(edited,'cg:zone/cocles').key,'lower-risk');
  assert.equal(baseLevel(edited,'cg:zone/unknown'),null);
});

test('the instruction follows the level exactly as the map maps it',()=>{
  assert.deepEqual(Object.fromEntries([1,2,3,4,5].map(l=>[l,LEVEL_INSTRUCTION[l]])),
    {1:'lower-risk',2:'lower-risk',3:'conditional',4:'high-risk',5:'no-swim'});
  // Once the map exports its own rule, the site must agree with it level by level.
  if(typeof danger.instruction==='function')
    for(const l of [1,2,3,4,5]) assert.equal(LEVEL_INSTRUCTION[l],danger.instruction(l),`level ${l}`);
});

test('instruction words match the map, in Spanish and English',()=>{
  for(const [key,words] of Object.entries(INSTRUCTIONS)){
    assert.ok(mapHtml.includes(`"${key}":"${words.es}"`),`es ${key}`);
    assert.ok(mapHtml.includes(`"${key}":"${words.en}"`),`en ${key}`);
  }
});

test('each beach links to itself on the map, the same id the level uses',()=>{
  for(const beach of beaches){
    const href=new URL(beachHref(beach),'https://x.test');
    const [kind,id]=beachFeatureId(beach).slice(3).split('/');
    assert.equal(href.searchParams.get(kind==='zone'?'z':'b'),id);
  }
});
