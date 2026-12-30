import { palette, taskChair, roundTable, armchair, plant, mug } from '../props.js';

const { ink, graphite, brass, steel, cyan, violet } = palette;
const aqua = '#5af1ff', mint = '#66f4b9', lilac = '#bc99ff';

function header(c, title) {
  c.fillStyle = '#071429'; c.fillRect(0, 0, 512, 256);
  c.fillStyle = '#e2f8ff'; c.font = 'bold 18px sans-serif'; c.fillText(title, 19, 28);
  c.fillStyle = aqua; c.font = '15px monospace'; c.fillText('Sample', 433, 28);
  c.fillStyle = '#254264'; c.fillRect(18, 41, 476, 1);
}

// Silhouettes for a compact, dotted world map.
const continents = [
  [27, 84, 58, 62, 123, 60, 157, 74, 136, 85, 159, 86, 107, 113, 111, 127, 94, 123, 118, 147, 92, 137, 61, 98],
  [112, 144, 129, 137, 171, 157, 155, 184, 136, 199, 129, 229, 120, 208, 121, 181, 107, 157],
  [153, 56, 201, 48, 189, 73, 164, 86],
  [210, 111, 236, 109, 257, 121, 279, 146, 297, 141, 277, 167, 260, 203, 244, 202, 236, 158, 214, 157, 199, 136],
  [209, 104, 225, 85, 239, 65, 260, 76, 317, 51, 438, 67, 465, 82, 408, 92, 382, 130, 360, 127, 375, 161, 352, 144, 339, 123, 321, 150, 310, 121, 279, 137, 260, 103, 238, 98],
  [385, 187, 410, 169, 427, 175, 436, 197, 418, 210, 389, 205],
  [355, 157, 391, 160, 410, 172, 373, 168],
];
function network(c, w, h, time) {
  header(c, 'NEXORA   /   Global routes');
  c.beginPath();
  for (const points of continents) {
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
  }
  c.save(); c.clip(); c.fillStyle = '#38739d';
  for (let y = 48; y < 230; y += 4) for (let x = 25; x < 470; x += 4) c.fillRect(x, y, 3, 3);
  c.restore();
  const points = [[71, 102], [117, 103], [152, 179], [228, 91], [255, 184], [321, 129], [367, 151], [405, 111], [421, 197]];
  for (const [i, j] of [[0, 1], [1, 2], [1, 3], [2, 3], [3, 4], [3, 5], [3, 7], [5, 6], [6, 7], [6, 8]]) {
    const [x, y] = points[i], [a, b] = points[j], t = (time * .29 + i * .31) % 1;
    c.strokeStyle = i % 2 ? aqua : lilac; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + a) / 2, (y + b) / 2 - 43, a, b); c.stroke();
    c.fillStyle = 'white'; c.fillRect(x + t * (a - x) - 1, y + t * (b - y) - 86 * t * (1 - t) - 1, 3, 3);
  }
  for (const [x, y] of points) {
    c.fillStyle = '#47e2ff50'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill();
    c.fillStyle = mint; c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill();
  }
}
function health(c, w, h, time) {
  header(c, 'Service health');
  ['Compute', 'Storage', 'Network', 'Cooling'].forEach((name, i) => {
    const x = 18 + i % 2 * 244, y = i > 1 ? 154 : 54;
    c.fillStyle = '#132946'; c.fillRect(x, y, 231, 87);
    c.fillStyle = '#e1f2ff'; c.font = 'bold 17px sans-serif'; c.fillText(name, x + 12, y + 25);
    c.fillStyle = mint; c.font = '14px monospace'; c.fillText('OK', x + 194, y + 24);
    for (let n = 0; n < 34; n++) {
      const v = 21 + 9 * Math.sin(i * 14 + .64 * n + time) + 7 * Math.sin(n * 7 + 2 * time);
      c.fillStyle = i % 2 ? lilac : aqua; c.fillRect(x + 13 + n * 6, y + 75 - v, 4, v);
    }
  });
}
function events(c, w, h, time) {
  header(c, 'Event log');
  const labels = ['Replica synced', 'Route verified', 'Job completed', 'Backup checked', 'Session opened', 'Link restored'];
  c.font = '16px monospace';
  for (let i = 0; i < 6; i++) {
    const y = 67 + i * 32, n = Math.floor(time / 2) + 6 - i;
    c.fillStyle = '#95b8df'; c.fillText('NODE  0' + (1 + n % 8), 18, y);
    c.fillStyle = '#def6ff'; c.fillText(labels[n % 6], 157, y);
    c.fillStyle = mint; c.fillText('PASS', 441, y);
    c.fillStyle = '#1a304f'; c.fillRect(18, y + 11, 475, 1);
  }
}
const screens = [health, network, events];

