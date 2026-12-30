import { palette, laptop } from '../props.js';

const { ink, graphite, brass, steel, violet, cyan, pink } = palette;
const ice = '#62eeff', frame = '#455267', half = Math.PI / 2;

// All bays share a face texture. Only the first instance schedules a redraw.
function face(c, w, h, time) {
  c.fillStyle = '#080f1c';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    const y = 16 * i;
    c.fillStyle = i % 5 ? '#243143' : '#40516a';
    c.fillRect(2, y, w - 4, 14);
    for (let j = 0; j < 10; j++) {
      const x = 6 + j * 10;
      c.fillStyle = '#09101c';
      c.fillRect(x, y + 1, 9, 12);
      c.fillStyle = '#36455b';
      for (let k = 0; k < 3; k++) c.fillRect(x + 2, y + 3 + k * 3, 5, 1);
      c.fillStyle = Math.sin(i * 6.4 + j * 23 + Math.floor(time * 2)) < .25 ? '#254361' : (i + j) % 3 ? ice : '#85ffbc';
      c.fillRect(x + 1, y + 10, 4, 2);
    }
    c.fillStyle = i % 5 ? '#74edff' : '#c1acff';
    c.fillRect(111, y + 4, 10, 3);
    c.fillStyle = '#fff';
    c.fillRect(111, y + 9, 4, 1);
  }
}

function openBay(k, rack) {
  const { part, fine } = k;
  for (let j = 0; j < 12; j++) {
    const y = .24 + j * .16, z = j === 7 ? .62 : .43;
    part(rack, 'bevel', frame, [0, y, z - .09], [.78, .147, .27], null, 'hardware');
    for (let i = 0; i < 6; i++) {
      const x = -.31 + i * .104;
      fine.part(rack, 'box', ink, [x, y, z + .05], [.093, .104, .03]);
      fine.part(rack, 'box', i === 4 ? '#8affe0' : ice, [x, y - .022, z + .068], [.04, .014, .01], null, 'light');
    }
    part(rack, 'box', steel, [.315, y, z + .055], [.093, .06, .04]);
  }
  const door = k.object(rack, [-.41, 0, .52], -2.96);
  part(door, 'box', '#4e81a3', [.41, 1.14, 0], [.82, 2, .025], null, 'smoked');
  for (const x of [0, .82]) part(door, 'box', graphite, [x, 1.14, 0], [.05, 2, .05]);
  for (const y of [.14, 2.14]) part(door, 'box', graphite, [.41, y, 0], [.86, .06, .05]);
  part(door, 'bevel', brass, [.77, 1, .04], [.035, .3, .04], null, 'hardware');
}

