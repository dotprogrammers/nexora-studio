import { core, corridor, doorHeight, front, partitions, pavilion, rear, shaft, slab } from './program.js';
import { palette } from './props.js';
import { serviceStrip, stairwell } from './service.js';

// Architecture of one storey: slab and edge band, floor finishes, ceilings, partitions, glass
// facades, the entrance pavilion and the roof edge. The rear service strip is in service.js.
const { walnut, brass, violet, cyan, pink, oak } = palette;
const low = 1.05, drop = .55;      // height of a wall in an opened storey; depth of the slab and ceiling zone
const white = '#ece7df', stone = '#e6e0d5', frame = '#2c3340', pane = '#cfe8f2', lamp = '#fff2d8', kick = '#3a3f49', fin = '#94694a';
const lift = shaft.x - shaft.half;

export const blend = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const brand = t => t < .5 ? blend(violet, cyan, t * 2) : blend(cyan, pink, t * 2 - 1);

// Boxes from corner to corner. Without a layer a box is cut at the height of an opened storey:
// the lower piece always shows, the upper piece hides with the tall walls.
function draft(kit) {
  const layers = { base: kit.part, high: kit.high.part, ceiling: kit.ceiling.part, fine: kit.fine.part };
  const box = (layer, x0, x1, y0, y1, z0, z1, tint, mode, shape = 'box') => {
    if (!layer) {
      if (y0 < low) box('base', x0, x1, y0, Math.min(y1, low), z0, z1, tint, mode, shape);
      if (y1 > low) box('high', x0, x1, Math.max(y0, low), y1, z0, z1, tint, mode, shape);
      return;
    }
    const sx = Math.abs(x1 - x0), sy = y1 - y0, sz = Math.abs(z1 - z0);
    if (sx < .002 || sy < .002 || sz < .002) return;
    layers[layer](null, shape, tint, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [sx, sy, sz], null, mode);
  };
  // The same along a wall: a..b along it, d0..d1 across it, counted towards `out`.
  const along = (wall, out = 1) => (layer, a, b, y0, y1, d0, d1, tint, mode, shape) => wall.axis === 'x'
    ? box(layer, a, b, y0, y1, wall.at + out * d0, wall.at + out * d1, tint, mode, shape)
    : box(layer, wall.at + out * d0, wall.at + out * d1, y0, y1, a, b, tint, mode, shape);
  return { box, along, layers };
}

// Glass partition: floor channel, clear or smoked glass with a frosted band, slim posts and a head rail.
function glazing(put, a, b, top, dark = false, bay = 2.3) {
  if (b - a < .02) return;
  put('base', a, b, 0, .09, -.05, .05, frame, 'hardware');
  put(null, a, b, .09, top - .07, -.015, .015, dark ? '#2b3350' : pane, dark ? 'smoked' : 'glass');
  put('high', a, b, top - .07, top, -.05, .05, frame, 'hardware');
  put('high', a, b, 1.2, 1.56, -.022, .022, dark ? '#8fa0c8' : '#f3f7f8', 'smoked');
  for (let n = Math.max(1, Math.round((b - a) / bay)), i = 0; i <= n; i++) {
    const x = a + (b - a) * i / n;
    put(null, x - .025, x + .025, .09, top - .07, -.04, .04, frame, 'hardware');
  }
}

// Glass facade: sill, glass, head, graphite mullions and timber fins on the outside.
function curtain(put, a, b, top, bays, fins = false) {
  if (b - a < .05) return;
  put('base', a, b, 0, .1, -.07, .07, frame, 'hardware');
  put(null, a, b, .1, top, -.02, .02, pane, 'glass');
  put('high', a, b, top - .08, top, -.07, .07, frame, 'hardware');
  for (let i = 0; i <= bays; i++) {
    const x = a + (b - a) * i / bays;
    put(null, x - .03, x + .03, .1, top - .08, -.07, .07, frame, 'hardware');
    if (fins && i && i < bays) put(null, x - .04, x + .04, .02, top, .1, .5, fin, 'wood');
  }
}

