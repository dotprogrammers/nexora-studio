import { laptop, mug, palette, plant, table, taskChair } from '../props.js';

const { ink, graphite, steel, brass, cyan, cream, walnut } = palette;
const half = Math.PI / 2, mint = '#8de5cb';

function feed(c, index) {
  const rect = (color, ...coords) => { c.fillStyle = color; c.fillRect(...coords); };
  const poly = (color, ...points) => {
    c.fillStyle = color; c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath(); c.fill();
  };
  const person = (x, y) => {
    rect('#20324a', x, y, 7, 17); rect('#20324a', x + 9, y, 6, 17);
    rect('#5a4d72', x - 2, y - 19, 19, 24); rect('#d6aa8a', x + 2, y - 30, 11, 11);
  };
  rect('#a7c7d0', 0, 0, 512, 280);
  rect('#728698', 0, 92, 512, 200);
  if (index === 0) {
    rect('#486a61', 0, 55, 512, 58);
    poly('#465867', 164, 87, 349, 87, 478, 280, 10, 280);
    for (let i = 0; i < 28; i++) rect('#233947', i * 19, 71, 6, 62);
    rect('#97acbe', 132, 68, 256, 64);
    rect('#253952', 100, 44, 306, 28);
    for (const x of [111, 368]) rect('#334657', x, 68, 28, 89);
    rect(cream, 146, 127, 215, 9);
    for (let i = 0; i < 7; i++) rect('#b65942', 150 + i * 31, 127, 14, 9);
    person(87, 182);
  } else if (index === 2) {
    for (let i = 0; i < 8; i++) {
      const x = i * 77;
      poly(cream, x, 94, x + 3, 94, x - 37, 198, x - 42, 198);
      if (i % 3 === 1) continue;
      rect('#314456', x, 105, 47, 69); rect(i % 2 ? '#b45748' : '#e7dac5', x, 97, 46, 70);
      rect('#364959', x + 3, 129, 40, 18); rect('#283945', x + 4, 103, 38, 8);
    }
    rect('#4c7369', 0, 0, 512, 76);
    for (let i = 0; i < 5; i++) rect(cream, i * 117, 216, 68, 4);
  } else {
    rect('#d3c9b3', 0, 0, 512, 91);
    for (let i = 5; i >= 1; i--) {
      const x = 245 - i * 46, y = 116 + i * 18;
      rect('#364d66', x, 0, 10, y); rect('#364d66', 502 - x, 0, 10, y);
      rect('#fff1c9', x, 22 + i * 6, 512 - x * 2, 4);
      rect('#91abba', x, y, 512 - x * 2, 3);
    }
    if (index === 1) for (let i = 0; i < 4; i++) {
      rect('#2a4254', 128 + i * 79, 130, 24, 57);
      rect(mint, 128 + i * 79, 133, 24, 5);
    }
    person(188, 204); person(279, 142);
  }
  for (let i = 0; i < 280; i += 4) rect('#0c233129', 0, i, 512, 1);
  rect('#101c2c', 0, 238, 512, 42); rect(cyan, 0, 238, 8, 42);
  c.font = 'bold 24px sans-serif'; c.fillStyle = '#edf7ff';
  c.fillText(['Main gate', 'Grand hall', 'Parking', 'Corridor'][index], 22, 268);
  c.fillStyle = mint; c.fillText('Sample', 406, 268);
}

