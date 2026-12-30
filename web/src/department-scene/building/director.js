import * as THREE from 'three';
import { eye, front, nearestNode, pavilion, placeAt, rear, routeBetween, shaft, site } from './program.js';

// The camera. There are five ways to look at the building:
//   building  orbit around the whole building
//   level     orbit above one storey, with the storeys above it lifted off
//   desk      close to one workstation
//   tour      guided walkthrough at eye level, stop by stop, with elevator rides
//   walk      free walk with keys, drag, joystick or a click on the floor
const { clamp, degToRad, lerp, radToDeg } = THREE.MathUtils;
const orbitFov = 38, padding = .94;
const homeYaw = .16;
const rest = 3.4;                                   // seconds at each view of the guided walkthrough
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const ease = t => t * t * (3 - 2 * t);
// Speed up, keep walking, slow down.
const pace = t => { const a = .2, v = 1 / (1 - a); return t < a ? v * t * t / 2 / a : t < 1 - a ? v * (t - a / 2) : 1 - v * (1 - t) ** 2 / 2 / a; };
const far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const between = (a, b, t) => a.map((value, i) => lerp(value, b[i], t));

// A walking line through points [x, floor, z], with rounded corners.
function walkingLine(points) {
  const line = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [before, corner, after] = points.slice(i - 1, i + 2), a = far(before, corner), b = far(corner, after);
    if (a < .01 || b < .01) continue;
    const reach = Math.min(.9, a / 2, b / 2), from = between(corner, before, reach / a), to = between(corner, after, reach / b);
    for (let j = 0; j <= 6; j++) line.push(between(between(from, corner, j / 6), between(corner, to, j / 6), j / 6));
  }
  line.push(points.at(-1));
  const marks = [0];
  for (let i = 1; i < line.length; i++) marks.push(marks[i - 1] + far(line[i - 1], line[i]));
  return {
    length: marks.at(-1),
    at(distance) {
      let i = 1;
      while (i < line.length - 1 && marks[i] < distance) i++;
      const part = marks[i] - marks[i - 1];
      return between(line[i - 1], line[i], part ? clamp((distance - marks[i - 1]) / part, 0, 1) : 1);
    },
  };
}

