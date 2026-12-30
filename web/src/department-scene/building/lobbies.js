import { lanes } from './program.js';
import { palette, plant, sofa, linearLamp } from './props.js';

const { graphite, ink, brass, walnut, cream, oak } = palette;
const themes = {
  Welcome: ['#c6aaff', '#483c62', walnut],
  Departments: ['#7ce6dc', '#345657', oak[1]],
  Infrastructure: ['#54deff', '#24374b', '#52667b'],
  'Games and coffee': ['#ff80bf', '#432750', '#9d624a'],
  Executive: ['#ffd18c', '#453434', '#76412a'],
  'Sky terrace': ['#89efb5', '#264844', oak[0]],
};

function directory(kit, level, accent, shade, wood) {
  if (level.roof) {
    const panel = kit.object(null, [2.95, 0, -2.1]);
    panel.scale.set(.69, .8, 1);
    kit = kit.in(panel);
  }
  const { part, decal } = kit.high;
  const z = level.roof ? 0 : -4.19, h = level.clear || 4.1;
  const width = level.roof ? 5 : 8.6;
  if (level.roof) kit.block(0, z, width, .22);
  part(null, 'box', shade, [0, h / 2, z], [width, h, .18]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < (level.roof ? 2 : 12); i++) {
      part(null, 'box', wood, [side * (width / 2 - .075 - i * .15), h / 2, z + .13], [.098, h, .13], null, 'wood');
    }
    part(null, 'box', accent, [side * (level.roof ? 2.18 : 2.39), h / 2, z + .11], [.028, h, .022], null, 'light');
  }
  part(null, 'bevel', brass, [0, 1.86, z + .12], [4.25, 1.98, .08], null, 'hardware');
  decal(null, {
    key: 'directory-' + level.id, at: [0, 1.86, z + .166], scale: [4.17, 1.9], size: [1152, 528],
    draw(ctx) {
      ctx.fillStyle = '#17202c'; ctx.fillRect(0, 0, 1152, 528);
      ctx.fillStyle = shade; ctx.fillRect(0, 0, 347, 528);
      ctx.textAlign = 'center'; ctx.fillStyle = accent; ctx.font = 'bold 34px sans-serif'; ctx.fillText('L E V E L', 173, 109);
      ctx.font = 'bold 316px sans-serif'; ctx.fillText(level.id, 173, 396, 300);
      ctx.textAlign = 'left'; ctx.fillStyle = cream; ctx.font = 'bold 75px sans-serif'; ctx.fillText(level.name, 404, 113, 693);
      ctx.fillStyle = accent; ctx.fillRect(404, 156, 687, 4);
      ctx.font = '44px sans-serif';
      level.rooms.forEach((room, i) => {
        const y = 237 + i * 78;
        ctx.fillStyle = accent; ctx.fillText(room.side < 0 ? '←' : room.side ? '→' : '↑', 404, y);
        ctx.fillStyle = '#f2eee8'; ctx.fillText(room.name, 487, y, 605);
      });
    },
  });
}

function lobby(kit, level) {
  const [accent, shade, wood] = themes[level.name] ?? themes.Departments;
  directory(kit, level, accent, shade, wood);
  for (const d of [-1, 1]) {
    sofa(kit, d * 3.39, -1.32, 0, 2.03, shade, accent);
    kit.block(d * 3.39, -1.32, 2.04, 1);
    plant(kit, d * 1.74, -1.33, 1.08, d + 1);
    kit.block(d * 1.74, -1.33, .78, .82);
    kit.part(null, 'drum', brass, [d * 1.74, .426, -1.33], [.522, .031, .522], null, 'hardware');
    linearLamp(kit, d * 2.62, -.07, level.clear || 3.32, 3.7);
    if (level.roof) {
      for (const z of [-2, 2.19]) kit.high.part(null, 'box', graphite, [d * 4.79, 1.67, z], [.12, 3.34, .12], null, 'hardware');
      kit.ceiling.part(null, 'box', graphite, [0, 3.35, d * 2.17], [9.9, .15, .14], null, 'hardware');
    }
  }
  if (level.roof) {
    kit.ceiling.part(null, 'box', '#a4cbda', [0, 3.39, 0], [10, .045, 4.55], null, 'glass');
    for (let i = -3; i <= 3; i++) kit.ceiling.part(null, 'box', graphite, [i * 1.6, 3.35, 0], [.08, .14, 4.56], null, 'hardware');
  }
}

