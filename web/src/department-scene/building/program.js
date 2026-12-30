// The Nexora building in plain numbers: storeys, rooms, doors, walls, routes and tour text.
// The 3D scene, the page controls and the tests all read this file. It never imports three.js.
//
// One unit is about 87 cm. x runs left to right, y up, z toward the main gate.
// y = 0 is the finished ground floor. Room coordinates start at the centre of the room:
// the corridor door is on the -z side and the glass front on the +z side.

export const core = 5;                      // half width of the atrium and lobby bay
export const front = 7;                     // glass front, facing the gate
export const rear = -7;
export const corridor = [-4.4, -2];         // runs the full width, behind the rooms
export const shaft = { x: 3.7, half: 1.2, front: 4.8, rear: 2.4 };   // two glass elevators; doors open at z = rear
export const pavilion = { half: 4, front: 10.2, height: 4.6, door: 1.5 };
export const lanes = [-1.6, 0, 1.6];        // speed gates between the elevators, at z = 3.6
export const eye = 1.8;
export const slab = .34;
export const doorHeight = 2.55;
// Grounds. The pedestrian passage, the vehicle lanes and the fountain are shared by the gate and the walkthrough.
export const site = {
  level: -.12, half: 33, rear: -19, gate: 26, street: 31,
  walk: 2.7, entry: -5.8, exit: 7.6, laneWidth: 4.4,
  fountain: { x: 0, z: 17.6, radius: 2.9 },
};
const wingWidth = 16;
const roomDepth = front - corridor[1];
const pitchX = 1.98, pitchZ = 2.45;

const finishes = {
  direction: ['#c88a55', '#92624e'], engineering: ['#73a5ab', '#527880'], assurance: ['#af94c5', '#746b88'],
  comms: ['#dc998e', '#9c6963'], creative: ['#d990a6', '#9e6a7e'], growth: ['#8bc1b2', '#5d8b83'],
  publishing: ['#d4ae62', '#927846'], knowledge: ['#a9b797', '#677e60'],
};
const otherFinishes = [['#8bc1b2', '#5d8b83'], ['#d4ae62', '#927846'], ['#b193b4', '#84668c']];
const departmentText = {
  direction: 'The Connector reads each brief here and plans who does what.',
  engineering: 'Architects and developers build with whiteboards and paired screens.',
  assurance: 'Testers and security reviewers check each build on the device wall.',
  creative: 'Designers work with mood boards, color samples and a photo corner.',
  growth: 'Campaign calendars and audience charts cover the walls.',
  publishing: 'Release specialists prepare store listings and launch checks.',
  knowledge: 'A reading corner and shelves of reusable guides.',
};

