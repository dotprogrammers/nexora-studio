import test from 'node:test'
import assert from 'node:assert/strict'
import {demonstration,projectFloor,states,route,stations} from '../web/src/floorState.mjs'

const sample=['Test project',...stations]
const from=(stage,meta={},stale=false)=>projectFloor({id:'A',stage,meta},stale)
const tasks=[{role:'frontend-agent',name:'Frontend',status:'planned'}, {role:'sqa-agent',name:'SQA',status:'planned'}]
test('demo covers seven states, corrections, retests and end of run',()=>{
  const seen=new Set()
  for(let i=0;i<=route.length;i++) for(const mode of ['running','paused','stopped']){
    const run=demonstration(i,mode,sample)
    run.badges.forEach(s=>seen.add(s))
    assert.equal(run.badges.length,6)
    assert.equal(run.badges.filter(s=>s==='Active').length+Number(run.walking),run.roster.length)
    assert.equal(run.seating.filter(Boolean).length+Number(run.walking),run.roster.length)
    if(mode!=='running'||run.finished) assert.equal(run.roster.length,0)
    if(i===route.length) assert.deepEqual(run.badges,Array(6).fill('Completed'))
  }
  assert.deepEqual(seen,new Set(states))
  const back=demonstration(3,'running',sample)
  assert.equal(back.current,3)
  assert.equal(back.next,2)
  assert.equal(demonstration(4,'running',sample).log[0].actor,'Quality → Engineering')
  assert.equal(demonstration(5,'running',sample).log[0].message,'Corrected build received')
})
test('no inferred building, testing or deployment after a review',()=>{
  const completed=from('handoff_review',{tasks,review_status:'complete'})
  assert.deepEqual(completed.badges,['Completed','Idle','Pending','Pending','Idle','Idle'])
  assert.equal(from('planning',{tasks}).badges[0],'Pending')
  for(const stage of ['scope_review','held']) assert.equal(from(stage,{tasks}).badges[0],'Paused')
  assert.equal(from('awaiting_harness',{tasks,review_status:'queued',video:'queued'}).badges[4],'Pending')
  assert.equal(from('awaiting_harness',{tasks,review_status:'queued'}).badges.includes('Active'),false)
  for(const stage of ['sensitive_hold','intake_error'])assert.equal(from(stage,{tasks}).badges[0],'Stopped')
  assert.equal(from('awaiting_harness',{review_status:'blocked'}).badges[0],'Stopped')
})
test('feedback arrow requires a recorded event on the current revision and clears on disconnect',()=>{
  const meta={tasks,events:[{actor:'Feedback Agent'},{actor:'Connector'}]}
  assert.equal(from('scope_review',meta).recorded,true)
  assert.equal(from('planning',{tasks}).recorded,false)
  assert.equal(from('awaiting_harness',meta).recorded,false)
  assert.equal(from('planning',meta,true).recorded,false)
  assert.deepEqual(from('planning',meta,true).badges,Array(6).fill('Inactive'))
})
test('an unknown status never promotes a partially completed assignment group',()=>{
  const batch=[{role:'frontend-agent',status:'completed'},{role:'backend-agent',status:'unverified'}]
  assert.equal(from('scope_review',{tasks:batch}).badges[2],'Inactive')
  assert.equal(from('scope_review',{tasks:[{role:'backend-agent',status:'running'}]}).badges[2],'Active')
})
test('parallel specialists have separate seats even in the same department',()=>{
  const staff=['frontend','backend','database-management','software-engineer','mobile-app-development','sqa','uiux','site-reliability']
    .map(name=>({name,role:name+'-agent',status:'running'}))
  const busy=from('working',{tasks:[...staff,staff[0]]})
  assert.equal(busy.roster.length,8)
  assert.equal(busy.seating.length,8)
  assert.deepEqual(new Set(busy.roster.map(a=>a.id)),new Set(staff.map(a=>a.role)))
  assert.equal(new Set(busy.roster.map(a=>a.desk)).size,8)
  assert.equal(from('held',{tasks:staff}).roster.length,0)
  assert.equal(from('working',{tasks:staff},true).roster.length,0)
})
test('active lease required for queued background jobs, identities deduplicate and disappear',()=>{
  const stage='awaiting_harness',meta={video:'queued',review_status:'queued',tasks:[]}
  const worker={name:'Presentation',role:'presentation-creative-agent',job:'briefing',detail:'Rendering'}
  assert.equal(projectFloor({stage,meta}).roster.length,0)
  const live=projectFloor({stage,meta,active_workers:[worker,worker]})
  assert.equal(live.roster.length,1)
  assert.equal(live.seating[4].name,'Presentation')
  assert.equal(projectFloor({stage,meta,active_workers:[worker]},true).roster.length,0)
})