function bank(k, z, row) {
  const { part, ceiling, fine } = k, accent = [ice, '#ac93ff', ice][row];
  k.block(-.6, z, 10.8, 1);
  part(null, 'plane', 'white', [-.6, .056, z], [14, 2, 1], [-half, 0, 0], 'contact');
  for (let i = 0; i < 12; i++) {
    const x = -5.55 + i * .9, rack = k.object(null, [x, 0, z]);
    const open = !row && i === 8;
    part(rack, 'bevel', ink, [0, 1.18, open ? -.14 : 0], [.892, 2.27, open ? .68 : .98], null, 'hardware');
    for (const s of [-1, 1]) {
      part(rack, 'box', frame, [s * .419, 1.18, 0], [.043, 2.23, 1], null, 'hardware');
      part(rack, 'box', accent, [s * .4, 2.02, .504], [.018, .21, .01], null, 'light');
      if (s < 0 && row === 0 || s > 0 && open) continue;
      k.decal(rack, { key: 'servers-bay', size: [128, 256], draw: face, rate: !row && !i ? 2 : 0,
        at: [0, 1.14, s * .496], scale: [.75, 1.92], rotation: [0, s < 0 ? Math.PI : 0, 0] });
      part(rack, 'box', accent, [0, 2.21, s * .5], [.69, .022, .015], null, 'light');
      fine.part(rack, 'bevel', steel, [s * .394, 1.14, s * .509], [.03, .25, .035], null, 'hardware');
      for (const y of [.17, .77, 1.37, 2.11]) fine.part(rack, 'box', graphite, [0, y, s * .502], [.76, .019, .021]);
    }
    if (open) openBay(k, rack);
    for (const y of [.12, 2.22]) part(rack, 'box', graphite, [0, y, 0], [.88, .14, 1]);
    part(rack, 'box', accent, [0, 2.298, .49], [.68, .018, .036], null, 'light');
    ceiling.part(rack, 'box', frame, [0, 2.87, 0], [.055, .055, .66], null, 'hardware');
    if (i % 3 === 1) for (const s of [-1, 1]) {
      ceiling.rod(rack, steel, [0, 2.86, s * .29], [0, 3.75, s * .29], .016, 'hardware');
      ceiling.rod(rack, s > 0 ? cyan : violet, [0, 2.29, s * .15], [.24, 2.93, s * .15], .04);
    }
  }
  for (const s of [-1, 1]) {
    ceiling.part(null, 'box', graphite, [-.6, 2.95, z + s * .32], [11, .15, .04], null, 'hardware');
    ceiling.part(null, 'box', accent, [-.6, 2.88, z + s * .343], [10.9, .022, .01], null, 'light');
  }
  [cyan, violet, pink, '#f6af49', cyan].forEach((tint, i) => {
    const dz = z + (i - 2) * .112;
    ceiling.rod(null, tint, [-6.1, 2.95, dz], [5.4, 2.95, dz], .049);
  });
  for (const x of row ? [-6.42, 5.22] : [-6.42]) {
    const unit = k.object(null, [x, 0, z]);
    k.block(x, z, .82, 1);
    part(unit, 'bevel', '#a2b2bf', [0, 1.18, 0], [.8, 2.26, .96], null, 'hardware');
    for (const s of [-1, 1]) {
      part(unit, 'box', ink, [0, 1.32, s * .48], [.68, 1.61, .018]);
      for (let j = 0; j < 12; j++) part(unit, 'box', frame, [0, .61 + j * .13, s * .5], [.65, .062, .055], [.35, 0, 0], 'hardware');
      part(unit, 'box', ice, [0, .31, s * .48], [.44, .03, .03], null, 'light');
    }
  }
}

function portal(k, x, z, yaw, title, gate = false) {
  const g = k.object(null, [x, 0, z], yaw), { part, high } = k;
  const span = gate ? .86 : 1.04;
  for (const s of [-1, 1]) {
    const px = span * s;
    k.in(g).block(px, 0, .13, .15);
    part(g, 'bevel', graphite, [px, 1.26, 0], [.13, 2.5, .15], null, 'hardware');
    part(g, 'box', ice, [px - .053 * s, 1.27, .077], [.024, 2.39, .012], null, 'light');
    if (!gate) {
      const panel = k.object(g, [s * 1.4, 0, 0], 0, true);
      part(panel, 'box', '#81d3f2', [0, 1.18, 0], [.8, 2.27, .035], null, 'glass');
      part(panel, 'box', steel, [-s * .4, 1.18, 0], [.024, 2.27, .045], null, 'hardware');
      part(panel, 'box', ice, [0, 1.05, 0], [.8, .032, .044], null, 'light');
      k.animate(t => { panel.position.x = s * (1.4 + .08 * Math.sin(t * .7)); });
    }
  }
  high.part(g, 'bevel', ink, [0, 2.51, 0], [2 * span + .14, .36, .18], null, 'hardware');
  if (!gate) high.part(g, 'box', ice, [0, 2.39, -.095], [1.83, .022, .015], null, 'light');
  high.decal(g, { key: 'servers-' + title, size: [512, 80], at: [0, 2.51, .093], scale: [1.78, .28], draw(c) {
    c.fillStyle = '#0f1a2d'; c.fillRect(0, 0, 512, 80);
    c.fillStyle = ice; c.font = 'bold 39px monospace'; c.textAlign = 'center'; c.fillText(title, 256, 55);
  } });
  if (!gate) return;
  part(g, 'bevel', frame, [.82, 1.52, .11], [.34, .62, .12], null, 'hardware');
  k.decal(g, { key: 'servers-identity', size: [128, 256], at: [.82, 1.52, .175], scale: [.3, .56], draw(c) {
    c.fillStyle = '#081325'; c.fillRect(0, 0, 128, 256);
    c.strokeStyle = ice; c.lineWidth = 3;
    for (let i = 1; i <= 8; i++) {
      c.beginPath(); c.ellipse(64, 80, i * 5, i * 7, .3, 1.4 + i * .12, 7.1); c.stroke();
    }
    c.fillStyle = '#81ffbd'; c.font = 'bold 23px monospace'; c.fillText('ACCESS', 22, 184);
    c.fillRect(15, 211, 98, 6);
  } });
  part(g, 'bevel', ink, [-.9, 1.14, .12], [.27, .38, .14]);
  part(g, 'box', brass, [-.9, 1.16, .198], [.155, .1, .01], null, 'hardware');
  part(g, 'box', ice, [-.9, 1.03, .198], [.19, .014, .01], null, 'light');
}

