import { armchair, chair, mug, palette, plant, rug, sofa, taskChair } from '../props.js';
import { dusk, lamp, orchid, print } from './assistant.js';

const { brass, cream, graphite, ink, walnut } = palette;
const pi = Math.PI, leather = '#6a4033', green = '#214044', gold = '#ffde9f';

function library(kit, width, height) {
  const { part, high, fine } = kit;
  const bay = (width - 1.72) / 4;
  high.part(null, 'box', '#4d322b', [0, height / 2, 0], [width, height, .13], null, 'wood');
  part(null, 'bevel', leather, [0, .41, .23], [width, .74, .51], null, 'wood');
  kit.block(0, .25, width, .52);
  for (let j = 0; j < 8; j++) {
    const x = width * ((j + .5) / 8 - .5);
    part(null, 'bevel', walnut, [x, .43, .5], [width / 8 - .023, .68, .05], null, 'wood');
    fine.part(null, 'box', brass, [x, .66, .532], [.24, .018, .018], null, 'hardware');
  }
  high.part(null, 'bevel', green, [0, 2.21, .19], [1.72, 2.94, .22], null, 'stone');
  for (const s of [-1, 1]) {
    high.part(null, 'box', brass, [s * .798, 2.21, .31], [.022, 2.94, .024], null, 'hardware');
    high.part(null, 'bevel', brass, [s * .281, 2.26, .344], [.105, .85, .06], null, 'hardware');
    for (let j = 0; j < 3; j++) high.part(null, 'box', walnut, [s * (.86 + bay * j), 2.17, .277], [.059, 2.84, .44], null, 'wood');
  }
  high.part(null, 'bevel', brass, [0, 2.26, .344], [.105, .97, .06], [0, 0, .615], 'hardware');
  high.part(null, 'ring', brass, [0, 2.26, .34], [.63, .63, .22], null, 'hardware');
  const books = [cream, '#994e38', '#43716c', '#c79c6c', '#48546b', '#805241', '#b8aea4'];
  for (let i = 0; i < 4; i++) {
    const x = (i < 2 ? -1 : 1) * (.86 + (.5 + (i === 0 || i === 3 ? 1 : 0)) * bay);
    for (let j = 0; j <= 4; j++) {
      const y = .8 + .683 * j;
      const layer = j ? high : kit;
      layer.part(null, 'box', walnut, [x, y, .28], [bay, .055, .48], null, 'wood');
      if (j) {
        high.part(null, 'box', gold, [x, y - .042, .44], [bay - .1, .022, .024], null, 'light');
        high.part(null, 'plane', '#ffad57', [x, y - .07, .11], [bay * 1.64, .93, 1], null, 'glow');
      }
      if (j === 4) break;
      if (j === 1 && i === 2) {
        // Scale model of the two wings and the glass elevator hall.
        high.part(null, 'bevel', cream, [x, y + .057, .29], [1, .05, .34], null, 'stone');
        for (const side of [-1, 1]) {
          high.part(null, 'box', '#486670', [x + side * .228, y + .279, .286], [.315, .39, .22], null, 'gloss');
          for (let level = 1; level <= 6; level++) high.part(null, 'box', cream, [x + side * .228, y + .08 + .066 * level, .286], [.33, .018, .24]);
        }
        high.part(null, 'box', brass, [x, y + .303, .299], [.13, .441, .243], null, 'hardware');
      } else if ((i === 1 && j === 2) || (i === 3 && j === 1)) {
        for (const s of [-1, 1]) {
          const px = x + s * .224;
          high.part(null, 'bevel', ink, [px, y + .08, .32], [.27, .087, .23], null, 'stone');
          high.part(null, s > 0 ? 'loop' : 'taper', brass, [px, y + .297, .32], s > 0 ? [.149, .185, .16] : [.21, .37, .21], [0, 0, -.14], 'hardware');
        }
      } else {
        const count = 5 + (i + j * 2) % 4;
        for (let n = 0; n < count; n++) {
          const tall = .31 + ((7 * n + 2 * j + i) % 5) * .042;
          const px = x + (i % 2 ? -1 : 1) * (.099 + n * .119 - bay / 2);
          const tilt = n === count - 1 ? (i % 2 ? -.185 : .185) : 0;
          layer.part(null, 'bevel', books[(n + i * 2 + j) % books.length], [px + tilt * .32, y + .03 + tall / 2, .315], [.107, tall, .26], [0, 0, tilt]);
          if (!tilt) layer.part(null, 'box', brass, [px, y + .107, .448], [.103, .013, .005], null, 'hardware');
        }
      }
    }
  }
}

