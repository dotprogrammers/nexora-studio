import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { director } from './department-scene/building/director.js';
import { lighting } from './department-scene/building/light.js';
import { areaMark, deskMark, handoff } from './department-scene/building/marks.js';
import { parts } from './department-scene/building/parts.js';
import { buildingPlan, corridor, front, pavilion, placeAt, rear, site } from './department-scene/building/program.js';
import { construct } from './department-scene/building/world.js';

const clamp = THREE.MathUtils.clamp;
const vertical = new THREE.Vector3(0, 1, 0);
const ratios = [1, .8, .64];                         // picture sharpness steps for slow devices
const walkKeys = {
  KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right',
  ArrowLeft: 'turnLeft', KeyQ: 'turnLeft', ArrowRight: 'turnRight', KeyE: 'turnRight', ShiftLeft: 'fast', ShiftRight: 'fast',
};

function releaseScene(scene) {
  const items = new Set();
  scene.traverse(item => {
    if (item.isInstancedMesh) item.dispose();
    for (const thing of [item.geometry, item.material, item.material?.map]) if (thing) items.add(thing);
  });
  for (const item of items) item.dispose();
}

function startOffice(host, current, ids, departments, consumed) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    current.current.onFallback?.(true);
    return;
  }

  const plan = buildingPlan(departments);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c9d6e2');
  scene.fog = new THREE.Fog('#c9d6e2', 90, 300);
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 1000);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .99;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab;outline-offset:-3px';
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', '3D office building. Drag to rotate, select a storey to open it, use plus or minus to zoom, and use the arrow keys and Enter to select a desk.');
  // Covers the picture while the building loads and during short jumps.
  const veil = document.createElement('div');
  veil.setAttribute('role', 'status');
  veil.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:#0b1024;color:#c4b5fd;font-size:.9rem;pointer-events:none';
  veil.textContent = 'Preparing the building…';
  host.style.position = 'relative';
  host.append(canvas, veil);
  const fade = amount => { veil.style.opacity = amount; veil.style.visibility = amount > 0 ? 'visible' : 'hidden'; };

  const light = lighting(renderer, scene, host.clientWidth <= 560);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const employeeIndex = new Map(ids.map((id, i) => [id, i]));
  const projected = new THREE.Vector3(), pointer = new THREE.Vector2(), hit = new THREE.Vector3(), lampSpot = new THREE.Vector3();
  const raycaster = new THREE.Raycaster(), surface = new THREE.Plane();
  const pointers = new Map(), held = new Set();
  const selectedMark = deskMark(scene, '#ffc180', .032), hoverMark = deskMark(scene, '#b6eee3', .026), area = areaMark(scene);
  const hoverRim = new THREE.Mesh(new THREE.RingGeometry(.233, .258, 36),
    new THREE.MeshBasicMaterial({ color: '#b6eee3', transparent: true, opacity: .92, depthWrite: false, toneMapped: false }));
  hoverRim.visible = false;
  scene.add(hoverRim);

  let world = null, view = null, people = [], heads = [], deskBounds = [];
  let gesture = null, pinchDistance = 0, pinchMiddle = null;
  let frameRequest = 0, clock = 0, lastTick = 0, lastRender = 0, sharpness = 0, slow = 0;
  let ready = false, disposed = false, lost = false, inView = true, dirty = false, lit = true;
  let focused = -1, hovered = -1, selected = -1, target = null, statuses = '', only;
  let transferFrom, transferTo, route = null, routeClock = 0;
  let reported = '', lastReport = -Infinity, lastLayout = 0, mood = null, haze = [90, 300];

  const readyToDraw = () => ready && !lost && inView && !document.hidden;
  // While the visitor is on the way, doors and elevators also move in a paused building.
  const living = () => !motion.matches && (!current.current.paused || view.busy);
  const needsFrames = () => readyToDraw() && (dirty || lit || view.moving || view.mode === 'walk' || living());
  const isWorking = index => current.current.employees[index]?.status === 'Active';
  const present = index => !only || only.has(ids[index]);

  // ---- What the page shows on top of the picture -------------------------------------------

  // Position in percent of the picture, or null when the point is behind the camera or outside.
  function project(x, y, z) {
    projected.set(x, y, z).project(camera);
    if (projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) return null;
    return { x: (projected.x + 1) * 50, y: (1 - projected.y) * 50 };
  }

  function canSee(person, index) {
    if (!present(index)) return false;
    if (view.mode === 'building') return view.direction.z > -.05;
    if (view.mode === 'level' || view.mode === 'desk') return person.level === view.level;
    return !view.busy && person.level === view.level && person.room === view.place?.id && camera.position.distanceTo(person.anchor) < 13;
  }

  // The keyboard works with the people in the picture, starting with the selected one.
  const focusable = index => heads[index] ? index : heads[selected] ? selected : heads.findIndex(Boolean);

  function publishLayout() {
    const layout = [];
    let working = 0;
    heads = people.map((person, index) => {
      const spot = canSee(person, index) ? project(person.anchor.x, person.anchor.y, person.anchor.z) : null;
      if (spot) {
        layout.push({ id: ids[index], ...spot });
        if (isWorking(index)) working++;
      }
      return spot;
    });
    canvas.dataset.people = layout.length;
    canvas.dataset.working = working;
    if (document.activeElement === canvas) focused = focusable(focused);
    if (view.mode === 'level') {
      const { y } = plan.levels[view.level];
      for (const room of plan.stops) {
        if (room.level !== view.level || room.outdoor) continue;
        const spot = project(room.x, y + 1.5, room.type === 'hall' ? 0 : corridor[1] + .3);
        if (spot) layout.push({ id: 'room:' + room.id, ...spot });
      }
    }
    current.current.onLayout?.(layout);
  }

  function report(now, settled) {
    canvas.dataset.still = String(!view.busy);
    const state = view.state(), signature = JSON.stringify(state);
    if (signature === reported || (!settled && now - lastReport < 105)) return;
    reported = signature;
    lastReport = now;
    canvas.dataset.mode = state.mode;
    canvas.dataset.level = state.level === null ? '' : plan.levels[state.level].id;
    canvas.dataset.room = state.room ?? '';
    canvas.style.touchAction = state.position ? 'none' : 'pan-y';
    current.current.onCameraChange?.(state);
  }

  // Storeys, light, fog and labels that belong to the new camera position.
  function cameraChanged(now, settled = false) {
    if (view.dress()) {
      const inside = view.mode !== 'building' && !(view.eyeLevel && view.level === 0 && camera.position.z > front);
      if (inside) light.aim(0, plan.levels[view.level].y, 0, plan.half + 2);
      else light.aim(0, 9, 5, 46);
      setTarget(null);
    }
    const place = view.place, next = place ? parts.rooms[place.type]?.mood ?? null : null;
    if (next !== mood) { mood = next; light.mood(mood ?? {}); lit = true; }
    if (place?.height) lampSpot.set(place.x, plan.levels[place.level].y + Math.min(2.8, place.height - .6), place.z);
    else lampSpot.copy(camera.position);
    const away = view.eyeLevel ? 0 : Math.max(0, camera.position.distanceTo(projected.set(0, 8, 0)) - 30);
    scene.fog.near = haze[0] + away;
    scene.fog.far = haze[1] + away * 1.5;
    if (route) { route.group.visible = !view.eyeLevel && [transferFrom, transferTo].every(index => canSee(people[index], index)); route.faceCamera(); }
    // Labels at eye level appear when the visitor stands still.
    if (settled || !view.eyeLevel || now - lastLayout > 240) { lastLayout = now; publishLayout(); }
    indicate(false);
    report(now, settled);
  }

  // ---- Picture -----------------------------------------------------------------------------

  function fit() {
    const { width, height } = host.getBoundingClientRect();
    if (lost || !view || !width || !height) return;
    ready = true;
    const small = width <= 560;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.35 : 1.65) * ratios[sharpness]);
    renderer.setSize(Math.round(width), Math.round(height), false);
    view.resize(width, height, parseFloat(getComputedStyle(host).getPropertyValue('--headroom')) || 0);
    refresh();
  }

  // Show a change that needs no animation.
  function refresh() {
    if (!ready) return;
    cameraChanged(performance.now(), !view.moving);
    dirty = true;
    if (readyToDraw()) renderer.render(scene, camera);
    schedule();
  }

  function steer() {
    const stick = view.mode === 'walk' ? current.current.joystick?.current : null, { input } = view;
    const key = name => held.has(name) ? 1 : 0;
    input.x = clamp(key('right') - key('left') + (stick?.x ?? 0), -1, 1);
    input.y = clamp(key('ahead') - key('back') + (stick?.y ?? 0), -1, 1);
    input.turn = key('turnRight') - key('turnLeft');
    input.fast = held.has('fast');
  }

  // Keep the walk smooth on slow devices: lower the sharpness when frames take too long.
  function watchSpeed(elapsed) {
    slow = elapsed > .034 ? slow + 1 : Math.max(0, slow - .5);
    if (slow < 40 || sharpness === ratios.length - 1) return;
    slow = 0;
    sharpness++;
    fit();
  }

  function animate(now) {
    frameRequest = 0;
    if (!needsFrames()) return;
    const quick = view.moving || pointers.size > 0;
    if (quick || now - lastRender >= (host.clientWidth <= 560 ? 39 : 31)) {
      const delta = Math.min(.1, Math.max(0, (now - lastTick) / 1000));
      lastTick = lastRender = now;
      steer();
      const wasBusy = view.busy, moved = view.advance(delta), alive = living();
      if (alive) {
        clock += delta;
        world.update(clock, delta, isWorking);
        if (route) route.update(((routeClock += delta) % 2.2) / 2.2);
      } else if (moved && view.eyeLevel) world.update(clock, delta, isWorking);   // doors still open for the visitor
      if (moved || dirty || wasBusy !== view.busy) cameraChanged(now, !view.moving && !pointers.size);
      lit = light.update(motion.matches ? 10 : delta, lampSpot);
      if (moved || dirty || alive || lit) renderer.render(scene, camera);
      if (quick && moved) watchSpeed(delta);
      dirty = false;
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
    }
    if (!frameRequest) lastTick = 0;
  }

  // ---- Marks and picking -------------------------------------------------------------------

  function indicate(redraw = true) {
    const seen = index => people[index] && !view?.eyeLevel && canSee(people[index], index) ? people[index] : null;
    selectedMark.place(seen(selected));
    hoverMark.place(seen(hovered >= 0 ? hovered : focused));
    const person = seen(hovered);
    hoverRim.visible = Boolean(person);
    if (person) {
      hoverRim.quaternion.copy(camera.quaternion);
      hoverRim.position.copy(person.anchor).addScaledVector(vertical, -.215).addScaledVector(view.direction, -.08);
    }
    const employee = !view?.eyeLevel && current.current.employees[focused];
    canvas.setAttribute('aria-description', view?.eyeLevel ? 'Drag to look around.' : employee ? [employee.name, employee.department, employee.status].join(', ') : 'Choose a desk to inspect its occupant.');
    if (redraw && ready && !needsFrames()) renderer.render(scene, camera);
  }

  function setHover(index) {
    if (index === hovered) return;
    hovered = index;
    current.current.onHover?.(ids[index] ?? null);
    indicate();
  }

  // The storey or room under the pointer gets a lit frame.
  function setTarget(next) {
    const key = item => item && [item.level, item.room].join('/');
    if (key(next) === key(target)) return;
    target = next;
    if (!target) area.hide();
    else if (target.room) {
      const room = plan.stops.find(item => item.id === target.room), { y } = plan.levels[room.level];
      if (room.outdoor) area.show(room.x, .1, room.z, room.width, room.depth, true, .16);
      else area.show(room.x, y + .1, room.z, room.width - .1, room.depth - .1, true, .07);
    } else {
      const level = plan.levels[target.level], height = level.roof ? 1.2 : level.height;
      area.show(0, level.y + height / 2 - (level.roof ? 0 : .17), front + .12, plan.half * 2 + .3, height, false, .12);
    }
    if (ready && !needsFrames()) renderer.render(scene, camera);
  }

  function aimRay(event) {
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    pointer.set(x / box.width * 2 - 1, 1 - y / box.height * 2);
    raycaster.setFromCamera(pointer, camera);
    return { x, y, box };
  }

  function pick(event) {
    const { x, y, box } = aimRay(event);
    let best = -1, closest = (box.width <= 560 ? 9 : 13) ** 2;
    heads.forEach((head, index) => {
      if (!head) return;
      const distance = (head.x * box.width / 100 - x) ** 2 + (head.y * box.height / 100 - y) ** 2;
      if (distance < closest) { best = index; closest = distance; }
    });
    if (best >= 0) return best;
    closest = Infinity;
    deskBounds.forEach((bounds, index) => {
      if (!heads[index] || !raycaster.ray.intersectBox(bounds, hit)) return;
      const distance = hit.distanceToSquared(raycaster.ray.origin);
      if (distance < closest) { best = index; closest = distance; }
    });
    return best;
  }

  const crossing = (normal, distance) => raycaster.ray.intersectPlane(surface.set(normal, distance), hit);
  // After aimRay: the storey (from outside), the room (on an opened storey) or the gate under the pointer.
  function placeUnder() {
    if (view.mode === 'level') {
      const { y } = plan.levels[view.level];
      if (!crossing(vertical, -y - .1)) return null;
      const room = Math.abs(hit.x) <= plan.half && hit.z >= rear && placeAt(plan, view.level, hit.x, hit.z);
      return room ? { level: view.level, room: room.id } : null;
    }
    if (view.mode !== 'building' || view.direction.z < .05) return null;
    if (crossing(projected.set(0, 0, 1), -front) && Math.abs(hit.x) <= plan.half && hit.y > 0 && hit.y < plan.roof + 1) {
      return { level: Math.min(plan.levels.length - 1, plan.levels.findLastIndex(level => hit.y >= level.y)), room: null };
    }
    if (crossing(vertical, -plan.roof) && Math.abs(hit.x) <= plan.half && hit.z > rear && hit.z < front) return { level: plan.levels.length - 1, room: null };
    if (crossing(vertical, 0) && Math.abs(hit.x) < 13 && hit.z > pavilion.front && hit.z < site.gate + 4) return { level: 0, room: hit.z > 22.5 ? 'gate' : 'forecourt' };
    return null;
  }

  // ---- Input -------------------------------------------------------------------------------

  const spread = () => { const [a, b] = pointers.values(); return Math.hypot(a.x - b.x, a.y - b.y); };
  const middle = () => { const [a, b] = pointers.values(); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const cursor = () => {
    canvas.style.cursor = gesture && pointers.size ? 'grabbing' : hovered >= 0 || target ? 'pointer' : view?.eyeLevel ? 'move' : 'grab';
  };

  function hover(event) {
    const index = pick(event);
    setHover(index);
    setTarget(index < 0 ? placeUnder() : null);
    cursor();
  }

  function pointerDown(event) {
    if (!ready || event.button > 2 || pointers.size >= 2) return;
    if (!pointers.size) gesture = null;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, slide: event.button > 0 || event.shiftKey });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      gesture = 'pinch';
      pinchDistance = spread();
      pinchMiddle = middle();
      setHover(-1);
    }
  }

  function pointerUp(event) {
    const contact = pointers.get(event.pointerId);
    if (!pointers.delete(event.pointerId)) return;
    const moved = Boolean(gesture);
    if (!moved && !contact.slide) {
      const index = pick(event);
      if (index >= 0) current.current.onSelect?.(ids[index]);
      else if (view.mode === 'walk') {
        const { y } = plan.levels[view.level];
        const tapped = crossing(vertical, -y) && hit.distanceTo(raycaster.ray.origin) < 16 && view.walkTowards(hit.x, hit.z);
        if (tapped && motion.matches) arrived();
      } else {
        const place = placeUnder();
        setTarget(null);
        if (place) current.current.onPlace?.(place);
      }
    }
    cancelPointer(event);
    if (moved && !pointers.size) refresh();
    if (event.pointerType !== 'touch') hover(event);
    schedule();
  }

  function cancelPointer(event) {
    pointers.delete(event.pointerId);
    pinchDistance = 0;
    if (!pointers.size) gesture = null;
    if (view) cursor();
  }

  function pointerMove(event) {
    if (!ready) return;
    const contact = pointers.get(event.pointerId);
    if (!contact) {
      if (event.pointerType !== 'touch' && !pointers.size && !view.busy) hover(event);
      return;
    }
    const dx = event.clientX - contact.x, dy = event.clientY - contact.y, height = canvas.clientHeight;
    contact.x = event.clientX;
    contact.y = event.clientY;
    if (pointers.size === 2) {
      const distance = spread(), centre = middle();
      if (pinchDistance > 10 && distance > 10) view.magnify(distance / pinchDistance);
      view.slide((centre.x - pinchMiddle.x) / height, (centre.y - pinchMiddle.y) / height);
      pinchDistance = distance;
      pinchMiddle = centre;
    } else {
      const totalX = contact.x - contact.startX, totalY = contact.y - contact.startY, touch = event.pointerType === 'touch';
      // One vertical finger scrolls the page, except at eye level.
      if (!gesture && (touch && !view.eyeLevel ? Math.abs(totalX) > 7 && Math.abs(totalX) > Math.abs(totalY) * 1.25 : Math.hypot(totalX, totalY) > 5)) {
        gesture = 'drag';
        setHover(-1);
        setTarget(null);
        cursor();
      }
      if (!gesture) return;
      if (contact.slide) view.slide(dx / height, dy / height);
      else view.drag(dx, touch && !view.eyeLevel ? 0 : dy);
    }
    dirty = true;
    schedule();
  }

  function pinchMove(event) {
    // Keep page scrolling with one vertical finger. Take over only a two-finger gesture.
    if (event.touches.length === 2 && pointers.size === 2 && event.cancelable) event.preventDefault();
  }

  function wheel(event) {
    // The page keeps the plain wheel, except in the full-screen view, where nothing scrolls.
    if (!ready || !event.ctrlKey && !host.closest('.fo-expanded')) return;
    event.preventDefault();
    setHover(-1);
    view.magnify(Math.exp(-clamp(event.deltaY, -120, 120) * (event.ctrlKey ? .004 : .0016)));
    dirty = true;
    schedule();
  }

  // In a still picture, the doors and the people nearby have to fit the new place at once.
  function arrived() {
    if (motion.matches) { world.update(clock, 0, isWorking); world.update(clock, 1, isWorking); }
    refresh();
  }

  function runCommand(action, value) {
    const done = action === 'desk' ? view.command('desk', value, employeeIndex.get(value)) : view.command(action, value);
    if (!done) return;
    setHover(-1);
    setTarget(null);
    held.clear();
    arrived();
  }

  function keyboard(event) {
    if (!ready || event.defaultPrevented) return;
    const actions = { '+': 'zoomIn', '=': 'zoomIn', '-': 'zoomOut', '[': 'rotateLeft', ']': 'rotateRight', '0': 'reset' };
    const tour = view.mode === 'tour' && { ArrowLeft: 'rotateLeft', ArrowRight: 'rotateRight' }[event.key];
    if (tour || actions[event.key] && !Object.hasOwn(current.current, 'cameraCommand')) {
      event.preventDefault();
      runCommand(tour || actions[event.key]);
      return;
    }
    if (view.eyeLevel || !people.length) return;
    const seen = heads.map((head, index) => head ? index : -1).filter(index => index >= 0);
    if (!seen.length) return;
    const start = focusable(focused);
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (event.key === 'Home') focused = seen[0];
    else if (event.key === 'End') focused = seen.at(-1);
    else if (event.key === 'Enter' || event.key === ' ') current.current.onSelect?.(ids[start]);
    else if (directions[event.key]) {
      const [dirX, dirY] = directions[event.key], { x, y } = heads[start];
      let best = Infinity;
      focused = start;
      for (const index of seen) {
        const dx = (heads[index].x - x) * canvas.clientWidth, dy = (heads[index].y - y) * canvas.clientHeight;
        const forward = dx * dirX + dy * dirY, cost = forward + Math.abs(dx * dirY - dy * dirX) * 2.4;
        if (forward >= 1 && cost < best) { best = cost; focused = index; }
      }
    } else return;
    event.preventDefault();
    indicate();
  }

  // Walking keys work without a click on the picture first, but never while the visitor types.
  function walkKey(event) {
    const name = walkKeys[event.code];
    if (event.type === 'keyup') { held.delete(name); return; }
    if (!name || view?.mode !== 'walk' || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest?.('input,textarea,select,dialog,[contenteditable]')) return;
    if (name !== 'fast') event.preventDefault();
    held.add(name);
    steer();
    schedule();
  }
  const releaseKeys = () => held.clear();

  function focus() {
    focused = focusable(selected);
    indicate();
  }
  function blur() { focused = -1; indicate(); }
  function pointerLeave() { setHover(-1); setTarget(null); }

  // ---- Changes from the page ---------------------------------------------------------------

  function refreshActivity() {
    lastTick = 0;
    if (!ready) return;
    if (motion.matches) {
      view.command('walkPause');
      if (view.busy) view.finish();
      world.update(clock, 0, isWorking);
      route?.update(.55);
      cameraChanged(performance.now(), true);
    }
    if (readyToDraw()) renderer.render(scene, camera);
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

  function drawTransfer() {
    route?.dispose();
    route = null;
    delete canvas.dataset.transferFrom;
    delete canvas.dataset.transferTo;
    if (transferFrom === undefined || transferTo === undefined || transferFrom === transferTo) return;
    route = handoff(scene, people[transferFrom].anchor, people[transferTo].anchor, camera);
    route.group.visible = !view.eyeLevel && [transferFrom, transferTo].every(index => canSee(people[index], index));
    route.update(living() ? (routeClock % 2.2) / 2.2 : .55);
    canvas.dataset.transferFrom = ids[transferFrom];
    canvas.dataset.transferTo = ids[transferTo];
  }

  let paused;
  function sync() {
    if (disposed || !ready) return;
    const props = current.current;
    const nextStatuses = props.employees.map(employee => employee.status).join('/');
    let changed = false;
    if (statuses !== nextStatuses) {
      statuses = nextStatuses;
      publishLayout();
      indicate(false);
      changed = true;
    }
    if (only !== props.only) {
      only = props.only;
      world.seatOnly(present);
      renderer.shadowMap.needsUpdate = true;
      cameraChanged(performance.now(), true);
      changed = true;
    }
    const nextSelected = employeeIndex.get(props.selectedId) ?? -1;
    if (selected !== nextSelected) {
      selected = nextSelected;
      if (document.activeElement === canvas) focused = focusable(selected);
      indicate();
      changed = true;
    }
    const command = props.cameraCommand;
    if (command && command.seq !== consumed.current) {
      consumed.current = command.seq;
      runCommand(command.action, command.value);
    }
    const from = employeeIndex.get(props.transfer?.from), to = employeeIndex.get(props.transfer?.to);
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

  // ---- Start and stop ----------------------------------------------------------------------

  const events = {
    pointerdown: pointerDown, pointerup: pointerUp, pointermove: pointerMove, pointerleave: pointerLeave,
    pointercancel: cancelPointer, lostpointercapture: cancelPointer, contextmenu: event => event.preventDefault(),
    keydown: keyboard, focus, blur, webglcontextlost: contextLost, webglcontextrestored: contextRestored,
  };
  for (const [name, handler] of Object.entries(events)) canvas.addEventListener(name, handler);
  canvas.addEventListener('touchmove', pinchMove, { passive: false });
  canvas.addEventListener('wheel', wheel, { passive: false });
  document.addEventListener('keydown', walkKey);
  document.addEventListener('keyup', walkKey);
  window.addEventListener('blur', releaseKeys);
  motion.addEventListener('change', refreshActivity);
  document.addEventListener('visibilitychange', refreshActivity);
  const resize = new ResizeObserver(fit);
  resize.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    refreshActivity();
  });
  visibility.observe(host);

  function open(result) {
    world = result;
    people = world.people;
    deskBounds = people.map(({ deskX, deskZ, stationYaw, y }) => new THREE.Box3(new THREE.Vector3(-.83, .045, -.43), new THREE.Vector3(.83, 1.78, 1.08))
      .applyMatrix4(new THREE.Matrix4().makeRotationY(stationYaw).setPosition(deskX, y, deskZ)));
    haze = [scene.fog.near, scene.fog.far];
    veil.textContent = '';
    view = director(camera, world, { calm: () => motion.matches, fade });
    world.update(0, 0, isWorking);
    fade(0);
    fit();
    sync();
    light.settle(lampSpot);
    refresh();
    current.current.onFallback?.(false);
  }

  // Build a little at a time, so the page stays responsive.
  const work = construct(scene, plan, ids, parts, (error, name) => console.error('Could not build ' + name, error));
  let builder = setTimeout(function build() {
    const until = performance.now() + 24;
    let state;
    try {
      do state = work.next(); while (!state.done && performance.now() < until);
      if (state.done) { open(state.value); return; }
    } catch (error) {
      // Without the building, the page shows the department map.
      console.error('Could not open the building', error);
      ready = false;
      veil.textContent = '';
      current.current.onFallback?.(true);
      return;
    }
    veil.textContent = 'Preparing the building… ' + Math.round(state.value * 100) + '%';
    builder = setTimeout(build);
  });

  return {
    sync,
    dispose() {
      disposed = true;
      ready = false;
      clearTimeout(builder);
      if (frameRequest) cancelAnimationFrame(frameRequest);
      visibility.disconnect();
      resize.disconnect();
      motion.removeEventListener('change', refreshActivity);
      document.removeEventListener('visibilitychange', refreshActivity);
      document.removeEventListener('keydown', walkKey);
      document.removeEventListener('keyup', walkKey);
      window.removeEventListener('blur', releaseKeys);
      for (const [name, handler] of Object.entries(events)) canvas.removeEventListener(name, handler);
      canvas.removeEventListener('touchmove', pinchMove);
      canvas.removeEventListener('wheel', wheel);
      route?.dispose();
      releaseScene(scene);
      world?.dispose();
      light.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      veil.remove();
    },
  };
}

export default function DepartmentScene(props) {
  const host = useRef(null);
  const office = useRef(null);
  const current = useRef(props);
  const consumed = useRef();
  current.current = props;
  // Rebuild only when seat identity, order, or department changes.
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
