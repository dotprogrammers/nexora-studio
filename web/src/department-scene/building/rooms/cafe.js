import { chair, mug, palette, pendant, plant, roundTable, stool, table } from '../props.js';

const { ink, graphite, walnut, oak, brass, cream, steel } = palette;
const espresso = '#472f29', sage = '#42635b';

function menu(c) {
  c.fillStyle = '#183633'; c.fillRect(0, 0, 1280, 384);
  c.fillStyle = '#ffdfaa'; c.font = 'bold 53px sans-serif'; c.textAlign = 'center';
  c.fillText('N E X O R A   /   C A F É', 640, 78);
  c.textAlign = 'left';
  const list = [['ESPRESSO', 'Flat white', 'Cappuccino'], ['SLOW BAR', 'Pour over', 'Cold brew'], ['TEA', 'Earl Grey', 'Fresh mint'], ['BAKERY', 'Croissant', 'Lemon cake']];
  list.forEach((lines, col) => {
    const x = 48 + 310 * col;
    c.fillStyle = '#bb9466'; c.fillRect(x, 117, 252, 3);
    lines.forEach((line, i) => {
      c.font = i ? '37px sans-serif' : 'bold 30px sans-serif';
      c.fillStyle = i ? '#fff4df' : '#dfbb8c'; c.fillText(line, x, 184 + i * 66);
    });
  });
}

