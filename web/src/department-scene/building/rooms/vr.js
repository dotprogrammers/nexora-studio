import { palette, sofa, plant, mug } from '../props.js';

// VR and racing bay: two headset zones, two motion racing seats, a headset rack and a spectator screen.
// The outer side (x = -width / 2) is glass, so everything tall stands on the other three sides.
const { ink, graphite, walnut, cream, violet, cyan, pink } = palette;
const lining = '#191631', yellow = '#fde047', lime = '#4ade80';
const flat = [-Math.PI / 2, 0, 0], faceLeft = [0, -Math.PI / 2, 0];
const font = size => 'bold ' + size + 'px Arial, Helvetica, sans-serif';

function neon(kit, key, text, tint, at, width, rotation) {
  const size = [text.length * 96 + 96, 192], height = width * size[1] / size[0];
  kit.high.part(null, 'plane', tint, at, [width * 1.5, height * 2.6, 1], rotation, 'glow');
  kit.high.decal(null, { key, size, transparent: true, at, scale: [width, height], rotation,
    draw(c, w, h) {
      c.clearRect(0, 0, w, h);
      c.font = 'bold ' + h * .62 + 'px "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.shadowColor = tint; c.strokeStyle = tint;
      for (const [blur, line] of [[34, 13], [14, 11]]) { c.shadowBlur = blur; c.lineWidth = line; c.strokeText(text, w / 2, h * .54); }
      c.shadowBlur = 0; c.strokeStyle = '#f5fbff'; c.lineWidth = 4; c.strokeText(text, w / 2, h * .54);
    } });
}

// Evening sky shared by the racing screens.
function dusk(c, w, horizon) {
  const sky = c.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#0f1b4d'); sky.addColorStop(.7, '#7c3aed'); sky.addColorStop(1, '#fb7185');
  c.fillStyle = sky; c.fillRect(0, 0, w, horizon);
}

// Driver's view: the road, a rival ahead and the speed.
const roadGame = phase => (c, w, h, t) => {
  const horizon = h * .46, mid = w / 2 + Math.sin(t * .5 + phase) * 26;
  dusk(c, w, horizon);
  c.fillStyle = '#fde68a'; c.beginPath(); c.arc(w * .68, horizon, 34, Math.PI, 0); c.fill();
  c.fillStyle = '#231a4f'; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(i * 100 - 30, horizon); c.lineTo(i * 100 + 30, horizon - 22 - (i * 29) % 26); c.lineTo(i * 100 + 95, horizon); c.fill(); }
  c.fillStyle = '#14532d'; c.fillRect(0, horizon, w, h - horizon);
  c.fillStyle = '#474d5e'; c.beginPath(); c.moveTo(mid - 12, horizon); c.lineTo(mid + 12, horizon); c.lineTo(w * .98, h); c.lineTo(w * .02, h); c.fill();
  for (let i = 0; i < 7; i++) {
    const f = ((i + t * 2.2 + phase) % 7) / 7, y = horizon + f * f * (h - horizon), half = 12 + f * f * (w * .48 - 12), x = mid + (w / 2 - mid) * f * f;
    c.fillStyle = i % 2 ? '#f8fafc' : '#ef4444'; c.fillRect(x - half - 6 - f * 14, y, 6 + f * 14, 5 + f * 12); c.fillRect(x + half, y, 6 + f * 14, 5 + f * 12);
    c.fillStyle = '#f8fafc'; c.fillRect(x - 2 - f * 4, y, 4 + f * 8, 8 + f * 22);
  }
  const rx = mid + Math.sin(t * .8 + phase * 2) * 30 + 26, ry = horizon + 44;
  c.fillStyle = cyan; c.fillRect(rx - 26, ry - 14, 52, 20); c.fillStyle = '#0b1024'; c.fillRect(rx - 18, ry - 24, 36, 12);
  c.fillStyle = '#ef4444'; c.fillRect(rx - 26, ry - 2, 10, 5); c.fillRect(rx + 16, ry - 2, 10, 5);
  c.fillStyle = '#0b0d16'; c.beginPath(); c.ellipse(w / 2, h + 30, w * .42, 62, 0, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.font = font(30); c.textAlign = 'center'; c.fillText(String(182 + Math.floor(Math.sin(t + phase) * 9)), w / 2, h - 12);
  c.font = font(18); c.textAlign = 'left'; c.fillText('LAP 3/5', 14, 26); c.textAlign = 'right'; c.fillStyle = yellow; c.fillText(phase ? 'P2' : 'P1', w - 14, 26);
};

