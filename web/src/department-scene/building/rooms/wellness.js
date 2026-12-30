import { palette, linearLamp, plant } from '../props.js';
import { pedals } from '../people.js';

// Wellness studio: treadmills and bikes at the front glass, free weights at a mirror wall,
// yoga mats in the daylight and two nap pods behind a timber screen.
// The outer side (x = +width / 2) is glass, so the tall pieces stand on the inner wall.
const { ink, graphite, walnut, brass, cream, oak } = palette;
const sage = '#8fb39f', deep = '#2f6f5e', steel = '#c8ced6', white = '#f4f6f8', mist = '#e9dcff';
const flat = [-Math.PI / 2, 0, 0], faceRight = [0, Math.PI / 2, 0], onSide = [0, 0, Math.PI / 2];
const font = (size, weight = 'bold') => weight + ' ' + size + 'px "Avenir Next", "Helvetica Neue", Arial, sans-serif';

function schedule(c, w, h) {
  c.fillStyle = '#f6f2e8'; c.fillRect(0, 0, w, h);
  c.fillStyle = deep; c.fillRect(0, 0, w, 62);
  c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = font(32); c.textAlign = 'left'; c.fillText('TODAY', 24, 33);
  [['07:30', 'Morning yoga'], ['12:15', 'Desk stretch'], ['13:00', 'Quiet hour'], ['17:30', 'Spin class'], ['18:30', 'Breath work']].forEach(([time, name], i) => {
    const y = 96 + i * 42;
    c.fillStyle = i % 2 ? '#ece6d8' : '#f6f2e8'; c.fillRect(0, y - 21, w, 42);
    c.fillStyle = deep; c.font = font(26); c.fillText(time, 24, y);
    c.fillStyle = '#33413b'; c.font = font(26, 'normal'); c.fillText(name, 130, y);
  });
}

const lettering = (text, tint, size) => (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.fillStyle = tint; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(h * size, '600');
  const gap = w / (text.length + 1);
  [...text].forEach((letter, i) => c.fillText(letter, gap * (i + 1), h * .54));
};

// Treadmill, runner facing +z.
function treadmill(kit, x, z, runner) {
  const local = kit.in(kit.object(null, [x, 0, z])), { part, rod } = local;
  part(null, 'plane', 'white', [0, .04, 0], [1.2, 2.3, 1], flat, 'contact');
  part(null, 'bevel', graphite, [0, .14, -.05], [.8, .16, 1.75], null, 'hardware');
  part(null, 'box', '#15181d', [0, .235, -.12], [.56, .02, 1.5]);
  part(null, 'bevel', white, [0, .27, .76], [.8, .24, .4], null, 'gloss');
  part(null, 'bevel', ink, [0, 1.5, .9], [.72, .4, .07], [.35, 0, 0], 'gloss');
  part(null, 'plane', 'white', [0, 1.51, .862], [.5, .28, 1], [.35, Math.PI, 0], 'screen2');
  rod(null, steel, [-.36, 1.3, .84], [.36, 1.3, .84], .03, 'hardware');
  for (const side of [-1, 1]) {
    part(null, 'bevel', steel, [side * .36, .25, -.1], [.09, .05, 1.5], null, 'hardware');
    rod(null, steel, [side * .36, .3, .7], [side * .36, 1.42, .88], .035, 'hardware');
    rod(null, ink, [side * .36, 1.24, .84], [side * .36, 1.14, .34], .028);
  }
  local.fine.part(null, 'box', '#34d399', [0, 1.36, .8], [.16, .03, .02], [.35, 0, 0], 'light');
  local.fine.part(null, 'drum', '#7dd3fc', [.27, 1.47, .82], [.07, .2, .07], null, 'gloss');
  kit.block(x, z, .9, 1.95);
  if (runner) kit.person({ at: [x, .245, z - .12], yaw: 0, pose: 'run', ...runner });
}

