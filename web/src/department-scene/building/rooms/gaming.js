import { palette, sofa, rug, mug, plant } from '../props.js';

// Gaming arena: arcade row, console corner, gaming PCs, pool, table football, air hockey and darts.
// Every game, name and score here is invented.
const { ink, graphite, walnut, brass, cream, violet, cyan, pink } = palette;
const lining = '#1d1833', yellow = '#fde047', lime = '#4ade80', orange = '#fb923c';
const flat = [-Math.PI / 2, 0, 0], faceRight = [0, Math.PI / 2, 0], faceLeft = [0, -Math.PI / 2, 0];
const games = [['STAR HOP', cyan, yellow], ['BRICK BOP', pink, orange], ['NEON DASH', violet, cyan], ['ORBITRON', '#16a34a', yellow], ['GEM GRID', '#ea580c', pink]];
const font = (size, family = 'Arial, Helvetica, sans-serif') => 'bold ' + size + 'px ' + family;

// Glowing tube lettering on a clear background.
function neonText(c, w, h, text, tint) {
  c.clearRect(0, 0, w, h);
  c.font = font(h * .62, '"Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif');
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.shadowColor = tint; c.strokeStyle = tint;
  for (const [blur, line] of [[34, 13], [14, 11]]) { c.shadowBlur = blur; c.lineWidth = line; c.strokeText(text, w / 2, h * .54); }
  c.shadowBlur = 0; c.strokeStyle = '#fff5fb'; c.lineWidth = 4; c.strokeText(text, w / 2, h * .54);
}

function neon(kit, key, text, tint, at, width, rotation) {
  const size = [text.length * 96 + 96, 192], height = width * size[1] / size[0];
  kit.high.part(null, 'plane', tint, at, [width * 1.5, height * 2.6, 1], rotation, 'glow');
  kit.high.decal(null, { key, size, transparent: true, draw: (c, w, h) => neonText(c, w, h, text, tint), at, scale: [width, height], rotation });
}

// The console game: two hover racers on a glowing grid.
function raceGame(c, w, h, t) {
  const horizon = h * .52, sky = c.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#170a3a'); sky.addColorStop(1, '#d0307f');
  c.fillStyle = sky; c.fillRect(0, 0, w, horizon);
  c.fillStyle = '#fde68a'; c.beginPath(); c.arc(w / 2, horizon, 62, Math.PI, 0); c.fill();
  c.fillStyle = '#d0307f'; for (let i = 0; i < 4; i++) c.fillRect(w / 2 - 70, horizon - 14 - i * 15, 140, 3 + i);
  c.fillStyle = '#241056';
  for (let i = 0; i < 7; i++) { const x = i * 90 - 20, top = 26 + (i * 37) % 30; c.beginPath(); c.moveTo(x, horizon); c.lineTo(x + 50, horizon - top); c.lineTo(x + 105, horizon); c.fill(); }
  c.fillStyle = '#0b0920'; c.fillRect(0, horizon, w, h - horizon);
  c.strokeStyle = '#22d3ee'; c.lineWidth = 2;
  for (let i = -9; i <= 9; i++) { c.beginPath(); c.moveTo(w / 2 + i * 12, horizon); c.lineTo(w / 2 + i * 96, h); c.stroke(); }
  for (let i = 0; i < 6; i++) { const f = ((i + t * 1.6) % 6) / 6, y = horizon + f * f * (h - horizon); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  const racer = (x, y, s, tint) => {
    c.fillStyle = '#fff7'; c.beginPath(); c.ellipse(x, y + 20 * s, 44 * s, 7 * s, 0, 0, 7); c.fill();
    c.fillStyle = tint; c.beginPath(); c.moveTo(x - 46 * s, y + 8 * s); c.lineTo(x - 18 * s, y - 14 * s); c.lineTo(x + 18 * s, y - 14 * s); c.lineTo(x + 46 * s, y + 8 * s); c.fill();
    c.fillStyle = '#12092e'; c.fillRect(x - 13 * s, y - 11 * s, 26 * s, 8 * s);
    c.fillStyle = '#fef08a'; c.fillRect(x - 38 * s, y + 4 * s, 14 * s, 6 * s); c.fillRect(x + 24 * s, y + 4 * s, 14 * s, 6 * s);
  };
  racer(w * .36 + Math.sin(t * .6 + 2) * 44, h * .66, .55, '#a78bfa');
  racer(w / 2 + Math.sin(t * .9) * 78, h * .82, 1, '#f472b6');
  c.fillStyle = '#fff'; c.font = font(22); c.textAlign = 'left'; c.fillText('LAP 2/3', 16, 30);
  c.textAlign = 'right'; c.fillText('1ST', w - 16, 30);
  c.fillStyle = '#ffffff44'; c.fillRect(16, h - 24, 170, 9);
  c.fillStyle = '#22d3ee'; c.fillRect(16, h - 24, 120 + Math.sin(t * 2) * 34, 9);
}

// Four desk monitors in one drawing, with clear gaps between them.
function monitorGames(c, w, h) {
  c.clearRect(0, 0, w, h);
  const cell = w * .95 / 4.55, pitch = w * 1.2 / 4.55;
  for (let m = 0; m < 4; m++) {
    const x = m * pitch;
    c.save(); c.beginPath(); c.rect(x, 0, cell, h); c.clip();
    c.fillStyle = ['#0b1030', '#10231c', '#1c0d2e', '#0d1a2b'][m]; c.fillRect(x, 0, cell, h);
    if (m === 0) {                                   // space run
      c.fillStyle = '#fff'; for (let i = 0; i < 26; i++) c.fillRect(x + (i * 53) % cell, (i * 37) % h, 2, 2);
      c.fillStyle = cyan; c.beginPath(); c.moveTo(x + 150, h - 34); c.lineTo(x + 168, h - 76); c.lineTo(x + 186, h - 34); c.fill();
      c.fillStyle = pink; for (let i = 0; i < 5; i++) c.fillRect(x + 50 + i * 46, 38 + (i % 2) * 22, 24, 14);
      c.fillStyle = yellow; c.fillRect(x + 166, h - 118, 4, 26);
    } else if (m === 1) {                            // island builder
      for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) {
        c.fillStyle = ['#2f855a', '#38a169', '#d6a85a', '#3182ce'][(r * 3 + k * 5) % 4];
        c.beginPath(); c.arc(x + 44 + k * 40 + (r % 2) * 20, 46 + r * 33, 19, 0, 7); c.fill();
      }
      c.fillStyle = cream; c.fillRect(x + 118, 62, 12, 18); c.fillRect(x + 214, 96, 12, 18);
    } else if (m === 2) {                            // start menu
      c.fillStyle = pink; c.font = font(34); c.textAlign = 'center'; c.fillText('PRESS START', x + cell / 2, h * .48);
      c.fillStyle = '#a78bfa'; c.fillRect(x + cell / 2 - 90, h * .62, 180, 6);
    } else {                                         // top-down rally
      c.strokeStyle = '#475569'; c.lineWidth = 30; c.beginPath(); c.ellipse(x + cell / 2, h / 2, 110, 54, 0, 0, 7); c.stroke();
      c.strokeStyle = '#e2e8f0'; c.lineWidth = 2; c.setLineDash([10, 10]); c.beginPath(); c.ellipse(x + cell / 2, h / 2, 110, 54, 0, 0, 7); c.stroke(); c.setLineDash([]);
      c.fillStyle = orange; c.fillRect(x + cell / 2 + 96, h / 2 - 10, 14, 22); c.fillStyle = cyan; c.fillRect(x + cell / 2 - 40, h / 2 + 44, 22, 14);
    }
    c.fillStyle = '#ffffff33'; c.fillRect(x + 10, 10, 90, 8); c.fillStyle = lime; c.fillRect(x + 10, 10, 30 + m * 16, 8);
    c.restore();
  }
}

