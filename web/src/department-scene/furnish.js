import * as THREE from 'three';
import { variation } from './plan.js';

const warmWhite = '#e3dbcb';
const graphite = '#3a4348';
const darkMetal = '#272f35';
const oak = ['#ba8b61', '#c89a6d', '#ceab81', '#b98d6a', '#d6b597'];
const boards = ['#b99e80', '#bea484', '#c3a889', '#bea081', '#c5aa89', '#bda488', '#c4a585'];
const skinTones = ['#f1c5a5', '#ba8257', '#8e5c43', '#cda17d', '#d8956a', '#694637', '#ecd0b6'];
const hairTones = ['#272725', '#40322b', '#271f20', '#825233', '#403535', '#282c30', '#ddd4c8'];
const jackets = ['#67838f', '#b57965', '#a3a688', '#ac8c73', '#535c76', '#738b77', '#d4b186', '#8e7286', '#578c91', '#b7a683', '#d1dad1'];
const up = new THREE.Vector3(0, 1, 0);

const geometry = {
  box: () => new THREE.BoxGeometry(),
  ball: () => new THREE.SphereGeometry(1, 12, 8),
  tube: () => new THREE.CylinderGeometry(.5, .5, 1, 10),
  taper: () => new THREE.CylinderGeometry(.49, .35, 1, 12),
  loop: () => new THREE.TorusGeometry(1, .11, 4, 16),
};

function batches(scene) {
  const entries = new Map();
  const material = new THREE.MeshStandardMaterial({ roughness: .79 });
  const light = new THREE.MeshBasicMaterial();
  const glass = new THREE.MeshStandardMaterial({ roughness: .79, transparent: true });
  const perimeter = [];
  const transform = new THREE.Object3D();
  const world = new THREE.Matrix4();
  const color = new THREE.Color();
  const animatedBatches = [];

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
      const mesh = new THREE.InstancedMesh(geometry[shape](), mode === 'light' ? light : mode === 'perimeter' ? glass : material, parts.length);
      mesh.castShadow = mode === 'solid';
      mesh.receiveShadow = mode !== 'light';
      if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      upload(mesh, parts);
      parts.forEach(({ tint }, i) => mesh.setColorAt(i, color.set(tint)));
      mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      // The animated parts move only a few centimeters from their standing bounds.
      mesh.boundingSphere.radius += dynamic ? .5 : 0;
      scene.add(mesh);
      if (mode === 'perimeter') perimeter.push(mesh);
      if (dynamic) animatedBatches.push({ mesh, parts });
    }
  }

  return { part, rod, mount, rearWall(opacity) {
    glass.opacity = opacity;
    glass.depthWrite = opacity >= .98;
    for (const mesh of perimeter) mesh.visible = opacity > .01;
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
  label.position.set(x, .025, z);
  label.rotation.x = -Math.PI / 2;
  scene.add(label);
}

function plant(batch, parent, x, z, scale, seed) {
  const { part, rod } = batch;
  const position = (dx, y, dz) => [x + dx * scale, y * scale, z + dz * scale];
  part(parent, 'taper', seed % 2 ? '#c0b6a6' : '#bd8168', position(0, .21, 0), [.39 * scale, .42 * scale, .39 * scale]);
  part(parent, 'tube', '#483e32', position(0, .429, 0), [.345 * scale, .018 * scale, .345 * scale]);
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4 + seed;
    const reach = .21 + (i % 3) * .095;
    const height = .65 + ((i + seed) % 4) * .102;
    const tip = position(Math.cos(angle) * reach, height, Math.sin(angle) * reach);
    rod(parent, '#667a49', position(0, .41, 0), tip, .01 * scale);
    part(parent, 'ball', ['#526f4e', '#6d8b54', '#889d64'][i % 3], tip, [.089 * scale, .185 * scale, .031 * scale], [0, -angle, -.54]);
  }
}

