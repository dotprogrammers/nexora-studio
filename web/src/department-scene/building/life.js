import { core, corridor, shaft, site, wallBlocks } from './program.js';
import { locate, spot, trail } from './people.js';

// Daily life between the rooms: people walking the corridors and visiting rooms, pairs talking in the
// lobbies, someone waiting for the elevator, visitors arriving from the gate, a cleaner and service robots.
// They are guests and staff, never agents, so they carry no labels.
//
// People keep to the right in the corridor: eastward at z = -2.7, westward at z = -3.7. That leaves the
// walkthrough line at z = -3.2 free. On one storey everybody's round takes a whole number of the same
// loop time, so two walkers that are apart at the start stay apart for good.
const cap = 34;                              // people in the whole building
const eastward = corridor[1] - .7, westward = corridor[0] + .7, pastSign = corridor[0] + .88;
const atDoor = corridor[1] - .42;
const floor = .035;                          // top of the stone finish
const violet = '#8b5cf6', cyan = '#67e8f9';
const speeds = [1, .93, 1.05, .96, 1.02, .9];
const girth = .3, apart = .85;           // the two lanes are 1 apart, so people can pass each other

// Westward lane from x0 down to x1, stepping away from the lobby directory on the way.
function goWest(x0, x1) {
  const list = [[x0, westward]];
  if (x0 > core && x1 < core) list.push([core - .2, westward], [core - 1.1, pastSign]);
  if (x0 > -core && x1 < -core) list.push([-core + 1.1, pastSign], [-core + .2, westward]);
  list.push([x1, westward]);
  return list;
}
// Does a walk stay out of the walls? The doors are the gaps in wallBlocks().
function clear(blocks, points) {
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], steps = Math.ceil(Math.hypot(bx - ax, bz - az) / .2);
    for (let step = 0; step <= steps; step++) {
      const x = ax + (bx - ax) * step / steps, z = az + (bz - az) * step / steps;
      for (const [cx, cz, width, depth] of blocks) if (Math.abs(x - cx) < width / 2 + girth && Math.abs(z - cz) < depth / 2 + girth) return false;
    }
  }
  return true;
}
// A neat rounded cart with a violet light strip, a friendly face and something to deliver.
function robot(kit, path, cargo) {
  const { part, rod, object } = kit, fine = kit.fine.part;
  const cart = object(null, [0, floor, 0], 0, true);
  part(cart, 'plane', 'white', [0, .008, 0], [1.05, 1.2, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(cart, 'bevel', '#2b303b', [0, .12, 0], [.5, .13, .66], null, 'hardware');
  for (const x of [-1, 1]) for (const z of [-1, 1]) part(cart, 'drum', '#171a21', [x * .245, .065, z * .21], [.13, .05, .13], [0, 0, Math.PI / 2]);
  part(cart, 'soft', '#eef0f3', [0, .4, 0], [.52, .46, .66], null, 'gloss');
  part(cart, 'box', violet, [0, .215, 0], [.535, .028, .675], null, 'light');
  part(cart, 'bevel', '#1c2130', [0, .46, .322], [.34, .17, .03], null, 'gloss');
  for (const side of [-1, 1]) fine(cart, 'ball', cyan, [side * .075, .47, .338], [.028, .036, .01], null, 'light');
  part(cart, 'bevel', '#cfd4dc', [0, .655, -.02], [.47, .04, .56], null, 'hardware');
  if (cargo) {
    part(cart, 'bevel', '#c9a77a', [-.07, .755, -.06], [.25, .16, .3]);
    fine(cart, 'box', '#f1ebdf', [-.07, .836, -.06], [.07, .004, .3]);
    part(cart, 'taper', '#f1ebdf', [.14, .735, .12], [.085, .12, .085]);
  } else {
    for (const [x, z] of [[-.11, .1], [.11, .1], [0, -.12]]) part(cart, 'taper', '#f1ebdf', [x, .735, z], [.085, .12, .085]);
    for (const [x, z] of [[-.11, .1], [.11, .1], [0, -.12]]) fine(cart, 'tube', '#5a4136', [x, .797, z], [.07, .006, .07]);
  }
  rod(cart, '#2b303b', [.18, .66, -.25], [.18, 1.02, -.25], .011, 'hardware');
  const lamp = object(cart, [.18, 1.04, -.25], 0, true);
  part(lamp, 'ball', violet, [0, 0, 0], [.034, .034, .034], null, 'light');
  part(lamp, 'plane', violet, [0, 0, .02], [.32, .32, 1], null, 'glow');
  kit.animate(time => {
    locate(path, time);
    // A small lean into the corners and a soft pulse of the lamp.
    cart.position.set(spot.x, floor, spot.z);
    cart.rotation.y = spot.yaw;
    lamp.scale.setScalar(1 + .25 * Math.sin(time * 4 + path.offset));
  });
  return cart;
}

// The cleaner's trolley and a sign.
function trolley(kit, x, z, yaw) {
  const k = kit.in(kit.object(null, [x, floor, z], yaw)), { part, rod } = k;
  part(null, 'plane', 'white', [0, .008, 0], [1, 1.4, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(null, 'bevel', '#3a404b', [0, .13, 0], [.5, .06, .82], null, 'hardware');
  part(null, 'bevel', '#59607a', [0, .42, -.16], [.44, .5, .42]);
  part(null, 'taper', violet, [0, .33, .22], [.34, .32, .34]);
  part(null, 'drum', '#b9d7e6', [0, .47, .22], [.3, .02, .3], null, 'water');
  for (const side of [-1, 1]) rod(null, '#c9ccd1', [side * .2, .16, -.38], [side * .2, 1.02, -.42], .013, 'hardware');
  rod(null, '#c9ccd1', [-.2, 1.02, -.42], [.2, 1.02, -.42], .013, 'hardware');
  part(null, 'bevel', cyan, [.1, .74, -.12], [.09, .16, .09]);
  part(null, 'bevel', '#f1ebdf', [-.08, .73, -.14], [.1, .14, .1]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(null, 'ball', '#171a21', [sx * .2, .05, sz * .33], [.05, .05, .05]);
}
function sign(kit, x, z, yaw) {
  const k = kit.in(kit.object(null, [x, floor, z], yaw));
  for (const side of [-1, 1]) k.part(null, 'bevel', '#f1ebdf', [0, .3, side * .09], [.3, .62, .02], [side * .28, 0, 0]);
  for (const side of [-1, 1]) k.fine.part(null, 'box', violet, [0, .38, side * .1], [.2, .16, .012], [side * .28, 0, 0]);
}

export function createLife({ plan, levels, outside, lifts }) {
  const wishes = [], robots = [], half = plan.half;
  const wish = (rank, level, options) => wishes.push({ rank, level, options });

  plan.levels.forEach((level, index) => {
    if (level.roof || !levels[index]) return;
    const scope = levels[index], blocks = wallBlocks(plan, index), speed = speeds[index % speeds.length];
    const left = level.rooms.filter(room => room.side < 0), right = level.rooms.filter(room => room.side > 0);
    const end = half - 2.4, y = floor;
    // An errand ends in the corridor at the name plate beside a door. The doorway itself stays free: the
    // walkthrough stops just inside it.
    const plate = room => room.door.x + room.side * 1.5;

    // The round of the corridor. Its time is the beat of this storey.
    const round = [[-end, eastward], [end, eastward], ...goWest(end, -end), [-end, eastward]];
    if (!clear(blocks, round)) return;
    const beat = trail(round, speed).total, movers = [];
    // A walk that takes a whole number of beats, by waiting longer where it turns round.
    const timed = (points, minimum = 2) => {
      if (!clear(blocks, points.filter(([, z]) => z < 10.4))) return null;     // the forecourt has no walls
      const bare = trail(points, speed, 0);
      if (!bare.turns) return bare;
      const beats = Math.ceil((bare.total + bare.turns * minimum) / beat), spare = (beats * beat - bare.total) / bare.turns;
      return trail(points, speed, bare.turns > 1 ? [spare * 1.4, spare * .6] : spare);
    };
    // Start a mover where it never comes close to the ones before it. Without such a start it stays away.
    const settle = (path, first = 0) => {
      const span = 12 * beat;
      for (let attempt = 0; path && attempt < 100; attempt++) {
        path.offset = first + attempt * 1.45;
        let close = false;
        for (let time = 0; time < span && !close; time += .35) {
          const { x, z } = locate(path, time);
          for (const other of movers) { locate(other, time); if (Math.hypot(spot.x - x, spot.z - z) < apart) { close = true; break; } }
        }
        if (close) continue;
        movers.push(path);
        return path;
      }
      return null;
    };
    const walker = (rank, route, options) => {
      const path = settle(route, options.first);
      if (path) wish(rank, index, { pose: 'walk', path, at: [0, y, 0], ...options });
    };

    const exec = level.name === 'Executive';
    walker(1, trail(round, speed), { seed: 'round-' + index, hold: ['tablet', 'none', 'cup', 'papers', 'none', 'phone'][index % 6], outfit: exec ? 'suit' : undefined });
    // From a room in one wing to a room in the other, and back along the other lane.
    const a = left[(index + 1) % Math.max(1, left.length)], b = right[index % Math.max(1, right.length)];
    if (a && b) {
      const ax = plate(a), bx = plate(b);
      walker(2, timed([[ax, atDoor], [ax, eastward], [bx, eastward], [bx, atDoor], ...goWest(bx, ax), [ax, atDoor]]),
        { seed: 'errand-' + index, pose: index % 3 === 1 ? 'phone' : 'walk', hold: ['papers', 'none', 'cup', 'tablet', 'none', 'papers'][index % 6], first: beat * .37 });
    }
    if (index === 0) arrivals(scope, wish, timed, walker, right.at(-1), plate, y);
    else if (index % 4 === 1) {
      const path = settle(trail(round, speed), beat * .7);
      if (path) robots.push({ index, path, cargo: index % 8 === 1 });
    }

    // Lobby: two people talking, and one waiting for the elevator on the right. The left one is the visitor's.
    const high = index > 0 && index % 2 === 0;
    if (index && index % 2) {
      // On the sofa. See lobbies.js: sofas at x = ±3.39, z = -1.32, seat .63.
      wish(3, index, { at: [2.95, 0, -1.28], yaw: .25, pose: 'sit-talk', seat: .63, seed: 'sofa-a' + index, outfit: exec ? 'suit' : undefined });
      wish(3, index, { at: [3.85, 0, -1.28], yaw: -.35, pose: index % 4 === 1 ? 'sit-drink' : 'sit', seat: .63, seed: 'sofa-b' + index });
    } else {
      // Standing: by the atrium rail upstairs, beside the sofa on the ground floor.
      wish(3, index, { at: high ? [1.25, y, 1.4] : [2.45, y, -.05], yaw: high ? .85 : 1.15, pose: 'talk', seed: 'chat-a' + index, hold: high ? 'cup' : 'none', outfit: exec ? 'suit' : undefined });
      if (high) wish(3, index, { at: [2, y, shaft.rear - .32], yaw: Math.PI - .5, pose: 'lean', seed: 'chat-b' + index });
      else wish(3, index, { at: [3.37, y, .17], yaw: -1.75, pose: 'listen', seed: 'chat-b' + index, hold: 'tablet' });
    }
    wish(4, index, { at: [shaft.x + (index % 2 ? .28 : -.22), y, shaft.rear - .98], yaw: index % 2 ? -.2 : .15, pose: ['phone', 'stand', 'tablet', 'listen', 'stand', 'phone'][index % 6], seed: 'lift-wait-' + index, hold: index % 3 === 1 ? 'cup' : 'none' });
  });

  // Rooms come first for the other workers; the life between them stays within its share.
  wishes.sort((p, q) => p.rank - q.rank || p.level - q.level);
  const people = wishes.slice(0, cap).map(({ level, options }) => levels[level].person(options));
  const carts = robots.map(({ index, path, cargo }) => robot(levels[index], path, cargo));
  // Everything here moves through kit.person and kit.animate, so only the storeys in view are updated.
  return { people, robots: carts, update() {} };
}

// Ground floor: visitors from the gate, and the cleaner in the hall.
// They come in from the sidewalk through the right turnstile lane (x = 4.475). Their turning points keep
// 1.4 clear of the walkthrough's views at the gate and the reception.
function arrivals(scope, wish, timed, walker, room, plate, y) {
  const sidewalk = site.level + .14, plaza = site.level + .09, terrace = site.level + .14, road = site.level + .05, lane = 4.475;
  const gate = [[lane, 30.1, sidewalk], [lane, 28.2, sidewalk], [lane, 27.5, plaza], [lane, 24.2, plaza]];
  // In through the right speed gate, on through the lobby and the corridor to the last room on the right.
  const way = [...gate, [4.9, 19.6, plaza], [4.9, 16, plaza], [2.2, 13.75, road], [1, 12.3, terrace], [1, 10.3, terrace], [1.2, 9.6, y], [1.6, 7.4, y], [1.6, 2.3, y], [.9, .6, y], [.9, -2, y]];
  if (room) {
    const x = plate(room);
    const inside = [[1.6, eastward], [x, eastward], [x, atDoor], ...goWest(x, 1.9).slice(0, -1), [1.7, pastSign], [.9, -2.6]].map(([px, pz]) => [px, pz, y]);
    walker(0, timed([...way, ...inside, ...way.slice(0, -1).reverse()], 6), { seed: 'visitor-tour', hold: 'tablet', outfit: 'suit', first: 4 });
  }
  // To the opening of the reception lounge, a look inside, and back.
  walker(0, timed([...gate, [3.8, 19.8, plaza], [3.8, 16.2, plaza], [1.4, 14, road], [-1, 12.4, terrace], [-1, 10.3, terrace], [-1.2, 9.6, y], [-2.2, 7.9, y], [-3.2, 6.05, y], [-4.3, 5.95, y]], 5),
    { seed: 'visitor-reception', hold: 'papers', first: 19 });
  wish(1, 0, { at: [3.05, y, 8.75], yaw: 1.25, pose: 'mop', seed: 'cleaner', top: '#5f7f8c' });
  trolley(scope, 3.35, 7.55, -.5);
  sign(scope, 2.15, 9.35, .4);
}