function display(k, parent, index, at, width, height, live) {
  const g = k.object(parent, at);
  k.part(g, 'bevel', ink, [0, 0, 0], [width + .06, height + .06, .09], null, 'gloss');
  if (!live) k.fine.part(g, 'box', aqua, [0, -.02, -.047], [.14, .014, .01], null, 'light');
  k.decal(g, { key: 'noc-' + index, at: [0, 0, .048], scale: [width, height], draw: screens[index], rate: live ? 2 : 0 });
}

function consoleDesk(k, x, z, side, row) {
  const unit = k.object(null, [x, 0, z], side * .23), scope = k.in(unit);
  const { part, fine } = scope, hue = row ? lilac : aqua;
  scope.block(0, .3, 1.86, 1.45);
  part(null, 'bevel', '#48586e', [0, 1, 0], [1.95, .11, .83], null, 'hardware');
  part(null, 'box', hue, [0, .961, .409], [1.79, .016, .012], null, 'light');
  part(null, 'bevel', graphite, [0, .51, -.24], [1.65, .93, .23]);
  for (const s of [-1, 1]) {
    part(null, 'bevel', ink, [s * .79, .51, 0], [.1, .96, .7], null, 'hardware');
    part(null, 'tube', steel, [s * .41, 1.22, -.21], [.054, .31, .054], null, 'hardware');
    const monitor = scope.object(null, [s * .412, 1.44, -.21], -s * .14);
    display(scope, monitor, (side + 2 + row + s) % 3, [0, 0, 0], .736, .398, false);
  }
  part(null, 'bevel', ink, [0, 1.072, .202], [.55, .031, .17]);
  for (let j = 0; j < 4; j++) fine.part(null, 'box', '#617284', [0, 1.09, .146 + j * .036], [.49, .006, .019]);
  fine.part(null, 'ball', steel, [.39, 1.085, .2], [.05, .033, .081]);
  if (side) mug(scope, -.76, 1.058, .21, '#b1d3eb');
  taskChair(scope, 0, .759, Math.PI, '#263551');
  if (row && side > 0) return;
  scope.person({ at: [0, 0, .76], yaw: Math.PI, pose: 'sit-type', seat: .7,
    top: ['#4f65b5', '#2f989d', '#927bad', '#687695'][1 + side + row], seed: 'operator-' + row + side });
}

function meeting(k, left) {
  const { high, part } = k;
  for (const [x, z, w, d] of [[left + 1.07, 1.27, 1.98, .05], [left + 2.06, 3.52, .05, 1.44]]) {
    k.block(x, z, w, d);
    high.part(null, 'box', '#8fd0ea', [x, 1.54, z], [w, 3, d], null, 'glass');
    for (const y of [.09, 1.17, 3.04]) high.part(null, 'box', y === 1.17 ? aqua : graphite, [x, y, z], [w + .02, .044, d + .02], null, y === 1.17 ? 'light' : 'hardware');
    for (const s of [-1, 1]) high.part(null, 'box', graphite, [x + s * w / 2, 1.55, z + s * d / 2], [.055, 3, .055], null, 'hardware');
  }
  const x = left + 1.12;
  part(null, 'box', '#405572', [left + 1.07, .036, 2.81], [1.97, .016, 3], null, 'carpet');
  roundTable(k, x, 2.83, .425, .72, '#c9b49b');
  k.block(x, 2.83, .84, .84);
  for (const s of [-1, 1]) mug(k, x + .09, .747, 2.83 + s * .213, s > 0 ? steel : graphite);
  for (const s of [-1, 1]) {
    armchair(k, x - .16, 2.83 + s * .95, s > 0 ? Math.PI : 0, '#5f7591');
    k.block(x - .16, 2.83 + s * .95, .98, .86);
  }
  plant(k, left + .34, 2.86, .76, 1);
}

