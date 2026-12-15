import React,{useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,Download,Search,Upload,RotateCcw} from 'lucide-react'
import {csv,matching,paginate,providerOptions,extensions,validateSource} from './directory.mjs'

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
  size=6,className='',empty='No results',placeholder,searchLabel}) {
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('')
  const [wanted,go]=useState(1),[perPage,resize]=useState(size)
  const box = useRef(null)
  const options = [...new Set(rows.map(group).filter(Boolean))].sort()
  if(filter && !options.includes(filter))options.push(filter)
  const found=matching(rows,query,filter,text,group)
  const {page,pages,start,visible}=paginate(found,perPage,wanted)
  const reset=()=>{setQuery('');setFilter('');go(1)}
  const change=next=>{
    go(next)
    const el=box.current
    if (el.getBoundingClientRect().top<0) el.scrollIntoView({block:'start',behavior:'instant'})
    el.focus({preventScroll:true})
  }
  const format=s=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase())
  return <div ref={box} role="region" aria-label={label} tabIndex={-1} className="records">
    <div className="tools">
      <div className="find"><Search/><input type="search" value={query} aria-label={searchLabel||'Search '+label} placeholder={placeholder||'Search '+label.toLowerCase()} onChange={e=>{setQuery(e.target.value);go(1)}}/></div>
      <select aria-label={label+' '+filterName} value={filter} onChange={e=>{setFilter(e.target.value);go(1)}}>
        <option value="">All {filterName==='status'?'statuses':filterName+'s'}</option>
        {options.map(option=><option key={option} value={option}>{format(option)}</option>)}
      </select>
      {columns&&<button type="button" className="csv" disabled={!found.length} aria-label={'Export filtered '+label+' as CSV'} title="Export all matching rows across pages" onClick={()=>save('Studio-'+label.toLowerCase().replaceAll(' ','-')+'.csv',csv([columns,...found.map(values)]),'text/csv;charset=utf-8')}><Download/>CSV</button>}
    </div>
    <div className="results"><span role="status">{found.length ? (start+1)+'–'+(start+visible.length)+' of '+found.length : '0 results'}</span>
      {(query||filter)&&<button type="button" className="reset-list" onClick={reset}><RotateCcw/>Reset</button>}
    </div>
    {visible.length ? <div className={className}>{visible.map(children)}</div> : <p className="empty">{rows.length?'No matches. Try a different search or filter.':empty}</p>}
    {found.length>size&&<nav className="pager" aria-label={label+' pages'}>
      <label>Show<select aria-label={label+' rows per page'} value={perPage} onChange={e=>{resize(Number(e.target.value));go(1)}}>{[size,size*2,size*4].map(n=><option key={n}>{n}</option>)}</select></label>
      <div><button type="button" aria-label={'Previous '+label+' page'} disabled={page<=1} onClick={()=>change(page-1)}><ChevronLeft/></button>
      <span>{page} / {pages}</span>
      <button type="button" aria-label={'Next '+label+' page'} disabled={page>=pages} onClick={()=>change(page+1)}><ChevronRight/></button></div>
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
