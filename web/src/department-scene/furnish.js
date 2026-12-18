import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { variation } from './plan.js';
import { grounds } from './grounds.js';
import { planningTexture, screenTexture, shadowTexture, skylineTexture, timberTexture, weaveTexture } from './textures.js';

const warmWhite = '#efe6d1';
const graphite = '#283730';
const darkMetal = '#172521';
const walnut = '#925936';
const brass = '#cfa468';
const oak = ['#d4a473', '#deaf7e', '#d7a271', '#d9a977', '#c99465'];
const boards = ['#c38d5d', '#c99966', '#cc9d6d', '#cd9863', '#d0a273', '#c89465', '#c09265'];
const skinTones = ['#f1c5a5', '#ba8257', '#8e5c43', '#cda17d', '#d8956a', '#694637', '#ecd0b6'];
const hairTones = ['#272725', '#40322b', '#271f20', '#825233', '#403535', '#282c30', '#ddd4c8'];
const jackets = ['#557cad', '#c96951', '#74966b', '#a6654d', '#6c6c9c', '#418674', '#c48e53', '#a5779b', '#4f8494', '#c0a482', '#afb9ad'];
const up = new THREE.Vector3(0, 1, 0);

const geometry = {
  box: () => new THREE.BoxGeometry(),
  bevel: () => new RoundedBoxGeometry(1, 1, 1, 1, .065),
  plane: () => new THREE.PlaneGeometry(),
  ball: () => new THREE.SphereGeometry(1, 14, 10),
  tube: () => new THREE.CylinderGeometry(.5, .5, 1, 10),
  taper: () => new THREE.CylinderGeometry(.49, .35, 1, 12),
  loop: () => new THREE.TorusGeometry(1, .11, 4, 16),
  cone: () => new THREE.ConeGeometry(.5, 1, 14),
};

