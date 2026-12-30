import { palette, planter } from '../props.js';

const { brass, cream, ink, graphite, walnut, cyan, violet, pink, steel } = palette;
const half = Math.PI / 2;
const colors = ['#b19cff', '#82e5ef', '#ffa3cb', '#fcd696', '#8ee2c0', '#a0bff5'];

function stages(c) {
  c.fillStyle = '#121f33'; c.fillRect(0, 0, 1920, 384);
  c.textAlign = 'center'; c.font = 'bold 45px sans-serif'; c.fillStyle = '#fff3d7';
  c.fillText('N E X O R A     /     P R O J E C T   J O U R N E Y', 960, 76);
  c.fillStyle = '#456280'; c.fillRect(160, 182, 1600, 4);
  ['Brief', 'Plan', 'Build', 'Test', 'Release', 'Feedback'].forEach((label, i) => {
    const x = 160 + i * 320;
    c.fillStyle = colors[i]; c.beginPath(); c.arc(x, 184, 51, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#101b2f'; c.font = 'bold 43px sans-serif'; c.fillText('0' + (i + 1), x, 199);
    c.fillStyle = '#f4f1ec'; c.font = 'bold 53px sans-serif'; c.fillText(label, x, 320);
  });
}

function panorama(kit, edge) {
  const wall = kit.object(null, [-edge + .36, 2.05, 1.1], half);
  for (let i = -2; i <= 2; i++) {
    const a = i * .214;
    const panel = kit.object(wall, [5.58 * Math.sin(a), 0, 5.58 * (1 - Math.cos(a))], -a);
    kit.high.part(panel, 'bevel', graphite, [0, 0, 0], [1.22, 3.22, .16], null, 'hardware');
    for (const s of [-1, 1]) kit.high.part(panel, 'box', colors[0], [0, s * 1.56, .087], [1.19, .02, .024], null, 'light');
    kit.high.decal(panel, { key: 'gallery-horizon-' + i, at: [0, 0, .09], size: [384, 960], scale: [1.166, 3],
      draw(c) {
        c.save(); c.translate(-(i + 2) * 384, 0);
        const gradient = c.createLinearGradient(0, 0, 0, 960);
        gradient.addColorStop(0, '#0b152e'); gradient.addColorStop(.65, '#37366d'); gradient.addColorStop(1, '#10172b');
        c.fillStyle = gradient; c.fillRect(0, 0, 1920, 960);
        for (let j = 0; j < 56; j++) {
          c.strokeStyle = j < 25 ? '#8de0ea' : '#e69ecf'; c.lineWidth = 2;
          c.beginPath();
          for (let x = 0; x <= 1920; x += 4) c.lineTo(x, 549 + 4 * j + 133 * Math.sin(x * .006 + j * .046) + 63 * Math.sin(x * .009 - j * .059));
          c.stroke();
        }
        c.fillStyle = '#fff2dd'; c.textAlign = 'center'; c.font = 'bold 74px sans-serif'; c.fillText('N E X O R A', 960, 252);
        c.font = '39px sans-serif'; c.fillText('DESIGN', 576, 319); c.fillText('ENGINEERING', 960, 319); c.fillText('EXPERIENCE', 1344, 319);
        c.restore();
      } });
    kit.block(-edge + .36 + 5.58 * (1 - Math.cos(a)), 1.1 - 5.58 * Math.sin(a), .48, 1.18);
  }
}

function prototype(kit, x, i) {
  const { part, fine } = kit;
  const base = kit.object(null, [x, 0, -2.69]);
  part(base, 'plane', 'white', [0, .038, 0], [2, 1.86, 1], [-half, 0, 0], 'contact');
  for (const [y, h, d, tint, mat] of [[.095, .19, 1.06, graphite, 'hardware'], [.208, .039, 1.1, colors[i], 'light'],
    [.65, .85, 1.15, cream, 'stone'], [1.09, .055, 1.18, brass, 'hardware'], [1.14, .05, 1.24, colors[i], 'light'], [1.18, .052, 1.17, ink, 'gloss']]) {
    part(base, 'bevel', tint, [0, y, 0], [d, h, d], null, mat);
  }
  kit.block(x, -2.69, 1.24, 1.24);
  const model = kit.object(base, [0, 1.21, 0], -.19);
  if (i < 2) {
    const phone = i === 0, w = phone ? .49 : 1, h = phone ? .94 : .62;
    part(model, 'bevel', steel, [0, .044, 0], [w, .085, phone ? .39 : .68], null, 'hardware');
    if (!phone) {
      for (let j = 0; j < 5; j++) for (let k = -6; k <= 6; k++) fine.part(model, 'box', ink, [k * .069, .092, j * .064 - .199], [.057, .014, .049]);
      fine.part(model, 'bevel', '#6e7c89', [0, .087, .209], [.35, .009, .183]);
    }
    const screen = kit.object(model, [0, .07 + h / 2, phone ? 0 : -.32]);
    screen.rotation.x = -.14;
    part(screen, 'bevel', ink, [0, 0, 0], [w, h, .063], null, 'gloss');
    part(screen, 'plane', 'white', [0, 0, .034], [w - .05, h - .06, 1], null, 'screen1');
    fine.part(screen, 'disc', graphite, [0, h / 2 - .028, .037], [.026, .026, 1]);
  } else if (i === 2) {
    for (const s of [-1, 1]) {
      part(model, 'soft', graphite, [s * .15, .081, .05], [.21, .16, .34]);
      part(model, 'ball', cream, [s * .334, .351, .02], [.082, .19, .106], [0, 0, s * .28], 'gloss');
    }
    part(model, 'soft', cream, [0, .34, 0], [.49, .43, .39], null, 'gloss');
    part(model, 'disc', violet, [0, .34, .201], [.115, .115, 1], null, 'light');
    const head = kit.object(model, [0, .78, 0], 0, true);
    kit.animate(t => { head.rotation.y = Math.sin(t * 1.4) * .54; });
    part(head, 'soft', cream, [0, 0, 0], [.73, .48, .5], null, 'gloss');
    part(head, 'soft', ink, [0, 0, .212], [.604, .363, .127], null, 'gloss');
    for (const s of [-1, 1]) part(head, 'ball', cyan, [s * .135, 0, .28], [.032, .072, .014], null, 'light');
    fine.rod(head, steel, [0, .2, 0], [0, .32, 0], .016);
    part(head, 'ball', pink, [0, .33, 0], [.044, .044, .044], null, 'light');
  } else {
    part(model, 'bevel', '#699179', [0, .045, 0], [.98, .09, .84]);
    for (let j = 0; j < 6; j++) {
      const w = j === 5 ? .59 : .87;
      part(model, 'box', '#3a6278', [0, .16 + .142 * j, -.04], [w, .138, .45], null, 'gloss');
      part(model, 'bevel', cream, [0, .23 + .142 * j, -.04], [w + .065, .036, .53]);
      for (let k = -3; k <= 3; k++) fine.part(model, 'box', colors[3], [k * w / 8, .157 + .142 * j, .19], [.04, .068, .015], null, 'light');
    }
    for (const s of [-1, 1]) part(model, 'cone', '#417553', [s * .38, .22, .31], [.143, .29, .143]);
  }
}

export default {
  type: 'gallery',
  mood: { ambient: 1.16, sun: 2.44, lamp: '#c1dbff', glow: 13 },
  tour: room => [
    { eye: [room.doorway, 1.8, -3.42], look: [.69, 1.48, 1.64], text: 'Step into the experience gallery' },
    { eye: [-3.41, 1.8, -.6], look: [1.42, 1.68, -2.85], text: 'From a brief to a working prototype' },
    { eye: [1.14, 1.8, .24], look: [1.14, 2.16, -3.45], text: 'Explore a robot and a scale model' },
    { eye: [4.05, 1.8, .01], look: [.1, 1.48, 1.76], text: 'Join a guided design demonstration' },
  ],
  build(room, kit) {
    const { part, high, block, person } = kit;
    const edge = room.width / 2;
    const wall = kit.object(null, [1.12, 2.98, -4.23]);
    high.part(wall, 'bevel', walnut, [0, -.92, 0], [8.22, 4.05, .17], null, 'wood');
    high.part(wall, 'bevel', '#fff3d7', [0, 0, .103], [8.14, 1.73, .08], null, 'light');
    high.decal(wall, { key: 'gallery-stages', size: [1920, 384], draw: stages, at: [0, 0, .158], scale: [8.04, 1.61] });
    for (let i = 0; i < 4; i++) prototype(kit, -1.88 + 2 * i, i);
    panorama(kit, edge);

    for (const z of [-1.45, 3.65]) {
      part(null, 'box', steel, [0, .03, z], [room.width - 3.4, .035, .071], null, 'hardware');
      part(null, 'box', z < 0 ? cyan : colors[0], [0, .052, z], [room.width - 3.42, .013, .028], null, 'light');
    }
    const table = kit.object(null, [.72, 0, 1.94]);
    for (const [y, h, d, tint, mat] of [[.067, .13, 1.63, ink, 'hardware'], [.144, .03, 1.57, cyan, 'light'],
      [.54, .76, 1.24, cream, 'stone'], [.96, .11, 2.34, graphite, 'hardware'], [1.03, .04, 2.29, colors[0], 'light'], [1.071, .056, 2.27, '#111e31', 'gloss']]) {
      part(table, 'drum', tint, [0, y, 0], [d, h, d], null, mat);
    }
    block(.72, 1.94, 2.16, 2.16);
    for (let j = 1; j <= 3; j++) part(table, 'ring', cyan, [0, 1.11, 0], [.3 * j, .3 * j, .19], [half, 0, 0], 'light');
    const globe = kit.object(table, [0, 1.58, 0], 0, true);
    part(globe, 'ball', cyan, [0, 0, 0], [.43, .43, .43], null, 'glass');
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      part(globe, 'ring', colors[i], [0, 0, 0], [.427, .427, .16], [0, a / 2, 0], 'light');
      part(table, 'drum', colors[i], [.9 * Math.sin(a), 1.121, .9 * Math.cos(a)], [.16, .025, .16], null, 'light');
    }
    kit.animate((t, delta, context) => {
      const v = context.visitor;
      const close = v && v.y < 4 && Math.hypot(v.x - room.x - .72, v.z - room.z - 1.94) < 2.5;
      globe.rotation.y += delta * (close ? 1.7 : .39);
      globe.rotation.z = .35;
      globe.position.y += (1.63 + .05 * Math.sin(t * 2) + (close ? .16 : 0) - globe.position.y) * Math.min(1, delta * 6);
    });
    person({ at: [-1.04, 0, 1.86], yaw: half, pose: 'present', seed: 'gallery-guide', top: '#8668b9' });
    person({ at: [1.84, 0, 3.16], yaw: -2.09, pose: 'listen', seed: 'guest-design' });
    person({ at: [2.69, 0, 2.31], yaw: -1.76, pose: 'tablet', seed: 'guest-model', top: '#c58253' });
    for (const [x, z] of [[-1.04, 1.86], [1.84, 3.16], [2.69, 2.31]]) block(x, z, .49, .47);
    planter(kit, edge - .56, 1.71, .62, 4.1, .57, '#454e5a');
    block(edge - .56, 1.71, .62, 4.1);
  },
};