function desk(kit) {
  const { part, fine, person, block } = kit;
  part(null, 'bevel', walnut, [0, .956, 0], [3.43, .17, 1.19], null, 'wood');
  part(null, 'bevel', brass, [0, .869, 0], [3.33, .029, 1.14], null, 'hardware');
  part(null, 'bevel', leather, [0, .532, .391], [2.77, .68, .119], null, 'wood');
  for (let i = -11; i <= 11; i++) part(null, 'bevel', walnut, [i * .101, .534, .46], [.062, .64, .052], null, 'wood');
  for (const s of [-1, 1]) {
    part(null, 'bevel', '#d3c6b3', [s * 1.34, .473, .044], [.46, .82, 1.066], null, 'stone');
    part(null, 'bevel', brass, [s * 1.34, .108, .044], [.47, .076, 1.074], null, 'hardware');
  }
  block(0, 0, 3.37, 1.14);
  part(null, 'bevel', green, [0, 1.051, -.174], [1.52, .019, .61]);
  part(null, 'bevel', ink, [0, 1.074, -.31], [.61, .023, .182]);
  for (let j = 0; j < 4; j++) fine.part(null, 'box', '#879594', [0, 1.088, -.362 + j * .037], [.55, .006, .018]);
  part(null, 'ball', ink, [.465, 1.08, -.313], [.062, .035, .085]);
  for (const [x, yaw, w, screen] of [[.87, .46, .84, 1], [-.91, -.6, .53, 0]]) {
    const monitor = kit.object(null, [x, 1.04, .038], yaw);
    part(monitor, 'bevel', graphite, [0, .02, 0], [.31, .035, .195], null, 'hardware');
    part(monitor, 'tube', brass, [0, .13, 0], [.05, .23, .05], null, 'hardware');
    part(monitor, 'bevel', ink, [0, .379, 0], [w, .46, .039]);
    part(monitor, 'bevel', '#465151', [0, .379, .021], [w - .04, .412, .016], null, 'hardware');
    part(monitor, 'plane', 'white', [0, .379, -.022], [w - .044, .42, 1], [0, pi, 0], 'screen' + screen);
    fine.part(monitor, 'disc', brass, [0, .37, .031], [.06, .06, 1], null, 'hardware');
  }
  lamp(kit, -1.37, .18, 1.04, .55);
  mug(fine, -1.19, 1.04, -.29, cream, 1.22);
  for (let i = 0; i < 3; i++) fine.part(null, 'bevel', [green, cream, leather][i], [1.33, 1.062 + .039 * i, -.09], [.36, .039, .49], [0, .11 * i, 0]);
  fine.rod(null, brass, [1.21, 1.165, -.24], [1.37, 1.165, .06], .01, 'hardware');
  taskChair(kit, 0, -.85, 0, leather);
  part(null, 'soft', leather, [0, 1.531, -1.19], [.68, .683, .165], [-.116, 0, 0], 'gloss');
  for (let i = 0; i < 5; i++) part(null, 'soft', '#82513e', [0, .99 + i * .156, -1.023 - i * .02], [.55, .149, .114]);
  block(0, -.88, .76, .79);
  person({ seed: 'director', pose: 'sit-talk', at: [0, 0, -.85], yaw: -.32, seat: .69, top: '#26344a', outfit: 'suit' });
  armchair(kit, -.894, 1.128, pi - .41, '#bd8a60');
  block(-.894, 1.128, .98, .96);
  person({ seed: 'partner', pose: 'sit', at: [-.86, 0, 1.09], yaw: pi - .41, top: '#52675b', seat: .64 });
}

