import { armchair, mug, palette, planter, rug, sofa, stool } from '../props.js';

// Sky terrace. Left of the lift lobby: sky bar under a pergola, fire-bowl lounge, sun loungers and a
// telescope. Right: helipad, solar panels along the back and a yoga deck. The lobby bay (|x| < 5) stays free.
const { cream, graphite, ink, walnut, brass, oak, violet, cyan, pink, leaves } = palette;
const linen = '#d3cabb', stone = '#d9d3c8', warm = '#ffdc9c';

// String of warm bulbs that hangs between two points.
function festoon(scope, from, to, sag = .35, bulbs = 6) {
  let last = from;
  for (let i = 1; i <= bulbs; i++) {
    const t = i / bulbs, next = from.map((value, axis) => value + (to[axis] - value) * t - (axis === 1 ? sag * 4 * t * (1 - t) : 0));
    scope.rod(null, ink, last, next, .011);
    if (i < bulbs) scope.part(null, 'ball', warm, [next[0], next[1] - .07, next[2]], [.055, .07, .055], null, 'light');
    last = next;
  }
}

// Small tree in a round stone pot.
function potTree(kit, x, z, size = 1, seed = 0) {
  const { part, rod } = kit, top = kit.high.part;
  part(null, 'taper', '#cfc8ba', [x, .36 * size, z], [.95 * size, .72 * size, .95 * size], null, 'stone');
  part(null, 'drum', '#43342a', [x, .7 * size, z], [.84 * size, .04, .84 * size]);
  part(null, 'plane', 'white', [x, .034, z], [1.9 * size, 1.9 * size, 1], [-Math.PI / 2, 0, 0], 'contact');
  rod(null, '#6a5444', [x, .7 * size, z], [x + .06, 1.75 * size, z - .04], .05 * size);
  for (let i = 0; i < 6; i++) {
    const angle = i * 2.4 + seed, reach = i ? .36 * size : 0, radius = (i ? .34 + (i % 3) * .05 : .5) * size;
    top(null, 'ball', leaves[(i + seed) % 4], [x + Math.sin(angle) * reach, (2.05 + (i % 3) * .2) * size, z + Math.cos(angle) * reach], [radius, radius * .82, radius]);
  }
}

