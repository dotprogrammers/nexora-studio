export const SCHEMA = 'studio.project/v1';
export const MAX_BYTES = 65536;
export const STACKS = [
  ['node', 'Node.js'], ['python', 'Python'], ['php', 'PHP'], ['go', 'Go'],
  ['java', 'Java'], ['dotnet', '.NET'], ['rust', 'Rust'], ['ruby', 'Ruby'],
];
export const TARGETS = [
  ['linux', 'Linux'], ['windows', 'Windows'], ['macos', 'macOS'], ['android', 'Android'],
  ['ios', 'iOS'], ['web', 'Web'], ['containers', 'Containers'], ['kubernetes', 'Kubernetes'],
];
export const IDENTIFIER = /^[a-z][a-z0-9-]{0,39}$/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
export const emptyBlueprint = () => ({
  schema: SCHEMA, targets: ['linux'],
  services: [{id: 'gateway', stack: 'node', dependsOn: [], store: 'none', protocol: 'http'}],
  events: [],
});

export const FIELDWORK_SAMPLE = {
  schema: SCHEMA,
  targets: ['linux', 'windows', 'macos', 'android', 'ios', 'web', 'containers'],
  services: [
    {id:'identity', stack:'php', dependsOn:[], store:'postgresql', protocol:'http'},
    {id:'observations', stack:'python', dependsOn:['identity'], store:'postgresql', protocol:'http'},
    {id:'media', stack:'go', dependsOn:['identity'], store:'object-storage', protocol:'http'},
    {id:'synchronization', stack:'node', dependsOn:['observations','media'], store:'redis', protocol:'http'},
    {id:'field-gateway', stack:'node', dependsOn:['synchronization'], store:'none', protocol:'http'},
    {id:'reporting', stack:'java', dependsOn:[], store:'postgresql', protocol:'worker'},
  ],
  events: [
    {from:'observations', to:'reporting', topic:'observation-recorded'},
    {from:'media', to:'reporting', topic:'photo-processed'},
  ],
};

function wavesFor(services, eventEdges = null) {
  const remaining = new Set(services.map(s => s.id)), completed = new Set(), waves = [];
  while (remaining.size) {
    const wave = services.filter(s => remaining.has(s.id) && (eventEdges
      ? eventEdges.filter(e => e.to === s.id).map(e => e.from)
      : s.dependsOn).every(id => completed.has(id))).map(s => s.id);
    if (!wave.length) return null;
    waves.push(wave);
    wave.forEach(id => { remaining.delete(id); completed.add(id); });
  }
  return waves;
}