function globe(kit, x, z) {
  const { part } = kit;
  part(null, 'drum', brass, [x, .078, z], [.58, .102, .58], null, 'hardware');
  part(null, 'tube', walnut, [x, .54, z], [.119, .89, .119], null, 'wood');
  const globe = kit.object(null, [x, 1.42, z]);
  globe.rotation.z = -.29;
  part(globe, 'ring', brass, [0, 0, 0], [.513, .513, .41], null, 'hardware');
  part(globe, 'ball', '#294852', [0, 0, 0], [.439, .439, .439], null, 'gloss');
  for (let i = 0; i < 5; i++) {
    const radius = Math.sqrt(.44 ** 2 - (.143 * (i - 2)) ** 2);
    part(globe, 'ring', brass, [0, .143 * (i - 2), 0], [radius, radius, .16], [pi / 2, 0, 0], 'hardware');
    part(globe, 'ring', brass, [0, 0, 0], [.44, .44, .16], [0, i * pi / 5, 0], 'hardware');
  }
  kit.block(x, z, .87, .87);
}

function coffee(kit) {
  const { part, fine } = kit;
  part(null, 'bevel', walnut, [0, .49, 0], [3.16, .82, .62], null, 'wood');
  part(null, 'bevel', cream, [0, .935, 0], [3.25, .082, .69], null, 'stone');
  for (let i = -2; i <= 2; i++) {
    part(null, 'bevel', leather, [i * .623, .48, .315], [.61, .775, .04], null, 'wood');
    part(null, 'box', brass, [i * .623, .78, .342], [.22, .029, .045], null, 'hardware');
  }
  kit.block(0, 0, 3.25, .66);
  orchid(kit, -1.12, .976, 0);
  part(null, 'bevel', green, [.52, 1, 0], [1.38, .047, .49], null, 'stone');
  part(null, 'taper', brass, [.12, 1.197, 0], [.232, .35, .232], null, 'hardware');
  part(null, 'dome', ink, [.12, 1.37, 0], [.12, .076, .12]);
  part(null, 'loop', brass, [.23, 1.213, 0], [.086, .11, .13], null, 'hardware');
  kit.rod(null, brass, [.04, 1.13, 0], [-.097, 1.334, 0], .029, 'hardware');
  for (let i = 0; i < 3; i++) {
    fine.part(null, 'drum', cream, [.51 + i * .26, 1.037, 0], [.227, .02, .227], null, 'gloss');
    mug(fine, .51 + i * .26, 1.045, 0);
  }
}