function coffeeBar(kit) {
  const { part, fine, high } = kit;
  high.part(null, 'bevel', walnut, [-1.17, 2.06, -4.22], [5.95, 4.12, .21], null, 'wood');
  for (let i = 0; i < 36; i++) high.part(null, 'box', oak[2], [-4 + .161 * i, 2.08, -4.1], [.069, 4, .055], null, 'wood');
  high.part(null, 'bevel', brass, [-1.17, 3.04, -4], [4.62, 1.46, .105], null, 'hardware');
  high.decal(null, { key: 'cafe-list', size: [1280, 384], at: [-1.17, 3.04, -3.94], scale: [4.54, 1.37], draw: menu });
  for (const y of [1.05, 1.74]) {
    part(null, 'bevel', oak[1], [-1.17, y, -3.86], [5.76, .087, .5], null, 'wood');
    part(null, 'box', '#ffe2ad', [-1.17, y - .047, -3.66], [5.58, .015, .042], null, 'light');
    for (let i = 0; i < 16; i++) {
      const x = -3.72 + .34 * i, h = .23 + .037 * (i % 4);
      if ((i > 4 && i < 11) || (i + y) % 5 < 1) mug(fine, x, y + .045, -3.8, i % 2 ? cream : sage, 1.31);
      else {
        part(null, 'drum', [sage, espresso, cream][i % 3], [x, y + .04 + h / 2, -3.84], [.23, h, .23]);
        fine.part(null, 'drum', brass, [x, y + .055 + h, -3.84], [.24, .036, .24], null, 'hardware');
        fine.part(null, 'box', '#efc994', [x, y + .19, -3.725], [.118, .08, .012]);
      }
    }
  }
  part(null, 'bevel', sage, [-1.17, .53, -3.87], [5.72, 1.05, .48]);
  kit.block(-1.17, -3.94, 5.94, .74);
  const bar = kit.object(null, [-1, 0, -2.08]);
  part(bar, 'plane', 'white', [0, .035, 0], [7, 2, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(bar, 'bevel', brass, [0, .12, 0], [5.73, .2, .79], null, 'hardware');
  part(bar, 'bevel', sage, [0, .62, 0], [5.83, .92, .92]);
  for (let i = -24; i <= 24; i++) part(bar, 'bevel', '#577e71', [i * .115, .62, .465], [.076, .84, .045]);
  part(bar, 'box', '#ffdda8', [0, 1.05, .47], [5.69, .033, .04], null, 'light');
  part(bar, 'bevel', cream, [0, 1.14, 0], [6, .15, 1.06], null, 'stone');
  kit.block(-1, -2.08, 6, 1.06);

  // Machine, group heads and twin bean hoppers.
  const unit = kit.object(bar, [-1.21, 1.22, 0]);
  part(unit, 'bevel', steel, [0, .044, 0], [1.24, .085, .68], null, 'hardware');
  part(unit, 'bevel', graphite, [0, .31, -.225], [1.13, .56, .22], null, 'gloss');
  part(unit, 'bevel', '#b45e39', [0, .53, 0], [1.26, .26, .64], null, 'gloss');
  for (const s of [-1, 1]) {
    const x = s * .31;
    part(unit, 'drum', steel, [x, .35, .14], [.18, .12, .18], null, 'metal');
    fine.rod(unit, ink, [x, .32, .17], [x + s * .19, .32, .38], .027);
    part(unit, 'disc', cream, [x, .54, .328], [.134, .134, 1]);
    fine.rod(unit, ink, [x, .54, .332], [x + .032, .565, .332], .006);
    mug(kit.in(unit), x, .09, .16);
    const gx = -2.26 + s * .216;
    part(bar, 'bevel', graphite, [gx, 1.43, -.08], [.305, .44, .36]);
    part(bar, 'taper', espresso, [gx, 1.79, -.08], [.29, .28, .29]);
    part(bar, 'taper', '#ddf6fb', [gx, 1.83, -.08], [.33, .37, .33], null, 'glass');
    part(bar, 'drum', ink, [gx, 2.02, -.08], [.33, .045, .33]);
  }
  for (let i = -2; i <= 2; i++) mug(kit.in(unit).fine, i * .208, .66, -.13, cream);
  for (let i = 0; i < 3; i++) {
    const x = -.35 + .25 * i;
    part(bar, 'taper', cream, [x, 1.34, .19], [.176, .25, .176]);
    fine.part(bar, 'drum', walnut, [x, 1.35, .19], [.163, .09, .163]);
    part(bar, 'drum', ink, [x, 1.48, .19], [.185, .04, .185]);
  }

  const casework = kit.object(bar, [1.7, 1.22, .02]);
  part(casework, 'box', '#bde2de', [0, .4, 0], [1.92, .78, .83], null, 'glass');
  for (const s of [-1, 1]) for (const d of [-1, 1]) {
    part(casework, 'box', brass, [s * .95, .4, d * .41], [.034, .8, .034], null, 'hardware');
  }
  for (const y of [.04, .41, .81]) {
    part(casework, 'bevel', y === .04 ? walnut : brass, [0, y, 0], [1.96, .056, .87], null, 'hardware');
    if (y > .8) continue;
    for (let i = 0; i < 5; i++) {
      const x = .365 * (i - 2);
      part(casework, 'drum', cream, [x, y + .047, .075], [.334, .032, .334]);
      if (y < .1) {
        for (let j = -2; j <= 2; j++) fine.part(casework, 'ball', j % 2 ? '#b86824' : '#db9045',
          [x + j * .061, y + .128, .05 + j * j * .023], [.054, .085 - .016 * Math.abs(j), .096], [0, -.3 * j, 0]);
      } else {
        part(casework, 'taper', espresso, [x, y + .127, .07], [.2, .13, .2]);
        part(casework, 'dome', i % 2 ? cream : '#cf8547', [x, y + .19, .07], [.111, .085, .111]);
        fine.part(casework, 'ball', '#aa3f4e', [x, y + .27, .07], [.034, .032, .034]);
      }
    }
  }
  kit.person({ at: [-1.19, 0, -3.04], pose: 'serve', seed: 'roaster', top: '#c9b58f' });
  kit.person({ at: [-.35, 0, -3.09], yaw: -.12, pose: 'talk', seed: 'pour', top: sage });
}

export default {
  type: 'cafe',
  mood: { ambient: 1.27, sun: 2.65, lamp: '#ffc582', glow: 13 },
  tour: room => [
    { eye: [room.doorway, 1.8, -3.38], look: [-1.33, 1.3, -.38], text: 'Stop by the coffee bar' },
    { eye: [1.84, 1.8, .61], look: [-.17, 1.62, -2.18], text: 'Choose a pastry from the case' },
    { eye: [-.9, 1.8, .81], look: [-1.29, 1.84, -2.72], text: 'Watch the baristas make espresso' },
    { eye: [-2.64, 1.8, .21], look: [-.04, 1.18, 2.96], text: 'Catch up over coffee by the windows' },
  ],
  build(room, kit) {
    const { part, block, person } = kit;
    const edge = room.width / 2;
    coffeeBar(kit);
    const art = kit.object(null, [edge - .16, 2.32, -1.8], -Math.PI / 2);
    kit.high.part(art, 'bevel', brass, [0, 0, 0], [3.29, 2.46, .08], null, 'hardware');
    kit.high.decal(art, { key: 'coffee-art', at: [0, 0, .05], scale: [3.22, 2.39], size: [800, 600],
      draw(c) {
        c.fillStyle = '#24483f'; c.fillRect(0, 0, 800, 600);
        c.textAlign = 'center'; c.fillStyle = '#efdbaf'; c.font = 'bold 61px sans-serif'; c.fillText('C O F F E E', 400, 497);
        c.font = '32px sans-serif'; c.fillText('ROAST   /   GRIND   /   BREW', 400, 556);
        for (const s of [-1, 1]) {
          c.save(); c.translate(400 + s * 95, 236); c.rotate(s * .45);
          c.fillStyle = s < 0 ? '#cf7b4c' : '#e3b16e';
          c.beginPath(); c.ellipse(0, 0, 89, 144, 0, 0, Math.PI * 2); c.fill();
          c.lineWidth = 13; c.strokeStyle = '#24483f'; c.beginPath(); c.moveTo(0, -150);
          c.bezierCurveTo(-70, -38, 70, 38, 0, 150); c.stroke(); c.restore();
        }
      } });
    for (const x of [-3.25, -1.06, 1.16]) pendant(kit, x, -1.73, room.height, 1.07, brass, .61);
    part(null, 'bevel', oak[1], [-edge + .51, 1.29, .8], [.7, .095, 5.21], null, 'wood');
    for (const z of [-1.48, .84, 3.07]) part(null, 'bevel', graphite, [-edge + .44, .64, z], [.4, 1.28, .09], null, 'hardware');
    block(-edge + .51, .8, .72, 5.2);
    for (let i = 0; i < 4; i++) {
      const z = -.87 + i * 1.18;
      stool(kit, -edge + 1.15, z, .91, '#a85d3e');
      block(-edge + 1.15, z, .43, .43);
      if (i % 2) mug(kit, -edge + .58, 1.34, z, sage, 1.21);
    }
    person({ at: [-edge + 1.15, 0, -.87], yaw: -Math.PI / 2, pose: 'sit-drink', seat: .96, seed: 'window-reader' });
    part(null, 'bevel', walnut, [0, .28, 3.83], [5.12, .55, .9], null, 'wood');
    for (let i = 0; i < 10; i++) {
      const x = (i - 4.5) * .51;
      part(null, 'soft', sage, [x, .99, 4.13], [.512, 1.05, .24], [.1, 0, 0], 'fabric');
      part(null, 'bevel', '#6c8979', [x, .58, 3.74], [.51, .18, .74], null, 'fabric');
    }
    block(0, 3.83, 5.12, .91);
    roundTable(kit, -1.74, 2.85, .56, .97);
    block(-1.74, 2.85, 1.04, 1.04);
    table(kit, .95, 2.85, 0, 2.09, 1.05, .95);
    block(.95, 2.85, 2.09, 1.05);
    for (const x of [-1.74, .4, 1.5]) {
      chair(kit, x, 1.98, 0, '#b96d48');
      block(x, 1.98, .56, .55);
      mug(kit, x + .14, .996, 2.58, sage, 1.19);
      mug(kit, x - .08, .996, 3.14, x < 0 ? walnut : cream, 1.16);
      pendant(kit, x, 2.84, room.height, 1.51, '#bd7548', .68);
    }
    for (const x of [-1.87, .27, 1.61]) {
      part(null, 'drum', cream, [x, 1.009, 2.84], [.32, .025, .32], null, 'gloss');
      part(null, 'drum', '#cc8d4e', [x, 1.049, 2.84], [.217, .053, .217]);
      for (let i = 0; i < 5; i++) kit.fine.part(null, 'ball', espresso, [x + .07 * Math.cos(i * 2.54), 1.076, 2.84 + .07 * Math.sin(i * 2.54)], [.017, .009, .017]);
    }
    plant(kit.fine, .91, 2.85, .34, 0, 1);
    person({ at: [-1.74, 0, 3.75], yaw: Math.PI, seed: 'morning', pose: 'sit-drink', top: '#bc6949' });
    person({ at: [.4, 0, 3.75], yaw: 2.68, seed: 'lunch', pose: 'sit-talk' });
    person({ at: [1.5, 0, 1.98], yaw: -.44, seed: 'break', pose: 'sit-talk', top: '#476a93' });
    for (const [x, z] of [[edge - .76, -.36], [edge - 1.15, 3.8], [-edge + .76, 3.83]]) {
      plant(kit, x, z, 1.18, 0);
      block(x, z, .5, .5);
    }
  },
};
