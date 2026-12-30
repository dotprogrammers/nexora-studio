import * as THREE from 'three';
import { animateAgents, colleague } from './agents.js';
import { distance } from './far.js';
import { storeyKit, toolbox } from './kit.js';
import { core, front, pavilion, rear, shaft, site, wallBlocks } from './program.js';
import { footprints, survey } from './walker.js';

// Which layers are drawn. Storeys above an opened one fly off, then disappear.
const everything = { base: true, high: true, ceiling: true, fine: true };
const distant = { base: true, high: true, ceiling: true, fine: false };
const opened = { base: true, high: false, ceiling: false, fine: true };
const none = { base: false, high: false, ceiling: false, fine: false };
const flight = 22;

// Put the whole building together, one room at a time, so the page can stay responsive while it loads.
// parts holds the modules: shell, lifts, grounds, landscape, life and rooms by type.
export function* construct(scene, plan, ids, parts, report = error => { throw error; }) {
  const tools = toolbox();
  const guard = (name, work) => { try { return work(); } catch (error) { report(error, name); return null; } };
  const people = [];
  const total = plan.rooms.length + plan.levels.length + 5;
  let done = 0;
  const step = () => ++done / total;

  const levels = [];
  for (const [index, level] of plan.levels.entries()) {
    const group = new THREE.Group();
    group.position.y = level.y;
    scene.add(group);
    const kit = storeyKit(tools, group);
    const storey = kit.scope(group);
    guard('shell', () => parts.shell?.(storey, plan, index));
    yield step();
    for (const room of level.rooms) {
      const module = parts.rooms[room.type];
      if (!module?.build) continue;
      const holder = new THREE.Group();
      holder.position.set(room.x, 0, room.z);
      group.add(holder);
      guard(room.id, () => module.build(room, kit.scope(holder), plan));
      yield step();
    }
    plan.seats.forEach((seat, seatIndex) => {
      if (seat.level !== index) return;
      const person = colleague(storey, seat, ids[seatIndex], seatIndex);
      person.anchor.y += level.y;
      people[seatIndex] = { ...person, level: index, room: seat.room, y: level.y };
    });
    // lift: 0 in place, 1 flown off.
    levels.push({ level, group, kit, storey, lift: 0, goal: 0, layers: distant });
  }

  const grounds = new THREE.Group();
  scene.add(grounds);
  const outside = storeyKit(tools, grounds);
  guard('grounds', () => parts.grounds?.(outside.scope(grounds), plan, scene));
  yield step();
  const land = guard('landscape', () => parts.landscape?.(outside.scope(grounds), plan, scene));
  yield step();
  const context = { lifts: null, plan, visitor: null, walkers: [] };
  const storeys = levels.map(({ storey }) => storey);
  const lifts = context.lifts = guard('lifts', () => parts.lifts?.(scene, tools, plan, storeys));
  yield step();
  const life = guard('life', () => parts.life?.({ plan, levels: storeys, outside: outside.scope(grounds), lifts }));
  for (const { kit } of levels) kit.mount();
  outside.mount();
  // Everybody who walks on the ground floor or in front of the building. Automatic doors open for them.
  const walking = [...levels[0].kit.folk, ...outside.folk].filter(({ rig }) => rig?.path);
  context.walkers = walking.map(() => new THREE.Vector3());
  yield step();
  const far = distance(tools, scene, levels.map(({ kit }) => kit)), farOutside = distance(tools, scene, [outside]);

  const areas = [];
  let shown = '', lively = -1, beat = 0;

  // Storeys that rest in place and are seen from a distance are drawn together.
  const together = ({ layers, lift, goal }) => layers === distant && !lift && !goal;

  function place(item) {
    const { group, kit, level, lift, layers } = item;
    group.visible = layers !== none && lift < 1;
    group.position.y = level.y + lift * lift * flight;
    if (group.visible) kit.show(layers, together(item));
  }

  // building: every storey. level: one storey opened from above. inside: at eye height at a position.
  function view(mode, index = 0, position = null, glide = false) {
    const outdoors = mode === 'inside' && position && (position.z > front || position.z < rear || Math.abs(position.x) > plan.half);
    // The atrium and the glass walls beside it show the other storeys.
    const open = mode === 'inside' && position && !outdoors && Math.abs(position.x) < core + .3;
    const key = [mode, index, outdoors, open].join('/');
    if (key === shown) return false;
    shown = key;
    lively = mode === 'building' ? -1 : index;
    levels.forEach((item, i) => {
      if (mode === 'level') {
        item.goal = i > index ? 1 : 0;
        item.layers = i === index ? opened : distant;
      } else {
        item.goal = 0;
        item.layers = mode === 'building' ? distant : i === index ? everything
          : outdoors || open || (i > index && plan.levels[index].roof) ? distant : none;
      }
      if (!glide) item.lift = item.goal;
      item.kit.cast(!item.goal);
      place(item);
    });
    far.show(levels.flatMap((item, i) => together(item) ? [i] : []));
    // From the upper floors, the garden and the street are far away too.
    const away = mode !== 'inside' || (index > 0 && !outdoors);
    outside.show(away ? distant : everything, away);
    farOutside.show(away ? [0] : []);
    lifts?.show?.(mode, index);
    return true;
  }

  return {
    plan, levels, people, lifts, life, outside, view, context, parts,
    // Move the storeys that are flying off or coming back. Returns true while they move.
    settle(delta) {
      let moving = false;
      for (const item of levels) {
        if (item.lift === item.goal) continue;
        const step = delta / .7;
        item.lift = item.goal ? Math.min(1, item.lift + step) : Math.max(0, item.lift - step);
        place(item);
        moving = true;
      }
      if (moving) far.show(levels.flatMap((item, i) => together(item) ? [i] : []));
      return moving;
    },
    // Employees who are not listed leave their desk empty.
    seatOnly(listed) {
      let changed = false;
      people.forEach(({ body }, i) => {
        if (Boolean(body.userData.absent) === !listed(i)) return;
        body.userData.absent = !listed(i);
        changed = true;
      });
      if (changed) {
        for (const { kit } of levels) kit.refresh();
        far.renew();
      }
      return changed;
    },
    update(time, delta, isWorking) {
      beat++;
      animateAgents(people, time, isWorking);
      life?.update?.(time, delta, context);
      lifts?.update?.(time, delta, context);
      levels.forEach(({ kit, group }, i) => {
        // From outside, small movements on half of the storeys per frame are enough.
        if (!group.visible || (lively < 0 && (beat + i) % 2)) return;
        kit.update(time, delta, context, i === lively);
        if (far.draws(i)) far.follow(i);
      });
      outside.update(time, delta, context, lively < 0 || lively === 0);
      if (farOutside.draws(0)) farOutside.follow(0);
      walking.forEach(({ body }, i) => context.walkers[i].setFromMatrixPosition(body.matrixWorld));
    },
    // Everything the visitor can bump into on a storey.
    area(index) {
      if (areas[index]) return areas[index];
      // Visitors enter the elevators with the camera, never on foot.
      const shafts = [-1, 1].map(side => [side * shaft.x, (shaft.front + shaft.rear) / 2, shaft.half * 2, shaft.front - shaft.rear]);
      const boxes = footprints([...wallBlocks(plan, index), ...shafts]);
      for (const kit of [levels[index].kit, index === 0 ? outside : null]) for (const { root, x, z, width, depth } of kit?.blocks ?? []) {
        root.updateWorldMatrix(true, false);
        const box = new THREE.Box3(new THREE.Vector3(x - width / 2, 0, z - depth / 2), new THREE.Vector3(x + width / 2, 1, z + depth / 2)).applyMatrix4(root.matrixWorld);
        boxes.push([box.min.x, box.max.x, box.min.z, box.max.z]);
      }
      for (const person of people) {
        if (person.level === index) boxes.push([person.deskX - .62, person.deskX + .62, person.deskZ - .55, person.deskZ + .75]);
      }
      return areas[index] = survey(boxes, index ? [-plan.half, plan.half, rear, front] : [-site.half, site.half, site.rear, site.street + 6]);
    },
    stats() {
      return { parts: levels.reduce((sum, { kit }) => sum + kit.parts, outside.parts), draws: levels.reduce((sum, { kit }) => sum + kit.draws, outside.draws) };
    },
    dispose() { tools.dispose(); far.dispose(); farOutside.dispose(); land?.dispose?.(); },
    bounds: { half: plan.half, front: pavilion.front, rear, top: plan.top },
  };
}

// The same, without pauses.
export function raise(...args) {
  const work = construct(...args);
  let state;
  do state = work.next(); while (!state.done);
  return state.value;
}