export default {
  type: 'servers',
  mood: { ambient: .85, sun: 1, sky: '#aedaff', lamp: '#6fbfff', glow: 12 },
  tour: ({ doorway: x }) => [
    { eye: [x, 1.8, -4.05], look: [x, 1.73, -1.2], text: 'Badge and biometric access' },
    { eye: [x + .49, 1.8, -1.52], look: [-3, 1.54, -1.55], text: 'Through the cold aisle doors' },
    { eye: [3.05, 1.8, -1.3], look: [1.67, 1.26, -2.62], text: 'A server slides out for inspection' },
    { eye: [-4.75, 1.8, -1.22], look: [3.7, 1.34, -1.79], text: 'Air rises through the perforated floor' },
  ],
  build({ width, doorway }, k) {
    const { part, ceiling } = k;
    part(null, 'box', '#4b586b', [0, .039, 0], [width - .26, .02, 8.72], null, 'floor');
    for (let x = -6.9; x < 6.9; x += .9) part(null, 'box', graphite, [x, .05, 0], [.014, .002, 8.7], null, 'floor');
    for (let j = -4; j <= 4; j++) part(null, 'box', graphite, [0, .05, j * .96], [width - .26, .002, .014], null, 'floor');
    [-3, 0, 3].forEach((z, i) => bank(k, z, i));
    for (const z of [-1.5, 1.5]) {
      const tint = z < 0 ? ice : '#bc98ff';
      ceiling.part(null, 'box', '#9ad3ee', [-.6, 2.37, z], [11, .04, 2], null, 'glass');
      for (const s of [-1, 1]) {
        part(null, 'box', tint, [-.6, .054, z + s * .86], [11.4, .004, .033], null, 'light');
        ceiling.part(null, 'box', '#cbfaff', [-.6, 2.41, z + s * .61], [11, .06, .07], null, 'light');
      }
      for (let i = 0; i < 12; i++) {
        const x = -5.55 + i * .9;
        part(null, 'box', ink, [x, .054, z], [.844, .006, .76], null, 'floor');
        for (let j = -5; j <= 5; j++) part(null, 'box', frame, [x + j * .074, .058, z], [.042, .005, .74], null, 'floor');
        ceiling.part(null, 'box', graphite, [x, 2.35, z], [.039, .045, 2.02], null, 'hardware');
      }
      portal(k, 4.87, z, half, z < 0 ? '01  /  COLD AISLE' : '02  /  HOT AISLE');
      portal(k, -6, z, -half, z < 0 ? '01  /  COLD AISLE' : '02  /  HOT AISLE');
    }
    portal(k, doorway, -2.42, Math.PI, 'NEXORA  /  SECURE', true);
    const cart = k.object(null, [6.49, 0, 1.55]);
    k.block(6.49, 1.55, 1.02, .64);
    for (const x of [-.44, .44]) for (const z of [-.24, .24]) {
      part(cart, 'drum', ink, [x, .13, z], [.16, .07, .16], [half, 0, 0]);
      k.rod(cart, steel, [x, .19, z], [x, 1.14, z], .025, 'hardware');
    }
    for (const y of [.26, .64, 1.04]) {
      part(cart, 'bevel', graphite, [0, y, 0], [1, .07, .61], null, 'hardware');
      if (y < 1) part(cart, 'bevel', steel, [0, y + .13, 0], [.73, .18, .48], null, 'hardware');
    }
    laptop(k.in(cart), 0, 1.08, 0);
    k.person({ at: [6.18, 0, .88], pose: 'stand', yaw: .55, seed: 'rack-cart', top: cyan });
    k.person({ at: [2.97, 0, 1.34], pose: 'tablet', yaw: 2.84, seed: 'rack-check', top: '#5571a4' });
  },
};
