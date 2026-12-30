import { laptop, mug, palette, plant, roundTable, rug, sofa } from '../props.js';

const { walnut, brass, cream, ink, graphite, leaves } = palette;
const half = Math.PI / 2;

export default {
  type: 'reception',
  mood: { ambient: 1.25, sun: 2.6, lamp: '#ffdbad', glow: 12 },
  tour: room => [
    { eye: [room.width / 2 - .9, 1.8, 3.45], look: [-.82, 1.44, -1.7], text: 'Welcome to Nexora Studio' },
    { eye: [.46, 1.8, .97], look: [-1.1, 1.65, -2.65], text: 'Check in under the living wall' },
    { eye: [.2, 1.8, 1.65], look: [room.width / 2, 1.36, 1], text: 'Pick up your visitor pass' },
    { eye: [-2.43, 1.8, 1.16], look: [-.05, .98, 3.66], text: 'Take a seat beside the café' },
  ],
  build(room, kit) {
    const { part, high, fine, ceiling, person, block } = kit;
    const edge = room.width / 2, x = -.97;
    const wall = kit.object(null, [x, 0, -4.18]);
    high.part(wall, 'bevel', walnut, [0, 2, 0], [4.13, 4, .21], null, 'wood');
    high.part(wall, 'box', '#1e4938', [0, 2.05, .11], [3.85, 3.63, .06]);
    for (const side of [-1, 1]) {
      high.part(wall, 'box', '#ffe2ae', [side * 1.96, 2, .12], [.024, 3.86, .02], null, 'light');
    }
    for (let i = 0; i < 16; i++) for (let j = 0; j < 13; j++) {
      const a = i * 1.72 + j * 3.7;
      high.part(wall, 'ball', leaves[(i + j * j + Math.floor(i / 3)) % 4],
        [(i - 7.5) * .23, .43 + .267 * j + .064 * Math.cos(a), .14 + .048 * Math.sin(a)],
        [.155, .245, .104], [.21, .2, Math.sin(a)]);
    }
    high.part(wall, 'bevel', brass, [0, 2.8, .31], [3.18, .81, .08], null, 'hardware');
    high.decal(wall, { key: 'reception-brand', size: [1024, 240], at: [0, 2.8, .357], scale: [3.12, .735],
      draw(c) {
        c.fillStyle = '#132c2b'; c.fillRect(0, 0, 1024, 240);
        c.textAlign = 'center'; c.fillStyle = '#fff4d7'; c.font = '600 140px sans-serif';
        c.fillText('N E X O R A', 512, 172);
      } });
    block(x, -4.06, 4.1, .57);

    // The stone cap and ribbed base wrap around two semicircular ends.
    const desk = kit.object(null, [x, 0, -2.23]);
    part(desk, 'plane', 'white', [0, .04, 0], [5.3, 1.85, 1], [-half, 0, 0], 'contact');
    for (const [y, h, d, tint, mat] of [[.09, .18, .78, brass, 'hardware'], [.55, .76, .88, walnut, 'wood'],
      [.95, .045, .92, '#ffdda5', 'light'], [1.05, .155, 1, cream, 'stone']]) {
      part(desk, 'box', tint, [0, y, 0], [2.88, h, d], null, mat);
      for (const side of [-1, 1]) part(desk, 'drum', tint, [side * 1.44, y, 0], [d, h, d], null, mat);
    }
    for (let i = -17; i <= 17; i++) part(desk, 'bevel', '#bb7847', [i * .083, .55, .445], [.04, .75, .042], null, 'wood');
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 16; i++) {
        const a = i * Math.PI / 17;
        part(desk, 'tube', '#bb7847', [side * (1.44 + .44 * Math.sin(a)), .55, .44 * Math.cos(a)], [.04, .75, .04], null, 'wood');
      }
      person({ at: [x + side * .76, 0, -3.13], yaw: -.12 * side, pose: side < 0 ? 'listen' : 'talk', seed: 'host' + side, top: '#374864' });
      laptop(kit, x + side * 1.07, 1.13, -2.41, side * .28, 1);
    }
    plant(kit.fine, -2.54, -2.2, .35, 0, 1.13);
    for (let i = 0; i < 3; i++) fine.part(desk, 'box', [cream, palette.violet, brass][i], [.12 * i, 1.14, .23], [.1, .018, .16], [0, .2, 0]);
    block(x, -2.23, 3.86, 1);
    person({ at: [-1.72, 0, -1.19], yaw: Math.PI, pose: 'tablet', seed: 'check-in', top: '#b35e49' });
    block(-1.72, -1.19, .53, .43);
    plant(kit, -edge + .61, -.16, 1.32, 0);
    block(-edge + .61, -.16, .56, .56);

    const art = kit.object(null, [-edge + .17, 2.42, -1.79], half);
    high.part(art, 'bevel', brass, [0, 0, 0], [2.66, 1.74, .068], null, 'hardware');
    high.decal(art, { key: 'welcome-art', at: [0, 0, .04], scale: [2.58, 1.66], size: [768, 496],
      draw(c) {
        c.fillStyle = '#f3e4c4'; c.fillRect(0, 0, 768, 496);
        c.fillStyle = '#d8794d'; c.beginPath(); c.arc(485, 151, 103, 0, Math.PI * 2); c.fill();
        ['#bfa17e', '#528a76', '#193741'].forEach((color, i) => {
          c.fillStyle = color; c.beginPath(); c.moveTo(0, 496);
          for (let x = 0; x <= 768; x++) c.lineTo(x, 245 + i * 79 + 83 * Math.sin(x / 150 + i * 2.3));
          c.lineTo(768, 496); c.fill();
        });
      } });
    const pass = kit.object(null, [edge - .2, 0, 1.06], -half);
    high.part(pass, 'box', walnut, [0, 2, 0], [2.26, 4, .11], null, 'wood');
    for (let i = -8; i <= 8; i++) high.part(pass, 'box', '#c28452', [i * .13, 2, .08], [.055, 4, .06], null, 'wood');
    part(pass, 'bevel', graphite, [0, .98, .21], [.78, 1.96, .29], null, 'hardware');
    part(pass, 'bevel', brass, [0, .08, .23], [.85, .16, .33], null, 'hardware');
    part(pass, 'box', ink, [0, .95, .37], [.45, .1, .04]);
    part(pass, 'box', palette.cyan, [0, .95, .42], [.28, .015, .13], null, 'light');
    kit.decal(pass, { key: 'reception-pass', size: [320, 368], at: [0, 1.49, .364], scale: [.68, .78],
      draw(c) {
        c.fillStyle = '#151c30'; c.fillRect(0, 0, 320, 368);
        c.fillStyle = '#91e4e5'; c.fillRect(94, 64, 132, 86);
        c.fillStyle = '#264562'; c.fillRect(109, 82, 36, 48); c.fillRect(160, 90, 51, 9); c.fillRect(160, 112, 32, 9);
        c.fillStyle = 'white'; c.textAlign = 'center'; c.font = 'bold 39px sans-serif'; c.fillText('Visitor pass', 160, 220);
        c.fillStyle = '#8755ed'; c.fillRect(40, 260, 240, 68);
        c.fillStyle = 'white'; c.font = '28px sans-serif'; c.fillText('Check in', 160, 304);
      } });
    block(edge - .35, 1.06, .5, .8);

    rug(kit, -.4, 3.48, 4.88, 1.84, '#b69e88', '#e7cda5');
    for (const sx of [-1.74, .53]) {
      sofa(kit, sx, 3.85, Math.PI, 2.12, '#52746f', '#d68d53');
      block(sx, 3.85, 2.12, .92);
    }
    person({ at: [.53, 0, 3.72], yaw: Math.PI, pose: 'sit-drink', seat: .63, seed: 'waiting' });
    roundTable(kit, -.63, 2.96, .45, .63);
    block(-.63, 2.96, .82, .82);
    mug(fine, -.41, .656, 2.99, '#569d98');
    for (let i = 0; i < 3; i++) {
      fine.part(null, 'box', [graphite, cream, '#b55b49'][i], [-.76, .67 + .024 * i, 2.94], [.26, .022, .36], [0, i * .15, 0]);
    }
    for (const [dx, z, y, r] of [[x, -1.92, 3.59, 1.28], [x + .51, -1.58, 3.32, .65], [-.38, 3.18, 3, .73]]) {
      for (const s of [-1, 1]) ceiling.rod(null, brass, [dx + s * r, room.height, z], [dx + s * r, y, z], .009);
      ceiling.part(null, 'ring', brass, [dx, y, z], [r, r, 1.65], [half, 0, 0], 'hardware');
      ceiling.part(null, 'ring', '#ffe6bd', [dx, y - .048, z], [r, r, .57], [half, 0, 0], 'light');
    }
  },
};
