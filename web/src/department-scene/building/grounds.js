import { mug, palette, plant, planter, taskChair } from './props.js';
import { site } from './program.js';

// Main gate and forecourt: portal, gatehouse, vehicle lanes with barriers, sliding gates and rising
// bollards, glass turnstiles, boundary wall, fountain, drop-off loop with cars, flags and the portico.
// Everything is built on the outdoor ground (y = 0 here); x and z are world coordinates.
const { graphite, ink, walnut, brass, cream, violet, cyan, pink, oak } = palette;
const pale = ['#dcd4c6', '#d4cbbb', '#e2dbcf', '#cfc6b6'], sett = ['#615e5a', '#6a6763', '#595653'];
const dark = '#2b323a', steel = '#c3c8ce', glass = '#cfe8f2', tinted = '#94c5d7', warm = '#ffe2b8', navy = '#2f3b55';
const up = [-Math.PI / 2, 0, 0], under = [Math.PI / 2, 0, 0], half = Math.PI / 2;
const LANE = .04, PLAZA = .09, TERRACE = .14, SIDEWALK = .14;       // heights of the road, the paving, the entrance terrace and the sidewalk
const { entry, exit, walk, gate, fountain: pool } = site;
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const during = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d));     // opens from a to b, closes from c to d

// Steel bollard with a ring of light.
function bollard(part, x, y, z) {
  part(null, 'drum', steel, [x, y + .39, z], [.2, .78, .2], null, 'metal');
  part(null, 'drum', warm, [x, y + .66, z], [.206, .04, .206], null, 'light');
  part(null, 'dome', steel, [x, y + .78, z], [.1, .04, .1], null, 'metal');
}

// ---- Signs ----
function spaced(c, text, x, y, gap, paint = true) {
  for (const letter of text) {
    if (paint) c.fillText(letter, x, y);
    x += c.measureText(letter).width + gap;
  }
  return x - gap;
}

// The N mark beside NEXORA STUDIO in glowing letters, on a clear background.
function wordmark(c, w, h) {
  c.clearRect(0, 0, w, h);
  const size = h * .66, gap = h * .15, bold = '700 ' + size + 'px system-ui, sans-serif', thin = '300 ' + size + 'px system-ui, sans-serif';
  c.font = bold;
  const first = spaced(c, 'NEXORA', 0, 0, gap, false);
  c.font = thin;
  const second = spaced(c, 'STUDIO', 0, 0, gap, false);
  const mark = h * .74, total = mark + h * .4 + first + h * .5 + second, fit = Math.min(1, w * .96 / total);
  c.save();
  c.translate((w - total * fit) / 2, 0);
  c.scale(fit, 1);
  c.save();
  c.translate(0, (h - mark) / 2);
  c.scale(mark / 256, mark / 256);
  const diagonal = c.createLinearGradient(0, 0, 256, 256);
  diagonal.addColorStop(0, '#8b5cf6');
  diagonal.addColorStop(1, '#ec4899');
  c.fillStyle = diagonal;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(64, 0); c.lineTo(256, 256); c.lineTo(192, 256); c.closePath(); c.fill();
  c.fillStyle = '#8b5cf6'; c.fillRect(0, 0, 64, 256);
  c.fillStyle = '#22d3ee'; c.fillRect(192, 0, 64, 256);
  c.fillStyle = '#ec4899'; c.beginPath(); c.arc(256, 0, 30, 0, Math.PI * 2); c.fill();
  c.restore();
  c.textBaseline = 'middle';
  c.shadowColor = '#9fe8ff';
  c.shadowBlur = h * .09;
  c.fillStyle = '#ffffff';
  c.font = bold;
  const next = spaced(c, 'NEXORA', mark + h * .4, h * .53, gap) + h * .5;
  c.fillStyle = '#b8f3ff';
  c.font = thin;
  spaced(c, 'STUDIO', next, h * .53, gap);
  c.restore();
}

// Lane sign: a green arrow for the way in or out, a red bar for the wrong way.
const laneSign = text => (c, w, h) => {
  const go = !text.startsWith('NO');
  c.fillStyle = '#0d1326'; c.fillRect(0, 0, w, h);
  c.fillStyle = go ? '#34d399' : '#f87171';
  c.beginPath(); c.arc(h * .5, h * .5, h * .3, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#0d1326';
  if (go) { c.beginPath(); c.moveTo(h * .5, h * .7); c.lineTo(h * .32, h * .46); c.lineTo(h * .44, h * .46); c.lineTo(h * .44, h * .3); c.lineTo(h * .56, h * .3); c.lineTo(h * .56, h * .46); c.lineTo(h * .68, h * .46); c.closePath(); c.fill(); }
  else c.fillRect(h * .3, h * .44, h * .4, h * .12);
  c.fillStyle = '#f5f3ff'; c.textBaseline = 'middle';
  c.font = '700 ' + h * .5 + 'px system-ui, sans-serif';
  spaced(c, text, h * 1.02, h * .53, h * .06);
};

const lettering = (text, tint, weight = 600) => (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.fillStyle = tint; c.textBaseline = 'middle';
  c.font = weight + ' ' + h * .62 + 'px system-ui, sans-serif';
  const width = spaced(c, text, 0, 0, h * .16, false);
  spaced(c, text, (w - width) / 2, h * .54, h * .16);
};

// Four camera pictures for the gatehouse wall.
function cameraWall(c, w, h) {
  c.fillStyle = '#0a0f1c'; c.fillRect(0, 0, w, h);
  ['Gate', 'Entry lane', 'Exit lane', 'Forecourt'].forEach((name, i) => {
    const x = 8 + (i % 2) * w / 2, y = 8 + Math.floor(i / 2) * h / 2, a = w / 2 - 16, b = h / 2 - 16;
    const shade = c.createLinearGradient(0, y, 0, y + b);
    shade.addColorStop(0, '#3b4c63'); shade.addColorStop(.5, '#58697a'); shade.addColorStop(.52, '#7a7468'); shade.addColorStop(1, '#4c4a45');
    c.fillStyle = shade; c.fillRect(x, y, a, b);
    c.strokeStyle = '#d9d2c4'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x + a * (.2 + i * .08), y + b); c.lineTo(x + a * .45, y + b * .52); c.moveTo(x + a * (.9 - i * .07), y + b); c.lineTo(x + a * .6, y + b * .52); c.stroke();
    c.fillStyle = '#1b2231'; c.fillRect(x + a * (.3 + i * .09), y + b * .3, a * .16, b * .24);
    c.fillStyle = '#e8eefc'; c.font = '600 15px system-ui, sans-serif'; c.fillText('CAM ' + (i + 1) + '  ' + name, x + 8, y + 20);
    c.fillStyle = '#f87171'; c.beginPath(); c.arc(x + a - 14, y + 14, 5, 0, 7); c.fill();
  });
}

