import {analyzeBlueprint,FIELDWORK_SAMPLE,digestBlueprint} from '../blueprint.mjs';

const pause = (ms=45) => new Promise(resolve => setTimeout(resolve,ms));
const assert = (condition,message) => { if (!condition) throw Error(message); };
const byText = (root,tag,text) => [...root.querySelectorAll(tag)].find(element => element.textContent.trim() === text);
const click = async element => { assert(element,'Expected control is missing'); assert(!element.disabled,'Control is disabled'); element.click(); await pause(); };
const change = async (element,value) => {
  assert(element,'Expected input is missing');
  const prototype = element.tagName === 'SELECT' ? HTMLSelectElement.prototype : element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,value);
  element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true}));
  await pause();
};
const until = async check => {
  const started = performance.now();
  while (!check()) { if (performance.now()-started > 1800) throw Error('Timed out waiting for component state'); await pause(25); }
};

export async function runInteractions(doc) {
  const start = performance.now(), results = [];
  const form = doc.querySelector('#fixture-create-form');
  const editor = form.querySelector('.eng-editor');
  const panel = () => doc.querySelector('#fixture-project-panel');
  const wire = () => form.querySelector('input[name="blueprint"]').value;
  const spec = () => JSON.parse(wire());
  const btn = (root,text) => byText(root,'button',text);
  const submissions = () => Number(doc.querySelector('#fixture-submission').dataset.count);
  const calls = () => JSON.parse(doc.querySelector('#fixture-api-calls').textContent);
  const check = async (name,run) => {
    const began = performance.now();
    try {await run();results.push({name,ok:true,ms:Math.round(performance.now()-began)});}
    catch(error) {results.push({name,ok:false,error:error.message});}
  };
  const scenario = async value => {
    const cancel = btn(panel(),'Cancel'); if (cancel) await click(cancel);
    await change(doc.querySelector('#fixture-scenario'),value); await pause();
  };
  const approve = async () => {
    await click(btn(panel(),'Review starter request') || btn(panel(),'Review starter retry'));
    const consent = panel().querySelector('.eng-confirm input[type="checkbox"]');
    await click(consent);
    await click(btn(panel(),'Confirm and prepare starter'));
  };
  // Reset only this synthetic form; no production event or API is involved.
  form.reset(); await pause();
  await check('ordinary form remains opt-in with no nested form',async () => {
    assert(wire() === '','Disabled blueprint must submit an empty string');
    assert(!form.querySelector('form'),'Editor nested a form');
    const before = submissions(); await click(btn(form,'Create synthetic project'));
    assert(submissions() === before+1,'Ordinary project submit was blocked');
  });
  await check('enable friendly builder with one normalized service',async () => {
    await click(editor.querySelector('.eng-enable input'));
    assert(spec().schema === 'studio.project/v1' && spec().services.length === 1,'Builder default failed');
  });
  await check('sample retains exact six services and canonical digest',async () => {
    await click(btn(editor,'Load fieldwork sample'));
    assert(spec().services.length === 6 && spec().targets.length === 7 && spec().events.length === 2,'Wrong sample counts');
    assert(await digestBlueprint(analyzeBlueprint(wire()).spec) === '678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503','Sample digest drift');
  });
  await check('programming stack selection edits the submitted design',async () => {
    await change(editor.querySelector('.eng-service-card select'),'go');
    assert(spec().services[0].stack === 'go','Stack selection was not serialized');
  });
  await check('renaming rewires existing startup references',async () => {
    await change(editor.querySelector('.eng-service-card .eng-field input'),'auth');
    assert(spec().services[1].dependsOn[0] === 'auth' && spec().services[2].dependsOn[0] === 'auth','Dependencies did not follow rename');
  });
  await check('startup cycle blocks parent submit and is recoverable',async () => {
    const dependency = editor.querySelector('[aria-label="Dependency observations for auth"]');
    await click(dependency);
    assert(editor.querySelector('.eng-issues').textContent.includes('cycle'),'Cycle not diagnosed');
    const before = submissions(); await click(btn(form,'Create synthetic project'));
    assert(submissions() === before,'Invalid blueprint escaped the parent form guard');
    await click(dependency);
    assert(!editor.querySelector('.eng-issues'),'Corrected dependency did not recover');
  });
  await check('custom stack stays an explicit implementation decision',async () => {
    await change(editor.querySelector('.eng-service-card select'),'__custom');
    await change(editor.querySelector('.eng-service-card input[placeholder="e.g. elixir"]'),'elixir');
    assert(spec().services[0].stack === 'elixir','Custom stack lost');
    assert(analyzeBlueprint(wire()).warnings.some(w => w.includes('custom stack')),'Custom implementation warning missing');
  });
  await check('custom target is retained and removable',async () => {
    await change(editor.querySelector('input[placeholder="e.g. freebsd"]'),'freebsd');
    await click(btn(editor,'Add target'));
    assert(spec().targets.includes('freebsd'),'Custom target lost');
    await click(editor.querySelector('[aria-label="Remove custom target freebsd"]'));
    assert(!spec().targets.includes('freebsd'),'Custom target could not be removed');
  });
  await check('adding and removing services preserves a valid design',async () => {
    await click(btn(editor,'Add service'));
    assert(spec().services.length === 7,'Service was not added');
    await click(editor.querySelector('[aria-label="Remove service service-1"]'));
    assert(spec().services.length === 6,'Service was not removed');
  });
  await check('event cycle warns without becoming a startup cycle',async () => {
    const selects = editor.querySelectorAll('.eng-event-fields select');
    await change(selects[0],'reporting'); await change(selects[1],'observations');
    await change(editor.querySelector('input[placeholder="e.g. report-requested"]'),'report-ready');
    await click(btn(editor,'Connect event'));
    assert(analyzeBlueprint(wire()).warnings.some(w => w.includes('Event routes contain a cycle')),'Event-cycle warning missing');
    assert(!editor.querySelector('.eng-issues'),'Event loop incorrectly invalidated startup order');
    await change(editor.querySelector('input[placeholder="e.g. report-requested"]'),'report-ready');
    await click(btn(editor,'Connect event'));
    assert(spec().events.length === 3 && editor.textContent.includes('already exists'),'Duplicate event was added');
    await click(editor.querySelector('[aria-label="Remove event report-ready from reporting to observations"]'));
  });
  await check('invalid JSON stays editable and blocks export',async () => {
    await click(btn(editor,'JSON'));
    await change(editor.querySelector('textarea'),'{');
    assert(editor.querySelector('textarea').value === '{','Invalid input was overwritten');
    assert(btn(editor,'Export JSON').disabled && btn(editor,'Map preview').disabled,'Invalid design still exportable or previewed');
    await change(editor.querySelector('textarea'),JSON.stringify(FIELDWORK_SAMPLE));
    assert(!editor.querySelector('.eng-issues'),'Valid JSON did not recover');
  });
  await check('unexpected executable fields are rejected',async () => {
    await change(editor.querySelector('textarea'),JSON.stringify({...FIELDWORK_SAMPLE,command:'synthetic-not-executed'}));
    assert(editor.querySelector('.eng-issues').textContent.includes('Unexpected fields'),'Unexpected field accepted');
    await change(editor.querySelector('textarea'),JSON.stringify(FIELDWORK_SAMPLE));
  });
  await check('local synthetic file import validates without any upload',async () => {
    const input = editor.querySelector('input[type="file"]');
    const file = new File([JSON.stringify({...FIELDWORK_SAMPLE,targets:['linux']})],'synthetic-blueprint.json',{type:'application/json'});
    Object.defineProperty(input,'files',{configurable:true,value:[file]});
    input.dispatchEvent(new Event('change',{bubbles:true}));
    await until(() => {try{return spec().targets.length === 1;}catch{return false;}});
    delete input.files;
    const previous = wire();
    Object.defineProperty(input,'files',{configurable:true,value:[new File(['x'.repeat(65537)],'synthetic-large.json')]});
    input.dispatchEvent(new Event('change',{bubbles:true})); await pause(); delete input.files;
    assert(wire() === previous && editor.textContent.includes('no larger than 64 KiB'),'Oversize import did not preserve the design');
    await click(btn(editor,'Load fieldwork sample'));
  });
  await check('export creates normalized JSON blob without executing input',async () => {
    let exported;
    const intercept = event => {
      const anchor = event.target.closest?.('a[download="studio-blueprint.json"]');
      if (anchor) {event.preventDefault();exported = {name:anchor.download,content:fetch(anchor.href).then(r => r.text())};}
    };
    doc.addEventListener('click',intercept,true);
    try {
      await click(btn(editor,'Export JSON'));
      assert(exported?.name === 'studio-blueprint.json','Export download not prepared');
      const content = JSON.parse(await exported.content);
      assert(content.services[0].store === 'postgresql' && content.services.length === 6,'Wrong export payload');
    } finally {doc.removeEventListener('click',intercept,true);}
  });
  await check('visual map exposes every service as a named button',async () => {
    await click(btn(editor,'Map preview'));
    assert(editor.querySelectorAll('.eng-map-node').length === 6,'Map nodes missing');
    assert([...editor.querySelectorAll('.eng-map-node')].every(n => n.getAttribute('aria-label') && n.type === 'button'),'Map controls lack accessible names');
  });
  await check('keyboard arrows and Home/End navigate real service nodes',async () => {
    const first = editor.querySelector('.eng-map-node');
    first.focus();
    first.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true})); await pause();
    assert(doc.activeElement.getAttribute('aria-label').startsWith('observations,'),'Arrow navigation failed');
    doc.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true})); await pause();
    assert(doc.activeElement.getAttribute('aria-label').startsWith('reporting,'),'End navigation failed');
    doc.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true})); await pause();
    assert(doc.activeElement.getAttribute('aria-label').startsWith('identity,'),'Home navigation failed');
  });
  await check('text fallback selects the same service and event details',async () => {
    await click(editor.querySelector('.eng-text-map summary'));
    await click(btn(editor.querySelector('.eng-text-map'),'reporting'));
    assert(editor.querySelector('.eng-service-detail h4').textContent === 'reporting','Fallback selection not synchronized');
    assert(editor.querySelector('.eng-service-detail').textContent.includes('observation-recorded'),'Event topic absent from text details');
  });
  await check('connection motion can be paused',async () => {
    const pauseButton = btn(editor,'Pause connection motion');
    if (pauseButton) await click(pauseButton);
    assert(getComputedStyle(editor.querySelector('.eng-edge.is-highlighted')).animationName === 'none','Connection animation did not stop');
  });
  await check('build-wave preview is visibly planned, not execution',async () => {
    await click(btn(editor,'Preview build waves') || btn(editor,'Highlight next build wave'));
    assert(editor.querySelectorAll('.eng-map-node.is-wave').length > 0,'Wave preview did not highlight services');
    assert(editor.textContent.includes('not executed'),'Map lost design status');
    const pauseButton = btn(editor,'Pause wave preview'); if (pauseButton) await click(pauseButton);
  });
  await check('regular project panel has a clear unavailable archive state',async () => {
    const ordinary = doc.querySelector('#fixture-ordinary-panel');
    assert(ordinary.textContent.includes('No service blueprint is attached'),'Regular project explanation missing');
    assert(!ordinary.querySelector('a[download]') && !btn(ordinary,'Review starter request'),'Ordinary project can request a starter');
  });
  await check('starter request has a separately confirmed and cancellable step',async () => {
    await scenario('eligible'); await click(btn(panel(),'Review starter request'));
    assert(calls().length === 0,'Review step made an API call');
    assert(btn(panel(),'Confirm and prepare starter').disabled,'Explicit consent is not required');
    await click(panel().querySelector('.eng-confirm input'));
    assert(!btn(panel(),'Confirm and prepare starter').disabled,'Consent did not enable request');
    await click(btn(panel(),'Cancel'));
    assert(calls().length === 0 && !panel().querySelector('.eng-confirm'),'Cancel did not preserve no-op state');
  });
  await check('request uses exact API path, revision, digest and confirm body',async () => {
    await approve(); await until(() => calls().length === 1);
    const call = calls()[0];
    assert(call.path === 'projects/synthetic-blueprint/starter' && call.method === 'POST','Wrong relative API path/method');
    assert(JSON.stringify(call.body) === JSON.stringify({revision:3,digest:'678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503',confirm:true}),'Wrong starter request body');
    assert(/Preparing starter archive|Queued · waiting for a worker/.test(panel().textContent),'Queued/running status not shown honestly');
  });
  await check('ready receipt enables only the current authenticated download URL',async () => {
    await click(btn(panel(),'Refresh archive status'));
    const link = panel().querySelector('a.eng-download');
    assert(link && link.getAttribute('href') === '/api/projects/synthetic-blueprint/starter?revision=3&digest=678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503','Download is not bound to the current design');
    assert(panel().textContent.includes('8 KiB') && panel().textContent.includes('SHA-256'),'Archive receipt incomplete');
  });
  await check('stale starter suppresses obsolete download links',async () => {
    await scenario('stale');
    assert(!panel().querySelector('a.eng-download') && panel().textContent.includes('older design'),'Stale archive exposed');
  });
  await check('unapproved scope suppresses request and download',async () => {
    await scenario('unapproved');
    assert(!panel().querySelector('a.eng-download') && !btn(panel(),'Review starter request'),'Unapproved scope exposes starter');
  });
  await check('failed archive retry needs a new separate confirmation',async () => {
    await scenario('failed'); await click(btn(panel(),'Review starter retry'));
    assert(calls().length === 0 && btn(panel(),'Confirm and prepare starter').disabled,'Retry bypassed confirmation');
    await click(btn(panel(),'Cancel'));
  });
  await check('409 request error is recoverable without an automatic retry',async () => {
    await scenario('request-error'); await approve();
    assert(panel().textContent.includes('design changed') && !panel().querySelector('a.eng-download'),'Conflict state not shown');
    await pause(100); assert(calls().length === 1,'Request retried automatically');
  });
  await check('changing revision invalidates pending confirmation',async () => {
    await scenario('eligible'); await click(btn(panel(),'Review starter request'));
    await click(panel().querySelector('.eng-confirm input'));
    await click(doc.querySelector('#fixture-revision'));
    assert(!panel().querySelector('.eng-confirm'),'Old revision confirmation survived');
    assert(!panel().querySelector('a.eng-download'),'Obsolete revision download survived');
  });
  await check('already-ready response renders an exact current receipt',async () => {
    await scenario('already-ready'); await approve();
    assert(panel().querySelector('a.eng-download'),'Existing archive did not become downloadable');
  });
  await check('maximum design renders 40 selectable services and 100 event routes',async () => {
    await click(btn(editor,'JSON'));
    const services=Array.from({length:40},(_,index)=>({id:'svc-'+index,stack:'go',dependsOn:index?['svc-'+(index-1)]:[],store:'none',protocol:'http'}));
    const events=Array.from({length:100},(_,index)=>({from:'svc-'+(index%40),to:'svc-'+((index+1)%40),topic:'topic-'+index}));
    await change(editor.querySelector('textarea'),JSON.stringify({schema:'studio.project/v1',targets:['linux'],services,events}));
    await click(btn(editor,'Map preview'));
    assert(editor.querySelectorAll('.eng-map-node').length===40 && editor.querySelectorAll('.eng-edge.is-event').length===100,'Large map dropped services or event routes');
    const first=editor.querySelector('.eng-map-node');first.focus();first.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));await pause();
    assert(doc.activeElement.getAttribute('aria-label').startsWith('svc-39,') && editor.querySelector('.eng-map-scroll').scrollLeft>0,'Large map keyboard navigation failed');
    await click(btn(editor,'Load fieldwork sample'));await click(btn(editor,'Map preview'));
  });
  await check('capability directory has a useful fallback on fetch failure',async () => {
    const failure=new URLSearchParams(location.search).has('catalog-failure');
    await until(()=>editor.querySelector('.eng-footer').textContent.includes(failure?'Built-in directory':'Capability directory'));
  });
  await check('disabled editor returns an empty ordinary-project field without losing the draft',async () => {
    const previous = wire();
    await click(doc.querySelector('.fixture-tools input[type="checkbox"]'));
    assert(wire() === '' && editor.querySelector('.eng-enable input').disabled,'Disabled editor leaked a blueprint');
    await click(doc.querySelector('.fixture-tools input[type="checkbox"]'));
    assert(wire() === previous,'Disabled context destroyed the recoverable draft');
  });
  await check('wide map stays inside its own scroll region at the current viewport',async () => {
    assert(doc.documentElement.scrollWidth <= innerWidth+1,'The page overflows horizontally');
    const map = panel().querySelector('.eng-map-scroll');
    assert(map.scrollWidth >= map.clientWidth && getComputedStyle(map).overflowX === 'auto','Map is not independently scrollable');
  });
  const exposedButtons = [...doc.querySelectorAll('.engineering button,.engineering input:not([type="hidden"]),.engineering select')].filter(el => {
    const rect = el.getBoundingClientRect(); return rect.width && rect.height;
  });
  const shortTargets = exposedButtons.filter(el => el.type !== 'checkbox' && el.getBoundingClientRect().height < 43.5).map(el => el.textContent.trim().slice(0,40));
  return {
    ok:results.every(result => result.ok),
    passed:results.filter(result => result.ok).length,total:results.length,
    durationMs:Math.round(performance.now()-start),
    viewport:{width:innerWidth,height:innerHeight,documentWidth:doc.documentElement.scrollWidth},
    accessibility:{nestedForms:form.querySelectorAll('form').length,visibleControls:exposedButtons.length,shortTargets},
    reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
    results,
  };
}
