import { palette, armchair, bookcase, laptop, mug, pendant, plant, planter, rug, sofa, stool } from '../props.js';

// Coffee lounge: barista bar, window booths, a fireplace corner, books and records.
// The lobby side (x = -width / 2) is glass except for the elevator wall, where the fireplace stands.
const { ink, graphite, walnut, brass, cream, oak } = palette;
const leather = '#8a4a2b', tile = '#2f4a3f', stoneTint = '#d9d2c4', warm = '#ffc27a', ember = '#ff8a3c';
const flat = [-Math.PI / 2, 0, 0], faceLeft = [0, -Math.PI / 2, 0], faceRight = [0, Math.PI / 2, 0];
const font = (size, weight = 'bold') => weight + ' ' + size + 'px Georgia, "Times New Roman", serif';

function menuBoard(c, w, h) {
  c.fillStyle = '#1d211f'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#cfa468'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = '#f3e7cf'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = font(46); c.fillText('COFFEE BAR', w / 2, 52);
  c.fillStyle = '#cfa468'; c.fillRect(w / 2 - 150, 84, 300, 3);
  const items = [['Espresso', '2.5'], ['Flat white', '3.5'], ['Latte', '3.8'], ['Mocha', '4.0'], ['Cold brew', '3.6'], ['Chai', '3.4'], ['Fresh tea', '3.0'], ['Hot cocoa', '3.2']];
  c.font = font(28, 'normal');
  items.forEach(([name, price], i) => {
    const x = i % 2 ? w / 2 + 24 : 40, y = 124 + Math.floor(i / 2) * 40;
    c.textAlign = 'left'; c.fillStyle = '#f3e7cf'; c.fillText(name, x, y);
    c.textAlign = 'right'; c.fillStyle = '#e0a35c'; c.fillText(price, x + w / 2 - 64, y);
  });
}

function mantelArt(c, w, h) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#f6d8a8'); sky.addColorStop(1, '#e79a62');
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  c.fillStyle = '#fff3d6'; c.beginPath(); c.arc(w * .64, h * .36, w * .13, 0, 7); c.fill();
  [['#c9744a', .56, 30], ['#9a5236', .68, 22], ['#3f5f55', .8, 16], ['#24403a', .92, 10]].forEach(([tint, level, wave], i) => {
    c.fillStyle = tint; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) c.lineTo(x, h * level + Math.sin(x / w * 5 + i * 1.7) * wave);
    c.lineTo(w, h); c.fill();
  });
}

function albums(c, w, h) {
  c.clearRect(0, 0, w, h);
  [['#1f3b4d', '#f2c14e'], ['#7a2e3a', '#f6e7cb'], ['#24403a', '#e79a62']].forEach(([back, mark], i) => {
    const x = i * w / 3 + 8, s = w / 3 - 16;
    c.fillStyle = back; c.fillRect(x, 4, s, h - 8);
    c.fillStyle = mark;
    if (i === 0) { c.beginPath(); c.arc(x + s / 2, h / 2, s * .28, 0, 7); c.fill(); }
    else if (i === 1) for (let k = 0; k < 4; k++) c.fillRect(x + 14, 22 + k * 22, s - 28 - k * 14, 9);
    else { c.beginPath(); c.moveTo(x + s * .2, h * .78); c.lineTo(x + s / 2, h * .2); c.lineTo(x + s * .8, h * .78); c.fill(); }
  });
}

function neonSign(kit, key, text, tint, at, width, rotation) {
  const size = [text.length * 86 + 96, 176], height = width * size[1] / size[0];
  kit.high.part(null, 'plane', '#8a5a2a', at, [width * 1.3, height * 2.4, 1], rotation, 'glow');
  kit.high.decal(null, { key, size, transparent: true, at, scale: [width, height], rotation,
    draw(c, w, h) {
      c.clearRect(0, 0, w, h);
      c.font = 'italic ' + font(h * .56); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.shadowColor = tint; c.strokeStyle = tint;
      for (const [blur, line] of [[30, 9], [12, 8]]) { c.shadowBlur = blur; c.lineWidth = line; c.strokeText(text, w / 2, h * .54); }
      c.shadowBlur = 0; c.strokeStyle = '#fff8ea'; c.lineWidth = 3; c.strokeText(text, w / 2, h * .54);
    } });
}

