import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {analyzeBlueprint,cleanCatalog,digestBlueprint,emptyBlueprint,FIELDWORK_SAMPLE,isBuilderShape,mapLayout,removeService,renameService} from './blueprint.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const rejected = value => assert.equal(analyzeBlueprint(value).spec,null);
test('normalized fieldwork sample matches shared digest and four build waves', async () => {
  const source = JSON.parse(await readFile(new URL('../../public/examples/fieldwork-blueprint.json', import.meta.url),'utf8'));
  const a = analyzeBlueprint(source);
  assert.deepEqual(a.spec,FIELDWORK_SAMPLE);
  assert.equal(await digestBlueprint(a.spec),'678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503');
  assert.deepEqual(a.waves,[['identity','reporting'],['observations','media'],['synchronization'],['field-gateway']]);
});
test('optional fields receive canonical defaults and ordered keys',() => {
  const a = analyzeBlueprint({schema:'studio.project/v1',targets:['linux'],services:[{id:'api',stack:'node'}]});
  assert.deepEqual(a.spec.services[0],{id:'api',stack:'node',dependsOn:[],store:'none',protocol:'http'});
  assert.deepEqual(Object.keys(a.spec),['schema','targets','services','events']);
  assert.deepEqual(a.spec.events,[]);
});
test('malformed JSON, nonobjects and oversized input are recoverable findings',() => {
  for(const value of ['{', 'null','[]',42,'x'.repeat(65537)]) rejected(value);
});
test('unexpected fields cannot become commands, files or endpoints',() => {
  rejected({...emptyBlueprint(),command:'synthetic-only'});
  const s=emptyBlueprint();s.services[0].endpoint='https://example.invalid';rejected(s);
  const e=clone(FIELDWORK_SAMPLE);e.events[0].file='synthetic';rejected(e);
});
test('non-list collections and invalid service members are rejected',() => {
  for(const key of ['services','events','targets']) rejected({...emptyBlueprint(),[key]:{}});
  rejected({...emptyBlueprint(),services:[null]});
  const s=emptyBlueprint();s.services[0].dependsOn={};rejected(s);
});
test('service, target and event cardinality limits hold',() => {
  rejected({...emptyBlueprint(),services:[]});rejected({...emptyBlueprint(),targets:[]});
  rejected({...emptyBlueprint(),targets:Array.from({length:13},(_,i)=>'os-'+i)});
  rejected({...emptyBlueprint(),services:Array.from({length:41},(_,i)=>({id:'svc-'+i,stack:'go'}))});
  rejected({...FIELDWORK_SAMPLE,events:Array.from({length:101},(_,i)=>({from:'media',to:'reporting',topic:'topic-'+i}))});
});
test('identifiers reject commands, paths, uppercase and oversized values',() => {
  for(const id of ['UPPER','1first','../path','safe;echo','a'.repeat(41),'','with space']){
    const s=emptyBlueprint();s.services[0].id=id;rejected(s);
  }
  const s=emptyBlueprint();s.services[0].id='a'.repeat(40);assert.ok(analyzeBlueprint(s).spec);
});
test('all Windows reserved service filenames are rejected',() => {
  for(const id of ['con','prn','aux','nul',...Array.from({length:9},(_,i)=>'com'+(i+1)),...Array.from({length:9},(_,i)=>'lpt'+(i+1))]){
    const s=emptyBlueprint();s.services[0].id=id;rejected(s);
  }
});
test('duplicate identifiers and dependencies are rejected',() => {
  const a=emptyBlueprint();a.targets=['linux','linux'];rejected(a);
  const b=emptyBlueprint();b.services.push({...b.services[0]});rejected(b);
  const c=clone(FIELDWORK_SAMPLE);c.services[1].dependsOn=['identity','identity'];rejected(c);
});
test('dangling and self startup references are rejected',() => {
  const a=emptyBlueprint();a.services[0].dependsOn=['missing'];rejected(a);
  const b=emptyBlueprint();b.services[0].dependsOn=['gateway'];rejected(b);
});
test('startup cycles reject while event cycles become human-review warnings',() => {
  const a=clone(FIELDWORK_SAMPLE);a.services[0].dependsOn=['observations'];rejected(a);
  const b=clone(FIELDWORK_SAMPLE);b.events.push({from:'reporting',to:'observations',topic:'report-ready'});
  const result=analyzeBlueprint(b);assert.ok(result.spec);assert.ok(result.warnings.some(w=>w.includes('Event routes contain a cycle')));
  assert.deepEqual(result.waves,analyzeBlueprint(FIELDWORK_SAMPLE).waves);
});
test('duplicate, dangling and self event routes are rejected',() => {
  const a=clone(FIELDWORK_SAMPLE);a.events.push({...a.events[0]});rejected(a);
  const b=clone(FIELDWORK_SAMPLE);b.events[0].to='missing';rejected(b);
  const c=clone(FIELDWORK_SAMPLE);c.events[0].to=c.events[0].from;rejected(c);
});
test('custom stacks and targets remain designs with explicit warnings',() => {
  const a=emptyBlueprint();a.targets=['freebsd'];a.services[0].stack='elixir';
  const result=analyzeBlueprint(a);assert.ok(result.spec);
  assert.ok(result.warnings.some(w=>w.includes('custom stack')));assert.ok(result.warnings.some(w=>w.includes('custom target')));
  assert.ok(result.checks.every(c=>c.id&&c.title&&c.detail&&Object.hasOwn(c,'service')));
});
test('rename follows both dependency and event references without mutating the original',() => {
  const original=clone(FIELDWORK_SAMPLE);const changed=renameService(original,1,'survey');
  assert.equal(changed.events[0].from,'survey');assert.ok(changed.services[3].dependsOn.includes('survey'));
  assert.equal(original.services[1].id,'observations');assert.ok(analyzeBlueprint(changed).spec);
});
test('remove prunes connected references and leaves unrelated routes intact',() => {
  const changed=removeService(FIELDWORK_SAMPLE,1);
  assert.equal(changed.services.length,5);assert.deepEqual(changed.services[2].dependsOn,['media']);
  assert.equal(changed.events.length,1);assert.equal(changed.events[0].from,'media');
});
test('malformed collections use JSON recovery rather than crashing the builder',() => {
  assert.equal(isBuilderShape(null),false);assert.equal(isBuilderShape({targets:[],services:[null]}),false);
  const a=emptyBlueprint();a.services[0].dependsOn='bad';assert.equal(isBuilderShape(a),false);
  assert.equal(isBuilderShape(emptyBlueprint()),true);
});
test('catalog accepts only bounded, unique identifier/name lists',() => {
  const valid={schema:'studio.catalog/v1',stacks:[{id:'node',name:'Node.js'}],targets:[{id:'linux',name:'Linux'}]};
  assert.ok(cleanCatalog(valid));assert.equal(cleanCatalog({}),null);
  assert.equal(cleanCatalog({...valid,stacks:[{name:'Missing ID'}]}),null);
  assert.equal(cleanCatalog({...valid,targets:[{id:'linux',name:'Linux'},{id:'linux',name:'Duplicate'}]}),null);
});
test('maximum supported design yields bounded, complete map coordinates',() => {
  const services=Array.from({length:40},(_,i)=>({id:'svc-'+i,stack:'go',dependsOn:i?['svc-'+(i-1)]:[],store:'none',protocol:'http'}));
  const events=Array.from({length:100},(_,i)=>({from:'svc-'+(i%40),to:'svc-'+((i+1)%40),topic:'topic-'+i}));
  const input={schema:'studio.project/v1',targets:['linux'],services,events};
  const start=performance.now();let analysis;
  for(let i=0;i<100;i++)analysis=analyzeBlueprint(input);
  const elapsed=performance.now()-start;
  assert.ok(analysis.spec);assert.equal(analysis.waves.length,40);
  const layout=mapLayout(analysis.spec,analysis.waves);assert.equal(layout.coordinates.size,40);
  console.log(JSON.stringify({benchmark:'40 services / 100 events / 100 local analyses',totalMs:Number(elapsed.toFixed(2)),meanMs:Number((elapsed/100).toFixed(3)),mapWidth:layout.width}));
});
