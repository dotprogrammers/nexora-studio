import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowUpRight,ArrowRight,Play,Pause,ChevronRight,ChevronDown,ShieldCheck,Network,LockKeyhole,FileText,Plus,LogOut,Settings2,Box,Clock3,Check,Workflow,MonitorPlay,FolderKanban,Download,Menu,X} from 'lucide-react'
import {roles,skills} from './catalog.json'
import './studio.css'
import './responsive.css'
import {Directory,ProviderImport,SourceFile} from './Directory.jsx'
import {providerOptions,validateSource} from './directory.mjs'
import TeamFloor from './TeamFloor.jsx'
import ProjectRuns from './ProjectRuns.jsx'

const stages=[
 ['Inception','Shape the brief','Intake → Connector → Architect','React intake · Laravel queue','The owner supplies a PRD, SOP, SOW or design. The planner opens a private workspace, checks the source and proposes assignments. The owner can hold or approve the scope.','Workspace and proposed scope','Live planner'],
 ['Inception','Design the experience','UI/UX → Owner review','Figma connector · Design files','The design team maps user journeys, accessibility and responsive layouts. A design file can be attached now. Reading a private Figma document requires an authorized connector.','Design review and decision','Planned connection'],
 ['Construction','Build the software','Architect → Web, API and apps','Cindy → Scoped tools → GitHub','The Connector assigns approved tasks to specialists. The proposed Cindy connection resolves the chosen model and invokes approved plugins with project-scoped access. Changes need review before merge.','Code changes and build evidence','Awaiting Cindy'],
 ['Construction','Verify the release','SQA → Security → Compliance','Test runners · Evidence store','Independent reviewers check acceptance criteria, permissions, privacy and applicable obligations. Each finding returns to its owner for a fix and retest. Missing evidence stays visible in reports.','Test results and open risks','Planned checks'],
 ['Operations','Promote a build','DevOps → Owner → Reliability','Development → Staging → Production','Each promotion needs a named target, exact build, approval and recovery plan. Production is a separate decision. Report exports can be downloaded before deployment.','Release receipt and handover','Planned gates'],
 ['Operations','Route feedback','Feedback → Connector → Owner','Project memory · Skill review','The feedback agent records the change. The planner invalidates the previous approval and returns affected tasks for review. A candidate skill needs a source, license and review before reuse.','Revised scope and assignments','Live replanning']]
const samples=[
 ['Booking portal','Map appointment rules and time zones','Design the availability calendar','Connect reservations to the API','Check double-booking prevention','Review the staging calendar','Route a request for waitlists'],
 ['Field inspection app','Define offline inspection forms','Sketch a one-handed photo capture flow','Queue changes for the next connection','Replay an interrupted upload','Prepare a mobile pilot build','Route feedback about conflict resolution'],
 ['Developer toolkit','Agree on command-line inputs','Design readable terminal output','Publish a local parser package','Run cross-platform fixtures','Review a signed release candidate','Route a request for JSON output']]
