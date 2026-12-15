import React,{lazy,Suspense,useEffect,useId,useRef,useState} from 'react'
import {UsersRound,ArrowRight, ArrowRightLeft, Box, Check, CircleDashed, CirclePause, CircleStop, Clock3, Coffee, ZoomIn, ZoomOut, Focus, History, Maximize2, Minimize2, Pause, Play, Power, RotateCcw, SkipForward, Square, Zap} from 'lucide-react'
import {demonstration,projectFloor,route,stations,states,teamNames} from './floorState.mjs'
import './floor.css'

const Office=lazy(()=>import('./Office.jsx'))
const glyphs={Active:Zap,Inactive:Power,Idle:Coffee,Paused:CirclePause,Stopped:CircleStop,Completed:Check,Pending:Clock3}
const colors=['#ff9960','#eaabfc','#81baff','#a694ff','#5be4bf','#fe91a7']
const initials=name=>name.split(/[ /&]+/).map(x=>x[0]).join('').slice(0,2).toUpperCase()
const stepMs=10500

function Status({value}) {
  const Icon=glyphs[value] || CircleDashed
  return <span className="floor-status" data-status={value}><Icon size={13}/>{value}</span>
}

function Transfer({points,source,target,clock,paused}) {
  const arrowId=useId().replace(/[^\w]/g,'')
  const path=useRef(), packet=useRef()
  const a=points[source], b=points[target]
  const vertical=Math.abs(b.x-a.x)<13
  const dir=Math.sign(b.x-a.x)
  const rear=a.y<45
  const outward=a.x<50?-1:1
  const x=a.x*10, y=a.y*6.2, X=b.x*10, Y=b.y*6.2
  // Leave clear space for the people, their monitors and their anchored badges.
  const d=vertical
    ? 'M '+(x+outward*66)+' '+(y+52)+' C '+(x+outward*163)+' '+(y+70)+' '+(X+outward*158)+' '+(Y+30)+' '+(X+outward*60)+' '+(Y+61)
    : rear
      ? 'M '+x+' '+(y-72)+' C '+(x+dir*45)+' '+(y-136)+' '+(X-dir*45)+' '+(Y-136)+' '+X+' '+(Y-72)
      : 'M '+(x+dir*43)+' '+(y+75)+' C '+(x+dir*97)+' '+(y+151)+' '+(X-dir*97)+' '+(Y+151)+' '+(X-dir*43)+' '+(Y+75)
  useEffect(()=>{
    const line=path.current,node=packet.current,len=line.getTotalLength()
    let id
    function frame(){
      const t=clock.current.fraction
      const p=line.getPointAtLength((.04+.91*t)*len)
      node.setAttribute('transform','translate('+p.x+','+p.y+')')
      if(!paused) id=requestAnimationFrame(frame)
    }
    frame()
    return ()=>cancelAnimationFrame(id)
  },[d,paused,clock])
  return <svg aria-hidden="true" data-freeze={paused} className="handoff" data-from={stations[source]} data-to={stations[target]} viewBox="0 0 1000 620" preserveAspectRatio="none">
    <defs><marker id={arrowId} markerUnits="userSpaceOnUse" markerWidth="26" markerHeight="26" refX="18" refY="12" orient="auto"><path d="M2 2 L22 12 L2 22 L6 12 Z" fill="#ffbb44" stroke="#3b251a" strokeWidth="2"/></marker></defs>
    <path d={d} stroke="#241c16" opacity=".87" strokeWidth="8" strokeLinecap="round" fill="none"/>
    <path ref={path} d={d} stroke="#ffd477" strokeWidth="4" strokeDasharray="9 7" strokeLinecap="round" fill="none" markerEnd={'url(#'+arrowId+')'}/>
    <g ref={packet}><circle r="14" fill="#272124" stroke="#ffc866" strokeWidth="2"/><path fill="none" stroke="#fff3ca" strokeWidth="1.8" d="M-7-5 H7 V5 H-7 Z M-7-5 L0 1 L7-5"/></g>
  </svg>
}