function batches(scene) {
  const entries = new Map();
  const materials = new Map();
  const textures = new Map();
  const perimeter = [];
  const fades = [];
  const transform = new THREE.Object3D();
  const world = new THREE.Matrix4();
  const color = new THREE.Color();
  const animatedBatches = [];

  function texture(key, create) {
    if (!textures.has(key)) textures.set(key, create());
    return textures.get(key);
  }

  function material(mode) {
    if (materials.has(mode)) return materials.get(mode);
    const timber = mode === 'wood' || mode === 'parquet';
    let result;
    if (mode === 'window') result = new THREE.MeshBasicMaterial({
      map: texture('skyline', skylineTexture), toneMapped: false, transparent: true,
    });
    else if (mode === 'contact') result = new THREE.MeshBasicMaterial({
      map: texture('contact', shadowTexture), transparent: true, depthWrite: false,
    });
    else if (mode.startsWith('screen')) result = new THREE.MeshBasicMaterial({
      map: texture(mode, () => screenTexture(Number(mode.at(-1)))), toneMapped: false,
    });
    else if (mode === 'light') result = new THREE.MeshBasicMaterial({ toneMapped: false });
    else if (mode.startsWith('fade-')) result = new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0, transparent: true });
    else result = new THREE.MeshStandardMaterial({
      map: timber ? texture('timber', timberTexture) :
        mode === 'carpet' ? texture('cloth', weaveTexture) :
        mode === 'perimeterboard' ? texture('planning', planningTexture) : null,
      roughness: timber ? .67 : mode === 'carpet' ? .96 : mode === 'hardware' ? .37 : .78,
      metalness: mode === 'hardware' ? .42 : 0,
      transparent: mode.startsWith('perimeter'),
    });
    materials.set(mode, result);
    return result;
  }

  function part(parent, shape, tint, position, scale, rotation, mode = 'solid') {
    const dynamic = Boolean(parent?.userData.animated);
    const key = [shape, mode, dynamic].join('/');
    if (!entries.has(key)) entries.set(key, { shape, mode, dynamic, parts: [] });
    transform.position.fromArray(position);
    transform.scale.fromArray(scale);
    if (rotation?.isQuaternion) transform.quaternion.copy(rotation);
    else transform.rotation.fromArray(rotation ?? [0, 0, 0]);
    transform.updateMatrix();
    entries.get(key).parts.push({ parent, local: transform.matrix.clone(), tint });
  }

  function rod(parent, tint, from, to, radius, mode) {
    const start = new THREE.Vector3(...from);
    const delta = new THREE.Vector3(...to).sub(start);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, delta.clone().normalize());
    part(parent, 'tube', tint, start.addScaledVector(delta, .5).toArray(), [radius * 2, delta.length(), radius * 2], rotation, mode);
  }

  function upload(mesh, parts) {
    parts.forEach(({ parent, local }, i) => {
      mesh.setMatrixAt(i, parent ? world.multiplyMatrices(parent.matrixWorld, local) : local);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  function mount() {
    scene.updateMatrixWorld(true);
    for (const { shape, mode, dynamic, parts } of entries.values()) {
      const mesh = new THREE.InstancedMesh(geometry[shape](), material(mode), parts.length);
      mesh.castShadow = mode === 'solid' || mode === 'wood' || mode === 'hardware' || mode.startsWith('fade-');
      mesh.receiveShadow = !['light', 'window', 'contact'].includes(mode) && !mode.startsWith('screen');
      if (mode === 'window') mesh.renderOrder = 1;
      if (mode.startsWith('perimeter')) mesh.renderOrder = 2;
      if (mode === 'contact') mesh.renderOrder = 3;
      if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      upload(mesh, parts);
      parts.forEach(({ tint }, i) => mesh.setColorAt(i, color.set(tint)));
      mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      // The animated parts move only a few centimeters from their standing bounds.
      mesh.boundingSphere.radius += dynamic ? .5 : 0;
      scene.add(mesh);
      if (mode.startsWith('perimeter') || mode === 'window') perimeter.push(mesh);
      if (mode.startsWith('fade-')) fades.push({ side: mode.slice(5), mesh });
      if (dynamic) animatedBatches.push({ mesh, parts });
    }
  }

  return { root: scene, part, rod, mount, rearWall(opacity) {
    for (const mesh of perimeter) {
      mesh.material.opacity = opacity;
      mesh.material.depthWrite = opacity >= .98;
      mesh.visible = opacity > .01;
    }
  }, surroundings(direction) {
    // Grounds pieces on the camera's side of the building fade out of the way.
    for (const { side, mesh } of fades) {
      // rear: the roof and back wall follow the glazing; back: the tree line stays
      // until the camera is actually behind the building.
      const facing = side === 'rear' ? (direction.z + .08) / .40 :
        side === 'back' ? (direction.z + .22) / .25 :
        ((side === 'left' ? direction.x : -direction.x) + .42) / .30;
      const opacity = THREE.MathUtils.clamp(facing, 0, 1);
      mesh.material.opacity = opacity;
      mesh.material.depthWrite = opacity >= .98;
      mesh.visible = opacity > .01;
    }
  }, update() {
    for (const { mesh, parts } of animatedBatches) upload(mesh, parts);
  } };
}

function object(parent, position, yaw = 0, animated = false) {
  const group = new THREE.Group();
  group.position.fromArray(position);
  group.rotation.y = yaw;
  group.userData.animated = animated;
  parent.add(group);
  return group;
}

function sign(scene, room, x, z) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 108;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#293a3d';
  ctx.fillRect(0, 0, 640, 108);
  ctx.fillStyle = room.accent;
  ctx.fillRect(0, 0, 12, 108);
  ctx.fillStyle = '#fff4df';
  ctx.font = '600 53px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(room.name.toUpperCase(), 39, 53, 565);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const width = Math.min(room.width - .5, Math.max(1.65, room.name.length * .205));
  const label = new THREE.Mesh(new THREE.PlaneGeometry(width, .28), new THREE.MeshBasicMaterial({ map }));
  label.position.set(x, .038, z);
  label.rotation.x = -Math.PI / 2;
  scene.add(label);
}

function plant(batch, parent, x, z, scale, seed, y = 0) {
  const { part, rod } = batch;
  const position = (dx, dy, dz) => [x + dx * scale, y + dy * scale, z + dz * scale];
  const pot = ['#d1c09e', '#425d51', '#b46e58', '#8c9a7d'][seed % 4];
  part(parent, 'taper', pot, position(0, .226, 0), [.46 * scale, .44 * scale, .46 * scale]);
  part(parent, 'tube', '#48362a', position(0, .447, 0), [.396 * scale, .018 * scale, .396 * scale]);
  part(parent, 'loop', pot, position(0, .445, 0), [.209 * scale, .209 * scale, .18 * scale], [Math.PI / 2, 0, 0]);
  if (!y) part(parent, 'plane', 'white', position(0, .040 / scale, 0), [1.02 * scale, .94 * scale, 1], [-Math.PI / 2, 0, 0], 'contact');
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.39996 + seed;
    const reach = .19 + (i % 4) * .115;
    const height = .73 + ((i + seed) % 5) * .142;
    const tip = position(Math.sin(angle) * reach, height, Math.cos(angle) * reach);
    rod(parent, '#58734c', position(0, .43, 0), tip, .011 * scale);
    part(parent, 'ball', ['#355842', '#517451', '#719064', '#416d54'][i % 4], tip,
      [(.065 + i % 3 * .028) * scale, (.20 + i % 4 * .032) * scale, .026 * scale],
      [Math.cos(angle) * .58, angle, -Math.sin(angle) * .69]);
  }
}

