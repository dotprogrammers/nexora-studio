import * as THREE from 'three';
import { variation } from '../variation.js';

// Guests, guards, baristas and everyone else who is not on the agent roster. They keep the
// building alive and are never counted as agents. kit.person(options) calls figure().
//
// A person is a small skeleton: body > torso > head and two arms (shoulder > elbow), and two legs
// (hip > knee). A pose places the hands and feet once; update() then adds small movements.
// At yaw 0 a person faces +z. Arms: index 0 is the busy hand, index 1 the other one.
//
// Options: at, yaw, pose, seed, top, legs, outfit, seat, hold, path, speed. Also wait (seconds, or a list,
// to stand where a walk turns round), offset (seconds along the walk) and cadence (pedal speed for 'bike').
// What a pose expects around `at`: sit-type has the keyboard .45 ahead at desk height; cue has the table
// edge .5 ahead; bike has the pedal axle .4 high and .26 ahead; present points to the person's left (+x).
const skins = ['#f1c5a5', '#ba8257', '#8e5c43', '#cda17d', '#d8956a', '#694637', '#ecd0b6'];
const hairs = ['#272725', '#40322b', '#271f20', '#825233', '#403535', '#282c30', '#ddd4c8', '#a9814f'];
const tops = ['#557cad', '#c96951', '#74966b', '#6c6c9c', '#418674', '#c48e53', '#a5779b', '#4f8494', '#c0a482', '#e4ddcf', '#44506a'];
const bottoms = ['#3b4250', '#2f3a4a', '#4d5361', '#5a5148', '#39424b', '#716a5e'];
const suits = ['#2f3b52', '#3a3d47', '#4a3f56', '#2f4a4c'];
const sports = ['#4fb3a5', '#7c6fd0', '#e07a8b', '#5aa0d8'];
const scarves = ['#7d6a9c', '#4f8494', '#c7a98b', '#b06a80', '#5d7a68', '#e6dfd2'];
const accents = ['#8b5cf6', '#22d3ee', '#ec4899'];
const styles = ['short', 'long', 'bun', 'curly', 'scarf', 'bald', 'short', 'long', 'curly', 'short', 'bun', 'short'];
const wardrobe = ['casual', 'casual', 'suit', 'casual', 'dress', 'casual', 'casual', 'suit', 'casual', 'dress'];
const dark = '#23262d', cream = '#f1ebdf';
const strollers = new Set(['walk', 'stand', 'talk', 'listen', 'phone', 'tablet', 'mop']);   // poses that can follow a path
const limit = 34;                           // parts in one person

const thigh = .43, shin = .47, ankle = .1, upper = .3, fore = .31;
const standing = thigh + shin + ankle;      // height of the hip joint
const pace = 1.25, stride = 4.27;           // units a second; leg cycle (radians) for each unit walked

// Hand positions from the shoulder: [outward, up, forward].
const hang = [.045, -.59, .04], lap = [-.08, -.42, .3], clasp = [-.235, -.5, .16];
const carry = { cup: [-.06, -.3, .3], phone: [-.12, -.2, .3], tablet: [-.13, -.28, .27], papers: [-.1, -.3, .27], controller: [-.2, -.34, .3], cue: [.08, -.36, .2], mop: [-.1, -.3, .32] };

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
const basis = new THREE.Matrix4(), turn = new THREE.Quaternion(), other = new THREE.Quaternion();
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Bend one arm so the hand reaches a point. The elbow goes toward the pole.
// inBody: the point is measured from the hip joint in the directions of the body, for hands on a table or handlebar.
function reach(rig, arm, target, pole = [.5, -.4, -1], inBody = false) {
  const side = arm.side, hand = a.set(target[0] * side, target[1], target[2]);
  if (inBody) hand.applyQuaternion(turn.copy(rig.torso.quaternion).invert()).sub(arm.s.position);
  const length = clamp(hand.length(), .14, upper + fore - .004);
  hand.normalize();
  const out = b.set(pole[0] * side, pole[1], pole[2]);
  out.addScaledVector(hand, -out.dot(hand)).normalize();
  const cos = (upper * upper + length * length - fore * fore) / (2 * upper * length);
  const bone = c.copy(hand).multiplyScalar(cos).addScaledVector(out, Math.sqrt(1 - cos * cos));
  const lower = d.copy(hand).multiplyScalar(length).addScaledVector(bone, -upper).normalize();
  const bend = Math.acos(clamp(bone.dot(lower), -1, 1));
  const forward = e.copy(lower).addScaledVector(bone, -lower.dot(bone));
  if (forward.lengthSq() < 1e-6) forward.copy(out).negate();
  forward.normalize();
  bone.negate();
  arm.s.rotation.setFromRotationMatrix(basis.makeBasis(out.crossVectors(bone, forward), bone, forward));
  arm.e.rotation.set(-bend, 0, 0);
  return keep(arm);
}
function keep(arm) {
  arm.x = arm.s.rotation.x; arm.y = arm.s.rotation.y; arm.z = arm.s.rotation.z; arm.b = arm.e.rotation.x;
  return arm;
}
// Bend one leg so the ankle is `up` above and `ahead` in front of the hip. No memory is used: bikes call this every frame.
function plant(leg, up, ahead) {
  const length = Math.min(thigh + shin - .002, Math.hypot(up, ahead));
  const knee = Math.acos((thigh * thigh + shin * shin - length * length) / (2 * thigh * shin));
  const lead = Math.acos((thigh * thigh + length * length - shin * shin) / (2 * thigh * length));
  leg.h.rotation.set(-Math.atan2(ahead, -up) - lead, 0, leg.z);
  leg.k.rotation.x = Math.PI - knee;
}
// A rod that counts as one of the person's parts.
const count = (add, rod, ...rest) => { add.used++; rod(...rest); };
const swing = (arm, dx, dz, bend) => { arm.s.rotation.set(arm.x + dx, arm.y, arm.z + dz); arm.e.rotation.x = arm.b + bend; };