function vendingFront(c, w, h) {
  const tints = [pink, orange, yellow, lime, cyan, '#a78bfa', '#f87171', cream];
  [['SNACKS', violet], ['DRINKS', '#0891b2']].forEach(([label, tint], m) => {
    const x0 = m * w / 2 + 6, mw = w / 2 - 12, gx = x0 + 22, gw = mw * .66, gy = h * .16, gh = h * .58, row = gh / 5;
    c.fillStyle = '#1a1e2a'; c.fillRect(x0, 0, mw, h);
    c.fillStyle = tint; c.fillRect(x0, 0, mw, h * .115);
    c.fillStyle = '#fff'; c.font = font(h * .07); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x0 + mw / 2, h * .062);
    c.fillStyle = '#eaf4f8'; c.fillRect(gx, gy, gw, gh);
    for (let r = 0; r < 5; r++) {
      c.fillStyle = '#8f9ba8'; c.fillRect(gx, gy + (r + 1) * row - 9, gw, 9);
      for (let k = 0; k < 5; k++) {
        const cw = (gw - 24) / 5, cx = gx + 12 + k * cw, top = gy + r * row + 14, ch = row - 26;
        c.fillStyle = tints[(r * 3 + k * 2 + m) % tints.length];
        if (m) { c.fillRect(cx + cw * .2, top, cw * .6, ch); c.fillStyle = '#ffffffb0'; c.fillRect(cx + cw * .2, top + ch * .36, cw * .6, ch * .2); }
        else { c.fillRect(cx + 4, top + ch * .14, cw - 8, ch * .86); c.fillStyle = '#ffffffa0'; c.beginPath(); c.arc(cx + cw / 2, top + ch * .58, cw * .2, 0, 7); c.fill(); }
      }
    }
    const kx = gx + gw + 16, kw = x0 + mw - kx - 18;
    c.fillStyle = '#0b0e15'; c.fillRect(kx, gy, kw, gh * .56);
    c.fillStyle = '#34d399'; c.fillRect(kx + 8, gy + 10, kw - 16, 30);
    c.fillStyle = '#6b7588';
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) c.fillRect(kx + 8 + k * (kw - 16) / 3, gy + 54 + r * 30, (kw - 16) / 3 - 5, 22);
    c.fillStyle = tint; c.fillRect(kx + 8, gy + gh * .62, kw - 16, 12);
    c.fillStyle = '#07090e'; c.fillRect(x0 + 30, h * .8, mw - 60, h * .11);
    c.strokeStyle = '#6b7588'; c.lineWidth = 4; c.strokeRect(x0 + 30, h * .8, mw - 60, h * .11);
  });
}

function scoreBoard(c, w, h, t) {
  c.fillStyle = '#0a0c18'; c.fillRect(0, 0, w, h);
  c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = yellow; c.font = font(34); c.fillText('HIGH SCORES', w / 2, 30);
  const rows = [['AVA', 98400], ['KOJO', 91250], ['MEI', 87900], ['SAM', 80120], ['LINA', 76640]], lead = Math.floor(t / 2) % 5;
  rows.forEach(([name, score], i) => {
    const y = 76 + i * 38;
    if (i === lead) { c.fillStyle = '#ec489933'; c.fillRect(14, y - 17, w - 28, 34); }
    c.fillStyle = [pink, cyan, '#a78bfa', lime, orange][i]; c.font = font(26);
    c.textAlign = 'left'; c.fillText(i + 1 + '  ' + name, 30, y);
    c.textAlign = 'right'; c.fillText(String(score + (i === lead ? Math.floor(t * 10) % 90 : 0)), w - 30, y);
  });
}