// Slab, edge band with its light strip, and the stone columns.
function structure({ box, level, index, half }) {
  const roof = level.roof, T = level.height;
  const deck = (x0, x1, z0, z1) => box('base', x0, x1, -slab, 0, z0, z1, '#cdc8c0', 'floor');
  deck(-half, -core, rear, front);
  deck(core, half, rear, front);
  if (!index) deck(-core, core, rear, front);
  else if (roof) deck(-core, core, rear, shaft.rear);
  else {
    // Open at the atrium, and at the stairwell where the stair arrives from below.
    deck(-core, stairwell.x0, rear, shaft.rear);
    deck(stairwell.x1, core, rear, shaft.rear);
    deck(stairwell.x0, stairwell.x1, corridor[0], shaft.rear);
  }
  // A dark plinth at the ground; above it a pale band that also hides the ceiling zone below.
  const y0 = index ? -drop : -.42, y1 = roof ? .16 : index ? .02 : 0, out = index ? .3 : .12, tint = index ? stone : '#8b8680';
  const edge = (x0, x1, z0, z1) => box('base', x0, x1, y0, y1, z0, z1, tint, 'stone');
  const strip = (x0, x1, z0, z1, color) => box('base', x0, x1, y0 + .08, y0 + (roof ? .2 : .15), z0, z1, color, 'light');
  // Above the first floor the atrium glass runs past the slab.
  for (const [a, b] of index > 1 && !roof ? [[-half, -core], [core, half]] : [[-half, half]]) {
    edge(a, b, front, front + out);
    for (let n = Math.round((b - a) / 3.5), i = 0; index && i < n; i++) {
      const p = a + (b - a) * i / n, q = a + (b - a) * (i + 1) / n;
      strip(p, q, front + out, front + out + .02, brand(((p + q) / 2 + half) / half / 2));
    }
  }
  edge(-half, half, rear - out, rear);
  for (const side of [-1, 1]) {
    edge(side * half, side * (half + out), rear, front);
    if (index) strip(side * (half + out), side * (half + out + .02), rear, front, side < 0 ? violet : pink);
  }
  if (roof) {
    for (const x of [-half, half]) for (const z of [rear, front]) box('base', x - .49, x + .49, y0, y1 + .04, z - .49, z + .49, stone, 'stone');
    return;
  }
  if (index) {
    // Balcony and room edges inside the atrium.
    box('base', -lift, lift, -drop, .02, shaft.rear, shaft.rear + .12, stone, 'stone');
    box('base', -lift, lift, -drop + .08, -drop + .13, shaft.rear + .12, shaft.rear + .14, cyan, 'light');
    for (const side of [-1, 1]) box('base', side * (core - .12), side * core, -drop, .02, shaft.rear, front, stone, 'stone');
  }
  const foot = index ? 0 : -.42;
  for (const side of [-1, 1]) {
    for (const z of [rear, front]) box(null, side * half - .45, side * half + .45, foot, T, z - .45, z + .45, stone, 'stone');
    box(null, side * core - .28, side * core + .28, foot, T, front - .1, front + .42, stone, 'stone');
  }
}

const boards = { cafe: '#cfa172', lounge: '#bd8a5c', assistant: '#a9764f', ceo: '#a06c47', board: '#99684a', executives: '#a9764f' };
const tiles = new Set(['servers', 'power']), rubber = new Set(['gaming', 'vr', 'wellness']);