// How far the pedals have turned. The bike turns its crank by the same angle, so they stay under the feet.
export const pedals = (rig, t) => (t - rig.ph) * rig.cadence + (rig.hand > 0 ? Math.PI : 0);

// Walking and running in place. phase is the leg cycle, weight 0 standing to 1 full stride.
function gait(rig, phase, weight, run) {
  const reachAngle = run ? .68 : .42, flex = run ? 1.5 : .66, sine = Math.sin(phase);
  for (let i = 0; i < 2; i++) {
    const leg = rig.legs[i], s = i ? -sine : sine, lifted = .5 + .5 * Math.cos(phase + i * Math.PI);
    // The leg swings forward while lifted and carries the weight on the way back.
    leg.h.rotation.set((-reachAngle * s - (run ? .22 : .03)) * weight, 0, leg.z);
    leg.k.rotation.x = (flex * lifted * lifted + (run ? .3 : .05)) * weight;
    const arm = rig.arms[i];
    if (arm.busy) continue;
    const t = arm.side === rig.hand ? -sine : sine;
    swing(arm, (run ? .8 : .4) * t * weight, 0, (run ? -1.25 : -.12 - .22 * Math.max(0, -t)) * weight);
  }
  rig.torso.rotation.set(rig.lean + (run ? .16 : .035) * weight, sine * (run ? .16 : .075) * weight, 0);
  rig.head.rotation.set(rig.pitch, rig.turn - sine * .05 * weight + Math.sin(phase * .07 + rig.ph) * .18, 0);
  // The hips drop when the legs are apart, so the foot on the ground does not float.
  return run ? .035 * Math.cos(phase * 2) - .05 : -.07 * sine * sine * weight;
}

// A walk as a closed ring of straight stretches, rounded corners and turns on the spot.
// points: [x, z] or [x, z, y]. An open list is walked there and back; a list that ends where it starts is a loop.
export function trail(points, speed = 1, wait = .5) {
  const waits = Array.isArray(wait) ? wait : [wait];
  let turns = 0;
  const list = [];
  for (const point of Array.isArray(points) ? points : []) {
    if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) continue;
    const last = list.at(-1);
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > .05) list.push(point);
  }
  if (list.length < 2) return null;
  const closed = list.length > 2 && Math.hypot(list[0][0] - list.at(-1)[0], list[0][1] - list.at(-1)[1]) < .06;
  const ring = closed ? list.slice(0, -1) : [...list, ...list.slice(1, -1).reverse()];
  const n = ring.length, rate = pace * speed;
  const corners = ring.map((p, i) => {
    const before = ring[(i + n - 1) % n], after = ring[(i + 1) % n];
    const into = Math.hypot(p[0] - before[0], p[1] - before[1]), away = Math.hypot(after[0] - p[0], after[1] - p[1]);
    const x = (after[0] - p[0]) / away, z = (after[1] - p[1]) / away;
    const dot = (p[0] - before[0]) / into * x + (p[1] - before[1]) / into * z;
    return { x, z, away, back: dot < -.9, cut: dot < -.9 || dot > .999 ? 0 : Math.min(.45, into * .45, away * .45), yaw: Math.atan2(x, z) };
  });
  const legs = [];
  let clock = 0, walked = 0;
  const add = (kind, seconds, leg) => { legs.push({ kind, from: clock, to: clock += seconds, walked, ...leg }); };
  ring.forEach((p, i) => {
    const j = (i + 1) % n, q = ring[j], here = corners[i], next = corners[j];
    const length = here.away - here.cut - next.cut, y = (at) => p[2] === undefined || q[2] === undefined ? null : p[2] + (q[2] - p[2]) * at / here.away;
    const ax = p[0] + here.x * here.cut, az = p[1] + here.z * here.cut, bx = q[0] - here.x * next.cut, bz = q[1] - here.z * next.cut;
    add(0, length / rate, { ax, az, bx, bz, ay: y(here.cut), by: y(here.away - next.cut), yaw: here.yaw, length, slowIn: here.back, slowOut: next.back });
    walked += length;
    if (next.back) { const pause = Math.max(0, Number(waits[turns++ % waits.length]) || 0); add(2, 1 + pause, { ax: bx, az: bz, ay: y(here.away), yaw: here.yaw, wait: pause }); }
    else if (next.cut) {
      const cx = q[0] + next.x * next.cut, cz = q[1] + next.z * next.cut, curve = next.cut * 1.75;
      add(1, curve / rate, { ax: bx, az: bz, mx: q[0], mz: q[1], bx: cx, bz: cz, ay: y(here.away), length: curve });
      walked += curve;
    }
  });
  return { legs, total: clock, at: 0, turns };
}