// wall: the partition to the corridor. side: the partitions to the neighbours.
const rooms = {
  gate: { name: 'Main gate', accent: '#8b5cf6', text: 'Barriers, turnstiles and a staffed gatehouse at the street entrance.' },
  forecourt: { name: 'Forecourt', accent: '#22d3ee', text: 'A fountain, a drop-off lane and the glass entrance pavilion.' },
  hall: { name: 'Grand hall', accent: '#a78bfa', text: 'A full-height atrium with speed gates and two glass elevators.' },
  reception: { name: 'Reception lounge', accent: '#a78bfa', carpet: '#5b5474', wall: 'glass', text: 'Check in, collect a visitor pass and wait in the lounge.' },
  cafe: { name: 'Nexora Café', accent: '#e0a35c', carpet: '#8a6547', wall: 'glass', text: 'Fresh coffee, a pastry counter and tables beside the terrace.' },
  security: { name: 'Security center', accent: '#22d3ee', carpet: '#33404f', wall: 'solid', text: 'Guards watch the cameras, doors and visitor log from here.' },
  gallery: { name: 'Experience gallery', accent: '#ec4899', carpet: '#3b3a4d', wall: 'solid', text: 'Displays and models that show how a project moves from brief to handover.' },
  workshop: { name: 'Workshop studio', accent: '#67c5d8', carpet: '#4d6673', wall: 'glass', text: 'A training room with rows of seats and a presentation wall.' },
  servers: { name: 'Server hall', accent: '#38bdf8', carpet: '#2b3440', wall: 'glass', text: 'Rows of cooled server racks behind a secure glass entrance.' },
  noc: { name: 'Operations center', accent: '#22d3ee', carpet: '#263447', wall: 'smoked', text: 'Operators follow service health on a wall of live screens.' },
  power: { name: 'Power and cooling', accent: '#facc15', carpet: '#4a4d4f', wall: 'solid', text: 'Battery cabinets, switchgear and chillers keep the servers running.' },
  gaming: { name: 'Gaming arena', accent: '#ec4899', carpet: '#2a2145', wall: 'solid', text: 'Arcade machines, console sofas, pool and table football.' },
  vr: { name: 'VR and racing bay', accent: '#8b5cf6', carpet: '#221f3d', wall: 'solid', text: 'Headset bays and motion racing seats.' },
  lounge: { name: 'Coffee lounge', accent: '#d99a5b', carpet: '#6f4f3c', wall: 'glass', text: 'A barista bar, booths and a fireplace for informal meetings.' },
  wellness: { name: 'Wellness studio', accent: '#6ee7b7', carpet: '#56705f', wall: 'glass', text: 'Treadmills, bikes, yoga mats and quiet nap pods.' },
  assistant: { name: 'Executive reception', accent: '#d8b26a', carpet: '#5a4a5e', wall: 'glass', text: 'The assistant welcomes guests to the executive floor.' },
  ceo: { name: 'CEO office', accent: '#d8b26a', carpet: '#4c3f52', wall: 'solid', text: 'A corner office with a meeting table, a library wall and a view over the gate.' },
  board: { name: 'Boardroom', accent: '#c9a35d', carpet: '#3e4757', wall: 'smoked', text: 'A long table, a video wall and seats for fourteen.' },
  executives: { name: 'Executive offices', accent: '#a9b8d8', carpet: '#4a5468', wall: 'glass', text: 'Private offices for the operations and technology leads.' },
  terrace: { name: 'Sky terrace', accent: '#6ee7b7', text: 'A roof garden with an outdoor bar and a helipad.' },
};

// Each wing lists its rooms from the lobby outward, with nominal widths that add up to 16.
const ground = { id: 'G', name: 'Welcome', left: [['reception', 6.5], ['cafe', 9.5]], right: [['security', 5], ['gallery', 11]] };
const upper = [
  { name: 'Infrastructure', left: [['servers', 16]], right: [['noc', 10], ['power', 6]] },
  { name: 'Games and coffee', left: [['gaming', 10], ['vr', 6]], right: [['lounge', 8], ['wellness', 8]] },
  { name: 'Executive', left: [['assistant', 6.5], ['ceo', 9.5]], right: [['board', 9], ['executives', 7]] },
];

const slug = name => 'dept-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rowsFor = count => count <= 3 ? 1 : count <= 6 ? 2 : 3;

function departmentRooms(departments) {
  const groups = new Map();
  departments.forEach((name, index) => {
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(index);
  });
  return [...groups].map(([name, indices], index) => {
    const key = name.toLowerCase();
    const [accent, carpet] = finishes[key] ?? otherFinishes[index % otherFinishes.length];
    const rows = rowsFor(indices.length), columns = Math.ceil(indices.length / rows);
    return { type: 'department', id: slug(name) || 'dept-' + index, name, indices, rows, columns, accent, carpet, wall: 'glass',
      text: departmentText[key] ?? 'The ' + name + ' team works here.', need: columns * pitchX + 1.5 };
  });
}

// Two rooms fit in each wing. A large department takes a whole wing.
function departmentStoreys(list, wing) {
  const wings = [];
  let open = null;
  for (const room of list) {
    if (room.need > wing / 2) { wings.push([[room, wing]]); continue; }
    if (open) { open.push([room, wing / 2]); open = null; }
    else { open = [[room, wing / 2]]; wings.push(open); }
  }
  if (open) open.push(['workshop', wing / 2]);
  if (!wings.length) wings.push([['workshop', wing]]);
  if (wings.length % 2) wings.push([['workshop', wing]]);
  const storeys = [];
  for (let i = 0; i < wings.length; i += 2) storeys.push({ name: 'Departments', left: wings[i], right: wings[i + 1] });
  return storeys;
}