/** Strict local preview of the shared wire format. The server remains authoritative. */
export function analyzeBlueprint(value) {
  const issues = [];
  const issue = (path, message) => issues.push({path, message});
  const result = {input: null, spec: null, issues, waves: [], warnings: [], checks: []};
  let input = value;
  if (typeof value === 'string') {
    if (new TextEncoder().encode(value).length > MAX_BYTES) {
      issue('', 'Blueprint JSON must be 64 KiB or smaller.'); return result;
    }
    try { input = JSON.parse(value); }
    catch { issue('', 'JSON is incomplete or malformed. Your text is kept so you can correct it.'); return result; }
  }
  result.input = input;
  if (!object(input)) { issue('', 'The blueprint must be a JSON object.'); return result; }
  const fields = (item, allowed, path) => {
    if (Object.keys(item).some(key => !allowed.includes(key))) issue(path, 'Unexpected fields are not allowed. Keep only the blueprint fields.');
  };
  const identifier = (id, path) => {
    if (typeof id !== 'string' || !IDENTIFIER.test(id)) {
      issue(path, 'Use 1–40 lowercase letters, digits or hyphens, starting with a letter.'); return false;
    }
    return true;
  };
  fields(input, ['schema','targets','services','events'], '');
  if (input.schema !== SCHEMA) issue('schema', 'Schema must be studio.project/v1.');
  const targets = Array.isArray(input.targets) ? input.targets : [];
  if (!Array.isArray(input.targets) || targets.length < 1 || targets.length > 12) issue('targets', 'Choose between 1 and 12 target identifiers.');
  targets.forEach((target, index) => identifier(target, 'targets.' + index));
  if (new Set(targets).size !== targets.length) issue('targets', 'Target identifiers must be unique.');
  const rawServices = Array.isArray(input.services) ? input.services : [];
  if (!Array.isArray(input.services) || rawServices.length < 1 || rawServices.length > 40) issue('services', 'Add between 1 and 40 services.');
  const services = [];
  rawServices.forEach((service, index) => {
    const path = 'services.' + index;
    if (!object(service)) { issue(path, 'Each service must be an object.'); return; }
    fields(service, ['id','stack','dependsOn','store','protocol'], path);
    identifier(service.id, path + '.id');
    if (typeof service.id === 'string' && RESERVED.test(service.id)) issue(path + '.id', 'Choose a service ID that is not a Windows reserved filename.');
    identifier(service.stack, path + '.stack');
    const dependsOn = own(service, 'dependsOn') ? service.dependsOn : [];
    const store = own(service, 'store') ? service.store : 'none';
    const protocol = own(service, 'protocol') ? service.protocol : 'http';
    if (!Array.isArray(dependsOn)) issue(path + '.dependsOn', 'Dependencies must be a list of service IDs.');
    else {
      dependsOn.forEach((id, n) => identifier(id, path + '.dependsOn.' + n));
      if (new Set(dependsOn).size !== dependsOn.length) issue(path + '.dependsOn', 'Dependencies must be unique.');
      if (dependsOn.includes(service.id)) issue(path + '.dependsOn', 'A service cannot depend on itself.');
    }
    identifier(store, path + '.store');
    if (!['http','grpc','worker'].includes(protocol)) issue(path + '.protocol', 'Choose HTTP, gRPC or worker.');
    services.push({id:service.id, stack:service.stack, dependsOn: Array.isArray(dependsOn) ? dependsOn : [], store, protocol});
  });
  const ids = new Set(services.map(s => s.id));
  if (ids.size !== services.length) issue('services', 'Service IDs must be unique.');
  services.forEach((service, index) => {
    if (service.dependsOn.some(id => !ids.has(id))) issue('services.' + index + '.dependsOn', 'A dependency points to a service that does not exist.');
  });
  const rawEvents = own(input, 'events') ? input.events : [];
  if (!Array.isArray(rawEvents) || rawEvents.length > 100) issue('events', 'Events must be a list with at most 100 connections.');
  const events = [], seenEvents = new Set();
  if (Array.isArray(rawEvents)) rawEvents.forEach((event, index) => {
    const path = 'events.' + index;
    if (!object(event)) { issue(path, 'Each event connection must be an object.'); return; }
    fields(event, ['from','to','topic'], path);
    ['from','to','topic'].forEach(key => identifier(event[key], path + '.' + key));
    if (event.from === event.to) issue(path, 'An event must connect two different services.');
    if (!ids.has(event.from) || !ids.has(event.to)) issue(path, 'An event points to a service that does not exist.');
    const key = JSON.stringify([event.from,event.to,event.topic]);
    if (seenEvents.has(key)) issue(path, 'This event connection already exists.');
    seenEvents.add(key);
    events.push({from:event.from, to:event.to, topic:event.topic});
  });
  if (issues.length) return result;
  const waves = wavesFor(services);
  if (!waves) { issue('services', 'Startup dependencies contain a cycle. Remove a dependency to restore a build order.'); return result; }
  result.spec = {schema:SCHEMA, targets:[...targets], services, events};
  if (new TextEncoder().encode(JSON.stringify(result.spec)).length > MAX_BYTES) {
    issue('', 'Normalized blueprint JSON must be 64 KiB or smaller.'); result.spec = null; return result;
  }
  result.waves = waves;
  result.warnings = ['Targets express design intent. A stack selection does not certify an operating-system build or a tested runtime.'];
  const stackIds = new Set(STACKS.map(([id]) => id)), targetIds = new Set(TARGETS.map(([id]) => id));
  services.forEach(s => {
    if (!stackIds.has(s.stack)) result.warnings.push(s.id + ': custom stack needs an implementation decision and its own runtime evidence.');
    if (s.store !== 'none') result.warnings.push(s.id + ': define the ' + s.store + ' connection, migrations, recovery and ownership.');
  });
  targets.forEach(id => { if (!targetIds.has(id)) result.warnings.push(id + ': custom target needs an implementation and test plan.'); });
  if (events.length) result.warnings.push('Event transports, delivery guarantees, schemas and idempotency still need explicit decisions.');
  if (events.length && !wavesFor(services, events)) result.warnings.push('Event routes contain a cycle. Review retry limits and loop prevention; this does not change startup build waves.');
  result.checks = [
    {id:'target-evidence',title:'Verify requested targets', detail:'Build and test each intended stack/OS combination. Record toolchain versions and a real test receipt.',service:null},
    ...services.map(s => ({id:s.id + '-runtime',title:'Verify ' + s.id,detail:'Review ' + s.stack + ' runtime, ' + s.protocol + ' contract, health and failure behavior' + (s.store === 'none' ? '.' : ', plus storage migrations and recovery.'),service:s.id})),
    ...(events.length ? [{id:'event-delivery',title:'Verify event delivery',detail:'Test transport failures, duplicate messages, schema compatibility and retry limits.',service:null}] : []),
  ];
  return result;
}