// Where a walker is on its trail. Everything follows from the time, so any moment can be shown directly.
// The answer is written into `spot`, which is reused: x, y (null on level ground), z, yaw, weight and walked.
export const spot = { x: 0, y: null, z: 0, yaw: 0, weight: 1, walked: 0 };
export function locate(path, time, side = 1) {
  const legs = path.legs;
  let t = (time + (path.offset ?? 0)) % path.total;
  if (t < 0) t += path.total;
  let leg = legs[path.at];
  if (t < leg.from || t >= leg.to) {
    path.at = 0;
    while (path.at < legs.length - 1 && t >= legs[path.at].to) path.at++;
    leg = legs[path.at];
  }
  const u = (t - leg.from) / (leg.to - leg.from);
  let weight = 1, x = leg.ax, z = leg.az, yaw = leg.yaw, y = leg.ay, walked = leg.walked;
  if (leg.kind === 0) {
    x += (leg.bx - x) * u; z += (leg.bz - z) * u;
    if (y !== null) y += (leg.by - y) * u;
    if (leg.slowIn) weight = Math.min(weight, (t - leg.from) / .35);
    if (leg.slowOut) weight = Math.min(weight, (leg.to - t) / .35);
    walked += leg.length * u;
  } else if (leg.kind === 1) {
    const v = 1 - u;
    x = v * v * leg.ax + 2 * u * v * leg.mx + u * u * leg.bx;
    z = v * v * leg.az + 2 * u * v * leg.mz + u * u * leg.bz;
    yaw = Math.atan2(v * (leg.mx - leg.ax) + u * (leg.bx - leg.mx), v * (leg.mz - leg.az) + u * (leg.bz - leg.mz));
    walked += leg.length * u;
  } else {
    const k = clamp((t - leg.from - leg.wait / 2), 0, 1);
    yaw += Math.PI * k * k * (3 - 2 * k) * side;
    weight = 0;
  }
  spot.x = x; spot.y = y; spot.z = z; spot.yaw = yaw; spot.weight = weight; spot.walked = walked;
  return spot;
}
function follow(rig, time) {
  const { x, y, z, yaw, weight, walked } = locate(rig.path, time, rig.hand);
  const drop = gait(rig, walked * stride / rig.tall + rig.ph, weight, false);
  rig.body.position.set(x, (y ?? rig.y) + drop * rig.tall, z);
  rig.body.rotation.y = yaw;
  // Standing at the end of the walk: look around a little.
  if (weight < 1) rig.head.rotation.y += Math.sin(time * .7 + rig.ph) * .35 * (1 - weight);
}