export function buildingPlan(departments) {
  const list = departmentRooms(departments);
  const wing = Math.max(wingWidth, ...list.map(room => room.need));
  const half = core + wing;
  const programme = [ground, ...departmentStoreys(list, wing), ...upper];
  const levels = [], all = [], used = new Set();
  let y = 0;
  programme.forEach((storey, index) => {
    const height = index ? 4.3 : 5;
    const level = { index, id: index ? String(index) : 'G', name: storey.name, y, height, clear: height - .55, rooms: [] };
    for (const side of [-1, 1]) {
      const items = side < 0 ? storey.left : storey.right;
      const scale = wing / items.reduce((sum, [, width]) => sum + width, 0);
      let edge = core;
      items.forEach(([item, nominal], order) => {
        const width = nominal * scale;
        const spec = typeof item === 'string' ? { type: item, id: item, ...rooms[item] } : item;
        // Several storeys can have a workshop; keep every id unique.
        const id = used.has(spec.id) ? spec.id + '-' + index : spec.id;
        used.add(id);
        const x = side * (edge + width / 2);
        const room = { ...spec, id, level: index, side, order, x, z: (front + corridor[1]) / 2, width, depth: roomDepth,
          height: level.clear, corner: order === items.length - 1,
          door: { x: side * (edge + Math.min(1.7, width / 2)), width: 1.7 } };
        room.doorway = room.door.x - x;      // the same door, in room coordinates
        delete room.need;
        edge += width;
        level.rooms.push(room);
        all.push(room);
      });
    }
    levels.push(level);
    y += height;
  });
  const terrace = { type: 'terrace', id: 'terrace', ...rooms.terrace, level: levels.length, side: 0, x: 0, z: 0,
    width: half * 2, depth: front - rear, height: 0, door: { x: 0, width: 3 } };
  levels.push({ index: levels.length, id: 'R', name: 'Sky terrace', y, height: 0, clear: 0, rooms: [terrace], roof: true });

  const outside = [
    { type: 'gate', id: 'gate', ...rooms.gate, level: 0, outdoor: true, x: 0, z: site.gate, width: 24, depth: 8 },
    { type: 'forecourt', id: 'forecourt', ...rooms.forecourt, level: 0, outdoor: true, x: 0, z: 17.5, width: 26, depth: 14 },
    { type: 'hall', id: 'hall', ...rooms.hall, level: 0, x: 0, z: (pavilion.front + shaft.rear) / 2, width: core * 2, depth: pavilion.front - shaft.rear, height: levels[0].clear },
  ];
  const stops = [...outside, ...all, terrace];

  const seats = [];
  for (const room of all) {
    if (!room.indices) continue;
    const { indices, rows, columns } = room;
    const first = rows === 3 ? -1.95 : rows === 2 ? .15 : 1.35;
    indices.forEach((index, position) => {
      const row = Math.floor(position / columns), column = position % columns;
      const across = Math.min(columns, indices.length - row * columns);
      seats[index] = { room: room.id, level: room.level, y: levels[room.level].y, accent: room.accent,
        x: room.x + (column - (across - 1) / 2) * pitchX, z: room.z + first + row * pitchZ };
    });
  }
  return { levels, rooms: stops, stops, seats, half, wing, roof: y, top: y + 4.4 };
}