// Room floor with a border: timber boards, raised tiles, rubber or carpet. Furniture starts at y = .03.
function roomFloor({ box }, room) {
  const x0 = room.x - room.width / 2 + .09, x1 = room.x + room.width / 2 - .09, z0 = corridor[1] + .09, z1 = front - .08, inset = .24;
  const tone = room.carpet ?? '#6b6f78', wood = boards[room.type];
  box('base', x0, x1, 0, .018, z0, z1, wood ? blend(wood, '#2a1a10', .5) : blend(tone, '#14161c', .42), wood ? 'wood' : 'floor');
  const a = x0 + inset, b = x1 - inset, c = z0 + inset, e = z1 - inset;
  if (wood) {
    for (let n = Math.round((e - c) / .75), i = 0; i < n; i++) {
      box('base', a, b, 0, .026, c + (e - c) * i / n, c + (e - c) * (i + 1) / n, blend(wood, i % 2 ? '#ffffff' : '#3a2416', .05 + (i % 3) * .05), 'parquet');
    }
  } else if (tiles.has(room.type)) {
    box('base', a, b, 0, .026, c, e, tone, 'gloss');
    const joint = blend(tone, '#ffffff', .22);
    for (let x = a + 1.2; x < b - .3; x += 1.2) box('fine', x - .012, x + .012, .026, .029, c, e, joint, 'hardware');
    for (let z = c + 1.2; z < e - .3; z += 1.2) box('fine', a, b, .026, .029, z - .012, z + .012, joint, 'hardware');
  } else if (rubber.has(room.type)) {
    box('base', a, b, 0, .026, c, e, tone, 'floor');
    const line = blend(room.accent, tone, .35);
    for (const z of [c + .6, e - .6]) box('base', a + .6, b - .6, .026, .029, z - .025, z + .025, line);
    for (const x of [a + .6, b - .6]) box('base', x - .025, x + .025, .026, .029, c + .6, e - .6, line);
  } else box('base', a, b, 0, .026, c, e, tone, 'carpet');
  box('base', room.door.x - .85, room.door.x + .85, 0, .024, corridor[1] - .1, corridor[1] + .1, brass, 'hardware');
}

// Polished stone in the lobby and corridor, with dark margins and a brass line to the elevators.
function floors(d) {
  const { box, level, index, half } = d, service = '#b9b4ab';
  box('base', -core, core, 0, .02, corridor[0], index ? shaft.rear : front, '#ddd7cd', 'stone');
  for (const [a, b] of index ? [[-core, stairwell.x0], [stairwell.x1, core]] : [[-core, core]]) box('base', a, b, 0, .02, rear, corridor[0], service, 'floor');
  for (const side of [-1, 1]) {
    box('base', side * core, side * half, 0, .02, corridor[0], corridor[1], '#d3cdc2', 'stone');
    box('base', side * core, side * half, 0, .02, rear, corridor[0], service, 'floor');
    for (const z of [corridor[0] + .08, corridor[1] - .2]) box('base', side * core, side * half, .02, .023, z, z + .1, '#8f8a84', 'stone');
    for (let x = core + 2.4; x < half - 1; x += 2.4) box('fine', side * x - .01, side * x + .01, .02, .023, corridor[0] + .18, corridor[1] - .2, '#b3ada3', 'stone');
  }
  const line = (x0, x1, z0, z1) => box('base', x0, x1, .02, .025, z0, z1, brass, 'hardware');
  const walk = (corridor[0] + corridor[1]) / 2, call = shaft.rear - .95;
  line(-half + 1.2, half - 1.2, walk - .025, walk + .025);
  line(-.025, .025, walk, call);
  line(-shaft.x, shaft.x, call - .025, call + .025);
  for (const side of [-1, 1]) line(side * shaft.x - .025, side * shaft.x + .025, call, shaft.rear - .2);
  for (const room of level.rooms) roomFloor(d, room);
}

const dim = new Set(['gaming', 'vr', 'noc']);

