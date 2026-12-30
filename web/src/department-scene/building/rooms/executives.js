import { linearLamp, mug, palette, pendant, plant, roundTable, rug, sofa, taskChair } from '../props.js';
import { dusk, lamp, orchid, print, reeds } from './assistant.js';

const { brass, cream, graphite, ink, walnut } = palette;
const pi = Math.PI;

function frontage(kit, side, width, height, title, metal) {
  const { high, part, block } = kit;
  const z = -1.82;
  // Jamb centres are 1.46 apart, leaving a 1.4 clear opening.
  const inner = .31, outer = 1.77, edge = width - .12;
  for (const x of [inner, outer, edge]) {
    high.part(null, 'box', metal, [side * x, height / 2, z], [.06, height, .086], null, 'hardware');
  }
  for (const [start, end] of [[0, inner], [outer, edge]]) {
    const x = side * (start + end) / 2, span = end - start;
    high.part(null, 'box', '#c9e1ea', [x, height / 2, z], [span, height, .038], null, 'glass');
    for (const y of [.06, 1.02, 1.09]) part(null, 'box', metal, [x, y, z], [span, y < 1 ? .108 : .014, .047], null, 'hardware');
    block(x, z, span + .06, .09);
  }
  high.part(null, 'box', metal, [side * edge / 2, 2.63, z], [edge, .074, .086], null, 'hardware');
  high.part(null, 'box', '#c9e1ea', [side * 1.04, (height + 2.63) / 2, z], [1.46, height - 2.63, .038], null, 'glass');
  const plaque = kit.object(null, [side * (outer + .8), 1.72, z - .05], pi);
  high.part(plaque, 'bevel', brass, [0, 0, 0], [1.399, .47, .067], null, 'hardware');
  high.part(plaque, 'bevel', '#23343b', [0, 0, .034], [1.362, .431, .028]);
  high.decal(plaque, {
    key: 'executive-' + title, size: [512, 128], at: [0, 0, .052], scale: [1.31, .329], transparent: true,
    draw(c) {
      c.font = 'bold 78px Arial';
      c.fillStyle = '#ffedc4';
      c.textAlign = 'center';
      c.fillText(title, 256, 91);
    },
  });
}

function shelves(kit, tech, height) {
  const { part, high } = kit;
  const wood = tech ? '#344154' : walnut, accent = tech ? '#9cdee3' : '#ffdda6';
  reeds(kit, 2.67, height, wood);
  part(null, 'bevel', wood, [0, .451, .298], [2.58, .788, .47], null, 'wood');
  kit.block(0, .299, 2.58, .47);
  for (let i = -1; i <= 1; i++) {
    part(null, 'bevel', tech ? graphite : '#674330', [i * .846, .448, .537], [.823, .714, .035], null, 'wood');
    part(null, 'box', brass, [i * .846, .713, .568], [.23, .019, .025], null, 'hardware');
  }
  for (let i = 0; i < 4; i++) {
    const y = .88 + i * .726;
    high.part(null, 'bevel', wood, [0, y, .298], [2.61, .076, .486], null, 'wood');
    if (i) high.part(null, 'box', accent, [0, y - .047, .49], [2.58, .021, .037], null, 'light');
    if (i === 3) break;
    const s = i % 2 ? -1 : 1;
    for (let n = 0; n < 6 + i; n++) {
      const x = s * (.216 + n * .121), h = .32 + .049 * ((i + n) % 4);
      high.part(null, 'bevel', [cream, wood, '#be7657', '#4f7476'][(i + n) % 4], [x, y + .041 + h / 2, .32], [.113, h, .337]);
      high.part(null, 'box', brass, [x, y + .128, .492], [.106, .019, .01], null, 'hardware');
    }
    if (tech) {
      // Three small kinetic sculptures sit among the technical manuals.
      const x = -s * .618;
      high.part(null, 'bevel', graphite, [x, y + .079, .34], [.559, .081, .273], null, 'hardware');
      const orbit = kit.object(null, [x, y + .358, .335], 0, true);
      high.part(orbit, 'ball', accent, [0, 0, 0], [.082, .082, .082], null, 'light');
      for (const a of [0, pi / 2]) high.part(orbit, 'ring', brass, [0, 0, 0], [.242, .242, .37], [0, a, 0], 'hardware');
      kit.animate(t => { orbit.rotation.y = t * .42 + i; });
    } else if (i === 1) {
      plant(kit.high, .629, .326, .367, 2, y + .043);
    } else {
      for (let n = 0; n < 3; n++) {
        high.part(null, 'bevel', n === 1 ? cream : '#3d6362', [-.641, y + .089 + n * .097, .327], [.67, .097, .34], [0, n * .067, 0]);
      }
    }
  }
}

