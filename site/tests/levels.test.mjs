import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {baseLevel, beachCopy, loadDanger, readDanger, INSTRUCTIONS, LEVEL_INSTRUCTION} from '../src/lib/levels.ts';
import {beaches, beachFeatureId, beachHref} from '../src/lib/directory.ts';

const root=new URL('../../',import.meta.url);
const dangerSource=readFileSync(new URL('web/danger.js',root),'utf8');
const mapHtml=readFileSync(new URL('web/index.html',root),'utf8');
const danger=readDanger(new URL('.',root).pathname.replace(/^\/([A-Za-z]:)/,'$1'));

test('every listed beach has a base level in the map source',()=>{
  for(const beach of beaches){
    const level=baseLevel(danger,beachFeatureId(beach),mapHtml);
    assert.ok(level,`${beach.name}: no level for ${beachFeatureId(beach)}`);
    assert.equal(level.level,danger.beaches[beachFeatureId(beach)]);
    assert.equal(level.color,danger.colors[level.treatment-1]);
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
  // A beach that is not prohibited keeps the level rule.
  assert.equal(baseLevel(danger,'cg:zone/punta-uva',mapHtml).key,LEVEL_INSTRUCTION[danger.beaches['cg:zone/punta-uva']]);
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

// NO-SWIMMING OVERRIDE (Daniel, 2026-12-16): a beach Caribbean Guard marks as
// no-swimming shows NO ENTRES AL AGUA whatever its level. Run against this
// branch's web/danger.js and, when CG_MAP_DANGER_JS points at it, the map
// branch's file too.
const PV='cg:zone/salsa-brava';
const sources=[['this branch',dangerSource]];
if(process.env.CG_MAP_DANGER_JS) sources.push(['map branch',readFileSync(process.env.CG_MAP_DANGER_JS,'utf8')]);
for(const [label,source] of sources){
  test(`Puerto Viejo shows NO ENTRES AL AGUA with the level-5 band (${label})`,()=>{
    const pv=baseLevel(loadDanger(source),PV,mapHtml);
    assert.equal(pv.key,'no-swim');
    assert.equal(pv.es,'NO ENTRES AL AGUA');
    assert.equal(pv.prohibited,true);
    assert.equal(pv.treatment,5);
    assert.equal(pv.color,loadDanger(source).colors[4]);
  });
}

test('every listed beach has its detail block in the map copy, so the copy check cannot silently miss',()=>{
  for(const beach of beaches) assert.ok(beachCopy(mapHtml,beachFeatureId(beach)),beachFeatureId(beach));
  assert.match(beachCopy(mapHtml,PV),/Prohibido nadar/);
});

// The map file may already export the flag and the rule. Strip both so the
// fallback and injection tests start from a map that exports neither.
const bare=dangerSource.replace(/\binstruction\b/g,'instructionUnused').replace(/\bprohibited\b/g,'prohibitedUnused');

test('fails closed on the copy when the map exports no flag, and only the copy drives it',()=>{
  const plain=loadDanger(bare);
  assert.equal(baseLevel(plain,PV,mapHtml).key,'no-swim');
  const scrubbed=beachCopy(mapHtml,PV).replace(/Prohibido nadar\.?/g,'').replace(/No swimming\.?/g,'').replace(/class:"no-swim"/,'class:"lower-risk"');
  const edited=mapHtml.replace(beachCopy(mapHtml,PV),scrubbed);
  assert.equal(baseLevel(plain,PV,edited).prohibited,false);
  assert.equal(baseLevel(plain,PV,edited).key,LEVEL_INSTRUCTION[plain.beaches[PV]]);
});

test('a prohibited flag or rule exported by the map is honoured without the copy',()=>{
  const flagged=bare.replace('root.CGDanger = Object.freeze({','const prohibited = Object.freeze({"cg:zone/salsa-brava": true});\n  root.CGDanger = Object.freeze({prohibited, ');
  assert.equal(baseLevel(loadDanger(flagged),PV).key,'no-swim');
  const asSet=bare.replace('root.CGDanger = Object.freeze({','const prohibited = new Set(["cg:zone/salsa-brava"]);\n  root.CGDanger = Object.freeze({prohibited, ');
  assert.equal(baseLevel(loadDanger(asSet),PV).treatment,5);
  const ruled=bare.replace('root.CGDanger = Object.freeze({','const instruction = (level, id) => id === "cg:zone/salsa-brava" ? "no-swim" : null;\n  root.CGDanger = Object.freeze({instruction, ');
  assert.equal(baseLevel(loadDanger(ruled),PV).key,'no-swim');
  assert.equal(baseLevel(loadDanger(ruled),'cg:zone/punta-uva').key,'lower-risk');
});