function Brand(){return <a href="/" className="brand"><img alt="Riseup Labs" src="/logo.png"/><i/>Studio</a>}
function Top({user}) {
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
     {user?<button className="small" onClick={async()=>{await api('logout','POST');location.assign('/')}}><LogOut size={16}/>Sign out</button>:<a href="/login" className="small">Sign in <ArrowUpRight size={16}/></a>}
     <button ref={toggle} aria-label="Toggle menu" aria-expanded={menu} aria-controls="site-nav" className="menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
   </div>
   <nav id="site-nav" aria-label="Main" className={menu?'open':''} onClick={()=>setMenu(false)}>
     {user?<><a href="/app">Projects</a><a href="/profile">Profile</a>{user.admin&&<a href="/admin">Admin</a>}</>:<><a href="/#office">Office</a><a href="/#architecture">Architecture</a><a href="/#team">Agents</a><a href="/#tour">Video tour</a></>}
     <a href="/progress">Progress</a>
   </nav></div></header>
}
function Flow({i,choose}){const row=stages[i];return <section id="architecture" className="section"><div className="eyebrow"><Network/>01 / System map</div><h2>The AI development lifecycle</h2><p className="intro">Follow a project from brief to release. Select a step to see who owns it, what runs underneath and where a person decides.</p><div className="actions" style={{marginBottom:22}}><a className="small" href="/architecture.html">Animated flowchart <ArrowUpRight/></a><a download="Riseup-Labs-Studio-Architecture.html" href="/architecture.html"><Download/>Save offline HTML</a></div>
<div className="grid flow">{stages.map(([phase,title,agents,engine],index)=><button key={title} className={i===index?'node hit':'node'} style={{'--tone':['#ff945c','#ffc66b','#93ceff','#bda7ff','#73e2bb','#ffa0bb'][index]}} onClick={()=>choose(index)}><small>0{index+1} · {phase}</small><strong>{title}</strong><span>{agents}</span><em>{engine}</em></button>)}</div>
<div className="flowdetail"><div><small>{row[6]}</small><h3>{row[1]}</h3><p>{row[4]}</p></div><div><small>Handoff</small><h4>{row[5]}</h4><button onClick={()=>choose((i+1)%6)} className="textbutton">{i===5?'Back to inception':'Next step'} <ArrowRight/></button></div></div>
<div className="rails"><span><Box/>React apps</span><ChevronRight/><span>Laravel API</span><ChevronRight/><span>PostgreSQL + private storage</span><ChevronRight/><span>Cindy connection pending</span><a href="/swagger.html">API explorer <ArrowUpRight/></a></div></section>}
function Team(){return <section className="section" id="team"><div className="eyebrow"><Workflow/>02 / Agent directory</div><h2>{roles.length} roles, {Object.keys(skills).length} selected skills</h2><p className="intro">Open a role for responsibilities, handoffs and the original MIT-licensed skill files. These are the roles configured for Studio. Live execution depends on the Cindy connection.</p><Directory label="Agents" rows={roles} group={r=>r.group} filterName="group" text={r=>[r.name,r.group,r.description,r.handoff,...r.skills].join(' ')} placeholder="Search agents or skills" searchLabel="Filter agents and skills" className="directory"
 columns={['Role','Group','Description','Skills','Handoff','Sources']} values={r=>[r.name,r.group,r.description,r.skills.join(', '),r.handoff,r.skills.map(key=>skills[key]).join(' ')]}>
 {r=><details key={r.id}><summary><div><small>{r.group}</small><strong>{r.name}</strong></div><ChevronDown/></summary><p>{r.description}</p><ol>{r.steps.map(t=><li key={t}>{t}</li>)}</ol><small>Handoff</small><p>{r.handoff}</p><div className="chips">{r.skills.map(k=><a key={k} href={skills[k]} rel="noopener noreferrer" target="_blank">{k.replaceAll('-',' ')} ↗</a>)}</div></details>}</Directory></section>}
function Home(){
 const [i,choose]=useState(0)
 return <><Top/><main className="studio-home">
 <TeamFloor samples={samples} selected={i} select={choose}/>
 <a className="case-launch" href="/project-runs"><MonitorPlay/><span><strong>Replay three recorded projects</strong><small>Follow a PDF procedure, a Word statement of work and a Markdown product brief through the office.</small></span><ArrowUpRight/></a>
 <div className="wrap">
 <Flow i={i} choose={choose}/><Team/>
 <section className="section video" id="tour"><div><div className="eyebrow"><MonitorPlay/>03 / Walkthrough</div><h2>See Studio in motion</h2><p>Tour a sample project, explore the engineering flow and check the delivery report. Captions are available in English.</p><a href="/progress" className="small">Track delivery <ArrowUpRight/></a></div><video controls preload="none" poster="/tour-cover.jpg" playsInline src="/studio-tour.mp4"><track kind="captions" label="English" src="/studio-tour.vtt" srcLang="en" default/></video></section>
 <footer><Brand/><a href="/swagger.html">Swagger API</a><a href="/progress">Delivery report</a><a href="/login">Private workspace ↗</a></footer></div></main></>}
