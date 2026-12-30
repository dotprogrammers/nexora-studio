import { mug, palette, pendant, plant, rug, sofa, taskChair } from '../props.js';

const { brass, cream, ink, walnut } = palette;
const pi = Math.PI;
export const dusk = { ambient: 1.55, sun: 2.35, environment: .39, lamp: '#ffdaaa', glow: 10 };

// Finishes shared by the executive rooms. The front of each piece faces +z.
export function reeds(kit, width, height, color = walnut) {
  const count = Math.ceil(width / .105);
  kit.high.part(null, 'box', '#432b25', [0, height / 2, 0], [width, height, .08], null, 'wood');
  for (let i = 0; i < count; i++) {
    kit.high.part(null, 'bevel', color, [((i + .5) / count - .5) * width, height / 2, .056],
      [width / count * .72, height, .08], null, 'wood');
  }
}

export function orchid(kit, x, y, z, scale = 1) {
  const pot = kit.object(null, [x, y, z]);
  pot.scale.setScalar(scale);
  kit.part(pot, 'taper', cream, [0, .126, 0], [.31, .25, .31], null, 'gloss');
  kit.part(pot, 'drum', brass, [0, .24, 0], [.307, .018, .307], null, 'hardware');
  for (const side of [-1, 1]) {
    const offset = side < 0 ? 0 : .12;
    kit.rod(pot, '#37544a', [0, .23, 0], [side * .09, .7 + offset, 0], .009);
    kit.rod(pot, '#37544a', [side * .09, .7 + offset, 0], [side * .29, .79 + offset, 0], .009);
    for (let i = 0; i < 3; i++) {
      kit.part(pot, 'ball', i % 2 ? '#4c7459' : '#305441', [side * .097, .29, (i - 1) * .06], [.045, .028, .18], [.3, side * (.58 + i * .85), 0]);
      const bloom = kit.object(pot, [side * (.11 + i * .085), .704 + i * .04 + offset, .022], (i - 1) * .46);
      for (let j = 0; j < 4; j++) {
        const a = j * pi / 2 + .3;
        kit.fine.part(bloom, 'ball', j === 1 ? '#e8a2c0' : '#fff4ee', [Math.cos(a) * .04, Math.sin(a) * .04, .013], [.044, .032, .024], [0, 0, a]);
      }
      kit.part(bloom, 'ball', '#c76183', [0, 0, .04], [.024, .025, .02]);
    }
  }
}

export function print(kit, x, y, z, yaw, width, height) {
  const frame = kit.object(null, [x, y, z], yaw);
  kit.high.part(frame, 'bevel', brass, [0, 0, 0], [width + .065, height + .065, .075], null, 'hardware');
  kit.high.decal(frame, {
    key: 'executive-dunes', at: [0, 0, .04], scale: [width, height], size: [640, 640], lit: true,
    draw(c) {
      c.fillStyle = '#f1e3cb';
      c.fillRect(0, 0, 640, 640);
      c.beginPath();
      c.arc(242, 223, 105, 0, 2 * pi);
      c.fillStyle = '#c46848';
      c.fill();
      for (let i = 0; i < 48; i++) {
        c.strokeStyle = '#b08a57';
        c.beginPath();
        c.arc(242, 223, 119 + i * 7, -.96, .55);
        c.stroke();
      }
      ['#d5aa78', '#a55943', '#476663', '#233542'].forEach((color, i) => {
        c.beginPath();
        c.moveTo(0, 250 + i * 65);
        c.bezierCurveTo(300, 470 - i * 20, 320, 50 + i * 182, 640, 245 + i * 80);
        c.lineTo(640, 640);
        c.lineTo(0, 640);
        c.fillStyle = color;
        c.fill();
      });
    },
  });
}

export function lamp(kit, x, z, y = 0, height = 1.92) {
  const radius = height > 1 ? .31 : .19;
  kit.part(null, 'drum', brass, [x, y + .025, z], [radius, .05, radius], null, 'hardware');
  kit.rod(null, brass, [x, y, z], [x, y + height, z], .024, 'hardware');
  kit.part(null, 'drum', '#ffdda4', [x, y + height, z], [radius * 2, radius * 1.24, radius * 2], null, 'light');
  for (const side of [-1, 1]) {
    kit.part(null, 'drum', brass, [x, y + height + side * radius * .62, z], [radius * 2.02, .02, radius * 2.02], null, 'hardware');
    kit.part(null, 'plane', '#ffba74', [x, y + height, z], [radius * 6, radius * 5, 1], [0, side * pi / 2, 0], 'glow');
  }
}

