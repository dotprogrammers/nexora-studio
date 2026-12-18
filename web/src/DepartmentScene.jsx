import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { officeCamera } from './department-scene/camera.js';
import { furnish } from './department-scene/furnish.js';
import { officePlan } from './department-scene/plan.js';

const clamp = THREE.MathUtils.clamp;
const vertical = new THREE.Vector3(0, 1, 0);
const focusColor = '#b6eee3';
const selectionColor = '#ffc180';
const transferColor = '#fff1a3';

function outline(scene, color, scale) {
  const points = [
    [-.88, -.53, .88, -.53],
    [.88, -.53, .88, 1.13],
    [.88, 1.13, -.88, 1.13],
    [-.88, 1.13, -.88, -.53],
  ];
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color });
  const bar = new THREE.BoxGeometry(1, 1, 1);
  for (const [x, z, endX, endZ] of points) {
    const mesh = new THREE.Mesh(bar, material);
    mesh.position.set((x + endX) / 2, .042, (z + endZ) / 2);
    mesh.scale.set(Math.abs(endX - x) + scale, .023, Math.abs(endZ - z) + scale);
    group.add(mesh);
  }
  group.visible = false;
  scene.add(group);
  return group;
}

function handoff(scene, from, to, camera) {
  const distance = from.distanceTo(to);
  const start = from.clone().lerp(to, Math.min(.085, .23 / distance));
  const end = to.clone().lerp(from, Math.min(.085, .31 / distance));
  start.y += .14;
  end.y += .14;
  const middle = start.clone().lerp(end, .5);
  middle.y += Math.min(1.45, .40 + distance * .085);
  // Lift the route above furniture while keeping each end beside its person.
  const path = new THREE.QuadraticBezierCurve3(start, middle, end);
  const group = new THREE.Group();
  const ink = new THREE.MeshBasicMaterial({ color: '#573b28', depthTest: false, depthWrite: false });
  const gold = new THREE.MeshBasicMaterial({ color: transferColor, depthTest: false, depthWrite: false });
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(path, 28, .034, 6, false), gold);
  const border = new THREE.Mesh(new THREE.TubeGeometry(path, 28, .062, 6, false), ink);
  border.renderOrder = 4;
  ribbon.renderOrder = 5;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(.17, .35, 9), gold);
  arrow.quaternion.setFromUnitVectors(vertical, path.getTangent(1));
  arrow.position.copy(end);
  arrow.renderOrder = 6;
  const token = new THREE.Mesh(new THREE.BoxGeometry(.23, .20, .052), gold);
  token.renderOrder = 7;
  const seal = new THREE.Mesh(new THREE.BoxGeometry(.09, .025, .059), ink);
  seal.position.y = .035;
  seal.renderOrder = 8;
  token.add(seal);
  group.add(border, ribbon, arrow, token);
  scene.add(group);

  return {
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
      group.traverse(item => item.geometry?.dispose());
      ink.dispose();
      gold.dispose();
    },
  };
}