function lounge(batch, room) {
  const { part } = batch;
  const z = room.z - room.depth / 2 - room.rearClearance / 2;
  const { x, accent } = room;
  const width = Math.min(room.width - .4, 3.65);
  const floor = '#7a837b';
  const fabric = '#7b8d7e';
  part(null, 'box', floor, [x, .013, z], [width, .026, 1.68], null, 'floor');
  part(null, 'box', '#c0a387', [x, .026, z + .81], [width, .024, .06], null, 'floor');

  const sofaZ = z - .47;
  part(null, 'box', '#5e493c', [x, .19, sofaZ], [1.94, .16, .67]);
  part(null, 'box', fabric, [x, .36, sofaZ], [2.02, .23, .76]);
  part(null, 'box', fabric, [x, .65, sofaZ - .31], [2.02, .54, .17], [.10, 0, 0]);
  for (const side of [-1, 1]) {
    part(null, 'box', fabric, [x + side * .92, .55, sofaZ], [.19, .26, .74]);
    part(null, 'box', '#a0a498', [x + side * .44, .472, sofaZ + .048], [.82, .105, .57]);
    part(null, 'box', side === -1 ? accent : '#e2c5a9', [x + side * .66, .64, sofaZ - .20], [.31, .29, .134], [-.12, 0, side * .18]);
  }
  plant(batch, null, x - width / 2 + .25, sofaZ + .13, .85, 4);
  plant(batch, null, x + width / 2 - .26, sofaZ + .13, .95, 6);
  const tableZ = z + .43;
  part(null, 'tube', graphite, [x, .184, tableZ], [.12, .29, .12]);
  part(null, 'tube', '#be9470', [x, .35, tableZ], [.65, .07, .65]);
  part(null, 'box', '#dcae92', [x, .395, tableZ], [.26, .023, .19], [0, .33, 0]);
  part(null, 'tube', warmWhite, [x + .16, .44, tableZ + .052], [.076, .10, .076]);
}

function furnishings(scene, batch, { rooms, width, depth }) {
  const { part } = batch;
  part(null, 'box', '#35494b', [0, -.39, 0], [width + .12, .34, depth + .12], null, 'floor');
  part(null, 'box', '#d3ad85', [0, -.218, 0], [width + .18, .06, depth + .18], null, 'floor');
  part(null, 'box', '#b39577', [0, -.11, 0], [width, .208, depth], null, 'floor');
  // Vary the plank runs in the aisles and leave a narrow dark seam between them.
  for (let x = -width / 2 + .12, n = 0; x < width / 2 - .12; x += .255, n++) {
    let z = -depth / 2;
    let run = 1.25 + n % 7 * .46;
    while (z < depth / 2 - .025) {
      const length = Math.min(run, depth / 2 - z);
      const shade = variation(n + '/' + z) % boards.length;
      part(null, 'box', boards[shade], [x, 0, z + length / 2], [.25, .016, length - .012], null, 'floor');
      z += length;
      run = 2.3 + shade % 4 * .67;
    }
  }

  // Glazed perimeter and mullions give the open-front floor a clear cutaway.
  const back = -depth / 2 + .1;
  const bays = Math.ceil(width / 2.48);
  const bay = (width - .2) / bays;
  part(null, 'box', '#7e9fa2', [0, 1.02, back], [width - .09, 1.73, .07], null, 'perimeter');
  for (let i = 0; i < bays; i++) {
    const x = -width / 2 + .1 + bay * (i + .5);
    part(null, 'box', i % 2 ? '#b9cfd0' : '#c6d9da', [x, 1.05, back + .042], [bay - .09, 1.57, .045], null, 'perimeter');
    part(null, 'box', '#d2dfdc', [x - bay * .22, 1.04, back + .071], [bay * .13, 1.51, .012], null, 'perimeter');
    part(null, 'box', warmWhite, [x - bay / 2, 1.02, back + .08], [.074, 1.79, .10], null, 'perimeter');
  }
  part(null, 'box', warmWhite, [width / 2 - .1, 1.02, back + .08], [.074, 1.79, .10], null, 'perimeter');
  for (const y of [.14, .83, 1.93]) part(null, 'box', warmWhite, [0, y, back + .055], [width, .085, .13], null, 'perimeter');

  plant(batch, null, -width / 2 + .47, depth / 2 - .50, 1.17, 2);
  plant(batch, null, width / 2 - .47, depth / 2 - .50, 1.28, 7);
  plant(batch, null, width / 2 - .47, back + .5, .97, 3);
  plant(batch, null, -width / 2 + .46, back + .52, 1.15, 4);

  rooms.forEach((room, index) => {
    const { x, z, width, depth, accent, carpet } = room;
    const rear = z - depth / 2;
    const front = z + depth / 2;
    part(null, 'box', carpet, [x, .012, z], [width, .024, depth], null, 'floor');
    part(null, 'box', accent, [x, .024, front - .05], [width, .026, .10], null, 'floor');
    part(null, 'box', accent, [x - width / 2 + .04, .024, z], [.08, .025, depth], null, 'floor');
    part(null, 'box', accent, [x + width / 2 - .04, .024, z], [.08, .025, depth], null, 'floor');
    const panel = Math.min(1.28, width * .3);
    for (const side of [-1, 1]) {
      const end = x + side * (width / 2 - panel / 2 - .04);
      part(null, 'box', '#ded3bf', [end, .28, rear + .035], [panel, .54, .11]);
      part(null, 'box', accent, [end, .569, rear + .035], [panel + .025, .045, .14]);
      part(null, 'box', '#aa9682', [end, .086, rear + .105], [panel - .06, .09, .03]);
    }
    plant(batch, null, x - width / 2 + .30, front - .34, .66, index + 1);
    plant(batch, null, x + width / 2 - .29, rear + .34, .56, index + 2);
    if (room.rearClearance > 1.77 && width >= 3.4) lounge(batch, room);
    sign(scene, room, x, front - .32);
  });
}