const moves = {
  talk(rig, t) {
    const burst = .55 + .45 * Math.sin(t * .7);
    swing(rig.arms[rig.free], Math.sin(t * 2.3) * .16 * burst, Math.sin(t * 1.7) * .12 * burst, Math.sin(t * 2.9) * .22 * burst);
    rig.head.rotation.x += Math.sin(t * 2.6) * .035 * burst;
  },
  listen(rig, t) { rig.head.rotation.x += Math.max(0, Math.sin(t * .6)) ** 8 * Math.sin(t * 7) * .09; },
  phone(rig, t) {
    rig.torso.rotation.z += Math.sin(t * .35) * .03;
    if (!rig.arms[1].busy) swing(rig.arms[1], Math.sin(t * 1.1) * .05, 0, -.5 * Math.max(0, Math.sin(t * .5)) ** 2);
  },
  tablet(rig, t) {
    swing(rig.arms[0], Math.sin(t * .9) * .04, Math.sin(t * 1.3) * .05, .12 * Math.max(0, Math.sin(t * 3.1)) ** 4);
    rig.head.rotation.x -= .32 * Math.max(0, Math.sin(t * .23)) ** 10;
  },
  serve(rig, t) {
    swing(rig.arms[0], Math.sin(t * 2.2) * .1, Math.sin(t * 1.1) * .08, Math.sin(t * 2.2 + 1) * .16);
    swing(rig.arms[1], Math.sin(t * 1.3) * .05, 0, Math.sin(t * 1.7) * .08);
    rig.head.rotation.x -= .25 * Math.max(0, Math.sin(t * .31)) ** 6;
  },
  present(rig, t) {
    swing(rig.arms[0], Math.sin(t * 1.4) * .05, Math.sin(t * 1.9) * .06, Math.sin(t * 1.1) * .08);
    if (!rig.arms[1].busy) swing(rig.arms[1], Math.sin(t * 1.6) * .06, 0, -.35 * Math.max(0, Math.sin(t * .8)));
  },
  play(rig, t) {
    swing(rig.arms[0], Math.sin(t * 9) * .035, Math.sin(t * 7.3) * .05, Math.sin(t * 5) * .05);
    swing(rig.arms[1], 0, 0, -.1 * Math.abs(Math.sin(t * 11)) * (.5 + .5 * Math.sin(t * 1.3)));
    rig.torso.rotation.x += Math.sin(t * 1.9) * .03;
  },
  cue(rig, t) {
    // A few short practice strokes, then a pause.
    const stroke = Math.sin(t * 4.2) * (.5 + .5 * Math.sin(t * .6));
    rig.arms[0].e.rotation.x = rig.arms[0].b + stroke * .3;
    rig.prop.position.z = stroke * .085;
  },
  vr(rig, t) {
    swing(rig.arms[0], Math.sin(t * 1.5) * .45, Math.sin(t * 1.1) * .3, Math.sin(t * 2) * .4);
    swing(rig.arms[1], Math.sin(t * 1.3 + 2) * .35, Math.sin(t * .8 + 1) * .25, Math.sin(t * 1.8 + 1) * .35);
    rig.head.rotation.x += Math.sin(t * .9) * .16;
  },
  run(rig, t) { rig.body.position.y = rig.y + gait(rig, t * 8.6, 1, true) + .05; },
  walk(rig, t) { rig.body.position.y = rig.y + gait(rig, (t - rig.ph) * pace * rig.speed * stride + rig.ph, 1, false) * rig.tall; },
  bike(rig, t) {
    // The pedals: axle .4 above the floor and .26 ahead of the saddle, .17 long, the one on +x up at angle 0.
    const angle = pedals(rig, t);
    for (let i = 0; i < 2; i++) plant(rig.legs[i], rig.axle + .17 * Math.cos(angle + i * Math.PI), .26 + .17 * Math.sin(angle + i * Math.PI));
    rig.torso.rotation.z = Math.sin(angle) * .025;
  },
  type(rig, t) {
    for (let i = 0; i < 2; i++) swing(rig.arms[i], 0, Math.sin(t * 5.3 + i * 2) * .035, Math.sin(t * (12 + i * 3) + i * 2.7) * .06);
  },
  game(rig, t) {
    for (let i = 0; i < 2; i++) swing(rig.arms[i], Math.sin(t * 8 + i) * .02, 0, Math.sin(t * (9 + i) + i) * .04);
    rig.torso.rotation.z += Math.sin(t * 1.7) * .05;
  },
  race(rig, t) {
    const steer = Math.sin(t * 1.3) * .6 + Math.sin(t * .7) * .4;
    swing(rig.arms[0], steer * .17, 0, steer * .1);
    swing(rig.arms[1], -steer * .17, 0, -steer * .1);
    rig.torso.rotation.z += steer * .03 * rig.hand;
    rig.head.rotation.z = steer * .08 * rig.hand;
  },
  mop(rig, t) {
    const push = Math.sin(t * 1.9);
    swing(rig.arms[0], -push * .2, 0, push * .28);
    swing(rig.arms[1], -push * .16, 0, push * .2);
    rig.torso.rotation.x += push * .06;
  },
};

