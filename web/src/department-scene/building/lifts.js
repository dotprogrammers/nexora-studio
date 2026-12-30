import * as THREE from 'three';
import { storeyKit } from './kit.js';
import { shaft } from './program.js';
import { palette } from './props.js';
import { buildLobbies } from './lobbies.js';

const { brass, graphite, ink, cream, steel } = palette;
const ice = '#b5e8f6', mint = '#75f5ef', middle = (shaft.rear + shaft.front) / 2;
const smooth = t => t * t * (3 - 2 * t);

// Two leaves on each side telescope into the narrow pockets.
function doors(kit, z) {
  const leaves = [];
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
    const leaf = kit.object(null, [0, 1.25, z + i * .032], 0, true);
    const x = side * (.2 + i * .4);
    leaves.push({ leaf, x, travel: side * (1 - i * .5) * .8 });
    kit.part(leaf, 'box', '#88b9cb', [0, 0, 0], [.4, 2.46, .024], null, 'glass');
    kit.part(leaf, 'box', graphite, [-side * .19, 0, 0], [.021, 2.46, .028], null, 'hardware');
    kit.part(leaf, 'box', cream, [0, -.22, 0], [.4, .035, .026]);
  }
  return open => {
    for (let i = 0; i < leaves.length; i++) {
      const item = leaves[i];
      item.leaf.position.x = item.x + open * item.travel;
    }
  };
}

function landing(scope, level, side) {
  const kit = scope.in(scope.object(null, [side * shaft.x, 0, shaft.rear]));
  const { part, decal } = kit.high, h = level.height || 3.55;
  for (const d of [-1, 1]) {
    const x = d * 1.16;
    part(null, 'box', ice, [x, h / 2, 1.2], [.025, h, 2.4], null, 'glass');
    for (const z of [.06, 2.34]) {
      part(null, 'box', graphite, [x, h / 2, z], [.085, h, .12], null, 'hardware');
      part(null, 'box', '#b7a1ff', [x, h / 2, z + .063], [.025, h, .01], null, 'light');
    }
    part(null, 'box', '#67554a', [d, 1.25, -.05], [.4, 2.5, .12], null, 'hardware');
    part(null, 'box', brass, [d * .83, 1.25, -.12], [.06, 2.5, .04], null, 'hardware');
    part(null, 'box', '#fff1cb', [d * 1.17, 1.25, -.115], [.024, 2.5, .01], null, 'light');
  }
  part(null, 'box', ice, [0, h / 2, 2.38], [2.3, h, .025], null, 'glass');
  part(null, 'box', graphite, [0, h - .11, 2.35], [2.4, .22, .1], null, 'hardware');
  part(null, 'box', '#67554a', [0, 2.5 + (h - 2.5) / 2, -.015], [2.4, h - 2.5, .19], null, 'hardware');
  part(null, 'box', brass, [0, 2.53, -.12], [1.66, .06, .04], null, 'hardware');
  for (let i = -7; i <= 7; i++) {
    part(null, 'box', '#bc8652', [i * .15, (h + 3.21) / 2, -.136], [.09, h - 3.21, .065], null, 'wood');
  }
  part(null, 'box', brass, [0, 3.2, -.134], [2.35, .035, .08], null, 'hardware');
  kit.part(null, 'box', steel, [0, .022, 0], [2.35, .026, .36], null, 'hardware');
  part(null, 'bevel', ink, [-side * 1.01, 1.36, -.13], [.17, .42, .048], null, 'gloss');
  part(null, 'ring', mint, [-side * 1.01, 1.36, -.158], [.055, .055, .06], null, 'light');
  kit.fine.part(null, 'disc', steel, [-side * 1.01, 1.36, -.159], [.084, .084, 1], [0, Math.PI, 0], 'hardware');
  decal(null, {
    key: 'landing-' + side + level.id, at: [0, 2.87, -.117], rotation: [0, Math.PI, 0], scale: [1.16, .44], size: [320, 120],
    draw(ctx) {
      ctx.fillStyle = ink; ctx.fillRect(0, 0, 320, 120);
      ctx.fillStyle = mint; ctx.font = 'bold 36px sans-serif'; ctx.fillText(side < 0 ? 'LIFT A' : 'LIFT B', 20, 73);
      ctx.fillStyle = cream; ctx.font = 'bold 82px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(level.id, 241, 90, 112);
    },
  });
  if (level.roof) {
    kit.ceiling.part(null, 'box', graphite, [0, h, 1.2], [2.42, .14, 2.44], null, 'hardware');
    for (const d of [-1, 1]) kit.block(d * 1.16, 1.2, .09, 2.4);
    kit.block(0, 2.38, 2.4, .08);
  }
  return doors(kit.high, .035);
}

