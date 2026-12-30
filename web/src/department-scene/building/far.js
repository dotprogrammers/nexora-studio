import * as THREE from 'three';

// Storeys (or the grounds) seen from a distance. Their parts are drawn together, with simpler round shapes
// and one shared sheet for all signs, so the whole building needs far fewer draw calls than its storeys do.
// Rooms and storey kits stay as they are: this only reads what they built.
const simpler = {
  ball: size => size > .6 ? 'ball' : size > .12 ? 'ball-far' : 'bead-far',
  dome: size => size > .8 ? 'dome' : 'dome-far',
  soft: size => size > 1.6 ? 'soft' : 'bevel',
  bevel: size => size > 1.2 ? 'bevel' : 'box',
  drum: size => size > 2.4 ? 'drum' : 'drum-far',
  tube: () => 'tube-far', taper: () => 'taper-far', loop: () => 'loop-far', ring: size => size > 1.6 ? 'ring' : 'ring-far',
};
const order = { contact: 1, water: 2, glow: 3, glass: 4, smoked: 4 };
const density = 48;                         // sign pixels for one unit
const sheetWidth = 2048;

export function distance(tools, parent, kits) {
  const group = new THREE.Group();
  group.name = 'distance';
  parent.add(group);
  const batches = new Map(), links = [];

  kits.forEach((kit, index) => {
    for (const source of kit.batches) {
      if (source.layer === 'fine') continue;
      const { array } = source.mesh.instanceMatrix, picks = new Map();
      for (let i = 0; i < source.parts.length; i++) {
        const at = i * 16;
        const size = Math.max(Math.hypot(array[at], array[at + 1], array[at + 2]), Math.hypot(array[at + 4], array[at + 5], array[at + 6]), Math.hypot(array[at + 8], array[at + 9], array[at + 10]));
        const shape = simpler[source.shape]?.(size) ?? source.shape;
        if (!picks.has(shape)) picks.set(shape, []);
        picks.get(shape).push(i);
      }
      for (const [shape, list] of picks) {
        const casts = Boolean(source.mesh.userData.casts), key = [shape, source.mode, source.dynamic, casts].join('/');
        if (!batches.has(key)) batches.set(key, { shape, mode: source.mode, dynamic: source.dynamic, casts, size: 0, mesh: null });
        const batch = batches.get(key);
        links.push({ index, source, list, batch, start: batch.size, y: kit.group.position.y });
        batch.size += list.length;
      }
    }
  });
  for (const batch of batches.values()) {
    const mesh = batch.mesh = new THREE.InstancedMesh(tools.shape(batch.shape), tools.material(batch.mode), batch.size);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(batch.size * 3), 3);
    mesh.castShadow = batch.casts;
    mesh.receiveShadow = !tools.unlit(batch.mode);
    mesh.renderOrder = order[batch.mode] ?? 0;
    mesh.frustumCulled = false;
    if (batch.dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
  }
  for (const { source, list, batch, start } of links) {
    const from = source.mesh.instanceColor.array, to = batch.mesh.instanceColor.array;
    list.forEach((pick, i) => { for (let j = 0; j < 3; j++) to[(start + i) * 3 + j] = from[pick * 3 + j]; });
  }

  function place({ source, list, batch, start, y }, visible) {
    const from = source.mesh.instanceMatrix.array, to = batch.mesh.instanceMatrix.array;
    for (let i = 0, t = start * 16; i < list.length; i++, t += 16) {
      const s = list[i] * 16;
      for (let j = 0; j < 15; j++) to[t + j] = visible ? from[s + j] : 0;
      if (visible) to[t + 13] += y;
      to[t + 15] = 1;
    }
    batch.mesh.instanceMatrix.needsUpdate = true;
  }

  const signs = signSheet(kits);
  for (const mesh of signs.meshes) group.add(mesh);
  let drawn = new Set();

  return {
    group,
    // Draw these kits. The others are left out, because they are hidden or drawn in full detail.
    show(indexes) {
      const next = new Set(indexes);
      group.visible = next.size > 0;
      if (next.size) {
        for (const link of links) if (next.has(link.index) !== drawn.has(link.index)) place(link, next.has(link.index));
        kits.forEach((kit, i) => { if (next.has(i) !== drawn.has(i)) signs.show(i, next.has(i)); });
        drawn = next;
      }
    },
    draws: index => group.visible && drawn.has(index),
    // Follow the moving parts of one kit.
    follow(index) { for (const link of links) if (link.index === index && link.batch.dynamic) place(link, true); },
    // Read all parts again, after people left or came back.
    renew() { for (const link of links) if (drawn.has(link.index)) place(link, true); },
    dispose() {
      for (const { mesh } of batches.values()) mesh.dispose();
      signs.dispose();
    },
  };
}