// feet: how far each foot stands ahead. spread: legs apart. drop: bent knees. sway and glance: how far body and head turn.
const poses = {
  stand: {},
  talk: { arms: [[-.03, -.2, .34]], share: true, move: moves.talk },
  listen: { arms: [[-.2, .05, .26], [-.33, -.3, .24]], poles: [[.3, -1, .4], [1, -.6, .1]], share: true, roll: .07, move: moves.listen },
  phone: { arms: [[-.085, .3, .1]], pole: [.6, -1, .5], hold: 'phone', roll: .1, move: moves.phone },
  tablet: { arms: [[-.16, -.2, .31], [-.15, -.27, .27]], hold: 'tablet', pitch: .34, glance: .06, move: moves.tablet },
  guard: { arms: [clasp, [-.2, -.5, .16]], spread: .1, glance: .6, outfit: 'uniform' },
  serve: { arms: [[-.06, -.36, .3], [-.05, -.4, .28]], lean: .12, pitch: .24, sway: .12, glance: .1, outfit: 'barista', move: moves.serve },
  present: { arms: [[.42, .16, .06]], pole: [0, -1, -.3], hand: 1, keep: true, turn: .3, glance: .45, move: moves.present },
  lean: { arms: [[-.33, -.28, .24], [-.3, -.2, .27]], poles: [[1, -.6, .1], [1, -.5, .15]], tilt: -.11, feet: [.2, .02], drop: .012 },
  play: { arms: [[-.1, -.36, .34], [-.1, -.36, .34]], lean: .1, spread: .08, drop: .02, pitch: -.05, sway: .06, glance: .05, move: moves.play },
  cue: { lean: 1.02, drop: .09, feet: [.26, -.3], spread: .05, pitch: -.8, glance: .03, sway: 0, hold: 'none', setup: cueShot, move: moves.cue },
  vr: { arms: [[.04, -.06, .42], [.1, -.2, .36]], spread: .12, drop: .05, sway: .35, glance: .3, hold: 'none', move: moves.vr, headset: true },
  run: { arms: [[.03, -.3, .12], [.03, -.3, .12]], outfit: 'sport', move: moves.run, steps: true, glance: .04 },
  walk: { move: moves.walk, steps: true },
  bike: { arms: [[.2, .2, .62], [.2, .2, .62]], grip: true, sit: true, seat: 1, lean: .5, pitch: -.4, outfit: 'sport', sway: .02, glance: .08, move: moves.bike, steps: true, hold: 'none' },
  yoga: { arms: [[-.235, -.13, .2], [-.235, -.13, .2]], pole: [.8, -.7, -.2], outfit: 'sport', sway: .01, glance: .02, hold: 'none', setup: tree },
  mop: { arms: [[-.2, -.22, .3], [-.12, -.42, .3]], outfit: 'barista', lean: .2, pitch: .2, feet: [.16, -.14], drop: .03, hold: 'mop', move: moves.mop },
  sit: { sit: true, arms: [lap, lap] },
  'sit-talk': { sit: true, arms: [[-.03, -.2, .36], lap], share: true, sway: .08, glance: .35, move: moves.talk },
  'sit-type': { sit: true, arms: [[-.1, -.07, .42], [-.1, -.07, .42]], lean: .06, pitch: .1, glance: .08, move: moves.type },
  'sit-drink': { sit: true, arms: [[-.06, -.3, .34], lap], hold: 'cup' },
  'sit-game': { sit: true, arms: [[-.18, -.36, .34], [-.18, -.36, .34]], lean: .4, pitch: -.34, spread: .1, glance: .04, hold: 'controller', move: moves.game },
  'sit-race': { sit: true, seat: .5, arms: [[-.09, -.14, .47], [-.09, -.14, .47]], lean: -.14, pitch: .1, feet: [.76, .76], floor: .14, glance: .04, hold: 'none', move: moves.race },
};

// Pool: bent over the table, front hand on the cloth, the cue sliding through it.
function cueShot(rig, add, kit) {
  const [back, bridge] = rig.arms, side = back.side;
  reach(rig, bridge, [0, .09, .88], [.6, -.5, -.3], true);
  reach(rig, back, [.2, .15, -.06], [.3, 1, -.4], true);
  rig.prop = kit.object(rig.body, [0, 0, 0], 0, true);
  count(add, kit.rod, rig.prop, '#d9b88a', [side * .275, 1.07, -.45], [side * -.03, 1.022, 1.15], .013, 'wood');
}
// Yoga: the tree pose, on one leg with the hands together.
function tree(rig) {
  const leg = rig.legs[rig.hand > 0 ? 1 : 0];
  leg.h.rotation.set(-.25, 0, rig.hand * 1.0);
  leg.k.rotation.set(.2, 0, -rig.hand * 2.1);
}

function face(rig, add, tiny, look) {
  const { skin, hair, style, beard, accent } = look, head = rig.head;
  add(head, 'ball', skin, [0, 0, 0], [.16, .195, .162]);
  const scarf = style === 'scarf', cap = look.outfit === 'uniform';
  if (scarf) {
    add(head, 'ball', look.scarf, [0, .03, -.036], [.183, .2, .18], null, 'fabric');
    add(head, 'ball', look.scarf, [0, -.2, -.015], [.165, .1, .14], null, 'fabric');
  } else if (cap) {
    add(head, 'dome', look.top, [0, .085, -.01], [.176, .13, .178]);
    add(head, 'drum', dark, [0, .09, .12], [.22, .016, .17]);
    add(head, 'ball', hair, [0, -.01, -.075], [.158, .13, .1]);
  } else if (style !== 'bald') {
    const big = style === 'curly' ? .016 : 0;
    add(head, 'ball', hair, [0, .068 + big, -.032], [.169 + big, .16, .17 + big]);
    add(head, 'ball', hair, style === 'long' ? [0, -.13, -.085] : [0, -.01, -.078], style === 'long' ? [.172, .27, .105] : [.158, .15, .105]);
    if (style === 'bun') add(head, 'ball', hair, [0, .185, -.12], [.078, .072, .078]);
    if (style === 'curly') for (const [x, y, z] of [[-.13, .03, -.03], [.13, .03, -.03], [0, .14, -.13]]) add(head, 'ball', hair, [x, y, z], [.092, .1, .095]);
  }
  if (beard) add(head, 'ball', hair, [0, -.105, .05], [.132, .105, .106]);
  if (rig.spec.headset) {
    add(head, 'bevel', dark, [0, .03, .15], [.3, .13, .13], null, 'gloss');
    add(head, 'loop', dark, [0, .03, -.01], [.172, .18, .3], [Math.PI / 2, 0, 0]);
    add(head, 'box', accent, [0, .03, .218], [.2, .018, .006], null, 'light');
  } else {
    for (const side of [-1, 1]) tiny(head, 'ball', '#2b2523', [side * .062, .026, .147], [.02, .026, .012]);
    tiny(head, 'ball', beard ? '#c9a08d' : '#9c5c50', [0, -.09, beard ? .153 : .141], [.04, .011, .014]);
  }
  tiny(head, 'ball', skin, [0, -.022, .163], [.03, .04, .034]);
  return scarf;
}

