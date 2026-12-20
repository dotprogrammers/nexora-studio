import React,{useEffect,useRef,useState} from 'react'
import {ArrowRight,Download,Pause,Play,RotateCcw} from 'lucide-react'
import TeamFloor from './TeamFloor.jsx'
import runs from './projectRuns.json'
import './runs.css'

const rate=3
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const keyFromURL=()=>runs.find(r=>r.key===new URLSearchParams(location.search).get('case'))?.key || runs[0].key

export default function ProjectRuns(){
  const [key,choose]=useState(keyFromURL)
  const current=runs.find(r=>r.key===key)
  useEffect(()=>{
    const sync=()=>choose(keyFromURL())
    window.addEventListener('popstate',sync)
    return ()=>window.removeEventListener('popstate',sync)
  },[])
  return <main className="run-page">
    <nav className="run-switch" aria-label="Recorded projects">
      {runs.map(r=><button key={r.key} aria-pressed={key===r.key} onClick={()=>{
        if (r.key!==key) history.pushState(null,'','/project-runs?case='+r.key)
        choose(r.key)
      }}><b>{r.key.toUpperCase()}</b><span>{r.name}</span></button>)}
    </nav>
    <Replay key={current.key} run={current}/>
  </main>
}

function Replay({run}){
  const [desk,select]=useState(0)
  const [playing,play]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [position,seek]=useState(()=>playing?0:run.start+0.1)
  const section=useRef()
  const end=Math.ceil((run.stop+2)*10)/10
  const active=position>=run.start&&position<run.stop
  const ready=position>=run.stop
  const finished=position>=end
  useEffect(()=>{
    const preference=matchMedia('(prefers-reduced-motion: reduce)')
    const change=()=>{if(preference.matches)play(false)}
    preference.addEventListener('change',change)
    // A preference change can land between the first render and this subscription.
    change()
    return ()=>preference.removeEventListener('change',change)
  },[])
  useEffect(()=>{
    if(!playing||finished)return
    let last=performance.now()
    const tick=setInterval(()=>{
      const now=performance.now()
      const delta=Math.min((now-last)/1000,.5)
      last=now
      const view=section.current?.getBoundingClientRect()
      if(!document.hidden&&view?.bottom>0&&view?.top<innerHeight&&section.current.querySelector('canvas,.floor-poster')){
        seek(t=>Math.min(end,t+delta*rate))
      }
    },150)
    return ()=>clearInterval(tick)
  },[playing,finished,end])
  const project={
    name:run.name,stage:run.phase,active_workers:active?[run.worker]:[],
    meta:{tasks:run.tasks,events:ready?run.events:run.events.slice(0,-1),video:ready?'ready':'queued'}
  }
  function startOver(){seek(0);select(0);play(true)}
  const toggle=()=>finished?startOver():play(!playing)
  const label=finished?'Replay':playing?'Pause replay':'Play replay'
  const controls=<>
    <button className="primary replay-toggle" onClick={toggle}>{finished?<RotateCcw/>:playing?<Pause/>:<Play/>}{label}</button>
    <button type="button" aria-label="Restart this run" onClick={startOver}><RotateCcw/></button>
  </>
  const track=<div className="run-track">
    <label>Recorded time <span>{time(position)} / {time(end)}</span>
      <input aria-label="Replay position" type="range" min={0} max={end} step=".1" value={position} onChange={e=>{seek(+e.target.value);play(false)}}/>
    </label>
  </div>
  const replay={controls,track,paused:!playing||finished,label:'3D replay · '+rate+'×',ready}
  return <>
    <div ref={section}><TeamFloor project={project} replay={replay} selected={desk} select={select}/></div>
    <div id="run-evidence" className="run-content">
      <div className="run-copy">
        <div className="eyebrow">{run.key.toUpperCase()} / {run.file.split('.').pop().toUpperCase()} · Revision {run.revision}</div>
        <h2>{run.title}</h2>
        <p>{run.summary}</p>
        <p>{run.result}</p>
        <div className="actions">
          <a className="small" download href={'/runs/sources/'+run.file}><Download/>Source {run.key.toUpperCase()}</a>
          <a className="small" href={'/runs/'+run.key+'.zip'} download><Download/>9 output files</a>
        </div>
      </div>
      <div className="run-data">
        <div className="run-figures">
          <span><strong>{run.tasks.length}</strong>Planned roles</span>
          <span><strong>{(run.durationMs/1000).toFixed(1)}s</strong>Local work</span>
          <span><strong>0 → 1 → 0</strong>Working agents</span>
        </div>
        <p>The office replays recorded headcounts from a private test. Only Presentation &amp; Creative ran during the briefing. Engineering tasks stayed in the plan. No model tokens were recorded.</p>
        <details><summary>See assignments and skills <ArrowRight/></summary>
          {run.tasks.map(row=><div className="run-role" key={row.role}><strong>{row.name}</strong><span>{row.skills.map(k=>k.replaceAll('-',' ')).join(' · ')}</span></div>)}
        </details>
      </div>
    </div>
    <section id="run-film" className="run-recording">
      <div><div className="eyebrow">Nexora Studio · Replay of the 15 Dec 2026 test</div>
        <h2>Watch the project replay</h2>
        <p>Follow {run.name} in a narrated replay of the recorded test. Waiting time is shortened. English captions are included.</p>
        <div className="actions">
          <a download href={'/runs/'+run.key+'.mp4'}><Download/>Video</a>
          <a download href={'/runs/'+run.key+'.vtt'}><Download/>Captions</a>
        </div>
      </div>
      <video aria-label={run.name+' · Nexora Studio replay'} controls playsInline preload="none" onPlay={()=>play(false)} poster={'/runs/'+run.key+'.jpg'} src={'/runs/'+run.key+'.mp4'}>
        <track kind="captions" label="English" srcLang="en" src={'/runs/'+run.key+'.vtt'} default/>
      </video>
    </section>
    <footer><a href="/office">Virtual office</a><a href="/login">Open private workspace ↗</a></footer>
  </>
}