// Flat ceilings in unlit pale panels: a darker margin, a glowing joint around the centre panel,
// downlights along the long sides and slim lamps in between. Lit surfaces would turn brown facing down.
function ceilings(d) {
  const { box, layers, level, index, half, H } = d;
  const plain = (x0, x1, z0, z1, tint = '#d6d2ca') => box('ceiling', x0, x1, H, H + .1, z0, z1, tint, 'light');
  const spot = (x, z, tint = lamp) => layers.ceiling(null, 'disc', tint, [x, H - .005, z], [.2, .2, 1], [Math.PI / 2, 0, 0], 'light');
  const field = (x0, x1, z0, z1, dark = false, accent = lamp, lamps = true) => {
    const glow = dark ? accent : lamp, m = .62;
    plain(x0, x1, z0, z1, dark ? '#262a35' : '#d3cfc7');
    box('ceiling', x0 + m, x1 - m, H - .012, H, z0 + m, z1 - m, dark ? '#1d2029' : '#e3dfd7', 'light');
    for (const z of [z0 + m, z1 - m]) box('ceiling', x0 + m - .04, x1 - m + .04, H - .018, H, z - .04, z + .04, glow, 'light');
    for (const x of [x0 + m, x1 - m]) box('ceiling', x - .04, x + .04, H - .018, H, z0 + m, z1 - m, glow, 'light');
    const n = Math.max(2, Math.round((x1 - x0) / 2)), step = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + .5) * step;
      for (const z of [z0 + .3, z1 - .3]) spot(x, z, dark ? '#8d93a8' : lamp);
      if (lamps && i % 2 === 0) for (const t of [.34, .68]) box('ceiling', x - .8, x + .8, H - .02, H - .01, z0 + (z1 - z0) * t - .045, z0 + (z1 - z0) * t + .045, glow, 'light');
    }
  };
  for (const room of level.rooms) field(room.x - room.width / 2, room.x + room.width / 2, corridor[1], front, dim.has(room.type), room.accent);
  field(-core, core, corridor[0], shaft.rear, false, lamp, false);
  const walk = (corridor[0] + corridor[1]) / 2;
  for (const side of [-1, 1]) {
    plain(side * core, side * half, corridor[0], corridor[1]);
    plain(side * core, side * half, rear, corridor[0], '#cfcbc3');
    // One broken line of light along the corridor, and a few downlights over the service rooms.
    for (let n = Math.round((half - core) / 3.2), i = 0; i < n; i++) {
      const x = side * (core + (i + .5) * (half - core) / n);
      box('ceiling', x - 1.2, x + 1.2, H - .015, H, walk - .05, walk + .05, lamp, 'light');
      if (i % 2) spot(x, (rear + corridor[0]) / 2);
    }
  }
  // The stair passes through the ceiling of every storey but the top one.
  const top = index === d.plan.levels.length - 2;
  for (const [a, b] of top ? [[-core, core]] : [[-core, stairwell.x0], [stairwell.x1, core]]) plain(a, b, rear, corridor[0], '#cfcbc3');
}

// Timber and fabric panels with light slots, on the corridor side of a solid room wall.
function panels(face, a, b, H, accent) {
  face('base', a, b, .1, low, .08, .1, walnut, 'wood');
  const n = Math.max(1, Math.round((b - a) / 1.15)), w = (b - a) / n, fabric = blend(accent, '#8d8983', .6);
  for (let i = 0; i < n; i++) {
    const x = a + i * w, cloth = i % 3 === 1;
    face('high', x + .04, x + w - .04, low + .1, H - .42, .08, .105, cloth ? fabric : oak[i % 2 ? 4 : 0], cloth ? 'fabric' : 'wood');
    if (i && i % 3 === 0) face('high', x - .022, x + .022, low + .1, H - .42, .08, .092, lamp, 'light');
  }
}