let token=''
async function api(path,method='GET',body){
 const multipart=body instanceof FormData
 const response=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json','X-CSRF-TOKEN':token,...(multipart?{}:{'Content-Type':'application/json'})},body:multipart?body:JSON.stringify(body)})
 const data=await response.json().catch(()=>({}))
 if(response.status===401)location.assign('/login')
 if(!response.ok)throw Error(response.status===413?'This upload is too large for the server.':response.status===419?'Your session expired. Refresh and try again.':Object.values(data.errors||{}).flat()[0]||data.message||'Could not save this change.')
 if(data.csrf)token=data.csrf
 return data
}
const fields=f=>Object.fromEntries(new FormData(f))
function Field({label,...attrs}){return <label>{label}<input required {...attrs}/></label>}
function Form({children,action,label,done,disabled=false,cls=''}){const [busy,toggle]=useState(false),[error,err]=useState(''),[saved,ok]=useState(false);return <form className={cls} onChange={()=>{ok(false);err('')}} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(busy)return;toggle(true);err('');ok(false);try{await action(form);ok(true)}catch(ex){err(ex.message)}finally{toggle(false)}}}>{children}<div className="actions"><button className="primary" disabled={busy||disabled}>{busy?'Working…':label}<ArrowRight/></button>{saved&&done&&<span role="status">{done}</span>}</div>{error&&<p className="error" role="alert">{error}</p>}</form>}
function Login({admin}){return <><Top admin={admin}/><main className="wrap login"><div><div className="eyebrow"><LockKeyhole/>Private access</div><h1>{admin?'Studio admin':'Welcome back'}</h1><p>Sign in with the account your administrator created. New projects are invite-only.</p><a href="/" className="textbutton">Explore the public demo <ArrowRight/></a></div><Form cls="panel" label="Sign in" action={async f=>{const session=await api('login','POST',fields(f));location.replace(admin&&session.user.admin?'/admin':'/app')}}><Field label="Email" type="email" name="email" autoComplete="username"/><Field label="Password" type="password" name="password" autoComplete="current-password"/></Form></main></>}
const nice=s=>s.replaceAll('_',' ')
const duration=ms=>ms<1000?ms+' ms':ms<60000?(ms/1000).toFixed(1)+' s':(ms/3600000).toFixed(2)+' h'
function Usage({p}){return <div className="chips"><span>{p.provider} · {p.model}</span><span><Clock3/>{duration(p.duration_ms)} work</span><span>{p.tokens===null?'No AI usage recorded':p.tokens+' tokens'}</span></div>}
function Profile({session,update}){const {user:u,settings:{providers}}=session;const [prov,set]=useState(providers[u.provider]?u.provider:Object.keys(providers)[0]);return <Form cls="panel narrow" label="Save profile" done="Profile saved" action={async f=>{update(await api('profile','PATCH',fields(f)));for(const el of f.querySelectorAll('input[type=password]'))el.value=''}}><h2>Profile</h2><p>{u.email}</p><Field label="Display name" name="name" defaultValue={u.name}/><Field label="Job title" name="title" defaultValue={u.title} required={false}/><label>Provider<select name="provider" value={prov} onChange={e=>set(e.target.value)}>{Object.keys(providers).map(x=><option key={x}>{x}</option>)}</select></label><label>Model<select name="model" key={prov} defaultValue={providers[prov].includes(u.model)?u.model:providers[prov][0]}>{providers[prov].map(x=><option key={x}>{x}</option>)}</select></label><p>Preferences apply to new projects. Planning runs locally. Only administrator-verified Cindy routes can receive assignment reviews.</p><details><summary>Change password<ChevronDown/></summary><Field label="Current password" type="password" name="current_password" autoComplete="current-password" required={false}/><Field label="New password · at least 14 characters" type="password" minLength={14} maxLength={72} autoComplete="new-password" name="password" required={false}/><Field label="Repeat new password" type="password" name="password_confirmation" autoComplete="new-password" required={false}/></details></Form>}
const reportColumns=['Project','Stage','Provider','Model','Tokens','Work time (ms)','Updated']
const reportValues=p=>[p.name,p.stage,p.provider,p.model,p.tokens,p.duration_ms,p.updated_at]
const projectText=p=>[p.name,nice(p.stage),p.provider,p.model].join(' ')
const files=['project-brief.pdf','api-reference.pdf','user-guide.pdf','qa-security-compliance.pdf','presentation.html','narration.vtt','manifest.json']
function Detail({p,refresh,settings}){
 const [msg,set]=useState('')
 const root='projects/'+p.id+'/',m=p.meta
 async function decide(choice){set('');try{await api(root+'decision','POST',{choice,revision:m.revision});await refresh()}catch(e){set(e.message)}}
 return <div className="stack" id="project-details"><div className="panel"><div className="eyebrow">Revision {m.revision} · {nice(p.stage)}</div><h2>{p.name}</h2><Usage p={p}/><p className="pre">{p.brief||'Attached source file'}</p>{m.source&&<small>{m.source} · {m.source_chars||0} characters of working context</small>}
 {p.stage==='planning'&&<p role="status">Preparing assignments. This page updates automatically.</p>}
 {p.stage==='scope_review'&&<div className="notice"><strong>Review the proposed scope</strong><p>{m.requires_review?'The file is stored. Add a description in feedback before approving.':'If the route is verified, approval sends role and skill names to Cindy for a handoff review. Briefs, uploads and secrets stay private. It also creates a narrated summary here.'}</p><div className="actions"><button disabled={m.requires_review} className="primary" onClick={()=>decide('approve')}><Check/>Approve scope</button><button onClick={()=>decide('hold')}>Hold</button></div></div>}
 {p.stage==='held'&&<button onClick={()=>decide('resume')}>Resume review</button>}
 {p.stage==='awaiting_harness'&&<div className="notice">{m.review_status==='queued'?<p>Assignment review queued. Waiting for a completed Cindy response.</p>:settings.allow_ai&&settings.verified_model===p.model&&p.provider==='Cindy'?<Form label="Request Cindy review" action={async()=>{await api(root+'review','POST',{revision:m.revision});await refresh()}}><p>Send only the selected role and skill names for a review.</p></Form>:<p>Approved and held locally. This route needs a successful model and budget check before a review can run.</p>}</div>}{m.review&&<div className="notice"><strong>Cindy · Handoff review</strong><p className="pre">{m.review}</p></div>}
 {p.stage==='sensitive_hold'&&<p className="error">Possible credentials detected. Submit a redacted source in a new workspace.</p>}
 {msg&&<p className="error" role="alert">{msg}</p>}</div>
 <div className="panel"> <h3>Assignments</h3>
 <Directory label="Assignments" rows={m.tasks} text={t=>[t.name,t.detail,...(t.skills||[])].join(' ')} group={t=>t.status} empty="No assignments yet." columns={['Agent','Status','Skills','Task']} values={t=>[t.name,t.status,(t.skills||[]).join(', '),t.detail]}>
 {(t,i)=><div className="task" key={t.name+i}><div><strong>{t.name}</strong><p>{t.detail}</p>{t.skills?.length>0&&<div className="chips">{t.skills.map(k=><span key={k}>{k.replaceAll('-',' ')}</span>)}</div>}</div><small>{t.status}</small></div>}</Directory></div>
 <div className="panel"><h3>Activity</h3><Directory label="Activity" rows={[...m.events].reverse()} group={e=>e.actor} filterName="actor" text={e=>e.actor+' '+e.message} empty="No updates yet.">{(e,n)=><div className="event" key={n}><small>{e.actor} · {new Date(e.created_at).toLocaleString()}</small><p>{e.message}</p></div>}</Directory></div>
 {!['planning','sensitive_hold'].includes(p.stage)&&<><Form cls="panel" label="Send feedback" action={async f=>{await api(root+'feedback','POST',fields(f));f.reset();await refresh()}}><h3>Request a change</h3><label>Feedback for the Connector<textarea name="text" placeholder="Describe the change or clarify an attachment…" minLength={5} maxLength={4000} required/></label><p>Changes reopen the plan for approval.</p></Form>
 <div className="panel"><h3>Project documents</h3><p>Each export reflects this revision. Items without evidence are marked as gaps.</p>{m.video==='ready'?<div className="stack"><video style={{width:'100%',borderRadius:12}} controls playsInline preload="metadata" src={'/api/'+root+'exports/briefing.mp4'}><track kind="captions" srcLang="en" label="English" src={'/api/'+root+'exports/briefing.vtt'} default/></video><div className="actions"><a download="briefing.mp4" href={'/api/'+root+'exports/briefing.mp4'}>Download video</a><a download="briefing.vtt" href={'/api/'+root+'exports/briefing.vtt'}>Timed captions</a></div></div>:m.video==='queued'?<p role="status">Creating your narrated briefing on the private server…</p>:<Form label={m.video==='failed'?'Retry video':'Create narrated briefing'} action={async()=>{await api(root+'video','POST',{revision:m.revision});await refresh()}}/>}<div className="downloads" style={{marginTop:18}}>{files.map(f=><a href={'/api/'+root+'exports/'+f} key={f} download={f}><FileText/>{f}<Download/></a>)}</div></div></>}
 <details className="panel"><summary><span><ShieldCheck/>Encrypted project vault</span><ChevronDown/></summary><p>Only labels are shown after saving. Reusing a label replaces its value. Keep credentials out of briefs and feedback.</p><div className="chips">{p.vault_labels?.map(v=><span key={v}>{v}</span>)}</div><Form label="Store securely" done="Encrypted and stored" action={async f=>{await api(root+'vault','POST',fields(f));f.reset();await refresh()}}><Field label="Label" name="label" placeholder="Staging access" maxLength={48}/><Field type="password" name="value" autoComplete="new-password" label="Secret value"/></Form></details></div>}