// ---- Paving ----
function paving(k) {
  const { part } = k, fine = k.fine.part;
  // Pavers on a bed of grout. skip leaves out the pavers hidden under something else.
  const slabs = (x0, x1, z0, z1, top, tints, size, mode = 'stone', skip) => {
    const nx = Math.max(1, Math.round((x1 - x0) / size)), nz = Math.max(1, Math.round((z1 - z0) / size));
    const w = (x1 - x0) / nx, d = (z1 - z0) / nz;
    part(null, 'box', mode === 'stone' ? '#b5ad9f' : '#6d6964', [(x0 + x1) / 2, top - .05, (z0 + z1) / 2], [x1 - x0, .08, z1 - z0], null, 'ground');
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + (i + .5) * w, z = z0 + (j + .5) * d;
      if (skip?.(x, z)) continue;
      part(null, 'box', tints[(i * 5 + j * 3 + (i * j) % 2) % tints.length], [x, top - .04, z], [w - .03, .08, d - .03], [0, (i + j) % 2 * Math.PI, 0], mode);
    }
  };
  const apron = 27.9;      // the sidewalk and the driveways of the street start here
  // One-way drive: in on the left, across the entrance, out on the right.
  slabs(entry - 2.2, entry + 2.2, 15.8, apron, LANE, sett, 1.1, 'ground');
  slabs(exit - 2.2, exit + 2.2, 15.8, apron, LANE, sett, 1.1, 'ground');
  slabs(entry - 2.2, exit + 2.2, 12.6, 15.8, LANE, sett, 1.07, 'ground');
  // Plaza on both sides, and the island with the fountain and the walk from the gate.
  slabs(-13, entry - 2.2, 10.2, gate, PLAZA, pale, 1.7);
  slabs(exit + 2.2, 13, 10.2, gate, PLAZA, pale, 1.6);
  slabs(entry - 2.2, -6.4, 10.2, 12.6, PLAZA, pale, 1.6);
  slabs(6.4, exit + 2.2, 10.2, 12.6, PLAZA, pale, 1.7);
  part(null, 'box', pale[3], [0, PLAZA - .04, 12.45], [12.8, .08, .3], null, 'stone');
  slabs(entry + 2.2, exit - 2.2, 15.8, apron, PLAZA, pale, 1.5, 'stone', (x, z) => Math.hypot(x - pool.x, z - pool.z) < 2.1);
  part(null, 'box', pale[1], [.9, PLAZA - .04, 15.5], [9, .08, .6], null, 'stone');
  part(null, 'box', pale[1], [.9, PLAZA - .04, 14.9], [7.8, .08, .6], null, 'stone');
  for (const x of [-3, 4.8]) part(null, 'drum', pale[1], [x, PLAZA - .04, 15.2], [1.2, .08, 1.2], null, 'stone');
  // Entrance terrace, level with the hall floor.
  slabs(-6.4, 6.4, 10.2, 12.3, TERRACE, [pale[2], pale[0]], 1.6);
  part(null, 'box', '#8d877f', [0, TERRACE + .003, 10.95], [3.6, .012, 1.3], null, 'carpet');
  fine(null, 'box', brass, [0, TERRACE, 12.3], [12.8, .02, .04], null, 'hardware');
  for (const x of [-1.95, 1.95]) fine(null, 'box', warm, [x, TERRACE + .004, 11.25], [.05, .01, 1.9], null, 'light');
  // Crossing in front of the entrance, stop lines and lane arrows.
  for (let i = 0; i < 6; i++) part(null, 'box', pale[2], [-.3 + i * .76, LANE + .004, 13.6], [.42, .012, 1.9], null, 'ground');
  for (const [x, stop, way] of [[entry, 27.5, -1], [exit, 23.35, 1]]) {
    part(null, 'box', pale[2], [x, LANE + .004, stop], [4, .012, .22], null, 'ground');
    for (const z of [18.2, 21.6]) for (const lean of [-1, 1]) {
      part(null, 'box', pale[2], [x + lean * .3, LANE + .004, z], [.16, .012, 1.1], [0, Math.atan2(lean * .55, -way * .9), 0], 'ground');
    }
  }
  for (let i = 0; i < 9; i++) for (const x of [entry + 2.32, exit - 2.32]) fine(null, 'drum', i % 3 ? warm : cyan, [x, PLAZA + .004, 16.4 + i], [.09, .01, .09], null, 'light');
  for (const [x, z] of [[entry - 1.9, 20], [exit + 1.9, 20], [entry - 1.9, 14.2], [exit + 1.9, 14.2]]) fine(null, 'box', '#3a3d40', [x, LANE + .004, z], [.36, .01, .7], null, 'hardware');
  // Light lines in the paving beside the walk from the street.
  for (const dx of [-1.2, 1.2]) fine(null, 'box', warm, [walk + dx, .144, 29.2], [.05, .01, 2.4], null, 'light');
  for (let i = 0; i < 7; i++) fine(null, 'drum', brass, [walk - 1.2 + i * .4, PLAZA + .004, 24.6], [.09, .01, .09], null, 'hardware');
}

// ---- Portal ----
function portal(k) {
  const { part, rod } = k, fine = k.fine.part;
  for (const side of [-1, 1]) {
    const x = side * 10.7;
    part(null, 'bevel', pale[2], [x, 3, gate], [1.4, 6, 1.5], null, 'stone');
    part(null, 'bevel', dark, [x, .16, gate], [1.52, .32, 1.62], null, 'hardware');
    part(null, 'box', brass, [x, 4.86, gate], [1.43, .06, 1.53], null, 'hardware');
    part(null, 'box', side < 0 ? violet : pink, [x, 2.6, gate + .755], [.07, 4.1, .02], null, 'light');
    part(null, 'box', warm, [x - side * .705, 2.6, gate], [.02, 4.1, .07], null, 'light');
    k.block(x, gate, 1.5, 1.6);
  }
  part(null, 'bevel', dark, [0, 5.6, gate], [22.8, 1.25, 1.6], null, 'hardware');
  for (const dz of [-.72, .72]) part(null, 'box', brass, [0, 6.235, gate + dz], [22.6, .03, .06], null, 'hardware');
  part(null, 'box', walnut, [0, 4.96, gate], [19.9, .05, 1.3], null, 'wood');
  for (const dz of [-.58, .58]) part(null, 'box', warm, [0, 4.95, gate + dz], [19.9, .03, .06], null, 'light');
  [violet, cyan, pink].forEach((tint, i) => part(null, 'box', tint, [(i - 1) * 7.4, 5.04, gate + .805], [7.4, .045, .02], null, 'light'));
  for (let i = 0; i < 40; i++) fine(null, 'box', '#6f4329', [-9.75 + i * .5, 4.93, gate], [.04, .02, 1.28]);
  for (const face of [1, -1]) {
    k.decal(null, { key: 'nexora-wordmark', size: [1600, 176], draw: wordmark, at: [0, 5.63, gate + face * .812], scale: [10.9, 1.2], rotation: [0, face > 0 ? 0 : Math.PI, 0], transparent: true });
  }
  // Lane signs under the beam. The first text faces the street, the second the forecourt.
  for (const [x, texts] of [[entry, ['ENTRY', 'NO EXIT']], [exit, ['NO ENTRY', 'EXIT']]]) {
    part(null, 'bevel', ink, [x, 4.52, gate], [2.5, .58, .1], null, 'gloss');
    for (const dx of [-1, 1]) rod(null, dark, [x + dx, 4.8, gate], [x + dx, 4.95, gate], .025, 'hardware');
    texts.forEach((text, i) => k.decal(null, { key: 'lane-' + text, size: [448, 96], draw: laneSign(text), at: [x, 4.52, gate + (i ? -.056 : .056)], scale: [2.38, .51], rotation: [0, i ? Math.PI : 0, 0] }));
  }
  // Stone wall between the left pylon and the entry lane.
  part(null, 'bevel', pale[1], [-9.03, 1.05, gate], [1.95, 2.1, .44], null, 'stone');
  part(null, 'box', pale[2], [-9.03, 2.13, gate], [2.02, .07, .52], null, 'stone');
  part(null, 'bevel', ink, [-9.03, 1.5, gate + .225], [1.6, .3, .03], null, 'gloss');
  k.decal(null, { key: 'nexora-wordmark', size: [1600, 176], draw: wordmark, at: [-9.03, 1.5, gate + .243], scale: [1.5, .165], transparent: true });
  part(null, 'box', warm, [-9.03, 1.9, gate + .225], [1.6, .03, .02], null, 'light');
  for (const side of [-1, 1]) for (const dx of [-.4, .4]) fine(null, 'drum', warm, [side * 10.7 + dx, .012, gate + 1], [.16, .02, .16], null, 'light');
  k.block(-9.03, gate, 1.95, .6);
}

