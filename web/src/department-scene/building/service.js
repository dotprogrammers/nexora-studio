import { core, corridor, rear } from './program.js';
import { palette, planter, stool } from './props.js';

// The rear service strip (z -7..-4.4) and the corridor wall in front of it: the staircase and washrooms
// behind the lobby; phone booths, a print point, lockers, a pantry and storage along the wings;
// benches, art, wall lights and signs in the corridor. None of these are tour rooms.
export const stairwell = { x0: -3.9, x1: -.6 };      // open in every slab above the ground floor
const { walnut, brass, oak, violet, cyan, pink, cream } = palette;
const low = 1.05, white = '#ece7df', frame = '#2c3340', pane = '#cfe8f2', lamp = '#fff2d8', kick = '#3a3f49', ink = '#1b2029';
const wallZ = corridor[0], back = rear + .12, inside = wallZ - .08, walk = (corridor[0] + corridor[1]) / 2;
const accents = [violet, cyan, pink];

// Each wing from the lobby outward: [room, width, options]. A wider wing ends in a longer plain wall.
const wings = {
  [-1]: [['door', 1.3, { label: 'Stairs', glass: true }], ['booth', 1.5], ['booth', 1.5], ['booth', 1.5], ['plain', 2.2], ['print', 3.4], ['lockers', 4.6]],
  1: [['door', 1.3, { label: 'Washrooms' }], ['pantry', 5.6], ['plain', 2.2], ['store', 3.4], ['booth', 1.5], ['booth', 1.5], ['plain', .5]],
};

// A closed door in a solid wall. put counts across the wall towards the service side.
function door({ H }, put, x0, x1, at, glass) {
  const a = at - .5, b = at + .5, top = 2.4;
  for (const [p, q] of [[x0, a - .03], [b + .03, x1]]) put(null, p, q, 0, H, -.08, .08, white);
  put('high', a - .03, b + .03, top + .06, H, -.08, .08, white);
  for (const [p, q] of [[a - .05, a], [b, b + .05]]) put(null, p, q, 0, top + .06, -.1, .1, frame, 'hardware');
  put('high', a - .05, b + .05, top, top + .06, -.1, .1, frame, 'hardware');
  put(null, a, b, .03, top, 0, .04, glass ? pane : walnut, glass ? 'glass' : 'wood');
  put('high', b - .15, b - .11, 1.1, 1.55, -.05, 0, brass, 'hardware');
}