function desk(batch, bench, accent, index) {
  const { part, rod } = batch;
  const wood = oak[index % oak.length];
  part(bench, 'box', wood, [0, 1.005, .63], [1.65, .103, .89]);
  part(bench, 'box', '#ebcdaa', [0, 1.012, 1.081], [1.646, .072, .025]);
  for (const side of [-1, 1]) {
    for (const z of [.25, 1.0]) {
      rod(bench, graphite, [side * .73, .97, z], [side * .77, .064, z + .015], .035);
    }
    part(bench, 'box', graphite, [side * .74, .20, .64], [.07, .06, .76]);
  }
  part(bench, 'box', '#786e63', [0, .82, 1.0], [1.39, .23, .05]);
  part(bench, 'box', '#81796e', [-.59, .48, .70], [.26, .63, .40]);
  part(bench, 'box', '#c6ae92', [-.59, .51, .91], [.25, .56, .035]);
  for (const y of [.36, .53, .69]) part(bench, 'box', '#766658', [-.59, y, .938], [.125, .022, .035]);

  const screen = index % 2 ? .36 : -.36;
  part(bench, 'box', darkMetal, [screen, 1.065, .89], [.26, .026, .17]);
  part(bench, 'box', graphite, [screen, 1.19, .93], [.08, .28, .068]);
  part(bench, 'box', darkMetal, [screen, 1.36, .93], [.69, .436, .049], [-.052, 0, 0]);
  part(bench, 'box', '#727e7f', [screen, 1.354, .957], [.64, .369, .015], [-.052, 0, 0]);
  part(bench, 'box', accent, [screen + .23, 1.18, .97], [.12, .013, .014], null, 'light');
  part(bench, 'box', '#1a303b', [screen, 1.369, .900], [.635, .38, .014], [-.052, 0, 0], 'light');
  for (let row = 0; row < 5; row++) {
    part(bench, 'box', row % 3 ? '#7ca5a6' : accent, [screen - .11 + (row % 2) * .041, 1.466 - row * .047, .888],
      [.272 - (row % 3) * .045, .012, .012], null, 'light');
  }
  part(bench, 'box', '#d8d9c9', [0, 1.068, .476], [.45, .024, .165]);
  for (const z of [.43, .47, .509]) part(bench, 'box', '#858a85', [0, 1.083, z], [.395, .008, .01]);
  part(bench, 'ball', '#c7c7b9', [.34, 1.068, .499], [.054, .027, .075]);
  part(bench, 'box', index % 3 ? accent : '#aa5c48', [-.39, 1.065, .57], [.24, .02, .28], [0, .18, 0]);
  part(bench, 'box', '#ede7ce', [-.40, 1.08, .57], [.19, .012, .256], [0, .18, 0]);
  part(bench, 'tube', index % 2 ? '#dce4cd' : accent, [.64, 1.116, .57], [.107, .112, .107]);
  part(bench, 'tube', '#674735', [.64, 1.176, .57], [.079, .009, .079]);
  part(bench, 'loop', warmWhite, [.701, 1.117, .57], [.031, .036, .029]);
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
  const bench = object(scene, [x, 0, z]);
  desk(batch, bench, accent, index);

  part(bench, 'tube', graphite, [0, .343, -.09], [.123, .5, .123]);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * .4;
    const caster = [Math.sin(angle) * .34, .10, Math.cos(angle) * .34 - .09];
    rod(bench, graphite, [0, .19, -.09], caster, .024);
    part(bench, 'ball', graphite, caster, [.045, .04, .047]);
  }
  part(bench, 'box', darkMetal, [0, .628, -.115], [.69, .12, .59]);
  part(bench, 'ball', '#586668', [0, .69, -.09], [.347, .073, .27]);
  part(bench, 'box', darkMetal, [0, 1.0, -.385], [.68, .63, .095], [.11, 0, 0]);
  part(bench, 'box', '#536266', [0, 1.018, -.325], [.60, .56, .037], [.11, 0, 0]);

  const width = .96 + (seed % 9) * .016;
  for (const side of [-1, 1]) {
    rod(bench, graphite, [side * .35, .63, -.24], [side * .375, .85, -.16], .025);
    part(bench, 'box', '#485459', [side * .376, .88, -.09], [.12, .055, .36]);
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
    rod(arm, seed % 4 === 1 ? skin : jacket, [0, 0, 0], [-side * .13, .098, .263], .060);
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
    part(head, 'ball', '#4c4038', [side * .064, .025, .183], [.012, .013, .009]);
    part(head, 'box', hair, [side * .064, .066, .168], [.063, .013, .013], [0, 0, side * .10]);
  }
  part(head, 'ball', skin, [0, -.026, .177], [.035, .047, .045]);
  part(head, 'box', '#8a5144', [0, -.096, .185], [.057, .011, .012]);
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
    x, z, head, yaw, forearms, phase: (seed % 4096) / 651,
    anchor: new THREE.Vector3(x, height + .24, z - .055),
  };
}

export function furnish(scene, plan, ids) {
  const batch = batches(scene);
  furnishings(scene, batch, plan);
  const people = plan.seats.map((seat, i) => colleague(scene, batch, seat, ids[i], i));
  batch.mount();

  return { people, rearWall: batch.rearWall, pose(elapsed, employees) {
    people.forEach(({ head, yaw, forearms, phase }, index) => {
      const working = employees[index]?.status === 'Active';
      const glance = Math.sin(elapsed * (working ? 1.17 : .65) + phase);
      head.rotation.y = yaw + glance * (working ? .13 : .29);
      head.rotation.x = (working ? .21 : -.035) + .043 * Math.sin(elapsed * 2.05 + phase);
      head.updateWorldMatrix(false, false);
      forearms.forEach((arm, side) => {
        arm.rotation.x = working ? .045 + Math.sin(elapsed * (13 + index % 4) + phase + side * 2.7) * .14 : .15;
        arm.rotation.y = working ? .025 * Math.sin(elapsed * 6 + phase + side) : (side ? .29 : -.29);
        arm.updateWorldMatrix(false, false);
      });
    });
    batch.update();
  } };
}