export function isBuilderShape(input) {
  return object(input) && Array.isArray(input.targets) && input.targets.every(id => typeof id === 'string')
    && Array.isArray(input.services) && input.services.every(s => object(s)
      && (!own(s,'id') || typeof s.id === 'string') && (!own(s,'stack') || typeof s.stack === 'string')
      && (!own(s,'store') || typeof s.store === 'string') && (!own(s,'protocol') || typeof s.protocol === 'string')
      && (!own(s,'dependsOn') || (Array.isArray(s.dependsOn) && s.dependsOn.every(id => typeof id === 'string'))))
    && (!own(input,'events') || (Array.isArray(input.events) && input.events.every(e => object(e)
      && ['from','to','topic'].every(key => typeof e[key] === 'string'))));
}

export function renameService(input, index, id) {
  const old = input.services[index].id;
  const unambiguous = old && input.services.filter(s => s.id === old).length === 1;
  return {...input, services:input.services.map((s,i) => ({
    ...s, ...(i === index ? {id} : {}),
    ...(unambiguous && s.dependsOn ? {dependsOn:s.dependsOn.map(dep => dep === old ? id : dep)} : {}),
  })), ...(input.events ? {events:input.events.map(e => unambiguous
    ? {...e,from:e.from === old ? id : e.from,to:e.to === old ? id : e.to} : e)} : {})};
}

export function removeService(input, index) {
  const old = input.services[index].id;
  return {...input,
    services:input.services.filter((_,i) => i !== index).map(s => ({...s,dependsOn:(s.dependsOn || []).filter(id => id !== old)})),
    events:(input.events || []).filter(e => e.from !== old && e.to !== old),
  };
}

export async function digestBlueprint(spec) {
  const bytes = new TextEncoder().encode(JSON.stringify(spec));
  const buffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2,'0')).join('');
}

export function mapLayout(spec, waves) {
  const coordinates = new Map();
  waves.forEach((wave,column) => wave.forEach((id,row) => coordinates.set(id, {x:32 + column * 260, y:66 + row * 136, column,row})));
  return {coordinates, width:Math.max(560,waves.length * 260 + 32), height:Math.max(246, Math.max(...waves.map(w => w.length)) * 136 + 86), cardWidth:208,cardHeight:104};
}

export function cleanCatalog(data) {
  if (!object(data) || data.schema !== 'studio.catalog/v1') return null;
  const clean = rows => {
    if (!Array.isArray(rows) || !rows.length || rows.length > 120) return null;
    const ids = new Set();
    for (const row of rows) {
      if (!object(row) || typeof row.id !== 'string' || !IDENTIFIER.test(row.id) || typeof row.name !== 'string' || !row.name.trim()
        || row.name.length > 100 || ids.has(row.id)) return null;
      ids.add(row.id);
    }
    return rows.map(({id,name}) => ({id,name}));
  };
  const stacks = clean(data.stacks), targets = clean(data.targets);
  return stacks && targets ? {stacks,targets} : null;
}
