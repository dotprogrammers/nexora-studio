// Development preview of the building, one room or one storey at a time. Not part of the published site.
// /lab/?room=cafe&shot=0        eye level, from the room's own walkthrough shots
// /lab/?room=cafe&view=plan     the room opened from above
// /lab/?room=cafe&view=front    through the glass front
// /lab/?view=building | level&level=3 | site
// Add eye=x,y,z&look=x,y,z (room coordinates, or world without a room), t=seconds, fov=degrees.
// In the console: checkTours() lists walkthrough views that are blocked.
import * as THREE from 'three';
import { buildingPlan, corridor, eye as eyeHeight } from '../src/department-scene/building/program.js';
import { raise } from '../src/department-scene/building/world.js';
import { lighting } from '../src/department-scene/building/light.js';
import { departmentRoster } from '../src/workforce.mjs';
import catalog from '../src/catalog.json';

const query = new URLSearchParams(location.search);
const errors = window.labErrors = [];
const report = (error, name) => { errors.push(name + ': ' + (error?.stack ?? error)); console.error(name, error); };
const numbers = key => query.has(key) ? query.get(key).split(',').map(Number) : null;

const roomFiles = import.meta.glob('../src/department-scene/building/rooms/*.js');
const partFiles = import.meta.glob(['../src/department-scene/building/shell.js', '../src/department-scene/building/lifts.js', '../src/department-scene/building/grounds.js', '../src/department-scene/building/landscape.js', '../src/department-scene/building/life.js']);
async function load(files, wanted) {
  const found = {};
  await Promise.all(Object.entries(files).map(async ([path, open]) => {
    const name = path.split('/').at(-1).slice(0, -3);
    if (name === 'index' || (wanted && !wanted.has(name))) return;
    try { found[name] = await open(); } catch (error) { report(error, name); }
  }));
  return found;
}

const roster = departmentRoster(catalog.roles);
const plan = buildingPlan(roster.map(person => person.department));
const target = plan.rooms.find(room => room.id === query.get('room') || room.type === query.get('room'));
if (query.has('room') && !target) report(Error('Unknown room ' + query.get('room') + '. Known: ' + plan.rooms.map(room => room.id).join(', ')), 'lab');
const view = query.get('view') ?? (target ? 'eye' : 'building');
const single = target && !query.has('all') && !['gate', 'forecourt', 'hall', 'terrace'].includes(target.id) && !['building', 'site'].includes(view);
const level = target?.level ?? Number(query.get('level') ?? 0);

const loadedRooms = await load(roomFiles, single ? new Set([target.type]) : null);
const loadedParts = await load(partFiles);
const rooms = {};
for (const [name, module] of Object.entries(loadedRooms)) if (module.default) rooms[module.default.type ?? name] = module.default;
// A single room is previewed on its own storey, without waiting for the other rooms.
const stage = single ? { ...plan, levels: plan.levels.map((item, i) => i === level ? item : { ...item, rooms: [] }) } : plan;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .99;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b4c2b8');
scene.fog = new THREE.Fog('#b4c2b8', 90, 260);
const light = lighting(renderer, scene);
const world = raise(scene, stage, roster.map(person => person.id), {
  shell: loadedParts.shell?.storeyShell, lifts: loadedParts.lifts?.createLifts, grounds: loadedParts.grounds?.createGrounds, landscape: loadedParts.landscape?.createLandscape, life: loadedParts.life?.createLife, rooms,
}, report);

const module = target && rooms[target.type];
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .1, 700);
const base = target ? new THREE.Vector3(target.x, plan.levels[target.level].y, target.z) : new THREE.Vector3(0, 0, 0);
let from, to, fov = 62;
const customEye = numbers('eye');
if (customEye) { from = base.clone().add(new THREE.Vector3(...customEye)); to = base.clone().add(new THREE.Vector3(...(numbers('look') ?? [0, 1.4, 0]))); }
else if (view === 'eye') {
  const shots = (typeof module?.tour === 'function' ? module.tour(target) : module?.tour) ?? [{ eye: [target.door ? target.door.x - target.x : 0, eyeHeight, -3.6], look: [0, 1.3, 2] }];
  const shot = shots[Math.min(shots.length - 1, Number(query.get('shot') ?? 0))];
  from = base.clone().add(new THREE.Vector3(...shot.eye));
  to = base.clone().add(new THREE.Vector3(...shot.look));
} else if (view === 'plan') {
  const reach = Math.max(target.width / (innerWidth / innerHeight), target.depth) * 1.28 + 2.4;
  from = base.clone().add(new THREE.Vector3(reach * .12, reach * 1.02, reach * .98)); to = base.clone().add(new THREE.Vector3(0, .4, .2)); fov = 42;
} else if (view === 'front') {
  const reach = Math.max(target.width / (innerWidth / innerHeight), 4.5) * 1.35 + 5;
  from = base.clone().add(new THREE.Vector3(-reach * .12, 2 + reach * .3, 4.5 + reach)); to = base.clone().add(new THREE.Vector3(0, 1.4, 0)); fov = 42;
} else if (view === 'level') { from = new THREE.Vector3(5, plan.levels[level].y + 31, 34); to = new THREE.Vector3(0, plan.levels[level].y, .6); fov = 38; }
else if (view === 'site') { from = new THREE.Vector3(2.7, 1.9, 36); to = new THREE.Vector3(1, 5, 7); }
else { from = new THREE.Vector3(9, 33, 86); to = new THREE.Vector3(0, 12.4, 3); fov = 38; }
camera.fov = Number(query.get('fov') ?? fov);
camera.position.copy(from);
camera.lookAt(to);
camera.updateProjectionMatrix();