function dartFace(c, w, h) {
  c.clearRect(0, 0, w, h);
  const r = w / 2, ring = (radius, tint) => { c.fillStyle = tint; c.beginPath(); c.arc(r, r, radius, 0, 7); c.fill(); };
  ring(r - 2, '#10131b');
  for (const [outer, inner, a, b] of [[.8, .74, pink, cyan], [.74, .5, ink, cream], [.5, .44, pink, cyan], [.44, .1, ink, cream]]) {
    for (let i = 0; i < 20; i++) {
      c.fillStyle = i % 2 ? a : b; c.beginPath();
      c.arc(r, r, r * outer, i * Math.PI / 10, (i + 1) * Math.PI / 10); c.arc(r, r, r * inner, (i + 1) * Math.PI / 10, i * Math.PI / 10, true); c.fill();
    }
  }
  ring(r * .1, cyan); ring(r * .045, pink);
}

// One arcade cabinet, facing +z. Returns the update for its moving game.
function arcade(kit, x, z, kind) {
  const [, tint, second] = games[kind];
  const cab = kit.object(null, [x, 0, z]), { part, rod, object } = kit.in(cab), fine = kit.in(cab).fine;
  part(null, 'bevel', ink, [0, .5, -.03], [.78, 1, .74], null, 'gloss');
  part(null, 'bevel', graphite, [0, 1.03, .2], [.78, .08, .4], [.2, 0, 0]);
  part(null, 'bevel', ink, [0, 1.5, -.19], [.78, .9, .42], null, 'gloss');
  part(null, 'box', '#05060c', [0, 1.5, .1], [.66, .62, .02], [-.2, 0, 0], 'gloss');
  part(null, 'box', tint, [0, 2.03, .02], [.76, .24, .12], null, 'light');
  part(null, 'bevel', ink, [0, 2.19, -.1], [.86, .07, .62], null, 'gloss');
  part(null, 'bevel', ink, [0, 1.89, -.02], [.8, .05, .26], null, 'gloss');
  part(null, 'box', tint, [0, .07, .345], [.7, .03, .02], null, 'light');
  for (const side of [-1, 1]) {
    part(null, 'bevel', tint, [side * .415, .56, 0], [.05, 1.12, .84], null, 'gloss');
    part(null, 'bevel', tint, [side * .415, 1.66, -.1], [.05, 1.12, .62], null, 'gloss');
    part(null, 'box', second, [side * .415, .56, .425], [.024, 1.08, .02], null, 'light');
    part(null, 'box', second, [side * .415, 1.66, .215], [.024, 1.08, .02], null, 'light');
  }
  fine.part(null, 'bevel', '#3a4150', [0, .52, .345], [.26, .34, .02], null, 'hardware');
  for (const side of [-1, 1]) fine.part(null, 'box', '#ff5a4a', [side * .05, .58, .36], [.03, .07, .01], null, 'light');
  fine.rod(null, '#b9bec6', [-.18, 1.05, .2], [-.18, 1.16, .19], .012, 'hardware');
  fine.part(null, 'ball', '#ef4444', [-.18, 1.18, .19], [.036, .036, .036], null, 'gloss');
  [tint, second, '#f8fafc'].forEach((color, i) => fine.part(null, 'drum', color, [.04 + i * .1, 1.075 - (i - 1) * .004, .2 + (i % 2) * .05], [.055, .02, .055], null, 'light'));

  // The game is drawn with flat glowing shapes on the tilted screen: u across, v up.
  const screen = object(null, [0, 1.5, .115]);
  screen.rotation.x = -.2;
  const lit = (shape, color, u, v, w, h, parent = screen, depth = .004) => part(parent, shape, color, [u, v, depth], [w, h, 1], null, 'light');
  const mover = () => object(screen, [0, 0, .008], 0, true);
  lit('plane', '#f8fafc', -.17, .265, .2, .012);
  for (let i = 0; i < 3; i++) lit('disc', second, .16 + i * .045, .265, .022, .022);
  if (kind === 0) {
    const steps = [[-.19, -.15], [-.02, -.06], [.16, .04]];
    for (const [u, v] of steps) lit('plane', tint, u, v, .15, .026);
    lit('plane', '#a78bfa', 0, -.26, .58, .02);
    for (let i = 0; i < 5; i++) lit('disc', '#f8fafc', -.24 + i * .12, .12 + (i * 7 % 3) * .05, .014, .014);
    const hero = mover();
    lit('disc', second, 0, 0, .075, .075, hero);
    return t => {
      const p = t * 1.1 % 3, i = Math.floor(p), f = p - i, [u0, v0] = steps[i], [u1, v1] = steps[(i + 1) % 3];
      hero.position.set(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f + .05 + Math.sin(f * Math.PI) * .11, .008);
    };
  }
  if (kind === 1) {
    for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) if (![7, 12, 13].includes(r * 5 + k)) lit('plane', [tint, second, yellow][r], -.22 + k * .11, .19 - r * .05, .098, .036);
    const paddle = mover(), ball = mover();
    lit('plane', '#f8fafc', 0, 0, .13, .024, paddle);
    lit('disc', '#f8fafc', 0, 0, .04, .04, ball);
    return t => {
      paddle.position.set(Math.sin(t * 1.7) * .2, -.23, .008);
      ball.position.set(Math.sin(t * 1.7 + .5) * .22, -.19 + Math.abs(Math.sin(t * 2.3)) * .22, .008);
    };
  }
  if (kind === 2) {
    lit('disc', pink, 0, .09, .22, .22);
    lit('plane', '#12082b', 0, -.135, .6, .27, screen, .006);
    lit('plane', second, 0, 0, .6, .012, screen, .008);
    for (const side of [-1, 1]) rod(screen, second, [side * .03, 0, .008], [side * .26, -.27, .008], .005, 'light');
    const craft = mover(), blocks = [mover(), mover()];
    part(craft, 'cone', '#f8fafc', [0, 0, 0], [.1, .11, .012], null, 'light');
    blocks.forEach(block => lit('plane', yellow, 0, 0, .05, .035, block));
    return t => {
      craft.position.set(Math.sin(t * 1.3) * .13, -.19, .012);
      blocks.forEach((block, i) => {
        const f = (t * .45 + i * .5) % 1;
        block.position.set((i ? -1 : 1) * (.01 + f * .1), -.02 - f * .2, .01);
        block.scale.setScalar(.3 + f);
      });
    };
  }
  if (kind === 3) {
    lit('disc', second, 0, -.01, .1, .1);
    const orbits = [.12, .21].map((radius, i) => {
      part(screen, 'loop', tint, [0, -.01, .004], [radius, radius, .02], null, 'light');
      const arm = object(screen, [0, -.01, .01], 0, true);
      lit('disc', i ? pink : cyan, radius, 0, .05, .05, arm);
      return arm;
    });
    for (let i = 0; i < 6; i++) lit('disc', '#f8fafc', -.25 + i * .1, (i % 2 ? -1 : 1) * (.2 - (i % 3) * .02), .012, .012);
    return t => orbits.forEach((arm, i) => { arm.rotation.z = t * (i ? -.9 : 1.6); });
  }
  const gems = [tint, second, cyan, yellow];
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) lit((r + k) % 2 ? 'disc' : 'plane', gems[(r * 3 + k * 5) % 4], -.165 + k * .11, .15 - r * .11, .078, .078);
  const cursor = mover();
  for (const [u, v, w, h] of [[0, .052, .116, .012], [0, -.052, .116, .012], [.052, 0, .012, .116], [-.052, 0, .012, .116]]) lit('plane', '#f8fafc', u, v, w, h, cursor);
  return t => cursor.position.set(-.165 + Math.floor(t * 1.3) % 4 * .11, .15 - Math.floor(t * .43) % 4 * .11, .008);
}