// ---- Vehicle lanes: sliding gate, barrier arm, rising bollards, camera pole, intercom ----
function laneGear(k) {
  const { part, rod } = k, fine = k.fine.part;
  const gateZ = gate - .95;
  // side: the way the gate slides open, and the side of the lane where the barrier stands.
  return [[entry, -1, 26.95, 24.2, 28.5], [exit, 1, 23.9, 27.3, 22.8]].map(([x, side, armZ, postZ, poleZ]) => {
    const leaf = k.object(null, [x, LANE, gateZ], 0, true);
    part(leaf, 'bevel', dark, [0, .2, 0], [4.5, .16, .1], null, 'hardware');
    part(leaf, 'bevel', dark, [0, 1.98, 0], [4.5, .1, .1], null, 'hardware');
    for (const dx of [-2.19, 2.19]) part(leaf, 'bevel', dark, [dx, 1.09, 0], [.12, 1.9, .1], null, 'hardware');
    part(leaf, 'box', '#39424c', [0, .6, 0], [4.28, .66, .04], null, 'hardware');
    part(leaf, 'box', brass, [0, .97, 0], [4.28, .06, .07], null, 'hardware');
    part(leaf, 'bevel', brass, [0, .6, 0], [.32, .32, .07], [0, 0, Math.PI / 4], 'hardware');
    for (let i = 0; i < 17; i++) part(leaf, 'box', i % 4 ? dark : brass, [-2 + i * .25, 1.46, 0], [.05, .94, .05], null, 'hardware');
    part(leaf, 'box', cyan, [0, 2.036, 0], [4.3, .014, .03], null, 'light');
    for (const dx of [-1.7, 1.7]) part(leaf, 'drum', graphite, [dx, .08, 0], [.16, .06, .16], [half, 0, 0], 'hardware');
    part(null, 'box', steel, [x + side * 2.25, LANE + .012, gateZ], [9.1, .02, .07], null, 'hardware');
    part(null, 'bevel', dark, [x - side * 2.37, 1.12, gateZ], [.14, 2.2, .24], null, 'hardware');
    for (const dz of [-.12, .12]) part(null, 'bevel', dark, [x + side * 2.42, 1.12, gateZ + dz], [.08, 2.2, .08], null, 'hardware');

    const px = x + side * 2.52;
    part(null, 'bevel', dark, [px, .6, armZ], [.44, 1.12, .44], null, 'hardware');
    part(null, 'bevel', brass, [px, 1.18, armZ], [.46, .05, .46], null, 'hardware');
    for (const dz of [-.225, .225]) part(null, 'box', cyan, [px, .85, armZ + dz], [.2, .03, .02], null, 'light');
    const arm = k.object(null, [px, 1, armZ], 0, true);
    part(arm, 'bevel', cream, [-side * 2.4, 0, 0], [4.75, .11, .07], null, 'gloss');
    for (let i = 0; i < 5; i++) part(arm, 'box', i % 2 ? violet : dark, [-side * (.8 + i * .9), 0, 0], [.3, .116, .076]);
    part(arm, 'box', '#ff5a6b', [-side * 2.5, -.064, 0], [3.9, .02, .03], null, 'light');
    part(arm, 'bevel', dark, [side * .05, 0, 0], [.5, .22, .16], null, 'hardware');
    part(null, 'tube', dark, [px - side * 4.82, .5, armZ], [.08, .86, .08], null, 'hardware');
    part(null, 'bevel', dark, [px - side * 4.82, .93, armZ], [.16, .06, .2], null, 'hardware');

    const posts = k.object(null, [x, LANE, postZ], 0, true);
    for (const dx of [-1.4, 0, 1.4]) {
      part(posts, 'drum', steel, [dx, .4, 0], [.26, .8, .26], null, 'metal');
      part(posts, 'drum', cyan, [dx, .7, 0], [.268, .045, .268], null, 'light');
      part(posts, 'dome', steel, [dx, .8, 0], [.13, .05, .13], null, 'metal');
      part(null, 'drum', dark, [x + dx, LANE + .008, postZ], [.38, .015, .38], null, 'hardware');
    }

    const cx = x + side * 2.75;
    rod(null, dark, [cx, 0, poleZ], [cx, 3.5, poleZ], .06, 'hardware');
    rod(null, dark, [cx, 3.4, poleZ], [cx - side * .8, 3.4, poleZ], .035, 'hardware');
    part(null, 'bevel', cream, [cx - side * .8, 3.2, poleZ], [.2, .18, .44], [side * (armZ - poleZ) > 0 ? .3 : -.3, 0, 0]);
    part(null, 'drum', dark, [cx, .12, poleZ], [.3, .24, .3], null, 'hardware');
    fine(null, 'ball', '#ff5a6b', [cx - side * .8, 3.31, poleZ], [.025, .025, .025], null, 'light');
    return { x, side, leaf, arm, posts };
  });
}

// Intercom column beside the driver's window at the entry lane.
function intercom(k) {
  const { part } = k, fine = k.fine.part, x = entry + 2.42, z = 28.95;
  part(null, 'bevel', dark, [x, PLAZA + .68, z], [.2, 1.36, .28], null, 'hardware');
  part(null, 'bevel', brass, [x, PLAZA + 1.38, z], [.22, .04, .3], null, 'hardware');
  part(null, 'plane', 'white', [x - .102, PLAZA + 1.08, z], [.2, .16, 1], [0, -half, 0], 'screen1');
  fine(null, 'ring', cyan, [x - .104, PLAZA + .86, z], [.05, .05, .2], [0, half, 0], 'light');
  fine(null, 'box', '#11161c', [x - .102, PLAZA + .7, z], [.01, .1, .14]);
}