function mug(batch, parent, x, y, z, color, size = 1) {
  const { part } = batch;
  part(parent, 'taper', color, [x, y + .065 * size, z], [.124 * size, .13 * size, .124 * size]);
  part(parent, 'tube', '#564136', [x, y + .133 * size, z], [.106 * size, .008, .106 * size]);
  part(parent, 'loop', color, [x, y + .067 * size, z + .057 * size], [.039 * size, .045 * size, .031 * size], [0, Math.PI / 2, 0]);
}

function lounge(batch, x, z, accent) {
  const { part } = batch;
  const fabric = '#39735f';
  part(null, 'bevel', '#8f9281', [x, .015, z], [2.85, .035, 2.16], null, 'carpet');
  part(null, 'plane', 'white', [x, .042, z - .46], [2.65, 1.51, 1], [-Math.PI / 2, 0, 0], 'contact');
  const sofaZ = z - .48;
  part(null, 'bevel', walnut, [x, .19, sofaZ], [2.36, .17, .78], null, 'wood');
  part(null, 'bevel', fabric, [x, .39, sofaZ], [2.38, .30, .83]);
  part(null, 'bevel', fabric, [x, .66, sofaZ - .37], [2.39, .57, .25], [-.09, 0, 0]);
  for (const side of [-1, 1]) {
    part(null, 'bevel', fabric, [x + side * 1.09, .59, sofaZ], [.23, .28, .78]);
    part(null, 'bevel', '#549080', [x + side * .48, .535, sofaZ + .035], [.90, .12, .66]);
    part(null, 'bevel', side === -1 ? accent : '#e1b075', [x + side * .73, .71, sofaZ - .24], [.39, .35, .16], [-.25, 0, side * .18]);
  }
  plant(batch, null, x - 1.40, sofaZ + .13, .79, 4);
  plant(batch, null, x + 1.40, sofaZ + .13, .89, 6);
  const tableZ = z + .57;
  part(null, 'tube', graphite, [x, .192, tableZ], [.34, .31, .34]);
  part(null, 'tube', oak[1], [x, .36, tableZ], [.72, .076, .72], null, 'wood');
  part(null, 'bevel', '#be7453', [x - .10, .417, tableZ], [.27, .026, .20], [0, .33, 0]);
  part(null, 'box', warmWhite, [x - .10, .432, tableZ], [.229, .011, .165], [0, .33, 0]);
  mug(batch, null, x + .22, .401, tableZ + .04, '#d3bb96', .72);
}

function library(batch, x, z, yaw) {
  const { part } = batch;
  const frame = object(batch.root, [x, 0, z], yaw);
  part(frame, 'bevel', walnut, [0, .85, -.19], [1.84, 1.69, .11], null, 'wood');
  for (const side of [-1, 1]) part(frame, 'bevel', oak[0], [side * .88, .84, 0], [.08, 1.68, .44], null, 'wood');
  for (let shelf = 0; shelf <= 4; shelf++) {
    part(frame, 'bevel', oak[0], [0, .055 + shelf * .401, 0], [1.82, .066, .44], null, 'wood');
    if (shelf === 4) break;
    for (let book = 0; book < 10; book++) {
      const height = .18 + ((book * 11 + shelf * 7) % 9) * .017;
      const bx = -.74 + book * .157;
      const base = .095 + shelf * .401;
      part(frame, 'box', [warmWhite, '#7f5447', '#416e5c', '#3b4c49', '#c6845a', '#8b9b91'][(book + shelf * 3) % 6],
        [bx, base + height * .5, -.013], [.113, height, .29], [0, 0, book === 9 ? -.13 : 0]);
      part(frame, 'box', '#d4c0a1', [bx, base + height * .78, .134], [.091, .018, .009]);
    }
  }
  plant(batch, frame, .55, .03, .44, 2, 1.683);
}