// Copy every sign, poster and screen to one sheet and draw them together.
function signSheet(kits) {
  const list = [];
  kits.forEach((kit, index) => {
    kit.group.updateWorldMatrix(true, true);
    for (const mesh of kit.decals) {
      if (mesh.userData.layer === 'fine' || mesh.userData.moves || !mesh.material.map?.image) continue;
      const { image } = mesh.material.map, kind = (mesh.material.isMeshStandardMaterial ? 'lit' : 'plain') + (mesh.material.transparent ? '-clear' : '');
      list.push({ index, mesh, image, kind, width: Math.abs(mesh.scale.x), height: Math.abs(mesh.scale.y) });
    }
  });
  if (!list.length) return { meshes: [], show() {}, dispose() {} };

  // Rows of signs, the tallest first.
  let height = 0, share = density;
  const gap = 4;
  do {
    let x = 0, y = 0, row = 0;
    for (const item of list) {
      item.w = Math.round(Math.max(8, Math.min(512, item.image.width, item.width * share)));
      item.h = Math.round(Math.max(8, Math.min(512, item.image.height, item.height * share)));
    }
    for (const item of list.toSorted((a, b) => b.h - a.h)) {
      if (x + item.w + gap > sheetWidth) { x = 0; y += row + gap; row = 0; }
      Object.assign(item, { x, y });
      x += item.w + gap;
      row = Math.max(row, item.h);
    }
    height = y + row;
    share *= .8;
  } while (height > sheetWidth);

  const canvas = document.createElement('canvas');
  canvas.width = sheetWidth;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  for (const { image, x, y, w, h } of list) context.drawImage(image, x, y, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const corners = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], point = new THREE.Vector3(), turn = new THREE.Matrix3();
  const kinds = [...new Set(list.map(item => item.kind))].map(kind => {
    const items = list.filter(item => item.kind === kind), count = items.length * 4;
    const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2), index = [];
    items.forEach(({ mesh, x, y, w, h }, i) => {
      turn.getNormalMatrix(mesh.matrixWorld);
      corners.forEach(([cx, cy], j) => {
        const n = i * 4 + j;
        point.set(cx, cy, 0).applyMatrix4(mesh.matrixWorld).toArray(position, n * 3);
        point.set(0, 0, 1).applyMatrix3(turn).normalize().toArray(normal, n * 3);
        uv[n * 2] = (x + (cx + .5) * w) / sheetWidth;
        uv[n * 2 + 1] = 1 - (y + (.5 - cy) * h) / height;
      });
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const geometry = new THREE.BufferGeometry(), transparent = kind.endsWith('-clear');
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position.length), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const material = kind.startsWith('lit') ? new THREE.MeshStandardMaterial({ map, roughness: .8, transparent }) : new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return { items, position, mesh };
  });

  return {
    meshes: kinds.map(({ mesh }) => mesh),
    show(index, visible) {
      for (const { items, position, mesh } of kinds) {
        const target = mesh.geometry.attributes.position;
        items.forEach((item, i) => {
          if (item.index !== index) return;
          for (let j = i * 12; j < i * 12 + 12; j++) target.array[j] = visible ? position[j] : 0;
        });
        target.needsUpdate = true;
      }
    },
    dispose() {
      map.dispose();
      for (const { mesh } of kinds) { mesh.geometry.dispose(); mesh.material.dispose(); }
    },
  };
}