// ---- Gatehouse and the canopy over the turnstiles ----
function gatehouse(k) {
  const g = k.in(k.object(null, [-1.65, PLAZA, gate]));
  const { part } = g, fine = g.fine.part;
  part(null, 'bevel', pale[3], [0, .05, 0], [3.4, .1, 3.1], null, 'stone');
  // Stone plinth with glass above on the lane and street sides, walnut at the back, a glass door to the walk.
  part(null, 'bevel', pale[1], [-1.58, .55, 0], [.16, .9, 3], null, 'stone');
  part(null, 'bevel', pale[1], [0, .55, 1.43], [3.3, .9, .16], null, 'stone');
  part(null, 'box', walnut, [0, 1.5, -1.43], [3.3, 2.8, .12], null, 'wood');
  for (let i = 0; i < 16; i++) fine(null, 'box', '#7a4a2c', [-1.5 + i * .2, 1.5, -1.5], [.05, 2.76, .03], null, 'wood');
  part(null, 'box', warm, [0, 2.72, -1.5], [3, .03, .02], null, 'light');
  part(null, 'bevel', ink, [0, 2.05, -1.515], [1.9, .3, .04], null, 'gloss');
  g.decal(null, { key: 'nexora-wordmark', size: [1600, 176], draw: wordmark, at: [0, 2.05, -1.537], scale: [1.8, .2], rotation: [0, Math.PI, 0], transparent: true });
  part(null, 'box', glass, [-1.58, 1.95, 0], [.04, 1.9, 2.9], null, 'glass');
  part(null, 'box', glass, [0, 1.95, 1.43], [3.1, 1.9, .04], null, 'glass');
  part(null, 'box', glass, [1.58, 1.5, 0], [.04, 2.8, 2.9], null, 'glass');
  for (const x of [-1.58, 1.58]) for (const z of [-1.43, 1.43]) part(null, 'bevel', dark, [x, 1.5, z], [.13, 2.8, .13], null, 'hardware');
  part(null, 'box', dark, [0, 1.95, 1.43], [.06, 1.9, .08], null, 'hardware');
  part(null, 'box', dark, [-1.58, 1.95, 0], [.08, 1.9, .06], null, 'hardware');
  for (const z of [-.55, .55]) part(null, 'box', dark, [1.58, 1.33, z], [.07, 2.46, .06], null, 'hardware');
  part(null, 'box', dark, [1.58, 2.58, 0], [.07, .06, 1.16], null, 'hardware');
  fine(null, 'tube', brass, [1.63, 1.15, .4], [.03, .5, .03], null, 'hardware');
  part(null, 'bevel', brass, [-1.76, 1.02, .35], [.3, .04, .9], null, 'hardware');
  // Desk with three monitors toward the entry lane, camera wall behind the guard.
  part(null, 'bevel', oak[1], [-1.1, 1.02, -.1], [.74, .07, 2.3], null, 'wood');
  part(null, 'bevel', oak[1], [-.02, 1.02, .98], [1.5, .07, .66], null, 'wood');
  for (const z of [-1.2, 1.24]) part(null, 'bevel', dark, [-1.1, .55, z], [.66, .9, .05], null, 'hardware');
  [-.82, -.12, .58].forEach((z, i) => {
    const yaw = half + (i - 1) * -.3;
    part(null, 'bevel', ink, [-1.24 + Math.abs(i - 1) * .06, 1.4, z], [.62, .4, .04], [0, yaw, 0], 'gloss');
    part(null, 'plane', 'white', [-1.217 + Math.abs(i - 1) * .06, 1.4, z], [.57, .35, 1], [0, yaw, 0], 'screen' + i);
    part(null, 'tube', dark, [-1.27 + Math.abs(i - 1) * .06, 1.13, z], [.05, .18, .05], null, 'hardware');
  });
  part(null, 'bevel', ink, [.1, 1.92, -1.34], [2.4, 1.2, .06], null, 'gloss');
  g.decal(null, { key: 'gate-cameras', size: [512, 256], draw: cameraWall, at: [.1, 1.92, -1.305], scale: [2.3, 1.1] });
  g.decal(null, { key: 'gate-security', size: [512, 72], draw: lettering('SECURITY', '#6b5536', 700), at: [0, .62, 1.513], scale: [1.7, .24], transparent: true, lit: true });
  for (const z of [-1.43, 1.43]) part(null, 'bevel', dark, [0, 2.93, z], [3.3, .1, .13], null, 'hardware');
  for (const x of [-1.58, 1.58]) part(null, 'bevel', dark, [x, 2.93, 0], [.13, .1, 2.9], null, 'hardware');
  part(null, 'box', warm, [0, 2.86, -1.3], [2.4, .03, .06], null, 'light');
  fine(null, 'bevel', '#c8423a', [1.4, .42, 1.2], [.16, .5, .16], null, 'gloss');
  fine(null, 'bevel', ink, [-1.72, 1.07, .55], [.2, .03, .28], [0, 0, .5], 'gloss');
  fine(null, 'bevel', '#d9d2c4', [.6, 1.5, -1.36], [.5, .66, .05]);
  for (let i = 0; i < 6; i++) fine(null, 'tube', brass, [.44 + (i % 3) * .16, 1.62 - Math.floor(i / 3) * .26, -1.33], [.03, .12, .03], null, 'hardware');
  taskChair(g.in(g.object(null, [0, .1, 0])), -.38, -.1, -half, navy);
  g.person({ at: [-.38, .1, -.1], yaw: -half, pose: 'sit-type', seed: 'gate-guard', top: navy, seat: .66 });
  plant(g.in(g.object(null, [0, .1, 0])), 1.15, -1.05, .8, 2);
  const small = g.fine;
  mug(small, -.95, 1.055, .45);
  fine(null, 'box', '#1c2230', [-.92, 1.065, -.12], [.2, .02, .5]);
  fine(null, 'bevel', ink, [.3, 1.09, 1.02], [.16, .07, .24]);
  fine(null, 'box', cream, [-.3, 1.062, 1], [.3, .012, .4]);
  fine(null, 'drum', cream, [1.2, 2.3, -1.36], [.4, .03, .4], [half, 0, 0]);
  fine(null, 'box', ink, [1.2, 2.36, -1.34], [.02, .14, .01]);
  k.block(-1.65, gate, 3.5, 3.2);

  // One glass canopy covers the gatehouse and the pedestrian lanes; the fountain shows through it from the street.
  const c = k.part, x = .85, y = 3.2;
  for (const dz of [-2, 2]) c(null, 'bevel', dark, [x, y, gate + dz], [9.5, .2, .16], null, 'hardware');
  for (const dx of [-4.67, -2.8, -.85, 1.02, 2.88, 4.67]) {
    c(null, 'bevel', dark, [x + dx, y, gate], [.14, Math.abs(dx) > 4 ? .2 : .16, 4], null, 'hardware');
    if (Math.abs(dx) < 4) c(null, 'box', warm, [x + dx, y - .09, gate], [.05, .02, 3.6], null, 'light');
  }
  c(null, 'box', tinted, [x, y + .08, gate], [9.36, .03, 3.9], null, 'glass');
  for (const dz of [-1.9, 1.9]) c(null, 'box', brass, [x, y + .105, gate + dz], [9.3, .02, .05], null, 'hardware');
  for (const dz of [-1.7, 1.7]) c(null, 'box', walnut, [x, y - .07, gate + dz], [9.2, .04, .44], null, 'wood');
  c(null, 'box', cyan, [x, y - .04, gate + 2.085], [9.3, .03, .02], null, 'light');
  for (const z of [gate - 1.45, gate + 1.6]) c(null, 'tube', dark, [5.28, PLAZA + 1.5, z], [.13, 3, .13], null, 'hardware');
  c(null, 'bevel', ink, [walk, 2.8, gate + 1.5], [2.5, .36, .07], null, 'gloss');
  k.decal(null, { key: 'gate-welcome', size: [512, 72], draw: lettering('WELCOME', '#f5f3ff'), at: [walk, 2.8, gate + 1.54], scale: [2.3, .32], transparent: true });
  for (const dx of [-1.15, 1.15]) k.rod(null, dark, [walk + dx, 2.98, gate + 1.5], [walk + dx, y - .1, gate + 1.5], .02, 'hardware');
  k.fine.part(null, 'dome', ink, [1.02, y - .12, gate + 1.2], [.1, .08, .1], [Math.PI, 0, 0], 'gloss');
}