// Exercise bike, rider facing +z.
function bike(kit, x, z, rider) {
  const local = kit.in(kit.object(null, [x, 0, z])), { part, rod } = local;
  part(null, 'plane', 'white', [0, .04, 0], [.9, 1.5, 1], flat, 'contact');
  for (const dz of [-.46, .5]) part(null, 'bevel', graphite, [0, .05, dz], [.52, .07, .1], null, 'hardware');
  rod(null, white, [0, .1, -.44], [0, .56, .36], .05, 'gloss');
  rod(null, white, [0, .34, -.08], [0, .98, -.24], .04, 'gloss');
  rod(null, white, [0, .5, .34], [0, 1.24, .46], .04, 'gloss');
  part(null, 'drum', ink, [0, .4, .4], [.52, .07, .52], onSide, 'gloss');
  part(null, 'drum', sage, [0, .4, .4], [.3, .08, .3], onSide, 'gloss');
  part(null, 'soft', ink, [0, 1.01, -.24], [.22, .08, .3], null, 'fabric');
  rod(null, ink, [-.25, 1.26, .46], [.25, 1.26, .46], .022);
  for (const side of [-1, 1]) rod(null, ink, [side * .25, 1.26, .46], [side * .25, 1.24, .3], .022);
  part(null, 'bevel', ink, [0, 1.37, .5], [.22, .15, .03], [.35, 0, 0], 'gloss');
  part(null, 'plane', '#34d399', [0, 1.372, .483], [.17, .1, 1], [.35, Math.PI, 0], 'light');
  const crank = kit.object(local.root, [0, .4, .02], 0, true), turning = kit.in(crank);
  for (const side of [-1, 1]) {
    turning.rod(null, steel, [side * .1, 0, 0], [side * .1, side * .17, 0], .016, 'hardware');
    turning.part(null, 'bevel', ink, [side * .17, side * .17, 0], [.12, .03, .08]);
  }
  kit.block(x, z, .6, 1.2);
  if (!rider) return;
  const { rig } = kit.person({ at: [x, 0, z - .24], yaw: 0, pose: 'bike', seat: 1.03, ...rider });
  kit.animate(time => { crank.rotation.x = pedals(rig, time); });
}

// Nap pod with its head under a hood at +x. The hood is lit softly from inside.
function pod(kit, x, z, used) {
  const local = kit.in(kit.object(null, [x, 0, z])), { part } = local;
  part(null, 'plane', 'white', [0, .04, 0], [2.6, 1.4, 1], flat, 'contact');
  part(null, 'bevel', walnut, [0, .14, 0], [2, .28, .86], null, 'wood');
  for (const side of [-1, 1]) part(null, 'box', mist, [0, .03, side * .45], [1.9, .02, .02], null, 'light');
  part(null, 'soft', white, [0, .5, 0], [2.14, .46, .96], null, 'gloss');
  part(null, 'soft', '#dfe6dc', [-.05, .72, 0], [1.9, .14, .72], null, 'fabric');
  part(null, 'pipe', white, [.52, .72, 0], [.95, 1.08, .95], onSide, 'gloss');
  part(null, 'pipe', mist, [.52, .72, 0], [-.92, 1.06, .92], onSide, 'light');      // mirrored, so the inside shows
  part(null, 'disc', white, [1.062, .72, 0], [.95, .95, 1], faceRight, 'gloss');
  part(null, 'disc', mist, [1.05, .72, 0], [.92, .92, 1], [0, -Math.PI / 2, 0], 'light');
  part(null, 'loop', brass, [-.02, .72, 0], [.475, .475, .12], faceRight, 'metal');
  part(null, 'soft', '#ffffff', [.72, .84, 0], [.36, .11, .5], null, 'fabric');
  part(null, 'ball', used ? '#f59e0b' : '#34d399', [-.03, 1.22, 0], [.03, .03, .03], null, 'light');
  if (used) {
    part(null, 'soft', '#b8a1e3', [-.1, .84, 0], [1.3, .22, .62], null, 'fabric');
    part(null, 'ball', '#cda17d', [.66, .95, .02], [.13, .12, .14]);
    part(null, 'ball', '#40322b', [.72, .97, .02], [.13, .12, .145]);
    for (const dz of [-.1, .1]) local.fine.part(null, 'ball', '#3b4250', [-1.25, .06, .3 + dz], [.14, .06, .07]);
  } else part(null, 'soft', '#b8a1e3', [-.6, .83, 0], [.5, .08, .6], null, 'fabric');
  kit.block(x, z, 2.2, 1);
}

