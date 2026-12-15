import React,{useEffect,useId,useRef,useState} from 'react'
import {ChevronDown,ChevronLeft,ChevronRight,Download,Search,Upload,RotateCcw} from 'lucide-react'
import {csv,matching,paginate,pageNumbers,pageSizes,filterOptions,directoryFacets,withFacets,selectionValue,providerOptions,extensions,validateSource} from './directory.mjs'
import './directory-controls.css'

function save(name, data, type) {
  const url = URL.createObjectURL(new Blob([data],{type}))
  const link = document.createElement('a')
  link.href=url
  link.download=name
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Keep it alive for WebKit's asynchronous download process.
  window.setTimeout(()=>URL.revokeObjectURL(url),60000)
}

export function Directory({label,rows,text,group,filterName='status',columns,values,children,
  size=6,className='',empty='No results',placeholder,searchLabel,facets=[]}) {
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('')
  const [selections,setSelections]=useState({})
  const sizes=pageSizes(size),base=sizes[0]
  const [wanted,go]=useState(1),[chosenSize,resize]=useState(base)
  const perPage=sizes.includes(chosenSize)?chosenSize:base
  const box=useRef(null),search=useRef(null),pageRefs=useRef(new Map()),focusPage=useRef(null)
  const uid=useId().replaceAll(':','')
  const records=Array.isArray(rows)?rows:[]
  const options=filterOptions(records,group)
  const extra=directoryFacets(facets)
  const facetKeys=JSON.stringify(extra.map(facet=>facet.label))
  const selected=key=>Object.prototype.hasOwnProperty.call(selections,key)?selectionValue(selections[key]):''
  const hasFilters=Boolean(query||filter||extra.some(facet=>selected(facet.label)))
  const found=withFacets(matching(records,query,filter,text,group),extra,selections)
  const {page,pages,start,end,visible}=paginate(found,perPage,wanted)
  const numbers=pageNumbers(page,pages)
  const canExport=Array.isArray(columns)&&typeof values==='function'
  useEffect(()=>{resize(base);go(1)},[base])
  // A live refresh may remove the last page. Persist the clamp so later growth
  // does not unexpectedly jump back to an old out-of-range page.
  useEffect(()=>{if(wanted!==page)go(page)},[wanted,page])
  useEffect(()=>{
    const keys=JSON.parse(facetKeys)
    setSelections(previous=>{
      const entries=Object.entries(previous).filter(([key])=>keys.includes(key))
      return entries.length===Object.keys(previous).length?previous:Object.fromEntries(entries)
    })
  },[facetKeys])
  useEffect(()=>{
    if(focusPage.current===null)return
    const target=pageRefs.current.get(page)||box.current
    target?.focus({preventScroll:true});focusPage.current=null
  },[page,pages,perPage])
  const reset=()=>{setQuery('');setFilter('');setSelections({});go(1);search.current?.focus({preventScroll:true})}
  const change=(next,event)=>{
    const bounded=paginate(found,perPage,next).page
    if(bounded===page)return
    if(event?.detail===0 && (event.currentTarget.dataset.page || bounded===1 || bounded===pages))focusPage.current=bounded
    go(bounded)
    if(box.current?.getBoundingClientRect().top<0)box.current.scrollIntoView({block:'start',behavior:'instant'})
  }
  const format=value=>String(value).replaceAll('_',' ').replace(/^./,c=>c.toUpperCase())
  const plural=value=>{
    const word=String(value).replaceAll('_',' ').toLowerCase()
    if(word==='status')return 'statuses'
    if(/[^aeiou]y$/.test(word))return word.slice(0,-1)+'ies'
    return word+(/(?:s|x|z|ch|sh)$/.test(word)?'es':'s')
  }
  const selectControl=(caption,ariaLabel,value,choices,onChange,id)=> <label className="directory-control" htmlFor={id}>
    <span className="directory-control-caption">{format(caption)}</span>
    <span className="directory-select-shell"><select id={id} aria-label={ariaLabel} value={value} disabled={!choices.length&&!value} onChange={onChange}>
      <option value="">All {plural(caption)}</option>
      {value&&!choices.includes(value)&&<option value={value}>{format(value)} (unavailable)</option>}
      {choices.map(option=><option key={option} value={option}>{format(option)}</option>)}
    </select><ChevronDown aria-hidden="true"/></span>
  </label>
  const moveFocus=event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return
    const current=Number(event.target.dataset.page)
    if(!current)return
    const numeric=numbers.filter(number=>typeof number==='number')
    const index=numeric.indexOf(current)
    const next=event.key==='Home'?numeric[0]:event.key==='End'?numeric.at(-1):numeric[(index+(event.key==='ArrowLeft'?-1:1)+numeric.length)%numeric.length]
    event.preventDefault();pageRefs.current.get(next)?.focus({preventScroll:true})
  }
  const range=found.length?(start+1)+'–'+end+' of '+found.length:'0 results'
  return <div ref={box} role="region" aria-label={label} tabIndex={-1} className="records">
    <div className="tools directory-controls-toolbar">
      <label className="directory-search-control" htmlFor={uid+'-search'}><span className="directory-control-caption">Search</span><span className="find"><Search aria-hidden="true"/><input id={uid+'-search'} ref={search} type="search" value={query} aria-label={searchLabel||'Search '+label} placeholder={placeholder||'Search '+String(label||'records').toLowerCase()} onChange={e=>{setQuery(e.target.value);go(1)}}/></span></label>
      {selectControl(filterName,label+' '+filterName,filter,options,e=>{setFilter(e.target.value);go(1)},uid+'-primary')}
      {extra.map((facet,index)=><React.Fragment key={facet.label}>{selectControl(facet.label,label+' '+facet.label,selected(facet.label),filterOptions(records,facet.value),e=>{setSelections(previous=>({...previous,[facet.label]:e.target.value}));go(1)},uid+'-facet-'+index)}</React.Fragment>)}
      {columns&&<button type="button" className="csv" disabled={!found.length||!canExport} aria-label={'Export filtered '+label+' as CSV'} title="Export all matching rows across pages" onClick={()=>save('Studio-'+String(label||'records').toLowerCase().replaceAll(' ','-')+'.csv',csv([columns,...found.map(values)]),'text/csv;charset=utf-8')}><Download aria-hidden="true"/>CSV</button>}
    </div>
    <div className="results directory-results"><span role="status" aria-live="polite" aria-atomic="true">{range}{hasFilters&&<span className="directory-total">{found.length?' '+(found.length===1?'match':'matches'):''} · {records.length} total</span>}</span>
      {hasFilters&&<button type="button" className="reset-list" onClick={reset}><RotateCcw aria-hidden="true"/>Reset</button>}
    </div>
    {visible.length ? <div className={className}>{visible.map(children)}</div> : <p className="empty directory-empty">{records.length?'No matches. Try a different search or filter.':empty}</p>}
    {(records.length>base||perPage!==base)&&<nav className="pager directory-pagination" aria-label={label+' pages'}>
      <label className="directory-page-size" htmlFor={uid+'-size'}><span>Show</span><span className="directory-select-shell"><select id={uid+'-size'} aria-label={label+' rows per page'} value={perPage} onChange={e=>{resize(Number(e.target.value));go(1)}}>{sizes.map(number=><option key={number} value={number}>{number}</option>)}</select><ChevronDown aria-hidden="true"/></span></label>
      <span className="directory-page-summary">Page {page} of {pages}</span>
      <div className="directory-pagination-main"><button type="button" aria-label={'Previous '+label+' page'} disabled={page<=1} onClick={event=>change(page-1,event)}><ChevronLeft aria-hidden="true"/></button>
      <div className="directory-page-numbers" onKeyDown={moveFocus}>{numbers.map(number=>typeof number==='number'?<button type="button" key={number} ref={element=>{if(element)pageRefs.current.set(number,element);else pageRefs.current.delete(number)}} data-page={number} aria-label={label+' page '+number} aria-current={number===page?'page':undefined} onClick={event=>change(number,event)}>{number}</button>:<span key={number} className="directory-page-gap" aria-hidden="true">…</span>)}</div>
      <button type="button" aria-label={'Next '+label+' page'} disabled={page>=pages} onClick={event=>change(page+1,event)}><ChevronRight aria-hidden="true"/></button></div>
    </nav>}
  </div>
}

