import * as THREE from 'three';
import { variation } from '../variation.js';
import { lawnTexture } from '../textures.js';
import { pavilion, site } from './program.js';
import { chair, mug, palette, planter, roundTable } from './props.js';

// Everything around the building: sky, skyline, lawn, street, parking, café deck, gardens,
// service yard and trees. The gate and the forecourt (|x| < 12, z 10 to 28) belong to grounds.js.
// Seen from the front, nothing between the building and the street is taller than a parked car;
// tall pieces behind and beside the building are in the high layer so they can be hidden.
const G = site.level;
const haze = '#dbe6ea';
const { graphite, ink, walnut, brass, cream, oak, violet, cyan, pink } = palette;
const asphalt = '#3c4044', paving = '#d2ccbf', kerb = '#b3ad9f', paint = '#ece7d8', bark = '#6a5444';
const leaves = ['#2f5a36', '#3a6a3a', '#487a3f', '#5a8a45', '#6c994d'];
const conifer = ['#2f5239', '#365c3f', '#2b4b35'];
const hedges = ['#40653c', '#496f42', '#3b5d39'];
const blooms = { violet: ['#9a7be6', '#b9a2f0', '#f3ecff'], pink: ['#ee8dba', '#f6b6d2', '#fff1f6'], sun: ['#f4c35a', '#f7dc8f', '#fff6dc'], white: ['#fbf7ee', '#e9f3ee', '#cfe9ee'] };
const bodies = ['#e9e7e2', '#59636e', '#27405f', '#8f3d33', '#1f2428', '#b9bdc1', '#6c7a66', '#d8d2c4'];

function random(seed) {
  let a = variation('landscape/' + seed);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasMap(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Sky dome: blue above, pale haze at the horizon (the fog color), and flat clouds that thin out upward.
const domeSpan = .58;       // part of the sphere that is drawn; the horizon is at .5
function skyDome() {
  const rand = random('sky');
  const map = canvasMap(2048, 512, (c, w, h) => {
    const horizon = h * .5 / domeSpan;
    const blue = c.createLinearGradient(0, 0, 0, horizon);
    [[0, '#3f8bd6'], [.4, '#6caee6'], [.72, '#a6cfee'], [.92, '#d0e3ee'], [1, haze]].forEach(([at, tint]) => blue.addColorStop(at, tint));
    c.fillStyle = haze;
    c.fillRect(0, 0, w, h);
    c.fillStyle = blue;
    c.fillRect(0, 0, w, horizon);
    const puff = (x, y, radius, flat, tint) => {
      for (const shift of [-w, 0, w]) {
        c.save();
        c.translate(x + shift, y);
        c.scale(1, flat);
        const soft = c.createRadialGradient(0, 0, 0, 0, 0, radius);
        soft.addColorStop(0, tint);
        soft.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = soft;
        c.fillRect(-radius, -radius, radius * 2, radius * 2);
        c.restore();
      }
    };
    for (let i = 0; i < 30; i++) {
      const low = .3 + rand() * .62, x = rand() * w, y = horizon * low, size = 86 - low * 58;
      for (let k = 0; k < 4; k++) puff(x + (rand() - .5) * size * 3.4, y + size * .16, size * (.5 + rand() * .4), .34, 'rgba(126,156,190,.10)');
      for (let k = 0; k < 11; k++) puff(x + (rand() - .5) * size * 3.6, y + (rand() - .6) * size * .3, size * (.3 + rand() * .5), .42, 'rgba(255,255,255,.30)');
    }
  });
  map.wrapS = THREE.RepeatWrapping;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(585, 48, 18, 0, Math.PI * 2, 0, Math.PI * domeSpan),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  dome.renderOrder = -2;
  return dome;
}

// A ring of far towers. Fog would erase them, so they carry their own haze and a baked light side.
function skyline() {
  const rand = random('city');
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const tones = new Float32Array(72);
  [.8, 1, 1.03, .7, .93, .84].forEach((tone, face) => tones.fill(tone, face * 12, face * 12 + 12));
  box.setAttribute('color', new THREE.BufferAttribute(tones, 3));
  const map = canvasMap(64, 256, (c, w, h) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(52,78,108,.09)';
    for (let y = 5; y < h; y += 11) c.fillRect(0, y, w, 5);
  });
  const tints = ['#8499ad', '#9fb0bf', '#74889f', '#b4bfc8', '#93a3b0', '#c0bbb2', '#8792a6'];
  const list = [], color = new THREE.Color(), far = new THREE.Color(haze);
  const add = (x, z, width, height, depth, yaw, tint, y = G) => list.push({ x, y, z, width, height, depth, yaw, tint });
  for (let i = 0; i < 132; i++) {
    const angle = (i + rand() * .8) / 132 * Math.PI * 2, distance = 172 + rand() * 88;
    // Two downtown clusters: one behind the building, one beyond the gate.
    const centre = Math.max(0, Math.cos(angle - 2.95)) ** 8 + .8 * Math.max(0, Math.cos(angle - .5)) ** 10;
    const height = (8 + rand() * 15) * (1 + centre * 1.25) + (rand() > .88 ? 9 : 0);
    const width = 9 + rand() * 11, depth = 9 + rand() * 11, x = Math.sin(angle) * distance, z = Math.cos(angle) * distance;
    const tint = '#' + color.set(tints[i % tints.length]).lerp(far, .62 + (distance - 172) / 88 * .26).getHexString();
    add(x, z, width, height, depth, angle + (rand() > .5 ? .3 : 0), tint);
    if (height > 26) add(x, z, width * .62, height * .2, depth * .62, angle, tint, G + height);
    if (height > 36) add(x, z, 1.1, height * .22, 1.1, angle, tint, G + height * 1.2);
  }
  const city = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ map, vertexColors: true, fog: false, toneMapped: false }), list.length);
  const place = new THREE.Object3D();
  list.forEach((tower, i) => {
    place.position.set(tower.x, tower.y, tower.z);
    place.rotation.y = tower.yaw;
    place.scale.set(tower.width, tower.height, tower.depth);
    place.updateMatrix();
    city.setMatrixAt(i, place.matrix);
    city.setColorAt(i, color.set(tower.tint));
  });
  city.frustumCulled = false;
  return city;
}