function releaseScene(scene) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  scene.traverse(item => {
    if (item.isInstancedMesh) item.dispose();
    if (item.geometry) geometries.add(item.geometry);
    if (item.material) materials.add(item.material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    if (material.map) textures.add(material.map);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}

function landscapeFloor(width, height) {
  return width >= 760 && width / height >= 1.35;
}

function startOffice(host, current, ids, departments, consumed) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
  } catch {
    current.current.onFallback?.(true);
    return;
  }

  let landscape = landscapeFloor(host.clientWidth, host.clientHeight);
  let plan = officePlan(departments, landscape);
  const scene = new THREE.Scene();
  // Daylight haze: the lawn and tree line fade into it at the far edge of the grounds.
  const haze = '#b4c2b8';
  scene.background = new THREE.Color(haze);
  scene.fog = new THREE.Fog(haze, 60, 160);
  const camera = new THREE.PerspectiveCamera(38, 1, .10, Math.max(320, Math.hypot(plan.width, plan.depth) * 8));

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .99;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab;outline-offset:-3px';
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', '3D office. Drag to rotate, use plus or minus to zoom, and use the arrow keys and Enter to select a desk.');
  host.append(canvas);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const interior = new RoomEnvironment();
  const environment = pmrem.fromScene(interior, .035);
  interior.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = .30;
  scene.add(new THREE.HemisphereLight('#e3f4ff', '#886858', 1.53));
  const fill = new THREE.DirectionalLight('#e2efff', .78);
  fill.position.set(9, 11, 16);
  scene.add(fill);
  const daylight = new THREE.DirectionalLight('#ffe6c5', 3.45);
  daylight.castShadow = true;
  const shadowSize = host.clientWidth <= 560 ? 1024 : 2048;
  daylight.shadow.mapSize.set(shadowSize, shadowSize);
  daylight.shadow.normalBias = .021;
  daylight.shadow.bias = -.00018;
  daylight.shadow.radius = 3;
  scene.add(daylight);

  function lightFloor() {
    const span = Math.hypot(plan.width, plan.depth) / 2 + 1.9;
    daylight.position.set(-span * .71, span * 1.61, -span * .70);
    Object.assign(daylight.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: span * 3.4 });
    daylight.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }
  lightFloor();

  const floor = new THREE.Group();
  scene.add(floor);
  let { people, pose, rearWall, surroundings } = furnish(floor, plan, ids);
  const view = officeCamera(camera, plan, people);
  const employeeIndex = new Map(ids.map((id, i) => [id, i]));
  const selectedMark = outline(scene, selectionColor, .032);
  const hoverMark = outline(scene, focusColor, .026);
  const hoverRim = new THREE.Mesh(
    new THREE.RingGeometry(.233, .258, 36),
    new THREE.MeshBasicMaterial({ color: focusColor, transparent: true, opacity: .92, depthWrite: false, toneMapped: false }),
  );
  hoverRim.visible = false;
  scene.add(hoverRim);
  const projected = new THREE.Vector3();
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const makeDeskBounds = () => people.map(({ deskX, deskZ, stationYaw }) => new THREE.Box3(
    new THREE.Vector3(-.83, .045, -.43), new THREE.Vector3(.83, 1.78, 1.08))
    .applyMatrix4(new THREE.Matrix4().makeRotationY(stationYaw).setPosition(deskX, 0, deskZ)));
  let deskBounds = makeDeskBounds();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const projectedHeads = [];
  const pointers = new Map();
  let gesture = null, pinchDistance = 0;
  let frameRequest = 0, clock = 0, lastTick = 0, lastRender = 0;
  let ready = false, disposed = false, lost = false, inView = true;
  let focused = -1, hovered = -1, selected = -1, framed = -2, statuses = '';
  let transferFrom, transferTo, route = null, routeClock = 0;
  let lastCameraState = '', lastCameraReport = -Infinity;
  let cameraDirty = false;

  const readyToDraw = () => ready && !lost && inView && !document.hidden;
  const moving = () => !motion.matches && !current.current.paused;
  const needsFrames = () => readyToDraw() && (cameraDirty || view.moving || (moving() && people.length > 0));
  const duration = milliseconds => !motion.matches && readyToDraw() ? milliseconds : 0;

  function publishLayout() {
    projectedHeads.length = 0;
    const layout = people.map(({ anchor }, index) => {
      projected.copy(anchor).project(camera);
      const x = projected.z < -1 || projected.z > 1 ? -1 : (projected.x + 1) * 50;
      const y = projected.z < -1 || projected.z > 1 ? -1 : (1 - projected.y) * 50;
      projectedHeads.push({ x, y });
      return { id: ids[index], x: clamp(x, 0, 100), y: clamp(y, 0, 100) };
    });
    updateCounts();
    current.current.onLayout?.(layout);
  }

  function updateCounts() {
    let shown = 0, working = 0;
    projectedHeads.forEach(({ x, y }, index) => {
      if (x < 0 || x > 100 || y < 0 || y > 100) return;
      shown++;
      if (current.current.employees[index]?.status === 'Active') working++;
    });
    canvas.dataset.people = String(shown);
    canvas.dataset.working = String(working);
  }

  function cameraChanged(now, settled = false) {
    rearWall(clamp((view.direction.z + .08) / .40, 0, 1));
    surroundings(view.direction);
    // Keep the whole office clear of fog; only the outer grounds recede.
    const reach = Math.hypot(plan.width, plan.depth) / 2;
    const distance = camera.position.length();
    scene.fog.near = distance + reach * 1.2;
    scene.fog.far = distance + reach * 4.2 + 24;
    orientRim();
    route?.faceCamera();
    publishLayout();
    const state = view.state();
    const signature = [state.zoom, state.rotation, state.walkthrough, state.department].join('/');
    if (signature !== lastCameraState && (settled || now - lastCameraReport >= 105)) {
      lastCameraState = signature;
      lastCameraReport = now;
      current.current.onCameraChange?.(state);
    }
  }

  function drawCamera(gestureFrame = false) {
    if (!ready) return;
    if (gestureFrame && readyToDraw()) cameraDirty = true;
    else if (!view.moving) {
      cameraDirty = false;
      cameraChanged(performance.now(), true);
      draw();
    }
    schedule();
  }

  function fit() {
    const { width, height } = host.getBoundingClientRect();
    if (lost || !width || !height) return;
    ready = true;
    const nextLandscape = landscapeFloor(width, height);
    if (nextLandscape !== landscape) {
      landscape = nextLandscape;
      setHover(-1);
      releaseScene(floor);
      floor.clear();
      plan = officePlan(departments, landscape);
      ({ people, pose, rearWall, surroundings } = furnish(floor, plan, ids));
      deskBounds = makeDeskBounds();
      view.recompose(plan, people);
      lightFloor();
      placeMark(selectedMark, selected);
      placeMark(hoverMark, focused);
      pose(clock, current.current.employees);
      drawTransfer();
    }
    camera.far = Math.max(320, Math.hypot(plan.width, plan.depth) * 8);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width <= 560 ? 1.35 : 1.65));
    renderer.setSize(Math.round(width), Math.round(height), false);
    view.resize(width, height);
    drawCamera();
  }

  function draw() {
    if (!readyToDraw()) return;
    renderer.render(scene, camera);
  }

  function animate(now) {
    frameRequest = 0;
    if (!needsFrames()) return;
    if (now - lastRender >= (host.clientWidth <= 560 ? 39 : 32)) {
      const delta = Math.min(.10, Math.max(0, (now - lastTick) / 1000));
      lastTick = lastRender = now;
      if (view.advance(now) || cameraDirty) {
        cameraDirty = false;
        cameraChanged(now, !view.moving && !pointers.size);
      }
      if (moving()) {
        clock += delta;
        pose(clock, current.current.employees);
        if (route) {
          routeClock += delta;
          route.update((routeClock % 2.2) / 2.2);
        }
      }
      draw();
    }
    schedule();
  }

  function schedule() {
    if (needsFrames() && !frameRequest) {
      lastTick ||= performance.now();
      frameRequest = requestAnimationFrame(animate);
    } else if (!needsFrames() && frameRequest) {
      cancelAnimationFrame(frameRequest);
      frameRequest = 0;
      lastTick = 0;
    }
  }

  function placeMark(marker, index) {
    const seat = people[index];
    marker.visible = Boolean(seat);
    if (seat) {
      marker.position.set(seat.deskX, .008, seat.deskZ);
      marker.rotation.y = seat.stationYaw;
    }
  }

  function orientRim() {
    const seat = people[hovered];
    hoverRim.visible = Boolean(seat);
    if (seat) {
      hoverRim.quaternion.copy(camera.quaternion);
      hoverRim.position.copy(seat.anchor).addScaledVector(vertical, -.215).addScaledVector(view.direction, -.08);
    }
  }

  function indicate() {
    placeMark(selectedMark, selected);
    placeMark(hoverMark, hovered >= 0 ? hovered : focused);
    orientRim();
    const person = current.current.employees[focused];
    canvas.setAttribute('aria-description', person ? [person.name, person.department, person.status].join(', ') : 'Choose a desk to inspect its occupant.');
    if (!needsFrames()) draw();
  }

  function setHover(index) {
    if (index === hovered) return;
    hovered = index;
    canvas.style.cursor = gesture && pointers.size ? 'grabbing' : index < 0 ? 'grab' : 'pointer';
    current.current.onHover?.(ids[index] ?? null);
    indicate();
  }

  function pick(event) {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const radius = box.width <= 560 ? 9 : 13;
    let best = -1, closest = radius ** 2;
    projectedHeads.forEach(({ x: headX, y: headY }, index) => {
      if (headX < 0 || headX > 100 || headY < 0 || headY > 100) return;
      const dx = headX * box.width / 100 - x;
      const dy = headY * box.height / 100 - y;
      const distance = dx * dx + dy * dy;
      if (distance < closest) { best = index; closest = distance; }
    });
    if (best >= 0) return best;

    pointer.set(x / box.width * 2 - 1, 1 - y / box.height * 2);
    raycaster.setFromCamera(pointer, camera);
    closest = Infinity;
    deskBounds.forEach((bounds, index) => {
      if (!raycaster.ray.intersectBox(bounds, hit)) return;
      const distance = hit.distanceToSquared(raycaster.ray.origin);
      if (distance < closest) { best = index; closest = distance; }
    });
    return best;
  }

  function distanceBetweenPointers() {
    const [first, second] = pointers.values();
    return Math.hypot(first.x - second.x, first.y - second.y);
  }

  function pointerDown(event) {
    if (event.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) gesture = null;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      gesture = 'pinch';
      pinchDistance = distanceBetweenPointers();
      setHover(-1);
    }
  }

  function pointerUp(event) {
    if (!pointers.delete(event.pointerId)) return;
    const completedGesture = Boolean(gesture) && !pointers.size;
    if (!gesture) {
      const index = pick(event);
      if (index >= 0) current.current.onSelect?.(ids[index]);
    }
    cancelPointer(event);
    if (completedGesture) drawCamera();
    if (event.pointerType !== 'touch') setHover(pick(event));
  }

  function cancelPointer(event) {
    pointers.delete(event.pointerId);
    pinchDistance = 0;
    if (!pointers.size) {
      gesture = null;
      canvas.style.cursor = hovered < 0 ? 'grab' : 'pointer';
    }
  }

  function pointerMove(event) {
    const contact = pointers.get(event.pointerId);
    if (!contact) {
      if (event.pointerType !== 'touch' && !pointers.size) setHover(pick(event));
      return;
    }

    const dx = event.clientX - contact.x, dy = event.clientY - contact.y;
    contact.x = event.clientX;
    contact.y = event.clientY;
    const now = performance.now();
    if (pointers.size === 2) {
      const distance = distanceBetweenPointers();
      if (pinchDistance > 10 && distance > 10) view.magnify(distance / pinchDistance, now, duration(125));
      pinchDistance = distance;
      drawCamera(true);
      return;
    }

    const totalX = contact.x - contact.startX, totalY = contact.y - contact.startY;
    if (!gesture && (event.pointerType === 'touch'
      ? Math.abs(totalX) > 7 && Math.abs(totalX) > Math.abs(totalY) * 1.25
      : Math.hypot(totalX, totalY) > 5)) {
      gesture = 'orbit';
      canvas.style.cursor = 'grabbing';
      setHover(-1);
    }
    if (gesture === 'orbit') {
      view.orbit(dx, event.pointerType === 'touch' ? 0 : dy, now, duration(115));
      drawCamera(true);
    }
  }

  function pointerLeave() { setHover(-1); }

  function pinchMove(event) {
    // Keep page scrolling with one vertical finger. Take over only a two-finger gesture.
    if (event.touches.length === 2 && pointers.size === 2 && event.cancelable) event.preventDefault();
  }

  function wheel(event) {
    if (!event.ctrlKey) return;
    event.preventDefault();
    setHover(-1);
    view.magnify(Math.exp(-clamp(event.deltaY, -120, 120) * .004), performance.now(), duration(165));
    drawCamera(true);
  }

  function runCommand(action) {
    const time = action.startsWith('walk') ? 820 : 400;
    if (view.command(action, performance.now(), duration(time))) {
      setHover(-1);
      drawCamera();
    }
  }

  function keyboard(event) {
    const actions = { '+': 'zoomIn', '=': 'zoomIn', '-': 'zoomOut', '[': 'rotateLeft', ']': 'rotateRight', '0': 'reset' };
    if (actions[event.key] && !Object.hasOwn(current.current, 'cameraCommand')) {
      event.preventDefault();
      runCommand(actions[event.key]);
      return;
    }
    if (!people.length) return;
    const start = Math.max(0, focused);
    const { x, y } = projectedHeads[start] ?? { x: 0, y: 0 };
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (event.key === 'Home') focused = 0;
    else if (event.key === 'End') focused = people.length - 1;
    else if (event.key === 'Enter' || event.key === ' ') current.current.onSelect?.(ids[start]);
    else if (directions[event.key]) {
      const [dirX, dirY] = directions[event.key];
      const scaleX = canvas.clientWidth;
      const scaleY = canvas.clientHeight;
      let best = Infinity;
      focused = start;
      projectedHeads.forEach(({ x: nextX, y: nextY }, index) => {
        const dx = (nextX - x) * scaleX, dy = (nextY - y) * scaleY;
        const forward = dx * dirX + dy * dirY;
        if (forward < 1) return;
        const offset = dx * dirY - dy * dirX;
        const cost = forward + Math.abs(offset) * 2.4;
        if (cost < best) { best = cost; focused = index; }
      });
    } else return;
    event.preventDefault();
    indicate();
  }

  function focus() {
    focused = selected >= 0 ? selected : people.length ? 0 : -1;
    indicate();
  }

  function blur() {
    focused = -1;
    indicate();
  }

  function refreshActivity() {
    lastTick = 0;
    if (view.moving && motion.matches) {
      view.finish();
      if (ready) cameraChanged(performance.now(), true);
    }
    if (motion.matches) {
      pose(0, current.current.employees);
      route?.update(.55);
    }
    draw();
    schedule();
  }

  function contextLost(event) {
    event.preventDefault();
    lost = true;
    setHover(-1);
    schedule();
    current.current.onFallback?.(true);
  }

  function contextRestored() {
    lost = false;
    renderer.shadowMap.needsUpdate = true;
    current.current.onFallback?.(false);
    fit();
    refreshActivity();
  }

  const events = {
    pointerdown: pointerDown, pointerup: pointerUp, pointermove: pointerMove,
    pointerleave: pointerLeave, pointercancel: cancelPointer, lostpointercapture: cancelPointer, keydown: keyboard,
    focus, blur, webglcontextlost: contextLost, webglcontextrestored: contextRestored,
  };
  for (const [name, handler] of Object.entries(events)) canvas.addEventListener(name, handler);
  canvas.addEventListener('touchmove', pinchMove, { passive: false });
  canvas.addEventListener('wheel', wheel, { passive: false });
  motion.addEventListener('change', refreshActivity);
  document.addEventListener('visibilitychange', refreshActivity);
  const resize = new ResizeObserver(fit);
  resize.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    refreshActivity();
  });
  visibility.observe(host);

  let paused;
  function drawTransfer() {
    route?.dispose();
    route = null;
    if (transferFrom !== undefined && transferTo !== undefined && transferFrom !== transferTo) {
      route = handoff(scene, people[transferFrom].anchor, people[transferTo].anchor, camera);
      route.update(moving() ? (routeClock % 2.2) / 2.2 : .55);
      canvas.dataset.transferFrom = ids[transferFrom];
      canvas.dataset.transferTo = ids[transferTo];
    } else {
      delete canvas.dataset.transferFrom;
      delete canvas.dataset.transferTo;
    }
  }

  function sync() {
    if (disposed) return;
    const props = current.current;
    const nextSelected = employeeIndex.get(props.selectedId) ?? -1;
    const nextFramed = props.zoomed ? nextSelected : -1;
    const nextStatuses = props.employees.map(employee => employee.status).join('/');
    let changed = false;
    if (statuses !== nextStatuses) {
      statuses = nextStatuses;
      pose(clock, props.employees);
      updateCounts();
      changed = true;
    }
    if (selected !== nextSelected) {
      selected = nextSelected;
      if (document.activeElement === canvas) focused = selected;
      indicate();
      changed = true;
    }
    if (framed !== nextFramed) {
      framed = nextFramed;
      view.trackSeat(framed, performance.now(), duration(420));
      drawCamera();
      changed = true;
    }

    const command = props.cameraCommand;
    if (ready && command && command.seq !== consumed.current) {
      consumed.current = command.seq;
      runCommand(command.action);
    }

    const from = employeeIndex.get(props.transfer?.from);
    const to = employeeIndex.get(props.transfer?.to);
    if (from !== transferFrom || to !== transferTo) {
      transferFrom = from;
      transferTo = to;
      routeClock = 0;
      drawTransfer();
      changed = true;
    }
    if (changed || paused !== props.paused) {
      paused = props.paused;
      refreshActivity();
    }
  }

  fit();
  sync();
  current.current.onFallback?.(false);
  return {
    sync,
    dispose() {
      disposed = true;
      ready = false;
      schedule();
      visibility.disconnect();
      resize.disconnect();
      motion.removeEventListener('change', refreshActivity);
      document.removeEventListener('visibilitychange', refreshActivity);
      for (const [name, handler] of Object.entries(events)) canvas.removeEventListener(name, handler);
      canvas.removeEventListener('touchmove', pinchMove);
      canvas.removeEventListener('wheel', wheel);
      route?.dispose();
      releaseScene(scene);
      daylight.shadow.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export default function DepartmentScene(props) {
  const host = useRef(null);
  const office = useRef(null);
  const current = useRef(props);
  const consumed = useRef();
  current.current = props;
  // Rebuild the furniture only when seat identity, order, or department changes.
  const seating = JSON.stringify(props.employees.map(({ id, department }) => [id, department]));

  useEffect(() => {
    const entries = JSON.parse(seating);
    office.current = startOffice(host.current, current, entries.map(([id]) => id), entries.map(([, department]) => department), consumed);
    return () => {
      office.current?.dispose();
      office.current = null;
    };
  }, [seating]);
  useEffect(() => { office.current?.sync(); });

  return <div ref={host} style={{ width: '100%', height: '100%', minHeight: 0, overflow: 'hidden' }} />;
}