// ---- Glass-wing turnstiles: a wide lane on the walk and a narrow lane on each side ----
function turnstiles(k) {
  const { part } = k, fine = k.fine.part;
  for (const x of [.4, 1.45, 3.95, 5]) {
    part(null, 'bevel', dark, [x, PLAZA + .5, gate], [.3, 1, 1.5], null, 'hardware');
    part(null, 'bevel', walnut, [x, PLAZA + 1.02, gate], [.32, .05, 1.54], null, 'wood');
    part(null, 'box', '#34d399', [x, PLAZA + .8, gate + .752], [.1, .1, .02], null, 'light');
    fine(null, 'box', cyan, [x, PLAZA + 1.048, gate], [.04, .01, 1.2], null, 'light');
    fine(null, 'drum', ink, [x, PLAZA + 1.05, gate + .5], [.16, .012, .16], null, 'gloss');
    k.block(x, gate, .34, 1.54);
  }
  for (const x of [.4, 1.45, 3.95, 5]) bollard(part, x, .14, gate + 2.5);        // fixed bollards on the sidewalk
  return [[.55, 1.3], [1.6, 3.8], [4.1, 4.85]].map(([from, to]) => {
    const length = (to - from) / 2 - .03;
    const wings = [[from, 1], [to, -1]].map(([x, way]) => {
      const pivot = k.object(null, [x, PLAZA, gate], 0, true);
      part(pivot, 'box', tinted, [way * length / 2, .72, 0], [length, .92, .03], null, 'smoked');
      part(pivot, 'box', cyan, [way * length / 2, 1.19, 0], [length, .02, .034], null, 'light');
      part(pivot, 'tube', dark, [0, .6, 0], [.06, 1.2, .06], null, 'hardware');
      return { pivot, way };
    });
    return { x: (from + to) / 2, reach: (to - from) / 2, wings, open: 0 };
  });
}

// ---- Boundary: stone plinth, pillars with lanterns and a fence of metal fins ----
function boundary(k) {
  const { part } = k, fine = k.fine.part;
  const from = 11.4, bay = (site.half - from) / 5;
  for (const side of [-1, 1]) {
    const middle = side * (from + site.half) / 2;
    part(null, 'bevel', pale[1], [middle, .43, gate], [site.half - from, .86, .44], null, 'stone');
    part(null, 'box', pale[2], [middle, .89, gate], [site.half - from, .06, .52], null, 'stone');
    k.block(middle, gate, site.half - from, .6);
    for (let i = 0; i < 5; i++) {
      const x = side * (from + bay * (i + 1)), centre = x - side * bay / 2;
      part(null, 'bevel', pale[0], [x, 1.1, gate], [.66, 2.2, .66], null, 'stone');
      part(null, 'box', pale[2], [x, 2.24, gate], [.78, .08, .78], null, 'stone');
      part(null, 'bevel', warm, [x, 2.4, gate], [.3, .24, .3], null, 'light');
      part(null, 'box', brass, [x, 2.54, gate], [.38, .04, .38], null, 'hardware');
      for (const y of [1, 1.92]) part(null, 'box', dark, [centre, y, gate], [bay - .66, .06, .08], null, 'hardware');
      for (let fin = 0; fin < 12; fin++) part(null, 'box', dark, [centre + (fin - 5.5) * (bay - .9) / 11, 1.46, gate], [.05, .88, .13], null, 'hardware');
      fine(null, 'box', brass, [centre, 1.66, gate + .07], [bay - .7, .025, .02], null, 'hardware');
    }
  }
}

