import { palette, plant, rug } from '../props.js';
import { dusk, reeds } from './assistant.js';

const { brass, cream, graphite, ink, walnut } = palette;
const pi = Math.PI;

function presentation(c) {
  const box = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const disc = (color, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 2 * pi); c.fillStyle = color; c.fill(); };
  const label = (str, x, y, size, color = '#fff4df') => {
    c.font = 'bold ' + size + 'px Arial';
    c.fillStyle = color;
    c.fillText(str, x, y);
  };
  box('#15212e', 0, 0, 1024, 512);
  box('#25364b', 20, 20, 724, 472);
  label('N E X O R A', 55, 78, 24, '#fed79c');
  label('Studio roadmap', 54, 177, 69);
  label('From first sketch to launch', 59, 231, 31, '#d5e1e9');
  box('#8ca3ad', 98, 306, 510, 3);
  for (let i = 0; i < 3; i++) {
    const x = 104 + i * 245;
    disc('#25364b', x, 307, 33);
    disc(['#eaba84', '#92b6c0', '#78c4bd'][i], x, 307, 19);
    label(['Explore', 'Build', 'Launch'][i], x - 47, 373, 30);
  }
  for (let i = 0; i < 2; i++) {
    const y = 20 + i * 245, skin = i ? '#b77956' : '#f2c4a9';
    box(i ? '#89a6aa' : '#b0a7a0', 763, y, 241, 227);
    if (!i) disc('#44363b', 882, y + 119, 72);
    disc(i ? '#454366' : '#2b5455', 883, y + 236, 88);
    box(skin, 865, y + 129, 36, 42);
    disc(i ? '#363339' : '#44363b', 882, y + 87, 57);
    disc(skin, 882, y + 103, 49);
    disc(i ? '#363339' : '#44363b', 855, y + 47, 30);
    for (const dx of [-18, 18]) disc('#20232d', 882 + dx, y + 105, 4);
    c.beginPath();
    c.arc(882, y + 119, 13, .42, pi - .42);
    c.lineWidth = 3;
    c.strokeStyle = '#6e373a';
    c.stroke();
    box('#132334', 763, y + 195, 241, 32);
    disc('#8addb0', 787, y + 211, 6);
    label('Sample', 807, y + 219, 22);
    box('#15212e', 763, y + 227, 241, 18);
  }
  label('Sample', 604, 77, 24, '#d9e5f1');
}

function seat(kit, x, z, yaw, index, occupied) {
  const local = kit.in(kit.object(null, [x, 0, z], yaw));
  const { part, fine, rod } = local;
  const leather = '#634438';
  part(null, 'soft', leather, [0, .63, 0], [.66, .136, .575], null, 'fabric');
  part(null, 'soft', leather, [0, 1.082, -.278], [.655, .874, .13], [-.118, 0, 0], 'fabric');
  part(null, 'bevel', brass, [0, 1.259, -.383], [.525, .039, .034], null, 'hardware');
  part(null, 'tube', graphite, [0, .311, 0], [.085, .552, .085], null, 'hardware');
  for (const s of [-1, 1]) {
    rod(null, graphite, [s * .277, .068, .257], [-s * .277, .068, -.257], .03, 'hardware');
    rod(null, brass, [s * .298, .62, 0], [s * .321, .88, -.034], .019, 'hardware');
    part(null, 'bevel', leather, [s * .325, .891, .025], [.071, .045, .32]);
  }
  kit.block(x, z, .68, .67);
  if (occupied) {
    const tops = ['#48736e', '#6d7393', '#ae7358', '#334760', '#695268'];
    local.person({ seed: 'board-' + index, at: [0, 0, 0], pose: index === 2 ? 'sit-talk' : 'sit', seat: .68,
      yaw: index === 12 ? 0 : (index < 6 ? .21 : -.24), top: tops[index % 5], outfit: 'suit' });
  }
  part(null, 'bevel', ink, [.238, 1.082, .721], [.112, .042, .151]);
  rod(null, graphite, [.238, 1.1, .72], [.238, 1.267, .659], .009, 'hardware');
  fine.part(null, 'ball', ink, [.238, 1.267, .659], [.021, .027, .041]);
  fine.part(null, 'ball', index === 2 ? '#e88366' : '#8ed4b9', [.238, 1.271, .631], [.012, .014, .014], null, 'light');
  if (index % 3 === 1) {
    part(null, 'bevel', cream, [-.077, 1.069, .622], [.237, .018, .312], [0, .076, 0]);
    fine.rod(null, brass, [.087, 1.078, .483], [.102, 1.078, .713], .008, 'hardware');
  } else {
    const tablet = local.object(null, [-.054, 1.138, .683]);
    tablet.rotation.x = .962;
    part(tablet, 'bevel', ink, [0, 0, 0], [.339, .226, .026]);
    fine.part(tablet, 'plane', 'white', [0, 0, -.015], [.311, .197, 1], [0, pi, 0], 'screen1');
  }
}

