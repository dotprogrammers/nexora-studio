import React,{createContext,useContext,useEffect,useState,useCallback} from 'react'
import './site.css'
import {demoApi} from './demoApi.mjs'
const defaults={brand:'Nexora Studio',hero:'Virtual office',intro:'Follow projects and the people working on them.',accent:'#7C3AED',backgroundMotion:true,showArchitecture:true,showAgents:true,showTour:true,showRuns:true,defaultOffice:'full'}
const context=createContext({site:defaults,reload:()=>{}})
export const useSite=()=>useContext(context)
export function Site({children,demo=false}){
 const [site,update]=useState(defaults)
 const reload=useCallback(async()=>{
  try{
   if(demo){update(await demoApi('site'));return}
   if(location.pathname.startsWith('/demo/'))return
   const r=await fetch('/api/site',{headers:{Accept:'application/json'},cache:'no-store',credentials:'omit'})
   if(!r.ok||!r.headers.get('Content-Type')?.includes('application/json'))return
   const data=await r.json()
   if(data.brand&&/^#[0-9a-f]{6}$/i.test(data.accent)){
    update(prev=>JSON.stringify(prev)===JSON.stringify(data)?prev:data)
   }
  }catch{/* Retain the last loaded public layout if the connection drops. */}
 },[demo])
 useEffect(()=>{
  if(location.protocol==='file:')return
  reload()
  if(demo)return
  const refresh=()=>{if(!document.hidden)reload()}
  const timer=setInterval(refresh,30000)
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[reload,demo])
 useEffect(()=>{
  const root=document.documentElement
  root.style.setProperty('--studio-accent',site.accent)
  root.dataset.siteMotion=site.backgroundMotion?'on':'off'
  document.dispatchEvent(new Event('studio:motion'))
 },[site])
 return <context.Provider value={{site,update,reload}}>{children}</context.Provider>
}