function coffeeBar(batch, x, z) {
  const { part, rod } = batch;
  part(null, 'bevel', '#2f4a40', [x, .52, z], [2.12, .99, .76]);
  part(null, 'bevel', warmWhite, [x, 1.046, z + .012], [2.20, .11, .83]);
  for (const dx of [-.70, 0, .70]) {
    part(null, 'bevel', '#436052', [x + dx, .53, z + .382], [.646, .80, .045]);
    part(null, 'bevel', brass, [x + dx, .79, z + .43], [.22, .023, .046], null, 'hardware');
  }
  part(null, 'bevel', '#77817d', [x -.36, 1.31, z - .073], [.65, .43, .53], null, 'hardware');
  part(null, 'bevel', darkMetal, [x -.36, 1.316, z + .208], [.57, .34, .032]);
  part(null, 'bevel', '#9a9b8f', [x -.36, 1.16, z + .263], [.59, .038, .21], null, 'hardware');
  rod(null, '#b6b0a2', [x -.49, 1.44, z + .252], [x -.49, 1.32, z + .26], .013, 'hardware');
  part(null, 'box', '#dc864f', [x -.15, 1.40, z + .23], [.046, .041, .023], null, 'light');
  mug(batch, null, x -.46, 1.182, z + .29, warmWhite, .73);
  mug(batch, null, x + .55, 1.101, z + .12, '#c5a681');
  plant(batch, null, x + .80, z - .11, .48, 1, 1.102);
}