// ---- Fountain: stone basin, raised bowl, ring of jets ----
function fountain(k) {
  const f = k.in(k.object(null, [pool.x, PLAZA, pool.z]));
  const { part, rod } = f, fine = f.fine.part, R = pool.radius, water = '#6fc3d6';
  part(null, 'drum', pale[3], [0, .225, 0], [R * 2, .45, R * 2], null, 'stone');
  part(null, 'ring', pale[2], [0, .42, 0], [R - .13, R - .13, 5.4], under, 'stone');
  part(null, 'drum', water, [0, .47, 0], [R * 2 - .5, .06, R * 2 - .5], null, 'water');
  part(null, 'taper', pale[1], [0, .62, 0], [1.3, .36, 1.3], null, 'stone');
  part(null, 'drum', pale[2], [0, .84, 0], [2.5, .12, 2.5], null, 'stone');
  part(null, 'ring', pale[2], [0, .9, 0], [1.2, 1.2, 2], under, 'stone');
  part(null, 'drum', water, [0, .915, 0], [2.3, .03, 2.3], null, 'water');
  // A brass orb with two orbit rings in the bowl.
  part(null, 'tube', brass, [0, .98, 0], [.07, .14, .07], null, 'hardware');
  part(null, 'ball', brass, [0, 1.1, 0], [.13, .13, .13], null, 'metal');
  part(null, 'ring', cyan, [0, 1.1, 0], [.22, .22, .5], [1.1, 0, .5], 'light');
  part(null, 'ring', brass, [0, 1.1, 0], [.25, .25, .7], [-.9, .6, 0], 'hardware');
  const jets = [], drops = [];
  for (let i = 0; i < 10; i++) {
    const a = (i + .5) * Math.PI / 5, sin = Math.sin(a), cos = Math.cos(a);
    const at = u => { const r = 2.25 - 1.3 * u; return [sin * r, .5 + .4 * u + 1.6 * u * (1 - u), cos * r]; };
    for (let s = 0; s < 6; s++) rod(null, '#d5f3fa', at(s / 6), at((s + 1) / 6), .016, 'water');
    part(null, 'disc', [cyan, violet, pink][i % 3], [sin * 2.25, .505, cos * 2.25], [.2, .2, 1], up, 'light');
    part(null, 'plane', [cyan, violet, pink][i % 3], [sin * 2.25, .52, cos * 2.25], [1, 1, 1], up, 'glow');
    fine(null, 'tube', brass, [sin * 2.25, .52, cos * 2.25], [.06, .08, .06], null, 'hardware');
    for (let d = 0; d < 2; d++) {
      const drop = f.object(null, at(0), 0, true);
      part(drop, 'ball', '#eefbff', [0, 0, 0], [.035, .05, .035], null, 'water');
      jets.push({ drop, sin, cos, phase: i * .37 + d * .5 });
    }
    // Water falling from the bowl.
    const b = i * Math.PI / 5;
    rod(null, '#d5f3fa', [Math.sin(b) * 1.24, .86, Math.cos(b) * 1.24], [Math.sin(b) * 1.3, .5, Math.cos(b) * 1.3], .02, 'water');
    if (i % 2) continue;
    const drop = f.object(null, [Math.sin(b + .3) * 1.27, .7, Math.cos(b + .3) * 1.27], 0, true);
    part(drop, 'ball', '#eefbff', [0, 0, 0], [.03, .06, .03], null, 'water');
    drops.push(drop);
  }
  const ripples = [0, 1, 2].map(() => {
    const ripple = f.object(null, [0, .503, 0], 0, true);
    part(ripple, 'ring', '#e3f8fc', [0, 0, 0], [1, 1, .25], under, 'water');
    return ripple;
  });
  f.animate(time => {
    for (const { drop, sin, cos, phase } of jets) {
      const u = (time * .85 + phase) % 1, r = 2.25 - 1.3 * u;
      drop.position.set(sin * r, .5 + .4 * u + 1.6 * u * (1 - u), cos * r);
    }
    for (let i = 0; i < drops.length; i++) drops[i].position.y = .86 - ((time * 1.3 + i * .23) % 1) * .36;
    for (let i = 0; i < ripples.length; i++) {
      const size = 1.35 + ((time * .22 + i / 3) % 1) * 1.1;
      ripples[i].scale.set(size, 1, size);
    }
  });
  for (let i = 0; i < 16; i++) fine(null, 'drum', warm, [Math.sin(i * Math.PI / 8) * (R + .28), .012, Math.cos(i * Math.PI / 8) * (R + .28)], [.1, .02, .1], null, 'light');
  // Blocks that follow the round basin, so the walk beside it stays free.
  k.block(pool.x, pool.z, 4.1, 4.1);
  k.block(pool.x, pool.z, R * 2, 2.4);
  k.block(pool.x, pool.z, 2.4, R * 2);
}

// ---- Three brand flags beside the entry lane ----
function flags(k) {
  const { part, rod } = k;
  const cloths = [];
  [violet, cyan, pink].forEach((tint, i) => {
    const x = -9.6, z = 21.6 - i * 2.2;
    part(null, 'drum', pale[3], [x, PLAZA + .13, z], [.72, .26, .72], null, 'stone');
    part(null, 'drum', brass, [x, PLAZA + .29, z], [.2, .06, .2], null, 'hardware');
    rod(null, steel, [x, PLAZA + .26, z], [x, 7.3, z], .05, 'hardware');
    part(null, 'ball', brass, [x, 7.36, z], [.09, .09, .09], null, 'metal');
    k.fine.rod(null, '#e8e3d8', [x + .06, 1.2, z], [x + .06, 7.2, z], .008);
    k.fine.part(null, 'box', brass, [x + .06, 1.2, z], [.04, .12, .08], null, 'hardware');
    k.fine.part(null, 'drum', warm, [x, PLAZA + .012, z + .55], [.16, .02, .16], null, 'light');
    let holder = k.object(null, [x + .05, 6.7, z], 0, true);
    for (let s = 0; s < 5; s++) {
      part(holder, 'box', s ? tint : '#f5f3ff', [.17, 0, 0], [.345, 1, .018], null, 'fabric');
      cloths.push({ holder, s, phase: i * 1.7 });
      holder = k.object(holder, [.34, 0, 0], 0, true);
    }
    k.block(x, z, .7, .7);
  });
  k.animate(time => { for (const { holder, s, phase } of cloths) holder.rotation.y = Math.sin(time * 2.7 - s * .9 + phase) * (.1 + s * .045) + (s ? 0 : .12); });
}

// ---- Entrance portico: four columns and a glass canopy over the terrace and the drop-off ----
function portico(k) {
  const { part } = k, fine = k.fine.part, y = 3.62, front = 13.9, back = 10.34, deep = front - back;
  for (const x of [-5.6, -2.7, 2.7, 5.6]) {
    part(null, 'drum', pale[2], [x, TERRACE + 1.7, 12], [.34, 3.4, .34], null, 'stone');
    part(null, 'drum', dark, [x, TERRACE + .07, 12], [.5, .14, .5], null, 'hardware');
    part(null, 'drum', brass, [x, TERRACE + 3.36, 12], [.42, .08, .42], null, 'hardware');
    part(null, 'box', dark, [x, y, (front + back) / 2], [.14, .2, deep], null, 'hardware');
    fine(null, 'box', Math.abs(x) > 3 ? violet : cyan, [x, TERRACE + 1.7, 12.172], [.03, 2.4, .012], null, 'light');
    k.block(x, 12, .5, .5);
  }
  for (const z of [front, back]) part(null, 'bevel', dark, [0, y, z], [12.6, .22, .16], null, 'hardware');
  for (const x of [-6.22, 6.22]) part(null, 'bevel', dark, [x, y, (front + back) / 2], [.16, .22, deep], null, 'hardware');
  for (const x of [-4.15, -1.35, 0, 1.35, 4.15]) part(null, 'box', walnut, [x, y, (front + back) / 2], [.09, .15, deep - .1], null, 'wood');
  part(null, 'box', glass, [0, y + .12, (front + back) / 2], [12.5, .03, deep], null, 'smoked');
  part(null, 'box', warm, [0, y - .12, front - .02], [12.3, .03, .05], null, 'light');
  part(null, 'box', warm, [0, y - .12, 12], [12.3, .03, .05], null, 'light');
  [violet, cyan, pink].forEach((tint, i) => part(null, 'box', tint, [(i - 1) * 4.1, y - .04, front + .085], [4.1, .04, .02], null, 'light'));
  // The name stands on the front edge, above the door.
  part(null, 'bevel', ink, [0, y + .4, front], [5.3, .58, .07], null, 'gloss');
  k.decal(null, { key: 'nexora-wordmark', size: [1600, 176], draw: wordmark, at: [0, y + .4, front + .04], scale: [5, .55], transparent: true });
  for (let i = 0; i < 10; i++) fine(null, 'disc', warm, [-5.05 + (i % 5) * 2.52, y - .1, 11 + Math.floor(i / 5) * 2], [.14, .14, 1], under, 'light');
}