// High-back racing-style desk chair, facing +z.
function gamingChair(kit, x, z, yaw, tint) {
  const { part, rod } = kit.in(kit.object(null, [x, 0, z], yaw));
  part(null, 'tube', graphite, [0, .34, 0], [.08, .44, .08], null, 'hardware');
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4;
    rod(null, graphite, [0, .15, 0], [Math.sin(a) * .32, .07, Math.cos(a) * .32], .024, 'hardware');
  }
  part(null, 'soft', ink, [0, .63, .03], [.62, .15, .6], null, 'fabric');
  part(null, 'soft', ink, [0, 1.24, -.27], [.6, 1.14, .13], [-.1, 0, 0], 'fabric');
  part(null, 'bevel', tint, [0, 1.26, -.345], [.16, .86, .03], [-.1, 0, 0], 'fabric');
  part(null, 'soft', tint, [0, 1.7, -.3], [.32, .17, .12], [-.1, 0, 0], 'fabric');
  for (const side of [-1, 1]) {
    part(null, 'soft', tint, [side * .25, 1.24, -.225], [.09, 1, .1], [-.1, 0, 0], 'fabric');
    part(null, 'soft', ink, [side * .31, 1.46, -.2], [.1, .52, .2], [-.1, 0, side * .2], 'fabric');
    part(null, 'bevel', graphite, [side * .37, .9, .02], [.07, .04, .32]);
    rod(null, graphite, [side * .33, .66, -.05], [side * .37, .88, -.02], .018, 'hardware');
  }
}

