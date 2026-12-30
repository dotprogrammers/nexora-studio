import { palette, linearLamp } from '../props.js';

const { graphite, ink, steel, brass, cyan } = palette;
const stone = '#c4cdd4', gold = '#ffc13b', blue = '#157bd0', mint = '#56ffc9', half = Math.PI / 2;

function label(k, parent, title, at, width, warning = false) {
  k.decal(parent, { key: 'plant-' + title, size: [512, 112], at, scale: [width, width * .219], draw(c) {
    c.fillStyle = warning ? gold : '#132033'; c.fillRect(0, 0, 512, 112);
    c.fillStyle = warning ? '#161c2b' : '#d8f9ff'; c.font = 'bold 46px sans-serif'; c.textAlign = 'center';
    c.fillText(title, 256, 73);
  } });
}

function cabinet(k, x, z, ups) {
  const g = k.object(null, [x, 0, z], half), { part, fine } = k;
  k.block(x, z, .87, 1.15);
  part(g, 'bevel', graphite, [0, 1.22, 0], [1.15, 2.36, .84], null, 'hardware');
  part(g, 'bevel', stone, [0, 1.27, .422], [1.09, 2.19, .053], null, 'hardware');
  part(g, 'box', ups ? cyan : gold, [0, 2.31, .452], [1.02, .036, .016]);
  label(k, g, ups ? 'UPS  /  DC' : 'SWITCHGEAR', [0, 2.134, .454], .88);
  part(g, 'bevel', graphite, [.46, 1.26, .48], [.046, .34, .057], null, 'hardware');
  if (ups) {
    for (let i = 0; i < 7; i++) {
      const y = .42 + i * .23;
      part(g, 'bevel', ink, [-.045, y, .46], [.843, .21, .046], null, 'hardware');
      part(g, 'box', mint, [.277, y, .49], [.085, .029, .013], null, 'light');
      for (const side of [-1, 1]) fine.part(g, 'bevel', steel, [-.1 + side * .18, y, .497], [.19, .046, .035], null, 'hardware');
    }
  } else {
    part(g, 'bevel', graphite, [0, 1.73, .46], [.93, .46, .052]);
    for (const side of [-1, 1]) {
      const dx = side * .221;
      part(g, 'disc', '#f4f7ed', [dx, 1.73, .49], [.333, .333, 1]);
      part(g, 'ring', brass, [dx, 1.73, .495], [.169, .169, .169], null, 'hardware');
      for (let j = -4; j <= 4; j++) {
        const angle = j * .44;
        fine.part(g, 'box', ink, [dx + Math.sin(angle) * .135, 1.73 + Math.cos(angle) * .135, .498], [.011, .039, .005], [0, 0, -angle]);
      }
      fine.rod(g, '#c23824', [dx, 1.73, .5], [dx + side * .072, 1.81, .5], .009);
      part(g, 'drum', side > 0 ? mint : '#fa6b54', [dx, 1.32, .475], [.12, .061, .12], [half, 0, 0], 'light');
    }
    part(g, 'bevel', ink, [0, .99, .464], [.54, .36, .045]);
    part(g, 'bevel', steel, [0, 1, .538], [.32, .125, .13], null, 'hardware');
    for (let i = 0; i < 6; i++) part(g, 'box', graphite, [0, .317 + i * .068, .46], [.81, .026, .024]);
  }
}

