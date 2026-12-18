import * as THREE from 'three';
import { variation } from './plan.js';
import { lawnTexture, signTexture } from './textures.js';

// The single-storey workhouse around the office floor: cut-away envelope,
// entrance, paved terrace, landscaped grounds, parking, café deck and backdrop.
// Tall pieces use the fade-* modes so they clear the view when the camera
// rotates to their side of the building.
export const groundLevel = -.56;
const G = groundLevel;
const render = '#e6dece';
const plinth = '#8f877a';
const sectionCut = '#34403a';
const charcoal = '#2b3430';
const pavers = ['#b4ad9f', '#aca596', '#b9b2a4', '#a8a192', '#b1aa9b', '#afa899'];
const leaves = ['#4d7044', '#587b46', '#43663e', '#66884f', '#3e5e3a', '#557a4b'];
const conifer = ['#2f5239', '#365c3f', '#2b4b35'];
const blooms = ['#e9a63c', '#d95b6c', '#f3e6cc', '#9d72c2', '#ef8a5b', '#f4d05c'];
const bodies = ['#e9e7e2', '#5b6670', '#2e4a6b', '#8c3b30', '#1f2326', '#b8bcbf', '#6f7d64'];

function random(seed) {
  let a = variation('grounds/' + seed);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function grounds(scene, batch, plan) {
  const { part, rod } = batch;
  const hx = plan.width / 2;
  const hz = plan.depth / 2;
  const wallT = .24;
  const low = .66;
  const high = 3.43;
  const ox = hx + .10 + wallT;
  const front = hz + .10 + wallT;
  const rear = -hz - .34;
  const door = 1.25;
  const terrace = 1.6;
  const rand = random(Math.round(plan.width * 10) + '/' + Math.round(plan.depth * 10));

  const slab = (mode, tint, x0, x1, y0, y1, z0, z1, shape = 'box') => part(null, shape, tint,
    [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], null, mode);
  const blob = (x, z, sx, sz, y = G + .062) => part(null, 'plane', 'white', [x, y, z], [sx, sz, 1], [-Math.PI / 2, 0, 0], 'contact');

  // Lawn to the horizon; fog takes the far edge.
  const lawnMap = lawnTexture();
  lawnMap.repeat.set(420 / 7, 420 / 7);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(420, 420),
    new THREE.MeshStandardMaterial({ map: lawnMap, roughness: .97, metalness: 0 }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = G;
  lawn.receiveShadow = true;
  scene.add(lawn);

  // Envelope. Low walls are cut at desk height like an architectural section;
  // the rear corners rise full height to carry the roof edge over the glazing.
  function wall(mode, x0, x1, z0, z1, height) {
    slab(mode, render, x0, x1, G + .30, height, z0, z1);
    slab(mode, plinth, x0 - .012, x1 + .012, G, G + .32, z0 - .012, z1 + .012);
    slab(mode, sectionCut, x0 - .006, x1 + .006, height, height + .045, z0 - .006, z1 + .006);
  }
  const wing = -hz + 1.4;
  wall('solid', -ox, -ox + wallT, wing, front, low);
  wall('solid', ox - wallT, ox, wing, front, low);
  wall('solid', -ox + wallT, -door, front - wallT, front, low);
  wall('solid', door, ox - wallT, front - wallT, front, low);
  wall('fade-left', -ox, -ox + wallT, rear, wing, high);
  wall('fade-right', ox - wallT, ox, rear, wing, high);
  wall('fade-rear', -ox + wallT, ox - wallT, rear, rear + wallT, high);
  slab('fade-rear', charcoal, -ox - .45, ox + .45, high, high + .19, rear - .46, -hz + .42);
  slab('fade-rear', '#a7aaa3', -ox - .33, ox + .33, high + .19, high + .225, rear - .34, -hz + .30);
  for (const side of [-1, 1]) {
    // Timber cladding on the full-height returns, read from the front.
    for (let i = 0; i < 6; i++) {
      const x = side * (ox + .012);
      slab('fade-' + (side < 0 ? 'left' : 'right'), i % 2 ? '#9b6a47' : '#a8774f',
        x - .008, x + .008, G + .45, high - .2, wing - .25 - i * .21, wing - .07 - i * .21);
    }
  }

  // Entrance: threshold, steps, planters and wall lights.
  slab('solid', '#857f73', -door, door, -.07, .016, hz + .06, front);
  for (let k = 1; k <= 3; k++) {
    const z0 = front + (k - 1) * .33;
    slab('solid', k % 2 ? '#d1cabb' : '#c9c2b3', -door - .2, door + .2, G, -.14 * k, z0, z0 + .33);
    slab('solid', '#9d9688', -door - .2, door + .2, -.14 * k, -.14 * k + .006, z0 + .27, z0 + .33);
  }
  for (const side of [-1, 1]) {
    const x = side * (door + .95);
    part(null, 'bevel', '#bab3a5', [x, G + .3, front + .5], [.74, .6, .74]);
    part(null, 'box', '#4a382b', [x, G + .6, front + .5], [.62, .012, .62]);
    part(null, 'ball', '#47703f', [x, G + .95, front + .5], [.36, .36, .36]);
    part(null, 'ball', '#557c48', [x + .05, G + 1.26, front + .47], [.22, .22, .22]);
    part(null, 'box', '#ffe3ad', [side * (door + .32), .34, front + .015], [.16, .09, .03], null, 'light');
    part(null, 'box', charcoal, [side * (door + .32), .34, front + .006], [.22, .15, .02], null, 'hardware');
  }

  // Branded plaque on the front wall.
  const plaqueX = -Math.min(hx * .55, door + 3.2);
  if (ox - door > 3.4) {
    const map = signTexture();
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .675), new THREE.MeshBasicMaterial({ map }));
    plaque.position.set(plaqueX, .12, front + .008);
    scene.add(plaque);
  }

  // Paved terrace around the building and the entrance path.
  function pave(x0, x1, z0, z1) {
    slab('ground', '#77716a', x0, x1, G, G + .022, z0, z1);
    const tileX = .62, tileZ = .41, gap = .02;
    let row = 0;
    for (let z = z0; z < z1 - .03; z += tileZ, row++) {
      const z2 = Math.min(z + tileZ, z1);
      for (let x = x0 - (row % 2) * tileX / 2; x < x1 - .03; x += tileX) {
        const a = Math.max(x, x0), b = Math.min(x + tileX, x1);
        if (b - a < .06) continue;
        slab('ground', pavers[Math.floor(rand() * pavers.length)], a + gap / 2, b - gap / 2, G + .02, G + .052, z + gap / 2, z2 - gap / 2);
      }
    }
  }
  pave(-ox - terrace, ox + terrace, front, front + terrace);
  pave(-ox - terrace, ox + terrace, rear - terrace, rear);
  pave(-ox - terrace, -ox, rear, front);
  pave(ox, ox + terrace, rear, front);
  const walkEnd = front + 10.2;
  pave(-door - .05, door + .05, front + terrace, walkEnd);
  // Street-side sidewalk and road at the far front.
  slab('ground', '#bdb7aa', -210, 210, G, G + .05, walkEnd, walkEnd + 1.6);
  slab('ground', '#3b3f3e', -210, 210, G, G + .03, walkEnd + 1.6, walkEnd + 8.2);
  for (let x = -200; x < 200; x += 4.2) slab('ground', '#e9e3d4', x, x + 2.2, G + .03, G + .036, walkEnd + 4.84, walkEnd + 4.96);

  // Clipped hedges framing the terrace, with gaps for paths.
  function hedge(x0, x1, z0, z1) {
    const alongX = x1 - x0 >= z1 - z0;
    const length = alongX ? x1 - x0 : z1 - z0;
    const count = Math.max(1, Math.round(length / 1.9));
    const step = length / count;
    for (let i = 0; i < count; i++) {
      const tint = leaves[Math.floor(rand() * 3) % leaves.length];
      const h = .56 + rand() * .07;
      if (alongX) part(null, 'bevel', tint, [x0 + step * (i + .5), G + h / 2, (z0 + z1) / 2], [step - .07, h, z1 - z0]);
      else part(null, 'bevel', tint, [(x0 + x1) / 2, G + h / 2, z0 + step * (i + .5)], [x1 - x0, h, step - .07]);
    }
  }
  const hedgeFront = front + terrace + .1;
  hedge(-ox - terrace, -door - .75, hedgeFront, hedgeFront + .5);
  hedge(door + .75, ox + terrace, hedgeFront, hedgeFront + .5);
  const leftGap = [-1, 1], rightGap = [rear + 1.6, rear + 3.4];
  hedge(-ox - terrace - .6, -ox - terrace - .1, rear - terrace, leftGap[0]);
  hedge(-ox - terrace - .6, -ox - terrace - .1, leftGap[1], hedgeFront + .5);
  hedge(ox + terrace + .1, ox + terrace + .6, rear - terrace, rightGap[0]);
  hedge(ox + terrace + .1, ox + terrace + .6, rightGap[1], hedgeFront + .5);
  pave(ox + terrace, ox + terrace + (plan.depth >= 7.6 ? 1.1 : .6), rightGap[0], rightGap[1]);

  // Flower beds and bollards along the entrance path.
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -door - 4.4 : door + .7, x1 = x0 + 3.7;
    const z0 = hedgeFront + .9, z1 = z0 + 1.05;
    slab('solid', '#8a4b2c', x0 - .05, x1 + .05, G, G + .26, z0 - .05, z1 + .05);
    slab('solid', '#46352a', x0, x1, G + .01, G + .262, z0, z1);
    for (let i = 0; i < 54; i++) {
      const x = x0 + .12 + rand() * (x1 - x0 - .24), z = z0 + .1 + rand() * (z1 - z0 - .2);
      if (i % 3 === 0) part(null, 'ball', leaves[i % leaves.length], [x, G + .36, z], [.15, .12, .15]);
      else part(null, 'ball', blooms[(i + (side > 0 ? 2 : 0)) % blooms.length], [x, G + .33 + rand() * .12, z], [.065, .06, .065]);
    }
    for (let i = 0; i < 4; i++) {
      const z = hedgeFront + .35 + i * 2.35;
      const x = side * (door + .32);
      part(null, 'tube', charcoal, [x, G + .42, z], [.13, .84, .13], null, 'hardware');
      part(null, 'tube', '#ffe1a6', [x, G + .78, z], [.115, .07, .115], null, 'light');
      part(null, 'tube', charcoal, [x, G + .86, z], [.15, .05, .15], null, 'hardware');
    }
  }

  // Monument sign at the path, plus benches on the terrace.
  const signX = -door - 2.6, signZ = hedgeFront + 3.1;
  part(null, 'bevel', '#d6d0c4', [signX, G + .42, signZ], [2.7, .84, .4]);
  part(null, 'box', '#a39d90', [signX, G + .04, signZ], [3.1, .08, .7]);
  const monument = new THREE.Mesh(new THREE.PlaneGeometry(2.36, .66), new THREE.MeshBasicMaterial({ map: signTexture() }));
  monument.position.set(signX, G + .46, signZ + .203);
  scene.add(monument);
  blob(signX, signZ + .1, 3.4, 1.1);
  for (const side of [-1, 1]) {
    const x = side * Math.max(door + 1.6, hx * .55);
    if (Math.abs(x - plaqueX) < 1.8 && side < 0 && ox - door > 3.4) continue;
    const z = front + .92;
    for (let s = 0; s < 4; s++) part(null, 'box', '#b07a4f', [x, G + .45, z - .18 + s * .12], [1.8, .04, .1], null, 'wood');
    part(null, 'box', '#a8724a', [x, G + .74, z - .28], [1.8, .26, .05], null, 'wood');
    for (const end of [-1, 1]) part(null, 'box', charcoal, [x + end * .78, G + .23, z], [.06, .45, .5], null, 'hardware');
    blob(x, z, 2.2, .9);
  }

  // Trees.
  function tree(mode, x, z, height, kind = 'broad') {
    const trunk = height * (kind === 'conifer' ? .18 : .42);
    part(null, 'tube', '#5b4838', [x, G + trunk / 2, z], [.2 + height * .02, trunk, .2 + height * .02], null, mode);
    if (kind === 'conifer') {
      for (let tier = 0; tier < 3; tier++) {
        const r = (1.25 - tier * .32) * height * .2;
        const h = height * (.48 - tier * .07);
        part(null, 'cone', conifer[tier % conifer.length], [x, G + trunk + h / 2 + tier * height * .2, z], [r * 2, h, r * 2], null, mode);
      }
    } else if (kind === 'column') {
      part(null, 'ball', conifer[1], [x, G + trunk + height * .32, z], [height * .12, height * .38, height * .12], null, mode);
    } else {
      const crown = height * .26;
      const cy = G + trunk + crown * .9;
      for (let i = 0; i < 6; i++) {
        const angle = i * 2.4 + rand() * .6;
        const reach = i ? crown * (.45 + rand() * .2) : 0;
        const r = crown * (i ? .62 + rand() * .18 : .86);
        part(null, 'ball', leaves[Math.floor(rand() * leaves.length)],
          [x + Math.cos(angle) * reach, cy + (i ? (rand() - .35) * crown * .7 : 0), z + Math.sin(angle) * reach],
          [r, r * .88, r], null, mode);
      }
      rod(null, '#5b4838', [x, G + trunk * .8, z], [x + crown * .35, G + trunk + crown * .45, z + crown * .2], .05, mode);
    }
    blob(x, z, height * .62, height * .62);
  }
  const kinds = ['broad', 'broad', 'conifer', 'broad', 'column'];
  for (let row = 0; row < 2; row++) {
    for (let x = -ox - 9 + row * 1.4; x <= ox + 9; x += 2.9) {
      tree('fade-back', x + (rand() - .5) * 1.1, rear - terrace - 2.6 - row * 3 - rand() * 1.1,
        4.6 + rand() * 2.4, kinds[Math.floor(rand() * kinds.length)]);
    }
  }
  tree('fade-left', -ox - 3.2, hedgeFront + 2.8, 5.2);
  tree('fade-right', ox + 3.4, hedgeFront + 2.4, 5.6);
  if (plan.depth >= 13) tree('fade-right', ox + terrace + 1.25, front - 4.4, 3.4, 'column');
  tree('fade-left', -ox - 6.4, hedgeFront + 6.2, 6.1);
  tree('fade-right', ox + 7.6, hedgeFront + 5.4, 6.4);
  tree('solid', -door - 6.4, walkEnd - 2.2, 5.4);
  tree('solid', door + 6.8, walkEnd - 1.6, 5.8, 'conifer');
  const lot0 = -ox - terrace - 1.1, lot1 = lot0 - 6.2;
  for (let z = rear - 1; z < hedgeFront + 4; z += 4.6) {
    tree('fade-left', lot1 - .8 - rand() * .2, z + rand(), 4.8 + rand() * 1.8, rand() > .7 ? 'conifer' : 'broad');
    tree('fade-right', ox + 10.6 + rand() * .8, z + 1.4 + rand(), 4.8 + rand() * 1.8, rand() > .7 ? 'conifer' : 'broad');
  }

  // Parking bay on the left side.
  const lotZ0 = rear + .4, lotZ1 = Math.max(lotZ0 + 5.4, front - .4);
  slab('ground', '#c2bcb0', lot1 - .15, lot0 + .15, G, G + .07, lotZ0 - .15, lotZ1 + .15);
  slab('ground', '#3e4241', lot1, lot0, G, G + .072, lotZ0, lotZ1);
  slab('ground', '#3a3e3d', lot1 - 8, lot1 - 1.6, G, G + .034, -210, walkEnd + 1.6);
  pave(lot0 + .15, -ox - terrace, leftGap[0], leftGap[1]);
  const stalls = Math.max(2, Math.floor((lotZ1 - lotZ0) / 2.6));
  const stall = (lotZ1 - lotZ0) / stalls;
  for (let i = 0; i <= stalls; i++) {
    slab('ground', '#ecebe6', lot0 - 5.3, lot0 - .2, G + .072, G + .078, lotZ0 + i * stall - .05, lotZ0 + i * stall + .05);
  }
  for (let i = 0; i < stalls; i++) {
    if (rand() < .3) continue;
    const z = lotZ0 + (i + .5) * stall;
    const x = lot0 - 2.75;
    const body = bodies[Math.floor(rand() * bodies.length)];
    const y = G + .072;
    part(null, 'bevel', body, [x, y + .52, z], [4.3, .56, 1.8], null, 'fade-left');
    part(null, 'bevel', '#26323a', [x + .25, y + 1.0, z], [2.25, .5, 1.62], null, 'fade-left');
    part(null, 'bevel', body, [x + .25, y + 1.26, z], [2.0, .07, 1.5], null, 'fade-left');
    for (const wx of [-1.33, 1.33]) for (const wz of [-.8, .8]) {
      part(null, 'tube', '#1b1d1e', [x + wx, y + .32, z + wz], [.64, .22, .64], [Math.PI / 2, 0, 0], 'fade-left');
    }
    for (const wz of [-.6, .6]) part(null, 'box', '#fff4dc', [x + 2.14, y + .62, z + wz], [.04, .1, .3], null, 'light');
    blob(x, z, 4.9, 2.4, G + .08);
  }

  // Café deck on the right side, with tables, chairs and parasols.
  if (plan.depth >= 7.6) {
    const d0 = ox + terrace + 1.1, d1 = d0 + 5.6;
    const c0 = rear + .2, c1 = Math.min(c0 + 6.4, front - 2);
    slab('wood', '#7c5a40', d0, d1, G, G + .1, c0, c1);
    for (let z = c0 + .01; z < c1 - .05; z += .19) {
      slab('wood', ['#a6754d', '#9d6d47', '#ac7c53'][Math.floor(rand() * 3)], d0 + .02, d1 - .02, G + .1, G + .16, z, Math.min(z + .17, c1 - .01));
    }
    const deck = G + .16;
    const spots = [[1.4, 1.55], [4.2, 1.55], [2.8, 4.4]].filter(([, dz]) => c0 + dz + 1.2 < c1);
    spots.forEach(([dx, dz], index) => {
      const x = d0 + dx, z = c0 + dz;
      part(null, 'tube', '#e9e2d4', [x, deck + .74, z], [.95, .04, .95]);
      part(null, 'tube', charcoal, [x, deck + .37, z], [.07, .72, .07], null, 'hardware');
      part(null, 'tube', charcoal, [x, deck + .02, z], [.5, .04, .5], null, 'hardware');
      for (let c = 0; c < 4; c++) {
        const a = c * Math.PI / 2 + .4;
        const cx = x + Math.cos(a) * .78, cz = z + Math.sin(a) * .78;
        part(null, 'bevel', index % 2 ? '#3f6f62' : '#c9773f', [cx, deck + .46, cz], [.44, .05, .44], [0, -a, 0]);
        part(null, 'bevel', index % 2 ? '#3f6f62' : '#c9773f', [cx + Math.cos(a) * .2, deck + .7, cz + Math.sin(a) * .2], [.44, .42, .05], [0, Math.PI / 2 - a, 0]);
        for (const leg of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) {
          part(null, 'box', charcoal, [cx + leg[0], deck + .22, cz + leg[1]], [.03, .44, .03], null, 'hardware');
        }
      }
      part(null, 'tube', '#d9d3c6', [x, deck + 1.25, z], [.06, 2.5, .06], null, 'fade-right');
      part(null, 'cone', index % 2 ? '#ede5d6' : '#d7774f', [x, deck + 2.45, z], [2.7, .52, 2.7], null, 'fade-right');
      blob(x, z, 2.4, 2.4, deck + .006);
    });
    for (const [px, pz] of [[d0 + .35, c0 + .35], [d1 - .35, c0 + .35], [d1 - .35, c1 - .35]]) {
      part(null, 'bevel', '#4f5753', [px, deck + .32, pz], [.55, .64, .55]);
      for (let i = 0; i < 7; i++) {
        part(null, 'ball', leaves[i % leaves.length], [px + (rand() - .5) * .3, deck + .78 + rand() * .3, pz + (rand() - .5) * .3], [.1, .34, .1]);
      }
    }
  }

  // Bike rack by the front-right corner.
  const rackX = ox + terrace + 1.4;
  for (let i = 0; i < 3; i++) {
    const z = front - 1.8 + i * .78;
    if (z + .4 > hedgeFront + .5) break;
    const color = ['#d9774f', '#3f6f8f', '#e6dccb'][i];
    const x = rackX + .9;
    rod(null, '#8e9592', [rackX, G, z - .35], [rackX, G + .75, z - .35], .025, 'hardware');
    rod(null, '#8e9592', [rackX, G + .75, z - .35], [rackX, G + .75, z + .35], .025, 'hardware');
    rod(null, '#8e9592', [rackX, G + .75, z + .35], [rackX, G, z + .35], .025, 'hardware');
    for (const wx of [-.52, .52]) part(null, 'loop', '#1e2224', [x + wx, G + .33, z], [.31, .31, .31], null, 'hardware');
    const seat = [x - .2, G + .9, z], bar = [x + .38, G + .95, z];
    rod(null, color, [x - .52, G + .33, z], seat, .022);
    rod(null, color, [x - .52, G + .33, z], [x - .02, G + .36, z], .022);
    rod(null, color, [x - .02, G + .36, z], seat, .022);
    rod(null, color, [x - .02, G + .36, z], [x + .34, G + .83, z], .024);
    rod(null, color, seat, [x + .34, G + .83, z], .022);
    rod(null, color, [x + .52, G + .33, z], bar, .02);
    rod(null, charcoal, [bar[0], bar[1], z - .24], [bar[0], bar[1], z + .24], .016, 'hardware');
    part(null, 'bevel', '#262a2c', [seat[0], seat[1] + .03, z], [.24, .05, .11]);
  }
}