// A pair of sliding glass leaves standing open, and the name plate beside them. Both are on the
// corridor side, because the rooms dress their own side of the wall.
function doorSet({ kit, level }, wall, face, gap, room) {
  const a = gap.at - gap.width / 2, b = gap.at + gap.width / 2, dir = room.side, wide = gap.width / 2, top = doorHeight - .03;
  for (const [edge, s] of [[a + .08, -1], [b - .08, 1]]) {
    face(null, edge, edge + s * wide, .04, top, .12, .15, pane, 'glass');
    face(null, edge - .022, edge + .022, .04, top, .115, .155, frame, 'hardware');
    face('high', edge + s * .1, edge + s * .14, 1.12, 1.62, .155, .19, brass, 'hardware');
  }
  face('high', a + .06 - wide, b - .06 + wide, top, doorHeight + .08, .11, .18, frame, 'hardware');
  const x = gap.at + dir * (gap.width / 2 + 1.42), floor = level.id === 'G' ? 'GROUND FLOOR' : 'LEVEL ' + level.id;
  face('high', x - .5, x + .5, 1.39, 1.87, .08, .11, '#1b2029', 'gloss', 'bevel');
  kit.high.decal(null, {
    key: 'plate-' + room.id, size: [512, 228], at: [x, 1.63, wall.at - .114], scale: [.92, .41], rotation: [0, Math.PI, 0],
    draw(c, w, h) {
      c.fillStyle = '#1b2029'; c.fillRect(0, 0, w, h);
      c.fillStyle = room.accent; c.fillRect(0, 0, 16, h);
      c.font = '600 36px system-ui, sans-serif'; c.letterSpacing = '5px'; c.fillText(floor, 46, 76);
      c.fillStyle = '#f4f1ea'; c.font = '700 60px system-ui, sans-serif'; c.letterSpacing = '0px'; c.fillText(room.name, 46, 156, w - 76);
      c.fillStyle = brass; c.fillRect(46, 188, 96, 5);
    },
  });
}

// Inside wall: warm white with skirting and a timber cap, or glass. Doors get a graphite frame.
function partition(d, wall) {
  const { H, level } = d, put = d.along(wall), face = d.along(wall, -1);
  const clear = wall.finish !== 'solid', dark = wall.finish === 'smoked';
  const corridorSide = wall.axis === 'x' && wall.at === corridor[1], behindLift = !clear && Math.abs(wall.at) === core;
  const body = (layer, a, b, y0, y1) => clear
    ? put(layer, a, b, y0, y1, -.015, .015, dark ? '#2b3350' : pane, dark ? 'smoked' : 'glass')
    : put(layer, a, b, y0, y1, -.08, .08, behindLift ? walnut : white, behindLift ? 'wood' : 'solid');
  const accent = level.rooms.find(room => room.id === wall.doors[0]?.room)?.accent ?? '#8d8983';
  const span = (a, b) => {
    if (b - a < .02) return;
    if (clear) return glazing(put, a, b, H, dark);
    body(null, a, b, .1, H);
    put('base', a, b, 0, .1, -.1, .1, kick);
    put('base', a, b, low, low + .035, -.1, .1, oak[4], 'wood');
    if (corridorSide) panels(face, a, b, H, accent);
  };
  let from = wall.from;
  for (const gap of [...wall.doors].sort((m, n) => m.at - n.at)) {
    const a = gap.at - gap.width / 2, b = gap.at + gap.width / 2, top = doorHeight + .08;
    span(from, a - .03);      // walls end inside the door frame
    from = b + .03;
    for (const [p, q] of [[a - .06, a], [b, b + .06]]) put(null, p, q, 0, top, -.11, .11, frame, 'hardware');
    put('high', a - .06, b + .06, doorHeight, top, -.11, .11, frame, 'hardware');
    body('high', a - .03, b + .03, top, H);
    const room = level.rooms.find(item => item.id === gap.room);
    if (room) doorSet(d, wall, face, gap, room);
  }
  span(from, wall.to);
}