// ---- Low planting, benches, bollards and path lights ----
function planting(k) {
  const p = k.in(k.object(null, [0, PLAZA, 0])), { part } = p, fine = p.fine.part;
  const bed = (x, z, width, depth, height = .46) => {
    planter(p, x, z, width, depth, height, pale[3]);
    const count = Math.round(Math.max(width, depth) / .7);
    for (let i = 0; i < count; i++) {
      const along = (i + .5) / count - .5, spot = width >= depth ? [x + along * (width - .3), 0, z + Math.sin(i * 3) * depth * .25] : [x + Math.sin(i * 3) * width * .25, 0, z + along * (depth - .3)];
      fine(null, 'ball', [pink, '#f5f3ff', violet, '#f0abfc'][i % 4], [spot[0], height + .34 + (i % 3) * .03, spot[2]], [.07, .06, .07]);
    }
    k.block(x, z, width, depth);
  };
  const bench = (x, z, yaw, width = 2.2) => {
    const b = p.in(p.object(null, [x, 0, z], yaw));
    b.part(null, 'plane', 'white', [0, .012, 0], [width + .6, 1.3, 1], up, 'contact');
    for (const dx of [-1, 1]) b.part(null, 'bevel', pale[3], [dx * (width / 2 - .32), .22, 0], [.3, .44, .62], null, 'stone');
    b.part(null, 'bevel', oak[1], [0, .49, 0], [width, .1, .7], null, 'wood');
    b.block(0, 0, width, .7);
  };
  const lamp = (x, z) => {
    part(null, 'drum', dark, [x, .3, z], [.13, .6, .13], null, 'hardware');
    part(null, 'drum', warm, [x, .56, z], [.136, .07, .136], null, 'light');
    fine(null, 'plane', warm, [x, .012, z], [1.3, 1.3, 1], up, 'glow');
  };
  // Beside the terrace, in front of the ground-floor rooms, and along the outer edges of the plaza.
  for (const side of [-1, 1]) {
    bed(side * 9.7, 10.85, 5.8, 1, .5);
    for (const x of [3.75, 4.65, 6.5, 7.4]) bollard(part, side * x, 0, 12.45);
    bed(side * 12.4, 17.6, 1, 6.4);
    for (const z of [13.6, 21.6]) lamp(side * 12.4, z);
  }
  // Benches face the fountain. Beds in the corners at the gate, beside the fountain and in front of the gatehouse.
  bench(-9.6, 14.7, half);
  bench(11.5, 15.6, half);
  bench(11.5, 19.6, half);
  lamp(11.5, 17.6);
  bed(-10.6, 24.25, 2.4, 1.1);
  bed(11.9, 24.25, 2.2, 1.1);
  bed(-2.2, 22.6, 2.2, 1.5, .4);
  bed(-1.6, 28.75, 2.8, 1.2, .45);
}

// ---- Cars on the drop-off loop ----
// The route of a car: straight pieces joined by quarter circles.
function route(points, radius) {
  const pieces = [];
  let from = points[0];
  for (let i = 1; i < points.length; i++) {
    const [px, pz] = points[i - 1], [x, z] = points[i], length = Math.hypot(x - px, z - pz);
    const dx = (x - px) / length, dz = (z - pz) / length, r = i < points.length - 1 ? radius[i - 1] : 0;
    const end = [x - dx * r, z - dz * r];
    pieces.push({ x: from[0], z: from[1], dx, dz, length: Math.hypot(end[0] - from[0], end[1] - from[1]) });
    if (!r) break;
    const [nx, nz] = points[i + 1], next = Math.hypot(nx - x, nz - z), ox = (nx - x) / next, oz = (nz - z) / next;
    pieces.push({ arc: true, x: end[0] + ox * r, z: end[1] + oz * r, dx, dz, ox, oz, r, length: r * half });
    from = [x + ox * r, z + oz * r];
  }
  return pieces;
}

function locate(pieces, distance, out) {
  let s = distance;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    if (s > p.length && i < pieces.length - 1) { s -= p.length; continue; }
    if (p.arc) {
      const sin = Math.sin(s / p.r), cos = Math.cos(s / p.r);
      out.x = p.x + (p.dx * sin - p.ox * cos) * p.r;
      out.z = p.z + (p.dz * sin - p.oz * cos) * p.r;
      out.yaw = Math.atan2(p.dx * cos + p.ox * sin, p.dz * cos + p.oz * sin);
    } else {
      out.x = p.x + p.dx * s;
      out.z = p.z + p.dz * s;
      out.yaw = Math.atan2(p.dx, p.dz);
    }
    return out;
  }
  return out;
}

function car(k, tint) {
  const body = k.object(null, [0, LANE, 0], 0, true), { part } = k;
  part(body, 'plane', 'white', [0, .02, 0], [2.7, 5.3, 1], up, 'contact');
  part(body, 'bevel', '#20262d', [0, .42, 0], [1.76, .22, 3.9]);
  part(body, 'soft', tint, [0, .68, 0], [1.9, .56, 4.3], null, 'gloss');
  part(body, 'soft', tint, [0, 1.08, -.2], [1.66, .62, 2.5], null, 'gloss');
  part(body, 'soft', '#16202a', [0, 1.13, -.2], [1.7, .4, 2.06], null, 'gloss');       // side windows
  part(body, 'soft', '#16202a', [0, 1.12, -.2], [1.4, .44, 2.56], null, 'gloss');      // front and rear glass
  for (const side of [-1, 1]) {
    part(body, 'bevel', '#f6fbff', [side * .6, .76, 2.09], [.44, .07, .1], [0, side * .34, 0], 'light');
    part(body, 'bevel', '#ff3b4f', [side * .6, .8, -2.09], [.44, .06, .1], [0, -side * .34, 0], 'light');
    part(body, 'ball', tint, [side * .98, 1, .66], [.07, .06, .11], null, 'gloss');
    part(body, 'box', '#16202a', [side * .835, 1.13, -.2], [.02, .36, .07]);          // door pillar
  }
  part(body, 'box', '#dfe5ea', [0, .5, 2.13], [.5, .12, .03]);
  const wheels = [];
  for (const x of [-.87, .87]) for (const z of [-1.36, 1.36]) {
    const wheel = k.object(body, [x, .33, z], 0, true);
    part(wheel, 'drum', '#17191d', [0, 0, 0], [.74, .26, .74], [0, 0, half]);
    part(wheel, 'drum', steel, [0, 0, 0], [.44, .27, .44], [0, 0, half], 'hardware');
    for (const turn of [0, half]) part(wheel, 'box', '#565d66', [0, 0, 0], [.275, .06, .4], [turn, 0, 0]);
    wheels.push(wheel);
  }
  return { body, wheels, t: 0, ahead: null };
}