export default {
  type: 'security',
  mood: { ambient: 1.18, sun: 2.25, lamp: '#addcff', glow: 10 },
  tour: room => [
    { eye: [room.doorway, 1.8, -3.5], look: [room.width / 2 - .6, 1.55, -.67], text: 'Inside the security center' },
    { eye: [-1.44, 1.8, -1.02], look: [room.width / 2, 2.08, -1.18], text: 'Camera wall with sample views' },
    { eye: [-.48, 1.8, .55], look: [-room.width / 2, 1.72, 1.13], text: 'Staff use the access panel here' },
    { eye: [-1.55, 1.8, 3.96], look: [.72, 1.26, 2.29], text: 'Sign the visitor log and collect a key' },
  ],
  build(room, kit) {
    const { part, fine, high, block, person } = kit;
    const edge = room.width / 2;
    const wall = kit.object(null, [edge - .2, 0, -1.33], -half);
    high.part(wall, 'bevel', graphite, [0, 1.99, 0], [5.59, 3.98, .16], null, 'hardware');
    for (let i = -18; i <= 18; i++) high.part(wall, 'box', '#455669', [i * .15, 2, .09], [.074, 3.89, .052]);
    for (const y of [1.21, 3.78]) high.part(wall, 'box', cyan, [0, y, .15], [5.25, .029, .045], null, 'light');
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 - .5) * 2.23, y = i < 2 ? 3.09 : 1.9;
      high.part(wall, 'bevel', ink, [x, y, .17], [2.22, 1.19, .11]);
      high.decal(wall, { key: 'security-cam-' + i, at: [x, y, .236], scale: [2.12, 1.12], size: [512, 280], draw: c => feed(c, i) });
    }

    const dx = edge - .94;
    table(kit, dx, -1.33, -half, 5.12, 1.13, 1, walnut);
    block(dx, -1.33, 1.14, 5.12);
    part(wall, 'bevel', graphite, [0, .65, .37], [4.92, .65, .08]);
    part(wall, 'box', mint, [0, 1, 1.313], [4.82, .018, .015], null, 'light');
    taskChair(kit, dx - 1, -1.89, half);
    block(dx - 1, -1.89, .71, .69);
    person({ at: [dx - 1, 0, -1.89], yaw: half, seat: .71, pose: 'sit-type', top: '#314164', seed: 'watch' });
    for (const z of [-1.89, -.57]) {
      part(null, 'bevel', '#20303b', [dx - .17, 1.06, z], [.64, .023, 1.01]);
      part(null, 'bevel', steel, [dx - .22, 1.085, z], [.23, .026, .61], null, 'hardware');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 11; j++) {
        fine.part(null, 'box', j || i ? ink : cyan, [dx - .3 + i * .05, 1.107, z - .26 + j * .051], [.038, .02, .042]);
      }
      part(null, 'ball', ink, [dx - .24, 1.09, z + .415], [.1, .04, .069]);
      for (let i = -3; i <= 3; i++) part(null, 'bevel', i === 0 ? mint : '#4a6476', [dx + .077, 1.1, z + i * .1], [.1, .05, .077], null, 'light');
    }
    for (let i = 0; i < 3; i++) {
      const z = .42 + .24 * i;
      part(null, 'bevel', graphite, [dx, 1.106, z], [.33, .12, .23]);
      part(null, 'bevel', ink, [dx, 1.29, z], [.117, .34, .188], [0, 0, -.12]);
      fine.rod(null, ink, [dx, 1.39, z + .065], [dx + .04, 1.72, z + .065], .016);
      fine.part(null, 'box', mint, [dx - .065, 1.34, z], [.018, .069, .13], null, 'light');
      for (let j = 0; j < 4; j++) fine.part(null, 'box', steel, [dx - .08, 1.21 + .02 * j, z], [.012, .008, .119]);
    }
    mug(kit, dx, 1.045, -3.12);
    const keys = kit.object(null, [edge - .24, 0, 2.32], -half);
    high.part(keys, 'bevel', walnut, [0, 1.98, 0], [1.62, 1.63, .21], null, 'wood');
    high.part(keys, 'box', '#344154', [0, 1.98, .11], [1.48, 1.49, .042]);
    for (let i = -2; i <= 2; i++) for (const y of [1.68, 2.11, 2.54]) {
      if (i === 1 && y === 2.11) continue;
      const x = i * .28;
      high.part(keys, 'ring', brass, [x, y, .17], [.07, .07, .24], null, 'metal');
      high.part(keys, 'box', brass, [x, y - .119, .17], [.03, .135, .03], null, 'hardware');
      high.part(keys, 'box', i % 2 ? cream : cyan, [x + .06, y - .089, .19], [.074, .127, .025], [0, 0, .21]);
    }
    high.part(keys, 'box', '#e5fcff', [0, 1.98, .22], [1.45, 1.45, .015], null, 'glass');

    table(kit, .7, 2.78, 0, 2.29, .93, 1);
    block(.7, 2.78, 2.29, .93);
    part(null, 'bevel', graphite, [.7, .63, 3.17], [2.1, .69, .08]);
    kit.decal(null, { key: 'visitor-log', at: [.7, .69, 3.22], scale: [1.57, .33], size: [512, 108],
      draw(c) {
        c.fillStyle = '#1e3241'; c.fillRect(0, 0, 512, 108);
        c.fillStyle = cream; c.font = 'bold 55px sans-serif'; c.fillText('VISITOR  LOG', 58, 75);
      } });
    laptop(kit, 1.14, 1.05, 2.71, .13, 1);
    part(null, 'bevel', ink, [.26, 1.064, 2.9], [.59, .036, .51]);
    for (const x of [.124, .393]) {
      part(null, 'box', cream, [x, 1.09, 2.9], [.26, .02, .46]);
      for (let i = -4; i <= 4; i++) fine.part(null, 'box', steel, [x, 1.101, 2.9 + i * .043], [.215, .002, .005]);
    }
    fine.rod(null, brass, [.49, 1.113, 2.82], [.63, 1.113, 3.08], .014);
    person({ at: [.66, 0, 1.92], yaw: -.49, pose: 'guard', top: '#354566', seed: 'access' });
    block(.66, 1.92, .55, .45);
    plant(kit, edge - .51, 3.81, .94, 1);
    block(edge - .51, 3.81, .46, .46);

    const surround = kit.object(null, [-edge + .134, 0, 1.12], half);
    high.part(surround, 'box', walnut, [0, 2.05, 0], [2.25, 4.1, .07], null, 'wood');
    for (let j = -7; j <= 7; j++) high.part(surround, 'box', '#ac724c', [.144 * j, 2.05, .04], [.066, 4.1, .042], null, 'wood');
    high.decal(surround, { key: 'security-panel', at: [0, 2.4, .076], scale: [1.96, .48], size: [512, 128],
      draw(c) {
        c.fillStyle = '#132535'; c.fillRect(0, 0, 512, 128);
        c.fillStyle = mint; c.font = 'bold 55px sans-serif'; c.fillText('ACCESS', 32, 84);
        c.fillStyle = cream; c.font = '34px sans-serif'; c.fillText('Staff only', 315, 81);
      } });
    const access = kit.object(null, [-edge + .266, 1.48, 1.12], half);
    high.part(access, 'bevel', graphite, [0, 0, 0], [.49, .82, .16]);
    high.part(access, 'box', mint, [0, .25, .082], [.36, .106, .015], null, 'light');
    for (let i = -1; i <= 1; i++) for (let j = 0; j < 4; j++) high.part(access, 'bevel', cream, [i * .12, .079 - j * .11, .093], [.084, .072, .025]);
  },
};