const rooms = {
  door(d, put, x0, x1, { label, glass }) {
    const at = (x0 + x1) / 2;
    door(d, put, x0, x1, at, glass);
    put('high', at - .52, at + .52, 2.6, 2.96, -.1, -.08, ink, 'gloss', 'bevel');
    d.kit.high.decal(null, {
      key: 'service-' + label + d.level.id, size: [512, 160], at: [at, 2.78, wallZ + .105], scale: [.96, .3],
      draw(c, w, h) {
        c.fillStyle = ink; c.fillRect(0, 0, w, h);
        c.fillStyle = glass ? '#67e8f9' : '#f0abfc'; c.fillRect(34, 46, 10, 68);
        c.fillStyle = '#f4f1ea'; c.font = '700 62px system-ui, sans-serif'; c.textBaseline = 'middle'; c.fillText(label, 70, h / 2 + 4, w - 100);
      },
    });
  },
  // Phone booth: walnut frame, glass front, acoustic back wall, a bench and a small shelf.
  booth(d, put, x0, x1, { n }) {
    const tint = d.blend(accents[n % 3], '#74777f', .5), top = 2.5, deep = 1.85, at = (x0 + x1) / 2;
    for (const [p, q] of [[x0, x0 + .09], [x1 - .09, x1]]) put(null, p, q, 0, top, -.06, .14, walnut, 'wood');
    put('high', x0, x1, top, d.H, -.08, .08, walnut, 'wood');
    put(null, x0 + .09, x1 - .09, .04, top, .02, .05, pane, 'glass');
    put('high', x1 - .32, x1 - .28, 1.1, 1.55, -.03, .02, brass, 'hardware');
    put(null, x0 + .04, x1 - .04, 0, top, deep, deep + .06, tint, 'fabric');
    put('high', x0, x1, top, top + .08, .08, deep, walnut, 'wood');
    put('high', at - .3, at + .3, top - .03, top, deep / 2 - .05, deep / 2 + .05, lamp, 'light');
    put('base', x0 + .12, x1 - .12, .3, .64, deep - .56, deep - .02, d.blend(tint, '#ffffff', .18), 'fabric', 'soft');
    put('base', x1 - .62, x1 - .1, .98, 1.03, .3, .85, oak[1], 'wood', 'bevel');
  },
  // Solid wall with an art panel, two wall lights and a bench.
  plain(d, put, x0, x1, { n }) {
    const { box, kit, layers, H } = d, at = (x0 + x1) / 2, z = wallZ + .115;
    put(null, x0, x1, .1, H, -.08, .08, white);
    put('base', x0, x1, 0, .1, -.1, .1, kick);
    put('base', x0, x1, low, low + .035, -.1, .1, oak[4], 'wood');
    if (x1 - x0 < 1.8) return;
    put('high', at - .68, at + .68, 1.42, 2.52, -.11, -.08, cream, 'solid', 'bevel');
    layers.high(null, 'disc', accents[n % 3], [at - .18, 2.06, z], [.6, .6, 1]);
    layers.high(null, 'disc', accents[(n + 1) % 3], [at + .26, 1.84, z + .003], [.36, .36, 1]);
    box('high', at - .5, at + .46, 1.58, 1.61, z - .003, z + .003, accents[(n + 2) % 3]);
    for (const s of [-1, 1]) {
      const x = at + s * .96;
      put('high', x - .03, x + .03, 1.95, 2.3, -.12, -.08, brass, 'hardware');
      put('high', x - .055, x + .055, 2.3, 2.4, -.17, -.08, lamp, 'light');
      layers.high(null, 'plane', '#ffd9a0', [x, 2.55, wallZ + .09], [.7, 1.2, 1], null, 'glow');
    }
    box('base', at - .75, at + .75, .5, .6, wallZ + .1, wallZ + .5, oak[1], 'wood', 'bevel');
    box('base', at - .71, at + .71, .6, .69, wallZ + .12, wallZ + .48, '#5a6b8e', 'fabric', 'soft');
    for (const s of [-1, 1]) box('base', at + s * .6 - .03, at + s * .6 + .03, 0, .5, wallZ + .15, wallZ + .45, frame, 'hardware');
    kit.block(at, wallZ + .3, 1.5, .42);
  },
  // Print point behind glass: two printers, a counter with paper and recycling bins.
  print(d, put, x0, x1) {
    const { box, layers } = d;
    d.glazing(put, x0, x1, d.H);
    for (const x of [x0 + .65, x0 + 1.6]) {
      box('base', x - .38, x + .38, 0, 1, back, back + .62, '#e1e3e6', 'solid', 'bevel');
      box('base', x - .36, x + .36, 1, 1.05, back + .02, back + .6, '#2a2f38', 'gloss');
      box('base', x - .3, x + .3, .55, .6, back + .6, back + .84, '#cfd2d6');
    }
    box('base', x1 - 1.5, x1 - .15, 0, .95, back, back + .6, white);
    box('base', x1 - 1.55, x1 - .1, .95, 1, back, back + .64, oak[1], 'wood', 'bevel');
    for (let i = 0; i < 3; i++) box('base', x1 - 1.4 + i * .42, x1 - 1.08 + i * .42, 1, 1.07 + (i % 2) * .06, back + .12, back + .5, '#f6f4ee');
    for (let i = 0; i < 2; i++) box('base', x1 - .55 - i * .46, x1 - .15 - i * .46, 0, .62, inside - .75, inside - .35, d.blend(accents[i], '#5c6270', .45), 'solid', 'bevel');
    layers.high(null, 'plane', 'white', [x1 - .82, 1.95, back + .03], [1.25, .8, 1], null, 'planning');
  },
  // Lockers set into the corridor wall, with a few doors in the brand colors.
  lockers(d, put, x0, x1) {
    const n = Math.round((x1 - x0) / .575), w = (x1 - x0) / n;
    put(null, x0, x1, 0, 2.06, -.03, .5, kick);
    put('high', x0, x1, 2.06, d.H, -.08, .08, white);
    put('high', x0 + .1, x1 - .1, 2.06, 2.09, -.07, -.03, lamp, 'light');
    for (let i = 0; i < n; i++) for (const row of [0, 1]) {
      const pick = (i * 5 + row * 3) % 11, tint = pick > 2 ? oak[(i + row) % 5] : d.blend(accents[pick], '#8b8d96', .55);
      put(row ? 'high' : 'base', x0 + i * w + .02, x0 + (i + 1) * w - .02, row ? 1.08 : .12, row ? 2.02 : 1.03, -.06, -.03, tint, pick > 2 ? 'wood' : 'solid', 'bevel');
      if (!row) put('fine', x0 + (i + 1) * w - .13, x0 + (i + 1) * w - .1, .68, .9, -.075, -.06, brass, 'hardware');
    }
  },
  // Pantry behind glass: a walnut counter with a sink and coffee machine, a fridge, and a high table with stools.
  pantry(d, put, x0, x1) {
    const { box, kit } = d, at = (x0 + x1) / 2;
    d.glazing(put, x0, x1, d.H);
    box('base', x0 + .15, x1 - 1.05, 0, .96, back, back + .62, walnut, 'wood');
    box('base', x0 + .12, x1 - 1.02, .96, 1.02, back, back + .66, '#e9e4da', 'stone');
    box('base', at - .4, at + .2, 1.02, 1.03, back + .12, back + .52, '#30343c', 'metal');
    kit.rod(null, '#b9bec6', [at - .1, 1.02, back + .1], [at - .1, 1.32, back + .1], .016, 'metal');
    box('base', x0 + .5, x0 + 1.1, 1.02, 1.52, back + .08, back + .5, '#23272e', 'gloss', 'bevel');
    box('base', x0 + .62, x0 + .98, 1.3, 1.34, back + .5, back + .51, cyan, 'light');
    box('base', x1 - .95, x1 - .2, 0, 2.05, back, back + .68, '#c9ced4', 'hardware', 'bevel');
    box('base', x1 - .9, x1 - .86, .9, 1.7, back + .68, back + .72, frame, 'hardware');
    box('high', x0 + .15, x1 - 1.05, 1.78, 2.45, back, back + .36, oak[0], 'wood');
    box('high', x0 + .25, x1 - 1.15, 1.75, 1.78, back + .06, back + .3, lamp, 'light');
    box('base', at - 1.2, at + 1.2, 1, 1.06, inside - 1.3, inside - .72, oak[1], 'wood', 'bevel');
    for (const s of [-1, 1]) box('base', at + s * 1 - .04, at + s * 1 + .04, 0, 1, inside - 1.2, inside - .82, frame, 'hardware');
    for (const s of [-1, 0, 1]) stool(kit, at + s * .75, inside - .4, .78);
  },
  // Storage behind a walnut door: one long rack of boxes.
  store(d, put, x0, x1) {
    const { box } = d;
    door(d, put, x0, x1, x0 + .9);
    for (const x of [x0 + .2, x1 - .2]) box(null, x - .03, x + .03, 0, 2.1, back, back + .5, frame, 'hardware');
    for (const y of [.25, .85, 1.45, 2.05]) box(y > low ? 'high' : 'base', x0 + .2, x1 - .2, y, y + .04, back, back + .5, '#aeb3ba', 'hardware');
    for (let i = 0; i < 6; i++) {
      const x = x0 + .45 + (i % 3) * (x1 - x0 - .9) / 3, y = i < 3 ? .29 : .89;
      box('base', x, x + .6 + (i % 2) * .15, y, y + .34 + (i % 3) * .06, back + .06, back + .46, ['#c9a77a', '#d8d3c8', '#b98c5e'][i % 3]);
    }
  },
};