function transformer(k, x) {
  const g = k.object(null, [x, 0, -3.28]), { part, rod, fine } = k;
  k.block(x, -3.22, 2.81, 2.16);
  part(g, 'bevel', '#626d78', [0, .148, 0], [2.67, .23, 1.91], null, 'stone');
  part(g, 'bevel', '#48586b', [0, 1.025, -.08], [2.13, 1.5, 1.2], null, 'hardware');
  for (let i = -9; i <= 9; i++) part(g, 'box', '#8597a5', [i * .107, 1, .6], [.046, 1.24, .39], null, 'hardware');
  for (const dx of [-.74, 0, .74]) {
    part(g, 'drum', brass, [dx, 2.07, .12], [.164, .65, .164], null, 'hardware');
    for (let i = 0; i < 5; i++) part(g, 'drum', '#744630', [dx, 1.86 + .102 * i, .12], [.293 - .022 * i, .064, .293 - .022 * i], null, 'gloss');
    rod(g, graphite, [dx, 2.36, .12], [dx, 2.87, -.36], .039);
    rod(g, graphite, [dx, 2.87, -.36], [dx, 3.75, -.36], .039);
    for (const y of [2.46, 2.52]) fine.part(g, 'drum', brass, [dx, y, .12 - (y - 2.36) * .94], [.1, .035, .1], null, 'hardware');
  }
  for (const dx of [-1.34, 1.34]) {
    for (const dz of [-.83, 1.06]) rod(g, gold, [dx, .04, dz], [dx, 1.21, dz], .043, 'hardware');
    for (const y of [.64, 1.19]) rod(g, gold, [dx, y, -.83], [dx, y, 1.06], .042, 'hardware');
  }
  for (const y of [.64, 1.19]) rod(g, gold, [-1.34, y, 1.06], [1.34, y, 1.06], .042, 'hardware');
  part(g, 'box', graphite, [0, .915, 1.084], [1.63, .56, .051]);
  label(k, g, 'HIGH VOLTAGE', [0, .915, 1.115], 1.48, true);
  k.high.part(g, 'bevel', graphite, [0, 2.28, -1.04], [2.88, 2.72, .078], null, 'hardware');
  for (const dx of [-.89, .89]) k.high.rod(g, steel, [dx, 3.18, .27], [dx, 3.75, .27], .019, 'hardware');
  k.high.part(g, 'bevel', ink, [0, 3.04, .27], [2.07, .48, .082], null, 'hardware');
  label(k.high, g, 'TRANSFORMER', [0, 3.04, .315], 1.94);
}

function fan(k, g, z, direction) {
  const { part, fine } = k;
  part(g, 'disc', ink, [0, 1.15, z], [1.23, 1.23, 1]);
  const blades = k.object(g, [0, 1.15, z + .055], 0, true);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7;
    part(blades, 'soft', '#7792aa', [.332 * Math.sin(a), .332 * Math.cos(a), 0], [.187, .495, .05], [0, .28, .26 - a], 'hardware');
  }
  k.animate(t => { blades.rotation.z = direction * t * .79; });
  for (let i = 1; i <= 6; i++) fine.part(g, 'ring', graphite, [0, 1.15, z + .116], [.096 * i, .096 * i, .166], null, 'hardware');
  for (let i = 0; i < 4; i++) fine.part(g, 'box', graphite, [0, 1.15, z + .122], [1.18, .017, .019], [0, 0, i * Math.PI / 4], 'hardware');
  part(g, 'ring', '#59dcff', [0, 1.15, z + .125], [.609, .609, .29], null, 'light');
  part(g, 'drum', graphite, [0, 1.15, z + .113], [.24, .074, .24], [half, 0, 0], 'hardware');
  part(g, 'disc', steel, [0, 1.15, z + .153], [.114, .114, 1]);
}

