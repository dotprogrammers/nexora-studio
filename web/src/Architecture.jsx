import React,{useEffect,useRef,useState} from 'react'
import {ArrowRight,ArrowUpRight,ArrowLeft,ChevronDown,CodeXml,Download,FileInput,GitBranch,ListChecks,MessageSquareText,Network,Pause,Play,PlugZap,RotateCcw,ShieldCheck,UsersRound} from 'lucide-react'
import {roles,skills} from './catalog.json'
import lifecycle from './lifecycle.json'
import './architecture.css'

// Gate order follows the approved role pack. These are design steps, never job receipts.
const gates=[
 {title:'Prepare & approve',stage:'Initialization · Ideation',icon:FileInput,color:'#ffac72',status:'Available',
  lanes:['Intake & Connector','Project blueprint (PRD/SRS spec)','Selected stack builder'],
  team:['sop-project-analyzer','connector','guardian','project-management','security-compliance'],
  action:'The owner submits a brief, procedure, statement of work or design file. The Connector prepares a role plan in a new private workspace.',
  system:'In the Studio platform itself, Laravel encrypts the source and saves project memory, tasks and selected skill files, and PostgreSQL tracks the owner and revision. Unparsed attachments, including Figma and images, need written feedback. Suspected credentials stop intake.',
  permission:'The owner can hold, revise or approve scope. Approval permits a narrated brief and an eligible role review. Starter source requires separate confirmation.',
  output:'Private workspace and proposed assignments'},
 {title:'Define requirements',stage:'Inception',icon:GitBranch,color:'#ffda80',status:'AI review blocked',
  lanes:['Architect & design','Queue → review service','Cindy model route'],
  team:['software-architect','uiux','project-management','database-management','sqa'],
  action:'The intended baseline includes numbered requirements, interfaces, design and linked tests. A service blueprint adds dependency waves, event contracts and proposed checks to the assignments.',
  system:'A queued review can pass approved role identifiers to the local Cindy service. The service builds a restricted prompt from role and skill names. Uploaded sources and vault values stay private.',
  permission:'The provider has not verified a model. A successful AI review would return an assignment checklist. A named reviewer must separately approve the baseline.',
  output:'Planned requirements and test baseline'},
 {title:'Build & verify',stage:'Construction',icon:CodeXml,color:'#86ceff',status:'Partial',
  lanes:['Engineers & SQA','Build → test runner','Scoped tool request'],
  team:['frontend','backend','software-engineer','mobile-app-development','database-management','sqa','cyber-security','security-compliance','guardian'],
  action:'Choose a stack for each service, review the build order and approve a revision. Eligible HTTP services receive starter code. Other services receive design notes and contracts.',
  system:'A queue worker verifies the design and ZIP checksums. Application logic, isolated builds and independent test evidence still require engineering.',
  permission:'Only the owner can request or download the current starter. Feedback retires the previous download. Release decisions stay separate.',
  output:'Private starter ZIP and proposed checks'},
 {title:'Review release',stage:'Operations',icon:ShieldCheck,color:'#c6acff',status:'Planned',
  lanes:['DevOps & owner','Dev → stage → prod','Approval per target'],
  team:['devops','site-reliability','sqa','security-compliance','google-play-publisher','app-store-publisher'],
  action:'DevOps would prepare an individual promotion for each environment. Store publishers prepare track and TestFlight checks. Reliability engineering checks recovery and rollback. Real uploads stay subject to approval.',
  system:'Each promotion needs the exact artifact digest, target, account, checks and recovery plan. Hosting Studio on a VPS is separate from deploying software built inside Studio.',
  permission:'The release owner would approve each destination separately. Changing the build, destination, account or action requires a new decision.',
  output:'Deployment receipt and rollback record'},
 {title:'Hand over & learn',stage:'Operations',icon:MessageSquareText,color:'#81e9c3',status:'Partial',
  lanes:['Reports & Feedback','Media → private files','Feedback → Connector'],
  team:['report-documentation','presentation-creative','content-writer','site-reliability','feedback','connector','skill-creator','marketing','social-media-manager','graphic-designer','content-creator','content-planner','social-media-marketing'],
  action:'Briefings, slides and four PDFs can be generated during planning, before handover. Feedback creates a new revision and replaces prior approval.',
  system:'Current exports describe the supplied evidence. Completed application recordings, release validation and automatic skill proposals still need implementation.',
  permission:'The owner would accept the runbook and health evidence. A separate reviewer checks skill sources and licenses. Publishing needs its own permission.',
  output:'Briefing, documents and a revised plan'}
]
const lanes=[
 {title:'Agent workflow',icon:UsersRound},
 {title:'Engineering',icon:Network},
 {title:'Cindy & tools',icon:PlugZap}
]
const scopes={all:'All work',enterprise:'Enterprise',feature:'Feature',mvp:'Minimum viable product',poc:'Proof of concept',bugfix:'Bug fix',refactor:'Refactor',infra:'Infrastructure','security-patch':'Security patch',classic:'Classic',workshop:'Workshop',express:'Express'}
const phases=['Initialization','Ideation','Inception','Construction','Operations']
const examples=[
 ['GitHub','SQA asks the Connector to read checks for a release commit.','Limit access to the selected repository and commit. Opening an issue or changing a branch needs separate permission.','Commit ID, check links and conclusions.'],
 ['Apifox','Backend asks SQA to compare a request and response with the API contract.','Read the approved API project and revision using synthetic examples.','Contract version and mismatched fields.'],
 ['Device Simulator','Mobile asks SQA to verify an offline edit after reconnecting.','Use the chosen test device, build, account and synthetic records.','Screenshots, device details and observed update count.'],
 ['Google Drive','Documentation checks the release runbook.','Read the selected folder without changing access or sharing files.','Document revision and discrepancies.'],
 ['Google Sheets','Project Management links requirements to test evidence.','Confirm the sheet, range and edit permission before writing.','Changed range and uncovered requirements.'],
 ['Gmail','The Connector prepares a release handover.','Prepare a draft. Sending requires explicit approval of recipients, content and attachments.','Draft reference or confirmed delivery receipt.']
]
function RoleList({gate}){
 return <div className="arch-roles">{gate.team.map(id=>{
  const role=roles.find(r=>r.id===id+'-agent')
  return <details key={id}><summary>{role.name.replace(/ Agent$/,'')} <ChevronDown/></summary>
    <p>{role.description}</p><ol>{role.steps.map(step=><li key={step}>{step}</li>)}</ol>
    <p><b>Handoff</b> · {role.handoff}</p><div className="arch-links">{role.skills.map(k=><a key={k} href={skills[k]} target="_blank" rel="noreferrer">{k.replaceAll('-',' ')} ↗</a>)}</div>
  </details>
 })}</div>
}
function Coverage(){
 const [scope,set]=useState('all')
 const relevant=lifecycle.filter(s=>scope==='all'||s.q.includes(scope))
 return <details className="arch-fold" id="aidlc">
  <summary><ListChecks/><span>AI-DLC coverage<small>33 stages · 5 phases · 11 work types</small></span><ChevronDown/></summary>
  <div className="arch-expand"><label>Work type <select value={scope} onChange={e=>set(e.target.value)}>{Object.entries(scopes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <p role="status">{relevant.length} of 33 reference stages listed. Conditional steps depend on project scope. These describe the intended lifecycle. Each gate above shows what Studio can do today.</p>
  <div className="arch-phases">{phases.map((name,i)=><div key={name}><small>{['G0','G0','G1','G2','G3–G4'][i]}</small><h4>{name}</h4>
    {relevant.filter(s=>s.phase===i).map(row=><p key={row.n}><b>{row.n}</b> {row.t}{row.conditional&&<em>Conditional</em>}</p>)}</div>)}</div>
  </div></details>
}
function Plugins(){
 const [i,set]=useState(0)
 return <details className="arch-fold" id="connectors"><summary><PlugZap/><span>Plugins & connectors<small>6 examples · Proposed integrations</small></span><ChevronDown/></summary>
  <div className="arch-expand"><p>The Connector assigns the owner. Cindy would check the account and permissions, call an approved plugin or MCP tool and return evidence. These examples do not connect to accounts or execute actions.</p>
  <div className="arch-choices">{examples.map(([name],n)=><button key={name} aria-pressed={i===n} onClick={()=>set(n)}>{name}</button>)}</div>
  <div className="arch-trio">{['Request','Permission','Evidence'].map((heading,n)=><div key={heading}><small>0{n+1} / {heading}</small><p>{examples[i][n+1]}</p></div>)}</div></div>
 </details>
}
export default function Architecture({standalone=false,offline=false}){
 const [index,select]=useState(0)
 const [play,setPlay]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
 const [visible,show]=useState(false)
 const [open,setOpen]=useState(false)
 const ref=useRef(null)
 const gate=gates[index]
 const running=play&&visible
 const url=path=>offline?'https://studio.rultest5.com'+path:path
 const jump=n=>{select((n+gates.length)%gates.length);setOpen(false);setPlay(false)}
 useEffect(()=>{
  const media=matchMedia('(prefers-reduced-motion: reduce)')
  let inView=false
  const change=()=>{if(media.matches)setPlay(false);show(inView&&!document.hidden)}
  const observer=new IntersectionObserver(([e])=>{inView=e.isIntersecting;show(inView&&!document.hidden)})
  observer.observe(ref.current)
  document.addEventListener('visibilitychange',change)
  media.addEventListener('change',change)
  change()
  return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',change);media.removeEventListener('change',change)}
 },[])
 useEffect(()=>{
  if(!running)return
  const timer=window.setTimeout(()=>select(i=>(i+1)%gates.length),5800)
  return ()=>clearTimeout(timer)
 },[running,index])
 const Heading=standalone?'h1':'h2'
 return <section className={'architecture-map'+(standalone?' arch-only':'')} id="architecture" style={{'--accent':gate.color}} data-step={index} data-tracing={running}
  onFocusCapture={e=>{if(!e.target.closest('.arch-play'))setPlay(false)}}>
  <div className="arch-kicker"><Network/>{standalone?'Riseup Labs Studio':'01 / System map'} <i/> AI-DLC</div>
  <Heading>Software delivery architecture</Heading>
  <p className="arch-intro">Follow one change through five review gates. Each gate connects the people responsible, the engineering systems and the tools they need.</p>
  <p className="arch-intro"><strong>Two different tracks.</strong> Studio platform (this system): Laravel + React + PostgreSQL, fixed internally. Every client project: stack, database and targets come from its PRD/SRS blueprint or an approved model suggestion — never assumed.</p>
  <div className="arch-tools">
   <div className="arch-player">
    <button className="arch-play" aria-label={play?'Pause walkthrough':'Play walkthrough'} onClick={()=>{setOpen(false);setPlay(!play)}}>{play?<Pause/>:<Play/>}{play?'Pause':'Play'}</button>
    <button aria-controls="gate-detail" aria-label="Previous gate" onClick={()=>jump(index-1)}><ArrowLeft/></button>
    <button aria-controls="gate-detail" aria-label="Next gate" onClick={()=>jump(index+1)}><ArrowRight/></button>
    <span>G{index} / G4</span>
   </div>
   <div className="arch-links">
    {!standalone&&<a href="/architecture">Full view <ArrowUpRight/></a>}
    <a href={url('/planning-atlas.html')}>Original planning atlas <ArrowUpRight/></a>
    {!offline&&<a href="/studio-flow.html" download><Download/>Save offline</a>}
   </div>
  </div>
  <div className="arch-jump"><span role="status" aria-live={play?'off':'polite'}>G{index} · {gate.title}</span>
   <a href="#gate-detail" onClick={()=>setPlay(false)}>View details ↓</a>
  </div>
  <div className="arch-board" ref={ref}>
   <div className="arch-grid">
    {gates.map((g,n)=>{
     const Icon=g.icon
     return <button key={g.title} className="arch-gate" style={{'--tint':g.color}} aria-controls="gate-detail" aria-pressed={n===index} onClick={()=>jump(n)}>
      <span className="arch-cap"><Icon/><b>G{n}</b>{n<4&&<ArrowRight className="arch-arrow"/>}</span>
      <strong>{g.title}</strong><span className="arch-state">{g.status}</span>
      <span className="arch-rows">{g.lanes.map((text,i)=>{
       const Line=lanes[i].icon
       return <span className="arch-row" key={text}><Line/><span><small>{lanes[i].title}</small><span>{text}</span></span></span>
      })}</span>
     </button>
    })}
   </div>
   <div className="arch-loop"><RotateCcw/><span>Feedback returns to scope review</span><i/><ArrowLeft/></div>
  </div>
  <div className="arch-detail" id="gate-detail" tabIndex={-1}>
   <div className="arch-detail-title"><small>G{index} / {gate.stage}</small><h3>{gate.title}</h3><p>{gate.output}</p></div>
   <div><p>{gate.action}</p><p>{gate.system}</p><p className="arch-decision"><ShieldCheck/>{gate.permission}</p></div>
  </div>
  <button className="arch-roster" aria-expanded={open} onClick={()=>{setPlay(false);setOpen(!open)}}><UsersRound/>G{index} · {gate.team.length} roles and their skills <ChevronDown/></button>
  {open&&<RoleList key={index} gate={gate}/>}
  <div className="arch-references" onToggleCapture={e=>{if(e.target.open)setPlay(false)}}><Coverage/><Plugins/></div>
  <div className="arch-bottom"><span>Architecture walkthrough · Project activity is shown in the office.</span><div className="arch-links"><a href={url('/engineering')}>Service architecture lab <ArrowRight/></a><a href={url('/progress')}>Requirements checklist <ArrowRight/></a><a href={url('/project-runs')}>Recorded projects <ArrowUpRight/></a><a href={url('/swagger.html')}>Swagger API <ArrowUpRight/></a></div></div>
 </section>
}