export default {
  type: 'gaming',
  mood: { ambient: .62, sun: .5, environment: .2, sky: '#b7a2ff', floor: '#3a1b5c', lamp: '#e879f9', glow: 26 },
  tour: room => {
    const door = room.doorway, hw = room.width / 2;
    return [
      { eye: [door, 1.8, -3.5], look: [-1.6, 1.2, .6], text: 'The gaming arena, open to everyone' },
      { eye: [door - 3.3, 1.8, -1.45], look: [-hw + 2.5, 1.3, -4.2], text: 'Five arcade games made in house' },
      { eye: [hw - 3.75, 1.8, -1.3], look: [hw - 1.6, 1.15, 1.7], text: 'Console corner and the pool table' },
      { eye: [hw - 4, 1.8, 2.45], look: [-hw + 1.2, 1.2, -.9], text: 'Gaming PCs, table football and darts' },
    ];
  },
  build(room, kit) {
    const { part, rod } = kit, { high, fine, ceiling } = kit;
    const W = room.width, hw = W / 2, H = room.height, door = room.doorway;
    const moves = [];
    const led = (scope, tint, x, y, z, sx, sy, sz) => scope.part(null, 'box', tint, [x, y, z], [sx, sy, sz], null, 'light');

    // Dark lining on the solid walls, a dark ceiling raft and light lines on walls, ceiling and floor.
    const wall = (x, z, length, alongX) => {
      const size = height => alongX ? [length, height, .04] : [.04, height, length];
      part(null, 'box', lining, [x, .525, z], size(1.05));
      high.part(null, 'box', lining, [x, (1.05 + H) / 2, z], size(H - 1.05));
    };
    wall((door - .9 - hw + .1) / 2, -4.4, door - .9 + hw - .1, true);
    wall((door + .9 + hw - .1) / 2, -4.4, hw - .1 - door - .9, true);
    wall(-hw + .1, 0, 8.8, false);
    wall(hw - .1, 1.1, 2.4, false);
    led(high, pink, (door - .9 - hw) / 2, H - .16, -4.37, door - .9 + hw - .3, .035, .02);
    led(high, cyan, -hw + .13, H - .16, 0, .02, .035, 8.6);
    led(kit, violet, -hw + .13, .09, 3.45, .02, .035, 1.9);
    ceiling.part(null, 'box', '#15122a', [0, H - .03, 0], [W - .2, .05, 8.8], null, 'floor');
    for (const [z, tint] of [[-3.3, pink], [-1.1, cyan], [1.1, pink], [3.3, cyan]]) {
      led(ceiling, tint, 0, H - .065, z, W - 1.6, .02, .05);
      for (const side of [-1, 1]) led(ceiling, tint, side * (hw - .8), H - .065, z + .55, .05, .02, 1.1);
    }
    for (let i = 0; i < 6; i++) ceiling.part(null, 'drum', '#fff1d6', [-hw + 1.6 + (i % 3) * (W - 3.2) / 2, H - .07, i < 3 ? -2.2 : 2.2], [.16, .02, .16], null, 'light');
    const px = -hw + 4.3, pz = .9;                     // pool table
    const floorLine = (tint, x, z, length, alongX) => led(kit, tint, x, .036, z, alongX ? length : .045, .014, alongX ? .045 : length);
    floorLine(pink, door, -3.55, 1.9, false);
    floorLine(pink, (door - hw + 1) / 2, -2.6, door + hw - 1, true);
    floorLine(cyan, 0, 2.62, W - .8, true);
    for (const side of [-1, 1]) {
      floorLine(cyan, px, pz + side * 1.3, 3.5, true);
      floorLine(cyan, px + side * 1.75, pz, 2.6, false);
    }
    for (let i = 0; i < 3; i++) for (const side of [-1, 1]) part(null, 'box', violet, [door + side * .22, .036, -2.3 + i * .32], [.5, .014, .05], [0, side * .7, 0], 'light');

    // Arcade row on the corridor wall, with one drawing for the five marquees.
    const first = -hw + .94, pitch = .88, az = -3.98;
    games.forEach((game, i) => moves.push(arcade(kit, first + i * pitch, az, i)));
    kit.decal(null, { key: 'gaming-marquees', size: [1280, 64], at: [first + pitch * 2, 2.03, az + .085], scale: [pitch * 5, .22],
      draw(c, w, h) {
        c.fillStyle = '#07080f'; c.fillRect(0, 0, w, h);
        games.forEach(([name, tint, second], i) => {
          const x = i * w / 5, shade = c.createLinearGradient(0, 0, 0, h);
          shade.addColorStop(0, tint); shade.addColorStop(1, '#161129');
          c.fillStyle = shade; c.fillRect(x + 16, 2, w / 5 - 32, h - 4);
          c.fillStyle = second; c.fillRect(x + 16, h - 9, w / 5 - 32, 5);
          c.fillStyle = '#fff'; c.font = font(36); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, x + w / 10, h / 2 - 2);
        });
      } });
    kit.block(first + pitch * 2, az, pitch * 5 + .1, .9);
    neon(kit, 'gaming-level-up', 'LEVEL UP', pink, [first + pitch * 2, 2.88, -4.36], 3.3, [0, 0, 0]);

    // Snack and drinks machines between the arcade row and the door.
    const vx = door - 2.25;
    for (const side of [-1, 1]) {
      part(null, 'bevel', '#252a39', [vx + side * .49, 1.03, -3.99], [.95, 2.06, .78], null, 'gloss');
      led(kit, side < 0 ? violet : cyan, vx + side * .49, .05, -3.59, .8, .03, .02);
      fine.part(null, 'bevel', '#b9bec6', [vx + side * .49 + .33, .95, -3.585], [.05, .3, .03], null, 'hardware');
    }
    kit.decal(null, { key: 'gaming-vending', size: [768, 768], draw: vendingFront, at: [vx, 1.07, -3.595], scale: [1.9, 1.92] });
    kit.block(vx, -3.99, 2, .85);
    neon(kit, 'gaming-play', 'PLAY', cyan, [vx, 2.88, -4.36], 1.75, [0, 0, 0]);

    // Cue rack beside the door.
    const rx = Math.min(hw - .42, door + 1.25);
    for (const y of [.5, 1.75]) high.part(null, 'bevel', walnut, [rx, y, -4.34], [.62, .09, .1], null, 'wood');
    for (let i = 0; i < 4; i++) high.rod(null, i % 2 ? '#d7a271' : '#e8c69a', [rx - .21 + i * .14, .2, -4.27], [rx - .21 + i * .14, 2.25, -4.3], .016, 'wood');

    // Four gaming PCs on the side wall. Local +z points into the room.
    const seats = [-1.75, -.55, .65, 1.85], tints = [pink, cyan, violet, lime];
    seats.forEach((z, i) => {
      const desk = kit.in(kit.object(null, [-hw + .12, 0, z], Math.PI / 2)), tint = tints[i];
      desk.part(null, 'bevel', ink, [0, 1.02, .4], [1.14, .06, .74], null, 'gloss');
      desk.part(null, 'box', tint, [0, .985, .775], [1.1, .022, .02], null, 'light');
      for (const side of [-1, 1]) {
        desk.part(null, 'bevel', graphite, [side * .53, .5, .4], [.05, 1, .6], null, 'hardware');
        desk.part(null, 'box', tint, [side * .53, .5, .705], [.02, .9, .02], null, 'light');
      }
      desk.part(null, 'bevel', ink, [0, 1.52, .2], [.99, .58, .045], null, 'gloss');
      desk.part(null, 'box', tint, [0, 1.52, .172], [.8, .4, .01], null, 'light');       // glow on the wall behind the monitor
      desk.rod(null, graphite, [0, 1.05, .17], [0, 1.3, .17], .03, 'hardware');
      desk.part(null, 'drum', graphite, [0, 1.06, .2], [.3, .02, .2], null, 'hardware');
      desk.part(null, 'bevel', '#10131c', [.36, .33, .38], [.24, .52, .5], null, 'gloss');
      for (const y of [.2, .43]) desk.part(null, 'loop', tint, [.36, y, .636], [.075, .075, .03], null, 'light');
      desk.part(null, 'box', '#1c1730', [-.02, 1.053, .56], [.86, .006, .34], null, 'fabric');
      desk.part(null, 'bevel', '#0c0e15', [-.08, 1.07, .56], [.44, .025, .15]);
      desk.fine.part(null, 'box', tint, [-.08, 1.084, .56], [.4, .004, .11], null, 'light');
      desk.fine.part(null, 'ball', '#0c0e15', [.27, 1.075, .58], [.035, .022, .055]);
      desk.fine.part(null, 'drum', [lime, pink, cyan, orange][i], [-.44, 1.12, .3], [.07, .14, .07], null, 'hardware');
      gamingChair(kit, -hw + (i === 2 ? 1.62 : 1.38), z + (i === 2 ? .2 : 0), i === 2 ? -1 : -Math.PI / 2, tint);
    });
    kit.decal(null, { key: 'gaming-monitors', size: [1536, 190], transparent: true, draw: monitorGames, at: [-hw + .347, 1.52, .05], scale: [4.55, .5], rotation: faceRight });
    fine.part(null, 'loop', pink, [-hw + .55, 1.16, .98], [.1, .12, .1], [0, .4, 0]);   // headset left on a desk
    kit.block(-hw + .9, .05, 1.7, 4.9);
    // Trophy shelf and score board above the desks.
    high.part(null, 'bevel', walnut, [-hw + .28, 2.22, .05], [.32, .06, 3.6], null, 'wood');
    led(high, yellow, -hw + .42, 2.185, .05, .02, .02, 3.5);
    for (let i = 0; i < 7; i++) {
      const z = -1.5 + i * .52, tall = .2 + (i * 5 % 3) * .08, tint = [brass, '#d9dde3', brass, '#c98a5b'][i % 4];
      high.part(null, 'bevel', ink, [-hw + .28, 2.29, z], [.16, .08, .16]);
      if (i % 3 === 1) { high.part(null, 'ball', tint, [-hw + .28, 2.33 + tall, z], [.1, .1, .1], null, 'metal'); high.rod(null, tint, [-hw + .28, 2.33, z], [-hw + .28, 2.33 + tall, z], .02, 'metal'); continue; }
      high.part(null, 'taper', tint, [-hw + .28, 2.4 + tall / 2, z], [.17, tall, .17], null, 'metal');
      high.rod(null, tint, [-hw + .28, 2.33, z], [-hw + .28, 2.42, z], .022, 'metal');
      for (const side of [-1, 1]) high.part(null, 'loop', tint, [-hw + .28, 2.42 + tall / 2, z + side * .1], [.05, .06, .04], [0, Math.PI / 2, 0], 'metal');
    }
    high.part(null, 'bevel', ink, [-hw + .15, 2.98, .05], [.06, .94, 1.44], null, 'gloss');
    high.decal(null, { key: 'gaming-scores', size: [384, 256], rate: 1, draw: scoreBoard, at: [-hw + .185, 2.98, .05], scale: [1.36, .86], rotation: faceRight });

    // Pool table with its lamp.
    const pool = kit.in(kit.object(null, [px, 0, pz]));
    pool.part(null, 'plane', 'white', [0, .04, 0], [3.3, 2.1, 1], flat, 'contact');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pool.part(null, 'taper', '#5d3520', [sx * 1.05, .31, sz * .48], [.24, .62, .24], null, 'wood');
    pool.part(null, 'bevel', walnut, [0, .77, 0], [2.6, .3, 1.4], null, 'wood');
    pool.part(null, 'box', '#0f7a66', [0, .935, 0], [2.4, .04, 1.2], null, 'fabric');
    for (const side of [-1, 1]) {
      pool.part(null, 'bevel', '#6b3f24', [0, .955, side * .66], [2.68, .11, .17], null, 'wood');
      pool.part(null, 'bevel', '#6b3f24', [side * 1.26, .955, 0], [.17, .11, 1.16], null, 'wood');
      pool.part(null, 'box', '#12665a', [0, .975, side * .56], [2.24, .045, .05], null, 'fabric');
      pool.part(null, 'box', '#12665a', [side * 1.16, .975, 0], [.05, .045, 1], null, 'fabric');
      for (const u of [-1.16, 0, 1.16]) pool.part(null, 'drum', '#07080c', [u, .958, side * (u ? .55 : .57)], [.13, .012, .13]);
      for (const u of [-.87, -.29, .29, .87]) pool.fine.part(null, 'drum', brass, [u, 1.012, side * .66], [.028, .004, .028], null, 'metal');
    }
    const balls = [yellow, '#2563eb', '#ef4444', violet, orange, '#16a34a', '#7f1d1d', '#0b0b0f', pink];
    balls.forEach((tint, i) => pool.part(null, 'ball', tint, [.35 + (i % 4) * .17 + (i > 4 ? .3 : 0), .997, -.33 + (i * 37 % 9) * .08], [.042, .042, .042], null, 'gloss'));
    pool.part(null, 'ball', '#f8fafc', [-.62, .997, .12], [.042, .042, .042], null, 'gloss');
    pool.fine.part(null, 'box', '#3b82f6', [-1.26, 1.025, .3], [.04, .04, .04]);                 // chalk
    pool.rod(null, '#e8c69a', [-.2, 1.03, -.66], [1.2, 1.03, -.6], .014, 'wood');                // spare cue on the rail
    pool.part(null, 'plane', '#2c2618', [0, 1.02, 0], [3.2, 2, 1], flat, 'glow');
    kit.block(px, pz, 2.75, 1.55);
    ceiling.part(null, 'bevel', brass, [px, 2.5, pz], [1.9, .05, .07], null, 'metal');
    for (const u of [-.65, 0, .65]) {
      if (u) ceiling.rod(null, ink, [px + u, H, pz], [px + u, 2.5, pz], .012);
      ceiling.part(null, 'dome', '#12665a', [px + u, 2.2, pz], [.27, .24, .27], null, 'gloss');
      ceiling.rod(null, brass, [px + u, 2.5, pz], [px + u, 2.42, pz], .02, 'metal');
      ceiling.part(null, 'ball', '#fff0cc', [px + u, 2.22, pz], [.1, .07, .1], null, 'light');
    }

    // Console corner: big screen on the shaft wall, sofa, low table.
    const sx = hw - 2.75, sz = 1.1;
    rug(kit, hw - 1.75, sz, 3.3, 3, '#3a2a6b', pink);
    sofa(kit, sx, sz, Math.PI / 2, 2.4, '#3b3168', pink);
    kit.block(sx, sz, 1, 2.5);
    high.part(null, 'bevel', ink, [hw - .15, 1.78, sz], [.07, 1.26, 2.24], null, 'gloss');
    high.decal(null, { key: 'gaming-console', size: [512, 256], rate: 3, draw: raceGame, at: [hw - .19, 1.78, sz], scale: [2.14, 1.16], rotation: faceLeft });
    high.part(null, 'plane', violet, [hw - .13, 1.78, sz], [3.4, 2.3, 1], faceLeft, 'glow');
    part(null, 'bevel', walnut, [hw - .36, .34, sz], [.46, .5, 2.1], null, 'wood');
    led(kit, pink, hw - .59, .1, sz, .02, .03, 2);
    part(null, 'bevel', '#f1f5f9', [hw - .36, .63, sz + .6], [.3, .07, .42], null, 'gloss');
    part(null, 'bevel', ink, [hw - .36, .64, sz - .55], [.34, .09, .46], null, 'gloss');
    fine.part(null, 'box', cyan, [hw - .53, .64, sz - .55], [.01, .015, .3], null, 'light');
    for (const side of [-1, 1]) part(null, 'bevel', graphite, [hw - .3, .98, sz + side * .95], [.2, .76, .16], null, 'fabric');   // speakers
    kit.block(hw - .36, sz, .5, 2.2);
    part(null, 'bevel', walnut, [hw - 1.6, .36, sz], [.62, .08, 1.3], null, 'wood');
    for (const side of [-1, 1]) part(null, 'bevel', graphite, [hw - 1.6, .17, sz + side * .5], [.5, .32, .06], null, 'hardware');
    kit.block(hw - 1.6, sz, .65, 1.35);
    part(null, 'dome', '#f1f5f9', [hw - 1.6, .4, sz + .38], [.15, .1, .15], [Math.PI, 0, 0], 'gloss');    // snack bowl
    for (let i = 0; i < 5; i++) fine.part(null, 'ball', [orange, yellow][i % 2], [hw - 1.6 + Math.sin(i * 2.2) * .07, .47, sz + .38 + Math.cos(i * 2.2) * .07], [.04, .03, .04]);
    fine.part(null, 'bevel', '#e2e8f0', [hw - 1.62, .42, sz - .1], [.14, .04, .2], [0, .4, 0]);           // spare controller
    for (const [dz, tint] of [[-.42, lime], [-.3, pink]]) fine.part(null, 'drum', tint, [hw - 1.5, .47, sz + dz], [.07, .14, .07], null, 'hardware');
    mug(kit.fine, hw - 1.72, .4, sz - .44, violet);

    // Table football, long side toward the glass.
    const fx = hw - 2.8, fz = 3.45, foot = kit.in(kit.object(null, [fx, 0, fz]));
    foot.part(null, 'plane', 'white', [0, .04, 0], [1.5, 2, 1], flat, 'contact');
    for (const sx2 of [-1, 1]) for (const sz2 of [-1, 1]) foot.part(null, 'bevel', graphite, [sx2 * .36, .4, sz2 * .62], [.09, .8, .09], null, 'hardware');
    foot.part(null, 'bevel', walnut, [0, .93, 0], [.9, .34, 1.5], null, 'wood');
    foot.part(null, 'box', '#2f9e6b', [0, 1.105, 0], [.76, .012, 1.36], null, 'solid');
    foot.part(null, 'box', '#f8fafc', [0, 1.112, 0], [.76, .004, .02]);
    foot.part(null, 'ring', '#f8fafc', [0, 1.112, 0], [.14, .14, .05], flat);
    for (let i = 0; i < 8; i++) {
      const z = -.56 + i * .16, team = [0, 1, 0, 1, 0, 1, 0, 1][i] ? pink : cyan, reach = (i % 3 - 1) * .05;
      foot.rod(null, '#c8ced6', [-.62 + reach, 1.2, z], [.62 + reach, 1.2, z], .012, 'metal');
      foot.part(null, 'tube', team === pink ? ink : '#f8fafc', [(i % 2 ? .66 : -.66) + reach, 1.2, z], [.06, .14, .06], [0, 0, Math.PI / 2]);
      for (let k = 0; k < (i % 4 === 0 || i % 4 === 3 ? 2 : 3); k++) foot.fine.part(null, 'bevel', team, [(k - (i % 4 === 0 || i % 4 === 3 ? .5 : 1)) * .22 + reach, 1.17, z], [.05, .13, .035]);
    }
    for (const side of [-1, 1]) foot.fine.part(null, 'box', side < 0 ? cyan : pink, [0, 1.13, side * .7], [.3, .04, .03], null, 'light');
    kit.block(fx, fz, 1, 1.55);

    // Air hockey.
    const hx = -hw + 4.1, hz = 3.45, hockey = kit.in(kit.object(null, [hx, 0, hz]));
    hockey.part(null, 'plane', 'white', [0, .04, 0], [2.5, 1.6, 1], flat, 'contact');
    hockey.part(null, 'bevel', '#262b3a', [0, .5, 0], [1.7, .5, .8], null, 'gloss');
    hockey.part(null, 'bevel', ink, [0, .14, 0], [1.3, .28, .5], null, 'gloss');
    hockey.part(null, 'bevel', violet, [0, .84, 0], [2.04, .2, 1.1], null, 'gloss');
    hockey.part(null, 'box', '#eef6ff', [0, .945, 0], [1.86, .012, .92], null, 'gloss');
    hockey.part(null, 'box', pink, [0, .953, 0], [.02, .004, .92], null, 'light');
    hockey.part(null, 'ring', cyan, [0, .953, 0], [.2, .2, .05], flat, 'light');
    for (const side of [-1, 1]) {
      hockey.part(null, 'bevel', '#a78bfa', [0, .97, side * .5], [2.04, .07, .1], null, 'gloss');
      hockey.part(null, 'bevel', '#a78bfa', [side * .97, .97, 0], [.1, .07, .9], null, 'gloss');
      hockey.part(null, 'box', ink, [side * .925, .975, 0], [.02, .05, .32]);
      hockey.part(null, 'drum', side < 0 ? cyan : pink, [side * .6, .975, side * .12], [.13, .04, .13], null, 'gloss');
      hockey.part(null, 'tube', side < 0 ? cyan : pink, [side * .6, 1.02, side * .12], [.05, .07, .05], null, 'gloss');
      hockey.part(null, 'box', side < 0 ? cyan : pink, [0, .76, side * .555], [1.8, .025, .01], null, 'light');
    }
    hockey.part(null, 'drum', yellow, [.2, .958, -.2], [.085, .014, .085], null, 'light');
    kit.block(hx, hz, 2.1, 1.15);

    // Dartboard on the side wall with a lit throw line.
    high.part(null, 'bevel', walnut, [-hw + .16, 1.78, 3.45], [.06, 1.1, 1.1], null, 'wood');
    high.part(null, 'drum', ink, [-hw + .21, 1.78, 3.45], [.76, .05, .76], [0, 0, Math.PI / 2]);
    high.decal(null, { key: 'gaming-darts', size: [256, 256], transparent: true, draw: dartFace, at: [-hw + .24, 1.78, 3.45], scale: [.74, .74], rotation: faceRight });
    for (const [dy, dz] of [[.06, .04], [-.13, .11], [.17, -.16]]) fine.rod(null, [pink, cyan, yellow][Math.round(Math.abs(dz) * 20) % 3], [-hw + .24, 1.78 + dy, 3.45 + dz], [-hw + .42, 1.8 + dy, 3.45 + dz], .009, 'light');
    floorLine(pink, -hw + 2.55, 3.45, .9, false);
    plant(kit, -hw + .5, 4.05, 1.1, 2);
    plant(kit, hw - .5, 4.05, 1, 3);

    // Light frame around the door, and bean bags by the lobby glass.
    for (const side of [-1, 1]) led(high, pink, door + side * .93, 1.32, -4.37, .035, 2.64, .02);
    led(high, pink, door, 2.66, -4.37, 1.9, .035, .02);
    [[hw - .85, -1.35, pink], [hw - 1.05, -2.45, cyan]].forEach(([x, z, tint], i) => {
      part(null, 'plane', 'white', [x, .04, z], [1.3, 1.3, 1], flat, 'contact');
      part(null, 'ball', tint, [x, .26, z], [.5, .3, .5], null, 'fabric');
      part(null, 'ball', tint, [x + .16, .5, z - .1 + i * .2], [.36, .3, .4], [0, 0, -.3], 'fabric');
    });
    part(null, 'drum', ink, [hw - 1.75, .2, -1.85], [.42, .4, .42], null, 'gloss');
    led(kit, violet, hw - 1.75, .41, -1.85, .3, .012, .3);
    fine.part(null, 'bevel', '#e2e8f0', [hw - .95, .6, -1.3], [.3, .03, .14], [.2, .5, 0]);          // handheld left on a bean bag
    fine.part(null, 'box', cyan, [hw - .95, .617, -1.3], [.16, .004, .1], [.2, .5, 0], 'light');
    for (const [x, z, tint] of [[-hw + 2.05, -1.2, orange], [-hw + 2.1, 1.35, '#334155']]) {           // backpacks beside the desks
      part(null, 'soft', tint, [x, .25, z], [.34, .5, .26], [0, .4, 0], 'fabric');
      fine.part(null, 'soft', ink, [x + .1, .22, z + .1], [.24, .22, .1], [0, .4, 0], 'fabric');
    }
    kit.block(hw - .95, -1.9, 1.3, 1.9);

    // Players.
    kit.person({ at: [first + pitch, 0, az + .98], yaw: Math.PI, pose: 'play', seed: 'arcade-1', top: '#7c5cff' });
    kit.person({ at: [first + pitch * 3, 0, az + .98], yaw: Math.PI, pose: 'play', seed: 'arcade-2', top: '#f59e0b' });
    kit.person({ at: [-hw + 1.38, 0, seats[0]], yaw: -Math.PI / 2, pose: 'sit-type', seat: .7, seed: 'pc-1', top: '#0ea5e9' });
    kit.person({ at: [-hw + 1.38, 0, seats[3]], yaw: -Math.PI / 2, pose: 'sit-type', seat: .7, seed: 'pc-2', top: '#f43f5e' });
    kit.person({ at: [sx + .12, 0, sz - .55], yaw: Math.PI / 2, pose: 'sit-game', seat: .63, seed: 'console-1', top: '#22c55e' });
    kit.person({ at: [sx + .12, 0, sz + .55], yaw: Math.PI / 2, pose: 'sit-game', seat: .63, seed: 'console-2', top: '#e879f9' });
    kit.person({ at: [px - .3, 0, pz + 1.02], yaw: Math.PI, pose: 'cue', seed: 'pool-1', top: '#f8fafc' });
    kit.person({ at: [px - 1.75, 0, pz - .55], yaw: 1.1, pose: 'stand', seed: 'pool-2', top: '#fb7185' });
    rod(null, '#e8c69a', [px - 1.48, .03, pz - .3], [px - 1.44, 1.95, pz - .34], .014, 'wood');
    kit.person({ at: [fx - .82, 0, fz - .1], yaw: Math.PI / 2, pose: 'play', seed: 'foosball-1', top: '#38bdf8' });
    kit.person({ at: [fx + .82, 0, fz + .1], yaw: -Math.PI / 2, pose: 'play', seed: 'foosball-2', top: '#facc15' });

    kit.animate(time => { for (const move of moves) move(time); });
  },
};
