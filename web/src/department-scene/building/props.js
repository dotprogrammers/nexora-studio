// Shared furniture. Every piece takes a kit scope first, so it can stand in any room.
// x and z are the footprint centre in that scope; yaw 0 faces +z (the glass front).
export const palette = {
  cream: '#efe6d1', graphite: '#283036', ink: '#141a22', walnut: '#925936', brass: '#cfa468', steel: '#9aa3ad',
  violet: '#7c3aed', cyan: '#06b6d4', pink: '#ec4899', night: '#0b1024',
  oak: ['#d4a473', '#deaf7e', '#d7a271', '#d9a977', '#c99465'],
  leaves: ['#355842', '#517451', '#719064', '#416d54'],
};
const { cream, graphite, ink, walnut, brass, oak, leaves } = palette;

export function plant(kit, x, z, size = 1, seed = 1, y = 0) {
  const { part, rod } = kit;
  const at = (dx, dy, dz) => [x + dx * size, y + dy * size, z + dz * size];
  const pot = ['#d1c09e', '#3f4658', '#8d6f9d', '#8c9a7d'][seed % 4];
  part(null, 'taper', pot, at(0, .226, 0), [.46 * size, .44 * size, .46 * size]);
  part(null, 'tube', '#48362a', at(0, .447, 0), [.396 * size, .018 * size, .396 * size]);
  if (!y) part(null, 'plane', 'white', [x, .04, z], [1.02 * size, .94 * size, 1], [-Math.PI / 2, 0, 0], 'contact');
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.39996 + seed, reach = .19 + (i % 4) * .115, height = .73 + ((i + seed) % 5) * .142;
    const tip = at(Math.sin(angle) * reach, height, Math.cos(angle) * reach);
    rod(null, '#58734c', at(0, .43, 0), tip, .011 * size);
    part(null, 'ball', leaves[i % 4], tip, [(.065 + i % 3 * .028) * size, (.20 + i % 4 * .032) * size, .026 * size],
      [Math.cos(angle) * .58, angle, -Math.sin(angle) * .69]);
  }
}

// A long box of greenery for room edges, balconies and terraces.
export function planter(kit, x, z, width, depth, height = .5, tint = '#3a4150') {
  const { part } = kit;
  part(null, 'bevel', tint, [x, height / 2, z], [width, height, depth]);
  part(null, 'box', '#43342a', [x, height - .01, z], [width - .08, .03, depth - .08]);
  const count = Math.max(3, Math.round(Math.max(width, depth) / .3));
  for (let i = 0; i < count; i++) {
    const along = (i + .5) / count - .5, sway = Math.sin(i * 2.4) * .25;
    const px = width >= depth ? x + along * (width - .2) : x + sway * (width - .2);
    const pz = width >= depth ? z + sway * (depth - .2) : z + along * (depth - .2);
    part(null, 'ball', leaves[i % 4], [px, height + .16 + (i % 3) * .05, pz], [.17, .2 + (i % 4) * .035, .16], [0, i, .1]);
  }
}

export function mug(kit, x, y, z, tint = cream, size = 1) {
  const { part } = kit;
  part(null, 'taper', tint, [x, y + .065 * size, z], [.124 * size, .13 * size, .124 * size]);
  part(null, 'tube', '#564136', [x, y + .133 * size, z], [.106 * size, .008, .106 * size]);
  part(null, 'loop', tint, [x, y + .067 * size, z + .057 * size], [.039 * size, .045 * size, .031 * size], [0, Math.PI / 2, 0]);
}

export function chair(kit, x, z, yaw = 0, tint = '#4b5a72') {
  const { part, rod } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'bevel', tint, [0, .62, 0], [.56, .09, .54], null, 'fabric');
  part(null, 'bevel', tint, [0, 1.0, -.25], [.54, .62, .075], [-.13, 0, 0], 'fabric');
  for (const [dx, dz] of [[-.22, -.2], [.22, -.2], [-.22, .2], [.22, .2]]) rod(null, graphite, [dx * 1.12, .02, dz * 1.15], [dx, .59, dz], .018, 'hardware');
}