// A window booth: two leather benches and a table, with the table end at the glass. bench = which sides get a back panel.
function booth(kit, x, z, H) {
  const { part } = kit.in(kit.object(null, [x, 0, z])), fine = kit.in(kit.object(null, [x, 0, z])).fine;
  part(null, 'plane', 'white', [0, .04, 0], [2.3, 1.5, 1], flat, 'contact');
  for (const side of [-1, 1]) {
    part(null, 'bevel', walnut, [side * .72, .27, 0], [.5, .5, 1.2], null, 'wood');
    part(null, 'soft', leather, [side * .7, .58, 0], [.54, .16, 1.2], null, 'fabric');
    part(null, 'soft', leather, [side * .94, 1.02, 0], [.15, .8, 1.2], [0, 0, side * .06], 'fabric');
    part(null, 'bevel', walnut, [side * 1.025, .7, 0], [.05, 1.4, 1.26], null, 'wood');
    part(null, 'bevel', brass, [side * 1.025, 1.42, 0], [.07, .03, 1.28], null, 'metal');
    for (let i = 0; i < 3; i++) for (const y of [.9, 1.2]) fine.part(null, 'ball', '#6d3820', [side * .862, y, -.4 + i * .4], [.022, .022, .022]);
  }
  part(null, 'bevel', oak[1], [0, 1, 0], [.72, .06, 1.12], null, 'wood');
  part(null, 'tube', graphite, [0, .5, 0], [.09, .96, .09], null, 'hardware');
  part(null, 'drum', graphite, [0, .03, 0], [.5, .04, .5], null, 'hardware');
  fine.part(null, 'drum', brass, [0, 1.06, .42], [.07, .06, .07], null, 'metal');             // candle holder
  fine.part(null, 'ball', '#ffd28a', [0, 1.12, .42], [.022, .034, .022], null, 'light');
  pendant(kit, x, z - .05, H, 1.45, brass, .52);
  kit.block(x, z, 2.1, 1.3);
}