export default {
  type: 'noc',
  mood: { ambient: .72, sun: .8, sky: '#95caff', lamp: '#85c4ff', glow: 8 },
  tour: ({ doorway: x, width }) => [
    { eye: [x, 1.8, -2.31], look: [.4, 1.66, -2.74], text: 'Inside network operations' },
    { eye: [-2.55, 1.8, .64], look: [.61, 1.73, -2.4], text: 'Operators monitor service health' },
    { eye: [-2.49, 1.8, 2.12], look: [1.12 - width / 2, 1.05, 2.91], text: 'Glass corner for shift handovers' },
    { eye: [-1.99, 1.8, 3.84], look: [1.12, 1.87, -3.5], text: 'Global routes and events · Sample' },
  ],
  build({ width, height }, k) {
    const { part, high, ceiling } = k, cx = 1.12;
    meeting(k, -width / 2);
    for (const i of [-1, 0, 1]) {
      const panel = k.object(null, [cx + i * 2.49, 0, -4.06 + Math.abs(i) * .403], -i * .39);
      const w = i ? 2.09 : 2.89;
      high.part(panel, 'bevel', '#1a283d', [0, 1.88, -.09], [w + .1, 3.56, .16], null, 'hardware');
      display(high, panel, i + 1, [0, 2.13, .045], w, 1.84, true);
      for (const y of [.27, 3.33]) high.part(panel, 'box', aqua, [0, y, .015], [w - .05, .028, .04], null, 'light');
      for (let j = 0; j < 16; j++) high.part(panel, 'box', '#48566c', [(j - 7.5) * w / 16, .74, .02], [.046, .59, .06], null, 'hardware');
      part(panel, 'bevel', graphite, [0, .124, 0], [w, .19, .36], null, 'hardware');
      k.in(panel).block(0, 0, w, .25);
    }
    for (let row = 0; row < 2; row++) {
      const z = -1.12 + row * 2.49;
      for (const side of [-1, 0, 1]) {
        const x = cx + side * 1.96, dz = z - Math.abs(side) * .235;
        consoleDesk(k, x, dz, side, row);
        part(null, 'box', '#19283f', [x, .04, dz + .27], [2, .02, 1.87], null, 'carpet');
        part(null, 'box', row ? violet : cyan, [x, .053, dz + 1.18], [1.94, .008, .033], null, 'light');
        ceiling.part(null, 'bevel', ink, [x, height - .09, dz], [1.94, .16, .22], [0, side * .23, 0], 'hardware');
        ceiling.part(null, 'box', '#caf5ff', [x, height - .18, dz], [1.81, .02, .076], [0, side * .23, 0], 'light');
      }
    }
    k.person({ at: [3.95, 0, 2.69], yaw: -2.36, pose: 'tablet', seed: 'noc-lead', top: '#515a78' });
    const logo = k.object(null, [width / 2 - .22, 1.93, -.66], -Math.PI / 2);
    high.decal(logo, { key: 'noc-brand', size: [512, 128], transparent: true, at: [0, 0, 0], scale: [3.3, .82], draw(c) {
      c.textAlign = 'center'; c.fillStyle = '#e0edff'; c.font = 'bold 56px sans-serif'; c.fillText('N E X O R A', 256, 65);
      c.fillStyle = aqua; c.font = '22px monospace'; c.fillText('NETWORK OPERATIONS', 256, 106);
    } });
    for (let j = 0; j < 32; j++) high.part(null, 'box', '#273753', [width / 2 - .14, 1.85, -3.1 + j * .23], [.088, 3.6, .19], null, 'hardware');
    for (const y of [.2, 2.84, 2.93]) high.part(null, 'box', y < 2.9 ? cyan : brass, [width / 2 - .192, y, .42], [.022, .023, 7.23], null, 'light');
  },
};
