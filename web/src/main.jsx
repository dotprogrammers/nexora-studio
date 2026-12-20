import {BlueprintEditor,BlueprintPanel} from './Engineering.jsx'
import {FIELDWORK_SAMPLE as fieldwork,emptyBlueprint} from './engineering/blueprint.mjs'
import React,{useState,useEffect,useRef,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowUpRight,ArrowRight,Play,Pause,ChevronRight,ChevronDown,ShieldCheck,Network,LockKeyhole,FileText,Plus,LogOut,Settings2,Box,Clock3,Check,Workflow,MonitorPlay,FolderKanban,Download,Menu,X,UserRound,Building2} from 'lucide-react'
import {roles,skills} from './catalog.json'
import './studio.css'
import './responsive.css'
import {Directory,ProviderImport,SourceFile} from './Directory.jsx'
import {providerOptions,validateSource} from './directory.mjs'
import TeamFloor from './TeamFloor.jsx'
import PromptConsole from './PromptConsole.jsx'
import ReleaseNotice from './ReleaseNotice.jsx'
import ProjectRuns from './ProjectRuns.jsx'
import GuidedTour from './GuidedTour.jsx'

import Architecture from './Architecture.jsx'
import {Site,useSite} from './Site.jsx'
import {departmentRoster} from './workforce.mjs'
import FullOffice from './FullOffice.jsx'
import ControlCenter from './ControlCenter.jsx'
const employees=departmentRoster(roles)
import {DemoAccess,DemoBanner} from './DemoAccess.jsx'
import {demoAccounts,demoApi,isDemoPath,resetDemo} from './demoApi.mjs'
import './homepage.css'
import './browser-controls.css'
import './prompt-workspace.css'
import './dashboard-shell.css'

const demoRoute=()=>isDemoPath(location.pathname)||/^\/demo(?:\/|$)/.test(location.pathname)
function visitDemo(path, replace=false) {
 if(!isDemoPath(path))return
 history[replace?'replaceState':'pushState'](null,'',path)
 window.dispatchEvent(new Event('studio:navigate'))
 window.scrollTo(0,0)
}
function WorkspaceLink({to,children}){
 const href=demoRoute()?'/demo'+to:to
 return <a href={href} onClick={event=>{
  if(!isDemoPath(href)||event.button!==0||event.ctrlKey||event.shiftKey||event.altKey||event.metaKey)return
  event.preventDefault()
  visitDemo(href)
 }}>{children}</a>
}
async function leaveDemo(){
 await demoApi('logout','POST')
 visitDemo('/demo/login',true)
}
function Brand(){const {site}=useSite();return <a href="/" className="brand" aria-label={site.brand}><img alt="" src="/logo.png"/><i/><span className="brand-name" title={site.brand}>{site.brand}</span></a>}
function Top({user}) {
 const demo=demoRoute()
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
     {demo?<a className="small" href="/">Office <ArrowUpRight size={16}/></a>:user?<button className="small" onClick={async()=>{await api('logout','POST');location.assign('/')}}><LogOut size={16}/>Sign out</button>:<>{!demo&&<a href="/demo/login" className="small try-demo">Try demo</a>}<a href="/login" className="small">Sign in <ArrowUpRight size={16}/></a></>}
     <button ref={toggle} aria-label="Toggle menu" aria-expanded={menu} aria-controls="site-nav" className="menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
   </div>
   <nav id="site-nav" aria-label="Main" className={menu?'open':''} onClick={()=>setMenu(false)}>
     {user?<><WorkspaceLink to="/app">Projects</WorkspaceLink><WorkspaceLink to="/profile">Profile</WorkspaceLink><a href="/architecture">Architecture</a>{user.admin&&<WorkspaceLink to="/admin">Admin</WorkspaceLink>}</>:<><a href="/#office">Office</a>{site.showArchitecture&&<a href="/#architecture">Architecture</a>}{site.showAgents&&<a href="/#team">Agents</a>}{site.showTour&&<a href="/#tour">Video tour</a>}</>}
   </nav></div></header>
}
function Team(){return <section className="section" id="team"><div className="eyebrow"><Workflow/>02 / Agent directory</div><h2>{roles.length} roles, {Object.keys(skills).length} selected skills</h2><p className="intro">Open a role for responsibilities, handoffs and skill references and source documentation. These are the roles configured for Studio. AI review requires a verified model. Automated engineering and release tasks are planned.</p><Directory label="Agents" rows={roles} group={r=>r.group} filterName="group" text={r=>[r.name,r.group,r.description,r.handoff,...r.skills].join(' ')} placeholder="Search agents or skills" searchLabel="Filter agents and skills" className="directory"
 columns={['Role','Group','Description','Skills','Handoff','Sources']} values={r=>[r.name,r.group,r.description,r.skills.join(', '),r.handoff,r.skills.map(key=>skills[key]).join(' ')]}>
 {r=><details key={r.id}><summary><div><small>{r.group}</small><strong>{r.name}</strong></div><ChevronDown/></summary><p>{r.description}</p><ol>{r.steps.map(t=><li key={t}>{t}</li>)}</ol><small>Handoff</small><p>{r.handoff}</p><div className="chips">{r.skills.map(k=><a key={k} href={skills[k]} rel="noopener noreferrer" target="_blank">{k.replaceAll('-',' ')} ↗</a>)}</div></details>}</Directory></section>}