function Projects({session}){
 const [projects,set]=useState([]),[id,choose]=useState(null),[message,err]=useState(''),[ready,loaded]=useState(false)
 const [desk,select]=useState(0)
 const sequence=useRef(0)
 function switchProject(value){
   sequence.current++
   select(0);choose(value)
   window.scrollTo({top:0,behavior:'instant'})
 }
 async function refresh(){
   const ticket=++sequence.current
   try{
     const d=await api('projects?view=directory'+(id&&id!=='new'?'&selected='+encodeURIComponent(id):''))
     if(ticket!==sequence.current)return
     set(d);loaded(true);err('')
     choose(current=>current==='new'||d.some(p=>p.id===current)?current:d[0]?.id??null)
   }catch(e){if(ticket===sequence.current)err(e.message)}
 }
 const active=projects.find(x=>x.id===id&&x.meta)
 const busy=active&&(active.active_workers?.length||active.stage==='planning'||active.meta.video==='queued'||active.meta.review_status==='queued'||active.meta.tasks?.some(t=>['running','active'].includes(t.status)))
 useEffect(()=>{
   let disposed=false,handle
   const tick=async()=>{
     clearTimeout(handle)
     if(!document.hidden)await refresh()
     if(!disposed)handle=setTimeout(tick,busy?1200:5000)
   }
   tick()
   document.addEventListener('visibilitychange',tick)
   return ()=>{disposed=true;clearTimeout(handle);document.removeEventListener('visibilitychange',tick)}
 },[Boolean(busy),id])
 return <>{active&&<TeamFloor key={active.id} project={active} projects={projects} onSwitch={switchProject} onNew={()=>switchProject('new')} stale={Boolean(message)} selected={desk} select={select}/>}
 <div className="between"><h1>Projects</h1><button className="primary" onClick={()=>switchProject('new')}><Plus/>New project</button></div>{message&&<p role="alert">{message}</p>}<div className="workspace"><aside><small>Private workspaces</small>
 <Directory label="Projects" size={5} rows={projects} text={projectText} group={p=>p.stage} filterName="stage" columns={reportColumns} values={reportValues} empty={ready?'No projects yet':'Loading…'} className="workspace-list">
 {p=><button key={p.id} title={p.name} onClick={()=>switchProject(p.id)} aria-pressed={p.id===active?.id} className={p.id===active?.id?'chosen':''}><FolderKanban/><div>{p.name}<small>{nice(p.stage)}</small></div></button>}</Directory></aside>
 {active?<Detail key={active.id} p={active} refresh={refresh} settings={session.settings}/>:ready&&(id&&id!=='new'?<p role="status">Opening project…</p>:<Form cls="panel" label="Create workspace" disabled={!session.settings.intake} action={async f=>{
   const data=new FormData(f)
   const file=data.get('source')
   validateSource(file,session.settings.max_mb)
   if(!file?.name)data.delete('source')
   if(!file?.name&&!data.get('brief')?.trim())throw Error('Add a brief or choose a source file.')
   const p=await api('projects','POST',data)
   switchProject(p.id)
 }}><h2>Start a project</h2><p>Supply a brief, a file or both. A local planner will suggest assignments and ask for your approval.</p><Field name="name" label="Project name" placeholder="What are you building?" maxLength={100}/><label>Brief or design link<textarea name="brief" maxLength={30000} placeholder="Describe the software, acceptance criteria and constraints. Omit credentials."/></label><SourceFile limit={session.settings.max_mb}/><p>Text, PDF and DOCX extraction depends on the source. For images and Figma files, include a description. Links are saved as references.</p><a href="/profile">Model preference · {session.user.provider} / {session.user.model} ↗</a>{!session.settings.intake&&<p className="error">Intake is paused by the administrator.</p>}</Form>)}</div></>}