function workspace(kit, tech) {
  const { part, block, fine } = kit;
  const metal = tech ? graphite : brass, wood = tech ? '#916549' : walnut;
  const leather = tech ? '#344765' : '#3c6259';
  part(null, 'bevel', wood, [0, .978, 0], [2.181, .134, .938], null, 'wood');
  part(null, 'bevel', metal, [0, .908, 0], [2.116, .031, .904], null, 'hardware');
  for (const s of [-1, 1]) {
    part(null, 'bevel', tech ? graphite : '#d6c6a8', [s * .885, .468, 0], [.27, .88, .77], null, tech ? 'hardware' : 'stone');
    part(null, 'bevel', metal, [s * .885, .096, 0], [.28, .057, .782], null, 'hardware');
  }
  part(null, 'bevel', leather, [0, .669, .334], [1.669, .46, .069], null, 'fabric');
  block(0, 0, 2.166, .924);
  taskChair(kit, 0, -.756, 0, leather);
  block(0, -.758, .748, .715);
  kit.person({ seed: tech ? 'technology-lead' : 'operations-lead', pose: 'sit-type', outfit: 'suit', top: tech ? '#556893' : '#426056', at: [0, 0, -.756], seat: .69 });
  part(null, 'bevel', leather, [0, 1.058, -.127], [1.25, .025, .6]);
  part(null, 'bevel', ink, [0, 1.083, -.284], [.541, .026, .161]);
  for (let i = 0; i < 4; i++) fine.part(null, 'box', '#617380', [0, 1.098, -.338 + .036 * i], [.488, .006, .019]);
  part(null, 'ball', ink, [.41, 1.09, -.268], [.054, .039, .08]);
  const monitor = kit.object(null, [tech ? -.546 : .512, 1.05, .166], tech ? -.414 : .373);
  const w = tech ? .94 : .851;
  part(monitor, 'bevel', metal, [0, .016, 0], [.352, .028, .215], null, 'hardware');
  part(monitor, 'tube', metal, [0, .12, 0], [.065, .21, .065], null, 'hardware');
  part(monitor, 'bevel', graphite, [0, .374, 0], [w, .452, .043], null, 'hardware');
  part(monitor, 'plane', 'white', [0, .374, -.024], [w - .036, .418, 1], [0, pi, 0], tech ? 'screen0' : 'screen1');
  fine.part(monitor, 'disc', brass, [0, .374, .023], [.065, .065, 1], null, 'hardware');
  const s = tech ? 1 : -1;
  lamp(kit, s * .821, .221, 1.046, .562);
  mug(fine, s * .735, 1.046, -.177, cream, 1.165);
  for (let i = 0; i < 3; i++) fine.part(null, 'bevel', [wood, cream, leather][i], [-s * .82, 1.064 + i * .038, -.221], [.338, .038, .362], [0, s * .061 * i, 0]);
}

export default {
  type: 'executives', mood: dusk,
  tour: room => [
    { eye: [-.68, 1.8, -4.01], look: [-2.26, 1.54, -.602], text: 'At the Operations office door' },
    { eye: [-1.54, 1.8, -1.08], look: [-room.width / 4, 1.31, 2.43], text: 'Inside the Operations office' },
    { eye: [.75, 1.8, -4.01], look: [2.44, 1.58, -.57], text: 'At the Technology office door' },
    { eye: [1.12, 1.8, -.335], look: [room.width / 4 + .13, 1.28, 2.36], text: 'Technology beside the corner windows' },
  ],
  build(room, kit) {
    const width = room.width / 2, h = room.height;
    kit.high.part(null, 'box', '#c1d7e4', [0, h / 2, 1.29], [.055, h, 6.22], null, 'glass');
    kit.block(0, 1.29, .091, 6.22);
    for (const z of [-1.82, 1.04, 4.35]) kit.high.part(null, 'box', graphite, [0, h / 2, z], [.085, h, .086], null, 'hardware');
    kit.part(null, 'box', brass, [0, .062, 1.29], [.091, .123, 6.22], null, 'hardware');
    kit.part(null, 'box', '#c8b498', [0, .018, -3.126], [room.width - .23, .021, 2.611], null, 'stone');
    for (const s of [-1, 1]) {
      const tech = s > 0, x = s * (width / 2 + .172);
      frontage(kit, s, width, h, tech ? 'Technology' : 'Operations', tech ? graphite : brass);
      shelves(kit.in(kit.object(null, [s * .108, 0, 2.705], s * pi / 2)), tech, h);
      rug(kit, x, 2.527, width - .754, 3.296, tech ? '#667993' : '#ac9075', tech ? '#8696a2' : '#dbcaaa');
      workspace(kit.in(kit.object(null, [x, 0, 2.435], pi)), tech);
      sofa(kit, s * (width - .763), -.298, -s * pi / 2, 1.886, tech ? '#607184' : '#d6b38e', tech ? '#448291' : '#45675c');
      kit.block(s * (width - .763), -.298, .944, 1.863);
      roundTable(kit, s * (width - .699), 1.033, .355, .63, cream);
      kit.block(s * (width - .699), 1.033, .664, .664);
      if (tech) plant(kit, width - .699, 1.033, .471, 4, .655);
      else orchid(kit, .699 - width, .655, 1.033, .699);
      pendant(kit, s * (width - .766), .44, h, 1.013, tech ? graphite : brass, .64);
      linearLamp(kit, x, 2.517, h, 1.97, 0, tech ? '#d4ebff' : '#ffe3b2');
      plant(kit, s * (width - .591), -2.584, 1.011, 4);
      kit.block(s * (width - .591), -2.584, .52, .52);
    }
    const panelling = kit.object(null, [.149 - width, 0, 2.61], pi / 2);
    reeds(kit.in(panelling), 3.39, h, '#855947');
    for (const x of [-1.45, 1.45]) kit.high.part(panelling, 'box', '#ffdfb8', [x, h / 2, .105], [.028, h - .19, .024], null, 'light');
    print(kit, .143 - width, 2.109, -.292, pi / 2, 1.47, 1.366);
  },
};
