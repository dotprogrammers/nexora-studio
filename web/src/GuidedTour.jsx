import React,{useRef,useState} from 'react'
import {MonitorPlay,Download,ArrowUpRight} from 'lucide-react'
import chapters from './tour-chapters.json'

function clock(t){
  return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
}

export default function GuidedTour(){
 const player=useRef(null)
 const [current,select]=useState(0)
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
    <div className="eyebrow"><MonitorPlay/>03 / Guided tour</div>
    <h2 id="tour-title">Explore Studio</h2>
    <p>Follow a project from intake to review, then explore the administrator controls. Recorded with a demonstration account and fictional project data.</p>
    <label>Jump to a chapter
     <select aria-label="Walkthrough chapter" value={current} onChange={e=>jump(Number(e.target.value))}>
      {chapters.map(({id,start,title},i)=><option key={id} value={i}>{clock(start)} · {title}</option>)}
     </select>
    </label>
    <div className="tour-links"><a href="/studio-tour.mp4" download><Download/>Video</a><a href="/studio-tour.vtt" download><Download/>Captions</a><a href="/progress">Progress<ArrowUpRight/></a></div>
   </div>
   <div><video ref={player} controls preload="none" poster="/tour-cover.jpg" playsInline src="/studio-tour.mp4" aria-label="Riseup Labs Studio walkthrough"
      onTimeUpdate={e=>{const t=e.currentTarget.currentTime;const i=chapters.findIndex(c=>t>=c.start&&t<c.end);if(i>=0)select(i)}}>
      <track kind="captions" label="English" src="/studio-tour.vtt" srcLang="en" default/>
    </video>
    <div className="tour-index"><button disabled={!current} onClick={()=>jump(current-1)}>← Previous</button><span>{current+1} / {chapters.length}</span><button disabled={current===chapters.length-1} onClick={()=>jump(current+1)}>Next →</button></div>
   </div>
 </section>
}
