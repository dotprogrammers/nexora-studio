import React,{useEffect,useRef,useState} from 'react'
import {ArrowUpRight,Menu,X} from 'lucide-react'
import {useSite} from './Site.jsx'

export function Brand(){const {site}=useSite();return <a href="/" className="brand" aria-label={site.brand}><img alt="" src="/logo.png"/><i/><span className="brand-name" title={site.brand}>{site.brand}</span></a>}
export function Top({demo=false}) {
 const {site}=useSite()
 const [menu,setMenu]=useState(false)
 const toggle=useRef(null), bar=useRef(null)
 useEffect(()=>{document.dispatchEvent(new Event('studio:motion'))},[])
 useEffect(()=>{
   if(!menu)return
   const close=e=>{
     if(e.key==='Escape'){setMenu(false);toggle.current?.focus()}
     else if(e.type!=='keydown'&&!bar.current.contains(e.target))setMenu(false)
   }
   const query=matchMedia('(max-width:850px)')
   const resize=()=>setMenu(false)
   document.addEventListener('keydown',close)
   document.addEventListener('pointerdown',close)
   document.addEventListener('focusin',close)
   query.addEventListener('change',resize)
   return ()=>{document.removeEventListener('keydown',close);document.removeEventListener('pointerdown',close);document.removeEventListener('focusin',close);query.removeEventListener('change',resize)}
 },[menu])
 return <header className="top" ref={bar}><div className="wrap bar"><Brand/>
   <div className="bar-tools">
     <button data-motion-control="" type="button" aria-label="Background motion"/>
     {demo ? <a className="small" href="/">Home <ArrowUpRight size={16}/></a> : <>
       <a href="/demo/login" className="small try-demo">Try demo</a>
       <a href="/login" className="small sign-in">Sign in <ArrowUpRight size={16}/></a>
     </>}
     <button ref={toggle} aria-label="Toggle menu" aria-expanded={menu} aria-controls="site-nav" className="menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
   </div>
   <nav id="site-nav" aria-label="Main" className={menu?'open':''} onClick={()=>setMenu(false)}>
     <a href="/#benefits">What you get</a>
     {site.showRuns&&<a href="/#examples">Examples</a>}
     {site.showTour&&<a href="/#tour">Video tour</a>}
   </nav></div></header>
}