function Home(){
 const {site}=useSite()
 useEffect(()=>{
  if(location.hash==='#architecture')document.getElementById('architecture')?.scrollIntoView({behavior:'instant'})
 },[])
 return <><Top/><main className="studio-home">
 <FullOffice employees={employees} hero={site.hero} intro={site.intro}/>
 {site.showRuns&&<a className="case-launch" href="/project-runs"><MonitorPlay/><span><strong>Replay three recorded projects</strong><small>Follow a PDF procedure, a Word statement of work and a Markdown product brief through the office.</small></span><ArrowUpRight/></a>}
 <div className="wrap">
 {site.showArchitecture&&<><Architecture/><a className="case-launch" href="/engineering"><Workflow/><span><strong>Try the service architecture lab</strong><small>Change six connected services, compare build waves and export a design.</small></span><ArrowUpRight/></a></>}{site.showAgents&&<Team/>}
 {site.showTour&&<GuidedTour/>}
 <footer><Brand/><a href="/swagger.html">Swagger API</a><a href="/login">Private workspace ↗</a></footer></div></main></>}
let token='',refreshing=null
function csrfCookie(){try{return decodeURIComponent((document.cookie.split('; ').find(row=>row.startsWith('XSRF-TOKEN='))||'').slice(11))}catch{return ''}}
function refreshToken(){
 if(!refreshing)refreshing=fetch('/api/session',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}}).then(r=>r.json().catch(()=>({}))).then(data=>{if(data&&data.csrf)token=data.csrf;return data}).catch(()=>({})).finally(()=>{refreshing=null})
 return refreshing
}
async function api(path,method='GET',body){
 if(demoRoute())throw Error('Private operations are unavailable in the demo.')
 const multipart=body instanceof FormData
 const send=()=>fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json','X-CSRF-TOKEN':token||csrfCookie(),...(multipart?{}:{'Content-Type':'application/json'})},body:multipart?body:body===undefined||body===null?undefined:JSON.stringify(body)})
 let response=await send()
 // A rotated or stale CSRF token heals itself once before the user sees an error.
 if(response.status===419&&path!=='login'&&path!=='session'){await refreshToken();response=await send()}
 const data=await response.json().catch(()=>({}))
 if(data.csrf)token=data.csrf
 if(response.status===401&&path!=='login'&&path!=='session'&&!location.pathname.endsWith('/login'))location.assign('/login')
 if(!response.ok)throw Error(response.status===413?'This upload is too large for the server.':response.status===419?'Your session expired. Refresh and try again.':Object.values(data.errors||{}).flat()[0]||data.message||'Could not save this change.')
 return data
}
const fields=f=>Object.fromEntries(new FormData(f))
function Field({label,...attrs}){return <label>{label}<input required {...attrs}/></label>}
function Form({children,action,label,done,disabled=false,cls=''}){const [busy,toggle]=useState(false),[error,err]=useState(''),[saved,ok]=useState(false);return <form className={cls} onChange={()=>{ok(false);err('')}} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(busy)return;toggle(true);err('');ok(false);try{await action(form);ok(true)}catch(ex){err(ex.message)}finally{toggle(false)}}}>{children}<div className="actions"><button className="primary" disabled={busy||disabled}>{busy?'Working…':label}<ArrowRight/></button>{saved&&done&&<span role="status">{done}</span>}</div>{error&&<p className="error" role="alert">{error}</p>}</form>}
function Login({admin,demo=false}){
 const [busy,toggle]=useState(false),[error,err]=useState('')
 async function openDemo(values) {
  const {user}=await demoApi('login','POST',values)
  visitDemo(user.admin?'/demo/admin':'/demo/app',true)
 }
 async function quick(role) {
  if(busy)return
  toggle(true);err('')
  try{await openDemo(demoAccounts[role])}catch(e){err(e.message)}finally{toggle(false)}
 }
 async function signIn(form) {
  const values=fields(form)
  const email=values.email.trim().toLowerCase()
  if(demo||email.endsWith('@studio.example.invalid'))return openDemo({...values,email})
  const session=await api('login','POST',values)
  location.replace(admin&&session.user.admin?'/admin'+location.hash:location.pathname==='/profile'?'/profile':'/app')
 }
 const access=<DemoAccess accounts={demoAccounts} onQuick={quick} busy={busy} error={error}/>
 const form=<Form cls="panel" label={demo?'Open demo':'Sign in'} disabled={busy} action={signIn}>
  <h2>{demo?'Enter demo credentials':'Private sign-in'}</h2>
  <Field label="Email" type="email" name="email" autoComplete={demo?'off':'username'}/>
  <Field label="Password" type="password" name="password" autoComplete={demo?'off':'current-password'}/>
 </Form>
 return <><Top/><main className="wrap access-page">
  <div className="eyebrow"><LockKeyhole/>{demo?'Browser simulation':'Invite-only workspace'}</div>
  <h1>{demo?'Explore Nexora Studio':admin?'Nexora Studio admin':'Welcome back'}</h1>
  <p>{demo?'Choose a role to try sample projects. Reloading restores the examples.':'Use your invitation for private work, or try Nexora Studio with fictional projects.'}</p>
  <div className="access-grid">{demo?<>{access}{form}</>:<>{form}{access}</>}</div>
  <a className="textbutton" href="/">Back to the office <ArrowRight/></a>
 </main></>
}
const nice=s=>s.replaceAll('_',' ')
const duration=ms=>ms<1000?ms+' ms':ms<60000?(ms/1000).toFixed(1)+' s':(ms/3600000).toFixed(2)+' h'
function Usage({p}){return <div className="chips"><span>{p.provider} · {p.model}</span><span><Clock3/>{duration(p.duration_ms)} work</span><span>{p.tokens===null?'No AI usage recorded':p.tokens+' tokens'}</span></div>}
// Admin-managed AI providers feed both pickers. Only enabled providers and
// enabled models are offered; when settings.ai is absent or empty the legacy
// settings.providers map is used unchanged.
function modelCatalog(settings){
 const ai=settings?.ai
 if(ai&&Array.isArray(ai.providers)){
  const rows=ai.providers.filter(p=>p&&p.enabled===true).map(p=>({id:p.id,label:p.label||p.id,
   models:(Array.isArray(p.models)?p.models:[]).filter(m=>m&&m.enabled===true).map(m=>({id:m.id,label:m.label||m.id,vision:m.vision===true,contextWindow:Number.isSafeInteger(m.context_window)?m.context_window:128000,maxOutput:Number.isSafeInteger(m.max_output)?m.max_output:undefined,temperature:typeof m.temperature==='number'&&Number.isFinite(m.temperature)?m.temperature:null}))})).filter(p=>p.id&&p.models.length)
  if(rows.length)return rows
 }
 return Object.entries(settings?.providers||{}).map(([provider,list])=>({id:provider,label:provider,
  models:(Array.isArray(list)?list:[]).map(model=>({id:model,label:model,vision:/vision|vl|gemini|gpt-4o|claude|qwen.*v/i.test(model),contextWindow:128000}))})).filter(p=>p.models.length)
}
// Prompt workspace beside the office simulation. Both the demo and real accounts
// use the same project-scoped session endpoints; real accounts go through the
// authenticated Studio API to the Cindy agent layer. The office above is always
// a simulation.
function PromptWorkspace({demo,api,project,settings}){
 const [boot,setBoot]=useState(null)
 const models=useMemo(()=>modelCatalog(settings).flatMap(p=>p.models.map(m=>({id:m.id,label:m.label||m.id,vision:!!m.vision,tier:p.label,contextWindow:m.contextWindow||128000,maxOutput:m.maxOutput,temperature:m.temperature??null}))),[settings])
 // PromptConsole picks its initial model from the first entry; put the session's saved model first.
 const modelChoices=useMemo(()=>{
  const preferred=boot?.model
  const i=preferred?models.findIndex(m=>m.id===preferred):-1
  return i>0?[models[i],...models.slice(0,i),...models.slice(i+1)]:models
 },[models,boot?.model])
 const client=useMemo(()=>{
  const root='projects/'+project.id+'/sessions'
  const toMessage=m=>({role:m.role,text:m.text,attachments:(m.attachments||[]).map(a=>({name:a.name,size:a.size,type:a.kind==='image'?'image/png':a.kind==='document'?'application/pdf':'text/plain'})),timestamp:m.ts,model:m.model,usage:m.usage})
  return {
   async getSessionMessages(sid){const d=await api(root+'/'+sid);return (d.messages||[]).map(toMessage)},
   async sendPrompt(payload){
    const attachments=(payload.attachments||[]).map(a=>({name:a.name,kind:/image/.test(a.type||'')||/\.(png|jpe?g|webp)$/i.test(a.name||'')?'image':'document',size:a.size||0}))
    const r=await api(root+'/'+payload.sessionId+'/messages','POST',{text:payload.text,attachments,model:payload.model})
    return {text:r.assistant.text,usage:r.assistant.usage,model:r.assistant.model}
   },
   async regenerate(payload){const r=await api(root+'/'+payload.sessionId+'/regenerate','POST',{model:payload.model});return {text:r.assistant.text,usage:r.assistant.usage,model:r.assistant.model}},
  }
 },[demo,api,project.id])
 useEffect(()=>{
  let alive=true
  ;(async()=>{
   const root='projects/'+project.id+'/sessions'
   try{
    let list=await api(root)
    if(!list.length)list=[await api(root,'POST',{})]
    const details=await Promise.all(list.map(s=>api(root+'/'+s.id)))
    if(!alive)return
    const historyBySession={}
    details.forEach((d,i)=>{historyBySession[list[i].id]=(d.messages||[]).map(m=>({role:m.role,text:m.text,attachments:(m.attachments||[]).map(a=>({name:a.name,size:a.size,type:a.kind==='image'?'image/png':'application/pdf'})),timestamp:m.ts,model:m.model,usage:m.usage}))})
    setBoot({historyBySession,sessionId:details[0]?.id,model:details[0]?.model||list[0]?.model||null})
   }catch{try{const created=await api(root,'POST',{});if(alive)setBoot({historyBySession:{[created.id]:[]},sessionId:created.id,model:created.model||null})}catch{if(alive)setBoot({historyBySession:{},sessionId:null,model:null})}}
  })()
  return ()=>{alive=false}
 },[demo,api,project.id])
 if(!boot)return <section className="panel prompt-workspace" aria-label="Prompt workspace"><p role="status">Opening prompt sessions…</p></section>
 return <section className="prompt-workspace" aria-label="Prompt workspace">
  <div className="eyebrow"><FileText/>Prompt workspace · beside the simulation</div>
  <PromptConsole key={project.id} api={client} projectId={project.id} models={modelChoices} historyBySession={boot?.historyBySession} sessionId={boot?.sessionId||undefined}/>
 </section>
}
function Profile({session,update,api,demo}){
 const {user:u,settings}=session
 const catalog=useMemo(()=>modelCatalog(settings),[settings])
 const fallback=catalog[0]||{id:'',label:'',models:[]}
 const [prov,set]=useState(catalog.some(p=>p.id===u.provider)?u.provider:fallback.id)
 const active=catalog.find(p=>p.id===prov)||fallback
 const chosen=active.models.some(m=>m.id===u.model)?u.model:(active.models[0]?.id||'')
 return <Form cls="panel narrow" label="Save profile" done="Profile saved" action={async f=>{update(await api('profile','PATCH',fields(f)));for(const el of f.querySelectorAll('input[type=password]'))el.value=''}}><h2>Profile</h2><p>{u.email}</p><Field label="Display name" name="name" defaultValue={u.name}/><Field label="Job title" name="title" defaultValue={u.title} required={false}/><label>Provider<select name="provider" value={prov} onChange={e=>set(e.target.value)}>{catalog.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label><label>Model<select name="model" key={prov} defaultValue={chosen}>{active.models.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>{demo?<p>Preferences apply to new sample projects in this tab.</p>:<><p>Preferences apply to new projects. Planning runs locally. Only administrator-verified Cindy routes can receive assignment reviews.</p><details><summary>Change password<ChevronDown/></summary><Field label="Current password" type="password" name="current_password" autoComplete="current-password" required={false}/><Field label="New password · at least 14 characters" type="password" minLength={14} maxLength={72} autoComplete="new-password" name="password" required={false}/><Field label="Repeat new password" type="password" name="password_confirmation" autoComplete="new-password" required={false}/></details></>}</Form>
}
const reportColumns=['Project','Stage','Provider','Model','Tokens','Work time (ms)','Updated']
const reportValues=p=>[p.name,p.stage,p.provider,p.model,p.tokens,p.duration_ms,p.updated_at]
const providerFilters=[{label:'Provider',value:p=>p.provider},{label:'Model',value:p=>p.model}]
const projectText=p=>[p.name,nice(p.stage),p.provider,p.model].join(' ')
const files=['project-brief.pdf','api-reference.pdf','user-guide.pdf','qa-security-compliance.pdf','presentation.html','narration.vtt','manifest.json']
function ReplaceDesign({spec}){
 const [editing,setEditing]=useState(false)
 return <><button type="button" onClick={()=>setEditing(!editing)} aria-expanded={editing}>{editing?'Cancel design change':spec?'Edit service blueprint':'Add service blueprint'}</button>{editing&&<BlueprintEditor initialSpec={spec||emptyBlueprint()}/>}</>
}
function ArchitectureLab(){
 return <><Top/><main className="wrap section"><div className="eyebrow"><Workflow/>Architecture lab · Public example</div><h1>Plan a service network</h1><p className="intro">Explore a six-service fieldwork app. Edit stacks, targets and dependencies, then choose Map preview. Edits stay in this tab. Download the design to bring it into a private workspace.</p><div className="actions"><a className="primary" href="/login">Private workspace <ArrowRight/></a><a href="/examples/fieldwork-blueprint.json" download>Download original JSON</a><a href="/engineering-verification.html">Test results</a><a href="/service-lab.html" download>Offline editor</a><a href="/architecture">How the agents work</a></div><BlueprintEditor initialSpec={fieldwork}/></main></>
}
function Detail({p,refresh,settings,demo,api}){
 const [msg,set]=useState('')
 const root='projects/'+p.id+'/',m=p.meta
 async function decide(choice){set('');try{await api(root+'decision','POST',{choice,revision:m.revision});await refresh()}catch(e){set(e.message)}}
 return <div className="stack" id="project-details"><PromptWorkspace demo={demo} api={api} project={p} settings={settings}/><div className="panel"><div className="eyebrow">Revision {m.revision} · {nice(p.stage)}</div><h2>{p.name}</h2><Usage p={p}/><p className="pre">{p.brief||'Attached source file'}</p>{m.source&&<small>{m.source} · {m.source_chars||0} characters of working context</small>}
 {p.stage==='planning'&&<p role="status">Preparing assignments. This page updates automatically.</p>}
 {p.stage==='scope_review'&&<div className="notice"><strong>Review the proposed scope</strong><p>{demo?'Approval updates this sample only. No model or server is contacted.':m.requires_review?'The file is stored. Add a description in feedback before approving.':'If the route is verified, approval sends role and skill names to Cindy for a handoff review. Briefs, uploads and secrets stay private. It also creates a narrated summary here.'}</p><div className="actions"><button disabled={m.requires_review} className="primary" onClick={()=>decide('approve')}><Check/>Approve scope</button><button onClick={()=>decide('hold')}>Hold</button></div></div>}
 {p.stage==='held'&&<button onClick={()=>decide('resume')}>Resume review</button>}
 {p.stage==='awaiting_harness'&&<div className="notice">{demo?<p>Scope approved in this tab. The demo stops before external review.</p>:m.review_status==='queued'?<p>Assignment review queued. Waiting for a completed Cindy response.</p>:settings.allow_ai&&settings.verified_model===p.model&&(settings.ai?.providers?settings.ai.providers.some(x=>x.kind==='cindy'&&x.enabled&&x.id===p.provider):p.provider==='Cindy')?<Form label="Request Cindy review" action={async()=>{await api(root+'review','POST',{revision:m.revision});await refresh()}}><p>Send only the selected role and skill names for a review.</p></Form>:<p>Approved and held locally. This route needs a successful model and budget check before a review can run.</p>}</div>}{m.review&&<div className="notice"><strong>Cindy · Handoff review</strong><p className="pre">{m.review}</p></div>}
 {p.stage==='sensitive_hold'&&<p className="error">Possible credentials detected. Submit a redacted source in a new workspace.</p>}
 {msg&&<p className="error" role="alert">{msg}</p>}</div>
 {!demo&&m.blueprint&&p.stage!=='sensitive_hold'&&<BlueprintPanel project={p} api={api} refresh={refresh}/>}
 <div className="panel"> <h3>Assignments</h3>
 <Directory label="Assignments" rows={m.tasks} text={t=>[t.name,t.detail,...(t.skills||[])].join(' ')} group={t=>t.status} empty="No assignments yet." columns={['Agent','Status','Skills','Task']} values={t=>[t.name,t.status,(t.skills||[]).join(', '),t.detail]}>
 {(t,i)=><div className="task" key={t.name+i}><div><strong>{t.name}</strong><p>{t.detail}</p>{t.skills?.length>0&&<div className="chips">{t.skills.map(k=><span key={k}>{k.replaceAll('-',' ')}</span>)}</div>}</div><small>{t.status}</small></div>}</Directory></div>
 <div className="panel"><h3>Activity</h3><Directory label="Activity" rows={[...m.events].reverse()} group={e=>e.actor} filterName="actor" text={e=>e.actor+' '+e.message} empty="No updates yet.">{(e,n)=><div className="event" key={n}><small>{e.actor} · {new Date(e.created_at).toLocaleString()}</small><p>{e.message}</p></div>}</Directory></div>
 {!['planning','sensitive_hold'].includes(p.stage)&&<><Form cls="panel" label="Send feedback" action={async f=>{await api(root+'feedback','POST',fields(f));f.reset();await refresh()}}><h3>Request a change</h3><label>Feedback for the Connector<textarea name="text" placeholder="Describe the change or clarify an attachment…" minLength={5} maxLength={4000} required/></label><input type="hidden" name="revision" value={m.revision}/>{!demo&&<ReplaceDesign key={p.id+'-'+m.revision} spec={m.blueprint?.spec}/>}<p>Changes reopen the plan for approval.</p></Form>
 {demo?<div className="panel"><h3>Example documents</h3><p>This sample bundle belongs to the recorded product brief. Your demo edits stay in this tab.</p><a href="/runs/prd.zip" download>Download the PRD example</a></div>:<div className="panel"><h3>Project documents</h3><p>Each export reflects this revision. Items without evidence are marked as gaps.</p>{m.video==='ready'?<div className="stack"><video style={{width:'100%',borderRadius:12}} controls playsInline preload="metadata" src={'/api/'+root+'exports/briefing.mp4'}><track kind="captions" srcLang="en" label="English" src={'/api/'+root+'exports/briefing.vtt'} default/></video><div className="actions"><a download="briefing.mp4" href={'/api/'+root+'exports/briefing.mp4'}>Download video</a><a download="briefing.vtt" href={'/api/'+root+'exports/briefing.vtt'}>Timed captions</a></div></div>:m.video==='queued'?<p role="status">Creating your narrated briefing on the private server…</p>:<Form label={m.video==='failed'?'Retry video':'Create narrated briefing'} action={async()=>{await api(root+'video','POST',{revision:m.revision});await refresh()}}/>}<div className="downloads" style={{marginTop:18}}>{files.map(f=><a href={'/api/'+root+'exports/'+f} key={f} download={f}><FileText/>{f}<Download/></a>)}</div></div>}</>}
 {!demo&&<details className="panel"><summary><span><ShieldCheck/>Encrypted project vault</span><ChevronDown/></summary><p>Only labels are shown after saving. Reusing a label replaces its value. Keep credentials out of briefs and feedback.</p><div className="chips">{p.vault_labels?.map(v=><span key={v}>{v}</span>)}</div><Form label="Store securely" done="Encrypted and stored" action={async f=>{await api(root+'vault','POST',fields(f));f.reset();await refresh()}}><Field label="Label" name="label" placeholder="Staging access" maxLength={48}/><Field type="password" name="value" autoComplete="new-password" label="Secret value"/></Form></details>}</div>}
function Projects({session,demo,api}){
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
 const busy=active&&(active.active_workers?.length||active.stage==='planning'||active.meta.video==='queued'||['queued','running'].includes(active.meta.starter?.status)||active.meta.review_status==='queued'||active.meta.tasks?.some(t=>['running','active'].includes(t.status)))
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
 <div className="between"><h1>Projects</h1><button className="primary" onClick={()=>switchProject('new')}><Plus/>New project</button></div>{message&&<p role="alert">{message}</p>}<div className="workspace"><aside><small>{demo?'Sample workspaces':'Private workspaces'}</small>
 <Directory label="Projects" facets={providerFilters} size={5} rows={projects} text={projectText} group={p=>p.stage} filterName="stage" columns={reportColumns} values={reportValues} empty={ready?'No projects yet':'Loading…'} className="workspace-list">
 {p=><button key={p.id} title={p.name} onClick={()=>switchProject(p.id)} aria-pressed={p.id===active?.id} className={p.id===active?.id?'chosen':''}><FolderKanban/><div>{p.name}<small>{nice(p.stage)}</small></div></button>}</Directory></aside>
 {active?<Detail api={api} demo={demo} key={active.id} p={active} refresh={refresh} settings={session.settings}/>:ready&&(id&&id!=='new'?<p role="status">Opening project…</p>:<Form cls="panel" label="Create workspace" disabled={!session.settings.intake} action={async f=>{
   const data=new FormData(f)
   const file=data.get('source')
   validateSource(file,session.settings.max_mb)
   if(!file?.name)data.delete('source')
   if(!file?.name&&!data.get('brief')?.trim())throw Error(demo?'Enter a sample brief.':'Add a brief or choose a source file.')
   const p=await api('projects','POST',data)
   switchProject(p.id)
 }}><h2>Start a project</h2><p>{demo?'Use fictional text only. The sample plan is generated in this browser.':'Supply a brief, a file or both. A local planner will suggest assignments and ask for your approval.'}</p><Field name="name" label="Project name" placeholder="What are you building?" maxLength={100}/><label>Brief or design link<textarea name="brief" maxLength={30000} placeholder="Describe the software, acceptance criteria and constraints. Omit credentials."/></label>{!demo&&<><SourceFile limit={session.settings.max_mb}/><BlueprintEditor disabled={!session.settings.intake}/><p>Text, PDF and DOCX extraction depends on the source. For images and Figma files, include a description. Links are saved as references.</p></>}<WorkspaceLink to="/profile">Model preference · {session.user.provider} / {session.user.model} ↗</WorkspaceLink>{!session.settings.intake&&<p className="error">Intake is paused by the administrator.</p>}</Form>)}</div></>}
function Admin({demo,api}){
 const {update:saveSite}=useSite()
 const [d,set]=useState(null),[error,err]=useState('')
 const reload=async()=>{try{set(await api('admin?view=directory'));err('')}catch(e){err(e.message)}}
 useEffect(()=>{reload();const t=setInterval(()=>{if(!document.hidden)reload()},15000);return()=>clearInterval(t)},[])
 if(!d)return <p>{error||'Loading…'}</p>
 const owners=new Map(d.users.map(u=>[u.id,u.name]))
 return <><div className="eyebrow"><Settings2/>{demo?'Demo administrator':'Private administrator'}</div><h1>Studio controls</h1><ControlCenter demo={demo} api={api} onSaved={demo?undefined:saveSite}/><div className="cols">{demo?<div className="panel"><h3>Sample members</h3><p>Filter the directory below and enable or disable fictional members. Invitations and credentials are available only in a private workspace.</p><a href="#members">View members ↓</a></div>:<Form cls="panel" label="Create account" done="Member added" action={async f=>{await api('admin/users','POST',fields(f));f.reset();await reload()}}><h3 id="invite">Invite a member</h3><p>Share the initial sign-in details privately. No automatic email is sent.</p><Field label="Full name" name="name"/><Field label="Email" name="email" type="email"/><Field label="Initial password · 14–72 characters" name="password" type="password" autoComplete="new-password" minLength={14} maxLength={72}/></Form>}
 <Form cls="panel" label="Save settings" done="Settings updated" action={async f=>{const v=fields(f);await api('admin/settings','PATCH',{intake:!!v.intake,max_mb:+v.max_mb,providers:demo?d.settings.providers:providerOptions(v.providers)});await reload()}}><h3 id="settings">Project settings</h3><label className="check"><input name="intake" type="checkbox" defaultChecked={d.settings.intake}/>Accept new projects</label><Field name="max_mb" label="Maximum upload size in MB" type="number" min={1} max={20} defaultValue={d.settings.max_mb}/>{!demo&&<ProviderImport initial={d.settings.providers}/>}<p>These preferences do not grant access to a provider. {d.settings.allow_ai?'Verified for review · '+d.settings.verified_model:'Model checks pending. External execution is paused.'}</p></Form></div>
 <div className="panel"><h3 id="members">Members · {d.users.length}</h3>{error&&<p role="alert">{error}</p>}<Directory label="Members" rows={d.users} group={u=>u.enabled?'Enabled':'Disabled'} facets={[{label:'Role',value:u=>u.admin?'Administrator':'Member'}]} text={u=>u.name+' '+u.email}
 columns={['Member','Email','Role','Status']} values={u=>[u.name,u.email,u.admin?'Administrator':'Member',u.enabled?'Enabled':'Disabled']}>
 {u=><div className="task" key={u.id}><div><strong>{u.name}</strong><p>{u.email}</p></div>{u.admin?<small>Administrator</small>:<button onClick={async()=>{try{await api('admin/users/'+u.id,'PATCH',{enabled:!u.enabled});await reload()}catch(e){err(e.message)}}}>{u.enabled?'Disable':'Enable'}</button>}</div>}</Directory></div>
 <div className="panel"><h3 id="reports">Project activity · {d.projects.length}</h3><Directory label="Project activity" facets={[{label:'Owner',value:p=>owners.get(p.user_id)},...providerFilters]} rows={d.projects} text={p=>[projectText(p),owners.get(p.user_id)].join(' ')} group={p=>p.stage} filterName="stage" columns={['Owner',...reportColumns]} values={p=>[owners.get(p.user_id),...reportValues(p)]}>
 {p=><div className="event" key={p.id}><strong>{p.name}</strong><p>{owners.get(p.user_id)} · {nice(p.stage)}</p><Usage p={p}/></div>}</Directory></div></>
}
function DashboardShell({user,demo,path,pathname,children}){
 const [open,setOpen]=useState(false)
 const toggle=useRef(null)
 useEffect(()=>{setOpen(false)},[path])
 useEffect(()=>{
  if(!open)return
  const prior=document.body.style.overflow
  document.body.style.overflow='hidden'
  const key=e=>{if(e.key==='Escape'){setOpen(false);toggle.current?.focus()}}
  const down=e=>{if(!e.target.closest?.('#dash-nav')&&!e.target.closest?.('.dash-toggle'))setOpen(false)}
  document.addEventListener('keydown',key);document.addEventListener('pointerdown',down)
  return ()=>{document.body.style.overflow=prior;document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',down)}
 },[open])
 useEffect(()=>{document.dispatchEvent(new Event('studio:motion'))},[])
 const name=String(user.name||'').trim()||String(user.email||'member').split('@')[0]
 const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase().slice(0,2)||'U'
 const href=to=>demo?'/demo'+to:to
 const go=(e,to)=>{if(!demo||e.button!==0||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;e.preventDefault();visitDemo('/demo'+to)}
 const link=(to,label,Icon)=><a key={to} href={href(to)} aria-current={path===to?'page':undefined} onClick={e=>go(e,to)}><Icon aria-hidden="true"/><span>{label}</span></a>
 const title=path==='/admin'?'Admin':path==='/profile'?'Profile':'Projects'
 return <div className="dash">
  <aside id="dash-nav" className={'dash-side'+(open?' open':'')} aria-label="Workspace navigation">
   <div className="dash-brand"><Brand/></div>
   <div className="dash-user">
    <span className="dash-avatar" aria-hidden="true">{initials}</span>
    <div><strong title={name}>{name}</strong><small title={user.email}>{user.email}</small><span className="dash-role">{user.admin?'Administrator':'Member'}</span></div>
   </div>
   <nav className="dash-links" aria-label="Dashboard">
    {link('/app','Projects',FolderKanban)}
    {link('/profile','Profile',UserRound)}
    {user.admin&&link('/admin','Admin',ShieldCheck)}
    <div className="dash-sep" role="presentation"/>
    <a href="/architecture"><Network aria-hidden="true"/><span>Architecture</span></a>
    <a href="/"><Building2 aria-hidden="true"/><span>Office</span></a>
   </nav>
   <div className="dash-foot">
    <div className="dash-motion"><span>Background motion</span><button data-motion-control="" type="button" aria-label="Background motion"/></div>
    {demo?<a className="dash-signout" href="/" onClick={async e=>{e.preventDefault();await leaveDemo()}}><LogOut aria-hidden="true"/>Exit demo</a>:
     <button type="button" className="dash-signout" onClick={async()=>{try{await api('logout','POST')}finally{location.assign('/')}}}><LogOut aria-hidden="true"/>Sign out</button>}
   </div>
  </aside>
  {open&&<div className="dash-scrim" aria-hidden="true" onClick={()=>setOpen(false)}/>}
  <div className="dash-main">
   <header className="dash-top"><div className="dash-top-in">
    <button ref={toggle} type="button" className="dash-toggle" aria-label={open?'Close navigation':'Open navigation'} aria-expanded={open} aria-controls="dash-nav" onClick={()=>setOpen(v=>!v)}>{open?<X aria-hidden="true"/>:<Menu aria-hidden="true"/>}</button>
    <span className="dash-crumb">{demo?'Demo · ':''}{title}</span>
    <a className="dash-office" href="/">Office <ArrowUpRight size={15} aria-hidden="true"/></a>
   </div></header>
   {demo&&<DemoBanner role={user.admin?'admin':'user'} onReset={()=>{resetDemo();visitDemo(pathname,true)}} onExit={leaveDemo}/>}
   <main className="wrap private">{children}</main>
  </div>
 </div>
}
function Private({pathname,demo}){
 const [session,update]=useState(),[error,err]=useState('')
 const transport=demo?demoApi:api
 const path=demo?pathname.slice(5):pathname,admin=path==='/admin'
 useEffect(()=>{
  let current=true
  transport('session').then(value=>{if(current)update(value)}).catch(e=>{if(current)err(e.message)})
  if(demo)return ()=>{current=false}
  // Keep the CSRF token and settings fresh while a tab stays open; recover from a rotated token.
  const wake=()=>{if(document.hidden)return;api('session').then(value=>{if(current&&value)update(value)}).catch(()=>{})}
  const timer=setInterval(wake,10*60*1000)
  document.addEventListener('visibilitychange',wake)
  return ()=>{current=false;document.removeEventListener('visibilitychange',wake);clearInterval(timer)}
 },[transport])
 if(!session)return <main className="wrap private">{error||'Opening Nexora Studio…'}</main>
 if(!session.user)return <Login admin={admin} demo={demo}/>
 return <DashboardShell user={session.user} demo={demo} path={path} pathname={pathname}>
  {admin?(session.user.admin?<Admin demo={demo} api={transport}/>:<p>Administrator access required. <WorkspaceLink to="/app">Open your projects</WorkspaceLink></p>):path==='/profile'?<Profile demo={demo} api={transport} session={session} update={update}/>:<Projects demo={demo} api={transport} session={session}/>}
 </DashboardShell>
}
function ArchitecturePage(){
 useEffect(()=>{document.title='Software delivery architecture · Nexora Studio'},[])
 return <><Top/><main className="wrap"><Architecture standalone/><Team/><footer><Brand/><a href="/">Virtual office ↗</a></footer></main></>
}
function Root(){
 const [revision,refresh]=useState(0)
 useEffect(()=>{
  const sync=()=>refresh(n=>n+1)
  window.addEventListener('studio:navigate',sync)
  window.addEventListener('popstate',sync)
  return ()=>{window.removeEventListener('studio:navigate',sync);window.removeEventListener('popstate',sync)}
 },[])
 const path=location.pathname.replace(/\/+$/,'')||'/'
 const demo=demoRoute()
 let page
 if(path==='/'||path==='/office')page=<Home/>
 else if(path==='/engineering')page=<ArchitectureLab/>
 else if(path==='/architecture')page=<ArchitecturePage/>
 else if(path==='/project-runs')page=<><Top/><ProjectRuns/></>
 else if(demo&&(path==='/demo/login'||!isDemoPath(path)))page=<Login demo/>
 else page=<Private pathname={path} demo={demo}/>
 return <><Site key={path+(demo?revision:'')} demo={demo}>{page}</Site><ReleaseNotice/></>
}
createRoot(document.getElementById('root')).render(<Root/>)
