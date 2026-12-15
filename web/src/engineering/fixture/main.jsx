import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BlueprintEditor,BlueprintPanel} from '../../Engineering.jsx';
import {analyzeBlueprint,FIELDWORK_SAMPLE,STACKS,TARGETS} from '../blueprint.mjs';
import {runInteractions} from './interactions.mjs';
import '../../studio.css';
import './fixture.css';

const query = new URLSearchParams(location.search);
if (query.has('reduced')) {
  const original = window.matchMedia.bind(window);
  window.matchMedia = input => input.includes('prefers-reduced-motion') ? {
    matches:true,media:input,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){},dispatchEvent(){return true;},
  } : original(input);
}
const digest = '678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503';
const analysis = analyzeBlueprint(FIELDWORK_SAMPLE);
const blueprint = {spec:analysis.spec,digest,waves:analysis.waves,warnings:analysis.warnings,checks:analysis.checks};
const makeProject = () => ({id:'synthetic-blueprint',name:'Synthetic fieldwork',stage:'awaiting_harness',meta:{revision:3,blueprint}});
const receipt = status => ({status,revision:3,digest,...(status === 'ready' ? {sha256:'a'.repeat(64),bytes:8192} : {})});
// This fixture uses local synthetic data only. It never calls /api.
const ordinaryFetch = window.fetch.bind(window);
window.fetch = (url,options) => String(url) === '/engineering-catalog.json'
  ? query.has('catalog-failure')
    ? Promise.resolve(new Response('{}',{status:404}))
    : Promise.resolve(new Response(JSON.stringify({schema:'studio.catalog/v1',stacks:STACKS.map(([id,name]) => ({id,name,family:'synthetic',checks:[],sources:[]})),targets:TARGETS.map(([id,name]) => ({id,name,family:'synthetic',checks:[],sources:[]}))}),{status:200,headers:{'Content-Type':'application/json'}}))
  : ordinaryFetch(url,options);

function Fixture() {
  const [project,setProject] = useState(makeProject);
  const [scenario,setScenario] = useState('eligible');
  const [calls,setCalls] = useState([]);
  const [submitted,setSubmitted] = useState({count:0,blueprint:''});
  const [report,setReport] = useState(null);
  const [running,setRunning] = useState(false);
  const [phone,setPhone] = useState(false);
  const [disabled,setDisabled] = useState(false);
  const changeScenario = value => {
    setScenario(value); setCalls([]);
    const next = makeProject();
    if (['queued','running','ready','failed'].includes(value)) next.meta.starter = receipt(value);
    if (value === 'stale') next.meta.starter = {...receipt('ready'),revision:2};
    if (value === 'unapproved') {next.stage = 'scope_review';next.meta.starter = receipt('ready');}
    setProject(next);
  };
  const api = async (path,method,body) => {
    setCalls(previous => [...previous,{path,method,body}]);
    if (scenario === 'request-error') throw Object.assign(Error('Synthetic conflict'),{status:409});
    const status = scenario === 'already-ready' ? 'ready' : 'queued';
    setProject(previous => ({...previous,meta:{...previous.meta,starter:receipt(status)}}));
    return {status};
  };
  const refresh = async () => {
    setProject(previous => {
      const status = previous.meta.starter?.status;
      return {...previous,meta:{...previous.meta,...(status === 'queued' ? {starter:receipt('running')} : status === 'running' ? {starter:receipt('ready')} : {})}};
    });
  };
  const test = async () => {
    setRunning(true); setReport(null);
    try {setReport(await runInteractions(document));}
    catch(error) {setReport({ok:false,error:error.message});}
    finally {setRunning(false);}
  };
  return <main className="fixture-shell" data-fixture-root>
    <header className="fixture-header"><p>LOCAL FIXTURE / SYNTHETIC DATA ONLY</p><h1>Engineering interaction lab</h1><p>Real components, simulated project API. No runtime, account, upload or production operation.</p>
      <div className="fixture-tools"><button type="button" onClick={test} disabled={running}>{running ? 'Running interaction checks…' : 'Run component interaction checks'}</button><button type="button" onClick={() => setPhone(!phone)}>{phone ? 'Close phone preview' : 'Open 320px phone preview'}</button><label><input type="checkbox" checked={disabled} onChange={event => setDisabled(event.target.checked)}/>Disable editor</label></div>
    </header>
    {report && <pre id="interaction-report" role="status" data-ok={report.ok}>{JSON.stringify(report,null,2)}</pre>}
    {phone && <section className="fixture-phone"><h2>320px embedded viewport</h2><iframe title="320px engineering component preview" src="/?embedded=1" width="320" height="1100"/></section>}
    <form id="fixture-create-form" onSubmit={event => {event.preventDefault();const value = new FormData(event.currentTarget).get('blueprint');setSubmitted(previous => ({count:previous.count+1,blueprint:value}));}}>
      <label htmlFor="fixture-project-name">Synthetic project name<input id="fixture-project-name" name="name" defaultValue="Synthetic project" required/></label>
      <BlueprintEditor disabled={disabled}/>
      <button type="submit">Create synthetic project</button>
    </form>
    <output id="fixture-submission" data-count={submitted.count}>{JSON.stringify(submitted)}</output>
    <section className="fixture-scenarios"><h2>Project panel</h2><label htmlFor="fixture-scenario">Archive scenario<select id="fixture-scenario" value={scenario} onChange={event => changeScenario(event.target.value)}>{['eligible','queued','running','ready','failed','stale','unapproved','request-error','already-ready'].map(value => <option key={value}>{value}</option>)}</select></label><button type="button" id="fixture-revision" onClick={() => setProject(previous => ({...previous,meta:{...previous.meta,revision:previous.meta.revision+1}}))}>Advance synthetic revision</button><output id="fixture-api-calls" data-count={calls.length}>{JSON.stringify(calls)}</output></section>
    <div id="fixture-project-panel"><BlueprintPanel project={project} api={api} refresh={refresh}/></div>
    <div id="fixture-ordinary-panel"><BlueprintPanel project={{id:'ordinary',stage:'scope_review',meta:{revision:1}}} api={api} refresh={refresh}/></div>
  </main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