const mode = view === 'eye' || customEye || view === 'site' ? 'inside' : view === 'plan' || view === 'level' ? 'level' : 'building';
world.view(mode, level, mode === 'inside' ? from : null);
if (single && view === 'front') world.levels.forEach(({ group }, i) => { group.visible = i === level; });
if (mode === 'inside' && module?.mood) light.mood(module.mood);
light.settle(target ? base.clone().add(new THREE.Vector3(0, 2.7, 0)) : null);
if (mode === 'building' || view === 'site') light.aim(0, 8, 6, 46);
else light.aim(base.x, base.y, target ? base.z : 0, target ? Math.max(target.width, target.depth) * .85 + 2 : 24);

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const fixed = numbers('t');
let time = 0;
// At eye level the camera is the visitor, so doors and gates react to it.
if (mode === 'inside') world.context.visitor = from;
function advance(next, delta) {
  try { world.update(next, delta, index => index % 3 === 0); } catch (error) { if (errors.length < 6) report(error, 'update'); }
}
function frame(next, delta) {
  advance(next, delta);
  renderer.render(scene, camera);
}
// Step the animation to the requested moment, so a still picture shows people mid-movement.
const end = fixed ? fixed[0] : 2;
for (; time < end; time += .1) advance(time, .1);
frame(time, 0);
const stats = { ...world.stats(), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, room: target?.id ?? null, view, errors: errors.length };
document.getElementById('note').textContent = query.has('note') ? JSON.stringify(stats) + (errors.length ? '\n' + errors.join('\n').slice(0, 900) : '') : '';
// checkTours(): is every view of every room free, and can a visitor walk to it in a straight line?
window.checkTours = () => {
  const problems = [];
  for (const room of plan.stops) {
    const tour = rooms[room.type]?.tour, list = typeof tour === 'function' ? tour(room) : tour;
    if (!list?.length) { problems.push(room.id + ': no tour'); continue; }
    const area = world.area(room.level), spots = list.map(({ eye: at }) => [room.x + at[0], room.z + at[2]]);
    list.forEach(({ eye: at, text }, i) => {
      if (Math.abs(at[1] - eyeHeight) > .3) problems.push(room.id + ' view ' + i + ': eye height ' + at[1]);
      if (!text || text.length > 45) problems.push(room.id + ' view ' + i + ': caption ' + JSON.stringify(text));
      for (const { rig, body } of world.levels[room.level].kit.folk.concat(room.level ? [] : world.outside.folk)) {
        const { elements } = body.matrixWorld;
        if (rig && !rig.path && Math.hypot(elements[12] - spots[i][0], elements[14] - spots[i][1]) < .95) problems.push(room.id + ' view ' + i + ': a person stands in the view, ' + rig.name);
      }
      if (!area.clear(spots[i], spots[i])) problems.push(room.id + ' view ' + i + ': stands inside something at ' + at);
      const before = i ? spots[i - 1] : room.door ? [room.door.x, corridor[1] + .95] : null;
      if (before && room.type !== 'terrace' && !area.clear(before, spots[i])) problems.push(room.id + ' view ' + i + ': the straight walk from ' + (i ? 'view ' + (i - 1) : 'the door') + ' is blocked');
    });
  }
  return problems;
};
window.lab = { world, plan, rooms };
window.labReady = stats;
if (!fixed) renderer.setAnimationLoop((() => { let last = performance.now(); return now => { const delta = Math.min(.1, (now - last) / 1000); last = now; time += delta; frame(time, delta); }; })());
