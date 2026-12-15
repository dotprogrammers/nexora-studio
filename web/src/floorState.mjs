export const stations = ['Strategy', 'Design', 'Engineering', 'Quality', 'Release', 'Feedback']
export const states = ['Active', 'Inactive', 'Idle', 'Paused', 'Stopped', 'Completed', 'Pending']
export const artifacts = ['Scope brief', 'Design specification', 'Test build', 'QA report', 'Release notes', 'Change request']
export const route = [0, 1, 2, 3, 2, 3, 4, 5]
export const deskForRole = {
  'connector-agent':0, 'software-architect-agent':0, 'project-management-agent':0, 'sop-project-analyzer-agent':0,
  'uiux-agent':1, 'presentation-creative-agent':1, 'content-writer-agent':1,
  'frontend-agent':2, 'backend-agent':2, 'software-engineer-agent':2, 'mobile-app-development-agent':2,
  'database-management-agent':2, 'skill-creator-agent':2,
  'sqa-agent':3, 'guardian-agent':3, 'cyber-security-agent':3, 'security-compliance-agent':3,
  'devops-agent':4, 'site-reliability-agent':4, 'report-documentation-agent':4,
  'feedback-agent':5, 'marketing-agent':5, 'social-media-manager-agent':5,
}

export function demonstration(step, mode, sample) {
  const finished = step === route.length
  const current = route[Math.min(step,route.length-1)]
  const next = route[step+1]
  const badges = stations.map((_, i) => {
    if (finished) return 'Completed'
    if (i === current) return mode === 'paused' ? 'Paused' : mode === 'stopped' ? 'Stopped' : 'Active'
    if (step===3 && i===2 || step===4 && i===3) return 'Pending'
    if (route.slice(0,step).includes(i)) return 'Completed'
    if (i===5 && current!==4) return 'Inactive'
    return i===4 && current!==3 ? 'Idle' : 'Pending'
  })
  const jobs = sample.slice(1)
  if (step===4) jobs[2]='Correct the issue raised by Quality'
  if (step===5) jobs[3]='Retest the corrected build'
  const title = finished ? 'All handoffs complete' : jobs[current]
  const log = Array.from({length:step+1}, (_,i) => {
    if (i===0) return {actor:'Strategy',message:'Project brief received'}
    if (i===route.length) return {actor:'Feedback',message:'Change request recorded'}
    const from=route[i-1], to=route[i]
    return {actor:stations[from]+' → '+stations[to],message:i===4?'Revision requested':i===5?'Corrected build received':artifacts[from]+' received'}
  }).reverse()
  return {badges,current,next,jobs,title,log,finished,artifact:step===3?'Revision request':step===4?'Corrected build':artifacts[current]}
}

const assignmentStates = {planned:'Pending', queued:'Pending',pending:'Pending',running:'Active',active:'Active',
  completed:'Completed',complete:'Completed',paused:'Paused',held:'Paused',failed:'Stopped',blocked:'Stopped',
  stopped:'Stopped',idle:'Idle',inactive:'Inactive'}
export function projectFloor(p, stale=false) {
  const m=p.meta, tasks=m.tasks || []
  const rows=stations.map((_,i)=>tasks.filter(t=>deskForRole[t.role]===i))
  const jobs=rows.map(list=>list.map(t=>t.name).join(' · ')||'No assignment')
  const badges=rows.map(list=>{
    if (!list.length) return 'Idle'
    const known=list.map(t=>assignmentStates[t.status]||'Inactive')
    if (known.every(s=>s==='Completed')) return 'Completed'
    return ['Stopped','Paused','Active','Pending','Inactive','Idle'].find(s=>known.includes(s))
  })
  let title='Waiting for a project update'
  if (p.stage==='planning') { badges[0]='Active'; title='Preparing the assignment plan' }
  if (p.stage==='scope_review' || p.stage==='held') {
    badges[0]='Paused'
    title=p.stage==='held'?'Scope review is on hold':'Waiting for your scope decision'
  }
  if (p.stage==='awaiting_harness') {
    badges[0]='Pending'
    title=m.review_status==='queued'?'Cindy review queued':'Waiting for a verified Cindy route'
  }
  if (p.stage==='handoff_review' && m.review_status==='complete') {
    badges[0]='Completed'
    title='Assignment review ready for the owner'
  }
  if (p.stage==='sensitive_hold'||p.stage==='intake_error'||m.review_status==='blocked') {
    badges.fill('Inactive')
    badges[0]='Stopped'
    title=m.review_status==='blocked'?'Cindy review blocked':'Intake stopped'
  }
  jobs[0]=title
  if (m.video==='queued' && badges[0]!=='Stopped') {
    if (badges[4]!=='Active') badges[4]='Pending'
    jobs[4]='Narrated briefing queued'
  }
  const recent=(m.events||[]).slice(-3).reverse()
  const feedback=recent.findIndex(e=>e.actor==='Feedback Agent')
  const recorded=!stale && ['planning','scope_review'].includes(p.stage)&&feedback>=0
    && recent.slice(0,feedback).every(e=>['Connector','Intake'].includes(e.actor))
  if (recorded) {
    badges[5]='Completed'
    jobs[5]='Change request recorded and returned to Strategy'
  }
  if (stale) { badges.fill('Inactive'); jobs.fill('Status unavailable'); title='Connection lost · Last update unavailable' }
  const current=Math.max(0,badges.indexOf('Active'))
  return {badges,current,title,jobs,recorded,log:[...(m.events||[])].reverse()}
}