export default function TeamFloor({samples,project,stale,selected:choice,select,projects,onSwitch,onNew,replay}) {
  const demo=!project
  const [sample,setSample]=useState(0),[step,setStep]=useState(0)
  const [reduce,setReduce]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [mode,setMode]=useState(reduce?'paused':'running')
  const [follow,setFollow]=useState(true),[points,setPoints]=useState(null)
  const [focus,setFocus]=useState(false),[visible,setVisible]=useState(true)
  const [still,setStill]=useState(false)
  const [zoomed,setZoomed]=useState(false)
  const [courierSelected,setCourierSelected]=useState(false)
  const [staticView,setStatic]=useState(false)
  const root=useRef(), timeline=useRef(), clock=useRef({fraction:0}), courier=useRef()
  const data=demo?demonstration(step,mode,samples[sample]):projectFloor(project,stale)
  const {current,next,finished,title,badges,jobs,log,artifact,seating,walking,roster}=data
  const selected=choice<seating.length?choice:current
  const occupied=seating.map(worker=>worker?'1':'0').join('')
  const deskLabels=seating.map((worker,i)=>stations[i]||worker?.name||'Desk '+(i+1))
  const labelKey=deskLabels.join('\u0001')
  const labels=React.useMemo(()=>labelKey.split('\u0001'),[labelKey])
  const showCourier=courierSelected&&walking
  const worker=showCourier?roster.at(-1):seating[selected]
  const working=roster.length
  const paused=Boolean(reduce||!visible||staticView||still||replay?.paused||(demo&&(mode!=='running'||finished))||stale)
  const inspect=i=>{ setCourierSelected(false);setFollow(false);select(i) }
  const chooseStep=(n,run=mode)=>{
    clock.current.fraction=0
    setStep(n);setCourierSelected(false); setMode(run); setFollow(true); select(route[Math.min(n,route.length-1)])
  }
  useEffect(()=>{
    const q=matchMedia('(prefers-reduced-motion: reduce)')
    const onMotion=()=>{setReduce(q.matches); if(q.matches) setMode('paused')}
    const update=()=>setVisible(!document.hidden&&intersecting)
    let intersecting=true
    const observer=new IntersectionObserver(([entry])=>{intersecting=entry.isIntersecting;update()})
    observer.observe(root.current.querySelector('.office-stage'))
    document.addEventListener('visibilitychange',update)
    q.addEventListener('change',onMotion)
    onMotion()
    return ()=>{observer.disconnect();q.removeEventListener('change',onMotion);document.removeEventListener('visibilitychange',update)}
  },[])
  useEffect(()=>{
    if(!focus)return
    const exit=e=>{if(e.key==='Escape')setFocus(false)}
    const old=document.body.style.overflow
    document.body.style.overflow='hidden'
    window.addEventListener('keydown',exit)
    return ()=>{document.body.style.overflow=old;window.removeEventListener('keydown',exit)}
  },[focus])
  useEffect(()=>{
    if(follow)select(current)
  },[current,follow,select])
  useEffect(()=>{
    if(!demo || !visible || mode!=='running' || finished || (!points&&!staticView))return
    let frame, last=performance.now()
    function tick(now){
      clock.current.fraction=Math.min(1,clock.current.fraction+Math.max(0,now-last)/stepMs)
      last=now
      timeline.current?.style.setProperty('--played',clock.current.fraction*100+'%')
      if(clock.current.fraction>=1){
        clock.current.fraction=0
        setStep(n=>Math.min(n+1,route.length))
      } else frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[demo,mode,step,finished,visible,Boolean(points),staticView,sample])
  useEffect(()=>{
    if(!demo||!finished||mode!=='running'||reduce||!visible)return
    const replay=setTimeout(()=>{setStep(0);clock.current.fraction=0},6500)
    return ()=>clearTimeout(replay)
  },[demo,finished,mode,reduce,visible])
  const runLabel=finished?'Replay':mode==='running'?'Pause':mode==='paused'?'Resume':'Restart'
  const stateLabel=finished?'Completed':mode==='running'?'Running':mode==='paused'?'Paused':'Stopped'
  const arrow=demo && next!==undefined && mode!=='stopped' && !finished
  const sceneKey=badges.join(',')
  return <section id="office" ref={root} className={'team-floor'+(focus?' floor-focus':'')+(demo?'':' private-floor')} aria-label="Interactive team floor" data-working={working} data-expanded={seating.length>6} data-motion={paused||!working?'still':'moving'}>
    <div className="floor-bar">
      <div className="floor-heading">
        <h1>{replay?project.name:demo?'Virtual':'Project'} <b>office</b></h1>
        <span className="floor-source"><i/>{replay?replay.label:demo?'Simulation':stale?'Offline':'Project activity'}</span>
        <span className="headcount" role="status"><UsersRound/>{stale?'Status unavailable':working+' '+(working===1?'agent':'agents')+' working'}</span>
      </div>
      <div className="floor-picker">
        {replay?replay.controls:demo?<label><span>Sample project</span><select aria-label="Sample project" value={sample} onChange={e=>{setSample(Number(e.target.value));chooseStep(0,reduce?'paused':'running')}}>{samples.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select></label>:<><div className="active-picker"><select aria-label="Active project" title={project.name} value={project.id} onChange={e=>onSwitch(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <button className="new-project" onClick={onNew}>New project</button></>}
        <button title={focus?'Exit full view':'Expand office'} aria-label={focus?'Exit full view':'Expand office'} onClick={()=>setFocus(!focus)}>{focus?<Minimize2/>:<Maximize2/>}</button>
      </div>
    </div>
    <div className="floor-grid">
      <div className="floor-main">
        <div className="office-stage" data-zoom={zoomed}>
          <Suspense fallback={<div className="floor-loading"><Box/>Furnishing the office…</div>}>
            <Office key={seating.length} occupied={occupied} zoomed={zoomed} stations={labels} active={selected} onSelect={inspect} statuses={sceneKey} paused={paused} layout={setPoints} clock={clock} transfer={walking?[current,next].join('-'):''} courier={courier} onFallback={setStatic}/>
          </Suspense>
          {staticView&&<div className="floor-poster"><strong>Static office preview</strong><p>3D is unavailable. Select a workstation below.</p></div>}
          {!staticView&&points&&<>
            {arrow&&!zoomed&&<Transfer points={points} source={current} target={next} paused={paused} clock={clock}/>}
            {data.recorded&&!zoomed&&<Transfer points={points} source={5} target={0} paused clock={clock}/>}
            <button className="look-closer" aria-pressed={zoomed} aria-label={zoomed?'Whole floor · Show whole floor':'Desk view · Zoom to selected desk'} onClick={()=>{setCourierSelected(false);setZoomed(!zoomed)}}>{zoomed?<ZoomOut/>:<ZoomIn/>}<span>{zoomed?'Whole floor':'Desk view'}</span></button>
            {points.map(({x,y},i)=>i<seating.length&&(!zoomed||i===selected)&&<button key={i} className="agent-tag" style={{left:x+'%',top:y+'%'}} data-status={badges[i]} aria-pressed={selected===i} data-occupied={Boolean(seating[i])} title={seating[i]?.name||labels[i]} data-station={labels[i]} onClick={()=>inspect(i)}>
              <strong>{seating.length>6&&!zoomed?i+1:!demo&&seating[i]?seating[i].name:labels[i]}</strong>{seating.length>6&&!zoomed&&<span className="seat-name">{seating[i]?.name||labels[i]}</span>} <Status value={badges[i]}/>
            </button>)}
            <div className="runner-tag" ref={courier} hidden={!walking||zoomed}><ArrowRightLeft/><b>Connector</b><Status value={mode==='paused'?'Paused':'Active'}/></div>
          </>}
        </div>
      </div>
      <div className="floor-rail">
        <div className="floor-now">
          <div className="rail-title"><small>{demo?'Current task':'Project status'}</small>{demo&&<span>{String(Math.min(step+1,route.length)).padStart(2,'0')} / 08</span>}</div>
          <h2>{replay?.ready?'Briefing and captions ready':title}</h2>
          {replay&&<a className="project-link" href="#run-film" onClick={()=>setFocus(false)}>Watch recording <ArrowRight/></a>}
          {!demo&&!replay&&<a className="project-link" href="#project-details" onClick={()=>setFocus(false)}>{project.stage==='scope_review'?'Review scope':'View project'} <ArrowRight/></a>}
          <button className="follow-job" onClick={()=>{setCourierSelected(false);setFollow(true);select(current)}}><Focus/>{demo?stateLabel+' · ':''}{labels[current]}</button>
        </div>
        <div className="floor-detail">
          {working>0&&<div className="crew" aria-label="Working agents">{roster.map((member,i)=>
            <button key={member.id} title={member.name+' · '+member.detail} aria-label={initials(member.name)+' · Inspect '+member.name}
              style={{'--accent':colors[(member.desk??0)%6]}} aria-pressed={showCourier?member.desk===null:member.desk===selected}
              onClick={()=>{if(member.desk===null){setZoomed(false);setCourierSelected(true);setFollow(true);select(current)}else inspect(member.desk)}}>
              {initials(member.name)}
            </button>)}</div>}
          <div className="rail-title"><small>{worker?'Working agent':'Selected desk'}</small><Status value={showCourier?'Active':badges[selected]}/></div>
          <div aria-live="polite" className="agent-card"><span style={{'--accent':colors[selected%6]}}>{showCourier?<ArrowRightLeft/>:String(selected+1).padStart(2,'0')}</span>
            <div><strong>{worker?.name||(demo?teamNames[selected]:labels[selected])}</strong><p>{showCourier?'Moving between desks':labels[selected]+' · Desk '+(selected+1)}</p></div>
          </div>
          <p className="job-copy">{demo&&!showCourier&&selected===current&&!finished&&mode==='running'?'Preparing '+artifact.toLowerCase()+' for '+(next===undefined?'the owner':stations[next])+'.':worker?.detail||jobs[selected]}</p>
        </div>
        <div className="floor-log"><div className="rail-title"><small>{demo?'Handoff log':'Recent activity'}</small><History/></div>
          {!log.length&&<p>No activity recorded yet.</p>}
          <ol tabIndex={0} aria-label="Recent activity">{log.slice(0,3).map((item,i)=><li key={log.length-i}><div><b>{item.actor}</b><p>{item.message}</p></div>{item.created_at&&<time>{new Date(item.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time>}</li>)}</ol>
        </div>
        <div className="floor-track">
          <div className="transfer-caption">
            <span className="transfer-icon"><ArrowRightLeft/></span>
            <div>{replay?<><strong>{replay.ready?'Briefing ready':working?'Rendering video':'Queued'}</strong><p>{replay.ready?'Worker finished':working?'Presentation & Creative':'Waiting for the media worker'}</p></>:data.recorded?<><strong>Feedback <ArrowRight/> Strategy</strong><p>Change request recorded</p></>:arrow?<><strong>{stations[current]} <ArrowRight/> {stations[next]}</strong><p>{artifact} · {mode==='paused'?'On hold':'Next handoff'}</p></>:<><strong>{demo?stateLabel:'Project update'}</strong><p>{demo&&mode==='stopped'?'Restart to begin a new run':title}</p></>}</div>
          </div>
          {replay?.track}
          {!demo&&!replay&&<button className="freeze" onClick={()=>setStill(!still)} disabled={reduce}>{still||reduce?<Play/>:<Pause/>}{still?'Resume motion':'Pause motion'}</button>}
          {demo&&<div className="floor-buttons">
            <button aria-label={runLabel+' simulation'} title={runLabel} className="run" onClick={()=>finished||mode==='stopped'?chooseStep(0,'running'):setMode(mode==='running'?'paused':'running')}>{runLabel==='Pause'?<Pause/>:runLabel==='Replay'||runLabel==='Restart'?<RotateCcw/>:<Play/>}{runLabel}</button>
            <button title="Advance one handoff" aria-label="Next handoff" disabled={finished||mode==='stopped'} onClick={()=>chooseStep(step+1)}><SkipForward/></button>
            <button title="Stop simulation" aria-label="Stop simulation" disabled={finished||mode==='stopped'} onClick={()=>setMode('stopped')}><Square/></button>
          </div>}
          {demo&&<div ref={timeline} className="floor-timeline" style={{'--played':finished?'100%':clock.current.fraction*100+'%'}}/>}
        </div>
      </div>
    </div>
    <div className="station-strip" aria-label="Workstations">{labels.map((name,i)=><button key={i} aria-pressed={selected===i} onClick={()=>inspect(i)}><b>{!demo&&seating[i]?seating[i].name:name}</b><Status value={badges[i]}/></button>)}</div>
    <div className="floor-key">{states.map(value=><Status key={value} value={value}/>)}</div>
  </section>
}
