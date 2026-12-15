import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { furnish } from './department-scene/furnish.js';
import { officePlan } from './department-scene/plan.js';

const clamp = THREE.MathUtils.clamp;
const direction = new THREE.Vector3(.23, 1, .83).normalize();
const vertical = new THREE.Vector3(0, 1, 0);
const framePadding = .91;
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

function handoff(scene, from, to) {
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
  // Offset the border away from the camera so it frames the central stroke.
  border.position.addScaledVector(direction, -.044);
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
      token.lookAt(token.position.clone().add(direction));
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
  scene.traverse(item => {
    if (item.isInstancedMesh) item.dispose();
    if (item.geometry) geometries.add(item.geometry);
    if (item.material) materials.add(item.material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    material.map?.dispose();
    material.dispose();
  }
}

function startOffice(host, current, ids, departments) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
  } catch {
    current.current.onFallback?.(true);
    return;
  }

  const plan = officePlan(departments);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#203238');
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 140);
  camera.position.copy(direction).multiplyScalar(48);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;outline-offset:-3px';
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', '3D office. Use arrow keys to explore desks, Home and End to move to the first or last desk, and Enter to select.');
  host.append(canvas);

  scene.add(new THREE.HemisphereLight('#f4f9ff', '#857566', 2.35));
  const daylight = new THREE.DirectionalLight('#fff0d9', 2.65);
  const span = Math.hypot(plan.width, plan.depth) / 2 + 1.9;
  daylight.position.set(-span * .59, span * 1.92, span * .76);
  daylight.castShadow = true;
  const shadowSize = host.clientWidth <= 560 ? 1024 : 1536;
  daylight.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(daylight.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: span * 3.4 });
  daylight.shadow.camera.updateProjectionMatrix();
  daylight.shadow.normalBias = .024;
  daylight.shadow.bias = -.0003;
  daylight.shadow.radius = 2;
  scene.add(daylight);

  const { people, pose } = furnish(scene, plan, ids);
  const employeeIndex = new Map(ids.map((id, i) => [id, i]));
  const selectedMark = outline(scene, selectionColor, .032);
  const hoverMark = outline(scene, focusColor, .026);
  const focusPoint = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const cameraAim = new THREE.Vector3();
  const overviewAim = new THREE.Vector3();
  const previousAim = new THREE.Vector3();
  const targetAim = new THREE.Vector3();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const projectedHeads = [];
  let aspect = 1, overviewScale = 1, viewScale = 1, previousScale = 1, targetScale = 1;
  let startedPan = 0, pan = false, frameRequest = 0, clock = 0, lastTick = 0, lastRender = 0;
  let ready = false, disposed = false, lost = false, inView = true, pointerStart = null;
  let focused = -1, hovered = -1, selected = -1, framed = -2, statuses = '';
  let transferFrom, transferTo, route = null, routeClock = 0;

  const readyToDraw = () => ready && !lost && inView && !document.hidden;
  const moving = () => !motion.matches && !current.current.paused;
  const needsFrames = () => readyToDraw() && (pan || (moving() && people.length > 0));

  function publishLayout() {
    projectedHeads.length = 0;
    const layout = people.map(({ anchor }, index) => {
      projected.copy(anchor).project(camera);
      const x = (projected.x + 1) * 50;
      const y = (1 - projected.y) * 50;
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

  function setCamera() {
    camera.position.copy(cameraAim).addScaledVector(direction, 48);
    camera.lookAt(cameraAim);
    Object.assign(camera, { left: -viewScale * aspect, right: viewScale * aspect, top: viewScale, bottom: -viewScale });
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    publishLayout();
  }

  function fitTarget() {
    const seat = people[framed];
    targetAim.copy(seat ? focusPoint.set(seat.x, .98, seat.z + .23) : overviewAim);
    targetScale = seat ? Math.min(overviewScale, Math.max(2.1, 1.72 / aspect)) : overviewScale;
  }

  function selectFrame(instant) {
    fitTarget();
    if (instant || !readyToDraw() || !moving()) {
      pan = false;
      cameraAim.copy(targetAim);
      viewScale = targetScale;
      setCamera();
    } else {
      previousAim.copy(cameraAim);
      previousScale = viewScale;
      startedPan = performance.now();
      pan = true;
    }
  }

  function fit() {
    const { width, height } = host.getBoundingClientRect();
    if (lost || !width || !height) return;
    ready = true;
    aspect = width / height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width <= 560 ? 1.35 : 1.65));
    renderer.setSize(Math.round(width), Math.round(height), false);
    // Project the raised cutaway into view space to fit both the plinth and all heads.
    const bounds = new THREE.Box3();
    for (const x of [-plan.width / 2 - .1, plan.width / 2 + .1]) {
      for (const z of [-plan.depth / 2 - .1, plan.depth / 2 + .1]) {
        for (const y of [-.59, 1.95]) {
          bounds.expandByPoint(projected.set(x, y, z).applyMatrix4(camera.matrixWorldInverse));
        }
      }
    }
    bounds.getCenter(overviewAim).applyMatrix4(camera.matrixWorld);
    bounds.getSize(projected);
    overviewScale = Math.max(projected.x / (2 * aspect), projected.y / 2) / framePadding;
    selectFrame(true);
    draw();
    schedule();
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
      if (pan) {
        const progress = clamp((now - startedPan) / 475, 0, 1);
        const easing = progress * progress * (3 - 2 * progress);
        cameraAim.lerpVectors(previousAim, targetAim, easing);
        viewScale = THREE.MathUtils.lerp(previousScale, targetScale, easing);
        pan = progress < 1;
        setCamera();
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
    if (seat) marker.position.set(seat.x, 0, seat.z);
  }

  function indicate() {
    placeMark(selectedMark, selected);
    placeMark(hoverMark, hovered >= 0 ? hovered : focused);
    const person = current.current.employees[focused];
    canvas.setAttribute('aria-description', person ? [person.name, person.department, person.status].join(', ') : 'Choose a desk to inspect its occupant.');
    if (!needsFrames()) draw();
  }

  function pick(event) {
    const box = canvas.getBoundingClientRect();
    const radius = clamp(13 / viewScale * box.height / 100, 10, 42);
    let best = -1, closest = radius ** 2;
    projectedHeads.forEach(({ x, y }, index) => {
      if (x < 0 || x > 100 || y < 0 || y > 100) return;
      const dx = (x * box.width / 100 + box.left) - event.clientX;
      const dy = (y * box.height / 100 + box.top) - event.clientY;
      const distance = dx * dx + dy * dy;
      if (distance < closest) { best = index; closest = distance; }
    });
    return best;
  }

  function pointerDown(event) {
    if (event.isPrimary && event.button === 0) pointerStart = [event.clientX, event.clientY];
  }

  function pointerUp(event) {
    const start = pointerStart;
    pointerStart = null;
    if (!start || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 9) return;
    const index = pick(event);
    if (index >= 0) current.current.onSelect?.(ids[index]);
  }

  function pointerMove(event) {
    if (event.pointerType === 'touch') return;
    const index = pick(event);
    if (index === hovered) return;
    hovered = index;
    canvas.style.cursor = hovered < 0 ? '' : 'pointer';
    indicate();
  }

  function pointerLeave() {
    pointerStart = null;
    hovered = -1;
    canvas.style.cursor = '';
    indicate();
  }

  function keyboard(event) {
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
    if (pan && !moving()) selectFrame(true);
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
    pointerleave: pointerLeave, pointercancel: pointerLeave, keydown: keyboard,
    focus, blur, webglcontextlost: contextLost, webglcontextrestored: contextRestored,
  };
  for (const [name, handler] of Object.entries(events)) canvas.addEventListener(name, handler);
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
      if (ready) selectFrame(false);
      changed = true;
    }

    const from = employeeIndex.get(props.transfer?.from);
    const to = employeeIndex.get(props.transfer?.to);
    if (from !== transferFrom || to !== transferTo) {
      transferFrom = from;
      transferTo = to;
      route?.dispose();
      route = null;
      routeClock = 0;
      if (from !== undefined && to !== undefined && from !== to) {
        route = handoff(scene, people[from].anchor, people[to].anchor);
        route.update(moving() ? 0 : .55);
        canvas.dataset.transferFrom = ids[from];
        canvas.dataset.transferTo = ids[to];
      } else {
        delete canvas.dataset.transferFrom;
        delete canvas.dataset.transferTo;
      }
      changed = true;
    }
    if (changed || paused !== props.paused) {
      paused = props.paused;
      refreshActivity();
    }
  }

  sync();
  fit();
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
      route?.dispose();
      releaseScene(scene);
      daylight.shadow.dispose();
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
  current.current = props;
  // Rebuild the furniture only when seat identity, order, or department changes.
  const seating = JSON.stringify(props.employees.map(({ id, department }) => [id, department]));

  useEffect(() => {
    const entries = JSON.parse(seating);
    office.current = startOffice(host.current, current, entries.map(([id]) => id), entries.map(([, department]) => department));
    return () => {
      office.current?.dispose();
      office.current = null;
    };
  }, [seating]);
  useEffect(() => { office.current?.sync(); });

  return <div ref={host} style={{ width: '100%', height: '100%', minHeight: 0, overflow: 'hidden' }} />;
}