const sign = (key, title, note, accent) => ({
  key: 'site-' + key, size: [512, 256],
  draw(c, w, h) {
    c.fillStyle = '#131a2e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = accent;
    c.fillRect(0, h - 14, w, 14);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#f5f3ff';
    c.font = '700 92px system-ui, sans-serif';
    c.fillText(title, w / 2, note ? 96 : 118, w - 48);
    c.fillStyle = '#9fe9f5';
    c.font = '600 42px system-ui, sans-serif';
    if (note) c.fillText(note, w / 2, 184, w - 48);
  },
});

export function createLandscape(kit, plan, scene) {
  const { part, rod } = kit, high = kit.high, fine = kit.fine;
  const R = plan.half, S = Math.max(site.half, R + 12);        // building edge and site edge; both grow with a wide wing
  const rand = random('site');
  const pick = list => list[Math.floor(rand() * list.length)];
  const flat = (tint, x0, x1, z0, z1, top = .05, mode = 'ground', draw = part) =>
    draw(null, 'box', tint, [(x0 + x1) / 2, G + top / 2, (z0 + z1) / 2], [x1 - x0, top, z1 - z0], null, mode);
  const blob = (x, z, sx, sz, y = .07) => part(null, 'plane', 'white', [x, G + y, z], [sx, sz, 1], [-Math.PI / 2, 0, 0], 'contact');

  // Sky, skyline and lawn are single meshes of their own.
  scene.background = new THREE.Color(haze);
  if (scene.fog) scene.fog.color.set(haze);
  const dome = skyDome(), city = skyline();
  const grass = lawnTexture();
  grass.repeat.set(170, 170);
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(585, 48), new THREE.MeshStandardMaterial({ map: grass, color: '#eef6de', roughness: .95 }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = G;
  lawn.receiveShadow = true;
  kit.root.add(dome, city, lawn);

  // ---- Shared pieces -------------------------------------------------------------------------
  function hedge(scope, x0, z0, x1, z1, height = .75, thick = .6) {
    const length = Math.hypot(x1 - x0, z1 - z0), count = Math.max(1, Math.round(length / 2.6)), yaw = Math.atan2(z0 - z1, x1 - x0);
    for (let i = 0; i < count; i++) {
      const along = (i + .5) / count, tall = height + rand() * .06;
      scope.part(null, 'bevel', hedges[i % 3], [x0 + (x1 - x0) * along, G + tall / 2, z0 + (z1 - z0) * along], [length / count - .03, tall, thick], [0, yaw, 0]);
    }
  }

  // Raised bed: stone edge, soil, low shrubs and flower cushions. Small blooms appear close up.
  function bed(x0, x1, z0, z1, tints, round = false) {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, shape = round ? 'drum' : 'bevel';
    part(null, shape, '#d6cfc2', [x, G + .15, z], [w, .3, d], null, 'stone');
    part(null, round ? 'drum' : 'box', '#4a3a2e', [x, G + .16, z], [w - .22, .32, d - .22], null, 'ground');
    const count = Math.min(46, Math.round(w * d * (round ? 1.9 : 2.5)));
    for (let i = 0; i < count; i++) {
      let px = (rand() - .5) * (w - .7), pz = (rand() - .5) * (d - .7);
      if (round && Math.hypot(px / w, pz / d) > .36) { px *= .6; pz *= .6; }
      const size = .16 + rand() * .1;
      if (i % 4 === 0) part(null, 'ball', pick(leaves), [x + px, G + .43, z + pz], [size * 1.25, size * 1.05, size * 1.25]);
      else part(null, 'ball', tints[i % tints.length], [x + px, G + .42 + rand() * .1, z + pz], [size, size * .72, size]);
      fine.part(null, 'ball', tints[(i + 1) % tints.length], [x + px * .9 + .16, G + .5 + rand() * .16, z + pz * .9 - .12], [.07, .06, .07]);
    }
  }

  function tree(scope, x, z, height, kind = 'broad') {
    const trunk = height * (kind === 'broad' ? .4 : .16), girth = .34 + height * .045;
    scope.part(null, 'taper', bark, [x, G + trunk / 2, z], [girth, trunk, girth], [Math.PI, 0, 0]);
    if (kind === 'conifer') {
      for (let tier = 0; tier < 4; tier++) {
        const radius = height * (.23 - tier * .045);
        scope.part(null, 'cone', conifer[tier % 3], [x, G + trunk + height * (.17 + tier * .19), z], [radius * 2, height * .34, radius * 2]);
      }
    } else if (kind === 'cypress') {
      scope.part(null, 'ball', conifer[1], [x, G + trunk + height * .4, z], [height * .1, height * .43, height * .1]);
      scope.part(null, 'ball', conifer[0], [x + .08, G + trunk + height * .27, z + .08], [height * .115, height * .25, height * .115]);
    } else {
      const crown = height * .27, middle = G + trunk + crown * .85;
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.4 + rand() * .6, reach = i ? crown * (.5 + rand() * .25) : 0, lift = i ? (rand() - .3) * crown * .8 : crown * .12;
        const radius = crown * (i ? .52 + rand() * .2 : .9);
        scope.part(null, 'ball', leaves[Math.max(0, Math.min(4, Math.round(2 + lift / crown * 3.4 + rand())))],
          [x + Math.cos(angle) * reach, middle + lift, z + Math.sin(angle) * reach], [radius, radius * .86, radius]);
      }
      scope.rod(null, bark, [x, G + trunk * .7, z], [x + crown * .4, G + trunk + crown * .4, z + crown * .2], girth * .17);
      scope.rod(null, bark, [x, G + trunk * .8, z], [x - crown * .35, G + trunk + crown * .45, z - crown * .25], girth * .15);
    }
    blob(x, z, height * .52, height * .52);
  }

  // Clipped ball on a low stem, for the formal gardens.
  function topiary(x, z, size = .42) {
    part(null, 'ball', pick(hedges), [x, G + size * 1.05, z], [size, size * .95, size]);
    blob(x, z, size * 2.6, size * 2.6);
  }

  function bench(x, z, yaw, back = true) {
    const scope = kit.in(kit.object(null, [x, G, z], yaw));
    for (let i = 0; i < 3; i++) scope.part(null, 'bevel', oak[i], [0, .52, -.17 + i * .17], [1.9, .055, .15], null, 'wood');
    for (const side of [-1, 1]) scope.part(null, 'bevel', graphite, [side * .74, .25, 0], [.07, .5, .5], null, 'hardware');
    if (back) for (let i = 0; i < 2; i++) scope.part(null, 'bevel', oak[3 + i], [0, .8 + i * .19, -.28 - i * .03], [1.9, .15, .045], [-.14, 0, 0], 'wood');
    if (back) for (const side of [-1, 1]) scope.rod(null, graphite, [side * .74, .5, -.22], [side * .74, 1.06, -.33], .025, 'hardware');
    scope.part(null, 'plane', 'white', [0, .07, 0], [2.4, 1, 1], [-Math.PI / 2, 0, 0], 'contact');
  }

  // Low garden light with a warm ring.
  function bollard(x, z, tint = '#ffe2ae') {
    part(null, 'tube', graphite, [x, G + .4, z], [.13, .8, .13], null, 'hardware');
    part(null, 'tube', tint, [x, G + .7, z], [.14, .07, .14], null, 'light');
    fine.part(null, 'plane', tint, [x, G + .09, z], [1.5, 1.5, 1], [-Math.PI / 2, 0, 0], 'glow');
  }

  // A car with its nose toward +x. low keeps the roof under 1.3 for the stalls beside the forecourt.
  function car(scope, x, z, yaw, tint, kind = 'sedan', moving = false) {
    const body = scope.object(null, [x, G + .05, z], yaw, moving);
    const { part } = scope.in(body), detail = scope.fine.in(body).part;
    const [length, width, height] = { sedan: [4.6, 2.02, 1.5], suv: [4.7, 2.1, 1.72], coupe: [4.6, 2, 1.26], van: [5.3, 2.1, 2.2] }[kind];
    const van = kind === 'van', belt = van ? .95 : .8, shift = van ? .32 : -.22;
    const round = van ? 'bevel' : 'soft';
    part(null, round, tint, [0, belt / 2 + .16, 0], [length, belt - .3, width], null, 'gloss');
    part(null, 'bevel', '#22262b', [0, .3, 0], [length - .5, .2, width - .05]);
    part(null, round, van ? tint : '#17222b', [shift, (belt + height) / 2 - .1, 0], [length * (van ? .86 : .56), height - belt + .16, width * (van ? .96 : .88)], null, 'gloss');
    part(null, round, tint, [shift, height - .05, 0], [length * (van ? .82 : .43), .1, width * .8], null, 'gloss');
    if (van) part(null, 'bevel', '#17222b', [length / 2 - .5, 1.5, 0], [.5, .62, width * .86], null, 'gloss');
    if (van) part(null, 'box', violet, [-.5, 1.02, 0], [3.2, .09, width + .012], null, 'light');
    for (const wx of [-1, 1]) for (const wz of [-1, 1]) {
      part(null, 'drum', '#17191c', [wx * length * .31, .33, wz * (width / 2 - .13)], [.68, .27, .68], [Math.PI / 2, 0, 0]);
      detail(null, 'drum', '#b9bec6', [wx * length * .31, .33, wz * (width / 2 + .012)], [.36, .02, .36], [Math.PI / 2, 0, 0], 'hardware');
    }
    for (const wz of [-1, 1]) part(null, 'box', '#fff3d6', [length / 2 - .01, .6, wz * (width / 2 - .38)], [.05, .1, .44], null, 'light');
    part(null, 'box', '#ff4d43', [-length / 2 + .01, .66, 0], [.05, .07, width - .34], null, 'light');
    part(null, 'plane', 'white', [0, .015, 0], [length + 1.1, width + 1.2, 1], [-Math.PI / 2, 0, 0], 'contact');
    return body;
  }

  // String of warm bulbs that hangs between two points.
  function festoon(scope, from, to, sag = .35, bulbs = 6) {
    let last = from;
    for (let i = 1; i <= bulbs; i++) {
      const t = i / bulbs, next = from.map((value, axis) => value + (to[axis] - value) * t - (axis === 1 ? sag * 4 * t * (1 - t) : 0));
      scope.rod(null, ink, last, next, .012);
      if (i < bulbs) scope.part(null, 'ball', '#ffdc9c', [next[0], next[1] - .07, next[2]], [.06, .075, .06], null, 'light');
      last = next;
    }
  }

  // ---- Street --------------------------------------------------------------------------------
  const sideRoad = [S + 2.2, S + 7.2];          // side street on the right, to the parking and the service yard
  const yard = { lane: [-17.8, -13.2], pad: [-13.1, -9.2] };
  flat(asphalt, -300, 300, 30.8, 38);
  flat(asphalt, sideRoad[0], sideRoad[1], -300, 30.8);
  for (const [x0, x1] of [[-300, sideRoad[0]], [sideRoad[1], 300]]) {
    flat(paving, x0, x1, 27.8, 30.6, .14);
    flat(kerb, x0, x1, 30.6, 30.8, .17);
    flat(paint, x0, x1, 31, 31.12, .07);
  }
  flat(paving, -300, 300, 38.2, 40.6, .14);
  flat(kerb, -300, 300, 38, 38.2, .17);
  flat(paint, -300, 300, 37.68, 37.8, .07);
  for (const x of sideRoad) flat(paving, x === sideRoad[0] ? x - 1.2 : x, x === sideRoad[0] ? x : x + 1.2, -300, 27.8, .14);
  const cross = site.walk;
  for (let x = -124; x < 124; x += 6.2) if (Math.abs(x + 1.3 - cross) > 4.6) flat(paint, x, x + 2.6, 34.34, 34.46, .07);
  for (let z = -72; z < 24; z += 6.2) flat(paint, S + 4.64, S + 4.76, z, z + 2.6, .07);
  for (let i = 0; i < 8; i++) flat(paint, cross - 1.7, cross + 1.7, 31.3 + i * .82, 31.8 + i * .82, .075);
  flat(paint, cross - 3.3, cross - 2.95, 31, 34.3, .07);
  flat(paint, cross + 2.95, cross + 3.3, 34.5, 37.8, .07);
  for (const z of [30.05, 38.3]) flat('#d9b65a', cross - 1.7, cross + 1.7, z, z + .45, .15);
  // Driveways of the gate cross the sidewalk.
  for (const x of [site.entry, site.exit]) flat('#4a4e52', x - site.laneWidth / 2, x + site.laneWidth / 2, 27.8, 30.8, .15);

  function lamp(x, z, way) {
    part(null, 'drum', graphite, [x, G + .2, z], [.36, .14, .36], null, 'hardware');
    rod(null, graphite, [x, G + .2, z], [x, G + 5.3, z], .065, 'hardware');
    rod(null, graphite, [x, G + 5.25, z], [x, G + 5.42, z + way * 1.5], .045, 'hardware');
    part(null, 'bevel', graphite, [x, G + 5.42, z + way * 1.75], [.36, .1, .9], null, 'hardware');
    part(null, 'box', '#ffeccb', [x, G + 5.36, z + way * 1.75], [.26, .03, .74], null, 'light');
    part(null, 'tube', cyan, [x, G + 2.3, z], [.15, .06, .15], null, 'light');
  }
  for (const x of [-94, -78, -62, -46, -30, -14.5, 14.5, 29, 47, 63, 79, 95]) lamp(x, 30.3, 1);
  for (const x of [-86, -70, -54, -38, -22, 22, 54, 70, 86]) lamp(x, 38.5, -1);

  // Bus shelter on the near sidewalk, left of the site.
  const stop = kit.in(kit.object(null, [-43, G + .14, 28.5], 0));
  for (const x of [-2.1, 2.1]) stop.rod(null, graphite, [x, 0, 0], [x, 2.45, 0], .05, 'hardware');
  stop.part(null, 'bevel', graphite, [0, 2.5, .5], [4.6, .1, 1.5], null, 'hardware');
  stop.part(null, 'box', '#cfe8f2', [0, 1.3, 0], [4.2, 2.1, .05], null, 'glass');
  stop.part(null, 'box', cyan, [0, 2.43, 1.2], [4.4, .04, .05], null, 'light');
  stop.part(null, 'bevel', oak[1], [0, .52, .35], [3.2, .07, .42], null, 'wood');
  for (const x of [-1.3, 1.3]) stop.part(null, 'bevel', graphite, [x, .26, .35], [.07, .5, .36], null, 'hardware');
  kit.person({ at: [-42.2, G + .14, 29.6], yaw: .3, pose: 'phone', seed: 'bus-1' });
  kit.person({ at: [-44, G + .14, 28.95], yaw: 0, pose: 'sit', seat: .56, seed: 'bus-2' });
  kit.person({ at: [-20, G + .14, 29.2], yaw: Math.PI / 2, pose: 'walk', seed: 'walk-1', path: [[-20, 29.2], [-9, 29.2], [-9, 28.6], [-20, 28.6]] });
  kit.person({ at: [18, G + .14, 28.6], yaw: -Math.PI / 2, pose: 'walk', seed: 'walk-2', path: [[18, 28.6], [11, 28.6], [11, 29.4], [26, 29.4], [26, 28.6]] });

  // Across the street: a small park, kept low.
  for (const side of [-1, 1]) {
    hedge(kit, side * 6, 41.4, side * 60, 41.4, .7);
    for (const x of [14, 34]) bed(side * x - 1.9, side * x + 1.9, 44, 47.8, side < 0 ? blooms.violet : blooms.pink, true);
    bench(side * 24, 43.2, Math.PI);
  }

  // ---- Paving around the building ------------------------------------------------------------
  const stone = '#dcd6cc';
  for (const side of [-1, 1]) {
    const inner = side * pavilion.half, outer = side * (R + (side > 0 ? 2 : 1.5));
    flat(stone, Math.min(inner, outer), Math.max(inner, outer), 7, 9.6, .1, 'stone');
    flat(stone, Math.min(side * R, side * (R + 1.5)), Math.max(side * R, side * (R + 1.5)), -9.2, 7, .1, 'stone');
    flat(brass, Math.min(inner, outer), Math.max(inner, outer), 9.6, 9.68, .105, 'hardware');
    for (let x = 6; x < R + 1; x += 2.1) flat('#bcb5a8', side * x - .015, side * x + .015, 7, 9.6, .104, 'ground', fine.part);
    for (const x of [6.5, 11, 15.5, 20]) bollard(side * x, 9.35);
  }
  flat('#c4bfb5', -R - 1.5, R + 1.5, -9.2, -7, .1);

  // ---- Edge of the site: low stone wall with a hedge; tall and green along the back -----------
  const gateway = yard.lane;
  const wall = (scope, x0, z0, x1, z1, tall) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    scope.part(null, 'bevel', '#d2cbbd', [(x0 + x1) / 2, G + .24, (z0 + z1) / 2], [alongX ? x1 - x0 : .5, .48, alongX ? .5 : z1 - z0], null, 'stone');
    // The hedge stands just inside the wall.
    const dx = alongX ? 0 : -Math.sign(x0) * .52, dz = alongX ? -Math.sign(z0) * .52 : 0;
    hedge(scope, x0 + dx, z0 + dz, x1 + dx, z1 + dz, tall, .62);
  };
  wall(kit, -S, site.rear, -S, site.gate, 1.12);
  wall(kit, S, gateway[1] + .2, S, site.gate, 1.12);
  wall(high, -S, site.rear, S, site.rear, 2.5);
  wall(high, S, site.rear, S, gateway[0] - .2, 2.5);
  for (const side of [-1, 1]) hedge(kit, side * 12.6, 26.95, side * S, 26.95, .72, .7);

  // ---- Parking on the right: one aisle, ten stalls, chargers at the four front stalls ----------
  const aisle = R + 2, stallX = R + 6.2, head = R + 11.2, pitch = 2.7, firstStall = -11.6;
  flat(asphalt, aisle, head, yard.lane[1], 16);
  flat(kerb, aisle - .12, head + .12, 16, 16.2, .17);
  hedge(kit, aisle - .26, -9, aisle - .26, 6.5, .8, .5);
  hedge(kit, aisle, 16.75, S - .4, 16.75, .8, .6);
  const parked = [['suv', 3, 0], ['sedan', 1, 1], null, ['sedan', 0, 1], ['suv', 4, 0], ['sedan', 6, 1], ['sedan', 5, 0], ['coupe', 2, 1], ['coupe', 7, 0], ['coupe', 3, 1]];
  for (let i = 0; i <= 10; i++) flat(paint, stallX + .1, head - .15, firstStall + i * pitch - .06, firstStall + i * pitch + .06, .07);
  flat(paint, stallX + .04, stallX + .16, firstStall, firstStall + 10 * pitch, .07);
  parked.forEach((spot, i) => {
    const z = firstStall + (i + .5) * pitch, charging = i >= 6;
    part(null, 'bevel', '#c9c4b8', [head - .5, G + .11, z], [.2, .13, 1.7]);
    if (charging) {
      flat('#2c6f73', stallX + .3, head - .9, z - pitch / 2 + .16, z + pitch / 2 - .16, .062);
      flat('#7fe3d6', stallX + .9, stallX + 2.5, z - .07, z + .07, .07);
      part(null, 'bevel', graphite, [head + .2, G + .62, z + .85], [.3, 1.14, .24], null, 'hardware');
      part(null, 'box', cyan, [head + .04, G + 1.02, z + .85], [.03, .16, .16], null, 'light');
      part(null, 'box', '#7fe3d6', [head + .2, G + 1.2, z + .85], [.32, .03, .26], null, 'light');
      if (spot) rod(null, ink, [head + .1, G + .8, z + .8], [head - 1, G + .75, z + .99], .025);
    }
    if (spot) car(kit, stallX + 2.45, z, spot[2] ? 0 : Math.PI, bodies[spot[1]], spot[0]);
  });
  kit.block((stallX + head) / 2, 2, head - stallX, 27);
  const totem = kit.in(kit.object(null, [aisle + .5, G, 17.6], -.5));
  totem.part(null, 'bevel', graphite, [0, .62, 0], [1.7, 1.12, .16], null, 'hardware');
  totem.part(null, 'box', cyan, [0, 1.2, 0], [1.7, .04, .17], null, 'light');
  totem.decal(null, { ...sign('parking', 'PARKING', 'EV charging', cyan), at: [0, .66, .085], scale: [1.56, .78] });

  // ---- Café terrace on the left ----------------------------------------------------------------
  const deck = [-R - 9, -R - 1.5];
  flat('#6f4f38', deck[0], deck[1], -1, 9, .07, 'wood');
  for (let i = 0; i < 20; i++) flat(oak[(i * 3) % 5], deck[0] + .04, deck[1] - .04, -1 + i * .5 + .015, -1 + (i + 1) * .5 - .015, -G, 'wood');
  flat(graphite, deck[0] - .06, deck[1], 9, 9.08, -G + .01, 'hardware');
  const onDeck = kit.in(kit.object(null, [deck[0], 0, -1], 0)), deckHigh = high.in(onDeck.root);
  const tables = [[2, 1.7, 1], [5.6, 2, 0], [3.8, 4.7, 1], [1.9, 7.5, 0], [5.6, 7.3, 1]];
  const canopy = [violet, cyan, pink];
  tables.forEach(([x, z, shade], index) => {
    roundTable(onDeck, x, z, .52, .92, index % 2 ? '#e8dfcf' : oak[1]);
    for (let seat = 0; seat < 3; seat++) {
      const angle = seat * 2.094 + index * .7;
      chair(onDeck, x + Math.sin(angle) * .95, z + Math.cos(angle) * .95, angle + Math.PI, index % 2 ? '#3f6f6a' : '#b9684a');
    }
    onDeck.block(x, z, 2.2, 2.2);
    if (!shade) return;
    deckHigh.part(null, 'tube', '#d9d3c6', [x, 1.5, z], [.07, 3, .07], null, 'hardware');
    deckHigh.part(null, 'cone', cream, [x, 2.78, z], [3, .56, 3], null, 'fabric');
    deckHigh.part(null, 'drum', '#e4d9c2', [x, 2.49, z], [3, .05, 3], null, 'fabric');
    deckHigh.part(null, 'cone', canopy[index % 3], [x, 3.02, z], [.5, .16, .5]);
  });
  const guest = (table, seat, pose, seed) => {
    const [x, z] = tables[table], angle = seat * 2.094 + table * .7;
    onDeck.person({ at: [x + Math.sin(angle) * .95, 0, z + Math.cos(angle) * .95], yaw: angle + Math.PI, pose, seat: .66, seed });
    mug(onDeck, x + Math.sin(angle) * .28, .95, z + Math.cos(angle) * .28, seat ? cream : '#e7d7c9', .9);
  };
  guest(0, 0, 'sit-drink', 'deck-1');
  guest(0, 1, 'sit-talk', 'deck-2');
  guest(2, 0, 'sit-talk', 'deck-3');
  guest(2, 2, 'sit-drink', 'deck-4');
  guest(4, 1, 'sit-type', 'deck-5');
  // Coffee cart beside the building, with a waiter.
  onDeck.part(null, 'bevel', walnut, [6.8, .52, 4.6], [.8, 1.04, 2], null, 'wood');
  onDeck.part(null, 'bevel', '#ece8e1', [6.8, 1.07, 4.6], [.9, .06, 2.1], null, 'stone');
  onDeck.part(null, 'bevel', '#c9ccd1', [6.85, 1.3, 4.1], [.5, .4, .7], null, 'metal');
  onDeck.part(null, 'box', brass, [6.39, .9, 4.6], [.02, .05, 1.9], null, 'hardware');
  for (let i = 0; i < 4; i++) onDeck.fine.part(null, 'taper', cream, [6.7, 1.16, 4.75 + i * .17], [.11, .12, .11]);
  onDeck.person({ at: [5.9, 0, 4.9], yaw: -Math.PI / 2, pose: 'serve', seed: 'deck-waiter', top: '#2c3340' });
  onDeck.block(6.8, 4.6, .9, 2.1);
  planter(onDeck, .32, 2.4, .5, 4.2, .5, graphite);
  planter(onDeck, .32, 7.6, .5, 4.2, .5, graphite);
  planter(onDeck, 2, 9.7, 3.2, .5, .5, graphite);
  planter(onDeck, 6.2, 9.7, 2, .5, .5, graphite);
  onDeck.part(null, 'bevel', graphite, [2, .72, 10.02], [1.62, .86, .07], null, 'hardware');
  onDeck.decal(null, { ...sign('cafe', 'NEXORA CAFÉ', 'Terrace', pink), at: [2, .72, 10.06], scale: [1.5, .75] });
  // String lights between six posts.
  const posts = [[.3, -.3], [7.2, -.3], [.3, 4.9], [7.2, 4.9], [.3, 8.6], [7.2, 8.6]].map(([x, z]) => [x, 3.05, z]);
  for (const [x, , z] of posts) {
    deckHigh.rod(null, graphite, [x, 0, z], [x, 3.1, z], .045, 'hardware');
    deckHigh.part(null, 'ball', brass, [x, 3.13, z], [.07, .07, .07], null, 'hardware');
  }
  for (const [a, b] of [[0, 1], [0, 3], [1, 2], [2, 3], [2, 5], [3, 4], [4, 5]]) festoon(deckHigh, posts[a], posts[b], .42, a + b === 3 ? 9 : 7);
  // Cypress row behind the deck.
  for (let i = 0; i < 5; i++) tree(high, -S + 1.25, -1.2 + i * 2.2, 4.6 + rand() * .9, 'cypress');

  // ---- Gardens in front, left: a round seat garden and bike stands ----------------------------
  const plaza = [-R - 1.4, 18.3];
  flat(stone, plaza[0] - .8, plaza[0] + .8, 9.6, plaza[1] - 3.2, .08, 'stone');
  part(null, 'drum', stone, [plaza[0], G + .04, plaza[1]], [7.4, .08, 7.4], null, 'stone');
  part(null, 'ring', brass, [plaza[0], G + .085, plaza[1]], [3.45, 3.45, .4], [Math.PI / 2, 0, 0], 'hardware');
  bed(plaza[0] - 1.5, plaza[0] + 1.5, plaza[1] - 1.5, plaza[1] + 1.5, blooms.violet, true);
  topiary(plaza[0], plaza[1], .5);
  for (const angle of [-1.2, 0, 1.2]) bench(plaza[0] + Math.sin(angle) * 2.85, plaza[1] + Math.cos(angle) * 2.85, angle + Math.PI);
  for (let i = 0; i < 9; i++) {
    const a = -2.7 + i * .6, at = angle => [plaza[0] + Math.sin(angle) * 4.35, plaza[1] + Math.cos(angle) * 4.35];
    hedge(kit, ...at(a + .02), ...at(a + .58), .66, .55);
  }
  for (const angle of [-2.75, 2.75, -.3, .3]) bollard(plaza[0] + Math.sin(angle) * 3.9, plaza[1] + Math.cos(angle) * 3.9, angle > 0 ? '#d9c8ff' : '#ffe2ae');
  kit.person({ at: [plaza[0] + Math.sin(1.2) * 2.85, G, plaza[1] + Math.cos(1.2) * 2.85], yaw: 1.2 + Math.PI, pose: 'sit', seat: .52, seed: 'garden-1' });
  kit.person({ at: [plaza[0] - 1, G, plaza[1] - 2.3], yaw: 2.6, pose: 'phone', seed: 'garden-2' });
  bed(-S + 1.4, plaza[0] - 1.6, 10.4, 12, blooms.pink);
  bed(-S + 1.4, -S + 3, 13.4, 24.6, blooms.white);
  bed(-17.8, -12.8, 20.3, 25.3, blooms.sun, true);
  for (const [x, z] of [[-13.6, 17.6], [-15, 15.9], [-28.6, 14.4], [-29.4, 24], [-27.2, 25], [-17.6, 24.9]]) topiary(x, z, .4 + rand() * .12);
  // Bike stands beside the walk.
  const rack = [-R + 1.4, 10.3];
  flat(paving, rack[0] - .6, rack[0] + 6.2, rack[1] - .5, rack[1] + 1.9, .07);
  for (let i = 0; i < 5; i++) {
    const x = rack[0] + i * 1.4;
    for (const [a, b] of [[[x, 0, 0], [x, .78, 0]], [[x, .78, 0], [x, .78, .8]], [[x, .78, .8], [x, 0, .8]]]) {
      rod(null, '#a9b0b6', [a[0], G + a[1], rack[1] + a[2]], [b[0], G + b[1], rack[1] + b[2]], .028, 'metal');
    }
    if (i % 2 && i < 4) continue;
    const bike = kit.in(kit.object(null, [x + .28, G + .07, rack[1] + .5], Math.PI / 2 + (i - 2) * .05)), tint = [pink, '#3f6f8f', cyan, cream, violet][i];
    for (const wx of [-.54, .54]) bike.part(null, 'loop', '#1e2224', [wx, .33, 0], [.31, .31, .31], null, 'hardware');
    const seat = [-.2, .92, 0], crank = [-.02, .36, 0], neck = [.36, .85, 0];
    for (const [a, b] of [[[-.54, .33, 0], seat], [[-.54, .33, 0], crank], [crank, seat], [crank, neck], [seat, neck], [[.54, .33, 0], [.4, .98, 0]]]) bike.rod(null, tint, a, b, .022);
    bike.rod(null, ink, [.4, .98, -.25], [.4, .98, .25], .017, 'hardware');
    bike.part(null, 'bevel', ink, [-.2, .96, 0], [.26, .05, .12]);
  }

  // ---- Gardens in front, right: flower stripes, clipped balls and benches ----------------------
  [[10.6, blooms.violet], [13.1, blooms.white], [15.6, blooms.pink]].forEach(([z, tints], i) => bed(13 + i * .9, R + .6 - i * .6, z, z + 1.15, tints));
  for (let row = 0; row < 3; row++) for (let column = 0; column < 4; column++) topiary(15.4 + column * 2.2, 19.4 + row * 2.3, .46);
  for (const z of [19.2, 23.4]) bench(13.3, z, -Math.PI / 2);
  bed(R + 4.3, R + 8.9, 19.1, 23.7, blooms.sun, true);
  for (let i = 0; i < 8; i++) topiary(R + 6.6 + Math.sin(i * .785) * 3.3, 21.4 + Math.cos(i * .785) * 3.3, .36);
  for (const x of [15, 19.4]) bollard(x, 17.6);

  // ---- Service yard behind the building --------------------------------------------------------
  flat(asphalt, -R + 2, S + 2.2, yard.lane[0], yard.lane[1]);
  flat('#b9b4aa', -R + 2, R - 1, yard.pad[0], yard.pad[1], .07);
  flat('#e3bd3f', -R + 2, R - 1, yard.pad[0] - .1, yard.pad[0], .072);
  for (let i = 0; i < 4; i++) {
    // Chillers with two fans each, behind a slatted screen.
    const x = -R + 4.6 + i * 3.8, unit = high.in(kit.object(null, [x, G + .07, -11.1], 0));
    unit.part(null, 'bevel', '#c5cacd', [0, 1.1, 0], [3.2, 1.9, 1.9], null, 'hardware');
    unit.part(null, 'box', '#5b6369', [0, .09, 0], [3, .18, 1.7], null, 'hardware');
    unit.part(null, 'box', '#8a949b', [0, 1.15, -.96], [2.8, 1.3, .03], null, 'hardware');
    for (const fan of [-.78, .78]) {
      unit.part(null, 'drum', '#30363b', [fan, 2.09, 0], [1.3, .1, 1.3], null, 'hardware');
      unit.part(null, 'drum', '#161a1d', [fan, 2.15, 0], [1.1, .02, 1.1]);
      unit.fine.part(null, 'box', '#8a949b', [fan, 2.17, 0], [1.05, .02, .09], [0, i + fan, 0], 'hardware');
      unit.fine.part(null, 'box', '#8a949b', [fan, 2.17, 0], [.09, .02, 1.05], [0, i + fan, 0], 'hardware');
    }
    for (let slat = 0; slat < 5; slat++) unit.fine.part(null, 'box', '#757f86', [0, .62 + slat * .24, .955], [2.8, .05, .03], null, 'hardware');
    unit.part(null, 'box', cyan, [1.3, 1.72, .96], [.22, .06, .02], null, 'light');
    high.rod(null, '#9aa3ad', [x, G + 2.3, -10.2], [x, G + 2.3, -7.1], .09, 'metal');
    high.rod(null, '#9aa3ad', [x, G + 2, -10.2], [x, G + 2.32, -10.2], .09, 'metal');
  }
  high.rod(null, '#9aa3ad', [-R + 4.6, G + 2.3, -9.7], [-R + 16, G + 2.3, -9.7], .11, 'metal');
  for (let i = 0; i <= 4; i++) high.part(null, 'bevel', graphite, [-R + 2.3 + i * 3.95, G + 1.3, -13.25], [.12, 2.6, .12], null, 'hardware');
  for (let i = 0; i < 6; i++) high.part(null, 'box', i % 2 ? '#8f6a4d' : '#9c7556', [-R + 10.2, G + .5 + i * .4, -13.25], [15.8, .26, .05], null, 'wood');
  high.decal(null, { ...sign('yard', 'SERVICE YARD', 'Staff only', '#facc15'), at: [-R + 10.2, G + 1.5, -13.29], scale: [2.6, 1.3], rotation: [0, Math.PI, 0] });
  kit.block(-R + 10.3, -11.1, 16, 2.4);
  // Switch cabinets and bins.
  for (const x of [-2.4, -.9]) {
    part(null, 'bevel', '#6d7b74', [x, G + .95, -9.9], [1.3, 1.75, .7], null, 'hardware');
    fine.part(null, 'box', '#facc15', [x, G + 1.35, -10.26], [.28, .24, .02]);
    fine.part(null, 'box', '#4a554f', [x, G + .95, -10.26], [.03, 1.5, .02]);
  }
  for (let i = 0; i < 3; i++) {
    const x = 1 + i * 1.15, tint = ['#3d6b4f', '#40566e', '#5d5d62'][i];
    part(null, 'bevel', tint, [x, G + .62, -10], [.95, 1.1, 1], null, 'solid');
    part(null, 'bevel', tint, [x, G + 1.2, -10], [1.02, .09, 1.08], [.05, 0, 0]);
  }
  kit.block(.3, -10, 6.4, 1.3);
  // Standby generator with an exhaust stack, and its fuel tank.
  const power = high.in(kit.object(null, [8, G + .07, -11.1], 0));
  power.part(null, 'bevel', '#39434f', [0, 1.25, 0], [5.2, 2.3, 2.1], null, 'hardware');
  power.part(null, 'box', '#59626c', [0, .08, 0], [5.4, .16, 2.3], null, 'hardware');
  power.part(null, 'box', '#232a32', [-1.3, 1.3, -1.06], [1.9, 1.5, .03], null, 'hardware');
  power.part(null, 'box', '#232a32', [1.75, 1.25, -1.06], [1, 1.9, .03], null, 'hardware');
  power.part(null, 'box', '#facc15', [0, .32, -1.06], [5.2, .12, .03]);
  power.part(null, 'box', violet, [0, 2.22, -1.06], [5.2, .05, .03], null, 'light');
  power.rod(null, '#8a949b', [-1.9, 2.3, .4], [-1.9, 3.5, .4], .13, 'metal');
  power.part(null, 'tube', '#30363b', [-1.9, 3.55, .4], [.34, .12, .34], null, 'hardware');
  for (let slat = 0; slat < 6; slat++) power.fine.part(null, 'box', '#4b5661', [-1.3, .72 + slat * .23, -1.08], [1.8, .05, .03], null, 'hardware');
  power.part(null, 'drum', '#d5d2c8', [4.1, .95, 0], [1.3, 2.3, 1.3], [Math.PI / 2, 0, 0], 'hardware');
  for (const z of [-.7, .7]) power.part(null, 'bevel', '#59626c', [4.1, .2, z], [1.1, .4, .2], null, 'hardware');
  for (const x of [5.2, 8, 10.8, 12.6]) {
    part(null, 'tube', '#e3bd3f', [x, G + .5, -12.95], [.18, .9, .18]);
    part(null, 'tube', ink, [x, G + .72, -12.95], [.19, .12, .19]);
  }
  kit.block(9, -11.1, 8.4, 2.5);
  // Loading bay with a delivery van and pallets.
  flat('#e3bd3f', 14.2, 14.32, yard.pad[0], yard.pad[1], .075);
    car(high, 17.3, -11.9, Math.PI, '#eeeae2', 'van');
  for (const [x, z, tall] of [[15.2, -9.85, 3], [16.6, -9.85, 2]]) {
    part(null, 'box', oak[4], [x, G + .15, z], [1, .14, 1.1], null, 'wood');
    for (let i = 0; i < tall; i++) part(null, 'bevel', i % 2 ? '#c8a273' : '#b98f5f', [x + (i % 2) * .05, G + .43 + i * .42, z], [.85, .4, .9]);
  }
  kit.block(17.2, -11.2, 5.8, 3.4);
  // Gate arm at the side street.
  part(null, 'bevel', graphite, [S + .4, G + .6, gateway[1] - .3], [.36, 1.1, .36], null, 'hardware');
  rod(null, '#f3efe6', [S + .4, G + 1.02, gateway[1] - .4], [S + .4, G + 1.02, gateway[0] + .3], .05);
  for (let i = 0; i < 4; i++) part(null, 'tube', '#e0483e', [S + .4, G + 1.02, gateway[1] - 1 - i * .95], [.115, .4, .115], [Math.PI / 2, 0, 0], 'light');
  part(null, 'box', '#ff5a4d', [S + .4, G + 1.19, gateway[1] - .3], [.2, .06, .2], null, 'light');

  // ---- Trees: tall ones only behind the building and far out at the sides ---------------------
  const kinds = ['broad', 'broad', 'conifer', 'broad', 'broad', 'conifer'];
  for (let x = -46; x <= 46; x += 6.1) tree(high, x + (rand() - .5) * 2, -22.6 - rand() * 1.6, 7.2 + rand() * 2.6, pick(kinds));
  for (let x = -62; x <= 62; x += 6.6) tree(high, x + (rand() - .5) * 2.4, -28.5 - rand() * 3, 8.6 + rand() * 3.4, pick(kinds));
  for (let z = -16; z <= 24; z += 6.4) {
    tree(high, -S - 4.2 - rand() * 1.6, z + rand() * 2, 6.4 + rand() * 2.6, pick(kinds));
    tree(high, S + 11 + rand() * 1.6, z + rand() * 2, 6.4 + rand() * 2.6, pick(kinds));
  }
  for (let z = -13; z <= 20; z += 7.2) {
    tree(high, -S - 11 - rand() * 2, z + rand() * 2, 8 + rand() * 3, pick(kinds));
    tree(high, S + 18 + rand() * 2, z + rand() * 2, 8 + rand() * 3, pick(kinds));
  }
  for (const [x, z, tall] of [[-S + 3.6, -13.4, 6.6], [-S + 7.6, -16.2, 5.6], [-S + 2.6, -7.2, 5.8]]) tree(high, x, z, tall);
  // Far groves, outside the path of the camera: one stem and one or two crowns each.
  for (let i = 0; i < 96; i++) {
    const angle = rand() * Math.PI * 2, distance = 104 + rand() * 62, x = Math.sin(angle) * distance, z = Math.cos(angle) * distance;
    const tall = 7 + rand() * 6, pine = rand() > .7;
    part(null, 'tube', bark, [x, G + tall * .2, z], [.5, tall * .4, .5]);
    part(null, pine ? 'cone' : 'ball', pine ? conifer[i % 3] : leaves[i % 4], [x, G + tall * (pine ? .58 : .66), z], pine ? [tall * .5, tall * .85, tall * .5] : [tall * .36, tall * .34, tall * .36]);
    if (!pine) part(null, 'ball', leaves[(i + 2) % 5], [x + tall * .2, G + tall * .52, z + tall * .12], [tall * .25, tall * .22, tall * .25]);
  }
  // Park trees along the street, clear of the front view.
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) tree(kit, side * (52 + i * 9 + rand() * 3), 43.5 + (i % 2) * 5 + rand() * 2, 6 + rand() * 3, pick(kinds));

  // ---- Slow traffic. Cars keep left: the near lane runs toward +x. ------------------------------
  const traffic = [[32.6, 1, 4.6, -31, 0, 'sedan'], [32.6, 1, 4.6, 64, 2, 'suv'], [36.2, -1, 5.4, -27, 5, 'coupe'], [36.2, -1, 5.4, -118, 3, 'sedan']]
    .map(([z, way, speed, start, tint, kind]) => ({ body: car(kit, start, z, way > 0 ? 0 : Math.PI, bodies[tint], kind, true), way, speed, start }));
  kit.animate(time => {
    for (const item of traffic) item.body.position.x = item.way * ((item.start + time * item.speed + 150) % 300 - 150);
    dome.rotation.y = time * .0015;
  });

  return { dispose() { for (const item of [dome, city, lawn]) { item.geometry.dispose(); item.material.map.dispose(); item.material.dispose(); } } };
}