// Partitions and glass fronts of one storey, shared by the shell and by collision while walking.
// axis 'x': the wall runs along x at z = at. axis 'z': it runs along z at x = at.
export function partitions(plan, index) {
  const level = plan.levels[index];
  const { half } = plan;
  const list = [];
  const wall = (axis, at, from, to, finish, doors = []) => {
    if (to - from > .02) list.push({ axis, at, from, to, finish, doors, level: index });
  };
  if (level.roof) {
    for (const side of [-1, 1]) {
      wall('z', side * half, rear, front, 'rail');
      wall('x', side < 0 ? rear : front, -half, half, 'rail');
    }
    return list;
  }
  for (const side of [-1, 1]) {
    const own = level.rooms.filter(room => room.side === side);
    own.forEach((room, order) => {
      const left = room.x - room.width / 2, right = room.x + room.width / 2;
      wall('x', corridor[1], left, right, room.wall, [{ at: room.door.x, width: room.door.width, room: room.id }]);
      if (order) {
        const joined = index === 0 && side < 0;     // the café opens to the reception lounge
        wall('z', side < 0 ? right : left, corridor[1], front, 'solid', joined ? [{ at: 4.6, width: 3, open: true }] : []);
      }
    });
    // Lobby side of the wing: glass, with public openings in front of the speed gates on the ground floor.
    wall('z', side * core, corridor[1], shaft.rear, 'glass');
    wall('z', side * core, shaft.rear, shaft.front, 'solid');
    wall('z', side * core, shaft.front, front, 'glass', index ? [] : [{ at: 5.95, width: 1.7, open: true }]);
    wall('x', corridor[0], side < 0 ? -half : core, side < 0 ? -core : half, 'service');
    wall('z', side * half, rear, front, 'facade');
  }
  wall('x', corridor[0], -core, core, 'service');
  wall('x', rear, -half, half, 'back');
  if (index) {
    wall('x', front, -half, half, 'facade');
    wall('x', shaft.rear, shaft.half - shaft.x, shaft.x - shaft.half, 'rail');
  } else {
    wall('x', front, -half, -pavilion.half, 'facade');
    wall('x', front, pavilion.half, half, 'facade');
    for (const side of [-1, 1]) wall('z', side * pavilion.half, front, pavilion.front, 'facade');
    wall('x', pavilion.front, -pavilion.half, pavilion.half, 'facade', [{ at: 0, width: pavilion.door * 2, open: true }]);
  }
  return list;
}

// Solid footprints of the partitions: [x, z, width, depth], with gaps at the doors.
export function wallBlocks(plan, index) {
  const blocks = [], thickness = .18;
  for (const wall of partitions(plan, index)) {
    let from = wall.from;
    const push = (a, b) => {
      if (b - a < .03) return;
      blocks.push(wall.axis === 'x' ? [(a + b) / 2, wall.at, b - a, thickness] : [wall.at, (a + b) / 2, thickness, b - a]);
    };
    for (const door of [...wall.doors].sort((a, b) => a.at - b.at)) {
      push(from, door.at - door.width / 2);
      from = door.at + door.width / 2;
    }
    push(from, wall.to);
  }
  if (!plan.levels[index].roof) {
    // Elevator shafts are closed on three sides. Their doors are handled by the elevator.
    for (const side of [-1, 1]) {
      const x = side * shaft.x;
      blocks.push([x, shaft.front, shaft.half * 2, thickness], [x - shaft.half, (shaft.front + shaft.rear) / 2, thickness, shaft.front - shaft.rear],
        [x + shaft.half, (shaft.front + shaft.rear) / 2, thickness, shaft.front - shaft.rear]);
    }
  }
  if (!index) for (const x of [-2.4, -.8, .8, 2.4]) blocks.push([x, 3.6, .3, 1.5]);
  return blocks;
}

// Walkable graph. Rooms join the corridor at their doors; elevators join the storeys.
function network(plan) {
  const nodes = new Map(), links = new Map();
  const add = (id, level, x, z, y = plan.levels[level].y) => { nodes.set(id, { id, level, x, y, z }); links.set(id, []); };
  const join = (a, b, ride = false) => {
    const from = nodes.get(a), to = nodes.get(b);
    const cost = ride ? 6 + Math.abs(from.level - to.level) * 2 : Math.hypot(from.x - to.x, from.z - to.z);
    links.get(a).push({ to: b, cost, ride });
    links.get(b).push({ to: a, cost, ride });
  };
  const walkZ = (corridor[0] + corridor[1]) / 2;
  plan.levels.forEach((level, i) => {
    add('lift' + i, i, -shaft.x, shaft.rear - .95);
    if (level.roof) {
      add('lobby' + i, i, 0, -.4);
      add('in:terrace', i, 0, 4.6);
      join('lift' + i, 'lobby' + i);
      join('lobby' + i, 'in:terrace');
    } else {
      add('lobby' + i, i, 0, 0);
      add('spine' + i, i, 0, walkZ);
      join('lobby' + i, 'spine' + i);
      join('lift' + i, 'lobby' + i);
      for (const side of [-1, 1]) {
        let previous = 'spine' + i;
        for (const room of level.rooms.filter(item => item.side === side)) {
          add('out:' + room.id, i, room.door.x, walkZ);
          add('in:' + room.id, i, room.door.x, corridor[1] + .95);
          join(previous, 'out:' + room.id);
          join('out:' + room.id, 'in:' + room.id);
          previous = 'out:' + room.id;
        }
      }
    }
    for (let j = 0; j < i; j++) join('lift' + j, 'lift' + i, true);
  });
  const G = site.level;
  add('street', 0, site.walk, site.street, G);
  add('in:gate', 0, site.walk, site.gate - 2.6, G);
  add('bend', 0, site.fountain.radius + 1.9, site.fountain.z + 1, G);
  add('in:forecourt', 0, 1.2, 12.9, G);
  add('in:hall', 0, 0, 8.6);
  add('lane', 0, 0, 5.9);
  add('gates', 0, 0, 3.6);
  for (const [a, b] of [['street', 'in:gate'], ['in:gate', 'bend'], ['bend', 'in:forecourt'], ['in:forecourt', 'in:hall'], ['in:hall', 'lane'], ['lane', 'gates'], ['gates', 'lobby0']]) join(a, b);
  for (const id of ['reception', 'security']) {
    const room = plan.rooms.find(item => item.id === id);
    if (!room) continue;
    add('side:' + id, 0, room.side * (core + .9), 5.95);
    join('lane', 'side:' + id);
    join('side:' + id, 'in:' + id);
  }
  return { nodes, links };
}

