import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {
  analyzeBlueprint, cleanCatalog, digestBlueprint, emptyBlueprint, FIELDWORK_SAMPLE,
  IDENTIFIER, isBuilderShape, mapLayout, MAX_BYTES, removeService, renameService, STACKS, TARGETS,
} from './engineering/blueprint.mjs';
import './engineering.css';

const pretty = value => JSON.stringify(value, null, 2);
const fallbackCatalog = {stacks:STACKS.map(([id,name]) => ({id,name})),targets:TARGETS.map(([id,name]) => ({id,name}))};
const eligibleStages = new Set(['awaiting_harness','handoff_review']);
const hashPattern = /^[a-f0-9]{64}$/;
const button = (children, {key, ...props} = {}) => <button key={key} type="button" {...props}>{children}</button>;
const labelFor = (rows,id) => rows.find(row => row.id === id)?.name || id;
const protocolLabel = value => ({http:'HTTP',grpc:'gRPC',worker:'Worker'})[value] || value;

function useCatalog() {
  const [catalog,setCatalog] = useState(fallbackCatalog);
  const [source,setSource] = useState('Loading capability directory…');
  useEffect(() => {
    if (typeof __STUDIO_OFFLINE_CATALOG__ !== 'undefined') {
      const reference = cleanCatalog(__STUDIO_OFFLINE_CATALOG__);
      if (reference) { setCatalog(reference); setSource('Offline directory · planning coverage'); }
      return;
    }
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    fetch('/engineering-catalog.json', {signal:controller.signal,credentials:'same-origin'})
      .then(response => { if (!response.ok) throw Error(); return response.json(); })
      .then(data => { const clean = cleanCatalog(data); if (!clean) throw Error(); if (alive) { setCatalog(clean); setSource('Capability directory · planning coverage'); } })
      .catch(() => { if (alive) setSource('Built-in directory · planning coverage'); })
      .finally(() => clearTimeout(timer));
    return () => { alive = false; clearTimeout(timer); controller.abort(); };
  }, []);
  return {catalog,source};
}

function useReducedMotion() {
  const [reduced,setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(query.matches);
    query.addEventListener('change',change); return () => query.removeEventListener('change',change);
  }, []);
  return reduced;
}