export function ProviderImport({initial}) {
  const [json,set]=useState(()=>JSON.stringify(initial,null,2))
  const [note,report]=useState(''),[error,fail]=useState('')
  const picker=useRef(null)
  const action=async fn=>{report('');fail('');try{await fn()}catch(err){fail(err.message)}}
  return <div className="provider-file">
    <label>Provider and model options · JSON<textarea name="providers" value={json} required spellCheck={false} onChange={e=>{set(e.target.value);report('');fail('')}}/></label>
    <input type="file" hidden ref={picker} accept=".json,application/json" aria-label="Provider JSON file" onChange={e=>{
      const file=e.target.files[0]
      e.target.value=''
      if(file)action(async()=>{
        if (!/\.json$/i.test(file.name)||file.size>131072)throw Error('Choose a JSON file of up to 128 KB.')
        const options=providerOptions(await file.text())
        set(JSON.stringify(options,null,2))
        report('Imported '+Object.keys(options).length+' providers for review. Save settings to apply.')
      })
    }}/>
    <div className="file-actions">
      <button type="button" onClick={()=>picker.current.click()}><Upload/>Import JSON</button>
      <button type="button" onClick={()=>action(()=>save('Studio-provider-options.json',JSON.stringify(providerOptions(json),null,2),'application/json'))}><Download/>Export JSON</button>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}{note&&<p role="status">{note}</p>}
    <p>Use provider and model names only. Never include API keys. Only verified model routes can run external reviews.</p>
  </div>
}

export function SourceFile({limit}) {
  const [info,set]=useState(''),[error,fail]=useState('')
  return <div className="source-field">
    <label>PRD, SOP, SOW or reference · up to {limit} MB
      <input type="file" name="source" accept={extensions.map(x=>'.'+x).join(',')} onChange={e=>{
        const file=e.target.files[0]
        set('');fail('');e.target.setCustomValidity('')
        try {
          validateSource(file,limit)
          if (file)set(file.name+' · '+Math.ceil(file.size/1024)+' KB')
        } catch(ex) { fail(ex.message);e.target.setCustomValidity(ex.message) }
      }}/>
    </label>
    {error?<p role="alert" className="error">{error}</p>:info&&<p role="status">{info}</p>}
    <p>TXT, MD, CSV, JSON, PDF, DOCX, FIG, PNG, JPG or WebP.</p>
  </div>
}