// Dog-leg staircase with oak treads on a graphite spine and a glass balustrade.
function stairs({ box, layers, level }) {
  const rise = level.height / 16, going = .34, turn = stairwell.x0 + 7 * going, at = (stairwell.x0 + turn) / 2;
  [[-5.1, 1], [-6.3, -1]].forEach(([z, dir], flight) => {
    const y0 = flight * 8 * rise, slope = [0, 0, dir * Math.atan2(rise, going)], length = Math.hypot(7 * going, 7 * rise) + .35, open = z + (flight ? .56 : -.56);
    for (let k = 1; k <= 7; k++) {
      const x = dir > 0 ? stairwell.x0 + (k - .5) * going : turn - (k - .5) * going;
      box('base', x - going / 2 - .02, x + going / 2 + .02, y0 + k * rise - .07, y0 + k * rise, z - .55, z + .55, oak[1], 'wood');
    }
    layers.base(null, 'box', frame, [at, y0 + 4 * rise - .2, z], [length, .16, .3], slope, 'hardware');
    layers.base(null, 'box', pane, [at, y0 + 4 * rise + .5, open], [length, .9, .025], slope, 'glass');
    layers.base(null, 'box', brass, [at, y0 + 4 * rise + .97, open], [length, .045, .05], slope, 'hardware');
  });
  box('base', turn, stairwell.x1, 8 * rise - .1, 8 * rise, -6.85, -4.55, oak[1], 'wood');
}