// Shortest walk between two rooms: a list of legs, { ride: false, points } or { ride: true, from, to }.
export function routeBetween(plan, from, to) {
  const graph = plan.graph ??= network(plan);
  const start = graph.nodes.has(from) ? from : 'in:' + from, end = graph.nodes.has(to) ? to : 'in:' + to;
  if (!graph.nodes.has(start) || !graph.nodes.has(end)) return [];
  const best = new Map([[start, 0]]), previous = new Map(), open = new Set([start]);
  while (open.size) {
    let current = null;
    for (const id of open) if (current === null || best.get(id) < best.get(current)) current = id;
    open.delete(current);
    if (current === end) break;
    for (const { to: next, cost, ride } of graph.links.get(current)) {
      const total = best.get(current) + cost;
      if (total >= (best.get(next) ?? Infinity)) continue;
      best.set(next, total);
      previous.set(next, { id: current, ride });
      open.add(next);
    }
  }
  const legs = [];
  let id = end;
  const steps = [{ id }];
  while (previous.has(id)) { const step = previous.get(id); steps[0].ride = step.ride; id = step.id; steps.unshift({ id }); }
  for (const { id: nodeId, ride } of steps) {
    const { level, x, y, z } = graph.nodes.get(nodeId);
    if (ride) { legs.push({ ride: true, from: legs.at(-1).level, to: level }); legs.push({ ride: false, level, points: [[x, y, z]] }); }
    else if (!legs.length) legs.push({ ride: false, level, points: [[x, y, z]] });
    else legs.at(-1).points.push([x, y, z]);
  }
  return legs;
}

// The network point where a walk starts for somebody at a position on a storey.
export function nearestNode(plan, level, x, z) {
  const graph = plan.graph ??= network(plan), room = placeAt(plan, level, x, z);
  if (room && graph.nodes.has('in:' + room.id)) return 'in:' + room.id;
  let best = null, closest = Infinity;
  for (const node of graph.nodes.values()) {
    const distance = Math.hypot(node.x - x, node.z - z);
    if (node.level === level && distance < closest) { closest = distance; best = node.id; }
  }
  return best;
}

// The named place at a position on a storey, for the "You are here" label and the map.
export function placeAt(plan, index, x, z) {
  const level = plan.levels[index];
  if (!level) return null;
  if (level.roof) return level.rooms[0];
  const inside = room => Math.abs(x - room.x) <= room.width / 2 && Math.abs(z - room.z) <= room.depth / 2;
  const room = level.rooms.find(inside);
  if (room) return room;
  if (index === 0 && z > shaft.rear) {
    if (z <= pavilion.front && Math.abs(x) <= core) return plan.rooms.find(item => item.id === 'hall');
    if (z > front) return plan.rooms.find(item => item.id === (z > 22.5 ? 'gate' : 'forecourt'));
  }
  return null;
}