// Side wing of a racing screen: the same dusk and fields, without the road.
function wing(c, w, h) {
  const horizon = h * .46;
  dusk(c, w, horizon);
  c.fillStyle = '#231a4f'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(i * 80 - 40, horizon); c.lineTo(i * 80 + 12, horizon - 20 - (i * 31) % 30); c.lineTo(i * 80 + 70, horizon); c.fill(); }
  c.fillStyle = '#14532d'; c.fillRect(0, horizon, w, h - horizon);
  c.fillStyle = '#1f7a43'; for (let i = 0; i < 5; i++) c.fillRect(0, horizon + 8 + i * i * 7, w, 3 + i * 2);
  c.fillStyle = '#0b3b20'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(30 + i * 62, horizon + 4, 15 + (i % 2) * 7, Math.PI, 0); c.fill(); }
}

// What the headset player sees, for the people watching.
function headsetView(c, w, h, t) {
  const back = c.createLinearGradient(0, 0, 0, h);
  back.addColorStop(0, '#070b24'); back.addColorStop(1, '#1e1250');
  c.fillStyle = back; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#22d3ee88'; c.lineWidth = 1.5;
  for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(w / 2 + i * 14, h * .55); c.lineTo(w / 2 + i * 110, h); c.stroke(); }
  for (let i = 1; i < 6; i++) { const y = h * .55 + i * i * h * .018; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  [[.2, .3, 26, pink], [.42, .2, 18, yellow], [.63, .34, 32, cyan], [.83, .24, 22, lime]].forEach(([u, v, s, tint], i) => {
    const x = u * w, y = v * h + Math.sin(t * 1.3 + i * 1.7) * 12;
    c.save(); c.translate(x, y); c.rotate(t * .6 + i); c.fillStyle = tint; c.fillRect(-s / 2, -s / 2, s, s);
    c.strokeStyle = '#ffffffaa'; c.lineWidth = 2; c.strokeRect(-s / 2, -s / 2, s, s); c.restore();
  });
  const aim = [w * .63 + Math.sin(t) * 40, h * .36 + Math.cos(t * 1.4) * 16];
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(aim[0], aim[1], 20, 0, 7); c.stroke();
  for (const side of [-1, 1]) {                       // the player's two controllers
    c.fillStyle = '#e2e8f0'; c.beginPath(); c.ellipse(w / 2 + side * 120, h - 18 + Math.sin(t * 2 + side) * 8, 30, 44, side * .35, 0, 7); c.fill();
    c.strokeStyle = side < 0 ? cyan : pink; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2 + side * 112, h - 56); c.lineTo(aim[0], aim[1]); c.stroke();
  }
  c.fillStyle = '#fff'; c.font = font(22); c.textAlign = 'left'; c.fillText('SCORE ' + (4200 + Math.floor(t) * 50), 16, 30);
  c.textAlign = 'right'; c.fillStyle = lime; c.fillText('PLAYER 1', w - 16, 30);
}

// A headset zone: lit floor ring, waist-high light fence, ceiling ring with sensors and a cable.
function zone(kit, x, z, H, tint, phase) {
  const { part } = kit, { ceiling } = kit;
  part(null, 'drum', '#131030', [x, .034, z], [2.3, .016, 2.3], null, 'gloss');
  part(null, 'ring', tint, [x, .05, z], [1.06, 1.06, .35], flat, 'light');
  part(null, 'ring', violet, [x, .05, z], [.6, .6, .3], flat, 'light');
  for (let i = 0; i < 4; i++) part(null, 'box', '#3b2f7a', [x, .046, z], [2.05, .006, .018], [0, i * Math.PI / 4, 0], 'light');
  part(null, 'plane', tint, [x, .06, z], [3.1, 3.1, 1], flat, 'glow');
  part(null, 'pipe', tint, [x, .5, z], [2.14, .9, 2.14], null, 'glass');
  part(null, 'ring', tint, [x, .96, z], [1.07, 1.07, .25], flat, 'light');
  const ripple = kit.object(null, [x, .052, z], 0, true);
  part(ripple, 'ring', '#f8fafc', [0, 0, 0], [1, 1, .22], flat, 'light');
  ceiling.part(null, 'ring', '#59607a', [x, H - .22, z], [1.02, 1.02, 1.4], flat, 'hardware');
  ceiling.part(null, 'ring', tint, [x, H - .28, z], [1.02, 1.02, .5], flat, 'light');
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + .6, dx = Math.sin(a) * 1.02, dz = Math.cos(a) * 1.02;
    ceiling.rod(null, '#59607a', [x + dx, H, z + dz], [x + dx, H - .22, z + dz], .014, 'hardware');
    ceiling.part(null, 'bevel', '#3a4150', [x + dx, H - .32, z + dz], [.09, .09, .09], [0, a, 0], 'gloss');
    ceiling.part(null, 'ball', '#ff5a4a', [x + dx * .95, H - .34, z + dz * .95], [.018, .018, .018], null, 'light');
  }
  ceiling.rod(null, '#3a4150', [x, H - .05, z], [x + .04, 2.2, z - .12], .007);        // headset cable
  kit.block(x, z, .8, .8);
  return t => { const f = (t * .45 + phase) % 1; ripple.scale.set(.2 + f * .86, 1, .2 + f * .86); };
}