function chiller(k, x) {
  const { part, rod, fine, ceiling } = k;
  const g = k.object(null, [x, 0, 1.44], -half);
  k.block(x, 1.44, 1.48, 3.34);
  part(g, 'bevel', graphite, [0, .17, 0], [3.34, .25, 1.47], null, 'hardware');
  part(g, 'bevel', stone, [0, 1.14, 0], [3.28, 1.74, 1.4], null, 'hardware');
  part(g, 'bevel', graphite, [0, 1.96, 0], [3.34, .18, 1.43], null, 'hardware');
  label(k, g, 'CHILLED WATER', [0, .396, .706], .96);
  const end = k.object(g, [1.644, 0, 0], half);
  label(k, end, 'CHILLER', [0, 1.63, .004], 1.08);
  for (let j = 0; j < 12; j++) part(end, 'box', graphite, [0, .46 + j * .077, .015], [1.06, .036, .022]);
  for (const s of [-1, 1]) {
    fan(k, k.object(g, [s * .788, 0, 0]), .707, s);
    const dx = s * .92, tint = s > 0 ? cyan : blue;
    rod(g, tint, [dx, 2, .16], [dx, 3.13, .16], .1, 'hardware');
    part(g, 'ball', tint, [dx, 3.13, .16], [.102, .102, .102], null, 'hardware');
    rod(g, tint, [dx, 3.13, .16], [dx, 3.13, 2 * x + .95], .1, 'hardware');
    for (const y of [2.23, 2.58, 2.89]) part(g, 'drum', steel, [dx, y, .16], [.25, .073, .25], null, 'hardware');
    rod(g, brass, [dx, 2.41, .16], [dx, 2.41, .481], .044, 'hardware');
    part(g, 'loop', '#ec5743', [dx, 2.41, .49], [.194, .194, .19], null, 'hardware');
    for (let j = 0; j < 3; j++) fine.part(g, 'box', '#ef6644', [dx, 2.41, .49], [.383, .021, .027], [0, 0, j * Math.PI / 3], 'hardware');
    for (const dz of [1.35, 3.21]) {
      ceiling.rod(g, steel, [dx, 3.19, dz], [dx, 3.75, dz], .022, 'hardware');
      ceiling.part(g, 'ring', graphite, [dx, 3.13, dz], [.11, .11, .65], null, 'hardware');
    }
  }
}

export default {
  type: 'power',
  mood: { ambient: 1.29, sun: 2.18, lamp: '#e2f5ff', glow: 5 },
  tour: ({ doorway: x, width }) => [
    { eye: [x, 1.8, -3.91], look: [.27, 1.38, -.66], text: 'Power distribution and backup' },
    { eye: [-.6, 1.8, -.64], look: [width / 2 - 1.53, 1.6, -3.04], text: 'Behind the transformer safety rail' },
    { eye: [.52, 1.8, 1.84], look: [-width / 2 + .86, 1.26, .64], text: 'Switchgear and battery inspection' },
    { eye: [-.78, 1.8, 3.71], look: [width / 2 - 1.12, 1.5, 1.47], text: 'Cooling fans and chilled water valves' },
  ],
  build({ width, height }, k) {
    const { part, fine } = k, right = width / 2;
    part(null, 'box', '#59616a', [0, .036, 0], [width - .24, .015, 8.71], null, 'floor');
    for (let j = -4; j <= 4; j++) part(null, 'box', graphite, [0, .045, j], [width - .24, .003, .011], null, 'floor');
    for (let x = 1 - right; x < right; x++) part(null, 'box', graphite, [x, .045, 0], [.011, .003, 8.72], null, 'floor');
    for (let i = 0; i < 4; i++) cabinet(k, .59 - right, i * 1.18 - 1.22, i > 1);
    transformer(k, right - 1.62);
    chiller(k, right - 1.06);
    for (const x of [1.25 - right, right - 1.99]) {
      part(null, 'box', gold, [x, .049, .615], [.044, .004, 5.25], null, 'floor');
      for (const z of [-2, 3.24]) part(null, 'box', gold, [x + Math.sign(x) * .54, .049, z], [1.1, .004, .043], null, 'floor');
    }
    part(null, 'box', ink, [right - 1.66, .048, -2], [2.96, .006, .154], null, 'floor');
    for (let j = 0; j < 16; j++) fine.part(null, 'box', gold, [right - 3 + j * .18, .054, -2], [.079, .004, .17], [0, -.45, 0], 'floor');
    k.person({ at: [1.56 - right, 0, -.13], yaw: -half, pose: 'tablet', seed: 'power-check', top: '#d59541' });
    for (const z of [-2.54, .06, 2.94]) linearLamp(k, 0, z, height, width - 1, 0, '#ecf8ff');
  },
};
