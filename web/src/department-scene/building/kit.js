import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { glowTexture, planningTexture, screenTexture, shadowTexture, stoneTexture, timberTexture, weaveTexture } from '../textures.js';
import { figure } from './people.js';

// The building kit. Everything solid is an instance of a few shared shapes, so a storey with
// thousands of parts needs a small number of draw calls. See docs/building.md.
const up = new THREE.Vector3(0, 1, 0);
const shapes = {
  box: () => new THREE.BoxGeometry(),
  bevel: () => new RoundedBoxGeometry(1, 1, 1, 1, .065),
  soft: () => new RoundedBoxGeometry(1, 1, 1, 2, .22),
  plane: () => new THREE.PlaneGeometry(),
  disc: () => new THREE.CircleGeometry(.5, 28),
  ball: () => new THREE.SphereGeometry(1, 14, 10),
  dome: () => new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2),
  tube: () => new THREE.CylinderGeometry(.5, .5, 1, 10),
  drum: () => new THREE.CylinderGeometry(.5, .5, 1, 30),
  pipe: () => new THREE.CylinderGeometry(.5, .5, 1, 30, 1, true),
  taper: () => new THREE.CylinderGeometry(.49, .35, 1, 12),
  cone: () => new THREE.ConeGeometry(.5, 1, 14),
  loop: () => new THREE.TorusGeometry(1, .11, 4, 16),
  ring: () => new THREE.TorusGeometry(1, .035, 6, 40),
  // Simpler versions for parts seen from a distance, see far.js.
  'ball-far': () => new THREE.SphereGeometry(1, 10, 7),
  'bead-far': () => new THREE.SphereGeometry(1, 7, 5),
  'dome-far': () => new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  'tube-far': () => new THREE.CylinderGeometry(.5, .5, 1, 6),
  'drum-far': () => new THREE.CylinderGeometry(.5, .5, 1, 18),
  'taper-far': () => new THREE.CylinderGeometry(.49, .35, 1, 8),
  'loop-far': () => new THREE.TorusGeometry(1, .11, 3, 10),
  'ring-far': () => new THREE.TorusGeometry(1, .035, 3, 24),
};
const standard = {
  solid: { roughness: .78 },
  floor: { roughness: .72 },
  ground: { roughness: .9 },
  wood: { roughness: .67, map: 'timber' },
  parquet: { roughness: .6, map: 'timber' },
  stone: { roughness: .3, map: 'stone' },
  carpet: { roughness: .96, map: 'cloth' },
  fabric: { roughness: .94, map: 'cloth' },
  gloss: { roughness: .2, metalness: .08 },
  hardware: { roughness: .37, metalness: .42 },
  metal: { roughness: .27, metalness: .9 },
  water: { roughness: .06, metalness: .12, transparent: true, opacity: .84 },
  glass: { roughness: .05, metalness: .1, transparent: true, opacity: .15, depthWrite: false },
  smoked: { roughness: .08, metalness: .2, transparent: true, opacity: .46, depthWrite: false },
};
const textureSource = {
  timber: timberTexture, cloth: weaveTexture, stone: stoneTexture, contact: shadowTexture, glow: glowTexture, planning: planningTexture,
  screen0: () => screenTexture(0), screen1: () => screenTexture(1), screen2: () => screenTexture(2),
};
const casts = new Set(['solid', 'wood', 'hardware', 'metal', 'gloss', 'fabric', 'stone']);
const unlit = new Set(['light', 'glow', 'contact', 'glass', 'smoked', 'water', 'planning', 'screen0', 'screen1', 'screen2']);
const layers = ['base', 'high', 'ceiling', 'fine'];