// calm(): true when the visitor prefers reduced motion. fade(amount): cover the picture during a jump.
export function director(camera, world, { calm, fade }) {
  const { plan, parts, people } = world;
  const radial = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), offset = new THREE.Vector3(), forward = new THREE.Vector3();
  const visitor = new THREE.Vector3();
  const half = plan.half, slope = Math.tan(degToRad(orbitFov / 2));
  const me = { x: site.walk, y: eye, z: site.street, yaw: Math.PI, pitch: 0 };
  const input = { x: 0, y: 0, turn: 0, fast: false }, speed = { x: 0, z: 0 };
  let mode = 'building', level = null, desk = -1, aspect = 1, covered = 0;
  let zoom = 1, turn = 0, tilt = 0, lens = 1, stroke = 0;
  const pan = new THREE.Vector2();
  let pose = null, tween = null;                    // orbit
  let steps = [], stop = 0, shot = 0, shots = [], playing = false, waited = 0, riding = null, reserved = false;   // eye level
  camera.rotation.order = 'YXZ';

  const atEye = () => mode === 'tour' || mode === 'walk';
  const storeyAt = height => plan.levels.findLastIndex(item => height - eye + 1.2 >= item.y);
  const eyeFov = () => clamp(aspect < 1 ? 74 : 66 - (aspect - 1) * 3, 56, 74) / lens;
  const outside = (x, z) => z > pavilion.front || z < rear || Math.abs(x) > half || (z > front && Math.abs(x) > pavilion.half);
  const floorAt = (index, x, z) => index === 0 && outside(x, z) ? site.level : plan.levels[index].y;

  // ---- Orbit -------------------------------------------------------------------------------

  // What has to fit in the picture, and the point the camera turns around.
  function subject() {
    if (mode === 'building') {
      const corners = [];
      for (const x of [-half - .6, half + .6]) for (const z of [rear, front]) for (const y of [0, plan.roof + 2.2]) corners.push([x, y, z]);
      for (const x of [-9, 9]) corners.push([x, 0, site.gate + 1.5]);
      return { corners, middle: [0, plan.roof * .42, 4], pitch: aspect < 1 ? .3 : .27, low: .06, high: 1.35 };
    }
    const { y } = plan.levels[level], corners = [];
    for (const x of [-half - .3, half + .3]) for (const z of [rear - .2, level ? front + .3 : pavilion.front]) for (const h of [-.3, 1.5]) corners.push([x, y + h, z]);
    return { corners, middle: [0, y + .4, level ? 0 : 1], pitch: aspect < 1 ? 1.12 : .86, low: .3, high: 1.5 };
  }

  function axes(yaw, pitch) {
    forward.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    up.crossVectors(forward, right);
  }

  // The closest distance that shows every corner, and the shift that centres them.
  function fit(corners, middle, yaw, pitch) {
    axes(yaw, pitch);
    let near = 1, distance = 1;
    const spots = corners.map(corner => {
      offset.fromArray(corner).sub(middle);
      const z = offset.dot(forward), x = offset.dot(right) / (slope * aspect), y = offset.dot(up) / slope;
      near = Math.max(near, z + .11);
      distance = Math.max(distance, z + Math.abs(x) / padding, z + Math.abs(y) / padding / (1 - covered));
      return { x, y, z };
    });
    let shiftX = 0, shiftY = 0;
    for (let i = 0; i < 16; i++) {
      const guess = i === 15 ? distance : (near + distance) / 2;
      let left = Infinity, most = -Infinity, bottom = Infinity, top = -Infinity;
      for (const spot of spots) {
        const depth = guess - spot.z, x = spot.x / depth, y = spot.y / depth;
        left = Math.min(left, x); most = Math.max(most, x);
        bottom = Math.min(bottom, y); top = Math.max(top, y);
      }
      shiftX = (left + most) / 2;
      shiftY = (bottom + top) / 2 + covered;
      if (Math.max(most - left, (top - bottom) / (1 - covered)) <= 2 * padding) distance = guess;
      else near = guess;
    }
    return { distance, shiftX, shiftY };
  }

  function orbitGoal() {
    const seat = mode === 'desk' && people[desk];
    if (seat) {
      return { aim: new THREE.Vector3(seat.x, seat.y + 1.01, seat.z + .16), yaw: .25 + turn, pitch: clamp(.63 + tilt, .22, 1.35),
        distance: Math.max(3.6, Math.max(4.7, 4.1 / aspect) / zoom), zoom, shiftX: 0, shiftY: 0 };
    }
    const { corners, middle, pitch: base, low, high } = subject();
    const yaw = homeYaw + turn, pitch = clamp(base + tilt, low, high), aim = new THREE.Vector3(...middle);
    const { distance, shiftX, shiftY } = fit(corners, aim, yaw, pitch), share = clamp(1 / zoom, .3, 1.2);
    aim.addScaledVector(right, pan.x).addScaledVector(up, pan.y);
    return { aim, yaw, pitch, distance: distance / zoom, zoom, shiftX: shiftX * share, shiftY: shiftY * share };
  }

  function showOrbit(next) {
    pose = next;
    world.context.visitor = null;
    axes(pose.yaw, pose.pitch);
    radial.copy(forward);
    camera.position.copy(pose.aim).addScaledVector(radial, pose.distance);
    camera.lookAt(pose.aim);
    camera.fov = orbitFov;
    camera.near = clamp(pose.distance * .1, .15, 9);
    camera.setViewOffset(aspect, 1, pose.shiftX * aspect / 2, -pose.shiftY / 2, aspect, 1);
    camera.updateMatrixWorld();
  }

  function orbitTo(seconds) {
    const end = orbitGoal();
    if (!pose || !seconds || calm()) { tween = null; showOrbit(end); return; }
    tween = { seconds, passed: 0, start: pose, end };
  }

  function orbitStep(delta) {
    const { seconds, start, end } = tween, mix = ease(Math.min(1, (tween.passed += delta) / seconds));
    if (mix >= 1) { tween = null; showOrbit(end); return; }
    const next = { aim: start.aim.clone().lerp(end.aim, mix), yaw: start.yaw + wrap(end.yaw - start.yaw) * mix };
    for (const key of ['pitch', 'distance', 'zoom', 'shiftX', 'shiftY']) next[key] = lerp(start[key], end[key], mix);
    showOrbit(next);
  }

  // ---- Eye level ---------------------------------------------------------------------------

  // Doors, gates and people react to context.visitor.
  function showEye() {
    world.context.visitor = visitor.set(me.x, me.y, me.z);
    camera.position.copy(visitor);
    camera.rotation.set(me.pitch, me.yaw + Math.PI, 0);
    camera.fov = eyeFov();
    camera.near = .08;
    camera.clearViewOffset();
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    radial.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw));
  }

  // The views of a room, in world coordinates.
  function viewsOf(room) {
    const tour = parts.rooms[room.type]?.tour, list = typeof tour === 'function' ? tour(room) : tour;
    const { y } = plan.levels[room.level];
    return (list?.length ? list : [{ eye: [room.doorway ?? 0, eye, -3.4], look: [0, 1.3, 1.5] }]).map(({ eye: at, look, text }) => {
      const [dx, dy, dz] = look.map((value, i) => value - at[i]);
      return { x: room.x + at[0], y: y + at[1], z: room.z + at[2], yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), text: text ?? room.text };
    });
  }

  function face(yaw, pitch, delta) {
    const step = wrap(yaw - me.yaw) * (1 - Math.exp(-delta * 5.5)), most = delta * 2.7;
    me.yaw = wrap(me.yaw + clamp(step, -most, most));
    me.pitch += (pitch - me.pitch) * (1 - Math.exp(-delta * 5));
  }
  const settleAt = ({ x, y, z, yaw, pitch }) => Object.assign(me, { x, y, z, yaw, pitch });

  // Each movement is a list of steps. finish() jumps to the end of a step.
  // holds: the step decides by itself where the camera is, or keeps the old picture.
  const act = work => ({ update() { work(); return true; }, finish: work });

  function align(target, seconds) {
    let start = null, passed = 0;
    return {
      update(delta) {
        start ??= { ...me };
        const mix = ease(Math.min(1, (passed += delta) / seconds));
        for (const key of ['x', 'y', 'z', 'pitch']) me[key] = lerp(start[key], target[key] ?? start[key], mix);
        me.yaw = wrap(start.yaw + wrap(target.yaw - start.yaw) * mix);
        return mix >= 1;
      },
      finish() { settleAt({ ...me, ...target }); },
    };
  }

  // Walk along points and look where you are going, then at the target.
  function stroll(points, target = null, quick = 1) {
    let line = null, seconds = 0, passed = 0;
    const last = points.at(-1);
    return {
      update(delta) {
        if (!line) {
          line = walkingLine([[me.x, me.y - eye, me.z], ...points]);
          seconds = (.7 + line.length / (3.9 + line.length * .11)) / quick;
        }
        const distance = pace(Math.min(1, (passed += delta) / seconds)) * line.length, left = line.length - distance;
        const [x, floor, z] = line.at(distance), ahead = line.at(Math.min(line.length, distance + 2.1));
        Object.assign(me, { x, y: floor + eye, z });
        const mix = target ? ease(clamp(1 - left / 3.4, 0, 1)) : 0;
        const heading = far(ahead, [x, 0, z]) > .25 ? Math.atan2(ahead[0] - x, ahead[2] - z) : target?.yaw ?? me.yaw;
        face(heading + wrap((target?.yaw ?? heading) - heading) * mix, (target?.pitch ?? 0) * mix, delta);
        return passed >= seconds;
      },
      finish() { Object.assign(me, { x: last[0], y: last[1] + eye, z: last[2] }, target ? { yaw: target.yaw, pitch: target.pitch } : null); },
    };
  }

  // Cover the picture, change the position, show it again.
  function cut(change) {
    let passed = 0, changed = false;
    return {
      get holds() { return !changed; },
      update(delta) {
        passed += delta;
        if (!changed) {
          fade(Math.min(1, passed / .2));
          if (passed >= .2) { change(); changed = true; passed = 0; }
          return false;
        }
        fade(1 - Math.min(1, passed / .3));
        return passed >= .3;
      },
      finish() { if (!changed) change(); fade(0); },
    };
  }

  // Fly between an outside view and eye level.
  function fly(change, seconds) {
    const snap = () => ({ position: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov, near: camera.near,
      x: camera.view?.enabled ? camera.view.offsetX : 0, y: camera.view?.enabled ? camera.view.offsetY : 0 });
    let start = null, end = null, passed = 0;
    return {
      holds: true, flight: true,
      update(delta) {
        if (!start) {
          start = snap();
          change();
          end = snap();
        }
        const mix = ease(Math.min(1, (passed += delta) / seconds));
        if (mix >= 1) { change(); return true; }
        camera.position.lerpVectors(start.position, end.position, mix);
        camera.quaternion.slerpQuaternions(start.turn, end.turn, mix);
        camera.fov = lerp(start.fov, end.fov, mix);
        camera.near = Math.min(start.near, end.near);
        camera.setViewOffset(aspect, 1, lerp(start.x, end.x, mix), lerp(start.y, end.y, mix), aspect, 1);
        camera.updateMatrixWorld();
        return false;
      },
      finish: change,
    };
  }

  function until(ready, limit, otherwise) {
    let passed = 0;
    return { update(delta) { if (ready()) return true; if ((passed += delta) < limit) return false; otherwise(); return true; }, finish: otherwise };
  }

  // Go around furniture, and skip network points that a straight walk does not need.
  function tidy(index, points) {
    const area = world.area(index), flat = point => [point[0], point[2]], list = [...points];
    while (list.length > 2 && area.clear(flat(list[0]), flat(list[2]))) list.splice(1, 1);
    while (list.length > 2 && area.clear(flat(list.at(-1)), flat(list.at(-3)))) list.splice(-2, 1);
    const result = [];
    for (let i = 1; i < list.length; i++) {
      const from = list[i - 1], to = list[i];
      if (!area.clear(flat(from), flat(to))) for (const [x, z] of area.path(flat(from), flat(to))?.slice(1, -1) ?? []) result.push([x, floorAt(index, x, z), z]);
      result.push(to);
    }
    return result;
  }

  // The left elevator serves the visitor from the call until they walk out, or change their mind.
  function callLift(index) {
    if (!world.lifts) return;
    reserved = true;
    world.lifts.call(index);
  }
  function leaveLift() {
    riding = null;
    if (reserved) world.lifts.release();
    reserved = false;
  }

  // Walk into the glass elevator, turn to the atrium, ride and walk out.
  function ride(from, to) {
    const { lifts } = world, goal = plan.levels[to], door = shaft.rear - .95, middle = (shaft.front + shaft.rear) / 2 + .15;
    if (!lifts) return [cut(() => { level = to; Object.assign(me, { x: -shaft.x, y: goal.y + eye, z: door, yaw: Math.PI }); })];
    const car = lifts.visitor, open = index => !car.moving && car.doors > .9 && Math.abs(car.y - plan.levels[index].y) < .05;
    let away = false;
    return [
      act(() => { if (!reserved) callLift(from); }),
      until(() => open(from), 4, () => lifts.snap(from)),
      act(() => { riding = { from, to }; }),
      stroll([[-shaft.x, plan.levels[from].y, middle]], null, 1.2),
      {
        update(delta) {
          if (!away) { away = true; lifts.ride(to); return false; }
          me.y = car.y + eye;
          const close = Math.abs(car.y - goal.y) < 1.1;
          // Enjoy the view over the hall and the gate, then turn to the doors.
          face(close ? Math.PI : .42, close ? 0 : -.1, delta);
          return open(to) && Math.abs(wrap(Math.PI - me.yaw)) < .5;
        },
        finish() { lifts.snap(to); Object.assign(me, { x: -shaft.x, y: goal.y + eye, z: middle, yaw: Math.PI, pitch: 0 }); },
      },
      stroll([[-shaft.x, goal.y, door]], null, 1.2),
      act(() => { level = to; leaveLift(); }),
    ];
  }

  // Everything between the visitor and a view in another room.
  function journey(room, target) {
    const list = [], here = storeyAt(me.y);
    let from = [me.x, me.y - eye, me.z];
    const legs = routeBetween(plan, nearestNode(plan, here, me.x, me.z), room.id);
    if (!legs.length) return [cut(() => settleAt(target))];
    legs.forEach((leg, i) => {
      if (leg.ride) {
        list.push(...ride(leg.from, leg.to));
        from = [-shaft.x, plan.levels[leg.to].y, shaft.rear - .95];
        return;
      }
      const end = i === legs.length - 1 ? target : null;
      const points = end ? [...leg.points, [end.x, end.y - eye, end.z]] : leg.points;
      if (!end) list.push(act(() => callLift(leg.level)));
      list.push(stroll(tidy(leg.level, [from, ...points]), end));
    });
    return [...list, align(target, .5)];
  }

  function begin(list) {
    steps = list;
    waited = 0;
    speed.x = speed.z = 0;
    if (calm()) finish();
  }

  function finish() {
    while (steps.length) steps.shift().finish();
    if (tween) { const { end } = tween; tween = null; showOrbit(end); }
    world.settle(10);
    fade(0);
  }

  function interrupt() {
    leaveLift();
    steps = [];
    tween = null;
    fade(0);
  }

  // From the overview, fly to places in the open air. Everything else is a short fade.
  function arrive(target, openAir) {
    const place = () => { settleAt(target); lens = 1; showEye(); };
    begin([openAir ? fly(place, 1.9) : cut(place)]);
  }

  function visit(index, walkThere) {
    const room = plan.stops[index];
    if (!room) return false;
    const busy = steps.length > 0, onFoot = atEye();
    interrupt();
    mode = 'tour';
    level = room.level;
    stop = index;
    shot = 0;
    shots = viewsOf(room);
    if (walkThere && onFoot && !busy && !calm()) begin(journey(room, shots[0]));
    else arrive(shots[0], !onFoot && room.outdoor);
    return true;
  }

  // Go to the current view of this room, also after the visitor has looked around.
  function toView() {
    const target = shots[shot], from = [me.x, me.y - eye, me.z], to = [target.x, target.y - eye, target.z];
    if (storeyAt(me.y) !== level) return journey(plan.stops[stop], target);
    if (world.area(level).clear([me.x, me.z], [target.x, target.z])) return [align(target, clamp(far(from, to) / 1.7, 1, 4.4))];
    return placeAt(plan, level, me.x, me.z) === plan.stops[stop] ? [stroll(tidy(level, [from, to]), target), align(target, .5)] : journey(plan.stops[stop], target);
  }

  // The guided walkthrough rests at each view, then goes on by itself.
  function linger(delta) {
    waited += delta;
    const { yaw, pitch } = shots[shot], sway = Math.min(1, waited / 1.5);
    me.yaw = wrap(yaw + Math.sin(waited * .7) * .045 * sway);
    me.pitch = pitch + Math.sin(waited * .5) * .012 * sway;
    if (waited < rest) return;
    if (shot + 1 < shots.length) { shot++; begin(toView()); }
    else if (stop + 1 < plan.stops.length) visit(stop + 1, true);
    else playing = false;
  }

  function roam(delta) {
    const run = (input.fast ? 7.4 : 4.1) * Math.min(1, Math.hypot(input.x, input.y));
    const heading = Math.atan2(input.x, input.y);          // 0 is forward
    const goalX = run ? Math.sin(me.yaw - heading) * run : 0, goalZ = run ? Math.cos(me.yaw - heading) * run : 0;
    const mix = calm() ? 1 : 1 - Math.exp(-delta * 9);
    speed.x += (goalX - speed.x) * mix;
    speed.z += (goalZ - speed.z) * mix;
    if (input.turn) me.yaw = wrap(me.yaw - input.turn * 1.9 * delta);
    const moving = Math.hypot(speed.x, speed.z) > .03;
    if (moving) {
      const [x, z] = world.area(level).stride(me.x, me.z, speed.x * delta, speed.z * delta);
      stroke += Math.hypot(x - me.x, z - me.z);
      me.x = x;
      me.z = z;
    } else speed.x = speed.z = 0;
    const height = floorAt(level, me.x, me.z) + eye + (calm() || !moving ? 0 : Math.sin(stroke * 3.4) * .018);
    me.y = Math.abs(height - me.y) < .001 ? height : lerp(me.y, height, 1 - Math.exp(-delta * 10));
    return moving || Boolean(input.turn) || Math.abs(height - me.y) > .002;
  }

  const steering = () => Math.abs(input.x) + Math.abs(input.y) + Math.abs(input.turn) > .04;
  const nearElevator = () => mode === 'walk' && !riding && me.z < shaft.rear + .3 && Math.hypot(me.x + shaft.x, me.z - shaft.rear + .95) < 2.6;

  function overlook(next, seconds) {
    const wasAtEye = atEye(), openAir = wasAtEye && (outside(me.x, me.z) || plan.levels[storeyAt(me.y)].roof);
    interrupt();
    mode = next;
    playing = false;
    lens = 1;
    if (!wasAtEye) { orbitTo(seconds); return; }
    const change = () => { pose = null; orbitTo(0); };
    begin([openAir && next === 'building' ? fly(change, 1.7) : cut(change)]);
  }

  function plain() { zoom = 1; turn = 0; tilt = 0; pan.set(0, 0); }

  // Draw the storeys that this view needs. Returns true when they changed.
  function dress() {
    const flying = steps[0]?.flight;
    if (steps[0]?.holds && !flying) return false;
    if (atEye() || flying) return world.view('inside', atEye() ? storeyAt(me.y) : 0, flying ? { x: 0, z: 40 } : visitor);
    return world.view(mode === 'building' ? 'building' : 'level', level ?? 0, null, !calm() && Boolean(pose));
  }

  const commands = {
    reset() { plain(); level = null; desk = -1; overlook('building', .7); },
    walkStop() { this.reset(); },
    freeStop() { this.reset(); },
    level(index) {
      if (!plan.levels[index]) return false;
      plain();
      level = index;
      desk = -1;
      overlook('level', .8);
    },
    desk(id, index) {
      if (!people[index]) return false;
      plain();
      desk = index;
      level = people[index].level;
      overlook('desk', .8);
    },
    walkStart(id) {
      const index = id ? plan.stops.findIndex(room => room.id === id) : 0;
      if (index < 0) return false;
      playing = !calm();
      visit(index, false);
    },
    walkTo(id) {
      const index = plan.stops.findIndex(room => room.id === id);
      if (index < 0) return false;
      if (mode === 'walk') return this.freeStart(id);
      if (mode !== 'tour') playing = !calm();
      // Walk to a room nearby. Farther rooms open after a short fade.
      const room = plan.stops[index], target = viewsOf(room)[0];
      visit(index, mode === 'tour' && room.level === storeyAt(me.y) && Math.hypot(target.x - me.x, target.z - me.z) < 15);
    },
    walkNext() { return mode === 'tour' ? stop + 1 < plan.stops.length && visit(stop + 1, true) : this.walkStart(); },
    walkPrev() { return mode === 'tour' && stop > 0 && visit(stop - 1, true); },
    // One of the views of the current room.
    walkView(index) {
      if (mode !== 'tour' || !shots[index]) return false;
      const away = riding || steps[0]?.holds || !steps[0] && placeAt(plan, storeyAt(me.y), me.x, me.z) !== plan.stops[stop];
      interrupt();
      shot = index;
      if (away) arrive(shots[shot]);
      else begin(toView());
    },
    walkPlay() {
      if (mode !== 'tour' || calm()) return false;
      playing = true;
      if (!steps.length) begin(toView());
    },
    walkPause() { playing = false; },
    freeStart(id) {
      const room = id && plan.stops.find(item => item.id === id), before = atEye();
      if (id && !room) return false;
      playing = false;
      if (!room && before) {
        // Continue on foot from the guided walkthrough.
        if (riding || steps[0]?.holds) finish();
        interrupt();
        mode = 'walk';
        level = storeyAt(me.y);
        return true;
      }
      const lobby = !room && level !== null && mode !== 'building';
      const target = room ? viewsOf(room)[0] : lobby
        ? { x: 0, y: plan.levels[level].y + eye, z: plan.levels[level].roof ? -.4 : 1.2, yaw: Math.PI, pitch: 0 }
        : { x: site.walk, y: site.level + eye, z: site.street, yaw: Math.PI, pitch: .05 };
      interrupt();
      mode = 'walk';
      level = room ? room.level : lobby ? level : 0;
      arrive(target, !before && (room ? room.outdoor : !lobby));
    },
    elevator(index) {
      const here = storeyAt(me.y);
      if (mode !== 'walk' || !plan.levels[index] || index === here || riding) return false;
      interrupt();
      const door = [-shaft.x, plan.levels[here].y, shaft.rear - .95], area = world.area(here);
      const way = Math.hypot(me.x - door[0], me.z - door[2]) < 16 && area.path([me.x, me.z], [door[0], door[2]]);
      callLift(here);
      begin([way ? stroll(tidy(here, [[me.x, me.y - eye, me.z], door]), { yaw: 0, pitch: 0 }) : cut(() => settleAt({ x: door[0], y: door[1] + eye, z: door[2], yaw: 0, pitch: 0 })),
        ...ride(here, index)]);
    },
    zoomIn() { return this.magnify(1.22, .4); },
    zoomOut() { return this.magnify(1 / 1.22, .4); },
    rotateLeft() { return this.spin(-1); },
    rotateRight() { return this.spin(1); },
    spin(side) {
      if (atEye()) {
        if (steps.length) return false;
        playing = false;
        begin([align({ yaw: me.yaw - side * .52 }, .45)]);
        return true;
      }
      turn = wrap(turn + side * .35);
      orbitTo(.4);
    },
    magnify(factor, seconds) {
      if (atEye()) { lens = clamp(lens * factor, .85, 2.2); showEye(); return true; }
      zoom = clamp(zoom * factor, .72, mode === 'desk' ? 1.6 : 4.6);
      if (zoom <= 1) pan.set(0, 0);
      orbitTo(seconds);
    },
  };

  return {
    input,
    // headroom: pixels at the top of the picture that controls cover.
    resize(width, height, headroom = 0) {
      aspect = width / height;
      covered = clamp(headroom / height, 0, .4);
      if (steps[0]?.flight || !atEye()) finish();
      if (atEye()) showEye();
      else { pose = null; orbitTo(0); }
      dress();
    },
    command(action, value, extra) {
      if (!Object.hasOwn(commands, action)) return false;
      const done = commands[action](value, extra) !== false;
      if (done && !steps.length && !tween && atEye()) showEye();
      return done;
    },
    // Drag on the picture.
    drag(dx, dy) {
      if (atEye()) {
        if (riding || steps[0]?.holds) return;
        // Looking around takes over from the guided walkthrough, not from a walk to a chosen point.
        if (mode === 'tour') interrupt();
        playing = false;
        const share = camera.fov / 64 * .0042;
        me.yaw = wrap(me.yaw + dx * share);
        me.pitch = clamp(me.pitch + dy * share, -1.15, 1.15);
        showEye();
        return;
      }
      turn = wrap(turn - dx * .006);
      tilt = clamp(tilt + dy * .005, -.8, .8);
      orbitTo(.115);
    },
    // Move the picture sideways. dx and dy are shares of the picture height.
    slide(dx, dy) {
      if (atEye() || mode === 'desk') return;
      const unit = pose.distance * slope * 2, most = half * (1 - 1 / Math.max(1.05, zoom));
      pan.set(clamp(pan.x - dx * unit, -most, most), clamp(pan.y + dy * unit, -most * .6, most * .6));
      orbitTo(.115);
    },
    magnify(factor) { commands.magnify(factor, .14); },
    // Walk to a point on the floor. Behind a wall, walk up to the wall instead of around the building.
    walkTowards(tapX, tapZ) {
      if (mode !== 'walk' || riding || steps[0]?.holds) return false;
      interrupt();
      const area = world.area(level), [x, z] = area.within(tapX, tapZ), from = [me.x, me.z], direct = Math.hypot(x - me.x, z - me.z);
      let way = area.path(from, [x, z]);
      const length = way?.reduce((sum, point, i) => i ? sum + Math.hypot(point[0] - way[i - 1][0], point[1] - way[i - 1][1]) : 0, 0) ?? Infinity;
      if (length > direct * 1.5 + 4) {
        const at = share => [lerp(me.x, x, share), lerp(me.z, z, share)];
        let share = 1;
        while (share > .05 && !area.clear(from, at(share))) share -= .05;
        way = [from, at(share)];
      }
      begin([stroll(way.slice(1).map(([px, pz]) => [px, floorAt(level, px, pz), pz]))]);
      if (!steps.length) showEye();
      return true;
    },
    // Move the camera. Returns true when the picture changed.
    advance(delta) {
      let changed = world.settle(delta);
      if (mode === 'walk' && steps.length && !riding && steering() && !steps[0].holds) interrupt();
      if (steps.length) {
        const [step] = steps, list = steps;
        // A step can start another list, so only remove it from its own.
        if (step.update(delta) && steps === list) steps.shift();
        if (!step.holds && atEye()) showEye();
        changed = true;
      } else if (tween) { orbitStep(delta); changed = true; }
      else if (mode === 'walk') { if (roam(delta)) { showEye(); changed = true; } }
      else if (mode === 'tour' && playing) { linger(delta); if (!steps.length) showEye(); changed = true; }
      return changed;
    },
    finish() { finish(); if (atEye()) showEye(); },
    dress,
    get mode() { return mode; },
    get eyeLevel() { return atEye(); },
    get level() { return atEye() ? storeyAt(me.y) : level; },
    // The room around the visitor.
    get place() {
      if (!atEye()) return null;
      const here = storeyAt(me.y);
      return mode === 'tour' && !steps.length ? plan.stops[stop] : riding ? null : placeAt(plan, here, me.x, me.z);
    },
    get direction() { return radial; },
    // busy: on the way to a new view. moving: the picture changes without an animation in the building.
    get busy() { return steps.length > 0 || Boolean(tween); },
    get moving() { return this.busy || playing || (mode === 'walk' && (steering() || speed.x !== 0 || speed.z !== 0)) || world.levels.some(item => item.lift !== item.goal); },
    state() {
      const room = mode === 'tour' ? plan.stops[stop] : mode === 'walk' ? placeAt(plan, storeyAt(me.y), me.x, me.z) : null;
      const eyeLevel = atEye();
      return {
        mode, walkthrough: mode === 'tour', playing,
        zoom: Math.round((eyeLevel ? lens : pose?.zoom ?? zoom) * 100) / 100,
        rotation: Math.round(radToDeg(wrap(eyeLevel ? Math.PI - me.yaw : (pose?.yaw ?? homeYaw) - (mode === 'desk' ? .25 : homeYaw)))),
        level: mode === 'building' ? null : eyeLevel && mode === 'walk' ? storeyAt(me.y) : level,
        room: room?.id ?? null, department: room?.name ?? null,
        shot: mode === 'tour' ? shot : 0, shots: mode === 'tour' ? shots.length : 0,
        caption: mode === 'tour' && !riding ? shots[shot]?.text ?? null : null,
        riding, nearElevator: nearElevator(),
        // heading: degrees clockwise from the top of a floor map that has the gate at the bottom.
        position: eyeLevel ? { x: Math.round(me.x * 10) / 10, z: Math.round(me.z * 10) / 10, heading: (Math.round(180 - radToDeg(me.yaw)) + 360) % 360 } : null,
      };
    },
  };
}