function furnishings(scene, batch, { rooms, width, depth }) {
  const { part } = batch;
  part(null, 'bevel', '#2d3832', [0, -.32, 0], [width + .12, .44, depth + .12], null, 'floor');
  part(null, 'bevel', '#ad8055', [0, -.138, 0], [width + .18, .048, depth + .18], null, 'floor');
  part(null, 'box', walnut, [0, -.071, 0], [width, .138, depth], null, 'floor');
  for (let z = -depth / 2 + .17, n = 0; z < depth / 2 - .12; z += .342, n++) {
    let x = -width / 2;
    let run = 1.10 + (n % 5) * .54;
    while (x < width / 2 - .04) {
      const length = Math.min(run, width / 2 - x);
      const shade = variation(n + '/' + x) % boards.length;
      part(null, 'box', boards[shade], [x + length / 2, .007, z], [length - .009, .018, .337], null, 'parquet');
      x += length;
      run = 1.68 + shade % 5 * .43;
    }
  }

  // Glazing is a real window assembly. It fades as the camera rotates behind the floor.
  const back = -depth / 2 + .115;
  const bays = Math.ceil((width - .68) / 2.27);
  const span = width - .58;
  const bay = span / bays;
  const glassSections = Math.ceil(bays / 4);
  for (let s = 0; s < glassSections; s++) {
    const firstBay = s * 4;
    const panes = Math.min(4, bays - firstBay);
    part(null, 'plane', 'white', [-span / 2 + bay * (firstBay + panes / 2), 2.11, back + .009],
      [bay * panes, 2.24, 1], null, 'window');
  }
  part(null, 'box', '#45514a', [0, .43, back], [span, .87, .15], null, 'perimeter');
  part(null, 'bevel', '#cb9b66', [0, .905, back + .082], [span + .08, .15, .40], null, 'perimeter');
  part(null, 'bevel', warmWhite, [0, 3.31, back], [width, .24, .25], null, 'perimeter');
  for (let i = 0; i <= bays; i++) {
    const x = -span / 2 + i * bay;
    part(null, 'box', darkMetal, [x, 2.102, back + .065], [.085, 2.29, .11], null, 'perimeter');
  }
  for (const y of [1.005, 2.41, 3.224]) {
    part(null, 'box', graphite, [0, y, back + .067], [span, .071, .12], null, 'perimeter');
  }
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - .19);
    part(null, 'bevel', warmWhite, [x, 1.72, back], [.35, 3.44, .29], null, 'perimeter');
    part(null, 'bevel', walnut, [x, 1.125, back + 1.0], [.16, 2.25, 1.88], null, 'perimeter');
    for (let i = 0; i < 13; i++) {
      part(null, 'box', i % 3 === 0 ? '#9f6745' : '#b98157',
        [x - side * .10, 1.13, back + .187 + i * .132], [.11, 2.19, .079], null, 'perimeter');
    }
  }
  part(null, 'bevel', walnut, [-span * .32, 2.17, back + .126], [2.46, 1.625, .09], null, 'perimeter');
  part(null, 'plane', 'white', [-span * .32, 2.17, back + .177], [2.35, 1.518, 1], null, 'perimeterboard');

  const roomOccupies = (x, z, w, d) => rooms.some(room =>
    Math.abs(room.x - x) < (room.width + w) * .5 + .15 &&
    Math.abs(room.z - z) < (room.depth + d) * .5 + .18);
  // Bend the interior around the same room plan on phones and large displays.
  for (const side of [-1, 1]) {
    const x = side * (width * .5 - 1.77);
    for (const z of [back + 2.93, -depth * .17, depth * .22, depth * .5 - 1.65]) {
      if (roomOccupies(x, z, 2.96, 2.66)) continue;
      if (side === -1) lounge(batch, x, z, '#db9153');
      else {
        library(batch, x + .38, z - .71, -.28);
        coffeeBar(batch, x - .42, z + .62);
      }
      break;
    }
  }
  plant(batch, null, -width / 2 + .57, depth / 2 - .69, 1.51, 2);
  plant(batch, null, width / 2 - .57, depth / 2 - .65, 1.43, 3);
  plant(batch, null, width / 2 - .62, back + .88, 1.33, 3);
  plant(batch, null, -width / 2 + .72, back + .74, 1.39, 4);
  for (const x of [-span * .23, span * .14, span * .31]) {
    if (!roomOccupies(x, back + .39, .52, .46)) plant(batch, null, x, back + .39, .57, 5, .98);
  }

  rooms.forEach((room, index) => {
    const { x, z, width, depth, accent, carpet } = room;
    const rear = z - depth / 2;
    const front = z + depth / 2;
    part(null, 'bevel', carpet, [x, .022, z], [width, .025, depth], null, 'carpet');
    part(null, 'box', accent, [x, .036, front - .065], [width, .026, .10], null, 'floor');
    part(null, 'box', accent, [x - width / 2 + .06, .035, z], [.08, .025, depth], null, 'floor');
    part(null, 'box', accent, [x + width / 2 - .06, .035, z], [.08, .025, depth], null, 'floor');
    const panel = Math.min(1.28, width * .3);
    for (const side of [-1, 1]) {
      const end = x + side * (width / 2 - panel / 2 - .04);
      part(null, 'bevel', '#6a4935', [end, .25, rear + .035], [panel, .47, .12], null, 'wood');
      for (let slat = 0; slat < 8; slat++) {
        part(null, 'box', oak[(slat + index) % oak.length], [end + (slat - 3.5) * panel / 8, .236, rear + .108],
          [panel * .075, .394, .043], null, 'wood');
      }
      part(null, 'bevel', oak[1], [end, .51, rear + .035], [panel + .025, .074, .19], null, 'wood');
    }
    plant(batch, null, x - width / 2 + .30, front - .34, .66, index + 1);
    plant(batch, null, x + width / 2 - .29, rear + .34, .56, index + 2);
    if (room.rearClearance > 1.77 && width >= 3.4) lounge(batch, x, rear - room.rearClearance / 2, accent);
    sign(scene, room, x, front - .32);
  });
}

