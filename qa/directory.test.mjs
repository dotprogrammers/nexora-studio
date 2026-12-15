import test from 'node:test'
import assert from 'node:assert/strict'
import {matching,paginate,pageNumbers,pageSizes,filterOptions,directoryFacets,withFacets,csv,providerOptions,validateSource,extensions} from '../web/src/directory.mjs'

const rows=Array.from({length:23},(_,i)=>({name:'Team_lead '+i,group:i%2?'Design':'Planning'}))
if(!process.argv.includes('--fixture')) {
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
test('missing row collections and text values do not create phantom records',()=>{
  assert.deepEqual(matching(undefined,'','',r=>r.name,r=>r.group),[])
  assert.deepEqual(matching(null,'',''),[])
  assert.equal(matching([{name:undefined},{name:'Named'}],'named','',r=>r.name).length,1)
  assert.deepEqual(filterOptions(undefined,r=>r.status),[])
})
test('pagination never exposes NaN, negative or absent ranges',()=>{
  for(const size of [undefined,null,0,-1,NaN,Infinity,'bad',{},[]]) {
    const result=paginate(rows,size,NaN)
    assert.equal(result.page,1)
    assert.equal(result.visible.length,6)
    assert.equal(result.end,6)
    assert.equal(result.total,23)
  }
  const empty=paginate(undefined,5,100)
  assert.deepEqual([empty.page,empty.pages,empty.start,empty.end,empty.total],[1,1,0,0,0])
  assert.equal(paginate(rows,'5',3.9).page,3)
})
test('page sizes preserve caller defaults, sanitize invalid input and deduplicate',()=>{
  assert.deepEqual(pageSizes(5),[5,10,20])
  assert.deepEqual(pageSizes(6),[6,12,24])
  for(const invalid of [undefined,null,0,-2,NaN,Infinity,'bad'])assert.deepEqual(pageSizes(invalid),[6,12,24])
  assert.deepEqual(pageSizes(2.9),[2,4,8])
  assert.deepEqual(pageSizes(Number.MAX_SAFE_INTEGER),[Number.MAX_SAFE_INTEGER])
})
test('numbered page ranges include bounds and current page without unbounded output',()=>{
  assert.deepEqual(pageNumbers(1,4),[1,2,3,4])
  assert.deepEqual(pageNumbers(undefined,undefined),[1])
  assert.deepEqual(pageNumbers(50,100),[1,'before',49,50,51,'after',100])
  for(let count=1;count<=90;count++)for(let wanted=0;wanted<=count+3;wanted++) {
    const range=pageNumbers(wanted,count),numeric=range.filter(n=>typeof n==='number')
    const current=Math.min(Math.max(wanted,1),count)
    assert.equal(numeric[0],1)
    assert.equal(numeric.at(-1),count)
    assert.ok(numeric.includes(current))
    assert.ok(range.length<=7)
    assert.equal(new Set(range).size,range.length)
    assert.ok(numeric.every((n,i)=>i===0||n>numeric[i-1]))
  }
})
test('filter choices omit absent values, retain valid zero/false and use natural ordering',()=>{
  const choices=filterOptions([undefined,null,'',NaN,'10','2',0,false,'2',{}].map(value=>({value})),r=>r.value)
  assert.deepEqual(choices,['0','2','10','false'])
  assert.deepEqual(filterOptions(rows),[])
})
test('optional facets combine with existing search and group filters',()=>{
  const source=[{name:'First Project',status:'active',provider:'Local',model:'fast'},{name:'Second Project',status:'active',provider:'Cindy',model:'core'},{name:'Third Project',status:'held',provider:'Cindy',model:'core'}]
  const facets=[{label:'Provider',value:r=>r.provider},{label:'Model',value:r=>r.model}]
  const filtered=matching(source,'PROJECT','active',r=>r.name,r=>r.status)
  assert.deepEqual(withFacets(filtered,facets,{Provider:'Cindy',Model:'core'}),[source[1]])
  assert.deepEqual(withFacets(source,facets,{Provider:'Local',Model:'core'}),[])
})
test('no facet selection includes rows with absent provider/model values',()=>{
  const source=[{provider:'Local'},{provider:null},{}]
  const facets=[{label:'Provider',value:r=>r.provider}]
  for(const selections of [undefined,null,{}, {Provider:''},Object.create({Provider:'Local'})])assert.deepEqual(withFacets(source,facets,selections),source)
  assert.deepEqual(withFacets(source,facets,{Provider:'Local'}),[source[0]])
  assert.deepEqual(withFacets(undefined,facets,{}),[])
})
test('facet definitions tolerate absent/invalid entries and duplicate labels',()=>{
  assert.deepEqual(directoryFacets(),[])
  const definitions=directoryFacets([null,{}, {label:'Provider',value:r=>r.provider},{label:' provider ',value:r=>r.other},{label:'Model',value:'model'},{label:' ',value:()=>1}])
  assert.equal(definitions.length,1)
  assert.equal(definitions[0].label,'Provider')
  assert.equal(withFacets([{provider:'Local'}],[{label:'constructor',value:r=>r.provider}],{}).length,1)
})
test('numeric primary group values can be selected without dropping zero',()=>{
  const source=[{state:0},{state:1},{state:null}]
  assert.deepEqual(matching(source,'','0',()=>'',r=>r.state),[source[0]])
})
test('CSV export covers the complete filtered set instead of a visible page',()=>{
  const source=Array.from({length:35},(_,i)=>({name:i===0?' =SAFE-SYNTHETIC':'Row '+i,provider:i%2?'Local':'Cindy'}))
  const found=withFacets(source,[{label:'Provider',value:r=>r.provider}],{Provider:'Cindy'})
  assert.equal(paginate(found,5,2).visible.length,5)
  const data=csv([['Name'],...found.map(r=>[r.name])])
  assert.equal(data.split('\r\n').filter(Boolean).length,found.length+1)
  assert.ok(data.includes('Row 34'))
  assert.ok(data.includes("' =SAFE-SYNTHETIC"))
})
test('CSV neutralizes control-prefixed formulas and strips null bytes',()=>{
  for(const value of ['=1',' +1','\n=1','\r=1','\t=1','\uFEFF@cmd','-1','\0=1'])assert.ok(csv([[value]]).startsWith('\ufeff"\''))
  assert.equal(csv([['a\0b']]),'\ufeff"ab"\r\n')
})
}