// A motion racing seat. Built facing +z, then turned to face the wall.
function racer(kit, x, z, index) {
  const tint = index ? pink : cyan, group = kit.object(null, [x, 0, z], Math.PI / 2), local = kit.in(group), { part, rod } = local, { fine } = local;
  part(null, 'plane', 'white', [0, .04, .17], [1.5, 2.4, 1], flat, 'contact');
  part(null, 'bevel', ink, [0, .06, .175], [.9, .12, 1.85], null, 'gloss');
  for (const side of [-1, 1]) {
    part(null, 'box', tint, [side * .455, .06, .175], [.02, .03, 1.7], null, 'light');
    rod(null, '#b9bec6', [side * .3, .12, -.55], [side * .24, .41, -.42], .035, 'metal');
    rod(null, '#b9bec6', [side * .3, .12, .06], [side * .24, .41, -.04], .035, 'metal');
    part(null, 'soft', tint, [side * .27, .6, -.16], [.1, .2, .5], null, 'fabric');
    part(null, 'soft', tint, [side * .27, 1.08, -.47], [.1, .62, .17], [-.2, 0, 0], 'fabric');
    rod(null, graphite, [side * .32, .12, 1.02], [side * .32, 1.2, 1.02], .03, 'hardware');
    part(null, 'bevel', ink, [side * .764, 1.45, .868], [.62, .58, .04], [0, side * .55, 0], 'gloss');
    local.decal(null, { key: 'vr-wing', size: [256, 256], draw: wing, at: [side * .751, 1.45, .847], scale: [.57, .53], rotation: [0, Math.PI + side * .55, 0] });
    fine.part(null, 'bevel', '#c8ced6', [side * .1, .27, .9], [.08, .15, .025], [-.6, 0, 0], 'hardware');
  }
  part(null, 'bevel', graphite, [0, .42, -.22], [.56, .06, .66], null, 'hardware');
  part(null, 'soft', ink, [0, .52, -.18], [.54, .15, .54], null, 'fabric');
  part(null, 'soft', ink, [0, 1.02, -.53], [.54, 1.02, .13], [-.2, 0, 0], 'fabric');
  part(null, 'soft', tint, [0, 1.58, -.6], [.3, .18, .12], [-.2, 0, 0], 'fabric');
  part(null, 'bevel', tint, [0, 1.05, -.62], [.4, .7, .03], [-.2, 0, 0], 'gloss');
  rod(null, graphite, [0, .12, .62], [0, 1, .38], .035, 'hardware');
  part(null, 'bevel', graphite, [0, 1, .42], [.46, .06, .26], [-.3, 0, 0], 'hardware');
  part(null, 'loop', '#0c0e15', [0, 1.17, .27], [.165, .165, .16], [.3, 0, 0]);
  part(null, 'box', '#0c0e15', [0, 1.17, .27], [.3, .03, .02], [.3, 0, 0]);
  part(null, 'drum', tint, [0, 1.17, .262], [.07, .03, .07], [Math.PI / 2 + .3, 0, 0], 'light');
  part(null, 'bevel', graphite, [0, .15, .86], [.42, .04, .3], [-.25, 0, 0], 'hardware');
  part(null, 'bevel', ink, [0, 1.45, 1.03], [1, .58, .04], null, 'gloss');
  local.decal(null, { key: 'vr-road-' + index, size: [512, 256], rate: 3, draw: roadGame(index * 1.9), at: [0, 1.45, 1.005], scale: [.95, .53], rotation: [0, Math.PI, 0] });
  fine.part(null, 'box', lime, [.17, 1.04, .34], [.05, .012, .03], null, 'light');
  fine.rod(null, '#c8ced6', [.3, .44, -.1], [.33, .78, .0], .014, 'metal');                 // hand brake
  fine.part(null, 'ball', tint, [.33, .8, 0], [.035, .035, .035], null, 'gloss');
  kit.block(x + .17, z, 1.9, .95);
  kit.block(x + .9, z, .5, 2.05);
  kit.person({ at: [x - .2, 0, z], yaw: Math.PI / 2, pose: 'sit-race', seat: .6, seed: 'racer-' + index, top: index ? '#f59e0b' : '#38bdf8' });
}