function gates(kit) {
  const { part } = kit;
  for (const x of [-2.4, -.8, .8, 2.4]) {
    part(null, 'bevel', graphite, [x, .095, 3.6], [.29, .16, 1.52], null, 'hardware');
    part(null, 'bevel', '#c7b39b', [x, .58, 3.6], [.24, .98, 1.44], null, 'hardware');
    part(null, 'bevel', ink, [x, 1.09, 3.6], [.29, .135, 1.55], null, 'gloss');
    part(null, 'bevel', '#73ffdb', [x, 1.008, 3.6], [.255, .035, 1.48], null, 'light');
    part(null, 'box', ink, [x, .67, 4.32], [.127, .49, .025], null, 'gloss');
    for (const d of [-1, 1]) {
      kit.fine.part(null, 'box', '#82ffe1', [x + d * .032, .83, 4.338], [.088, .018, .012], [0, 0, -d * .62], 'light');
      kit.fine.part(null, 'ring', '#55dec9', [x, 1.161, 3.6 + d * .45], [.073, .073, .05], [-Math.PI / 2, 0, 0], 'light');
    }
  }
  for (const x of lanes) {
    const wings = [];
    for (const d of [-1, 1]) {
      const pivot = kit.object(null, [x + d * .65, .64, 3.6], 0, true);
      wings.push(pivot);
      part(pivot, 'box', '#94c5d7', [-d * .31, 0, 0], [.62, .8, .035], null, 'smoked');
      kit.fine.part(pivot, 'box', '#eefaf9', [-d * .31, .26, 0], [.61, .023, .04]);
      part(pivot, 'box', '#33d4df', [-d * .31, .4, 0], [.62, .018, .036], null, 'light');
      part(pivot, 'tube', graphite, [0, 0, 0], [.056, .87, .056], null, 'hardware');
    }
    let angle = 0;
    kit.animate((time, delta, context) => {
      const p = context.visitor;
      const open = p && p.y < 4 && (!x || Math.abs(p.x - x) < .8) && Math.hypot(p.x - x, p.z - 3.6) < 2.4
        || context.walkers.some(w => Math.abs(w.x - x) < .73 && Math.abs(w.z - 3.6) < 1.65);
      angle += ((open ? 1.55 : 0) - angle) * (1 - Math.exp(-9 * delta));
      wings[0].rotation.y = angle;
      wings[1].rotation.y = -angle;
    });
  }
}

function entrance(kit) {
  gates(kit);
  kit.high.part(null, 'box', graphite, [0, 4.45, 2.43], [5, 1.1, .09], null, 'hardware');
  kit.high.part(null, 'box', '#ffe7be', [0, 3.9, 2.47], [4.85, .022, .03], null, 'light');
  kit.high.decal(null, {
    key: 'hall-wordmark', at: [0, 4.18, 2.48], scale: [3.86, .47], size: [1024, 128], transparent: true,
    draw(ctx) {
      ctx.fillStyle = cream; ctx.textAlign = 'center'; ctx.font = 'bold 78px sans-serif';
      ctx.fillText('N E X O R A   S T U D I O', 512, 92);
    },
  });
  kit.person({ at: [2.98, 0, 5.13], yaw: -.75, pose: 'guard', seed: 'atrium-security', top: '#293349', legs: ink });
  const { part } = kit;
  for (const [size, y, tint] of [[2.93, .029, brass], [2.82, .034, '#303649'], [2.58, .039, '#e3dcd1']]) {
    part(null, 'drum', tint, [0, y, 6.13], [size, .009, size], null, 'stone');
  }
  for (const d of [-1, 1]) part(null, 'box', graphite, [d * .47, .049, 6.13], [.24, .014, 1.24], null, 'hardware');
  part(null, 'box', '#7846c9', [0, .052, 6.13], [.24, .014, 1.43], [0, .72, 0], 'gloss');
  for (const d of [-1, 1]) {
    part(null, 'box', brass, [2.72 * d, .028, 7.5], [.03, .011, 5.1], null, 'hardware');
    part(null, 'box', graphite, [2.8 * d, .028, 7.5], [.07, .011, 5.1], null, 'hardware');
    kit.high.part(null, 'bevel', graphite, [3.57 * d, 2.92, 4.85], [2.08, .79, .1], null, 'hardware');
    kit.high.decal(null, {
      key: 'atrium-' + d, at: [d * 3.57, 2.92, 4.91], size: [640, 200], scale: [1.97, .7],
      draw(ctx) {
        ctx.fillStyle = ink; ctx.fillRect(0, 0, 640, 200);
        ctx.textAlign = 'center'; ctx.fillStyle = '#b7a1ff'; ctx.font = 'bold 40px sans-serif'; ctx.fillText(d < 0 ? 'W E L C O M E' : 'N E X O R A', 320, 64);
        ctx.fillStyle = cream; ctx.font = 'bold 73px sans-serif'; ctx.fillText(d < 0 ? '← Reception' : 'Security →', 320, 156);
      },
    });
  }
}

// A pair of spirals on a continuous array of suspension wires.
function atrium(kit, level, roof) {
  const { part, rod } = kit.ceiling;
  const n = 24, z = 4.92;
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n;
    const x = 1.88 * Math.cos(a), depth = z + 1.58 * Math.sin(a);
    const base = level.index ? 0 : 4.08;
    const bottom = level.index ? 0 : base + ((i % 12) + .5) / n * (level.height - base);
    rod(null, brass, [x, bottom, depth], [x, level.height, depth], .009, 'hardware');
    for (let j = 0; j < 2; j++) {
      const phase = ((i + 12 * j) % n) / n;
      const y = base + (.5 / n + phase) * (level.height - base);
      const tint = ['#9665ff', '#ec4899', '#47e8ff', '#fff0ce'][(level.index + j * 2) % 4];
      const radius = j ? .064 : .104;
      part(null, 'ball', tint, [x, y, depth], [radius, radius, radius], null, 'light');
      if (!j) {
        if (level.index) part(null, 'ball', tint, [x, y, depth], [.15, .15, .15], null, 'glass');
        part(null, 'plane', tint, [x, y - .125, depth], [.74, .74, 1], [Math.PI / 2, 0, 0], 'glow');
      }
    }
  }
  if (level.y + level.height === roof) {
    part(null, 'ring', brass, [0, level.height - .08, z], [1.88, 1.58, 1], [Math.PI / 2, 0, 0], 'hardware');
  }
}

export function buildLobbies(plan, storeys) {
  entrance(storeys[0]);
  for (const level of plan.levels) {
    const kit = storeys[level.index];
    lobby(kit, level);
    if (!level.roof) atrium(kit, level, plan.roof);
  }
}