function conference(kit, height) {
  const { part, block, ceiling } = kit;
  rug(kit, 0, 0, 7.37, 4.88, '#526069', '#7c8784');
  // Canted leaves form a gentle taper at either end of the table.
  part(null, 'bevel', walnut, [0, .986, 0], [5.73, .14, 1.65], null, 'wood');
  for (const s of [-1, 1]) {
    part(null, 'bevel', graphite, [s * 1.64, .49, 0], [.54, .91, 1.13], null, 'hardware');
    part(null, 'bevel', brass, [s * 1.64, .135, 0], [.554, .052, 1.14], null, 'hardware');
    for (const end of [-1, 1]) {
      const leaf = kit.object(null, [end * 1.404, 0, s * .786], s * end * .104);
      part(leaf, 'bevel', walnut, [0, .987, 0], [2.89, .141, .447], null, 'wood');
      part(leaf, 'bevel', brass, [0, .948, s * .221], [2.876, .029, .016], null, 'hardware');
    }
    part(null, 'bevel', brass, [0, 1.061, s * .161], [5.328, .014, .024], null, 'hardware');
  }
  part(null, 'bevel', '#2c333a', [0, 1.06, 0], [5.33, .013, .302], null, 'stone');
  for (let i = -2; i <= 2; i++) {
    part(null, 'bevel', ink, [i * .951, 1.079, 0], [.27, .029, .127], null, 'gloss');
    kit.fine.part(null, 'box', '#8fcacf', [i * .951, 1.095, 0], [.155, .006, .015], null, 'light');
  }
  block(0, 0, 5.72, 2.07);
  for (let i = 0; i < 12; i++) {
    const x = (i % 6 - 2.5) * .907, side = i < 6 ? -1 : 1;
    seat(kit, x, side * (1.493 - Math.abs(x) * .102), side < 0 ? 0 : pi, i, [0, 2, 4, 7, 9, 11].includes(i));
  }
  seat(kit, -3.119, 0, pi / 2, 12, true);
  seat(kit, 3.119, 0, -pi / 2, 13, false);
  for (const side of [-1, 1]) {
    const loop = kit.object(null, [side * .907, height - .724 + side * .093, 0], .165 * side);
    for (const s of [-1, 1]) {
      ceiling.rod(loop, graphite, [s * 1.26, 0, s * .478], [s * 1.26, .724 - side * .093, s * .478], .011);
      ceiling.rod(loop, brass, [0, 0, s * .702], [0, .724 - side * .093, s * .702], .009);
    }
    ceiling.part(loop, 'ring', brass, [0, 0, 0], [1.737, .694, 1.493], [pi / 2, 0, 0], 'hardware');
    ceiling.part(loop, 'ring', '#ffe3b4', [0, -.058, 0], [1.734, .694, .973], [pi / 2, 0, 0], 'light');
  }
}