export default {
  type: 'wellness',
  mood: { ambient: 1.75, sun: 3.7, environment: .36, sky: '#eaf7ff', floor: '#9cae93', lamp: '#f2fff6', glow: 6 },
  tour: room => {
    const door = room.doorway, hw = room.width / 2;
    return [
      { eye: [door, 1.8, -3.5], look: [1, 1.1, 1.4], text: 'The wellness studio, bright and calm' },
      { eye: [door + 2.2, 1.8, -2.5], look: [hw - 1.5, .8, -3.1], text: 'Two nap pods in the quiet zone' },
      { eye: [-.55, 1.8, .1], look: [hw - 1.4, .8, .7], text: 'Yoga mats in the corner daylight' },
      { eye: [-.7, 1.8, 1.25], look: [-hw + 1.6, 1.15, 3.6], text: 'Treadmills and bikes face the view' },
    ];
  },
  build(room, kit) {
    const { part, rod } = kit, { high, fine, ceiling } = kit;
    const W = room.width, hw = W / 2, H = room.height, door = room.doorway;

    // Pale timber floor with rubber under the machines and weights; daylight lamps and a slow fan.
    part(null, 'box', '#dcbf95', [0, .03, 0], [W - .12, .012, 8.9], null, 'parquet');
    part(null, 'box', '#3d444b', [-.55, .037, 3.25], [W - 1.3, .012, 2.3], null, 'floor');
    part(null, 'box', '#3d444b', [-hw + 1.45, .037, .25], [2.7, .012, 3.6], null, 'floor');
    for (const z of [-2.6, .2, 2.9]) for (const x of [-hw / 2, hw / 2]) linearLamp(kit, x, z, H, 2.4, 0, '#fbfff4');
    for (let i = 0; i < 6; i++) ceiling.part(null, 'bevel', oak[1], [0, H - .07, -3.9 + i * 1.56], [W - .3, .08, .12], null, 'wood');
    const fan = kit.object(null, [hw - 2.1, H - .42, .5], 0, true), blades = kit.ceiling.in(fan);
    ceiling.rod(null, brass, [hw - 2.1, H, .5], [hw - 2.1, H - .4, .5], .025, 'metal');
    blades.part(null, 'drum', brass, [0, 0, 0], [.26, .1, .26], null, 'metal');
    for (let i = 0; i < 4; i++) blades.part(null, 'bevel', walnut, [Math.sin(i * Math.PI / 2) * .62, 0, Math.cos(i * Math.PI / 2) * .62], [.17, .02, 1], [0, i * Math.PI / 2, .12], 'wood');

    // Machines at the front glass.
    const row = 3.22;
    treadmill(kit, -hw + .75, row, { seed: 'well-run-1', top: '#38bdf8', legs: '#1f2937' });
    treadmill(kit, -hw + 1.85, row);
    treadmill(kit, -hw + 2.95, row, { seed: 'well-run-2', top: '#f472b6', legs: '#312e81' });
    bike(kit, -hw + 4.05, row + .25, { seed: 'well-bike-1', top: '#a3e635', legs: '#1f2937' });
    bike(kit, -hw + 5, row + .25);
    bike(kit, -hw + 5.95, row + .25, { seed: 'well-bike-2', top: '#fb923c', legs: '#334155', cadence: 4.6 });
    fine.part(null, 'soft', white, [-hw + 1.85, .33, row - .7], [.3, .06, .5], null, 'fabric');           // towel left on the idle treadmill
    plant(kit, hw - .6, 3.85, 1.35, 2);
    plant(kit, hw - 1.35, 4.05, .9, 3);

    // Mirror wall with a barre, dumbbells, kettlebells and a bench.
    const mz = .3, mx = -hw + .1;
    high.part(null, 'bevel', walnut, [mx + .01, 1.42, mz], [.04, 2.36, 3.72], null, 'wood');
    for (let i = 0; i < 3; i++) high.part(null, 'box', '#e4edf1', [mx + .035, 1.42, mz - 1.22 + i * 1.22], [.02, 2.24, 1.19], null, 'metal');
    rod(null, brass, [mx + .3, 1.08, mz + .1], [mx + .3, 1.08, mz + 1.75], .022, 'metal');
    for (const dz of [.2, 1.65]) rod(null, brass, [mx + .05, 1.08, mz + dz], [mx + .3, 1.08, mz + dz], .016, 'metal');
    const rack = kit.in(kit.object(null, [-hw + .5, 0, mz - 1]));
    for (const dz of [-.82, .82]) rack.part(null, 'bevel', graphite, [0, .5, dz], [.5, 1, .05], null, 'hardware');
    [[.42, .1], [.84, -.04]].forEach(([y, x], tier) => {
      rack.part(null, 'bevel', graphite, [x, y, 0], [.36, .04, 1.66], [0, 0, -.22], 'hardware');
      for (let i = 0; i < 5; i++) {
        const z = -.64 + i * .32, size = .11 + (tier ? i : i + 5) * .009;
        rack.part(null, 'tube', steel, [x, y + .09, z], [.032, .3, .032], onSide, 'metal');
        for (const side of [-1, 1]) rack.part(null, 'tube', tier ? deep : ink, [x + side * .11, y + .09, z], [size, .09, size], onSide, 'gloss');
      }
    });
    kit.block(-hw + .5, mz - 1, .6, 1.8);
    for (let i = 0; i < 3; i++) {
      const z = mz + .45 + i * .34, size = .1 + i * .02;
      part(null, 'ball', [sage, deep, ink][i], [-hw + .42, size, z], [size, size, size], null, 'gloss');
      part(null, 'loop', [sage, deep, ink][i], [-hw + .42, size * 2, z], [size * .6, size * .55, size * .5], faceRight);
    }
    part(null, 'ball', '#7fd3c4', [-hw + .62, .34, mz + 1.7], [.34, .34, .34], null, 'gloss');
    const bx = -hw + 1.9, bz = mz - .9;
    part(null, 'soft', ink, [bx, .52, bz], [.36, .1, 1.3], null, 'fabric');
    for (const dz of [-.5, .5]) part(null, 'bevel', graphite, [bx, .24, bz + dz], [.4, .46, .06], null, 'hardware');
    fine.part(null, 'soft', white, [bx, .6, bz - .45], [.3, .05, .22], null, 'fabric');
    kit.block(bx, bz, .5, 1.4);

    // Water point and fresh towels on the inner wall.
    const wz = -2.6, wx = -hw + .36;
    part(null, 'bevel', '#f1ede4', [wx, .46, wz], [.5, .92, 1.3], null, 'gloss');
    part(null, 'bevel', oak[1], [wx + .01, .94, wz], [.56, .05, 1.36], null, 'wood');
    part(null, 'drum', '#bfe6f2', [wx, 1.2, wz - .32], [.3, .42, .3], null, 'water');
    part(null, 'drum', oak[2], [wx, .99, wz - .32], [.32, .05, .32], null, 'wood');
    part(null, 'drum', oak[2], [wx, 1.43, wz - .32], [.32, .04, .32], null, 'wood');
    fine.rod(null, brass, [wx + .15, 1.03, wz - .32], [wx + .23, 1.01, wz - .32], .014, 'metal');
    for (let i = 0; i < 3; i++) fine.part(null, 'drum', ['#9fc96a', '#f2c14e', '#9fc96a'][i], [wx + Math.sin(i * 2.1) * .07, 1.1 + i * .1, wz - .32 + Math.cos(i * 2.1) * .07], [.09, .012, .09], [.6, i, 0]);
    for (let i = 0; i < 6; i++) fine.part(null, 'taper', '#dff1f5', [wx + .02, 1 + Math.floor(i / 3) * .06, wz + .1 + (i % 3) * .13], [.09, .11, .09], null, 'glass');
    high.part(null, 'bevel', oak[1], [wx - .08, 1.85, wz], [.36, .9, 1.3], null, 'wood');
    high.part(null, 'box', '#f6f2e8', [wx - .06, 1.85, wz], [.34, .8, 1.2]);
    high.part(null, 'bevel', oak[1], [wx - .06, 1.85, wz], [.35, .04, 1.22], null, 'wood');
    for (let i = 0; i < 8; i++) high.part(null, 'tube', [white, sage, white, '#cfe3d8'][i % 4], [wx + .02, 1.56 + Math.floor(i / 4) * .44, wz - .45 + (i % 4) * .3], [.2, .3, .2], onSide, 'fabric');
    part(null, 'pipe', '#b08a5e', [wx + .05, .28, wz + 1], [.46, .56, .46], null, 'fabric');             // basket for used towels
    part(null, 'soft', white, [wx + .05, .5, wz + 1], [.36, .16, .34], [0, .5, .2], 'fabric');
    kit.block(wx, wz + .2, .6, 2.1);
    high.decal(null, { key: 'wellness-today', size: [384, 300], draw: schedule, at: [mx + .03, 1.75, -4.02], scale: [.7, .55], rotation: faceRight, lit: true });
    high.decal(null, { key: 'wellness-breathe', size: [768, 128], transparent: true, draw: lettering('BREATHE', deep, .7), at: [mx + .03, 3.02, mz], scale: [3, .5], rotation: faceRight, lit: true });

    // Yoga mats beside the outer glass.
    const yz = .55, mats = [['#b8a1e3', hw - 3.2], ['#9fc9b4', hw - 2.15], ['#f0a79a', hw - 1.1]];
    mats.forEach(([tint, x]) => part(null, 'bevel', tint, [x, .046, yz], [.68, .02, 1.9], null, 'fabric'));
    kit.person({ at: [mats[1][1], .05, yz], yaw: Math.PI / 2, pose: 'yoga', seed: 'well-yoga', top: '#c4b5fd', legs: '#4c1d95' });
    kit.person({ at: [mats[2][1], .05, yz - .1], yaw: -Math.PI / 2 - .3, pose: 'stand', seed: 'well-coach', top: deep, legs: '#1f2937' });
    part(null, 'tube', '#f0a79a', [mats[0][1], .12, yz + .75], [.16, .66, .16], onSide, 'fabric');           // spare mat, rolled up
    for (const dz of [0, .26]) part(null, 'bevel', '#c9a27a', [mats[0][1] + .1, .1, yz - .7 + dz], [.26, .1, .16], [0, dz, 0]);
    fine.part(null, 'drum', '#7dd3fc', [mats[0][1] - .22, .17, yz - .4], [.07, .24, .07], null, 'gloss');
    fine.part(null, 'soft', white, [mats[0][1] - .05, .09, yz + .1], [.3, .06, .42], [0, .3, 0], 'fabric');
    for (let i = 0; i < 3; i++) {                              // hanging plants at the corner glass
      const z = -.7 + i * 1.25, drop = 2.55 + (i % 2) * .2;
      ceiling.rod(null, ink, [hw - .45, H, z], [hw - .45, drop + .12, z], .008);
      ceiling.part(null, 'taper', '#f1ede4', [hw - .45, drop, z], [.3, .26, .3]);
      for (let k = 0; k < 7; k++) ceiling.part(null, 'ball', palette.leaves[k % 4], [hw - .45 + Math.sin(k * 2.4) * .17, drop + .08 - (k % 3) * .2, z + Math.cos(k * 2.4) * .17], [.07, .15, .05], [.3, k, .4]);
    }

    // Quiet zone: two nap pods behind a slatted timber screen.
    const qx = hw - 1.55, screenZ = -1.5, from = hw - 2.75;
    pod(kit, qx, -3.7, true);
    pod(kit, qx, -2.38, false);
    part(null, 'box', '#8fa596', [qx - .1, .037, -3.05], [3, .012, 2.7], null, 'carpet');
    for (let i = 0; i < 14; i++) {
      part(null, 'bevel', oak[i % 5], [from + i * .2, .55, screenZ], [.07, 1.1, .13], null, 'wood');
      high.part(null, 'bevel', oak[i % 5], [from + i * .2, 1.65, screenZ], [.07, 1.1, .13], null, 'wood');
    }
    high.part(null, 'bevel', walnut, [from + 1.3, 2.22, screenZ], [2.76, .06, .17], null, 'wood');
    part(null, 'bevel', walnut, [from + 1.3, .03, screenZ], [2.76, .06, .17], null, 'wood');
    kit.block(from + 1.3, screenZ, 2.8, .2);
    high.part(null, 'bevel', deep, [from + 1.3, 1.72, screenZ + .08], [1.5, .3, .03], null, 'gloss');
    high.decal(null, { key: 'wellness-quiet', size: [512, 96], transparent: true, draw: lettering('QUIET ZONE', '#f6f2e8', .6), at: [from + 1.3, 1.72, screenZ + .1], scale: [1.4, .26] });
    part(null, 'drum', walnut, [hw - 3.05, .5, -3.05], [.4, .04, .4], null, 'wood');                        // side table with a lamp
    part(null, 'tube', graphite, [hw - 3.05, .25, -3.05], [.05, .48, .05], null, 'hardware');
    part(null, 'ball', '#ffe9c4', [hw - 3.05, .62, -3.05], [.1, .1, .1], null, 'light');
    fine.part(null, 'box', '#416e5c', [hw - 2.95, .535, -2.95], [.2, .03, .15], [0, .4, 0]);
    plant(kit, hw - .5, -1.95, .9, 1);
    plant(kit, door + 1.3, -4.05, 1.1, 0);

    // People between sets.
    kit.person({ at: [bx + .05, 0, bz + .2], yaw: Math.PI / 2, pose: 'sit-drink', seat: .57, seed: 'well-rest', top: '#fde047', legs: '#1f2937' });
    kit.person({ at: [-hw + .95, 0, mz + .95], yaw: .6, pose: 'talk', seed: 'well-chat-1', top: '#f87171', legs: '#334155' });
    kit.person({ at: [-hw + 1.4, 0, mz + 1.6], yaw: -2.5, pose: 'listen', seed: 'well-chat-2', top: '#60a5fa', legs: '#111827' });
    kit.person({ at: [-hw + 1.05, 0, wz + .05], yaw: -Math.PI / 2, pose: 'phone', seed: 'well-water', top: '#e2e8f0', legs: '#3b4250' });

    kit.animate(time => {
      fan.rotation.y = time * 1.3;
    });
  },
};