// Wheeled desk or boardroom chair.
export function taskChair(kit, x, z, yaw = 0, tint = '#39465a') {
  const { part, rod } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'tube', graphite, [0, .36, 0], [.09, .46, .09], null, 'hardware');
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4;
    rod(null, graphite, [0, .16, 0], [Math.sin(a) * .31, .08, Math.cos(a) * .31], .022, 'hardware');
    part(null, 'ball', ink, [Math.sin(a) * .31, .05, Math.cos(a) * .31], [.045, .045, .045]);
  }
  part(null, 'soft', tint, [0, .65, .02], [.64, .14, .6], null, 'fabric');
  part(null, 'soft', tint, [0, 1.12, -.27], [.6, .86, .12], [-.12, 0, 0], 'fabric');
  for (const side of [-1, 1]) {
    rod(null, graphite, [side * .3, .66, -.1], [side * .35, .9, -.08], .02, 'hardware');
    part(null, 'bevel', graphite, [side * .35, .92, .02], [.075, .045, .34]);
  }
}

export function armchair(kit, x, z, yaw = 0, tint = '#6d5b8c') {
  const { part } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'plane', 'white', [0, .035, 0], [1.35, 1.3, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(null, 'soft', tint, [0, .36, .02], [.98, .34, .92], null, 'fabric');
  part(null, 'soft', tint, [0, .57, .08], [.7, .16, .72], null, 'fabric');
  part(null, 'soft', tint, [0, .76, -.36], [.94, .72, .22], [-.12, 0, 0], 'fabric');
  for (const side of [-1, 1]) {
    part(null, 'soft', tint, [side * .42, .58, .03], [.17, .4, .8], null, 'fabric');
    for (const dz of [-.3, .34]) part(null, 'tube', brass, [side * .37, .1, dz], [.045, .2, .045], null, 'hardware');
  }
}

export function sofa(kit, x, z, yaw = 0, width = 2.4, tint = '#5a6b8e', cushion = palette.violet) {
  const { part } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'plane', 'white', [0, .035, .05], [width + .4, 1.5, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(null, 'bevel', walnut, [0, .16, 0], [width - .1, .12, .8], null, 'wood');
  part(null, 'soft', tint, [0, .36, .02], [width, .3, .92], null, 'fabric');
  part(null, 'soft', tint, [0, .72, -.38], [width, .72, .26], [-.1, 0, 0], 'fabric');
  const seats = Math.max(1, Math.round(width / 1.05));
  for (let i = 0; i < seats; i++) part(null, 'soft', tint, [(i - (seats - 1) / 2) * (width - .4) / seats, .55, .09], [(width - .46) / seats, .16, .7], null, 'fabric');
  for (const side of [-1, 1]) {
    part(null, 'soft', tint, [side * (width / 2 - .1), .56, .02], [.2, .44, .88], null, 'fabric');
    part(null, 'soft', side < 0 ? cushion : cream, [side * (width / 2 - .42), .78, -.17], [.42, .38, .15], [-.28, 0, side * .16], 'fabric');
  }
}

export function stool(kit, x, z, height = .95, tint = '#7a4b2e') {
  const { part } = kit;
  part(null, 'drum', graphite, [x, .02, z], [.42, .035, .42], null, 'hardware');
  part(null, 'tube', graphite, [x, height / 2, z], [.055, height, .055], null, 'hardware');
  part(null, 'ring', brass, [x, height * .36, z], [.15, .15, .3], [Math.PI / 2, 0, 0], 'hardware');
  part(null, 'drum', tint, [x, height, z], [.4, .1, .4], null, 'fabric');
}

export function roundTable(kit, x, z, radius = .5, height = .92, top = cream) {
  const { part } = kit;
  part(null, 'plane', 'white', [x, .035, z], [radius * 2.6, radius * 2.6, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(null, 'drum', graphite, [x, .025, z], [radius * 1.05, .04, radius * 1.05], null, 'hardware');
  part(null, 'tube', graphite, [x, height / 2, z], [.08, height, .08], null, 'hardware');
  part(null, 'drum', top, [x, height, z], [radius * 2, .05, radius * 2]);
}

export function table(kit, x, z, yaw, width, depth, height = .95, top = oak[1]) {
  const { part } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'plane', 'white', [0, .035, 0], [width + .5, depth + .5, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(null, 'bevel', top, [0, height, 0], [width, .09, depth], null, 'wood');
  for (const side of [-1, 1]) {
    part(null, 'bevel', graphite, [side * (width / 2 - .35), height / 2, 0], [.09, height - .08, depth * .55], null, 'hardware');
    part(null, 'bevel', graphite, [side * (width / 2 - .35), .04, 0], [.16, .05, depth * .8], null, 'hardware');
  }
}

export function laptop(kit, x, y, z, yaw = 0, screen = 0) {
  const { part } = kit.in(kit.object(null, [x, y, z], yaw));
  part(null, 'bevel', '#b9bec6', [0, .012, 0], [.42, .022, .29], null, 'hardware');
  part(null, 'box', '#3a404a', [0, .025, .02], [.36, .004, .15]);
  part(null, 'bevel', '#b9bec6', [0, .16, .17], [.42, .29, .018], [.25, 0, 0], 'hardware');
  part(null, 'plane', 'white', [0, .16, .158], [.385, .25, 1], [-.25, Math.PI, 0], 'screen' + screen % 3);
}

// Wall display. The picture faces the direction of yaw.
export function wallScreen(kit, x, y, z, yaw, width, height, screen = 0) {
  const { part } = kit.in(kit.object(null, [x, y, z], yaw));
  part(null, 'bevel', ink, [0, 0, 0], [width + .1, height + .1, .07], null, 'gloss');
  part(null, 'plane', 'white', [0, 0, .04], [width, height, 1], null, 'screen' + screen % 3);
}

export function rug(kit, x, z, width, depth, tint, border = null) {
  const { part } = kit;
  if (border) part(null, 'box', border, [x, .03, z], [width, .02, depth], null, 'carpet');
  part(null, 'box', tint, [x, .036, z], [width - (border ? .3 : 0), .022, depth - (border ? .3 : 0)], null, 'carpet');
}

// Hanging lamp from the ceiling. height is the clear height of the room.
export function pendant(kit, x, z, height, drop = 1.1, tint = brass, size = .5) {
  const { part, rod } = kit.ceiling;
  rod(null, ink, [x, height, z], [x, height - drop, z], .012);
  part(null, 'dome', tint, [x, height - drop - size * .28, z], [size * .5, size * .42, size * .5], null, 'hardware');
  part(null, 'ball', '#ffe2ae', [x, height - drop - size * .28, z], [size * .2, size * .13, size * .2], null, 'light');
}

// Slim ceiling light.
export function linearLamp(kit, x, z, height, length, yaw = 0, tint = '#fff3dc') {
  const { part } = kit.ceiling;
  part(null, 'box', '#e6e3dc', [x, height - .03, z], [length + .08, .05, .2], [0, yaw, 0]);
  part(null, 'box', tint, [x, height - .06, z], [length, .02, .13], [0, yaw, 0], 'light');
}

export function bookcase(kit, x, z, yaw, width = 1.8, height = 2.3) {
  const { part } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'bevel', walnut, [0, height / 2, -.18], [width, height, .06], null, 'wood');
  for (const side of [-1, 1]) part(null, 'bevel', oak[0], [side * (width / 2 - .03), height / 2, 0], [.06, height, .4], null, 'wood');
  const shelves = Math.round(height / .42), gap = (height - .08) / shelves;
  for (let shelf = 0; shelf <= shelves; shelf++) {
    part(null, 'bevel', oak[0], [0, .04 + shelf * gap, 0], [width, .05, .4], null, 'wood');
    if (shelf === shelves) break;
    const books = Math.floor((width - .2) / .13);
    for (let book = 0; book < books; book++) {
      if ((book + shelf * 5) % 11 > 8) continue;
      const tall = gap * (.52 + ((book * 11 + shelf * 7) % 9) * .035);
      part(null, 'box', [cream, '#7f5447', '#416e5c', '#3b4c69', '#c6845a', '#7c6a9b'][(book + shelf * 3) % 6],
        [-width / 2 + .14 + book * .13, .065 + shelf * gap + tall / 2, .02], [.1, tall, .27]);
    }
  }
}