function desk(batch, bench, accent, index, yaw) {
  const { part, rod } = batch;
  const wood = oak[index % oak.length];
  part(bench, 'plane', 'white', [0, .044, .31], [2.10, 2.04, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(bench, 'bevel', wood, [0, 1.005, .63], [1.65, .103, .89], null, 'wood');
  part(bench, 'bevel', '#b1714b', [0, 1.011, 1.08], [1.613, .066, .025], null, 'wood');
  part(bench, 'box', accent, [0, 1.024, 1.095], [1.51, .013, .008]);
  for (const side of [-1, 1]) {
    part(bench, 'bevel', graphite, [side * .72, .54, .63], [.065, .86, .64]);
    part(bench, 'bevel', darkMetal, [side * .72, .072, .64], [.197, .064, .83]);
  }
  part(bench, 'bevel', '#4d4840', [0, .842, .95], [1.39, .154, .054]);
  const tower = index % 2 ? -.52 : .52;
  part(bench, 'bevel', darkMetal, [tower, .43, .71], [.29, .62, .49]);
  part(bench, 'bevel', graphite, [tower, .43, .965], [.257, .579, .026]);
  for (let j = 0; j < 5; j++) {
    part(bench, 'box', '#68726b', [tower, .28 + j * .027, .98], [.146, .007, .003]);
  }
  part(bench, 'ball', '#8ad5b1', [tower, .613, .98], [.013, .013, .006], null, 'light');

  // Slightly swivel the display away from the center aisle so its lit face reads in orbit.
  const screenX = index % 2 ? .12 : -.19;
  const monitor = object(bench, [screenX, 0, .88], Math.sign(yaw) * .34);
  part(monitor, 'bevel', darkMetal, [0, 1.066, -.04], [.35, .032, .223]);
  rod(monitor, '#889b93', [0, 1.08, .038], [0, 1.34, .060], .033, 'hardware');
  const display = object(monitor, [0, 1.404, .018]);
  display.rotation.x = -.09;
  part(display, 'bevel', darkMetal, [0, 0, 0], [.793, .478, .055]);
  part(display, 'bevel', '#4d5f57', [0, .016, .033], [.705, .375, .017]);
  for (let vent = 0; vent < 7; vent++) {
    part(display, 'box', '#242f2d', [0, .118 + vent * .010, .044], [.164, .003, .006]);
  }
  part(display, 'plane', 'white', [0, .012, -.031], [.742, .415, 1], [0, Math.PI, 0], 'screen' + index % 3);
  part(display, 'ball', '#63a58d', [.30, -.204, -.03], [.018, .009, .006], null, 'light');

  part(bench, 'bevel', '#70887b', [0, 1.066, .498], [.84, .016, .326]);
  part(bench, 'bevel', '#d7d2b9', [0, 1.081, .48], [.475, .022, .166]);
  for (let row = 0; row < 4; row++) for (let key = 0; key < 11; key++) {
    part(bench, 'box', key === 0 && row === 0 ? '#db8c5d' : row % 2 ? '#a6afa1' : '#b9c0ac',
      [(key - 5) * .039, 1.098, .423 + row * .035], [.030, .013, .025]);
  }
  part(bench, 'ball', '#dbdccb', [.34, 1.082, .50], [.059, .027, .080]);
  part(bench, 'box', '#88857a', [.34, 1.106, .518], [.012, .009, .032]);

  if (index % 4 === 0) {
    const tabletX = .466;
    const tablet = object(bench, [tabletX, 1.19, .89], -.26);
    tablet.rotation.x = .22;
    part(tablet, 'bevel', '#171f24', [0, 0, 0], [.274, .228, .027]);
    part(tablet, 'plane', 'white', [0, .004, -.015], [.246, .199, 1], [0, Math.PI, 0], 'screen2');
  } else if (index % 4 === 1) {
    for (let j = 0; j < 4; j++) part(bench, 'box', [accent, '#cc8359', '#518a76', '#d0b588'][j],
      [.475 + j * .035, 1.068 + j * .008, .906], [.145, .014, .19], [0, j * .19, 0]);
  } else plant(batch, bench, .596, .91, .248, index, 1.06);
  const book = object(bench, [-.53, 1.061, .593], -.22);
  part(book, 'bevel', index % 3 ? accent : '#b86d51', [0, .012, 0], [.249, .023, .279]);
  part(book, 'box', '#eee5cc', [0, .028, 0], [.213, .013, .246]);
  for (let j = 0; j < 4; j++) {
    part(book, 'box', '#c5b799', [.012, .037, -.051 + j * .032], [.128 - j % 3 * .017, .002, .004]);
  }
  rod(book, '#495149', [.073, .044, -.091], [.096, .044, .08], .006);
  mug(batch, bench, -.66, 1.056, .905, index % 2 ? warmWhite : '#cf7952', .82);
}

function colleague(scene, batch, { x, z, accent }, id, index) {
  const { part, rod } = batch;
  const seed = variation(id);
  const pick = (palette, divisor) => palette[Math.floor(seed / divisor) % palette.length];
  const skin = pick(skinTones, 1);
  const hair = pick(hairTones, 7);
  const jacket = pick(jackets, 53);
  const trousers = seed % 2 ? '#535967' : graphite;
  const shoes = seed % 3 ? '#31343b' : '#ded0ba';
  const stationYaw = [1.27, -1.29, 1.52, -1.46][index % 4];
  const deskX = x - Math.sin(stationYaw) * .32;
  const deskZ = z + .32 - Math.cos(stationYaw) * .32;
  const bench = object(scene, [deskX, 0, deskZ], stationYaw);
  desk(batch, bench, accent, index, stationYaw);

  part(bench, 'tube', graphite, [0, .343, -.09], [.123, .5, .123]);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * .4;
    const caster = [Math.sin(angle) * .34, .10, Math.cos(angle) * .34 - .09];
    rod(bench, graphite, [0, .19, -.09], caster, .024);
    part(bench, 'ball', graphite, caster, [.045, .04, .047]);
  }
  part(bench, 'bevel', darkMetal, [0, .628, -.115], [.69, .12, .59]);
  part(bench, 'ball', '#586668', [0, .69, -.09], [.347, .073, .27]);
  part(bench, 'bevel', darkMetal, [0, 1.0, -.385], [.68, .63, .095], [.11, 0, 0]);
  part(bench, 'bevel', '#4a6055', [0, 1.018, -.325], [.60, .56, .047], [.11, 0, 0]);
  for (let strip = 0; strip < 7; strip++) {
    part(bench, 'box', '#597062', [(strip - 3) * .069, 1.005, -.431], [.021, .48, .013], [.11, 0, 0]);
  }

  const width = .96 + (seed % 9) * .016;
  for (const side of [-1, 1]) {
    rod(bench, graphite, [side * .35, .63, -.24], [side * .375, .85, -.16], .025);
    part(bench, 'bevel', '#485950', [side * .376, .88, -.09], [.12, .055, .36]);
    rod(bench, trousers, [side * .145, .727, -.115], [side * .19, .629, .285], .113 * width);
    rod(bench, trousers, [side * .19, .629, .285], [side * .18, .19, .335], .091 * width);
    part(bench, 'ball', shoes, [side * .18, .135, .414], [.095, .084, .174]);
    part(bench, 'box', '#938b7f', [side * .18, .071, .422], [.166, .028, .237]);
  }

  part(bench, 'ball', jacket, [0, .994, -.10], [.277 * width, .322, .174]);
  part(bench, 'ball', jacket, [0, 1.149, -.10], [.287 * width, .179, .17]);
  const collar = seed % 3 === 0 ? warmWhite : '#a0a69e';
  part(bench, 'ball', collar, [0, 1.254, .025], [.093, .047, .038]);
  part(bench, 'box', collar, [0, 1.197, .068], [.037, .099, .016], [-.25, 0, 0]);
  part(bench, 'tube', skin, [0, 1.323, -.069], [.137, .148, .138]);
  part(bench, 'box', accent, [.125, 1.12, .065], [.063, .034, .018], [0, -.12, 0]);
  const forearms = [];
  for (const side of [-1, 1]) {
    const shoulder = [side * .251 * width, 1.174, -.083];
    const elbow = [side * .271, .986, .145];
    part(bench, 'ball', jacket, shoulder, [.121 * width, .139, .105]);
    rod(bench, jacket, shoulder, elbow, .083 * width);
    const arm = object(bench, elbow, 0, true);
    if (seed % 4 !== 1) {
      rod(arm, jacket, [0, 0, 0], [-side * .064, .046, .139], .064);
      rod(arm, collar, [-side * .058, .042, .128], [-side * .069, .049, .150], .062);
    }
    rod(arm, skin, [0, 0, 0], [-side * .13, .098, .263], .051);
    part(arm, 'ball', skin, [-side * .143, .106, .287], [.06, .032, .072]);
    for (let digit = 0; digit < 4; digit++) {
      part(arm, 'ball', skin, [-side * .143 + (digit - 1.5) * .023, .102, .335], [.013, .014, .040 - digit * .003]);
    }
    forearms.push(arm);
  }

  const height = 1.536 + (seed % 7) * .014;
  const yaw = (index % 2 ? -.19 : .20) + (seed % 5 - 2) * .05;
  const head = object(bench, [0, height, -.055], yaw, true);
  part(head, 'ball', skin, [0, 0, 0], [.17 * width, .208, .161]);
  part(head, 'ball', skin, [0, -.067, .090], [.139 * width, .126, .106]);
  for (const side of [-1, 1]) {
    part(head, 'ball', skin, [side * .17 * width, -.033, -.003], [.035, .065, .04]);
    part(head, 'ball', '#e0cfc1', [side * .064, .027, .169], [.028, .014, .018]);
    part(head, 'ball', '#424542', [side * .061, .025, .185], [.013, .014, .009]);
    part(head, 'ball', '#2c2421', [side * .059, .024, .191], [.007, .009, .004]);
    part(head, 'ball', '#e5d8c6', [side * .059 - .004, .030, .194], [.003, .004, .003]);
    part(head, 'ball', '#af7760', [side * .174 * width, -.038, .026], [.018, .034, .011]);
    part(head, 'box', hair, [side * .064, .066, .168], [.063, .013, .013], [0, 0, side * .10]);
  }
  part(head, 'ball', skin, [0, -.026, .177], [.035, .047, .045]);
  part(head, 'ball', '#945b50', [0, -.092, .187], [.040, .010, .016]);
  part(head, 'ball', '#6d483f', [0, -.091, .201], [.030, .004, .007]);
  const style = Math.floor(seed / 83) % 6;
  part(head, 'ball', hair, [0, style === 4 ? .15 : .12, -.052], [.178 * width, style === 4 ? .087 : .128, .168]);
  part(head, 'ball', hair, [0, .023, -.107], [.172 * width, .153, .099]);
  if (style === 0 || style === 2) {
    part(head, 'ball', hair, [.112, .098, -.167], [.101, .105, .103]);
    part(head, 'ball', hair, [-.141, .018, -.055], [.047, .148, .088]);
  }
  if (style === 1 || style === 5) {
    for (let h = 0; h < 5; h++) {
      part(head, 'ball', hair, [-.121 + h * .055, .164 + Math.sin(h / 2) * .037, .041], [.059, .069, .11]);
    }
  }
  if (style === 2 || style === 3) {
    for (const side of [-1, 1]) {
      part(head, 'ball', hair, [side * .127, -.073, -.073], [.065, .159, .093]);
    }
  }
  if (style === 5) {
    part(head, 'ball', hair, [0, -.113, .093], [.120, .065, .106]);
    part(head, 'ball', skin, [0, -.084, .177], [.072, .029, .024]);
  }
  if (seed % 4 === 0) {
    for (const side of [-1, 1]) {
      part(head, 'loop', graphite, [side * .066, .028, .184], [.058, .038, .033]);
    }
    part(head, 'box', graphite, [0, .032, .193], [.029, .012, .017]);
  } else if (seed % 5 === 0) {
    for (const side of [-1, 1]) {
      part(head, 'ball', graphite, [side * .188, -.012, 0], [.044, .069, .060]);
    }
    rod(head, graphite, [.188, -.036, .016], [.132, -.101, .163], .013);
  }

  return {
    x, z, deskX, deskZ, stationYaw, head, yaw, forearms, phase: (seed % 4096) / 651,
    anchor: new THREE.Vector3(deskX - Math.sin(stationYaw) * .055, height + .24, deskZ - Math.cos(stationYaw) * .055),
  };
}

export function furnish(scene, plan, ids) {
  const batch = batches(scene);
  furnishings(scene, batch, plan);
  grounds(scene, batch, plan);
  const people = plan.seats.map((seat, i) => colleague(scene, batch, seat, ids[i], i));
  batch.mount();

  return { people, rearWall: batch.rearWall, surroundings: batch.surroundings, pose(elapsed, employees) {
    people.forEach(({ head, yaw, forearms, phase }, index) => {
      const working = employees[index]?.status === 'Active';
      const glance = Math.sin(elapsed * (working ? 1.17 : .65) + phase);
      const attention = Math.max(0, Math.sin(elapsed * .79 + phase)) ** 7;
      head.rotation.y = yaw + glance * (working ? .11 : .25) + attention * (index % 2 ? -.19 : .19);
      head.rotation.x = (working ? .16 : -.027) + .043 * Math.sin(elapsed * 2.05 + phase) + attention * .046;
      head.rotation.z = -.025 + Math.sin(elapsed * 1.60 + phase) * .032;
      head.updateWorldMatrix(false, false);
      forearms.forEach((arm, side) => {
        arm.rotation.x = working ? .045 + Math.sin(elapsed * (13 + index % 4) + phase + side * 2.7) * .14 : .15;
        arm.rotation.y = working ? .039 * Math.sin(elapsed * 6 + phase + side) : (side ? .29 : -.29);
        arm.rotation.z = working ? .028 * Math.sin(elapsed * 10 + phase + side * 2.1) : (side ? -.09 : .09);
        arm.updateWorldMatrix(false, false);
      });
    });
    batch.update();
  } };
}