const walls = {
  solid: partition, glass: partition, smoked: partition,
  service() {},                      // built with the rooms behind it, in service.js
  // Glass balustrade with a brass handrail.
  rail({ along }, wall) {
    const put = along(wall), { from, to } = wall;
    put('base', from, to, 0, .08, -.04, .04, frame, 'hardware');
    put('base', from, to, .08, 1, -.015, .015, pane, 'glass');
    put('base', from, to, 1, 1.05, -.035, .035, brass, 'hardware');
    for (let n = Math.max(1, Math.round((to - from) / 2.8)), i = 0; i <= n; i++) {
      const x = from + (to - from) * i / n;
      put('base', x - .02, x + .02, .08, 1, -.03, .03, frame, 'hardware');
    }
  },
  facade(d, wall) {
    const { plan, level, index, half, H } = d;
    if (wall.axis === 'x' && wall.at === front) {
      const put = d.along(wall), wing = half - core, bays = Math.round(wing / 2);
      // The atrium bay is one tall sheet of glass up to the roof edge.
      const tall = index && !plan.levels[index + 1].roof ? level.height : H;
      const a = Math.max(wall.from, -core), b = Math.min(wall.to, core);
      curtain(put, wall.from, Math.min(wall.to, -core), H, bays, true);
      curtain(put, Math.max(wall.from, core), wall.to, H, bays, true);
      curtain(put, a, b, tall, Math.max(1, Math.round((b - a) / 2.5)));
    } else if (Math.abs(wall.at) === half) {
      // Side: stone beside the service rooms, a window at the end of the corridor, glass beside the corner room.
      const put = d.along(wall, Math.sign(wall.at));
      put(null, rear, corridor[0], 0, H, -.1, .16, stone, 'stone');
      for (let i = 0; i < 4; i++) put('high', rear + .75 + i * .4, rear + .87 + i * .4, low + .25, H - .3, .16, .26, fin, 'wood');
      curtain(put, corridor[0], corridor[1], H, 1);
      curtain(put, corridor[1], front, H, 3, true);
    }
  },
  // Rear: stone with a row of windows between timber-clad piers.
  back({ along, H }, wall) {
    const put = along(wall, -1), head = H - .55, slot = stairwell.x0 - 1;
    const run = (from, to) => {
      const n = Math.max(1, Math.round((to - from) / 3)), w = (to - from) / n;
      put('base', from, to, 0, low, -.1, .12, stone, 'stone');
      put('base', from, to, low - .04, low, -.13, .16, frame, 'hardware');
      put('high', from, to, head, H, -.1, .12, stone, 'stone');
      for (let i = 0; i <= n; i++) {
        const x = from + i * w, a = Math.max(from, x - .5), b = Math.min(to, x + .5), washroom = x > 0 && x < core - 1;
        put('high', a, b, low, head, -.1, .12, stone, 'stone');
        put('high', a + .06, b - .06, low + .08, head - .08, .12, .17, fin, 'wood');
        if (i < n) put('high', x + .5, x + w - .5, low, head, -.01, .03, washroom ? '#eef3f5' : '#bcd9e8', washroom ? 'smoked' : 'glass');
      }
    };
    // The staircase shows through one tall sheet of glass.
    run(wall.from, slot);
    curtain(put, slot, stairwell.x1, H, 2);
    run(stairwell.x1, wall.to);
  },
};