function Icon({name}) {
  const paths = {
    plus:<path d="M12 5v14M5 12h14"/>,
    arrow:<path d="M4 12h16m-6-6 6 6-6 6"/>,
    download:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
    map:<><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M6 9v9h9M9 6h9v9"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.map}</svg>;
}

function Field({label,id,error,children}) {
  return <div className="eng-field"><label htmlFor={id}>{label}</label>{children}{error && <span className="eng-field-error" id={id + '-error'}>{error}</span>}</div>;
}

function downloadSpec(spec) {
  const url = URL.createObjectURL(new Blob([pretty(spec) + '\n'], {type:'application/json'}));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = 'studio-blueprint.json'; document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

/** Mount inside the existing project form. Its only submitted field is blueprint. */
export function BlueprintEditor({disabled = false, initialSpec = null, onChange}) {
  const uid = useId().replaceAll(':','');
  const root = useRef(null), issuesRef = useRef(null), changeRef = useRef(onChange);
  changeRef.current = onChange;
  const [enabled,setEnabled] = useState(Boolean(initialSpec));
  const [value,setValue] = useState(() => pretty(initialSpec || emptyBlueprint()));
  const [view,setView] = useState('builder');
  const [customTarget,setCustomTarget] = useState('');
  const [actionError,setActionError] = useState('');
  const [notice,setNotice] = useState('');
  const [eventDraft,setEventDraft] = useState({from:'',to:'',topic:''});
  const [fingerprint,setFingerprint] = useState('');
  const analysis = useMemo(() => analyzeBlueprint(value), [value]);
  const input = analysis.input;
  const builderAvailable = isBuilderShape(input);
  const active = enabled && !disabled;
  const wire = active ? (analysis.spec ? JSON.stringify(analysis.spec) : value) : '';
  const {catalog,source} = useCatalog();
  const errorFor = path => analysis.issues.find(issue => issue.path === path)?.message;
  const attrs = (id,path) => ({id,'aria-invalid':Boolean(errorFor(path)),'aria-describedby':errorFor(path) ? id + '-error' : undefined});
  const update = next => { setValue(pretty(next)); setActionError(''); setNotice(''); };
  const patchService = (index,patch) => update({...input,services:input.services.map((service,i) => i === index ? {...service,...patch} : service)});
  useEffect(() => { changeRef.current?.(wire,{enabled:active,valid:!active || Boolean(analysis.spec),spec:active ? analysis.spec : null}); }, [wire,active,analysis.spec]);
  useEffect(() => {
    let current = true; setFingerprint('');
    if (analysis.spec && globalThis.crypto?.subtle) digestBlueprint(analysis.spec).then(hash => { if (current) setFingerprint(hash); }).catch(() => {});
    return () => { current = false; };
  }, [analysis.spec]);
  useEffect(() => {
    const form = root.current?.closest('form');
    if (!form) return undefined;
    const guard = event => {
      if (active && !analysis.spec) {
        event.preventDefault(); event.stopImmediatePropagation();
        issuesRef.current?.focus();
      }
    };
    const reset = () => { setEnabled(false); setValue(pretty(emptyBlueprint())); setActionError(''); setNotice(''); setView('builder'); };
    form.addEventListener('submit',guard,true); form.addEventListener('reset',reset);
    return () => { form.removeEventListener('submit',guard,true); form.removeEventListener('reset',reset); };
  }, [active,analysis.spec]);
  const addService = () => {
    let index = 1;
    while (input.services.some(service => service.id === 'service-' + index)) index++;
    update({...input,services:[...input.services,{id:'service-' + index,stack:'node',dependsOn:[],store:'none',protocol:'http'}]});
    setNotice('Service added. Give it a descriptive ID.');
  };
  const addTarget = () => {
    if (!IDENTIFIER.test(customTarget)) { setActionError('Use a lowercase target identifier, starting with a letter, with at most 40 characters.'); return; }
    if (input.targets.includes(customTarget)) { setActionError('That target is already selected.'); return; }
    if (input.targets.length >= 12) { setActionError('A blueprint can have up to 12 targets.'); return; }
    update({...input,targets:[...input.targets,customTarget]}); setCustomTarget('');
  };
  const addEvent = () => {
    if (!eventDraft.from || !eventDraft.to || eventDraft.from === eventDraft.to) { setActionError('Choose two different services for the event connection.'); return; }
    if (!IDENTIFIER.test(eventDraft.topic)) { setActionError('Give the event topic a lowercase identifier with at most 40 characters.'); return; }
    if ((input.events || []).some(event => event.from === eventDraft.from && event.to === eventDraft.to && event.topic === eventDraft.topic)) { setActionError('This event connection already exists.'); return; }
    update({...input,events:[...(input.events || []),{...eventDraft}]}); setEventDraft({...eventDraft,topic:''});
    setNotice('Event connection added. It does not change startup order.');
  };
  const importFile = async event => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) { setActionError('Choose a JSON file no larger than 64 KiB. Your current design is unchanged.'); return; }
    try {
      const text = await file.text();
      if (new TextEncoder().encode(text).length > MAX_BYTES) throw Error('size');
      setValue(text); setView('json'); setActionError(''); setNotice('File loaded locally. Review validation before using this design.');
    } catch { setActionError('The file could not be read. Your current design is unchanged.'); }
  };
  return <section ref={root} className="engineering eng-editor" aria-labelledby={uid + '-title'}>
    <input type="hidden" name="blueprint" value={wire}/>
    <div className="eng-heading"><div><span className="eng-kicker">Optional architecture</span><h3 id={uid + '-title'}>Give your services a blueprint.</h3><p>Choose stacks, name the connections, and plan the targets before implementation.</p></div><span className="eng-badge">Design first</span></div>
    <label className="eng-enable"><input type="checkbox" checked={active} disabled={disabled} onChange={event => setEnabled(event.target.checked)} aria-describedby={uid + '-optional'}/><span><strong>Add a service blueprint</strong><span id={uid + '-optional'}>{disabled ? 'Blueprint editing is unavailable in this context. The ordinary project flow remains available.' : 'Optional. Your brief and source attachment keep their existing workflow.'}</span></span></label>
    {!active ? <div className="eng-empty"><Icon name="map"/><div><strong>Regular project</strong><p>No blueprint will be attached. Enable this only when you want to describe services and their connections.</p></div></div> : <fieldset className="eng-workbench" disabled={disabled}>
      <legend className="eng-sr">Service blueprint editor</legend>
      <div className="eng-toolbar"><div className="eng-view-buttons" role="group" aria-label="Blueprint views">{[['builder','Service builder'],['json','JSON'],['map','Map preview']].map(([key,label]) => button(label,{key,'aria-pressed':view === key,disabled:key === 'map' && !analysis.spec,onClick:() => setView(key)}))}</div><div className="eng-file-actions">
        {button('Load fieldwork sample',{onClick:() => { update(FIELDWORK_SAMPLE); setView('builder'); setNotice('Synthetic fieldwork sample loaded. This is a design, not a tested application.'); }})}
        <label className="eng-file-label"><input type="file" accept=".json,application/json" aria-label="Import blueprint JSON" onChange={importFile}/><span>Import JSON</span></label>
        {button(<><Icon name="download"/>Export JSON</>,{disabled:!analysis.spec,onClick:() => { downloadSpec(analysis.spec); setNotice('Normalized design exported locally.'); }})}
      </div></div>
      <div className={'eng-validation ' + (analysis.spec ? 'is-valid' : 'has-errors')} role="status">{analysis.spec ? <><span aria-hidden="true">✓</span> Design is valid · {analysis.spec.services.length} services · {analysis.spec.targets.length} targets · {analysis.waves.length} planned build waves</> : <><span aria-hidden="true">!</span> {analysis.issues.length} {analysis.issues.length === 1 ? 'issue' : 'issues'} to resolve. Your edits are preserved.</>}</div>
      {analysis.issues.length > 0 && <div className="eng-issues" ref={issuesRef} tabIndex={-1} aria-label="Blueprint validation issues"><strong>Fix the design before creating this project</strong><ul>{analysis.issues.map((issue,index) => <li key={index}><code>{issue.path || 'blueprint'}</code> — {issue.message}</li>)}</ul></div>}
      {actionError && <p className="eng-field-error" role="alert">{actionError}</p>}
      {notice && <p className="eng-notice" role="status">{notice}</p>}
      {view === 'json' || (view === 'builder' && !builderAvailable) ? <div className="eng-json-editor">
        {!builderAvailable && <p>The service builder needs valid collection shapes. Correct the JSON here; then return to Service builder.</p>}
        <label htmlFor={uid + '-json'}>Blueprint JSON · maximum 64 KiB</label><textarea id={uid + '-json'} className="eng-json" spellCheck="false" value={value} onChange={event => { setValue(event.target.value); setNotice(''); setActionError(''); }} aria-invalid={!analysis.spec} aria-describedby={uid + '-json-help'}/>
        <p id={uid + '-json-help'}>Identifiers only. Commands, endpoints, packages, files and secrets are not accepted. Invalid text stays editable and is never silently replaced with an older design.</p>
      </div> : view === 'map' && analysis.spec ? <><ServiceMap spec={analysis.spec} waves={analysis.waves} catalog={catalog}/><ReviewNotes warnings={analysis.warnings} checks={analysis.checks}/></> : builderAvailable && <>
        <fieldset className="eng-targets"><legend>01 / Requested operating systems &amp; runtimes</legend><p>Targets apply to the whole project. Each combination still needs implementation and testing.</p><div className="eng-target-grid">{catalog.targets.map(target => <label key={target.id} className={input.targets.includes(target.id) ? 'is-selected' : ''}><input type="checkbox" checked={input.targets.includes(target.id)} onChange={event => update({...input,targets:event.target.checked ? [...input.targets,target.id] : input.targets.filter(id => id !== target.id)})}/>{target.name}</label>)}</div>
        {input.targets.filter(id => !catalog.targets.some(target => target.id === id)).map((id,index) => <div className="eng-custom-target" key={id + index}><span>{id} <span className="eng-badge">Custom implementation</span></span>{button('Remove',{onClick:() => update({...input,targets:input.targets.filter(target => target !== id)}),'aria-label':'Remove custom target ' + id})}</div>)}
        <div className="eng-inline"><label htmlFor={uid + '-target'}>Custom target<input id={uid + '-target'} value={customTarget} placeholder="e.g. freebsd" maxLength={40} onChange={event => setCustomTarget(event.target.value)}/></label>{button('Add target',{onClick:addTarget,disabled:input.targets.length >= 12})}</div></fieldset>
        <div className="eng-subheading"><h4>02 / Services</h4><span>{input.services.length} / 40</span></div>
        <div className="eng-service-builder">{input.services.map((service,index) => {
          const prefix = uid + '-service-' + index;
          const base = 'services.' + index;
          const other = input.services.filter((_,i) => i !== index);
          const missing = (service.dependsOn || []).filter(id => !other.some(s => s.id === id));
          const customStack = !catalog.stacks.some(stack => stack.id === service.stack);
          return <article className="eng-service-card" key={index} aria-label={'Service ' + (index + 1)}>
            <div className="eng-subheading"><span className="eng-kicker">Service {String(index + 1).padStart(2,'0')}</span>{button('Remove service',{className:'eng-remove',onClick:() => update(removeService(input,index)),'aria-label':'Remove service ' + (service.id || index + 1)})}</div>
            <div className="eng-fields">
              <Field id={prefix + '-id'} label="Service ID" error={errorFor(base + '.id')}><input {...attrs(prefix + '-id',base + '.id')} value={service.id || ''} maxLength={40} placeholder="e.g. identity" onChange={event => update(renameService(input,index,event.target.value))}/></Field>
              <Field id={prefix + '-stack'} label="Programming stack" error={!customStack && errorFor(base + '.stack')}><select {...attrs(prefix + '-stack',base + '.stack')} value={customStack ? '__custom' : service.stack} onChange={event => patchService(index,{stack:event.target.value === '__custom' ? '' : event.target.value})}>{catalog.stacks.map(stack => <option value={stack.id} key={stack.id}>{stack.name}</option>)}<option value="__custom">Custom stack…</option></select></Field>
              {customStack && <Field id={prefix + '-custom-stack'} label="Custom stack ID" error={errorFor(base + '.stack')}><input {...attrs(prefix + '-custom-stack',base + '.stack')} value={service.stack || ''} maxLength={40} placeholder="e.g. elixir" onChange={event => patchService(index,{stack:event.target.value})}/></Field>}
              <Field id={prefix + '-protocol'} label="Interface" error={errorFor(base + '.protocol')}><select {...attrs(prefix + '-protocol',base + '.protocol')} value={service.protocol || 'http'} onChange={event => patchService(index,{protocol:event.target.value})}><option value="http">HTTP</option><option value="grpc">gRPC</option><option value="worker">Worker</option></select></Field>
              <Field id={prefix + '-store'} label="Store identifier" error={errorFor(base + '.store')}><input {...attrs(prefix + '-store',base + '.store')} value={service.store ?? 'none'} maxLength={40} list={uid + '-stores'} onChange={event => patchService(index,{store:event.target.value})}/></Field>
            </div>
            <fieldset className="eng-dependencies"><legend>Starts after</legend>{other.length || missing.length ? <div className="eng-dependency-options">{other.map((dependency,depIndex) => <label key={'peer-' + depIndex}><input type="checkbox" checked={(service.dependsOn || []).includes(dependency.id)} onChange={event => patchService(index,{dependsOn:event.target.checked ? [...(service.dependsOn || []),dependency.id] : (service.dependsOn || []).filter(id => id !== dependency.id)})} aria-label={'Dependency ' + (dependency.id || 'unnamed service') + ' for ' + (service.id || 'service ' + (index + 1))}/>{dependency.id || 'Unnamed service'}</label>)}{missing.map((id,n) => <label key={'missing-' + n}><input type="checkbox" checked onChange={() => patchService(index,{dependsOn:(service.dependsOn || []).filter(dep => dep !== id)})}/>{id || 'Empty ID'} (invalid; remove)</label>)}</div> : <p>Add another service to connect startup dependencies.</p>}{errorFor(base + '.dependsOn') && <p className="eng-field-error">{errorFor(base + '.dependsOn')}</p>}</fieldset>
          </article>;
        })}</div>
        <datalist id={uid + '-stores'}>{['none','postgresql','mysql','sqlite','mongodb','redis','object-storage'].map(id => <option value={id} key={id}/>)}</datalist>
        {button(<><Icon name="plus"/>Add service</>,{className:'eng-add-service',onClick:addService,disabled:input.services.length >= 40})}
        <fieldset className="eng-event-builder"><legend>03 / Event connections</legend><p>Asynchronous messages are separate from startup dependencies. Event loops need a human review.</p><div className="eng-event-fields">{['from','to'].map(key => <Field key={key} id={uid + '-event-' + key} label={key === 'from' ? 'Producer' : 'Consumer'}><select id={uid + '-event-' + key} value={eventDraft[key]} onChange={event => setEventDraft({...eventDraft,[key]:event.target.value})}><option value="">Choose service</option>{input.services.map((service,index) => <option key={index} value={service.id}>{service.id || 'Unnamed service'}</option>)}</select></Field>)}<Field id={uid + '-event-topic'} label="Topic identifier"><input id={uid + '-event-topic'} value={eventDraft.topic} placeholder="e.g. report-requested" maxLength={40} onChange={event => setEventDraft({...eventDraft,topic:event.target.value})}/></Field>{button('Connect event',{onClick:addEvent,disabled:(input.events || []).length >= 100 || input.services.length < 2})}</div>
        <ul className="eng-event-list">{(input.events || []).map((event,index) => <li key={index}><span><strong>{event.from}</strong> <span aria-hidden="true">→</span><span className="eng-sr"> sends to </span> <strong>{event.to}</strong><code>{event.topic}</code></span>{button('Remove',{onClick:() => update({...input,events:input.events.filter((_,i) => i !== index)}),'aria-label':'Remove event ' + event.topic + ' from ' + event.from + ' to ' + event.to})}</li>)}</ul>{!(input.events || []).length && <p className="eng-muted">No event connections yet.</p>}</fieldset>
      </>}
      <div className="eng-footer"><span>{source}</span>{fingerprint && <span title={fingerprint}>Design fingerprint <code>{fingerprint.slice(0,12)}</code></span>}</div>
    </fieldset>}
  </section>;
}