// One set of shapes, materials and textures for the whole building.
export function toolbox() {
  const geometry = new Map(), materials = new Map(), textures = new Map();
  const texture = (key, create = textureSource[key]) => {
    if (!textures.has(key)) textures.set(key, create());
    return textures.get(key);
  };
  return {
    texture,
    unlit: mode => unlit.has(mode),
    shape(name) {
      if (!shapes[name]) throw Error('Unknown shape ' + name);
      if (!geometry.has(name)) geometry.set(name, shapes[name]());
      return geometry.get(name);
    },
    material(mode) {
      if (materials.has(mode)) return materials.get(mode);
      let result;
      if (mode === 'light') result = new THREE.MeshBasicMaterial({ toneMapped: false });
      else if (mode === 'glow') result = new THREE.MeshBasicMaterial({ map: texture('glow'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      else if (mode === 'contact') result = new THREE.MeshBasicMaterial({ map: texture('contact'), transparent: true, depthWrite: false });
      else if (mode === 'planning') result = new THREE.MeshStandardMaterial({ map: texture('planning'), roughness: .8 });
      else if (mode.startsWith('screen')) result = new THREE.MeshBasicMaterial({ map: texture(mode), toneMapped: false });
      else {
        const options = standard[mode] ?? (mode.startsWith('fade-') ? { roughness: .86, transparent: true } : null);
        if (!options) throw Error('Unknown material ' + mode);
        result = new THREE.MeshStandardMaterial({ metalness: 0, ...options, map: options.map ? texture(options.map) : null });
      }
      materials.set(mode, result);
      return result;
    },
    dispose() {
      for (const item of [...geometry.values(), ...materials.values(), ...textures.values()]) item.dispose();
    },
  };
}

// Parts of one storey (or of the grounds), kept in four layers:
//   base     always drawn with the storey
//   high     tall partitions and wall-hung pieces that would hide a room seen from above
//   ceiling  ceilings and hanging lamps, hidden when a storey is opened from above
//   fine     small details, drawn only when the visitor is on this storey
export function storeyKit(tools, group) {
  const sheets = Object.fromEntries(layers.map(name => {
    const sheet = new THREE.Group();
    sheet.name = name;
    group.add(sheet);
    return [name, sheet];
  }));
  const entries = new Map(), batches = [], live = [], folk = [], blocks = [], rooms = [], decals = [];
  const transform = new THREE.Object3D(), world = new THREE.Matrix4(), inverse = new THREE.Matrix4();
  const color = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let mounted = false;

  function scope(root, layer = 'base') {
    function part(parent, shape, tint, position, scale, rotation, mode = 'solid') {
      const holder = parent ?? root;
      const dynamic = Boolean(holder.userData.animated);
      const key = [layer, shape, mode, dynamic].join('/');
      if (!entries.has(key)) entries.set(key, { layer, shape, mode, dynamic, parts: [] });
      transform.position.fromArray(position);
      transform.scale.fromArray(scale);
      if (rotation?.isQuaternion) transform.quaternion.copy(rotation);
      else transform.rotation.fromArray(rotation ?? [0, 0, 0]);
      transform.updateMatrix();
      entries.get(key).parts.push({ parent: holder, local: transform.matrix.clone(), tint });
    }

    function rod(parent, tint, from, to, radius, mode) {
      const start = new THREE.Vector3(...from), delta = new THREE.Vector3(...to).sub(start);
      const rotation = new THREE.Quaternion().setFromUnitVectors(up, delta.clone().normalize());
      part(parent, 'tube', tint, start.addScaledVector(delta, .5).toArray(), [radius * 2, delta.length(), radius * 2], rotation, mode);
    }

    // A group to build in its own coordinates. Pass animated = true when its position or rotation changes later.
    function object(parent, position = [0, 0, 0], yaw = 0, animated = false) {
      const item = new THREE.Group();
      item.position.fromArray(position);
      item.rotation.y = yaw;
      item.userData.animated = animated || Boolean((parent ?? root).userData.animated);
      (parent ?? root).add(item);
      return item;
    }

    // A flat drawing: sign, poster, map or screen. The texture is drawn once per key.
    function decal(parent, { key, size = [512, 256], draw, at, scale, rotation = [0, 0, 0], lit = false, transparent = false, rate = 0 }) {
      const map = tools.texture('decal/' + key, () => {
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = size;
        draw(canvas.getContext('2d'), size[0], size[1], 0);
        const result = new THREE.CanvasTexture(canvas);
        result.colorSpace = THREE.SRGBColorSpace;
        result.anisotropy = 4;
        return result;
      });
      const material = lit ? new THREE.MeshStandardMaterial({ map, roughness: .8, transparent }) : new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent });
      const mesh = new THREE.Mesh(tools.shape('plane'), material);
      mesh.position.fromArray(at);
      mesh.scale.set(scale[0], scale[1], 1);
      mesh.rotation.fromArray(rotation);
      const holder = parent ?? root;
      // Flat drawings follow their group, but belong to a layer so they hide with it.
      mesh.userData.layer = layer;
      mesh.userData.moves = Boolean(holder.userData.animated);
      holder.add(mesh);
      decals.push(mesh);
      const item = { mesh, map, redraw(time = 0) {
        draw(map.image.getContext('2d'), size[0], size[1], time);
        map.needsUpdate = true;
      } };
      if (rate > 0) live.push({ ...item, wait: 1 / rate, last: -1 });
      return item;
    }

    return {
      root, group, part, rod, object, decal,
      on: name => scope(root, name),
      in: item => scope(item, layer),
      get high() { return scope(root, 'high'); },
      get ceiling() { return scope(root, 'ceiling'); },
      get fine() { return scope(root, 'fine'); },
      // People who are not on the roster: guests, guards, baristas. See people.js for poses.
      person(options) {
        const item = figure(scope(root, layer), options);
        folk.push(item);
        return item;
      },
      // A footprint the visitor cannot walk through, in this group's coordinates.
      block(x, z, width, depth) { blocks.push({ root, x, z, width, depth }); },
      // Called every frame while the storey is visible.
      animate(update) { rooms.push(update); },
    };
  }

  const hiddenAbove = item => {
    for (let node = item; node && node !== group; node = node.parent) if (node.userData.absent) return true;
    return false;
  };

  function upload({ mesh, parts }) {
    parts.forEach(({ parent, local }, i) => {
      mesh.setMatrixAt(i, hiddenAbove(parent) ? zero : world.multiplyMatrices(inverse, parent.matrixWorld).multiply(local));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  function mount() {
    group.updateWorldMatrix(true, true);
    inverse.copy(group.matrixWorld).invert();
    for (const { layer, shape, mode, dynamic, parts } of entries.values()) {
      const mesh = new THREE.InstancedMesh(tools.shape(shape), tools.material(mode), parts.length);
      mesh.castShadow = (casts.has(mode) || mode.startsWith('fade-')) && (layer === 'base' || layer === 'high');
      mesh.receiveShadow = !unlit.has(mode);
      if (mode === 'contact') mesh.renderOrder = 1;
      if (mode === 'water') mesh.renderOrder = 2;
      if (mode === 'glow') mesh.renderOrder = 3;
      if (mode === 'glass' || mode === 'smoked') mesh.renderOrder = 4;
      mesh.userData.casts = mesh.castShadow &&= !dynamic;     // the shadow map is still, so moving parts cast none
      if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      upload({ mesh, parts });
      parts.forEach(({ tint }, i) => mesh.setColorAt(i, color.set(tint)));
      mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      // Moving parts can travel across the storey, so never cull them by their first position.
      if (dynamic) mesh.frustumCulled = false;
      sheets[layer].add(mesh);
      batches.push({ mesh, parts, dynamic, layer, shape, mode });
    }
    entries.clear();
    mounted = true;
  }

  return {
    group, sheets, blocks, batches, decals, folk, scope, mount,
    // Re-place the still parts after a group was hidden or shown.
    refresh() {
      group.updateWorldMatrix(true, true);
      inverse.copy(group.matrixWorld).invert();
      batches.forEach(upload);
    },
    // lively: the visitor is close enough to read screens.
    update(time, delta, context, lively = true) {
      if (!mounted) return;
      for (const update of rooms) update(time, delta, context);
      const at = context?.visitor;
      for (const item of folk) {
        item.update(time, delta, context);
        // Walking through somebody must not show the inside of a head.
        const { torso } = item.rig ?? {}, spot = item.body?.matrixWorld.elements;
        if (torso) torso.userData.absent = Boolean(at) && Math.hypot(spot[12] - at.x, spot[14] - at.z) < .62 && Math.abs(spot[13] + 1.8 - at.y) < 1.6;
      }
      if (lively) for (const item of live) {
        if (time - item.last < item.wait && item.last >= 0) continue;
        item.last = time;
        item.redraw(time);
      }
      group.updateWorldMatrix(true, true);
      inverse.copy(group.matrixWorld).invert();
      for (const batch of batches) if (batch.dynamic) upload(batch);
    },
    cast(on) { for (const { mesh } of batches) mesh.castShadow = on && mesh.userData.casts; },
    // away: far.js draws this storey, except for the drawings on moving things.
    show(visible, away = false) {
      for (const name of layers) sheets[name].visible = Boolean(visible[name]) && !away;
      for (const mesh of decals) mesh.visible = Boolean(visible[mesh.userData.layer]) && (!away || mesh.userData.moves);
    },
    get parts() { return batches.reduce((sum, { parts }) => sum + parts.length, 0); },
    get draws() { return batches.length + group.children.length; },
  };
}