// Entrance pavilion: stone piers and a deep canopy, a glass box and automatic sliding doors in a walnut portal.
function entrance(d) {
  const { box, kit, layers } = d, half = pavilion.half, z = pavilion.front, top = pavilion.height - .2, head = 2.72, post = pavilion.door + .22;
  box('base', -half - .5, half + .5, -.42, .02, front, z + 1.3, '#ddd7cd', 'stone');
  box('base', -half - 1, half + 1, -.42, -.05, z + 1.3, z + 1.75, '#cfc9be', 'stone');
  box('base', -1.4, 1.4, .02, .026, z - 1.05, z - .12, kick, 'carpet');
  for (const side of [-1, 1]) {
    box(null, side * (half - .25), side * (half + .3), 0, pavilion.height + .15, z - .3, z + .45, stone, 'stone');
    box(null, side * (half - .01), side * (half + .06), .5, top - .5, z + .45, z + .47, lamp, 'light');
    // Side glass and the side lights of the front.
    box('base', side * half - .05, side * half + .05, .02, .1, front + .42, z - .3, frame, 'hardware');
    box(null, side * half - .02, side * half + .02, .1, top, front + .42, z - .3, pane, 'glass');
    box('base', side * post, side * (half - .25), .02, .1, z - .05, z + .05, frame, 'hardware');
    box(null, side * post, side * (half - .25), .1, top, z - .02, z + .02, pane, 'glass');
    box(null, side * pavilion.door, side * post, 0, head, z - .2, z + .2, '#6b4630', 'wood');
    box(null, side * (pavilion.door - .02), side * pavilion.door, .02, head, z - .21, z + .21, brass, 'hardware');
    // Roof frame; the middle stays glass so the hall shows from above.
    box('high', side * (half - .7), side * (half + .5), top, pavilion.height + .15, front + .3, z + 1.3, stone, 'stone');
    box('high', side * 1.25 - .05, side * 1.25 + .05, top + .02, top + .2, front + .3, z - .4, frame, 'hardware');
  }
  box('high', -half + .7, half - .7, top, pavilion.height + .15, z - .4, z + 1.3, stone, 'stone');
  box('high', -half + .7, half - .7, top + .1, top + .14, front + .3, z - .4, '#bfe3ef', 'glass');
  box('high', -half - .3, half + .3, top - .05, top, z - .3, z + 1.2, walnut, 'wood');
  for (let i = 0; i < 5; i++) {
    layers.high(null, 'disc', lamp, [(i - 2) * 1.7, top - .055, z + .65], [.22, .22, 1], [Math.PI / 2, 0, 0], 'light');
    if (i < 4) box('high', -half - .5 + i * (half + .5) / 2, -half - .5 + (i + 1) * (half + .5) / 2, top + .08, top + .14, z + 1.3, z + 1.32, brand(.12 + i * .25), 'light');
  }
  // Portal head with the name, and glass above it.
  box('high', -post, post, head, head + .52, z - .2, z + .2, '#6b4630', 'wood');
  box('high', -post, post, head - .02, head, z - .21, z + .21, brass, 'hardware');
  box('high', -post, post, head + .52, top, z - .02, z + .02, pane, 'glass');
  kit.high.decal(null, {
    key: 'entrance-name', size: [768, 128], at: [0, head + .26, z + .205], scale: [2.4, .4], transparent: true,
    draw(c, w, h) {
      c.clearRect(0, 0, w, h);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff6e6';
      c.font = '600 76px system-ui, sans-serif'; c.letterSpacing = '26px'; c.fillText('WELCOME', w / 2 + 13, h / 2 + 4);
    },
  });
  const leaves = [-1, 1].map(side => {
    const leaf = kit.object(null, [side * .75, 0, z - .07], 0, true);
    for (const [layer, y0, y1] of [['base', .03, low], ['high', low, head - .03]]) {
      layers[layer](leaf, 'box', pane, [0, (y0 + y1) / 2, 0], [1.5, y1 - y0, .03], null, 'glass');
      for (const x of [-.73, .73]) layers[layer](leaf, 'box', frame, [x, (y0 + y1) / 2, 0], [.045, y1 - y0, .05], null, 'hardware');
    }
    layers.high(leaf, 'box', brass, [-side * .62, 1.35, .04], [.03, .6, .03], null, 'hardware');
    return leaf;
  });
  // The doors rest open in the overview. Around a visitor they slide open for everyone who walks up to them.
  let open = 1;
  kit.animate((time, delta, context) => {
    const p = context?.visitor, near = !p || (p.y < 4 && Math.hypot(p.x, p.z - z) < 7) || context.walkers.some(w => Math.hypot(w.x, w.z - z) < 2.9);
    open += ((near ? 1 : 0) - open) * (1 - Math.exp(-3.5 * delta));
    leaves.forEach((leaf, i) => { leaf.position.x = (i ? 1 : -1) * (.75 + open * 1.48); });
  });
}