function lounger(kit, x, z, yaw, towel) {
  const { part } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'plane', 'white', [0, .034, 0], [1.3, 2.7, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(null, 'bevel', oak[2], [0, .3, 0], [.78, .08, 2.2], null, 'wood');
  for (const dz of [-.9, .9]) part(null, 'bevel', graphite, [0, .14, dz], [.7, .26, .07], null, 'hardware');
  part(null, 'soft', cream, [0, .4, .38], [.7, .12, 1.36], null, 'fabric');
  part(null, 'soft', cream, [0, .62, -.68], [.7, .12, .9], [.72, 0, 0], 'fabric');
  part(null, 'soft', towel, [0, .47, .7], [.72, .04, .5], null, 'fabric');
}

function telescope(kit, x, z) {
  const { part, rod } = kit.in(kit.object(null, [x, 0, z], .12));
  for (let i = 0; i < 3; i++) rod(null, graphite, [0, 1.28, 0], [Math.sin(i * 2.094) * .46, .03, Math.cos(i * 2.094) * .46 - .05], .028, 'hardware');
  part(null, 'ball', brass, [0, 1.3, 0], [.08, .08, .08], null, 'hardware');
  rod(null, cream, [0, 1.52, -.55], [0, 1.3, .62], .1, 'gloss');
  rod(null, graphite, [0, 1.3, .62], [0, 1.26, .84], .125, 'hardware');
  for (const t of [.12, .86]) rod(null, brass, [0, 1.52 - .22 * t, -.55 + 1.17 * t], [0, 1.52 - .22 * (t + .04), -.55 + 1.17 * (t + .04)], .108, 'hardware');
  rod(null, graphite, [0, 1.52, -.55], [0, 1.6, -.72], .04, 'hardware');
  rod(null, graphite, [.14, 1.56, -.3], [.14, 1.47, .16], .03, 'hardware');
  part(null, 'plane', 'white', [0, .034, 0], [1.3, 1.3, 1], [-Math.PI / 2, 0, 0], 'contact');
}

export default {
  type: 'terrace',
  mood: { sky: '#e8f5ff', ambient: 1.62, sun: 3.6 },
  // Lobby, the rail above the gate, the helipad seen from the front, then the bar. Each leg is a clear
  // straight line: past the lift shafts, across the helipad and along the front of the atrium glass.
  tour: room => [
    { eye: [0, 1.8, -.4], look: [-10, 1.1, .9], text: 'Step out under the glass canopy' },
    { eye: [15, 1.8, 6.3], look: [1, -13.5, 26], text: 'Look out over the gate and the city' },
    { eye: [10.5, 1.8, 5.6], look: [room.width / 2 - 8.2, 0, -.4], text: 'A helipad marked with the Nexora N' },
    { eye: [-6.3, 1.8, 5.25], look: [-room.width / 2 + 6.5, .9, -3], text: 'Sky bar, fire bowl and lounge' },
  ],
  build(room, kit) {
    const { part, rod } = kit, high = kit.high, fine = kit.fine, overhead = kit.ceiling;
    const W = room.width / 2, L = -W, R = W, back = -room.depth / 2, edge = room.depth / 2;
    const shadow = (x, z, sx, sz) => part(null, 'plane', 'white', [x, .034, z], [sx, sz, 1], [-Math.PI / 2, 0, 0], 'contact');

    // ---- Sky bar under a pergola ---------------------------------------------------------------
    const bx = L + 5.2, barZ = back + 2.6;
    for (let i = 0; i < 9; i++) part(null, 'box', oak[(i * 2) % 5], [bx, .04, back + .5 + i * .52], [8.4, .03, .5], null, 'parquet');
    part(null, 'bevel', walnut, [bx, .55, barZ], [6.4, 1.04, .72], null, 'wood');
    part(null, 'bevel', '#ece8e1', [bx, 1.1, barZ + .04], [6.7, .07, .92], null, 'stone');
    part(null, 'box', violet, [bx, .1, barZ + .37], [6.3, .035, .02], null, 'light');
    part(null, 'plane', violet, [bx, .05, barZ + .8], [6.6, 1.1, 1], [-Math.PI / 2, 0, 0], 'glow');
    rod(null, brass, [bx - 3.1, .24, barZ + .5], [bx + 3.1, .24, barZ + .5], .025, 'hardware');
    for (let i = 0; i < 16; i++) fine.part(null, 'box', oak[i % 5], [bx - 3 + i * .4, .58, barZ + .365], [.2, .86, .02], null, 'wood');
    kit.block(bx, barZ, 6.7, .95);
    // Back bar with lit shelves, bottles and the sign.
    part(null, 'bevel', walnut, [bx, .52, back + .5], [6.4, 1.04, .56], null, 'wood');
    part(null, 'bevel', '#ece8e1', [bx, 1.07, back + .52], [6.5, .06, .64], null, 'stone');
    high.part(null, 'bevel', '#2a2f3a', [bx, 1.95, back + .3], [6.4, 1.66, .14], null, 'solid');
    for (const y of [1.48, 1.92]) {
      high.part(null, 'bevel', oak[0], [bx + .85, y, back + .5], [4.4, .05, .3], null, 'wood');
      high.part(null, 'box', warm, [bx + .85, y - .035, back + .4], [4.3, .02, .03], null, 'light');
      for (let i = 0; i < 13; i++) {
        const tall = .22 + (i * 7 % 4) * .035, tint = ['#7fb7a3', '#d9a45b', '#b9cfe0', '#8f6fbf', '#c96a5a', '#e8dcc0'][(i + (y > 1.6 ? 2 : 0)) % 6];
        fine.part(null, 'taper', tint, [bx - 1.13 + i * .33, y + .03 + tall / 2, back + .5], [.1, tall, .1], [Math.PI, 0, 0], 'gloss');
      }
    }
    high.decal(null, {
      key: 'terrace-bar', size: [512, 256], at: [bx - 2.3, 2.26, back + .375], scale: [1.56, .78],
      draw(c, w, h) {
        c.fillStyle = '#1b2030';
        c.fillRect(0, 0, w, h);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.shadowColor = pink;
        c.shadowBlur = 26;
        c.fillStyle = '#ffd9ec';
        c.font = '700 96px system-ui, sans-serif';
        c.fillText('SKY BAR', w / 2, 108, w - 50);
        c.shadowColor = cyan;
        c.fillStyle = '#c9f6ff';
        c.font = '600 38px system-ui, sans-serif';
        c.fillText('Coffee · Juice · Mocktails', w / 2, 196, w - 50);
      },
    });
    part(null, 'bevel', '#c9ccd1', [bx - 2.3, 1.34, back + .52], [.9, .48, .5], null, 'metal');
    part(null, 'bevel', graphite, [bx - 2.3, 1.63, back + .52], [.94, .08, .54], null, 'hardware');
    for (const dx of [-.22, .22]) fine.rod(null, graphite, [bx - 2.3 + dx, 1.3, back + .8], [bx - 2.3 + dx, 1.18, back + .83], .02, 'hardware');
    for (let i = 0; i < 3; i++) {
      rod(null, brass, [bx + .7 + i * .22, 1.13, barZ - .16], [bx + .7 + i * .22, 1.45, barZ - .16], .022, 'hardware');
      fine.part(null, 'ball', ink, [bx + .7 + i * .22, 1.47, barZ - .12], [.03, .03, .05]);
    }
    for (let i = 0; i < 6; i++) fine.part(null, 'taper', '#dff1f5', [bx + 2 + (i % 3) * .16, 1.2, barZ - .12 + Math.floor(i / 3) * .16], [.1, .14, .1], null, 'glass');
    mug(fine, bx - 1.4, 1.135, barZ + .2, cream, .9);
    mug(fine, bx + 1.75, 1.135, barZ + .24, '#e7d7c9', .9);
    part(null, 'drum', oak[3], [bx - .2, 1.16, barZ + .1], [.5, .05, .5], null, 'wood');
    for (let i = 0; i < 5; i++) fine.part(null, 'ball', ['#f0a43c', '#e8c14a', '#d9603f', '#f0a43c', '#9bbf4f'][i], [bx - .2 + Math.sin(i * 1.26) * .12, 1.25, barZ + .1 + Math.cos(i * 1.26) * .12], [.075, .075, .075]);
    for (let i = 0; i < 5; i++) stool(kit, bx - 2.5 + i * 1.25, barZ + 1, .98, i % 2 ? '#7a4b2e' : '#5b5474');
    kit.person({ at: [bx + .3, 0, barZ - .95], yaw: 0, pose: 'serve', outfit: 'barista', seed: 'sky-barista' });
    kit.person({ at: [bx - 1.25, 0, barZ + 1], yaw: Math.PI, pose: 'sit-drink', seat: 1.03, seed: 'sky-guest-1' });
    kit.person({ at: [bx + 1.25, 0, barZ + 1], yaw: Math.PI - .3, pose: 'sit-talk', seat: 1.03, seed: 'sky-guest-2' });
    // Pergola: four posts, two beams, slats and three lanterns.
    const px = [bx - 3.9, bx + 3.9], pz = [back + .22, barZ + 1.9], top = 3.05;
    for (const x of px) for (const z of pz) {
      high.part(null, 'bevel', walnut, [x, top / 2, z], [.18, top, .18], null, 'wood');
      part(null, 'bevel', graphite, [x, .08, z], [.3, .16, .3], null, 'hardware');
    }
    for (const z of pz) overhead.part(null, 'bevel', walnut, [bx, top + .08, z], [8.5, .2, .16], null, 'wood');
    for (let i = 0; i < 14; i++) overhead.part(null, 'bevel', oak[i % 5], [bx - 3.9 + i * .6, top + .24, (pz[0] + pz[1]) / 2], [.1, .14, pz[1] - pz[0] + .7], null, 'wood');
    for (const dx of [-2.2, 0, 2.2]) {
      overhead.rod(null, ink, [bx + dx, top + .1, barZ + .3], [bx + dx, 2.5, barZ + .3], .012);
      overhead.part(null, 'dome', brass, [bx + dx, 2.36, barZ + .3], [.24, .2, .24], null, 'hardware');
      overhead.part(null, 'ball', warm, [bx + dx, 2.36, barZ + .3], [.1, .07, .1], null, 'light');
    }
    for (let i = 0; i < 7; i++) fine.part(null, 'ball', leaves[i % 4], [px[0] + Math.sin(i * 2.1) * .16, .5 + i * .36, pz[1] + Math.cos(i * 2.1) * .16], [.15, .12, .15]);

    // ---- Lounge around the fire bowl -----------------------------------------------------------
    const cx = L + 9.9, cz = 2.7;
    rug(kit, cx, cz, 6.4, 5.9, '#b9ae9c', '#7d6f9e');
    sofa(kit, cx, cz - 2.2, 0, 2.7, linen, violet);
    sofa(kit, cx, cz + 2.2, Math.PI, 2.7, linen, cyan);
    for (const dz of [-.7, .7]) armchair(kit, cx - 2.55, cz + dz, Math.PI / 2, '#a59a87');
    armchair(kit, cx + 2.55, cz, -Math.PI / 2, '#a59a87');
    kit.block(cx, cz - 2.2, 2.9, 1.1);
    kit.block(cx, cz + 2.2, 2.9, 1.1);
    kit.block(cx - 2.55, cz, 1.1, 2.6);
    kit.block(cx + 2.55, cz, 1.1, 1.1);
    part(null, 'drum', stone, [cx, .23, cz], [1.75, .4, 1.75], null, 'stone');
    part(null, 'drum', '#2b2623', [cx, .44, cz], [1.45, .03, 1.45]);
    part(null, 'ring', brass, [cx, .44, cz], [.8, .8, .5], [Math.PI / 2, 0, 0], 'hardware');
    for (let i = 0; i < 7; i++) fine.part(null, 'ball', i % 2 ? '#3a3430' : '#4b423c', [cx + Math.sin(i * .9) * .4, .47, cz + Math.cos(i * .9) * .4], [.13, .08, .12]);
    part(null, 'plane', '#ff9a3c', [cx, .05, cz], [4.4, 4.4, 1], [-Math.PI / 2, 0, 0], 'glow');
    kit.block(cx, cz, 1.8, 1.8);
    const flames = [0, 1, 2, 3, 4].map(i => {
      const flame = kit.object(null, [cx + Math.sin(i * 1.26) * .24 * Math.min(i, 1), .46, cz + Math.cos(i * 1.26) * .24 * Math.min(i, 1)], i, true);
      kit.in(flame).part(null, 'cone', i ? '#ff9a3c' : '#ffd36b', [0, i ? .19 : .27, 0], i ? [.24, .38, .24] : [.3, .54, .3], null, 'light');
      return flame;
    });
    kit.animate(time => { flames.forEach((flame, i) => { flame.scale.y = 1 + Math.sin(time * (7 + i) + i * 2) * .22; }); });
    kit.person({ at: [cx - .62, 0, cz - 2.12], yaw: .25, pose: 'sit-talk', seat: .63, seed: 'sky-lounge-1' });
    kit.person({ at: [cx + .62, 0, cz - 2.12], yaw: -.25, pose: 'sit-drink', seat: .63, seed: 'sky-lounge-2' });
    for (const [x, z] of [[cx - 2.55, cz - 1.75], [cx + 2.2, cz + 1.4]]) {
      part(null, 'drum', oak[1], [x, .5, z], [.56, .05, .56], null, 'wood');
      part(null, 'tube', graphite, [x, .25, z], [.07, .46, .07], null, 'hardware');
      part(null, 'bevel', warm, [x, .67, z], [.17, .24, .17], null, 'light');
      for (const y of [.54, .8]) part(null, 'bevel', graphite, [x, y, z], [.21, .03, .21], null, 'hardware');
    }
    // String lights from the pergola across the lounge.
    const poles = [[cx - 3.5, cz - 3.1], [cx + 3.5, cz - 3.1], [cx - 3.5, cz + 3.2], [cx + 3.5, cz + 3.2]].map(([x, z]) => [x, 3, z]);
    for (const [x, , z] of poles) {
      high.rod(null, graphite, [x, 0, z], [x, 3.04, z], .04, 'hardware');
      part(null, 'drum', graphite, [x, .05, z], [.4, .06, .4], null, 'hardware');
    }
    for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]]) festoon(high, poles[a], poles[b], .4, a + b === 3 ? 9 : 7);
    festoon(high, [px[1], top, pz[1]], poles[0], .3, 5);
    festoon(high, [bx, top, pz[1]], poles[0], .35, 6);

    // ---- Sun loungers, telescope and planting on the left ---------------------------------------
    lounger(kit, L + 2.5, 2, .1, pink);
    lounger(kit, L + 4.3, 2, -.1, cyan);
    part(null, 'drum', oak[1], [L + 3.4, .42, 1.2], [.5, .05, .5], null, 'wood');
    part(null, 'tube', graphite, [L + 3.4, .21, 1.2], [.06, .4, .06], null, 'hardware');
    mug(fine, L + 3.4, .45, 1.2, cream, .9);
    overhead.part(null, 'tube', '#d9d3c6', [L + 3.4, 1.5, 2.6], [.07, 3, .07], null, 'hardware');
    overhead.part(null, 'cone', cream, [L + 3.4, 2.82, 2.6], [3.4, .6, 3.4], null, 'fabric');
    overhead.part(null, 'cone', violet, [L + 3.4, 3.08, 2.6], [.5, .16, .5]);
    kit.block(L + 3.4, 2, 2.8, 2.4);
    telescope(kit, cx + 1.4, edge - .85);
    kit.person({ at: [cx + 1.32, 0, edge - 1.62], yaw: .12, pose: 'lean', seed: 'sky-stargazer' });
    kit.block(cx + 1.4, edge - .95, 1, 1.5);
    planter(kit, L + .62, 2.9, .55, 6.4, .5, graphite);
    planter(kit, (L + 1.3 + cx + .3) / 2, edge - .58, cx + .3 - L - 1.3, .55, .5, graphite);
    planter(kit, 0, back + .6, 8.6, .6, .5, graphite);
    potTree(kit, L + .95, back + 5.7, 1, 1);
    potTree(kit, -5.9, back + .95, 1.05, 2);
    potTree(kit, 5.9, back + .95, 1.05, 3);

    // ---- Helipad --------------------------------------------------------------------------------
    const hx = R - 8.6, hz = .5, radius = 4.4;
    part(null, 'drum', '#3b4048', [hx, .045, hz], [radius * 2, .04, radius * 2], null, 'floor');
    kit.decal(null, {
      key: 'terrace-helipad', size: [1024, 1024], at: [hx, .072, hz], scale: [radius * 2, radius * 2], rotation: [-Math.PI / 2, 0, 0], lit: true, transparent: true,
      draw(c, w) {
        c.clearRect(0, 0, w, w);
        c.strokeStyle = '#f4f1ea';
        c.lineWidth = 30;
        c.beginPath();
        c.arc(w / 2, w / 2, w / 2 - 34, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = cyan;
        c.lineWidth = 9;
        c.setLineDash([46, 30]);
        c.beginPath();
        c.arc(w / 2, w / 2, w / 2 - 92, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = '#f4f1ea';
        c.fillRect(322, 288, 92, 448);
        c.fillRect(610, 288, 92, 448);
        c.beginPath();
        c.moveTo(322, 288);
        c.lineTo(414, 288);
        c.lineTo(702, 736);
        c.lineTo(610, 736);
        c.fill();
        c.fillStyle = pink;
        c.beginPath();
        c.arc(726, 262, 26, 0, Math.PI * 2);
        c.fill();
      },
    });
    for (let i = 0; i < 12; i++) {
      const x = hx + Math.sin(i * Math.PI / 6) * (radius + .22), z = hz + Math.cos(i * Math.PI / 6) * (radius + .22), tint = i % 3 ? '#8ff3c9' : cyan;
      part(null, 'drum', graphite, [x, .05, z], [.24, .05, .24], null, 'hardware');
      part(null, 'dome', tint, [x, .075, z], [.08, .06, .08], null, 'light');
      fine.part(null, 'plane', tint, [x, .09, z], [.9, .9, 1], [-Math.PI / 2, 0, 0], 'glow');
    }
    // Marked walk from the lobby, with a fire point.
    for (const z of [hz - .95, hz + .95]) part(null, 'box', '#e3bd3f', [(5.3 + hx - radius) / 2, .034, z], [hx - radius - 5.5, .012, .09], null, 'floor');
    part(null, 'bevel', '#c9372c', [hx - radius - .3, .62, back + 2.3], [.5, 1.2, .34]);
    fine.part(null, 'box', '#f4f1ea', [hx - radius - .3, .86, back + 2.475], [.3, .2, .01]);
    // Windsock.
    high.rod(null, '#e9e6df', [R - .75, 0, back + 3.3], [R - .75, 3.3, back + 3.3], .04, 'hardware');
    const sock = kit.object(null, [R - .75, 3.2, back + 3.3], 2.2, true);
    [0, 1, 2].forEach(i => high.in(sock).part(null, 'tube', i % 2 ? '#f4f1ea' : '#f07a2e', [0, 0, .25 + i * .36], [.3 - i * .06, .36, .3 - i * .06], [Math.PI / 2, 0, 0], 'fabric'));
    kit.animate(time => { sock.rotation.y = 2.2 + Math.sin(time * .7) * .22; sock.rotation.x = .12 + Math.sin(time * 1.9) * .05; });

    // ---- Solar panels along the back ----------------------------------------------------------
    const first = 6.9, count = Math.floor((R - first - .35) / 2.06);
    for (let i = 0; i < count; i++) {
      const panel = kit.object(null, [first + .95 + i * 2.06, 0, back + 1.35], 0), scope = kit.in(panel);
      const tilt = kit.object(panel, [0, .72, 0], 0);
      tilt.rotation.x = .46;
      scope.in(tilt).part(null, 'bevel', '#c5cacd', [0, -.02, 0], [1.96, .06, 1.72], null, 'hardware');
      scope.in(tilt).part(null, 'box', '#17294d', [0, .02, 0], [1.86, .03, 1.62], null, 'gloss');
      for (const dx of [-.465, 0, .465]) fine.in(tilt).part(null, 'box', '#4d6aa3', [dx, .037, 0], [.012, .005, 1.6]);
      for (const dz of [-.4, .4]) fine.in(tilt).part(null, 'box', '#4d6aa3', [0, .037, dz], [1.84, .005, .012]);
      for (const dx of [-.8, .8]) {
        scope.rod(null, graphite, [dx, 0, -.62], [dx, 1, -.62], .03, 'hardware');
        scope.rod(null, graphite, [dx, 0, .62], [dx, .44, .62], .03, 'hardware');
      }
    }
    const inverter = first + count * 2.06 + .45;
    part(null, 'bevel', '#d5d2c8', [inverter, .5, back + .75], [.5, 1, .34], null, 'hardware');
    fine.part(null, 'box', '#8ff3c9', [inverter, .78, back + .925], [.2, .05, .01], null, 'light');
    kit.block((first + R) / 2, back + 1.3, R - first, 1.9);

    // ---- Yoga deck ----------------------------------------------------------------------------
    const yx = R - 1.85, yz = 3.9;
    part(null, 'bevel', oak[1], [yx, .05, yz], [2.7, .07, 5.3], null, 'wood');
    for (let i = 1; i < 6; i++) fine.part(null, 'box', '#a57c52', [yx - 1.35 + i * .45, .087, yz], [.012, .005, 5.26]);
    [['#9c88dc', 'sky-yoga-1'], ['#62c4d2', 'sky-yoga-2'], ['#e79abd', null]].forEach(([tint, seed], i) => {
      const z = yz - 1.65 + i * 1.65;
      part(null, 'bevel', tint, [yx, .095, z], [1.95, .025, .7], null, 'fabric');
      if (seed) kit.person({ at: [yx - .1, .1, z], yaw: Math.PI / 2, pose: 'yoga', outfit: 'sport', seed });
      else part(null, 'tube', tint, [yx + .5, .19, z + .05], [.17, .7, .17], [Math.PI / 2, 0, 0], 'fabric');
      fine.part(null, 'tube', '#bfe3ef', [yx - 1.15, .2, z + .28], [.075, .22, .075], null, 'gloss');
    });
    planter(kit, R - 3.55, yz, .45, 5.2, .45, graphite);
    planter(kit, 7.6, edge - .58, 3.4, .55, .5, graphite);
    planter(kit, R - .62, back + 5.8, .55, 3.4, .5, graphite);
    // Bench behind the walk to the helipad.
    for (let i = 0; i < 3; i++) part(null, 'bevel', oak[i], [6 + i * .17, .5, -2.7], [.15, .055, 1.9], null, 'wood');
    for (const dz of [-.72, .72]) part(null, 'bevel', stone, [6.17, .24, -2.7 + dz], [.5, .46, .3], null, 'stone');
    shadow(6.17, -2.7, 1, 2.4);
    kit.block(6.17, -2.7, .6, 2);
    // Brass thresholds between the lobby bay and the two gardens.
    for (const side of [-1, 1]) part(null, 'box', brass, [side * 5.2, .032, (back + 2.4) / 2], [.05, .008, 2.4 - back - .6], null, 'hardware');
  },
};