function Admin(){
 const [d,set]=useState(null),[error,err]=useState('')
 const reload=async()=>{try{set(await api('admin?view=directory'));err('')}catch(e){err(e.message)}}
 useEffect(()=>{reload();const t=setInterval(()=>{if(!document.hidden)reload()},15000);return()=>clearInterval(t)},[])
 if(!d)return <p>{error||'Loading…'}</p>
 const owners=new Map(d.users.map(u=>[u.id,u.name]))
 return <><div className="eyebrow"><Settings2/>Private administrator</div><h1>Studio controls</h1><div className="cols"><Form cls="panel" label="Create account" done="Member added" action={async f=>{await api('admin/users','POST',fields(f));f.reset();await reload()}}><h3>Invite a member</h3><p>Share the initial sign-in details privately. No automatic email is sent.</p><Field label="Full name" name="name"/><Field label="Email" name="email" type="email"/><Field label="Initial password · 14–72 characters" name="password" type="password" autoComplete="new-password" minLength={14} maxLength={72}/></Form>
 <Form cls="panel" label="Save settings" done="Settings updated" action={async f=>{const v=fields(f);await api('admin/settings','PATCH',{intake:!!v.intake,max_mb:+v.max_mb,providers:providerOptions(v.providers)});await reload()}}><h3>Project settings</h3><label className="check"><input name="intake" type="checkbox" defaultChecked={d.settings.intake}/>Accept new projects</label><Field name="max_mb" label="Maximum upload size in MB" type="number" min={1} max={20} defaultValue={d.settings.max_mb}/><ProviderImport initial={d.settings.providers}/><p>These preferences do not grant access to a provider. {d.settings.allow_ai?'Verified for review · '+d.settings.verified_model:'Model checks pending. External execution is paused.'}</p></Form></div>
 <div className="panel"><h3>Members · {d.users.length}</h3>{error&&<p role="alert">{error}</p>}<Directory label="Members" rows={d.users} group={u=>u.admin?'Administrator':u.enabled?'Enabled':'Disabled'} text={u=>u.name+' '+u.email}
 columns={['Member','Email','Role','Status']} values={u=>[u.name,u.email,u.admin?'Administrator':'Member',u.enabled?'Enabled':'Disabled']}>
 {u=><div className="task" key={u.id}><div><strong>{u.name}</strong><p>{u.email}</p></div>{u.admin?<small>Administrator</small>:<button onClick={async()=>{try{await api('admin/users/'+u.id,'PATCH',{enabled:!u.enabled});await reload()}catch(e){err(e.message)}}}>{u.enabled?'Disable':'Enable'}</button>}</div>}</Directory></div>
 <div className="panel"><h3>Project activity · {d.projects.length}</h3><Directory label="Project activity" rows={d.projects} text={p=>[projectText(p),owners.get(p.user_id)].join(' ')} group={p=>p.stage} filterName="stage" columns={['Owner',...reportColumns]} values={p=>[owners.get(p.user_id),...reportValues(p)]}>
 {p=><div className="event" key={p.id}><strong>{p.name}</strong><p>{owners.get(p.user_id)} · {nice(p.stage)}</p><Usage p={p}/></div>}</Directory></div></>
}
function Private(){const [session,update]=useState(),[error,err]=useState('');useEffect(()=>{api('session').then(update).catch(e=>err(e.message))},[])
 const path=location.pathname,admin=path==='/admin'
 if(!session)return <main className="wrap private">{error||'Opening Studio…'}</main>
 if(!session.user)return <Login admin={admin}/>
 return <><Top user={session.user}/><main className="wrap private">{admin?(session.user.admin?<Admin/>:<p>Administrator access required. <a href="/app">Open your projects</a></p>):path==='/profile'?<Profile session={session} update={update}/>:<Projects session={session}/>}</main></>}
createRoot(document.getElementById('root')).render(['/project-runs','/project-runs/'].includes(location.pathname)?<><Top/><ProjectRuns/></>:['/','/office','/office/'].includes(location.pathname)?<Home/>:<Private/>)