export default {
  type: 'vr',
  mood: { ambient: .55, sun: .42, environment: .18, sky: '#93a5ff', floor: '#2a1650', lamp: '#a78bfa', glow: 24 },
  tour: room => {
    const door = room.doorway, hw = room.width / 2;
    return [
      { eye: [door, 1.8, -3.5], look: [door - 1.2, 1.4, 1.2], text: 'Step into the VR and racing bay' },
      { eye: [hw - 3.25, 1.8, -.35], look: [hw - .4, 1.25, -1.05], text: 'Motion seats with wide curved screens' },
      { eye: [hw - 2.55, 1.8, .55], look: [-hw + 1.5, 1.35, -2.6], text: 'Two headset zones with tracked floors' },
      { eye: [hw - 2.25, 1.8, 3.3], look: [hw - .3, 1.3, 2.55], text: 'Fresh headsets charge on the rack' },
    ];
  },
  build(room, kit) {
    const { part } = kit, { high, fine, ceiling } = kit;
    const W = room.width, hw = W / 2, H = room.height, door = room.doorway;
    const led = (scope, tint, x, y, z, sx, sy, sz) => scope.part(null, 'box', tint, [x, y, z], [sx, sy, sz], null, 'light');

    // Dark lining on the corridor wall and the wall to the arena; the outer side stays clear glass.
    const wall = (x, z, length, alongX) => {
      const size = height => alongX ? [length, height, .04] : [.04, height, length];
      part(null, 'box', lining, [x, .525, z], size(1.05));
      high.part(null, 'box', lining, [x, (1.05 + H) / 2, z], size(H - 1.05));
    };
    wall((door - .9 - hw + .1) / 2, -4.4, door - .9 + hw - .1, true);
    wall((door + .9 + hw - .1) / 2, -4.4, hw - .1 - door - .9, true);
    wall(hw - .1, 0, 8.8, false);
    led(high, violet, hw - .13, H - .16, 0, .02, .035, 8.6);
    led(high, cyan, (door - .9 - hw) / 2, H - .16, -4.37, door - .9 + hw - .3, .035, .02);
    led(kit, cyan, -hw + .22, .05, 0, .03, .03, 8.4);
    ceiling.part(null, 'box', '#12102a', [0, H - .03, 0], [W - .2, .05, 8.8], null, 'floor');
    for (const [x, tint] of [[-hw + .5, cyan], [hw - .5, pink]]) led(ceiling, tint, x, H - .065, 0, .05, .02, 8);
    for (let i = 0; i < 4; i++) ceiling.part(null, 'drum', '#e9e3ff', [hw - 1.5, H - .07, -3.2 + i * 2.1], [.15, .02, .15], null, 'light');

    // Headset zones beside the glass.
    const zx = -hw + 1.6, moves = [zone(kit, zx, -1.6, H, cyan, 0), zone(kit, zx, 1.25, H, pink, .5)];
    kit.person({ at: [zx, 0, -1.6], yaw: 2.2, pose: 'vr', seed: 'vr-1', top: '#f8fafc' });
    kit.person({ at: [zx, 0, 1.25], yaw: -2.6, pose: 'vr', seed: 'vr-2', top: '#fb7185' });

    // Racing seats facing the arena wall.
    racer(kit, hw - 1.2, -1.45, 0);
    racer(kit, hw - 1.2, .65, 1);
    // A circuit drawn in light on the wall above them, with two cars doing laps.
    const track = [[-2.1, 2.5], [-1.2, 2.38], [-.4, 2.62], [.4, 2.4], [1.2, 2.5], [1.55, 2.9], [1.1, 3.26], [.2, 3.1], [-.5, 3.3], [-1.4, 3.14], [-2.2, 3.22], [-2.55, 2.86]].map(([z, y]) => [hw - .14, y, z - .35]);
    track.forEach((point, i) => {
      high.rod(null, pink, point, track[(i + 1) % track.length], .02, 'light');
      high.part(null, 'ball', pink, point, [.02, .02, .02], null, 'light');
    });
    for (let i = 0; i < 6; i++) high.part(null, 'box', i % 2 ? '#f8fafc' : '#3b2f7a', [hw - .14, 2.38 + (i % 3) * .05 + .02, -1.61 + Math.floor(i / 3) * .05], [.012, .05, .05], null, 'light');
    const cars = [[cyan, 0], [yellow, 4.3]].map(([tint, start]) => {
      const car = kit.object(null, track[0], 0, true);
      high.in(car).part(null, 'ball', tint, [-.02, 0, 0], [.03, .055, .055], null, 'light');
      return t => {
        const p = (t * .9 + start) % track.length, i = Math.floor(p), f = p - i, a = track[i], b = track[(i + 1) % track.length];
        car.position.set(a[0], a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
      };
    });
    moves.push(...cars);
    // Jackets and a bag by the door.
    const hx = Math.min(hw - .45, door + 1.3);
    high.part(null, 'bevel', walnut, [hx, 1.9, -4.35], [.7, .08, .05], null, 'wood');
    [['#f59e0b', -.2], ['#334155', .08]].forEach(([tint, dx]) => {
      high.rod(null, '#c8ced6', [hx + dx, 1.9, -4.34], [hx + dx, 1.92, -4.26], .012, 'metal');
      high.part(null, 'soft', tint, [hx + dx, 1.5, -4.27], [.3, .78, .14], [0, 0, dx * .2], 'fabric');
    });
    part(null, 'soft', '#0ea5e9', [hx - .05, .24, -4.1], [.36, .48, .26], [0, -.3, 0], 'fabric');

    // Spectator screen and the game desk under it.
    const sx = (door - .9 - hw) / 2 - .05;
    high.part(null, 'bevel', ink, [sx, 2.02, -4.34], [2.62, 1.36, .07], null, 'gloss');
    high.decal(null, { key: 'vr-spectator', size: [512, 256], rate: 3, draw: headsetView, at: [sx, 2.02, -4.3], scale: [2.5, 1.25] });
    high.part(null, 'plane', violet, [sx, 2.02, -4.36], [3.8, 2.4, 1], null, 'glow');
    part(null, 'bevel', '#231f3f', [sx, .45, -4.08], [2.5, .9, .56], null, 'gloss');
    part(null, 'bevel', walnut, [sx, .92, -4.08], [2.56, .05, .6], null, 'wood');
    led(kit, pink, sx, .06, -3.79, 2.4, .03, .02);
    for (let i = 0; i < 4; i++) fine.part(null, 'box', '#3a3566', [sx - .93 + i * .62, .45, -3.795], [.56, .74, .01]);
    part(null, 'bevel', ink, [sx - .85, 1.15, -4.1], [.22, .42, .42], null, 'gloss');
    for (const y of [1.05, 1.24]) part(null, 'loop', cyan, [sx - .85, y, -3.885], [.06, .06, .03], null, 'light');
    part(null, 'bevel', ink, [sx + .1, 1.2, -4.14], [.62, .38, .03], [-.12, 0, 0], 'gloss');
    part(null, 'plane', 'white', [sx + .1, 1.2, -4.122], [.56, .32, 1], [-.12, 0, 0], 'screen2');
    fine.part(null, 'bevel', '#0c0e15', [sx + .1, .96, -3.95], [.4, .02, .13]);
    for (const side of [-1, 1]) { fine.part(null, 'loop', '#e2e8f0', [sx + .78 + side * .11, 1, -4], [.06, .06, .08], [Math.PI / 2, 0, 0]); fine.part(null, 'tube', '#e2e8f0', [sx + .78 + side * .11, .98, -3.92], [.04, .04, .14], [Math.PI / 2, 0, 0]); }
    kit.block(sx, -4.08, 2.6, .65);

    // The sign hangs from the ceiling and faces the door, so it is the first thing a visitor reads.
    const nx = -hw + 2.35, nz = 2.75;
    neon(kit, 'vr-sign', 'VR ARENA', cyan, [nx, 2.7, nz], 2.3, [0, Math.PI, 0]);
    for (const y of [2.42, 2.98]) high.part(null, 'bevel', ink, [nx, y, nz + .03], [2.5, .04, .05], null, 'gloss');
    for (const side of [-1, 1]) ceiling.rod(null, ink, [nx + side * 1.1, H, nz + .03], [nx + side * 1.1, 2.98, nz + .03], .012);

    // Headset rack with charging lights on the arena wall.
    const rz = 2.75, rx = hw - .16;
    high.part(null, 'bevel', '#231f3f', [rx, 1.55, rz], [.06, 1.5, 1.9], null, 'gloss');
    part(null, 'bevel', '#231f3f', [rx - .2, .45, rz], [.46, .9, 1.9], null, 'gloss');
    part(null, 'bevel', walnut, [rx - .2, .92, rz], [.5, .05, 1.94], null, 'wood');
    led(kit, cyan, rx - .44, .06, rz, .02, .03, 1.8);
    for (const y of [1.36, 1.86]) {
      high.part(null, 'bevel', walnut, [rx - .16, y, rz], [.3, .04, 1.8], null, 'wood');
      led(high, y > 1.5 ? pink : cyan, rx - .3, y - .03, rz, .02, .02, 1.7);
      for (let i = 0; i < 3; i++) {
        const z = rz - .6 + i * .6, lens = y > 1.5 ? '#f8fafc' : '#1b2030';
        // Each headset rests on a head-shaped stand.
        high.part(null, 'tube', '#3a4150', [rx - .16, y + .05, z], [.07, .08, .07]);
        high.part(null, 'ball', '#3a4150', [rx - .16, y + .2, z], [.095, .12, .1]);
        high.part(null, 'soft', lens, [rx - .25, y + .215, z], [.1, .1, .22], null, 'gloss');
        high.part(null, 'bevel', y > 1.5 ? '#0c0e15' : cyan, [rx - .303, y + .215, z], [.012, .05, .16], null, y > 1.5 ? 'gloss' : 'light');
        high.part(null, 'loop', lens, [rx - .15, y + .22, z], [.105, .11, .12], flat);
        fine.part(null, 'ball', lime, [rx - .3, y + .03, z + .2], [.014, .014, .014], null, 'light');
      }
    }
    for (let i = 0; i < 4; i++) {                       // controllers on the counter
      fine.part(null, 'loop', '#e2e8f0', [rx - .22, 1, rz - .7 + i * .26], [.055, .055, .07], [Math.PI / 2, 0, 0]);
      fine.part(null, 'tube', '#e2e8f0', [rx - .3, .97, rz - .7 + i * .26], [.04, .04, .13], [Math.PI / 2, 0, Math.PI / 2]);
    }
    fine.part(null, 'bevel', cream, [rx - .2, 1.02, rz + .55], [.2, .14, .14]);                 // wipes
    fine.part(null, 'drum', '#7dd3fc', [rx - .22, 1.06, rz + .8], [.08, .22, .08], null, 'gloss');
    kit.block(rx - .2, rz, .55, 2);
    kit.person({ at: [hw - 1.35, 0, rz - .62], yaw: -2.1, pose: 'tablet', seed: 'vr-host', top: '#7c3aed' });

    // Spectators on a sofa with their backs to the front glass.
    const fx = -hw + 1.75;
    sofa(kit, fx, 3.8, Math.PI, 2.3, '#34295c', cyan);
    kit.block(fx, 3.8, 2.4, 1);
    kit.person({ at: [fx - .5, 0, 3.7], yaw: Math.PI - .15, pose: 'sit-talk', seat: .63, seed: 'vr-watch-1', top: '#22c55e' });
    kit.person({ at: [fx + .5, 0, 3.7], yaw: Math.PI + .2, pose: 'sit-drink', seat: .63, seed: 'vr-watch-2', top: '#f97316' });
    part(null, 'drum', graphite, [fx + 1.55, .02, 3.8], [.4, .03, .4], null, 'hardware');
    part(null, 'tube', graphite, [fx + 1.55, .3, 3.8], [.05, .56, .05], null, 'hardware');
    part(null, 'drum', walnut, [fx + 1.55, .6, 3.8], [.5, .04, .5], null, 'wood');
    mug(kit.fine, fx + 1.5, .62, 3.85, pink);
    fine.part(null, 'drum', lime, [fx + 1.65, .69, 3.72], [.07, .14, .07], null, 'hardware');
    plant(kit, hw - .55, 4, 1.15, 1);

    kit.animate(time => { for (const move of moves) move(time); });
  },
};