function water(kit) {
  const { part, fine } = kit;
  part(null, 'bevel', walnut, [0, .5, 0], [2.85, .842, .576], null, 'wood');
  part(null, 'bevel', cream, [0, .946, 0], [2.93, .091, .618], null, 'stone');
  for (let i = -2; i <= 2; i++) {
    part(null, 'bevel', '#653d32', [i * .559, .5, .29], [.545, .792, .037], null, 'wood');
    part(null, 'box', brass, [i * .559, .723, .315], [.21, .014, .026], null, 'hardware');
  }
  kit.block(0, 0, 2.92, .64);
  part(null, 'bevel', graphite, [0, 1.019, 0], [1.616, .057, .487], null, 'hardware');
  for (const s of [-1, 1]) {
    part(null, 'drum', '#97cfce', [s * .172, 1.211, 0], [.179, .32, .179], null, 'water');
    part(null, 'tube', '#80adac', [s * .172, 1.412, 0], [.084, .113, .084], null, 'water');
    part(null, 'tube', brass, [s * .172, 1.471, 0], [.088, .041, .088], null, 'hardware');
    for (let j = 0; j < 4; j++) {
      fine.part(null, 'pipe', '#b9dde1', [s * (.42 + j % 2 * .205), 1.143, j < 2 ? -.1 : .1], [.141, .19, .141], null, 'smoked');
    }
  }
  plant(kit, -1.073, 0, .48, 0, .986);
}

export default {
  type: 'board', mood: dusk,
  tour: room => [
    { eye: [room.doorway, 1.8, -3.56], look: [1.28, 1.36, .01], text: 'A board meeting in progress' },
    { eye: [.74, 1.8, -2.71], look: [room.width / 2 - .43, 2.04, -.82], text: 'The presenter and two remote guests' },
    { eye: [-3.853, 1.8, -2.29], look: [-.33, 1.15, .82], text: 'Microphones and tablets at each seat' },
    { eye: [-3.853, 1.8, 2.87], look: [.53, 1.48, -.68], text: 'Fourteen places at the table' },
  ],
  build(room, kit) {
    const w = room.width / 2, h = room.height;
    conference(kit, h);
    const wall = kit.object(null, [w - .179, 0, 0], -pi / 2);
    reeds(kit.in(wall), 8.61, h, '#84533c');
    const { high } = kit;
    high.part(wall, 'bevel', brass, [0, 2.183, .14], [5.04, 2.672, .096], null, 'hardware');
    high.part(wall, 'bevel', ink, [0, 2.184, .198], [4.97, 2.598, .115], null, 'gloss');
    high.decal(wall, { key: 'board-video', at: [0, 2.2, .262], size: [1024, 512], scale: [4.837, 2.42], draw: presentation });
    high.part(wall, 'bevel', graphite, [0, .742, .177], [2.72, .099, .137]);
    high.part(wall, 'ball', ink, [0, 3.41, .264], [.058, .058, .051]);
    kit.block(w - .305, 0, .32, 5.16);
    for (const s of [-1, 1]) {
      high.part(wall, 'box', '#ffdfab', [s * 2.89, h / 2, .126], [.036, h - .25, .036], null, 'light');
      plant(kit, w - .889, s * 3.68, 1.07, 4);
      kit.block(w - .889, s * 3.68, .54, .54);
    }
    kit.person({ at: [w - 1.14, 0, -2.57], yaw: -1.003, pose: 'present', seed: 'presenter', top: '#405577', outfit: 'suit' });
    kit.block(w - 1.14, -2.57, .55, .56);
    water(kit.in(kit.object(null, [1.32, 0, -4.033])));
    const panels = kit.object(null, [.155 - w, 0, 0], pi / 2);
    for (let i = -6; i <= 6; i++) {
      high.part(panels, 'bevel', i % 2 ? '#606062' : '#364350', [i * .642, 1.887, .016], [.594, 3.37, .127], null, 'fabric');
      high.part(panels, 'box', brass, [i * .642, 1.886, .089], [.024, 1.62 + .65 * Math.cos(i), .023], null, 'hardware');
    }
  },
};
