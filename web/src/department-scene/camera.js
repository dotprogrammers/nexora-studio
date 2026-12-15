import * as THREE from 'three';

const { clamp, lerp, radToDeg } = THREE.MathUtils;
const startYaw = .12;
const padding = .93;
const baseFov = 38;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

function direction(yaw, pitch, result) {
  return result.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
}

export function officeCamera(camera, plan, people) {
  const center = new THREE.Vector3(0, .73, 0);
  const aim = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const dot = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const corners = [];
  let stops;
  let aspect = 1, zoom = 1, rotation = 0, tilt = 0, stop = -1, desk = -1;
  let pose, tween;
  recompose(plan, people);

  function recompose(floor, occupants) {
    const department = stops?.[stop]?.name;
    plan = floor;
    people = occupants;
    corners.length = 0;
    for (const x of [-plan.width / 2 - .1, plan.width / 2 + .1]) {
      for (const y of [-.58, 1.96]) {
        for (const z of [-plan.depth / 2 - .1, plan.depth / 2 + .1]) {
          corners.push(new THREE.Vector3(x, y, z));
        }
      }
      corners.push(new THREE.Vector3(x, 3.46, -plan.depth / 2 + .1));
    }
    stops = plan.rooms.map(room => ({
      name: room.name,
      aim: new THREE.Vector3(room.x, 1.02, room.z + Math.min(.54, room.depth * .1)),
      depth: room.depth,
      heads: room.indices.map(index => people[index].anchor),
    }));
    stop = stops.findIndex(room => room.name === department);
  }

  function fitOverview(yaw, pitch) {
    direction(yaw, pitch, forward);
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    up.crossVectors(forward, right);
    let minimum = 1;
    let maximum = 1;
    const coordinates = corners.map(corner => {
      offset.subVectors(corner, center);
      const z = offset.dot(forward);
      const x = offset.dot(right) / (dot * aspect);
      const y = offset.dot(up) / dot;
      minimum = Math.max(minimum, z + .11);
      maximum = Math.max(maximum, z + Math.abs(x) / padding, z + Math.abs(y) / padding);
      return { x, y, z };
    });
    let centerX = 0, centerY = 0;
    // Fit the projected width and height and center both, even as the near edge
    // of a wide room gets larger in perspective.
    for (let step = 0; step < 16; step++) {
      const distance = step === 15 ? maximum : (minimum + maximum) * .5;
      let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
      for (const coordinate of coordinates) {
        const depth = distance - coordinate.z;
        const x = coordinate.x / depth, y = coordinate.y / depth;
        left = Math.min(left, x);
        right = Math.max(right, x);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
      centerX = (left + right) * .5;
      centerY = (bottom + top) * .5;
      if (Math.max(right - left, top - bottom) <= 2 * padding) maximum = distance;
      else minimum = distance;
    }
    return { distance: maximum, centerX, centerY };
  }

  function overview(yaw, pitch, multiplier) {
    const fit = fitOverview(yaw, pitch);
    const shift = clamp(1 / multiplier, .44, 1.2);
    return {
      aim: center, yaw, pitch, distance: fit.distance / multiplier, overviewZoom: multiplier,
      shiftX: fit.centerX * shift, shiftY: fit.centerY * shift,
    };
  }

  function overviewPitch() {
    return clamp(.93 - Math.max(0, aspect - 1.45) * .15 + tilt, .57, 1.32);
  }

  function target() {
    if (stop >= 0) {
      const room = stops[stop];
      const yaw = .17;
      const pitch = .305;
      direction(yaw, pitch, forward);
      right.set(Math.cos(yaw), 0, -Math.sin(yaw));
      up.crossVectors(forward, right);
      let distance = Math.max(4.7, room.depth * .65);
      for (const head of room.heads) {
        offset.subVectors(head, room.aim);
        const depth = offset.dot(forward);
        const horizontal = (Math.abs(offset.dot(right)) + .24) / (dot * aspect * .85);
        const vertical = (Math.abs(offset.dot(up)) + .15) / (dot * .80);
        distance = Math.max(distance, depth + horizontal, depth + vertical);
      }
      return { aim: room.aim, yaw, pitch, distance: Math.max(3.55, distance / zoom) };
    }
    const seat = people[desk];
    if (seat) {
      return {
        aim: new THREE.Vector3(seat.x, 1.01, seat.z + .16),
        yaw: .25, pitch: .63, distance: Math.max(3.65, Math.max(4.7, 4.1 / aspect) / zoom),
      };
    }
    const yaw = startYaw + rotation;
    const pitch = overviewPitch();
    return overview(yaw, pitch, zoom);
  }

  function apply(next) {
    pose = next;
    direction(pose.yaw, pose.pitch, radial);
    camera.position.copy(pose.aim).addScaledVector(radial, pose.distance);
    camera.lookAt(pose.aim);
    camera.setViewOffset(aspect, 1, (pose.shiftX ?? 0) * aspect / 2, -(pose.shiftY ?? 0) / 2, aspect, 1);
    camera.updateMatrixWorld();
  }

  function transition(now, duration, lift = false) {
    const end = target();
    if (!pose || !duration) {
      tween = null;
      apply(end);
      return;
    }
    const start = pose;
    if (start.aim.equals(end.aim) && Math.abs(wrap(start.yaw - end.yaw)) < .00001
      && Math.abs(start.pitch - end.pitch) < .00001 && Math.abs(start.distance - end.distance) < .00001) {
      tween = null;
      apply(end);
      return;
    }
    tween = { now, duration, start, end, lift: lift ? Math.min(2.8, start.aim.distanceTo(end.aim) * .22) : 0 };
  }

  return {
    recompose,
    resize(width, height) {
      aspect = width / height;
      camera.aspect = aspect;
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
      transition(0, 0);
    },
    trackSeat(index, now, duration) {
      desk = index;
      if (stop >= 0) return;
      zoom = 1;
      transition(now, duration);
    },
    command(action, now, duration) {
      const wasWalking = stop >= 0;
      switch (action) {
        case 'reset':
        case 'walkStop':
          zoom = 1; rotation = 0; tilt = 0; desk = -1; stop = -1;
          break;
        case 'zoomIn':
        case 'zoomOut':
          zoom = clamp(zoom * (action === 'zoomIn' ? 1.22 : 1 / 1.22), .72, stop >= 0 || desk >= 0 ? 1.45 : 3.6);
          break;
        case 'rotateLeft':
        case 'rotateRight':
          if (wasWalking || desk >= 0) zoom = 1;
          stop = -1; desk = -1;
          rotation = wrap(rotation + (action === 'rotateLeft' ? -.35 : .35));
          break;
        case 'walkStart':
        case 'walkNext':
        case 'walkPrev': {
          if (!stops.length) return false;
          const next = action === 'walkStart' || !wasWalking ? 0 : clamp(stop + (action === 'walkNext' ? 1 : -1), 0, stops.length - 1);
          if (next === stop) return false;
          stop = next; desk = -1; zoom = 1;
          break;
        }
        default: return false;
      }
      transition(now, duration, wasWalking && stop >= 0 && action.startsWith('walk'));
      return true;
    },
    orbit(dx, dy, now, duration) {
      if (stop >= 0 || desk >= 0) zoom = 1;
      stop = -1; desk = -1;
      rotation = wrap(rotation - dx * .006);
      tilt = clamp(tilt + dy * .005, -.46, .46);
      transition(now, duration);
    },
    magnify(factor, now, duration) {
      zoom = clamp(zoom * factor, .72, stop >= 0 || desk >= 0 ? 1.45 : 3.6);
      transition(now, duration);
    },
    get moving() { return Boolean(tween); },
    get direction() { return radial; },
    advance(time) {
      if (!tween) return false;
      const { now, duration, start, end, lift } = tween;
      const progress = clamp((time - now) / duration, 0, 1);
      if (progress === 1) {
        tween = null;
        apply(end);
      } else {
        const mix = progress * progress * (3 - 2 * progress);
        const height = Math.sin(Math.PI * mix) ** 2 * lift;
        // Follow a raised path over furniture between the lower department stops.
        const yaw = start.yaw + wrap(end.yaw - start.yaw) * mix;
        const pitch = lerp(start.pitch, end.pitch, mix);
        const overviewZoom = start.overviewZoom && end.overviewZoom
          ? lerp(start.overviewZoom, end.overviewZoom, mix) : undefined;
        if (overviewZoom) apply(overview(yaw, pitch, overviewZoom));
        else apply({
          aim: aim.lerpVectors(start.aim, end.aim, mix).addScaledVector(camera.up, height).clone(),
          yaw, pitch,
          distance: lerp(start.distance, end.distance, mix),
          shiftX: lerp(start.shiftX ?? 0, end.shiftX ?? 0, mix),
          shiftY: lerp(start.shiftY ?? 0, end.shiftY ?? 0, mix),
        });
      }
      return true;
    },
    finish() { if (tween) { const end = tween.end; tween = null; apply(end); } },
    state() {
      const walk = stops[stop];
      // The reported zoom is relative to the current orbit's fitted overview.
      const multiplier = pose?.overviewZoom ?? (pose ? fitOverview(startYaw + rotation, overviewPitch()).distance / pose.distance : 1);
      return {
        zoom: Math.round(multiplier * 100) / 100,
        rotation: Math.round(radToDeg(wrap((pose?.yaw ?? startYaw) - startYaw))),
        walkthrough: Boolean(walk),
        department: walk?.name ?? null,
      };
    },
  };
}