// NEXORA in box strokes: bright faces on dark returns, so it reads against sky and building alike.
const letters = {
  N: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 1, 0]],
  E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, .5, .8, .5], [0, 0, 1, 0]],
  X: [[0, 0, 1, 1], [0, 1, 1, 0]],
  O: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 1, 1], [0, 0, 1, 0]],
  R: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, .5], [0, .5, 1, .5], [.4, .5, 1, 0]],
  A: [[0, 0, .5, 1], [.5, 1, 1, 0], [.2, .36, .8, .36]],
};
function sign({ layers }, y, z, size) {
  const wide = size * .62, stroke = size * .14, pitch = wide + stroke + size * .2, rise = size - stroke;
  [...'NEXORA'].forEach((letter, i) => {
    const left = (i - 2.5) * pitch - wide / 2;
    for (const [u0, v0, u1, v1] of letters[letter]) {
      const dx = (u1 - u0) * wide, dy = (v1 - v0) * rise, length = Math.hypot(dx, dy) + (dx && dy ? 0 : stroke);
      const at = [left + (u0 + u1) / 2 * wide, y + stroke / 2 + (v0 + v1) / 2 * rise, z], turn = [0, 0, Math.atan2(-dx, dy)];
      layers.base(null, 'box', '#1d2230', at, [stroke + .1, length + .1, .3], turn, 'gloss');
      layers.base(null, 'box', '#fff7e8', [at[0], at[1], z + .13], [stroke, length, .06], turn, 'light');
    }
  });
  return pitch * 2.5 + wide / 2 + stroke;      // half width of the word
}

// Roof: pavers and a timber deck, a walkable skylight over the atrium, and the sign on the front edge.
function crown(d) {
  const { box, kit, half } = d, paver = '#d9d3c8', joint = '#aaa49b';
  box('base', -core, core, 0, .02, rear, shaft.rear, paver, 'stone');
  for (const z of [rear + .15, front - .5]) box('base', -half + .15, half - .15, .02, .024, z, z + .35, joint, 'stone');
  for (let z = rear + 2.6; z < 2; z += 2.1) box('base', -half + .5, half - .5, .02, .023, z - .012, z + .012, joint, 'stone');
  for (const side of [-1, 1]) {
    box('base', side * core, side * half, 0, .02, rear, front, paver, 'stone');
    for (let i = 0; i < 8; i++) box('base', side * (core + .5), side * (half - 1), .02, .028, 2.5 + i * .52, 3.02 + i * .52, blend('#b98556', i % 2 ? '#ffffff' : '#3a2416', .05 + (i % 3) * .05), 'parquet');
    for (let x = core; x < half - .5; x += 3.2) box('base', side * x - .012, side * x + .012, .02, .023, rear + .5, 2.5, joint, 'stone');
    box('base', side * (half - .5), side * (half - .15), .02, .024, rear + .5, front - .5, joint, 'stone');
    box('base', side * lift, side * core, -.05, -.005, shaft.front, front, '#bfe3ef', 'glass');
  }
  box('base', -lift, lift, -.05, -.005, shaft.rear, front, '#bfe3ef', 'glass');
  for (const x of [-lift, 0, lift]) box('base', x - .06, x + .06, -.24, 0, x ? shaft.front : shaft.rear, front, frame, 'hardware');
  box('base', -core, core, -.24, 0, shaft.front - .06, shaft.front + .06, frame, 'hardware');
  box('base', -lift, lift, -.3, 0, shaft.rear - .1, shaft.rear + .02, frame, 'hardware');
  const reach = sign(d, .5, front + .22, 2.2);
  box('base', -reach - .3, reach + .3, .16, .5, front + .04, front + .4, '#1d2230', 'gloss');
  for (let i = 0; i < 6; i++) box('base', (i - 3) * (reach + .3) / 3, (i - 2) * (reach + .3) / 3, .28, .34, front + .4, front + .42, brand(.1 + i * .16), 'light');
  for (const x of [-reach, -lift, lift, reach]) kit.rod(null, frame, [x, 2.5, front + .1], [x, .05, front - 1.5], .04, 'hardware');
}

export function storeyShell(kit, plan, index) {
  const level = plan.levels[index], d = { ...draft(kit), kit, plan, level, index, half: plan.half, H: level.clear, glazing, blend };
  structure(d);
  for (const wall of partitions(plan, index)) walls[wall.finish]?.(d, wall);
  if (level.roof) return crown(d);
  floors(d);
  ceilings(d);
  if (!index) entrance(d);
  serviceStrip(d);
}