// Small extras come last and are left out when the person already has enough parts.
function extras(rig, add, tiny, look, covered) {
  const { skin, hair, glasses } = look, head = rig.head, spare = () => limit - add.used;
  if (rig.shadow && spare() >= 1) add(rig.body, 'plane', 'white', [0, .035, .03], [.95, .8, 1], [-Math.PI / 2, 0, 0], 'contact');
  if (glasses && !rig.spec.headset && spare() >= 3) {
    for (const side of [-1, 1]) tiny(head, 'loop', dark, [side * .064, .026, .158], [.04, .036, .03]);
    tiny(head, 'box', dark, [0, .03, .166], [.03, .01, .012]);
  }
  if (!covered && spare() >= 2) for (const side of [-1, 1]) add(head, 'ball', skin, [side * .158, -.02, -.005], [.03, .055, .036]);
  if (!rig.spec.headset && !glasses && spare() >= 2) for (const side of [-1, 1]) tiny(head, 'box', hair, [side * .062, .07, .15], [.055, .012, .012], [0, 0, -side * .1]);
}

// What the busy hand holds. The grip keeps the directions of the body: y up, z forward.
function give(rig, add, tiny, kit, hold, look, arm) {
  const side = arm.side;
  const grip = kit.object(arm.e, [0, -fore, 0], 0, true);
  arm.e.getWorldQuaternion(turn);
  grip.quaternion.copy(turn.invert().multiply(rig.body.getWorldQuaternion(other)));
  if (hold === 'cup') {
    add(grip, 'taper', cream, [0, .035, .05], [.09, .13, .09]);
    add(grip, 'tube', look.accent, [0, .035, .05], [.089, .05, .089]);
  } else if (hold === 'phone') {
    if (rig.name === 'phone') add(grip, 'bevel', dark, [-side * .035, .05, .01], [.016, .16, .085]);
    else add(grip, 'bevel', dark, [0, .05, .03], [.09, .16, .016], [-.8, 0, 0]);
  } else if (hold === 'tablet' || hold === 'papers') {
    const sheet = kit.object(grip, [rig.name === 'tablet' ? -side * .13 : -side * .03, .04, .07], 0, true);
    sheet.rotation.set(-2.2, 0, Math.PI);
    if (hold === 'papers') add(sheet, 'box', cream, [0, 0, 0], [.22, .3, .012]);
    else {
      add(sheet, 'bevel', dark, [0, 0, -.009], [.33, .23, .018]);
      add(sheet, 'plane', 'white', [0, 0, .002], [.29, .19, 1], null, 'screen2');
    }
  } else if (hold === 'controller') {
    add(grip, 'bevel', dark, [-side * .17, 0, .03], [.24, .06, .12]);
    tiny(grip, 'box', look.accent, [-side * .17, .032, .03], [.12, .006, .02], null, 'light');
  } else if (hold === 'cue') count(add, kit.rod, grip, '#d9b88a', [0, -1.02, .06], [0, .5, .04], .013, 'wood');
  else if (hold === 'mop') {
    // The mop head lies on the floor, wherever the hand is.
    const floor = .06 - rig.body.worldToLocal(arm.e.localToWorld(a.set(0, -fore, 0))).y;
    count(add, kit.rod, grip, '#c9ccd1', [0, .22, -.08], [0, floor, .5], .014, 'hardware');
    add(grip, 'bevel', look.accent, [0, floor, .52], [.42, .05, .16]);
  }
}