function traffic(k, lanes) {
  const street = 32.6, pace = 8, from = -36, crossZ = 13.55;      // the near street lane, shared with the passing traffic
  const pieces = route([[from, street], [entry, street], [entry, crossZ], [exit, crossZ], [exit, street], [44, street]], [3, 2.6, 2.6, 3]);
  const until = count => pieces.slice(0, count).reduce((sum, piece) => sum + piece.length, 0);
  // Where a car waits: before the entry barrier, at the drop-off, before the exit barrier.
  const atEntry = until(2) + .25, atDrop = until(4) + .3, atExit = until(6) + 5.3, atEnd = until(9);
  // Moments in the round of one car, in seconds.
  const cruise = (atEntry - pace * 2) / pace, arrive = cruise + 4, go = arrive + 2, drop = go + 5, leave = drop + 5, queue = leave + 4.3, out = queue + 2;
  const round = out + 4 + (atEnd - atExit - pace * 2) / pace;
  const travelled = t => {
    if (t < cruise) return pace * t;
    if (t < go) { const u = Math.min(4, t - cruise); return pace * (cruise + u - u * u / 8); }
    if (t < leave) return atEntry + (atDrop - atEntry) * ramp(t, go, drop);
    if (t < out) return atDrop + (atExit - atDrop) * ramp(t, leave, queue);
    const u = t - out;
    return atExit + (u < 4 ? u * u * pace / 8 : pace * (u - 2));
  };
  const cars = [['#f1eee8', arrive - 1.6], ['#3d4652', drop + 2], ['#4a3f8f', out + 1.9]].map(([tint, t]) => ({ ...car(k, tint), t }));
  cars.forEach((item, i) => { item.ahead = cars[(i + 1) % 3]; });
  const spot = { x: 0, z: 0, yaw: 0 }, open = [0, 0, 0, 0, 0, 0];
  let passing = null;
  k.animate((time, delta, { visitor, walkers }) => {
    // Cars of the street traffic in our lane. A car of ours joins or leaves the street only through a gap.
    passing ??= k.group.children.filter(item => item.userData.animated && Math.abs(item.position.z - street) < .4);
    let joining = false, leaving = false;
    for (const { position } of passing) {
      joining ||= position.x > from - 9 && position.x < from + 16;
      leaving ||= position.x > exit - 20 && position.x < exit + 7;
    }
    // People come first between the fountain and the entrance.
    const crossing = Boolean(visitor && visitor.y < 4 && Math.hypot(visitor.x - 1.6, visitor.z - 13.6) < 6.5)
      || walkers.some(({ x, z }) => x > -2 && x < 6 && z > 10.5 && z < 19.5);
    open.fill(0);
    for (const item of cars) {
      const t = item.t, next = item.ahead.t;
      // Wait off stage for a gap, at the barrier until the drop-off is free, at the drop-off for people
      // on the crossing or a car at the exit, and at the exit for a gap in the street.
      const held = (t < .1 && (joining || (next > .1 && next < go)))
        || (t >= go - .3 && t < go && next > go && next < leave - .3)
        || (t >= leave - .8 && t < leave && (crossing || (next > leave && next < out)))
        || (t >= out - .3 && t < out && leaving);
      if (!held) item.t = (t + delta) % round;
      const distance = travelled(item.t);
      locate(pieces, distance, spot);
      item.body.position.set(spot.x, LANE, spot.z);
      item.body.rotation.y = spot.yaw;
      item.body.userData.absent = item.t < .1;
      for (const wheel of item.wheels) wheel.rotation.x = distance / .37;
      open[0] = Math.max(open[0], during(item.t, arrive - 2.6, arrive - .2, go + 2.1, go + 4.5));
      open[1] = Math.max(open[1], during(item.t, go - 1.2, go - .3, go + 1.8, go + 2.7));
      open[2] = Math.max(open[2], during(item.t, go - 1.6, go - .6, go + 2.4, go + 3.3));
      open[3] = Math.max(open[3], during(item.t, queue - 1.9, queue + .5, out + 2.5, out + 4.9));
      open[4] = Math.max(open[4], during(item.t, queue + .7, queue + 1.6, out + 2.2, out + 3.1));
      open[5] = Math.max(open[5], during(item.t, queue + .5, queue + 1.5, out + 2.9, out + 3.9));
    }
    for (let i = 0; i < lanes.length; i++) {
      const { x, side, leaf, arm, posts } = lanes[i];
      leaf.position.x = x + side * 4.5 * open[i * 3];
      arm.rotation.z = -side * 1.5 * open[i * 3 + 1];
      posts.position.y = LANE - .86 * open[i * 3 + 2];
    }
  });
}

// ---- Guards, guests and walkers ----
function people(k, lanes) {
  const y = PLAZA, t = TERRACE;
  k.person({ at: [4.55, y, 27.55], yaw: -.35, pose: 'guard', seed: 'gate-guard-2', top: navy });
  k.person({ at: [-3.1, t, 11.1], yaw: .3, pose: 'guard', seed: 'doorman', top: '#3b3552' });
  k.person({ at: [-4.7, t, 11.8], yaw: .1, pose: 'phone', seed: 'guest-arrival' });
  k.part(null, 'bevel', '#7a4b2e', [-4.15, t + .36, 11.65], [.42, .62, .26], null, 'fabric');
  k.rod(null, dark, [-4.15, t + .66, 11.65], [-4.15, t + .98, 11.65], .02, 'hardware');
  // Host stand beside the door.
  k.part(null, 'bevel', walnut, [-3.75, t + .55, 10.85], [.56, 1.1, .44], null, 'wood');
  k.part(null, 'bevel', brass, [-3.75, t + 1.12, 10.85], [.6, .04, .48], null, 'hardware');
  k.fine.part(null, 'bevel', ink, [-3.75, t + 1.17, 10.87], [.3, .02, .22], [.2, 0, 0], 'gloss');
  k.block(-3.75, 10.85, .6, .5);
  k.person({ at: [4, t, 11.3], yaw: half, pose: 'talk', seed: 'guest-talk-1' });
  k.person({ at: [4.95, t, 11.4], yaw: -half, pose: 'listen', seed: 'guest-talk-2' });
  k.person({ at: [-1.1, y, pool.z + 2.52], yaw: -.41, pose: 'sit-drink', seed: 'fountain-guest', seat: .7 });
  k.person({ at: [.92, SIDEWALK, 30.2], pose: 'walk', seed: 'walker-gate', path: [[.92, 30.2, SIDEWALK], [.92, 28.2, SIDEWALK], [.92, 27.5, y], [.92, 24.2, y], [.3, 21.5, y]] });
  k.person({ at: [-11.1, y, 23.2], pose: 'walk', seed: 'walker-west', path: [[-11.1, 23.2], [-11.1, 11.3]] });
  k.person({ at: [10.5, y, 11.4], pose: 'walk', seed: 'walker-east', path: [[10.5, 11.4], [10.5, 22.2]] });
  // The glass wings open for the visitor and for everyone who walks up to a lane.
  k.animate((time, delta, { visitor, walkers }) => {
    for (const lane of lanes) {
      const near = ({ x, z }) => Math.abs(x - lane.x) < lane.reach + .25 && Math.abs(z - gate) < 2.4;
      const wanted = Boolean(visitor && visitor.y < 4 && near(visitor)) || walkers.some(near);
      lane.open += (Number(wanted) - lane.open) * Math.min(1, delta * 5);
      for (const { pivot, way } of lane.wings) pivot.rotation.y = way * lane.open * 1.48;
    }
  });
}

export function createGrounds(kit) {
  const k = kit.in(kit.object(null, [0, site.level, 0]));
  paving(k);
  portal(k);
  const lanes = laneGear(k);
  intercom(k);
  gatehouse(k);
  const wings = turnstiles(k);
  boundary(k);
  fountain(k);
  flags(k);
  portico(k);
  planting(k);
  traffic(k, lanes);
  people(k, wings);
}