function checkIn(kit, h) {
  const { part, high } = kit;
  reeds(kit, 3.28, h);
  high.part(null, 'bevel', '#263839', [0, 2.51, .118], [2.97, 1.34, .095], null, 'stone');
  high.decal(null, {
    key: 'executive-sign', size: [768, 320], at: [0, 2.51, .17], scale: [2.92, 1.22], transparent: true,
    draw(c) {
      c.textAlign = 'center';
      c.fillStyle = '#ffd894';
      c.font = 'bold 106px Georgia';
      c.fillText('N', 384, 148);
      c.fillRect(298, 178, 172, 3);
      c.font = 'bold 49px Arial';
      c.fillText('EXECUTIVE FLOOR', 384, 260);
    },
  });
  for (const s of [-1, 1]) high.part(null, 'box', '#ffdfae', [s * 1.51, 2.51, .13], [.024, 1.23, .035], null, 'light');
  // A bowed stone face over a fluted timber plinth.
  const radius = 2.43;
  for (let i = -12; i <= 12; i++) {
    const a = i * .05;
    const panel = kit.object(null, [radius * Math.sin(a), 0, radius * Math.cos(a) - .27], a);
    part(panel, 'box', walnut, [0, .48, -.29], [.13, .88, .5], null, 'wood');
    part(panel, 'bevel', '#ad7654', [0, .48, -.034], [.075, .82, .06], null, 'wood');
    part(panel, 'box', brass, [0, .194, -.012], [.13, .046, .035], null, 'hardware');
    part(panel, 'box', '#ffda9d', [0, .811, 0], [.13, .036, .035], null, 'light');
    part(panel, 'box', '#e4d5bf', [0, .98, -.28], [.13, .291, .7], null, 'stone');
    part(panel, 'box', brass, [0, 1.082, .074], [.13, .018, .015], null, 'hardware');
  }
  kit.block(0, 1.81, 2.77, .85);
  taskChair(kit, 0, 1.09, 0, '#563831');
  kit.block(0, 1.09, .72, .61);
  kit.person({ seed: 'host', at: [0, 0, 1.09], pose: 'sit-type', top: '#365d5c', outfit: 'suit', seat: .69 });
  part(null, 'bevel', walnut, [0, 1.02, 1.52], [1.63, .066, .42], null, 'wood');
  part(null, 'bevel', ink, [0, 1.07, 1.46], [.48, .026, .16]);
  part(null, 'bevel', '#524c47', [.59, 1.34, 1.79], [.72, .418, .04], [0, .34, 0], 'hardware');
  part(null, 'tube', brass, [.59, 1.19, 1.79], [.054, .16, .054], null, 'hardware');
  orchid(kit, -1.03, 1.126, 1.64, .63);
  mug(kit.fine, -.54, 1.13, 1.73);
  for (let i = 0; i < 3; i++) kit.fine.part(null, 'bevel', [ink, brass, cream][i], [-.42, 1.14 + .019 * i, 2.02], [.27, .02, .17], [0, .09 * i, 0]);
}

export default {
  type: 'assistant', mood: dusk,
  tour: room => [
    { eye: [room.doorway - .92, 1.8, -3.76], look: [-1.04, 1.57, -1.22], text: 'Check in on the executive floor' },
    { eye: [1.38, 1.8, .47], look: [-1.75, 1.23, 2.69], text: 'The window lounge' },
    { eye: [-.68, 1.8, 1.39], look: [2.36, 1.28, 2.05], text: 'A quiet seat beside the art' },
  ],
  build(room, kit) {
    const w = room.width / 2;
    const { part, rod, block } = kit;
    const counter = 1.99 - w;
    checkIn(kit.in(kit.object(null, [counter, 0, .15], pi)), room.height);
    kit.block(counter, .15, 3.28, .17);
    print(kit, counter, 1.96, .24, 0, 1.6, 1.71);
    for (const s of [-1, 1]) {
      kit.high.part(null, 'box', '#ffe2ad', [counter + s * 1.24, 1.88, .22], [.034, 3.23, .04], null, 'light');
      const strip = kit.object(null, [.17 - w, 0, -2.1 + s * 1.31], pi / 2);
      reeds(kit.in(strip), 1.73, room.height);
      kit.high.part(strip, 'box', '#ffdfa5', [0, 1.9, .13], [.049, 2.7, .05], null, 'light');
    }
    part(null, 'box', '#d1bdaa', [0, .02, -2.04], [room.width - .22, .021, 4.62], null, 'stone');
    rug(kit, 0, 2.54, room.width - .68, 3.39, '#a99983', '#78644e');
    for (const s of [-1, 1]) {
      const x = s * (w - .83);
      sofa(kit, x, 2.52, -s * pi / 2, 2.47, '#d8c4a2', '#49706b');
      block(x, 2.52, .96, 2.45);
      print(kit, s * (w - .18), 2.05, 1.39, -s * pi / 2, 1.29, 1.4);
      pendant(kit, s * .44, 2.69, room.height, s < 0 ? .76 : 1.04, brass, .67);
    }
    lamp(kit, w - .62, .43);
    plant(kit, .63 - w, .83, .73, 4);
    kit.person({ seed: 'appointment', at: [.9 - w, 0, 2.46], yaw: pi / 2, pose: 'sit-drink', seat: .63, top: '#654955' });
    part(null, 'drum', walnut, [0, .31, 2.76], [.83, .54, .83], null, 'wood');
    part(null, 'drum', brass, [0, .56, 2.76], [1.56, .045, 1.13], null, 'hardware');
    part(null, 'drum', cream, [0, .618, 2.76], [1.61, .086, 1.18], null, 'stone');
    block(0, 2.76, 1.58, 1.16);
    orchid(kit, .19, .66, 2.85, .77);
    for (let j = 0; j < 3; j++) part(null, 'bevel', ['#375657', cream, '#b57453'][j], [-.31, .681 + j * .04, 2.64], [.32, .04, .43], [0, -.2 + .13 * j, 0]);
    const stand = kit.object(null, [w - .54, 0, -2.42]);
    part(stand, 'drum', ink, [0, .04, 0], [.56, .08, .56], null, 'hardware');
    rod(stand, walnut, [0, .06, 0], [0, 2.08, 0], .04, 'wood');
    for (let i = 0; i < 6; i++) {
      const end = [.27 * Math.sin(i * pi / 3), 2.06 - i * .073, .27 * Math.cos(i * pi / 3)];
      rod(stand, brass, [0, end[1] - .29, 0], end, .019, 'hardware');
      part(stand, 'ball', brass, end, [.039, .039, .039], null, 'hardware');
    }
    part(stand, 'soft', '#344452', [-.22, 1.12, -.12], [.3, 1.18, .22], [0, .4, -.09], 'fabric');
    block(w - .54, -2.42, .59, .59);
    plant(kit, .79 - w, -3.67, 1.36, 4);
    block(.79 - w, -3.67, .68, .68);
  },
};
