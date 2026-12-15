import test from 'node:test'
import assert from 'node:assert/strict'
import {matching,paginate,csv,providerOptions,validateSource,extensions} from '../web/src/directory.mjs'

const rows=Array.from({length:23},(_,i)=>({name:'Team_lead '+i,group:i%2?'Design':'Planning'}))
test('search ignores case, separators and word order and combines with the dropdown',()=>{
  assert.equal(matching(rows,'lead TEAM','Design',r=>r.name,r=>r.group).length,11)
  assert.deepEqual(matching(rows,'team-lead 22','Planning',r=>r.name,r=>r.group),[rows[22]])
  assert.equal(matching(rows,'unknown','',r=>r.name,r=>r.group).length,0)
})
test('page bounds stay valid as records disappear or the page size changes',()=>{
  assert.equal(paginate(rows,6,8).visible.length,5)
  assert.equal(paginate(rows.slice(0,3),6,4).page,1)
  assert.equal(paginate(rows,12,0).visible.length,12)
  assert.deepEqual(paginate([],6,3).visible,[])
  assert.deepEqual([1,2,3,4].flatMap(i=>paginate(rows,6,i).visible),rows)
})
test('CSV preserves Unicode, line breaks, double quotes and commas and neutralizes formulas',()=>{
  const data=csv([['বাংলা','Text,"and"\nmore',null,0],['  =2+2','+2','\t-value','@cmd']])
  assert.equal(data,'\ufeff"বাংলা","Text,""and""\nmore","","0"\r\n"\'  =2+2","\'+2","\'\t-value","\'@cmd"\r\n')
})
test('provider preview rejects malformed files before replacing the draft',()=>{
  assert.deepEqual(providerOptions('\ufeff{"Local":["Planner"]}'),{Local:['Planner']})
  for(const value of ['{}','[]','null','{','{"Cindy":1}','{"Cindy":[""]}','{"__proto__":["X"]}','{"1":["X"]}'])
    assert.throws(()=>providerOptions(value))
})
test('attachment limits and extension allowlist work on mixed-case filenames',()=>{
  for(const ext of extensions)validateSource({name:'brief.'+ext.toUpperCase(),size:1048576},1)
  for(const name of ['empty.md','brief.pdf.exe','txt','file.htm','name.'])assert.throws(()=>validateSource({name,size:name.startsWith('empty')?0:1},1))
  assert.throws(()=>validateSource({name:'brief.jpg',size:1048577},1))
})
