import * as THREE from 'three';

// Marks drawn over the building: the selected desk, the storey or room under the pointer, and the handoff line.
const vertical = new THREE.Vector3(0, 1, 0);
const bar = new THREE.BoxGeometry();

// A desk outline on the floor.
export function deskMark(scene, color, width) {
  const group = new THREE.Group(), material = new THREE.MeshBasicMaterial({ color });
  for (const [x, z, sizeX, sizeZ] of [[0, -.53, 1.76, 0], [.88, .3, 0, 1.66], [0, 1.13, 1.76, 0], [-.88, .3, 0, 1.66]]) {
    const mesh = new THREE.Mesh(bar, material);
    mesh.position.set(x, .05, z);
    mesh.scale.set(sizeX + width, .023, sizeZ + width);
    group.add(mesh);
  }
  group.visible = false;
  scene.add(group);
  return {
    place(person) {
      group.visible = Boolean(person);
      if (!person) return;
      group.position.set(person.deskX, person.y, person.deskZ);
      group.rotation.y = person.stationYaw;
    },
  };
}

// A lit frame around a storey (upright) or a room (on the floor).
export function areaMark(scene) {
  const group = new THREE.Group();
  const line = new THREE.MeshBasicMaterial({ color: '#c4b5fd', toneMapped: false, transparent: true, depthTest: false });
  const tint = new THREE.MeshBasicMaterial({ color: '#8b5cf6', toneMapped: false, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide });
  const sides = [0, 1, 2, 3].map(() => new THREE.Mesh(bar, line)), panel = new THREE.Mesh(new THREE.PlaneGeometry(), tint);
  sides.forEach(mesh => { mesh.renderOrder = 9; });
  panel.renderOrder = 8;
  group.add(panel, ...sides);
  group.visible = false;
  scene.add(group);
  return {
    get visible() { return group.visible; },
    hide() { const was = group.visible; group.visible = false; return was; },
    show(x, y, z, width, height, flat, thickness = .1) {
      group.visible = true;
      group.position.set(x, y, z);
      group.rotation.x = flat ? -Math.PI / 2 : 0;
      panel.scale.set(width, height, 1);
      sides.forEach((mesh, i) => {
        const side = i % 2 ? 1 : -1;
        if (i < 2) { mesh.position.set(0, side * height / 2, 0); mesh.scale.set(width + thickness, thickness, thickness); }
        else { mesh.position.set(side * width / 2, 0, 0); mesh.scale.set(thickness, height + thickness, thickness); }
      });
    },
  };
}

// The line that carries a task from one person to the next.
export function handoff(scene, from, to, camera) {
  const distance = from.distanceTo(to), storeys = Math.abs(from.y - to.y) > 1;
  const start = from.clone().lerp(to, Math.min(.085, .23 / distance)), end = to.clone().lerp(from, Math.min(.085, .31 / distance));
  start.y += .14;
  end.y += .14;
  const middle = start.clone().lerp(end, .5);
  middle.y += Math.min(1.45, .40 + distance * .085);
  // Between storeys, pass in front of the glass.
  if (storeys) middle.z = Math.max(from.z, to.z) + 7;
  const path = new THREE.QuadraticBezierCurve3(start, middle, end);
  const group = new THREE.Group(), size = Math.min(2.4, 1 + distance / 22);
  const ink = new THREE.MeshBasicMaterial({ color: '#573b28', depthTest: false, depthWrite: false });
  const gold = new THREE.MeshBasicMaterial({ color: '#fff1a3', depthTest: false, depthWrite: false });
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(path, 36, .034 * size, 6, false), gold);
  const border = new THREE.Mesh(new THREE.TubeGeometry(path, 36, .062 * size, 6, false), ink);
  border.renderOrder = 4;
  ribbon.renderOrder = 5;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(.17 * size, .35 * size, 9), gold);
  arrow.quaternion.setFromUnitVectors(vertical, path.getTangent(1));
  arrow.position.copy(end);
  arrow.renderOrder = 6;
  const token = new THREE.Mesh(new THREE.BoxGeometry(.23 * size, .20 * size, .052), gold);
  token.renderOrder = 7;
  const seal = new THREE.Mesh(new THREE.BoxGeometry(.09 * size, .025 * size, .059), ink);
  seal.position.y = .035 * size;
  seal.renderOrder = 8;
  token.add(seal);
  group.add(border, ribbon, arrow, token);
  scene.add(group);
  return {
    group,
    update(time) {
      path.getPoint(.075 + time * .85, token.position);
      this.faceCamera();
    },
    faceCamera() {
      token.quaternion.copy(camera.quaternion);
      // Keep the outline behind the bright stroke as the viewpoint changes.
      camera.getWorldDirection(border.position).multiplyScalar(.044);
    },
    dispose() {
      group.removeFromParent();
      group.traverse(item => { if (item.geometry && item.geometry !== bar) item.geometry.dispose(); });
      ink.dispose();
      gold.dispose();
    },
  };
}