function cabin(kit, levels, side, state) {
  const { part, rod } = kit;
  part(null, 'bevel', graphite, [0, -.06, 0], [2.18, .16, 2.1], null, 'hardware');
  part(null, 'box', cream, [0, .028, 0], [2.08, .02, 2.06], null, 'stone');
  part(null, 'box', ice, [0, 1.34, 1.03], [2.1, 2.6, .03], null, 'glass');
  rod(null, brass, [-.96, 1, .92], [.96, 1, .92], .034, 'hardware');
  for (const d of [-1, 1]) {
    part(null, 'box', ice, [d * 1.06, 1.34, 0], [.03, 2.6, 2.06], null, 'glass');
    part(null, 'box', graphite, [d * .94, 1.33, -.96], [.26, 2.64, .09], null, 'hardware');
    part(null, 'box', brass, [d * 1.04, 1.34, 1.03], [.055, 2.6, .06], null, 'hardware');
    rod(null, brass, [d * .96, 1, .92], [d * .96, 1, -.92], .034, 'hardware');
    for (const z of [-.8, .8]) rod(null, graphite, [d * .96, 1, z], [d * 1.06, 1, z], .022);
    for (const y of [.12, 2.56]) part(null, 'box', graphite, [d * 1.04, y, 0], [.05, .17, 2.08], null, 'hardware');
  }
  for (const y of [.12, 2.56]) {
    part(null, 'box', graphite, [0, y, 1.03], [2.1, .17, .06], null, 'hardware');
    part(null, 'box', mint, [0, y, 1.065], [1.95, .03, .01], null, 'light');
  }
  kit.ceiling.part(null, 'box', graphite, [0, 2.75, 0], [2.18, .26, 2.1], null, 'hardware');
  kit.ceiling.part(null, 'bevel', '#fff2da', [0, 2.616, 0], [1.89, .024, 1.7], null, 'light');
  part(null, 'box', ink, [0, 2.5, -.975], [1.72, .31, .1], null, 'gloss');
  const display = kit.decal(null, {
    key: 'cabin-' + side, at: [0, 2.5, -.92], size: [512, 96], scale: [1.45, .27],
    draw(ctx) {
      ctx.fillStyle = ink; ctx.fillRect(0, 0, 512, 96);
      ctx.fillStyle = mint; ctx.font = 'bold 72px sans-serif'; ctx.fillText(levels[state.level].id, 24, 73, 88);
      ctx.fillStyle = cream; ctx.font = 'bold 42px sans-serif'; ctx.fillText(levels[state.level].name, 137, 64, 355);
    },
  });
  kit.decal(null, {
    key: 'lift-buttons', at: [-.94, 1.42, -.91], size: [144, 576], scale: [.21, .84],
    draw(ctx) {
      ctx.fillStyle = ink; ctx.fillRect(0, 0, 144, 576);
      ctx.textAlign = 'center'; ctx.font = 'bold 34px sans-serif'; ctx.lineWidth = 3;
      const step = 528 / Math.max(7, levels.length);
      levels.forEach(({ id }, i) => {
        const y = 552 - (i + .5) * step;
        ctx.beginPath(); ctx.arc(72, y, step * .42, 0, Math.PI * 2);
        ctx.strokeStyle = mint; ctx.stroke(); ctx.fillStyle = cream; ctx.fillText(id, 72, y + 11);
      });
    },
  });
  if (side > 0) {
    kit.person({ at: [-.42, .04, .2], yaw: 2.7, pose: 'phone', seed: 'lift-phone' });
    kit.person({ at: [.44, .04, .35], yaw: -2.9, pose: 'stand', seed: 'lift-guest' });
  }
  return { display, open: doors(kit, -1.1) };
}

