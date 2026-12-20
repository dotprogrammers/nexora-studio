import React,{useEffect,useRef,useState} from 'react'
import {MonitorPlay,Download} from 'lucide-react'
import chapters from './tour-chapters.json'

function clock(t){
  return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
}

// Visitor-facing labels keep every chapter and its original seek time.
const visitorChapters = {
 architecture: 'What each review covers', lab: 'Compare design choices',
 plugins: 'Connect your tools', directory: 'Find a specialist',
 plan: 'Review responsibilities', blueprint: 'Review the proposed design',
 starter: 'Prepare a starting point', admin: 'Manage your workspace',
 cindy: 'Review preferences', swagger: 'Explore integration options',
 progress: 'Check project readiness'
}

export default function GuidedTour({landing=false}){
 const player=useRef(null)
 const [current,select]=useState(0)
 const [subtitles,setSubtitles]=useState(true)
 const english=useRef(null)
 useEffect(()=>{
  const video=player.current, track=english.current?.track
  if(!video||!track)return
  // WebKit may keep a default text track disabled until its mode is selected explicitly.
  const sync=()=>setSubtitles(track.mode==='showing')
  track.mode='showing'
  sync()
  video.textTracks.addEventListener('change',sync)
  return ()=>video.textTracks.removeEventListener('change',sync)
 },[])
 function toggleCaptions(){
  const track=english.current?.track
  if(!track)return
  track.mode=track.mode==='showing'?'hidden':'showing'
  setSubtitles(track.mode==='showing')
 }
 function jump(index){
  const video=player.current
  select(index)
  const seek=()=>{video.currentTime=chapters[index].start}
  if(video.readyState>0)seek()
  else video.addEventListener('loadedmetadata',seek,{once:true})
  video.play().catch(()=>video.focus())
 }
 return <section className="section video guided-tour" id="tour" aria-labelledby="tour-title">
   <div>
    <div className="eyebrow"><MonitorPlay aria-hidden="true"/>{landing ? 'Video tour · 5 min 51 sec' : '03 / Guided tour'}</div>
    <h2 id="tour-title">{landing ? 'See a project take shape.' : 'Explore Nexora Studio'}</h2>
    <p>{landing ? 'Follow a sample project in Nexora Studio. Jump to creating a brief, requesting a change or sharing a report.' : 'Tour the virtual office, follow a sample project from intake to review, and explore the administrator controls. All project and account details are fictional.'}</p>
    <label>Jump to a chapter
     <select aria-label="Walkthrough chapter" value={current} onChange={e=>jump(Number(e.target.value))}>
      {chapters.map(({id,start,title},i)=><option key={id} value={i}>{clock(start)} · {landing ? visitorChapters[id] || title : title}</option>)}
     </select>
    </label>
    <div className="tour-links"><button type="button" aria-label="English captions" aria-pressed={subtitles} onClick={toggleCaptions}>CC · {subtitles?'On':'Off'}</button><a href="/studio-tour.mp4" download><Download/>Video</a><a href="/studio-tour.vtt" download><Download/>Captions</a></div>
   </div>
   <div><video ref={player} controls preload="none" poster="/tour-cover.jpg" playsInline src="/studio-tour.mp4" aria-label="Nexora Studio walkthrough"
      onTimeUpdate={e=>{const t=e.currentTarget.currentTime;const i=chapters.findIndex(c=>t>=c.start&&t<c.end);if(i>=0)select(i)}}>
      <track ref={english} kind="captions" label="English" src="/studio-tour.vtt" srcLang="en" default/>
    </video>
    <div className="tour-index"><button disabled={!current} onClick={()=>jump(current-1)}>← Previous</button><span>{current+1} / {chapters.length}</span><button disabled={current===chapters.length-1} onClick={()=>jump(current+1)}>Next →</button></div>
   </div>
 </section>
}