export default {
  type: 'ceo', mood: { ...dusk, glow: 12 },
  tour: room => [
    { eye: [room.doorway, 1.8, -3.14], look: [-1.65, 1.18, 1.08], text: 'Inside the corner office' },
    { eye: [.82, 1.8, -.79], look: [-2.54, 1.42, -2.03], text: 'A conversation at the walnut desk' },
    { eye: [.05, 1.8, 1.09], look: [room.width / 2 - 1.29, 1.34, 1.54], text: 'Coffee and a table for four' },
    { eye: [.26, 1.8, 3.66], look: [-2.59, 1.28, 1.41], text: 'The lounge by the corner windows' },
  ],
  build(room, kit) {
    const w = room.width / 2, h = room.height;
    const { part, high, ceiling, block } = kit;
    const left = x => x - w;
    part(null, 'box', '#9b745c', [0, .024, 0], [room.width - .206, .016, 8.81], null, 'parquet');
    for (const z of [-3.55, 3.55]) {
      for (let i = 0; i < 8; i++) {
        high.part(null, 'drum', i % 2 ? '#ac9275' : '#bb9f81', [left(.23 + (i % 2) * .05), h / 2, z - .4 + i * .122],
          [.175, h - .125, .161], null, 'fabric');
      }
    }
    library(kit.in(kit.object(null, [-1.46, 0, -4.264])), room.width - 3.42, h);
    rug(kit, left(2.61), -1.44, 4.14, 4.32, '#8a7a6a', '#bc9b73');
    desk(kit.in(kit.object(null, [left(2.34), 0, -1.54], pi / 2)));
    kit.person({ at: [.55, 0, -3.46], yaw: -1.19, seed: 'arriving', pose: 'tablet', top: '#785467', outfit: 'suit' });
    block(.55, -3.46, .52, .54);
    globe(kit, left(.74), -3.11);
    plant(kit, left(.69), .21, 1.42, 4);
    block(left(.69), .21, .68, .68);
    for (let i = 0; i < 7; i++) {
      const z = (i - 3) * 1.24;
      high.part(null, 'box', i % 2 ? '#82543e' : '#784731', [w - .165, h / 2, z], [.108, h, 1.235], null, 'wood');
      high.part(null, 'box', brass, [w - .231, h / 2, z - .59], [.024, h, .025], null, 'hardware');
    }
    coffee(kit.in(kit.object(null, [w - .57, 0, -.83], -pi / 2)));
    print(kit, w - .28, 2.39, -.84, -pi / 2, 1.6, 1.53);
    for (const z of [-2.17, .49]) {
      high.part(null, 'box', brass, [w - .32, 2.32, z], [.095, 1.32, .132], null, 'hardware');
      high.part(null, 'tube', gold, [w - .384, 2.32, z], [.078, 1.09, .078], null, 'light');
    }
    rug(kit, left(2.37), 2.64, 4.17, 3.27, '#bdab96', '#886451');
    for (const s of [-1, 1]) {
      for (const inset of [0, .052]) {
        part(null, 'box', '#896e55', [left(2.37) + s * (1.847 - inset), .048, 2.64], [.014, .004, 2.809 - 2 * inset], null, 'carpet');
        part(null, 'box', '#896e55', [left(2.37), .048, 2.64 + s * (1.4 - inset)], [3.704 - 2 * inset, .004, .014], null, 'carpet');
      }
    }
    sofa(kit, left(.99), 2.64, pi / 2, 2.69, '#d7bea3', green);
    block(left(.99), 2.64, .94, 2.66);
    for (const s of [-1, 1]) {
      armchair(kit, left(3.83), 2.64 + s * .831, -pi / 2 - s * .374, '#91543f');
      block(left(3.83), 2.64 + s * .831, 1.05, 1.09);
    }
    const x = left(2.41);
    part(null, 'drum', brass, [x, .304, 2.64], [.626, .506, .86], null, 'hardware');
    part(null, 'drum', cream, [x, .561, 2.64], [1.13, .094, 1.74], null, 'stone');
    block(x, 2.64, 1.11, 1.68);
    orchid(kit, x, .608, 2.94, .685);
    for (let i = 0; i < 3; i++) part(null, 'bevel', [green, cream, walnut][i], [x, .641 + i * .053, 2.29], [.474, .054, .341], [0, i * .143, 0]);
    lamp(kit, left(1.78), 3.965);
    const tx = w - 2.18;
    part(null, 'drum', '#b49267', [tx, .034, 2.69], [3.29, .015, 3.29], null, 'carpet');
    part(null, 'drum', '#7b6d62', [tx, .042, 2.69], [3.13, .013, 3.13], null, 'carpet');
    for (const radius of [1.37, 1.43]) part(null, 'ring', '#d7be95', [tx, .05, 2.69], [radius, radius, .105], [pi / 2, 0, 0], 'carpet');
    part(null, 'drum', brass, [tx, .067, 2.69], [.86, .086, .86], null, 'hardware');
    part(null, 'taper', leather, [tx, .53, 2.69], [.512, .92, .512], null, 'wood');
    part(null, 'drum', brass, [tx, .947, 2.69], [1.83, .04, 1.83], null, 'hardware');
    part(null, 'drum', walnut, [tx, 1.01, 2.69], [1.88, .103, 1.88], null, 'wood');
    block(tx, 2.69, 1.76, 1.76);
    for (let i = 0; i < 4; i++) {
      const a = (i + .5) * pi / 2, dx = Math.sin(a), dz = Math.cos(a);
      chair(kit, tx + dx * 1.19, 2.69 + dz * 1.19, a + pi, green);
      block(tx + dx * 1.19, 2.69 + dz * 1.19, .66, .66);
      kit.fine.part(null, 'bevel', cream, [tx + dx * .633, 1.073, 2.69 + dz * .633], [.231, .017, .314], [0, a, 0]);
    }
    plant(kit, tx, 2.69, .311, 4, 1.062);
    for (const [cx, cz, radius] of [[tx, 2.69, .78], [left(2.34), -1.54, 1.08]]) {
      for (let i = 0; i < 3; i++) {
        const a = i * pi / 1.5;
        ceiling.part(null, 'tube', brass, [cx + Math.sin(a) * radius, h - .39, cz + Math.cos(a) * radius], [.017, .78, .017], null, 'hardware');
      }
      ceiling.part(null, 'ring', brass, [cx, h - .78, cz], [radius, radius, 1.3], [pi / 2, 0, 0], 'hardware');
      ceiling.part(null, 'ring', gold, [cx, h - .823, cz], [radius, radius, .86], [pi / 2, 0, 0], 'light');
    }
  },
};