function elevator(scene, tools, levels, storeys, side) {
  const group = new THREE.Group();
  scene.add(group);
  const kit = storeyKit(tools, group);
  const start = side < 0 ? 0 : 1;
  const state = { x: shaft.x * side, z: middle, level: start, y: levels[start].y, moving: false, doors: 1 };
  const car = cabin(kit.scope(group), levels, side, state);
  const landings = levels.map((level, i) => landing(storeys[i], level, side));
  let target = start, shown = start, limit = Infinity, idle = side < 0 ? 6 : 2.5;
  let automatic = true, elapsed = 0, duration = 0, close = 0, travel = 0, from = 0, aperture = 1;

  function position() {
    group.position.set(state.x, state.y, state.z);
    group.visible = state.y <= limit;
    if (shown !== state.level) {
      landings[shown](0);
      shown = state.level;
      car.display.redraw();
    }
    landings[shown](state.doors);
    car.open(state.doors);
  }
  position();
  kit.mount();

  function startTrip(index, quick) {
    target = index;
    from = state.y;
    aperture = state.doors;
    const distance = Math.abs(levels[index].y - from);
    close = quick ? (distance ? aperture * .45 : 0) : .7;
    travel = quick ? Math.min(1.35, distance * .16) : Math.min(6, 2.2 + Math.max(0, distance - 5) * .2);
    duration = close + travel + .7;
    elapsed = 0;
    return duration;
  }
  return {
    state,
    call(index) { automatic = false; return startTrip(index, true); },
    ride(index) { automatic = false; return startTrip(index, false); },
    release() { automatic = true; idle = 4; },
    snap(index) {
      automatic = false;
      duration = 0;
      state.level = index;
      state.y = levels[index].y;
      state.doors = 1;
      state.moving = false;
      position();
    },
    show(mode, index) {
      limit = mode === 'level' ? levels[index].y : Infinity;
      group.visible = state.y <= limit;
      kit.sheets.ceiling.visible = mode !== 'level';
    },
    update(time, delta, context) {
      if (!duration && automatic && (idle -= delta) <= 0) {
        startTrip((state.level + (side < 0 ? 1 : levels.length - 1)) % levels.length, false);
        idle = side < 0 ? 4 : 3;
      }
      if (duration) {
        elapsed = Math.min(duration, elapsed + delta);
        state.moving = elapsed >= close && elapsed < close + travel;
        if (elapsed < close) state.doors = aperture * (1 - smooth(elapsed / close));
        else if (state.moving) {
          state.doors = 0;
          state.y = from + (levels[target].y - from) * smooth((elapsed - close) / travel);
          while (state.level < levels.length - 1 && state.y >= levels[state.level + 1].y) state.level++;
          while (state.level > 0 && state.y <= levels[state.level - 1].y) state.level--;
        } else {
          state.level = target;
          state.y = levels[target].y;
          const initial = travel || close ? 0 : aperture;
          state.doors = initial + (1 - initial) * smooth(1 - (duration - elapsed) / .7);
          if (elapsed === duration) duration = 0;
        }
        position();
      }
      if (group.visible) kit.update(time, delta, context);
    },
  };
}

export function createLifts(scene, tools, plan, storeys) {
  buildLobbies(plan, storeys);
  const a = elevator(scene, tools, plan.levels, storeys, -1);
  const b = elevator(scene, tools, plan.levels, storeys, 1);
  return {
    visitor: a.state, call: a.call, ride: a.ride, release: a.release, snap: a.snap,
    show(mode, index) { a.show(mode, index); b.show(mode, index); },
    update(time, delta, context) { a.update(time, delta, context); b.update(time, delta, context); },
  };
}