export function figure(kit, options) {
  const o = options ?? {};
  const name = typeof o.pose === 'string' ? o.pose : 'stand';
  const spec = poses[name] ?? (name.startsWith('sit') ? poses.sit : poses.stand);
  const at = Array.isArray(o.at) ? o.at : [0, 0, 0];
  const hash = variation(String(o.seed ?? 'guest'));
  const pick = (list, step) => list[Math.floor(hash / step) % list.length];
  const outfit = ['casual', 'suit', 'uniform', 'barista', 'sport', 'dress'].includes(o.outfit) ? o.outfit : spec.outfit ?? pick(wardrobe, 11);
  let style = pick(styles, 83);
  if (outfit === 'dress' && style === 'bald') style = 'long';
  const skin = pick(skins, 1), accent = pick(accents, 17);
  const top = o.top ?? (outfit === 'suit' ? pick(suits, 53) : outfit === 'uniform' ? '#2c3a55' : outfit === 'sport' ? pick(sports, 53) : pick(tops, 53));
  const legColor = o.legs ?? (outfit === 'suit' || outfit === 'dress' ? top : outfit === 'uniform' ? '#262c39' : outfit === 'sport' ? '#2c3038' : pick(bottoms, 211));
  const bare = outfit === 'sport' || outfit === 'barista' || (outfit !== 'suit' && outfit !== 'uniform' && hash % 3 === 0);
  const look = { skin, accent, top, outfit, style, hair: pick(hairs, 7), scarf: pick(scarves, 29), beard: style === 'bald' || (style === 'short' && hash % 5 === 0), glasses: hash % 4 === 0 };
  const hold = spec.hold ?? (o.hold in carry ? o.hold : 'none');
  const path = !strollers.has(poses[name] ? name : 'stand') ? null : o.path?.legs?.length ? o.path : trail(o.path, Number(o.speed) > 0 ? Number(o.speed) : 1, o.wait ?? .5);
  const sits = Boolean(spec.sit) && !path;
  const wide = .93 + (hash % 9) * .02, tall = .955 + (Math.floor(hash / 13) % 9) * .01;
  const hand = spec.hand ?? (hash & 16 ? 1 : -1);
  const steps = Boolean(spec.steps || path);

  const { object } = kit;
  const add = (...piece) => { add.used++; kit.part(...piece); };
  const tiny = (...piece) => { add.used++; kit.fine.part(...piece); };
  add.used = 0;
  const y = Number(at[1]) || 0, hip = sits ? (Number(o.seat) || spec.seat || .66) + .08 : standing - (spec.drop ?? 0);
  const body = object(null, [Number(at[0]) || 0, y, Number(at[2]) || 0], Number(o.yaw) || 0, Boolean(path || name === 'run' || name === 'walk'));
  body.rotation.order = 'YXZ';
  body.rotation.x = spec.tilt ?? 0;
  if (!sits) body.scale.setScalar(tall);
  const torso = object(body, [0, hip, 0], 0, true);
  torso.rotation.order = 'YXZ';
  if (sits) torso.scale.setScalar(tall);
  const skull = object(torso, [0, .79, 0], 0, true);
  const rig = {
    body, torso, head: skull, pose: name, name, spec, hand, tall, y, ph: (hash % 4096) / 651, speed: Number(o.speed) > 0 ? Number(o.speed) : 1,
    lean: spec.lean ?? 0, pitch: spec.pitch ?? 0, turn: (spec.turn ?? 0) * hand, roll: (spec.roll ?? 0) * hand, sway: spec.sway ?? .03, glance: spec.glance ?? .22,
    shadow: !sits, free: 0, path, prop: null, cadence: Number(o.cadence) || 4, axle: .5 - hip,
  };
  torso.rotation.x = rig.lean;

  // Legs and hips.
  const lower = outfit === 'sport' || outfit === 'dress' ? skin : legColor;
  const shoes = outfit === 'sport' ? '#e9e6df' : pick(['#2a2c33', '#2a2c33', '#5b4334', '#e3dccf'], 31);
  add(body, 'ball', legColor, [0, hip - .02, 0], [.18 * wide, .1, .1]);
  rig.legs = [-hand, hand].map((side, i) => {
    const h = object(body, [side * .098 * wide, hip, 0], 0, steps);
    add(h, 'taper', legColor, [0, -.2225, 0], [.215 * wide, thigh + .075, .225 * wide]);
    const k = object(h, [0, -thigh, 0], 0, steps);
    add(k, 'taper', lower, [0, -.2075, 0], [.146 * wide, shin + .015, .15 * wide]);
    add(k, 'ball', shoes, [0, -shin - .04, .07], [.084, .072, .162]);
    const leg = { h, k, z: side * (spec.spread ?? .035) };
    const ahead = spec.feet?.[i] ?? (sits ? .45 : 0);
    // A high stool has a foot rest; on a chair the feet stand on the floor.
    const rest = !sits ? ankle : spec.floor ?? (hip > .93 ? (hip - .08) * .36 + .1 : ankle);
    plant(leg, (rest - hip) / Math.cos(leg.z), sits && hip > .93 && !spec.feet ? .2 : ahead);
    return leg;
  });
  if (outfit === 'dress') {
    if (sits) add(body, 'soft', top, [0, hip - .03, .2], [.46 * wide, .24, .56], [.2, 0, 0], 'fabric');
    else add(body, 'taper', top, [0, hip - .23, 0], [.62 * wide, .5, .62], [Math.PI, 0, 0], 'fabric');
  }

  // Torso, neck and arms.
  add(torso, 'drum', top, [0, .19, 0], [.44 * wide, .44, .28]);
  add(torso, 'ball', top, [0, .4, 0], [.256 * wide, .15, .152]);
  add(torso, 'tube', skin, [0, .6, 0], [.12, .14, .12]);
  rig.arms = [hand, -hand].map(side => {
    const s = object(torso, [side * .255 * wide, .445, 0], 0, true);
    add(s, 'ball', top, [0, -.15, 0], [.08 * wide, .22, .083 * wide]);
    const elbow = object(s, [0, -upper, 0], 0, true);
    add(elbow, 'taper', bare ? skin : top, [0, -.13, 0], [.116, .275, .116]);
    add(elbow, 'ball', skin, [0, -fore, 0], [.05, .066, .043]);
    return { s, e: elbow, side, busy: false, x: 0, y: 0, z: 0, b: 0 };
  });
  const scarfed = face(rig, add, tiny, look);
  if (outfit === 'suit') {
    add(torso, 'ball', cream, [0, .47, .088], [.08, .13, .07]);
    add(torso, 'box', accent, [0, .43, .158], [.034, .19, .014], [-.04, 0, 0]);
  } else if (outfit === 'uniform') {
    add(torso, 'box', '#d8b26a', [.12 * wide, .42, .135], [.055, .06, .02], [0, .3, 0], 'hardware');
    add(torso, 'tube', dark, [0, .0, 0], [.375 * wide, .06, .235]);
  } else if (outfit === 'barista') {
    add(torso, 'bevel', '#4a3b33', [0, .17, .1], [.36 * wide, .5, .1], null, 'fabric');
    add(torso, 'box', accent, [0, .3, .153], [.16, .03, .008]);
  } else if (!scarfed && (outfit === 'sport' || hash % 2)) add(torso, 'ball', outfit === 'sport' ? accent : cream, [0, .54, .02], [.092, .035, .085]);

  // Pose: one arm may hold something, the other does the pose's own gesture.
  let [main, second] = spec.arms ?? [], holder = 0;
  if (hold !== 'none' && !spec.hold) {
    if (spec.keep) { second = carry[hold]; holder = 1; }
    else {
      if (spec.share) { second = main; rig.free = 1; }
      main = carry[hold];
    }
  }
  const loose = sits ? lap : hang;
  reach(rig, rig.arms[0], main ?? loose, main === spec.arms?.[0] ? spec.poles?.[0] ?? spec.pole : undefined, spec.grip);
  reach(rig, rig.arms[1], second ?? loose, second && second === spec.arms?.[1] ? spec.poles?.[1] ?? spec.pole : second === spec.arms?.[0] ? spec.poles?.[0] : undefined, spec.grip);
  rig.arms[0].busy = Boolean(main);
  rig.arms[1].busy = Boolean(second);
  spec.setup?.(rig, add, kit);
  if (hold !== 'none') give(rig, add, tiny, kit, hold, look, rig.arms[holder]);
  // A sip now and then: the same arm, with the cup at the mouth.
  let sip = null;
  if (hold === 'cup' && !path) {
    const arm = rig.arms[holder], low = { ...arm };
    reach(rig, arm, [-.2, .2, .22], [.7, -.8, -.1]);
    sip = { arm, x: arm.x, y: arm.y, z: arm.z, b: arm.b };
    arm.s.rotation.set(low.x, low.y, low.z);
    arm.e.rotation.x = low.b;
    keep(arm);
  }
  extras(rig, add, tiny, look, scarfed || style === 'long');

  const move = path ? null : spec.move, ph = rig.ph;
  if (path) path.offset = Number.isFinite(o.offset) ? o.offset : path.offset ?? ph * 7;
  const person = {
    body, head: skull, pose: name, parts: add.used, rig,
    update(time) {
      if (body.userData.absent) return;
      if (path) return follow(rig, time);
      const t = time + ph;
      if (!spec.steps || name === 'bike') {
        torso.rotation.set(rig.lean + Math.sin(t * 1.3) * .012, Math.sin(t * .31) * rig.sway, Math.sin(t * .47) * .014);
        skull.rotation.set(rig.pitch + Math.sin(t * .8) * .03, rig.turn + Math.sin(t * .37) * rig.glance, rig.roll + Math.sin(t * .53) * .03);
      }
      if (move) move(rig, t);
      if (sip) {
        const cycle = (t * .11) % 1, k = cycle < .3 ? Math.min(1, 1.5 * Math.sin(cycle / .3 * Math.PI)) : 0, arm = sip.arm;
        if (k > 0 || arm.up) {
          arm.s.rotation.set(arm.x + (sip.x - arm.x) * k, arm.y + (sip.y - arm.y) * k, arm.z + (sip.z - arm.z) * k);
          arm.e.rotation.x = arm.b + (sip.b - arm.b) * k;
          skull.rotation.x -= k * .12;
          arm.up = k > 0;
        }
      }
    },
  };
  person.update(0);
  return person;
}