export default {
  type: 'lounge',
  mood: { ambient: 1.02, sun: 1.5, environment: .28, sky: '#ffe2bb', floor: '#7a4a2a', lamp: '#ffb36b', glow: 20 },
  tour: room => {
    const door = room.doorway, hw = room.width / 2;
    return [
      { eye: [door, 1.8, -3.5], look: [1.4, 1.2, -.4], text: 'The coffee lounge, warm timber and brass' },
      { eye: [door + 1, 1.8, -1.9], look: [-hw + .7, .9, 1.2], text: 'Armchairs around the fireplace' },
      { eye: [hw - 3.7, 1.8, -.7], look: [hw - .9, 1.3, -1.75], text: 'Baristas pull espresso at the bar' },
      { eye: [hw - 3.5, 1.8, 2], look: [hw - 1.7, 1.05, 3.9], text: 'Leather booths beside the window' },
    ];
  },
  build(room, kit) {
    const { part, rod } = kit, { high, fine, ceiling } = kit;
    const W = room.width, hw = W / 2, H = room.height;
    const light = (scope, tint, x, y, z, sx, sy, sz) => scope.part(null, 'box', tint, [x, y, z], [sx, sy, sz], null, 'light');

    // Timber floor and slatted ceiling; tile behind the bar and oak battens on the rest of the side wall.
    part(null, 'box', '#b98250', [0, .03, 0], [W - .12, .012, 8.9], null, 'parquet');
    ceiling.part(null, 'box', '#6f4a32', [0, H - .03, 0], [W - .2, .05, 8.8], null, 'wood');
    for (let i = 0; i < 12; i++) ceiling.part(null, 'bevel', oak[4], [0, H - .1, -4.1 + i * .745], [W - .3, .1, .16], null, 'wood');
    const clad = (tint, z, length, mode) => {
      part(null, 'box', tint, [hw - .1, .525, z], [.04, 1.05, length], null, mode);
      high.part(null, 'box', tint, [hw - .1, (1.05 + H) / 2, z], [.04, H - 1.05, length], null, mode);
    };
    clad(tile, -2.3, 4.2, 'gloss');
    clad('#c79a6b', 2.1, 4.6, 'wood');
    for (let i = 0; i < 15; i++) high.part(null, 'bevel', oak[4], [hw - .14, (1.05 + H) / 2, .05 + i * .3], [.05, H - 1.05, .09], null, 'wood');
    high.part(null, 'box', brass, [hw - .125, 1.06, 2.1], [.02, .03, 4.6], null, 'metal');

    // Back bar: cabinets, two shelves of jars, cups and bottles, and the menu.
    const bz = -2.1, bx = hw - .36;
    part(null, 'bevel', walnut, [bx, .475, bz], [.5, .95, 3.6], null, 'wood');
    part(null, 'box', stoneTint, [bx - .02, .98, bz], [.58, .05, 3.66], null, 'stone');
    for (let i = 0; i < 6; i++) fine.part(null, 'bevel', brass, [bx - .26, .6, bz - 1.5 + i * .6], [.02, .03, .2], null, 'metal');
    part(null, 'bevel', '#c8ced6', [bx, 1.02, bz + 1.2], [.4, .04, .6], null, 'metal');           // sink
    rod(null, '#c8ced6', [bx + .14, 1, bz + 1.2], [bx + .14, 1.3, bz + 1.2], .016, 'metal');
    rod(null, '#c8ced6', [bx + .14, 1.3, bz + 1.2], [bx - .02, 1.27, bz + 1.2], .014, 'metal');
    part(null, 'tube', '#c8ced6', [bx, 1.14, bz - 1.3], [.2, .26, .2], null, 'metal');             // kettle
    part(null, 'cone', '#c8ced6', [bx, 1.3, bz - 1.3], [.2, .08, .2], null, 'metal');
    for (const [y, tint] of [[1.72, warm], [2.24, warm]]) {
      high.part(null, 'bevel', oak[2], [hw - .27, y, bz], [.3, .045, 3.4], null, 'wood');
      light(high, tint, hw - .4, y - .03, bz, .02, .02, 3.3);
      for (const dz of [-1.5, 0, 1.5]) high.rod(null, brass, [hw - .13, y - .16, bz + dz], [hw - .4, y - .02, bz + dz], .012, 'metal');
      for (let i = 0; i < 12; i++) {
        const z = bz - 1.55 + i * .28, pick = (i + (y > 2 ? 2 : 0)) % 4;
        if (pick === 0) { high.part(null, 'drum', '#5a3a28', [hw - .27, y + .14, z], [.15, .22, .15], null, 'gloss'); high.part(null, 'drum', brass, [hw - .27, y + .26, z], [.16, .03, .16], null, 'metal'); }
        else if (pick === 1) for (const dx of [-.06, .07]) high.part(null, 'taper', cream, [hw - .27 + dx, y + .075, z], [.1, .1, .1]);
        else if (pick === 2) { high.part(null, 'tube', ['#b4532a', '#3f6f5c', '#c79a3a'][i % 3], [hw - .27, y + .15, z], [.08, .25, .08], null, 'gloss'); high.part(null, 'tube', ink, [hw - .27, y + .31, z], [.035, .08, .035]); }
        else high.part(null, 'taper', cream, [hw - .27, y + .075, z], [.1, .1, .1]);
      }
    }
    plant(kit.high, hw - .27, bz + 1.62, .42, 3, 2.26);
    high.part(null, 'bevel', brass, [hw - .13, 3.02, bz], [.04, .9, 2.46], null, 'metal');
    high.decal(null, { key: 'lounge-menu', size: [640, 256], draw: menuBoard, at: [hw - .155, 3.02, bz], scale: [2.38, .84], rotation: faceLeft });
    kit.block(bx, bz, .6, 3.7);

    // Counter with oak battens, a brass foot rail and a stone top.
    const cx = hw - 1.65;
    part(null, 'plane', 'white', [cx - .1, .04, bz], [1.3, 4, 1], flat, 'contact');
    part(null, 'bevel', walnut, [cx, .575, bz], [.66, 1.15, 3.4], null, 'wood');
    part(null, 'bevel', stoneTint, [cx - .05, 1.19, bz], [.88, .06, 3.6], null, 'stone');
    light(kit, warm, cx - .42, 1.14, bz, .02, .02, 3.3);
    for (let i = 0; i < 17; i++) part(null, 'bevel', i % 2 ? '#a9683f' : '#b67647', [cx - .345, .6, bz - 1.6 + i * .2], [.03, 1.02, .13], null, 'wood');
    rod(null, brass, [cx - .5, .22, bz - 1.65], [cx - .5, .22, bz + 1.65], .022, 'metal');
    for (const dz of [-1.6, 0, 1.6]) rod(null, brass, [cx - .34, .22, bz + dz], [cx - .5, .22, bz + dz], .016, 'metal');
    kit.block(cx - .05, bz, .9, 3.6);
    for (let i = 0; i < 4; i++) stool(kit, cx - .78, bz - 1.2 + i * .8, .95, leather);
    for (const dz of [-1.05, 0, 1.05]) pendant(kit, cx, bz + dz, H, 1.3, brass, .5);

    // Espresso machine: steel body, two group heads, steam wands and warm cups on top.
    const ez = bz + .95, top = 1.22;
    const machine = kit.in(kit.object(null, [cx + .02, top, ez]));
    machine.part(null, 'bevel', '#d5d9df', [0, .3, 0], [.5, .4, .84], null, 'metal');
    machine.part(null, 'bevel', walnut, [-.255, .3, 0], [.02, .2, .6], null, 'wood');
    machine.part(null, 'drum', brass, [-.27, .32, 0], [.12, .012, .12], [0, 0, Math.PI / 2], 'metal');
    machine.part(null, 'bevel', ink, [.1, .07, 0], [.56, .1, .8], null, 'gloss');
    machine.part(null, 'bevel', '#d5d9df', [0, .52, 0], [.42, .04, .78], null, 'metal');
    for (const dz of [-.36, .36]) machine.rod(null, brass, [-.2, .54, dz], [.2, .54, dz], .012, 'metal');
    for (let i = 0; i < 6; i++) machine.part(null, 'taper', cream, [-.08 + (i % 2) * .15, .585, -.24 + Math.floor(i / 2) * .24], [.1, .09, .1]);
    for (const dz of [-.2, .2]) {
      machine.part(null, 'drum', '#b9bec6', [.3, .34, dz], [.13, .1, .13], null, 'metal');
      machine.fine.rod(null, '#3a2418', [.3, .27, dz], [.5, .25, dz + .08], .016);
      machine.fine.part(null, 'taper', cream, [.3, .16, dz], [.08, .07, .08]);
    }
    for (const dz of [-.39, .39]) machine.fine.rod(null, '#c8ced6', [.26, .42, dz], [.36, .18, dz * 1.08], .009, 'metal');
    for (const dz of [-.07, .07]) machine.fine.part(null, 'drum', '#f8fafc', [.252, .44, dz], [.06, .01, .06], [0, 0, Math.PI / 2]);
    // Grinder, pastry dome, payment tablet and cups along the counter.
    const gz = bz + .25;
    part(null, 'bevel', graphite, [cx + .05, top + .18, gz], [.2, .36, .24], null, 'hardware');
    part(null, 'taper', '#6b4a35', [cx + .05, top + .47, gz], [.2, .22, .2], [Math.PI, 0, 0], 'smoked');
    part(null, 'drum', graphite, [cx + .05, top + .59, gz], [.21, .02, .21], null, 'hardware');
    part(null, 'drum', walnut, [cx - .05, top + .02, bz - .7], [.44, .03, .44], null, 'wood');
    part(null, 'dome', '#dff1f5', [cx - .05, top + .035, bz - .7], [.2, .2, .2], null, 'glass');
    for (let i = 0; i < 4; i++) fine.part(null, 'ball', '#d9a15c', [cx - .05 + Math.sin(i * 1.7) * .08, top + .07 + (i === 3 ? .05 : 0), bz - .7 + Math.cos(i * 1.7) * .08], [.07, .04, .05], [0, i, 0]);
    part(null, 'bevel', ink, [cx - .1, top + .16, bz - 1.4], [.03, .2, .28], [0, 0, .3], 'gloss');
    fine.rod(null, graphite, [cx - .04, top, bz - 1.4], [cx - .08, top + .12, bz - 1.4], .014, 'hardware');
    fine.part(null, 'drum', '#dff1f5', [cx - .2, top + .07, bz - 1.05], [.1, .14, .1], null, 'glass');
    for (let i = 0; i < 3; i++) fine.part(null, 'taper', '#f6efe2', [cx + .18, top + .05 + i * .035, bz - .2], [.1, .1, .1]);
    mug(kit.fine, cx - .22, top, bz + .5, cream);
    mug(kit.fine, cx - .24, top, bz - .32, '#c96951');
    fine.part(null, 'drum', '#f6efe2', [cx - .22, top + .008, bz + .5], [.2, .012, .2]);

    // Fireplace on the elevator wall, with moving flames.
    const fz = 1.1, fx = -hw + .08;
    for (const side of [-1, 1]) part(null, 'bevel', stoneTint, [fx + .27, .6, fz + side * .84], [.54, 1.2, .56], null, 'stone');
    high.part(null, 'bevel', stoneTint, [fx + .27, (1.2 + H) / 2, fz], [.54, H - 1.2, 2.24], null, 'stone');
    part(null, 'box', '#15110f', [fx + .1, .62, fz], [.16, 1.16, 1.14]);
    part(null, 'box', '#1d1714', [fx + .28, .16, fz], [.5, .08, 1.14]);
    part(null, 'bevel', '#3b3a3c', [fx + .58, .07, fz], [1.16, .14, 2.5], null, 'stone');
    high.part(null, 'bevel', walnut, [fx + .34, 1.3, fz], [.72, .11, 2.44], null, 'wood');
    for (const [dz, tilt] of [[-.2, .2], [.12, -.25], [-.02, .05]]) rod(null, '#5a3a26', [fx + .3, .27 + Math.abs(tilt) * .2, fz + dz - .3], [fx + .36, .27, fz + dz + .3], .055, 'wood');
    part(null, 'box', ember, [fx + .32, .212, fz], [.3, .02, .7], null, 'light');
    const flames = [];
    for (let i = 0; i < 7; i++) {
      const flame = kit.object(null, [fx + .3 + (i % 2) * .08, .24, fz - .33 + i * .11], 0, true), tall = .5 + (i * 7 % 4) * .12;
      part(flame, 'cone', i % 2 ? '#ffc24a' : '#ff7a1a', [0, tall / 2, 0], [.24, tall, .2], null, 'light');
      if (i % 2) part(flame, 'cone', '#fff0b0', [.03, tall * .28, 0], [.1, tall * .56, .08], null, 'light');
      flames.push(flame);
    }
    part(null, 'plane', ember, [fx + .56, .6, fz], [2.2, 1.7, 1], faceRight, 'glow');
    part(null, 'plane', '#8a4318', [fx + 1.4, .06, fz], [2.6, 3, 1], flat, 'glow');
    for (let i = 0; i < 5; i++) fine.rod(null, ink, [fx + .56, .14, fz - .44 + i * .22], [fx + .56, .5, fz - .44 + i * .22], .01, 'hardware');
    fine.rod(null, ink, [fx + .56, .5, fz - .5], [fx + .56, .5, fz + .5], .012, 'hardware');
    high.part(null, 'bevel', brass, [fx + .56, 2.25, fz], [.04, 1.16, .96], null, 'metal');
    high.decal(null, { key: 'lounge-art', size: [256, 320], draw: mantelArt, at: [fx + .585, 2.25, fz], scale: [.88, 1.08], rotation: faceRight });
    for (const [dz, tall] of [[-.95, .22], [-.8, .32], [.9, .26]]) { high.part(null, 'tube', cream, [fx + .4, 1.36 + tall / 2, fz + dz], [.05, tall, .05]); high.part(null, 'ball', '#ffd28a', [fx + .4, 1.39 + tall, fz + dz], [.018, .03, .018], null, 'light'); }
    plant(kit.high, fx + .42, fz + .55, .4, 2, 1.36);
    part(null, 'pipe', '#7a5a3c', [fx + .8, .2, fz + 1.55], [.5, .4, .5], null, 'fabric');           // log basket
    for (let i = 0; i < 4; i++) rod(null, ['#6b4630', '#8a6244'][i % 2], [fx + .7 + i * .06, .12, fz + 1.48 + (i % 2) * .12], [fx + .74 + i * .06, .62, fz + 1.5 + (i % 2) * .1], .05, 'wood');
    kit.block(fx + .5, fz, 1.2, 2.5);

    // Seats around the fire.
    const sx = -hw + 2.85;
    rug(kit, -hw + 2.1, fz, 2.9, 3.5, '#9a4a36', cream);
    sofa(kit, sx, fz, -Math.PI / 2, 2.2, '#5f6f58', '#c96951');
    armchair(kit, -hw + 1.6, fz - 1.75, -.55, leather);
    armchair(kit, -hw + 1.6, fz + 1.75, Math.PI + .55, leather);
    part(null, 'drum', walnut, [-hw + 1.75, .42, fz], [.9, .06, .9], null, 'wood');
    part(null, 'drum', brass, [-hw + 1.75, .2, fz], [.5, .38, .5], null, 'metal');
    kit.block(sx, fz, 1, 2.3);
    kit.block(-hw + 1.75, fz, .9, .9);
    kit.block(-hw + 1.6, fz - 1.75, 1, 1);
    kit.block(-hw + 1.6, fz + 1.75, 1, 1);
    mug(kit.fine, -hw + 1.6, .45, fz + .2, cream);
    mug(kit.fine, -hw + 1.95, .45, fz - .15, '#c96951');
    for (let i = 0; i < 3; i++) fine.part(null, 'box', ['#3b4c69', '#c6845a', '#416e5c'][i], [-hw + 1.7, .465 + i * .03, fz - .22], [.26, .03, .19], [0, i * .3, 0]);
    // Arc floor lamp behind the sofa.
    rod(null, brass, [sx + .55, 0, fz + 1.35], [sx + .55, 1.9, fz + 1.35], .02, 'metal');
    rod(null, brass, [sx + .55, 1.9, fz + 1.35], [sx - .1, 2.25, fz + .8], .018, 'metal');
    part(null, 'drum', brass, [sx + .55, .02, fz + 1.35], [.4, .04, .4], null, 'metal');
    part(null, 'dome', brass, [sx - .1, 2.1, fz + .8], [.26, .22, .26], null, 'metal');
    part(null, 'ball', '#ffe2ae', [sx - .1, 2.1, fz + .8], [.1, .07, .1], null, 'light');
    planter(kit, -hw + .36, -1.75, .42, 2.3, .6, '#3a3f38');

    // Books, a reading chair and the record player on the timber wall.
    bookcase(kit, hw - .32, .95, -Math.PI / 2, 1.7, 2.3);
    kit.block(hw - .32, .95, .5, 1.8);
    armchair(kit, hw - 1.5, .7, -Math.PI / 2 + .35, '#6f5a43');
    kit.block(hw - 1.5, .7, 1, 1);
    fine.part(null, 'box', '#7f5447', [hw - 1.48, .68, .78], [.26, .04, .19], [0, .5, 0]);            // book left on the seat
    const rz = 2.35, rx = hw - .4;
    part(null, 'bevel', walnut, [rx, .42, rz], [.56, .84, .86], null, 'wood');
    for (let i = 0; i < 9; i++) part(null, 'box', ['#1f3b4d', '#7a2e3a', '#e79a62', '#24403a', cream][i % 5], [rx - .19, .33, rz - .32 + i * .08], [.18, .42, .03], [0, 0, (i % 3 - 1) * .04]);
    part(null, 'bevel', ink, [rx, .875, rz], [.46, .06, .52], null, 'gloss');
    part(null, 'drum', '#0d0d10', [rx - .02, .915, rz - .04], [.36, .014, .36], null, 'gloss');
    const record = kit.object(null, [rx - .02, .925, rz - .04], 0, true);
    part(record, 'drum', '#c96951', [0, 0, 0], [.13, .006, .13]);
    part(record, 'box', cream, [.035, .004, 0], [.03, .004, .016]);
    rod(null, '#c8ced6', [rx + .17, .95, rz + .19], [rx + .04, .94, rz + .02], .008, 'metal');
    part(null, 'drum', '#c8ced6', [rx + .17, .93, rz + .19], [.06, .05, .06], null, 'metal');
    for (const dz of [-.62, .62]) { high.part(null, 'bevel', walnut, [rx + .12, 1.5, rz + dz], [.26, .4, .24], null, 'wood'); high.part(null, 'drum', ink, [rx - .015, 1.45, rz + dz], [.15, .01, .15], [0, 0, Math.PI / 2]); }
    high.part(null, 'bevel', oak[2], [rx + .2, 1.33, rz], [.1, .03, .9], null, 'wood');
    high.decal(null, { key: 'lounge-albums', size: [384, 128], transparent: true, draw: albums, at: [rx + .16, 1.5, rz], scale: [.86, .29], rotation: faceLeft });
    kit.block(rx, rz, .6, .9);
    neonSign(kit, 'lounge-sign', 'TAKE A BREAK', warm, [hw - .2, 2.92, 1.7], 2.9, faceLeft);

    // Two window booths and a bench with cushions along the rest of the glass.
    const b1 = hw - 3.2, b2 = hw - 1.12, wz = 3.72;
    booth(kit, b1, wz, H);
    booth(kit, b2, wz, H);
    laptop(kit, b2 + .12, 1.03, wz + .05, -Math.PI / 2, 1);
    mug(kit.fine, b2 - .15, 1.03, wz - .3, cream);
    mug(kit.fine, b1 - .14, 1.03, wz + .1, cream);
    mug(kit.fine, b1 + .16, 1.03, wz - .2, '#c96951');
    fine.part(null, 'drum', '#f6efe2', [b1, 1.035, wz - .34], [.22, .012, .22]);
    fine.part(null, 'ball', '#d9a15c', [b1, 1.07, wz - .34], [.08, .04, .055], [0, .6, 0]);
    const benchX = (-hw + .5 + b1 - 1.35) / 2, benchW = b1 - 1.35 + hw - .5;
    part(null, 'bevel', walnut, [benchX, .24, 4.02], [benchW, .48, .62], null, 'wood');
    part(null, 'soft', '#6f5a43', [benchX, .54, 4.02], [benchW - .06, .14, .6], null, 'fabric');
    for (let i = 0; i < 3; i++) part(null, 'soft', ['#c96951', cream, '#5f6f58'][i], [benchX - benchW * .32 + i * benchW * .3, .78, 4.2], [.42, .38, .14], [.25, (i - 1) * .2, 0], 'fabric');
    fine.part(null, 'box', '#416e5c', [benchX + benchW * .36, .63, 3.98], [.26, .035, .19], [0, .3, 0]);
    mug(kit.fine, benchX + benchW * .22, .61, 3.95, cream);
    kit.block(benchX, 4.02, benchW, .7);
    plant(kit, -hw + .5, 3.2, 1.25, 1);
    pendant(kit, -hw + 2.3, 2.9, H, .9, brass, .62);
    pendant(kit, 0, -2.2, H, .9, brass, .62);
    pendant(kit, -hw + 1.3, -2.6, H, .9, brass, .62);

    // Self-service water and sugar beside the door.
    const wx = room.doorway + 2.05;
    part(null, 'bevel', walnut, [wx, .45, -4.12], [1.5, .9, .46], null, 'wood');
    part(null, 'box', stoneTint, [wx, .92, -4.12], [1.56, .05, .5], null, 'stone');
    part(null, 'drum', '#bfe6f2', [wx - .45, 1.2, -4.12], [.28, .4, .28], null, 'water');
    part(null, 'drum', oak[2], [wx - .45, .98, -4.12], [.3, .06, .3], null, 'wood');
    part(null, 'drum', oak[2], [wx - .45, 1.42, -4.12], [.3, .04, .3], null, 'wood');
    fine.rod(null, brass, [wx - .45, 1.03, -3.97], [wx - .45, 1.01, -3.9], .014, 'metal');
    for (let i = 0; i < 3; i++) fine.part(null, 'drum', ['#f2c14e', '#9fc96a', '#f2c14e'][i], [wx - .45 + Math.sin(i * 2.1) * .07, 1.12 + i * .09, -4.12 + Math.cos(i * 2.1) * .07], [.08, .012, .08], [.6, i, 0]);
    for (let i = 0; i < 6; i++) fine.part(null, 'taper', '#dff1f5', [wx - .05 + (i % 3) * .12, .99 + Math.floor(i / 3) * .06, -4.1], [.09, .11, .09], null, 'glass');
    for (let i = 0; i < 3; i++) { fine.part(null, 'drum', ['#f6efe2', '#8a5a3c', '#f6efe2'][i], [wx + .45, 1.02, -4.22 + i * .13], [.09, .14, .09], null, 'gloss'); fine.part(null, 'drum', brass, [wx + .45, 1.1, -4.22 + i * .13], [.095, .02, .095], null, 'metal'); }
    fine.part(null, 'bevel', cream, [wx + .2, .98, -4], [.2, .06, .14]);
    kit.block(wx, -4.12, 1.6, .55);

    // Baristas and guests.
    kit.person({ at: [hw - .98, 0, bz - .8], yaw: -Math.PI / 2, pose: 'talk', seed: 'lounge-barista-1', top: '#2f4a3f' });
    kit.person({ at: [hw - .98, 0, ez], yaw: -Math.PI / 2, pose: 'serve', seed: 'lounge-barista-2', top: '#2f4a3f' });
    kit.person({ at: [cx - .78, 0, bz - 1.2], yaw: Math.PI / 2 + .2, pose: 'sit-drink', seat: .98, seed: 'lounge-bar-1', top: '#c48e53' });
    kit.person({ at: [cx - .78, 0, bz - .4], yaw: Math.PI / 2 - .3, pose: 'sit-talk', seat: .98, seed: 'lounge-bar-2', top: '#557cad' });
    kit.person({ at: [sx - .1, 0, fz - .5], yaw: -Math.PI / 2 + .2, pose: 'sit-talk', seat: .63, seed: 'lounge-fire-1', top: '#a5779b' });
    kit.person({ at: [sx - .1, 0, fz + .5], yaw: -Math.PI / 2 - .2, pose: 'sit-drink', seat: .63, seed: 'lounge-fire-2', top: '#c96951' });
    kit.person({ at: [-hw + 1.56, 0, fz + 1.7], yaw: Math.PI + .55, pose: 'sit-drink', seat: .65, seed: 'lounge-fire-3', top: '#4f8494' });
    kit.person({ at: [b1 - .7, 0, wz], yaw: Math.PI / 2, pose: 'sit-talk', seat: .66, seed: 'lounge-booth-1', top: '#74966b' });
    kit.person({ at: [b1 + .7, 0, wz], yaw: -Math.PI / 2, pose: 'sit-drink', seat: .66, seed: 'lounge-booth-2', top: '#c0a482' });
    kit.person({ at: [b2 + .7, 0, wz], yaw: -Math.PI / 2, pose: 'sit-type', seat: .66, seed: 'lounge-booth-3', top: '#6c6c9c' });

    kit.animate(time => {
      flames.forEach((flame, i) => {
        flame.scale.set(1 + Math.sin(time * 4.3 + i) * .12, .8 + .3 * Math.sin(time * 5.1 + i * 1.9) * Math.sin(time * 2.3 + i), 1);
        flame.rotation.x = Math.sin(time * 3.3 + i * 2.4) * .14;
      });
      record.rotation.y = time * 3.4;
    });
  },
};