// Washrooms: a vanity with two basins, and three cubicles along the rear wall.
function washrooms({ box, layers }) {
  const x0 = .5, x1 = core - .06, first = x0 + 1.2, w = (x1 - first) / 3;
  box('base', x0, x1, .02, .024, back, inside, '#4d525c', 'gloss');
  box('base', x0, x0 + .55, 0, .9, back + .1, inside - .25, walnut, 'wood');
  box('base', x0, x0 + .6, .9, .96, back + .06, inside - .2, '#e9e4da', 'stone');
  for (const z of [back + .65, inside - .8]) layers.base(null, 'drum', '#f6f4ef', [x0 + .3, .98, z], [.36, .05, .36], null, 'gloss');
  box('high', x0 + .005, x0 + .03, 1.25, 2.3, back + .2, inside - .35, '#cfe3ea', 'metal');
  for (let i = 0; i <= 3; i++) {
    const x = first + i * w;
    if (i < 3) {
      box(null, x - .03, x + .03, .12, 2.15, back, back + 1.45, '#d9d3c9');
      box('base', x + w / 2 - .2, x + w / 2 + .2, 0, .42, back + .2, back + .8, '#f4f2ed', 'gloss', 'bevel');
      box('base', x + w / 2 - .25, x + w / 2 + .25, 0, .9, back, back + .2, white);
    }
  }
  box(null, first, x1, .12, 2.15, back + 1.45, back + 1.5, walnut, 'wood');
}

export function serviceStrip(d) {
  const { box, along, kit, plan, level, index, half, H, glazing } = d, put = along({ axis: 'x', at: wallZ }, -1);
  for (const side of [-1, 1]) {
    const spare = half - core - wings[side].reduce((sum, [, width]) => sum + width, 0);
    const list = spare > .05 ? [...wings[side], ['plain', spare]] : wings[side];
    let u = core;
    list.forEach(([kind, width, options], n) => {
      const v = u + width;
      rooms[kind](d, put, Math.min(side * u, side * v), Math.max(side * u, side * v), { n, ...options });
      if (n) box(null, side * u - .04, side * u + .04, 0, H, back, inside, white);
      // Greenery in front of the glass rooms, clear of the walking line.
      if (kind === 'print' || kind === 'pantry') {
        planter(kit, side * (v - .7), wallZ + .26, 1, .3, .5);
        kit.block(side * (v - .7), wallZ + .26, 1, .34);
      }
      u = v;
    });
    // A hanging sign at the start of the wing, and greenery under the window at its end.
    const names = level.rooms.filter(room => room.side === side).map(room => room.name);
    const x = side * (core + 1.5), y = 2.95;
    if (names.length) {
      kit.ceiling.part(null, 'bevel', ink, [x, y, walk], [.07, .46, 2], null, 'gloss');
      for (const z of [walk - .8, walk + .8]) kit.ceiling.rod(null, frame, [x, y + .2, z], [x, H, z], .012, 'hardware');
      kit.ceiling.decal(null, {
        key: 'way-' + level.id + side, size: [768, 176], at: [x - side * .04, y, walk], scale: [1.92, .44], rotation: [0, -side * Math.PI / 2, 0],
        draw(c, w, h) {
          c.fillStyle = ink; c.fillRect(0, 0, w, h);
          c.fillStyle = side < 0 ? '#a78bfa' : '#67e8f9'; c.fillRect(0, h - 10, w, 10);
          c.font = '700 64px system-ui, sans-serif'; c.textBaseline = 'middle'; c.fillText('↑', 34, h / 2 - 4);
          c.fillStyle = '#f4f1ea'; c.font = '600 54px system-ui, sans-serif'; c.fillText(names.join('  ·  '), 108, h / 2 - 4, w - 140);
        },
      });
    }
    planter(kit, side * (half - .6), walk, .5, 1.6, .55);
    kit.block(side * (half - .6), walk, .6, 1.7);
  }
  // Behind the lobby: a plain wall (the lobby directory stands in front of it), stair, riser and washrooms.
  put(null, -core, core, 0, H, -.08, .08, white);
  box(null, stairwell.x1, .5, 0, H, back, inside, white);
  glazing(along({ axis: 'z', at: -core }), back, inside, H);
  box(null, core - .06, core + .06, 0, H, back, inside, white);
  if (index < plan.levels.length - 2) stairs(d);
  else along({ axis: 'z', at: stairwell.x0 })('base', -5.7, inside, 0, 1, -.015, .015, pane, 'glass');
  washrooms(d);
}