function ServiceMap({spec,waves,catalog}) {
  const uid = useId().replaceAll(':','');
  const reduced = useReducedMotion();
  const [selected,setSelected] = useState(spec.services[0]?.id);
  const [wave,setWave] = useState(-1);
  const [playing,setPlaying] = useState(false);
  const [motion,setMotion] = useState(true);
  const [allEdges,setAllEdges] = useState(false);
  const nodeRefs = useRef(new Map());
  const layout = useMemo(() => mapLayout(spec,waves),[spec,waves]);
  const service = spec.services.find(s => s.id === selected) || spec.services[0];
  const selectedId = service?.id;
  useEffect(() => { if (!spec.services.some(s => s.id === selected)) setSelected(spec.services[0]?.id); }, [spec,selected]);
  useEffect(() => {
    if (!playing || reduced) return undefined;
    const tick = () => { if (!document.hidden) setWave(current => (current + 1) % waves.length); };
    tick(); const timer = setInterval(tick,2200); return () => clearInterval(timer);
  }, [playing,reduced,waves.length]);
  useEffect(() => { if (reduced) setPlaying(false); }, [reduced]);
  const select = (id,focus=false) => {
    setSelected(id);
    if (focus) { const node = nodeRefs.current.get(id); node?.focus({preventScroll:true}); node?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'}); }
  };
  const keyNavigation = (event,index) => {
    const delta = {ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[event.key];
    if (delta || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? spec.services.length - 1 : (index + delta + spec.services.length) % spec.services.length;
      select(spec.services[next].id,true);
    }
  };
  const edges = [
    ...spec.services.flatMap(s => s.dependsOn.map(id => ({from:id,to:s.id,kind:'startup',topic:''}))),
    ...spec.events.map(e => ({...e,kind:'event'})),
  ];
  return <div className={'eng-service-map' + ((!motion || reduced) ? ' is-still' : '')}>
    <div className="eng-map-heading"><div><span className="eng-kicker">Architecture preview</span><h4>Connected by design.</h4><p>Build prerequisites flow left to right. Event arrows show message direction.</p></div><span className="eng-badge">Design · not executed</span></div>
    <div className="eng-target-badges" aria-label="Requested project targets">{spec.targets.map(id => <span className="eng-badge" key={id}>Requested {labelFor(catalog.targets,id)}</span>)}</div>
    <div className="eng-map-controls">{button(playing ? 'Pause wave preview' : reduced ? 'Highlight next build wave' : 'Preview build waves',{onClick:() => reduced ? setWave(current => (current + 1) % waves.length) : setPlaying(!playing),'aria-pressed':playing})}{button(motion && !reduced ? 'Pause connection motion' : 'Enable connection motion',{onClick:() => setMotion(!motion),disabled:reduced,'aria-pressed':motion && !reduced})}<label><input type="checkbox" checked={allEdges} onChange={event => setAllEdges(event.target.checked)}/>Show all connections</label></div>
    <div className="eng-wave-buttons" role="group" aria-label="Planned build waves">{waves.map((ids,index) => button('Wave ' + (index + 1) + ' · ' + ids.length,{key:index,'aria-pressed':wave === index,onClick:() => { setPlaying(false); setWave(wave === index ? -1 : index); }}))}</div>
    <div className="eng-map-scroll" tabIndex={0} role="region" aria-label="Scrollable service dependency map" aria-describedby={uid + '-instructions'}>
      <div className="eng-map-canvas" style={{width:layout.width,height:layout.height}}>
        <svg className="eng-edge-layer" width={layout.width} height={layout.height} viewBox={'0 0 ' + layout.width + ' ' + layout.height} aria-hidden="true">
          <defs><marker id={uid + '-startup-arrow'} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="currentColor"/></marker><marker id={uid + '-event-arrow'} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="currentColor"/></marker></defs>
          {edges.map((edge,index) => {
            const a = layout.coordinates.get(edge.from), b = layout.coordinates.get(edge.to);
            if (!a || !b) return null;
            const forward = b.column > a.column;
            const sx = a.x + (forward ? layout.cardWidth : layout.cardWidth / 2), sy = a.y + (forward ? layout.cardHeight / 2 : 0);
            const ex = b.x + (forward ? 0 : layout.cardWidth / 2), ey = b.y + (forward ? layout.cardHeight / 2 : 0);
            const routeY = Math.max(35,Math.min(a.y,b.y) - 22 - (index % 3) * 8);
            const d = forward ? 'M' + sx + ',' + sy + ' C' + (sx+28) + ',' + sy + ' ' + (ex-28) + ',' + ey + ' ' + ex + ',' + ey
              : 'M' + sx + ',' + sy + ' C' + sx + ',' + routeY + ' ' + ex + ',' + routeY + ' ' + ex + ',' + ey;
            const focused = edge.from === selectedId || edge.to === selectedId;
            return <path key={edge.kind + index} d={d} className={'eng-edge is-' + edge.kind + (focused || allEdges ? ' is-highlighted' : '')} markerEnd={'url(#' + uid + '-' + edge.kind + '-arrow)'}><title>{edge.from + ' → ' + edge.to + (edge.topic ? ': ' + edge.topic : ': startup prerequisite')}</title></path>;
          })}
        </svg>
        {waves.map((_,index) => <span key={index} className="eng-wave-label" style={{left:32 + index * 260}}>BUILD WAVE {String(index + 1).padStart(2,'0')}</span>)}
        {spec.services.map((s,index) => {
          const position = layout.coordinates.get(s.id);
          return button(<><span className="eng-node-top"><span className="eng-node-number">{String(index + 1).padStart(2,'0')}</span><span className="eng-node-protocol">{protocolLabel(s.protocol)}</span></span><strong>{s.id}</strong><span className="eng-node-bottom"><span>{labelFor(catalog.stacks,s.stack)}</span><span>Design</span></span></>,{key:s.id,ref:element => { if (element) nodeRefs.current.set(s.id,element); else nodeRefs.current.delete(s.id); },className:'eng-map-node' + (s.id === selectedId ? ' is-selected' : '') + (position.column === wave ? ' is-wave' : ''),style:{left:position.x,top:position.y,width:layout.cardWidth,height:layout.cardHeight},tabIndex:s.id === selectedId ? 0 : -1,'aria-pressed':s.id === selectedId,'aria-label':s.id + ', ' + labelFor(catalog.stacks,s.stack) + ', planned build wave ' + (position.column+1) + '. Show service details.',onClick:() => select(s.id),onKeyDown:event => keyNavigation(event,index)});
        })}
      </div>
    </div>
    <div className="eng-map-legend" id={uid + '-instructions'}><span><i className="eng-line"/>Startup prerequisite → dependent</span><span><i className="eng-line is-event"/>Event producer → consumer</span><span>Scroll to explore. Arrow keys move between services; Home/End jump.</span></div>
    {service && <section className="eng-service-detail" aria-label="Selected service details"><div className="eng-subheading"><div><span className="eng-kicker">Selected service</span><h4>{service.id}</h4></div><span className="eng-badge">{labelFor(catalog.stacks,service.stack)} · {protocolLabel(service.protocol)}</span></div><dl><div><dt>Store</dt><dd>{service.store === 'none' ? 'No store specified' : service.store}</dd></div><div><dt>Starts after</dt><dd>{service.dependsOn.length ? service.dependsOn.join(', ') : 'No startup prerequisites'}</dd></div><div><dt>Used by</dt><dd>{spec.services.filter(s => s.dependsOn.includes(service.id)).map(s => s.id).join(', ') || 'No dependent services'}</dd></div></dl><div className="eng-service-events"><strong>Event connections</strong>{spec.events.filter(e => e.from === service.id || e.to === service.id).length ? <ul>{spec.events.filter(e => e.from === service.id || e.to === service.id).map((e,index) => <li key={index}>{e.from} → {e.to} <code>{e.topic}</code></li>)}</ul> : <p>No events for this service.</p>}</div><p className="eng-muted">Requested targets are project-wide design intent. Runnable and tested combinations require implementation and test receipts.</p></section>}
    <details className="eng-text-map"><summary>Text service directory &amp; connections ({spec.services.length})</summary><p>Equivalent navigation and connection details without relying on the visual map.</p><ul>{spec.services.map(s => <li key={s.id}>{button(s.id,{'aria-pressed':selectedId === s.id,onClick:() => select(s.id)})}<span>{labelFor(catalog.stacks,s.stack)} · {protocolLabel(s.protocol)} · starts after {s.dependsOn.join(', ') || 'none'} · store {s.store}</span>{spec.events.filter(e => e.from === s.id).map((e,index) => <span key={index}>Event to {e.to}: <code>{e.topic}</code></span>)}</li>)}</ul></details>
  </div>;
}

function StarterArchive({project,blueprint,api,refresh}) {
  const meta = project.meta || {}, revision = meta.revision, digest = blueprint.digest;
  const key = String(project.id) + ':' + revision + ':' + digest;
  const latestKey = useRef(key); latestKey.current = key;
  const pendingRef = useRef(false), confirmButton = useRef(null), requestButton = useRef(null), statusButton = useRef(null);
  const [confirmKey,setConfirmKey] = useState('');
  const [accepted,setAccepted] = useState(false);
  const [busy,setBusy] = useState(false);
  const [refreshing,setRefreshing] = useState(false);
  const [error,setError] = useState('');
  const [localStatus,setLocalStatus] = useState(null);
  const starter = meta.starter;
  const matching = starter?.revision === revision && starter?.digest === digest;
  const eligible = eligibleStages.has(project.stage) && Number.isInteger(revision) && revision > 0 && hashPattern.test(digest || '') && project.id !== undefined && project.id !== null;
  const status = localStatus?.key === key ? localStatus.status : matching ? starter.status : null;
  const ready = eligible && status === 'ready' && matching && hashPattern.test(starter.sha256 || '') && Number.isInteger(starter.bytes) && starter.bytes > 0;
  useEffect(() => { setConfirmKey(''); setAccepted(false); setError(''); setLocalStatus(null); setBusy(false); pendingRef.current = false; }, [key,project.stage]);
  useEffect(() => { setLocalStatus(null); }, [starter]);
  useEffect(() => { if (confirmKey) confirmButton.current?.focus(); }, [confirmKey]);
  const refreshStatus = async () => {
    if (refreshing) return;
    setRefreshing(true); setError('');
    try { if (typeof refresh !== 'function') throw Error(); await refresh(); }
    catch { if (latestKey.current === key) setError('Status could not be refreshed. Try again without starting a second request.'); }
    finally { if (latestKey.current === key) setRefreshing(false); }
  };
  const request = async () => {
    if (!eligible || !accepted || confirmKey !== key || pendingRef.current || typeof api !== 'function') return;
    const requestedKey = key; pendingRef.current = true; setBusy(true); setError('');
    try {
      const result = await api('projects/' + encodeURIComponent(project.id) + '/starter','POST',{revision,digest,confirm:true});
      if (latestKey.current !== requestedKey) return;
      if (!result || !['queued','ready'].includes(result.status)) throw Error('response');
      setLocalStatus({key:requestedKey,status:result.status});
      setConfirmKey(''); setAccepted(false);
      try { if (typeof refresh === 'function') await refresh(); }
      catch { if (latestKey.current === requestedKey) setError('Request accepted. Refresh failed; check status before retrying.'); }
    } catch (failure) {
      if (latestKey.current === requestedKey) setError(failure?.status === 409 || failure?.code === 409
        ? 'The design changed or is no longer approved. Refresh this project before requesting an archive.'
        : 'The starter request could not be confirmed. Refresh status, then confirm a retry if needed.');
    } finally {
      if (latestKey.current === requestedKey) { pendingRef.current = false; setBusy(false); (requestButton.current || statusButton.current)?.focus(); }
    }
  };
  const statusText = {queued:'Queued · waiting for a worker',running:'Preparing starter archive',ready:'Archive is ready',failed:'Archive preparation failed'};
  return <section className="eng-starter" aria-label="Starter source archive"><div className="eng-subheading"><div><span className="eng-kicker">Separate approval</span><h4>Take the design into code.</h4></div><span className="eng-badge">Starter source</span></div><p>This prepares a private ZIP from this exact design. It does not run source, install packages, deploy services, or certify OS support.</p>
    {!eligible ? <p className="eng-disabled-note">Approve the current scope before requesting a starter. Eligible stages are awaiting harness or handoff review.</p> : <>
      {starter && !matching && <p className="eng-disabled-note">The previous starter belongs to an older design. Its download is unavailable.</p>}
      {status && <p className={'eng-starter-status is-' + status} role="status"><span aria-hidden="true">{status === 'ready' ? '✓' : status === 'failed' ? '!' : '◌'}</span>{statusText[status] || 'Checking archive status'}</p>}
      {status === 'ready' && !ready && <p className="eng-disabled-note">Waiting for a complete, current archive receipt before offering a download.</p>}
      {ready && <div className="eng-archive-receipt"><a className="eng-download" href={'/api/projects/' + encodeURIComponent(project.id) + '/starter?revision=' + revision + '&digest=' + digest} download><Icon name="download"/>Download starter ZIP</a><span>{new Intl.NumberFormat('en',{maximumFractionDigits:1}).format(starter.bytes / 1024)} KiB · revision {revision}</span><code title={starter.sha256}>SHA-256 {starter.sha256.slice(0,16)}…</code><p>Check the archive manifest for starter vs design-only services. Runtime support needs separate test receipts.</p></div>}
      {['queued','running'].includes(status) && <p className="eng-muted">Preparation is asynchronous. Project updates will show its result; you can refresh status.</p>}
      <div className="eng-inline">{!ready && !['queued','running'].includes(status) && button(status === 'failed' ? 'Review starter retry' : 'Review starter request',{ref:requestButton,onClick:() => { setConfirmKey(key); setAccepted(false); setError(''); },disabled:busy || typeof api !== 'function'})}{button(refreshing ? 'Refreshing…' : 'Refresh archive status',{onClick:refreshStatus,disabled:refreshing || busy || typeof refresh !== 'function'})}</div>
      {confirmKey === key && <div className="eng-confirm" role="group" aria-label="Confirm starter preparation"><strong>Prepare revision {revision}?</strong><p>Design fingerprint <code>{digest.slice(0,16)}</code>. This approval only covers deterministic starter preparation; release approval stays separate.</p><label><input ref={confirmButton} type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} disabled={busy}/>I approve preparing a starter archive for this revision.</label><div className="eng-inline">{button(busy ? 'Requesting…' : 'Confirm and prepare starter',{className:'eng-primary',disabled:!accepted || busy,onClick:request})}{button('Cancel',{disabled:busy,onClick:() => { setConfirmKey(''); setAccepted(false); requestButton.current?.focus(); }})}</div></div>}
    </>}
    {error && <p className="eng-field-error" role="alert">{error}</p>}
  </section>;
}

function ReviewNotes({warnings,checks}) {
  return <><details className="eng-decisions" open><summary>Decision warnings <span className="eng-count">{warnings.length}</span></summary>{warnings.length ? <ul>{warnings.map((warning,index) => <li key={index}>{warning}</li>)}</ul> : <p>No additional decisions were supplied. This does not certify implementation or compatibility.</p>}</details>
    <details className="eng-checks"><summary>Evidence checklist <span className="eng-count">{checks.length}</span><span className="eng-badge">Not execution results</span></summary><p>These are review tasks. No check is marked passed without a separate test receipt.</p><ul>{checks.map((check,index) => <li key={check.id + index}><span className="eng-check-icon" aria-hidden="true">○</span><div><strong>{check.title}</strong><p>{check.detail}</p><span className="eng-badge">{check.service || 'Project-wide'} · evidence required</span></div></li>)}</ul></details></>;
}

/** Mount in a project detail view: <BlueprintPanel project={p} api={api} refresh={refresh}/>. */
export function BlueprintPanel({project,api,refresh}) {
  const {catalog,source} = useCatalog();
  const [refreshError,setRefreshError] = useState('');
  const blueprint = project?.meta?.blueprint;
  const analysis = useMemo(() => blueprint?.spec ? analyzeBlueprint(blueprint.spec) : null,[blueprint?.spec]);
  if (!blueprint) return <section className="engineering eng-panel" aria-label="Project service blueprint"><div className="eng-heading"><div><span className="eng-kicker">Service architecture</span><h3>Regular project</h3><p>No service blueprint is attached. Your brief, assignments and existing source documents continue through the normal project workflow.</p></div><span className="eng-badge">Blueprint off</span></div></section>;
  if (!analysis?.spec || !hashPattern.test(blueprint.digest || '')) return <section className="engineering eng-panel" aria-label="Project service blueprint"><h3>Blueprint preview unavailable</h3><p>The stored architecture is incomplete or invalid. Refresh the project or submit a corrected revision. No starter download is offered.</p>{button('Refresh project',{disabled:typeof refresh !== 'function',onClick:async () => {setRefreshError('');try {await refresh();} catch {setRefreshError('The project could not be refreshed. Try again.');}}})}{refreshError && <p className="eng-field-error" role="alert">{refreshError}</p>}</section>;
  const warnings = Array.isArray(blueprint.warnings) ? blueprint.warnings.filter(w => typeof w === 'string') : [];
  const checks = Array.isArray(blueprint.checks) ? blueprint.checks.filter(c => c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.detail === 'string' && (c.service === null || typeof c.service === 'string')) : [];
  // Draw from the validated spec. A malformed server wave list cannot break navigation.
  const waves = analysis.waves;
  return <section className="engineering eng-panel" aria-label="Project service blueprint"><div className="eng-heading"><div><span className="eng-kicker">Engineering blueprint · revision {project.meta.revision}</span><h3>A system you can inspect.</h3><p>{analysis.spec.services.length} services, {analysis.spec.targets.length} requested targets, one reviewable design.</p></div>{button(<><Icon name="download"/>Export design JSON</>,{onClick:() => downloadSpec(analysis.spec)})}</div>
    <ServiceMap spec={analysis.spec} waves={waves} catalog={catalog}/>
    <ReviewNotes warnings={warnings} checks={checks}/>
    <StarterArchive project={project} blueprint={blueprint} api={api} refresh={refresh}/>
    <div className="eng-footer"><span>{source}</span><code title={blueprint.digest}>Design {blueprint.digest.slice(0,16)}</code></div>
  </section>;
}
