import { armchair, bookcase, laptop, linearLamp, mug, palette, pendant, plant, roundTable, rug, sofa, stool, table, wallScreen } from '../props.js';

// Department rooms. One module builds them all; the theme comes from the room name.
// The desks and the agents are placed by world.js. A room adds a theme wall in front of the
// corridor glass and a themed zone between that wall and the desks.
const { cream, graphite, ink, walnut, brass, steel, violet, cyan, pink, oak, leaves } = palette;
const stone = '#e8e2d6', paper = '#f6f1e6', green = '#2f9e6b', carton = '#c9a676';
const face = '"Avenir Next", "Helvetica Neue", Arial, sans-serif';
const flat = [-Math.PI / 2, 0, 0], lying = [0, 0, Math.PI / 2], facing = [Math.PI / 2, 0, 0];

// Where the theme zone lies: away from the door, between the corridor wall and the first row of desks.
export function layout(room, seats) {
  const far = room.doorway > 0 ? -1 : 1, edge = .85 - Math.abs(room.doorway), wall = room.width / 2 - .05;
  const first = seats?.length ? Math.min(...seats.map(seat => seat[1])) : room.rows === 3 ? -1.95 : room.rows === 2 ? .15 : 1.35;
  return { far, centre: far * (edge + wall) / 2, half: (wall - edge) / 2, first, end: first - 1.15 };
}

// Themes are drawn for a door on the left. A room with its door on the right gets the mirror image:
// positions and turns of the top-level pieces flip, while text and the insides of groups stay readable.
export function mirrored(scope, far) {
  if (far > 0) return scope;
  const flip = at => [-at[0], at[1], at[2]], turn = r => r && !r.isQuaternion ? [r[0], -r[1], -r[2]] : r;
  return {
    ...scope,
    part: (parent, shape, tint, at, size, rotation, mode) => parent ? scope.part(parent, shape, tint, at, size, rotation, mode)
      : scope.part(null, shape, tint, flip(at), size, turn(rotation), mode),
    rod: (parent, tint, from, to, radius, mode) => parent ? scope.rod(parent, tint, from, to, radius, mode) : scope.rod(null, tint, flip(from), flip(to), radius, mode),
    object: (parent, at = [0, 0, 0], yaw = 0, moving = false) => parent ? scope.object(parent, at, yaw, moving) : scope.object(null, flip(at), -yaw, moving),
    decal: (parent, options) => scope.decal(parent, parent ? options : { ...options, at: flip(options.at), rotation: turn(options.rotation) }),
    person: options => scope.person({ ...options, at: flip(options.at), yaw: -(options.yaw ?? 0) }),
    block: (x, z, width, depth) => scope.block(-x, z, width, depth),
    get high() { return mirrored(scope.high, far); },
    get ceiling() { return mirrored(scope.ceiling, far); },
    get fine() { return mirrored(scope.fine, far); },
  };
}

// Canvas helpers for signs, boards and screens.
export function write(ctx, text, x, y, size, tint = ink, align = 'left', weight = 700, spacing = 0, limit) {
  ctx.font = `${weight} ${size}px ${face}`;
  ctx.letterSpacing = spacing + 'px';
  Object.assign(ctx, { fillStyle: tint, textAlign: align, textBaseline: 'middle' });
  ctx.fillText(text, x, y, limit);
}
export function fill(ctx, tint, x, y, w, h, radius = 0) {
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}
export function stroke(ctx, tint, width, points, closed = false) {
  Object.assign(ctx, { strokeStyle: tint, lineWidth: width, lineCap: 'round', lineJoin: 'round' });
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  if (closed) ctx.closePath();
  ctx.stroke();
}
export function blend(ctx, x0, y0, x1, y1, ...tints) {
  const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
  tints.forEach((tint, i) => gradient.addColorStop(i / (tints.length - 1), tint));
  return gradient;
}
function arrow(ctx, tint, width, [x0, y0], [x1, y1]) {
  const a = Math.atan2(y1 - y0, x1 - x0), s = width * 3.4;
  stroke(ctx, tint, width, [[x0, y0], [x1, y1]]);
  stroke(ctx, tint, width, [[x1 - Math.cos(a - .5) * s, y1 - Math.sin(a - .5) * s], [x1, y1], [x1 - Math.cos(a + .5) * s, y1 - Math.sin(a + .5) * s]]);
}
const tick = (ctx, x, y, size, tint = green) => stroke(ctx, tint, size * .22, [[x - size * .4, y], [x - size * .1, y + size * .3], [x + size * .45, y - size * .35]]);
const sample = (ctx, x, y, size, tint = '#8d93a0') => write(ctx, 'SAMPLE', x, y, size, tint, 'right', 700, size * .12);
export const signText = (name, tint) => (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  write(ctx, name.toUpperCase(), w / 2 + h * .08, h * .54, h * .6, tint, 'center', 700, h * .16, w * .96);
};
function checklist(ctx, w, h, title, lines, tint, done) {
  fill(ctx, paper, 0, 0, w, h);
  fill(ctx, tint, 0, 0, w, h * .13);
  write(ctx, title, w * .07, h * .068, h * .05, 'white', 'left', 700, 1);
  lines.forEach((line, i) => {
    const y = h * (.23 + i * .115), box = h * .058;
    stroke(ctx, '#8a8f98', 3, [[w * .08, y - box / 2], [w * .08 + box, y - box / 2], [w * .08 + box, y + box / 2], [w * .08, y + box / 2]], true);
    if (i < done) tick(ctx, w * .08 + box / 2, y, box);
    write(ctx, line, w * .22, y, h * .044, '#2b323c', 'left', 500);
  });
  sample(ctx, w * .93, h * .95, h * .034);
}

const drawings = {
  planning(ctx, w, h) {
    fill(ctx, paper, 0, 0, w, h);
    const notes = ['#f3c969', '#8fd0c1', '#f0a0b8', '#b9a3e6', '#9fc7ee'];
    ['BRIEF', 'PLAN', 'BUILD', 'CHECK', 'HAND OVER'].forEach((name, c) => {
      const x = w * (.03 + c * .194);
      fill(ctx, c % 2 ? '#e9e1d2' : '#eee7da', x, h * .04, w * .18, h * .92, 14);
      write(ctx, name, x + w * .09, h * .115, h * .056, '#3a3f4a', 'center', 700, 2);
      for (let r = 0; r < [3, 5, 4, 3, 4][c]; r++) {
        const y = h * (.2 + r * .155);
        fill(ctx, notes[(c + r * 2) % 5], x + w * .018, y, w * .144, h * .125, 8);
        fill(ctx, 'rgba(40,48,54,.62)', x + w * .032, y + h * .03, w * (.07 + (r + c) % 3 * .018), h * .016, 4);
        fill(ctx, 'rgba(40,48,54,.28)', x + w * .032, y + h * .064, w * .11, h * .011, 4);
        fill(ctx, 'rgba(40,48,54,.28)', x + w * .032, y + h * .088, w * .08, h * .011, 4);
      }
    });
  },
  cities(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    ['DHAKA', 'LONDON', 'NEW YORK'].forEach((city, i) => write(ctx, city, w * (1 / 6 + i / 3), h / 2, h * .6, '#4a4038', 'center', 700, 2));
  },
  glass(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    ['Scope', 'Team', 'Dates'].forEach((name, i) => {
      const x = w * (.06 + i * .32), y = h * (.24 + (i % 2) * .1);
      stroke(ctx, 'white', 6, [[x, y], [x + w * .24, y], [x + w * .24, y + h * .2], [x, y + h * .2]], true);
      write(ctx, name, x + w * .12, y + h * .1, h * .09, 'white', 'center', 600);
      if (i) arrow(ctx, '#8fe9f5', 6, [x - w * .07, y + h * .1 - (i % 2 ? .1 : -.1) * h], [x - w * .012, y + h * .1]);
    });
    stroke(ctx, '#ff9fcd', 6, Array.from({ length: 24 }, (_, k) => [w * (.5 + Math.cos(k * .28) * .2), h * (.76 + Math.sin(k * .28) * .12)]));
    write(ctx, 'Go live', w * .5, h * .76, h * .095, '#ffd1e6', 'center', 600);
  },
  architecture(ctx, w, h) {
    fill(ctx, '#fbfbf7', 0, 0, w, h);
    write(ctx, 'Architecture', w * .05, h * .1, h * .08, '#2c4f9e', 'left', 600);
    stroke(ctx, '#2c4f9e', 4, [[w * .05, h * .16], [w * .33, h * .16]]);
    const boxes = [['Web app', .06, .34, '#0b93ad'], ['Mobile app', .06, .66, '#0b93ad'], ['API', .4, .5, violet], ['Jobs', .73, .22, '#d43f86'], ['Data', .73, .5, green], ['Files', .73, .78, '#c7772e']];
    for (const [name, x, y, tint] of boxes) {
      stroke(ctx, tint, 6, [[x * w, (y - .09) * h], [(x + .21) * w, (y - .09) * h], [(x + .21) * w, (y + .09) * h], [x * w, (y + .09) * h]], true);
      write(ctx, name, (x + .105) * w, y * h, h * .062, '#2b323c', 'center', 600);
    }
    for (const [from, to] of [[[.28, .34], [.39, .46]], [[.28, .66], [.39, .54]], [[.62, .46], [.72, .24]], [[.62, .5], [.72, .5]], [[.62, .54], [.72, .76]]]) {
      arrow(ctx, '#3a3f4a', 5, [from[0] * w, from[1] * h], [to[0] * w, to[1] * h]);
    }
    fill(ctx, '#f6dc7a', w * .43, h * .74, w * .12, h * .17);
    write(ctx, 'cache?', w * .49, h * .825, h * .05, '#5a4a12', 'center', 600);
    fill(ctx, '#f7b0c6', w * .44, h * .1, w * .12, h * .17);
    write(ctx, 'v3', w * .5, h * .185, h * .06, '#6a1f3c', 'center', 600);
  },
  shield(ctx, w, h, accent) {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * .5;
    const outline = k => {
      const u = h * k;
      ctx.beginPath();
      ctx.moveTo(cx, cy - .4 * u);
      ctx.lineTo(cx + .31 * u, cy - .28 * u);
      ctx.lineTo(cx + .31 * u, cy);
      ctx.quadraticCurveTo(cx + .29 * u, cy + .3 * u, cx, cy + .42 * u);
      ctx.quadraticCurveTo(cx - .29 * u, cy + .3 * u, cx - .31 * u, cy);
      ctx.lineTo(cx - .31 * u, cy - .28 * u);
      ctx.closePath();
    };
    outline(.84);
    ctx.fillStyle = blend(ctx, 0, 0, w, h, accent, violet);
    ctx.fill();
    outline(.7);
    Object.assign(ctx, { strokeStyle: 'rgba(255,255,255,.6)', lineWidth: 6 });
    ctx.stroke();
    tick(ctx, cx, cy - h * .02, h * .26, 'white');
  },
  mood(ctx, w, h) {
    fill(ctx, '#e7dfd0', 0, 0, w, h);
    const pin = (x, y, pw, ph, turn, paint) => {
      const a = pw * w, b = ph * h;
      ctx.save();
      ctx.translate(x * w, y * h);
      ctx.rotate(turn);
      Object.assign(ctx, { shadowColor: 'rgba(0,0,0,.28)', shadowBlur: 14, shadowOffsetY: 5 });
      fill(ctx, 'white', -a / 2 - 9, -b / 2 - 9, a + 18, b + 18);
      ctx.shadowColor = 'transparent';
      paint(-a / 2, -b / 2, a, b);
      ctx.restore();
    };
    pin(.17, .31, .26, .44, -.04, (x, y, a, b) => {
      fill(ctx, blend(ctx, 0, y, 0, y + b, '#ffb48a', pink, violet), x, y, a, b);
      fill(ctx, '#ffe9c4', x + a * .32, y + b * .44, a * .36, a * .36, a);
    });
    pin(.47, .25, .22, .34, .03, (x, y, a, b) => {
      fill(ctx, '#f4efe6', x, y, a, b);
      write(ctx, 'Aa', x + a / 2, y + b * .44, b * .6, graphite, 'center', 700);
      write(ctx, 'Display type', x + a / 2, y + b * .86, b * .1, '#7a7f89', 'center', 500);
    });
    pin(.78, .3, .3, .42, .025, (x, y, a, b) => {
      fill(ctx, blend(ctx, x, 0, x + a, 0, cyan, '#7fd9c8'), x, y, a, b);
      for (let i = 0; i < 6; i++) stroke(ctx, 'rgba(255,255,255,.7)', 5, Array.from({ length: 12 }, (_, k) => [x + k * a / 11, y + b * (.18 + i * .13) + Math.sin(k * 1.1 + i) * b * .04]));
    });
    pin(.15, .8, .22, .24, .05, (x, y, a, b) => {
      fill(ctx, '#2c3340', x, y, a, b);
      for (let i = 0; i < 5; i++) fill(ctx, [violet, cyan, pink, '#ffd27a', cream][i], x + a * (.07 + i * .18), y + b * .28, a * .14, b * .44, a);
    });
    pin(.44, .74, .24, .36, -.03, (x, y, a, b) => {
      fill(ctx, '#fbe3ea', x, y, a, b);
      for (let i = 0; i < 7; i++) fill(ctx, i % 2 ? pink : '#f5a3c5', x + a * i / 7, y, a / 14, b);
    });
    pin(.76, .78, .32, .28, -.02, (x, y, a, b) => {
      fill(ctx, blend(ctx, 0, y, 0, y + b, '#cfe8f2', '#ffe2ae'), x, y, a, b);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#7c6a9b', '#5d8b83', '#355842'][i];
        ctx.beginPath();
        ctx.moveTo(x, y + b);
        for (let k = 0; k <= 10; k++) ctx.lineTo(x + a * k / 10, y + b * (.5 + i * .16 - Math.sin(k * .9 + i * 2) * .1));
        ctx.lineTo(x + a, y + b);
        ctx.fill();
      }
    });
  },
  canvas(ctx, w, h) {
    fill(ctx, '#20242c', 0, 0, w, h);
    fill(ctx, blend(ctx, 0, 0, 0, h, '#ffd9a0', '#f58fb0', violet), w * .13, h * .07, w * .83, h * .86, 8);
    fill(ctx, '#fff1cf', w * .55, h * .2, h * .3, h * .3, h);
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = ['rgba(60,30,120,.75)', '#2a1a5e'][i];
      ctx.beginPath();
      ctx.moveTo(w * .13, h * .93);
      for (let k = 0; k <= 12; k++) ctx.lineTo(w * (.13 + .83 * k / 12), h * (.62 + i * .13 - Math.abs(Math.sin(k * .7 + i * 1.3)) * .16));
      ctx.lineTo(w * .96, h * .93);
      ctx.fill();
    }
    stroke(ctx, '#8fe9f5', 6, Array.from({ length: 14 }, (_, k) => [w * (.2 + k * .035), h * (.3 + Math.sin(k * .8) * .07)]));
    for (let i = 0; i < 6; i++) fill(ctx, i === 1 ? pink : '#59606c', w * .04, h * (.1 + i * .14), w * .05, w * .05, 8);
  },
  calendar(ctx, w, h) {
    fill(ctx, paper, 0, 0, w, h);
    write(ctx, 'CAMPAIGN CALENDAR', w * .04, h * .09, h * .07, '#2b323c', 'left', 700, 2);
    sample(ctx, w * .96, h * .09, h * .05);
    for (let c = 0; c < 8; c++) {
      const x = w * (.2 + c * .096);
      fill(ctx, c % 2 ? '#e9e1d2' : '#eee7da', x, h * .17, w * .09, h * .79, 8);
      write(ctx, 'W' + (c + 1), x + w * .045, h * .225, h * .044, '#7a7f89', 'center', 600);
    }
    const tints = ['#5fae9a', pink, '#f0b35a', violet, cyan];
    ['Blog', 'Social', 'Email', 'Video', 'Launch'].forEach((name, r) => {
      const y = h * (.35 + r * .13), from = (r * 3) % 4, length = 3 + (r * 2) % 3;
      const bar = (start, count, tint) => fill(ctx, tint, w * (.2 + start * .096) + 6, y - h * .04, w * .096 * count - 18, h * .08, h * .04);
      write(ctx, name, w * .04, y, h * .054, '#3a3f4a', 'left', 600);
      bar(from, length, tints[r]);
      if (r % 2 === 0 && from + length < 8) bar(from + length, 8 - from - length, tints[(r + 2) % 5]);
    });
  },
  chart(ctx, w, h) {
    fill(ctx, blend(ctx, 0, 0, 0, h, '#131a40', '#0b1024'), 0, 0, w, h);
    write(ctx, 'Audience reach', w * .06, h * .14, h * .09, '#e8ecff', 'left', 600);
    fill(ctx, pink, w * .68, h * .07, w * .26, h * .14, h * .07);
    write(ctx, 'SAMPLE', w * .815, h * .145, h * .075, 'white', 'center', 700, 2);
    const points = [];
    for (let i = 0; i < 8; i++) {
      const tall = h * (.16 + i * .05 + (i % 3) * .035), x = w * (.08 + i * .112);
      fill(ctx, blend(ctx, 0, h * .9 - tall, 0, h * .9, cyan, violet), x, h * .9 - tall, w * .07, tall, 6);
      points.push([x + w * .035, h * .84 - tall]);
    }
    stroke(ctx, '#ffd27a', 5, points);
    fill(ctx, 'rgba(255,255,255,.2)', w * .06, h * .9, w * .88, 3);
  },
  audience(ctx, w, h) {
    fill(ctx, '#0e1533', 0, 0, w, h);
    const lands = [[.2, .4, .13, .2], [.27, .72, .07, .17], [.5, .36, .1, .14], [.53, .64, .08, .18], [.72, .42, .16, .2], [.84, .76, .07, .08]];
    for (let x = .04; x < .97; x += .022) for (let y = .22; y < .95; y += .036) {
      const land = lands.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 + Math.sin(x * 40 + y * 31) * .25);
      fill(ctx, land ? '#6f88d8' : 'rgba(255,255,255,.07)', x * w, y * h, w * .01, w * .01, w * .005);
    }
    [[.21, .38, pink], [.51, .35, cyan], [.74, .44, pink], [.55, .66, '#ffd27a'], [.83, .75, cyan]].forEach(([x, y, tint], i) => {
      const halo = 40 + i * 7;
      ctx.globalAlpha = .3;
      fill(ctx, tint, x * w - halo / 2, y * h - halo / 2, halo, halo, halo);
      ctx.globalAlpha = 1;
      fill(ctx, tint, x * w - 8, y * h - 8, 16, 16, 8);
    });
    write(ctx, 'AUDIENCE MAP', w * .05, h * .11, h * .08, '#e8ecff', 'left', 700, 2);
    sample(ctx, w * .95, h * .11, h * .06, '#9aa5d8');
  },
  onAir(ctx, w, h) {
    fill(ctx, '#e8336a', 0, 0, w, h);
    write(ctx, 'ON AIR', w / 2 + 4, h * .54, h * .6, 'white', 'center', 700, 8);
  },
  listing(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    write(ctx, 'STORE LISTINGS', 4, h / 2, h * .66, '#3a3f4a', 'left', 700, 3);
    sample(ctx, w - 4, h / 2, h * .5);
  },
  countdown(ctx, w, h, time) {
    fill(ctx, '#0d1330', 0, 0, w, h);
    write(ctx, 'NEXT LAUNCH', w * .07, h * .17, h * .1, '#aeb8e6', 'left', 700, 3);
    sample(ctx, w * .93, h * .17, h * .075, '#ffd27a');
    const left = 899 - Math.floor(time) % 900, two = value => String(value).padStart(2, '0');
    write(ctx, 'T-00:' + two(Math.floor(left / 60)) + ':' + two(left % 60), w / 2, h * .52, h * .3, 'white', 'center', 700, 2);
    fill(ctx, 'rgba(255,255,255,.16)', w * .07, h * .8, w * .86, h * .05, h * .025);
    fill(ctx, blend(ctx, 0, 0, w, 0, cyan, pink), w * .07, h * .8, w * .86 * (1 - left / 900) + h * .05, h * .05, h * .025);
  },
  recipes(ctx, w, h) {
    fill(ctx, paper, 0, 0, w, h);
    write(ctx, 'SKILL RECIPES', w * .05, h * .1, h * .085, '#3d4a3a', 'left', 700, 3);
    ['Review a brief', 'Plan the tests', 'Ship a release'].forEach((name, i) => {
      const x = w * (.05 + i * .31);
      fill(ctx, 'white', x, h * .2, w * .28, h * .72, 10);
      fill(ctx, ['#a9b797', '#d4ae62', '#8bc1b2'][i], x, h * .2, w * .28, h * .13, 10);
      write(ctx, name, x + w * .02, h * .267, h * .052, '#26301f', 'left', 700);
      for (let step = 0; step < 4; step++) {
        const y = h * (.44 + step * .12);
        fill(ctx, '#3d4a3a', x + w * .02, y - h * .032, h * .064, h * .064, h * .032);
        write(ctx, String(step + 1), x + w * .02 + h * .032, y + 1, h * .042, 'white', 'center');
        fill(ctx, '#b9bdb2', x + w * .085, y - h * .009, w * (.16 - (step + i) % 3 * .03), h * .018, 4);
      }
    });
  },
};

// Low walnut cabinet against the theme wall.
function credenza(s, x, width, height = .82) {
  const { part, fine, wz } = s, z = wz + .3, doors = Math.round(width / .62);
  part(null, 'bevel', walnut, [x, height / 2 + .05, z], [width, height - .1, .52], null, 'wood');
  part(null, 'box', graphite, [x, .05, z], [width - .14, .1, .44], null, 'hardware');
  part(null, 'bevel', '#e3ddd0', [x, height + .02, z], [width + .05, .04, .57], null, 'stone');
  for (let i = 0; i < doors; i++) {
    const dx = x + (i - (doors - 1) / 2) * width / doors;
    if (i) fine(null, 'box', '#6f4127', [dx - width / doors / 2, height / 2 + .05, z + .262], [.008, height - .18, .004]);
    fine(null, 'tube', brass, [dx, height - .14, z + .275], [.014, .14, .014], lying, 'hardware');
  }
  s.zone.block(x, z, width, .57);
  return height + .04;
}

// Workbench with a lower shelf, used by the rooms that test and build.
function bench(s, x, z, width, top) {
  table(s.zone, x, z, 0, width, .88, 1.02, top);
  s.part(null, 'bevel', oak[4], [x, .34, z], [width - .8, .05, .6], null, 'wood');
  s.zone.block(x, z, width, .88);
  return 1.066;
}

const themes = {
  direction: {
    glow: violet, look: [.9, -.85, .85, 1.7],
    text: ['Direction: every brief is planned here', 'Three leads at one row of desks', 'Cards and routes on the planning wall'],
    build(s) {
      const { zone, part, high, fine, wz, room, accent } = s, fineRod = zone.fine.rod;
      rug(zone, -.5, -1.75, 4.2, 2.5, '#b58863', '#6f4e40');
      // Planning wall: paper cards under a real cord that marks the route of one project.
      s.picture('planning', .85, 1.82, 3.2, 1.45, [1024, 464], drawings.planning, { rim: walnut, finish: 'wood' });
      const pins = [0, 2, 1, 0, 2].map((r, c) => [.85 + (c * .194 - .38) * 3.2, 1.82 + (.2375 - r * .155) * 1.45, wz + .062]);
      pins.forEach((at, i) => {
        fine(null, 'ball', brass, at, [.026, .026, .016], null, 'hardware');
        if (i) fineRod(null, violet, pins[i - 1], at, .007);
      });
      high(null, 'bevel', walnut, [.85, 1.03, wz + .06], [3.2, .035, .11], null, 'wood');
      for (let i = 0; i < 4; i++) fine(null, 'tube', [violet, cyan, pink, graphite][i], [-.2 + i * .1, 1.065, wz + .07], [.024, .13, .024], lying);
      // Three clocks for the time zones the studio works in.
      ['DHAKA', 'LONDON', 'NEW YORK'].forEach((city, i) => {
        const x = -2.42 + i * .56, y = 2.3, hour = [.9, -2.1, 2.6][i];
        high(null, 'drum', cream, [x, y, wz + .02], [.44, .04, .44], facing);
        high(null, 'ring', brass, [x, y, wz + .042], [.222, .222, .5], null, 'hardware');
        for (let k = 0; k < 4; k++) fine(null, 'box', graphite, [x + Math.sin(k * Math.PI / 2) * .17, y + Math.cos(k * Math.PI / 2) * .17, wz + .043], [.014, .045, .004], [0, 0, -k * Math.PI / 2]);
        fine(null, 'box', graphite, [x + Math.sin(hour) * .05, y + Math.cos(hour) * .05, wz + .046], [.018, .11, .004], [0, 0, -hour]);
        fine(null, 'box', graphite, [x + Math.sin(hour * 5) * .075, y + Math.cos(hour * 5) * .075, wz + .048], [.012, .16, .004], [0, 0, -hour * 5]);
        const hand = zone.fine.object(null, [x, y, wz + .052], 0, true);
        zone.fine.part(hand, 'box', pink, [0, .07, 0], [.007, .17, .003]);
        zone.animate(time => { hand.rotation.z = -Math.floor(time + i * 17) * Math.PI / 30; });
      });
      zone.high.decal(null, { key: 'cities-' + room.id, size: [512, 40], transparent: true, lit: true, draw: drawings.cities, at: [-1.86, 1.98, wz + .008], scale: [1.68, .13] });
      high(null, 'bevel', walnut, [-1.86, 1.4, wz + .14], [1.6, .04, .28], null, 'wood');
      for (let i = 0; i < 8; i++) high(null, 'box', [accent, cream, '#7f5447', graphite, '#c6845a'][i % 5], [-2.54 + i * .085, 1.42 + (.31 - i % 3 * .03) / 2, wz + .14], [.07, .31 - i % 3 * .03, .21]);
      high(null, 'cone', brass, [-1.32, 1.53, wz + .14], [.13, .14, .13], [Math.PI, 0, 0], 'metal');
      high(null, 'box', walnut, [-1.32, 1.44, wz + .14], [.1, .045, .1], null, 'wood');
      const top = credenza(s, -1.86, 1.6);
      for (let i = 0; i < 3; i++) part(null, 'bevel', [cream, accent, '#7f5447'][i], [-2.27, top + .02 + i * .04, wz + .3], [.34, .035, .26], [0, i * .2 - .2, 0]);
      plant(zone, -1.42, wz + .3, .42, 3, top);
      // Standing table with the model of the current project.
      const tx = -.85, mz = -1.6, y = 1.207, mx = tx - .35;
      table(zone, tx, mz, 0, 2.2, 1.05, 1.16, walnut);
      zone.block(tx, mz, 2.2, 1.05);
      part(null, 'bevel', '#efeadf', [mx, y + .02, mz], [1.3, .04, .8]);
      [[-.42, -.2, .22], [-.15, -.22, .36], [.12, -.18, .16], [.42, -.2, .26], [-.4, .14, .12], [.3, .18, .2], [.02, .22, .1]].forEach(([dx, dz, tall], i) =>
        part(null, 'bevel', i === 1 ? brass : i % 3 ? '#fbf8f1' : '#dcd6ca', [mx + dx, y + .04 + tall / 2, mz + dz], [.17, tall, .15], [0, i * .3, 0], i === 1 ? 'metal' : 'solid'));
      for (let i = 0; i < 5; i++) fine(null, 'ball', leaves[i % 4], [mx - .5 + i * .24, y + .09, mz + (i % 2 ? .32 : -.03)], [.04, .05, .04]);
      const route = [[-.55, .02], [-.24, .04], [.1, .0], [.55, .05]].map(([dx, dz]) => [mx + dx, y + .047, mz + dz]);
      route.forEach((at, i) => {
        if (i) fineRod(null, pink, route[i - 1], at, .009);
        fineRod(null, graphite, at, [at[0], at[1] + .14, at[2]], .004);
        fine(null, 'box', i % 2 ? cyan : violet, [at[0] + .03, at[1] + .12, at[2]], [.06, .035, .004]);
      });
      part(null, 'tube', '#f1ece0', [tx + .7, y + .04, mz - .3], [.07, .62, .07], [Math.PI / 2, 0, .5]);
      part(null, 'bevel', ink, [tx + .77, y + .012, mz + .2], [.3, .02, .22], [0, -.25, 0], 'gloss');
      part(null, 'plane', 'white', [tx + .77, y + .024, mz + .2], [.27, .19, 1], [-Math.PI / 2, 0, -.25], 'screen1');
      mug(zone.fine, tx + .47, y, mz + .35, cream);
      mug(zone.fine, tx + .97, y, mz - .07, accent);
      // Glass board on wheels beside the far wall.
      const board = zone.object(null, [2.2, 0, -1.45], -1.2), glass = zone.in(board);
      for (const side of [-1, 1]) {
        glass.rod(null, graphite, [side * .78, .06, 0], [side * .78, 2.0, 0], .022, 'hardware');
        glass.part(null, 'bevel', graphite, [side * .78, .05, 0], [.07, .06, .6], null, 'hardware');
      }
      glass.part(null, 'box', '#cfe8f2', [0, 1.3, 0], [1.5, 1.25, .025], null, 'glass');
      for (const level of [.66, 1.94]) glass.part(null, 'box', brass, [0, level, 0], [1.56, .03, .04], null, 'hardware');
      zone.decal(board, { key: 'glass-' + room.id, size: [512, 384], transparent: true, draw: drawings.glass, at: [0, 1.3, .02], scale: [1.4, 1.05] });
      zone.block(2.2, -1.45, .7, 1.5);
      zone.person({ at: [2.3, 0, -3.5], yaw: -.75, pose: 'present', seed: 'direction-lead' });
      zone.person({ at: [-.65, 0, -2.5], yaw: 1.25, pose: 'listen', seed: 'direction-guest' });
    },
  },

  engineering: {
    glow: cyan, look: [-1.4, -1.3, .2, 1.6],
    text: ['Engineering: build and prototype', 'Six developers on paired screens', 'Architecture on the whiteboard'],
    build(s) {
      const { zone, part, high, fine, wz, H } = s, { rod } = zone, fineRod = zone.fine.rod;
      rug(zone, -.2, -2.25, 3.9, 2.2, '#4f7078', '#2f4a50');
      s.picture('architecture', .6, 1.82, 2.2, 1.4, [880, 560], drawings.architecture, { rim: '#c9ced4' });
      high(null, 'bevel', '#c9ced4', [.6, 1.07, wz + .06], [2.2, .03, .1], null, 'hardware');
      for (let i = 0; i < 4; i++) fine(null, 'tube', [cyan, violet, pink, graphite][i], [-.2 + i * .1, 1.1, wz + .07], [.024, .13, .024], lying);
      fine(null, 'bevel', '#59606c', [1.35, 1.105, wz + .07], [.16, .04, .06]);
      // Code on the big screen, with a thin brand light under it.
      wallScreen(zone.high, -1.6, 1.9, wz + .04, 0, 1.9, 1.1, 0);
      high(null, 'box', cyan, [-1.6, 1.27, wz + .02], [1.9, .022, .02], null, 'light');
      // Server cabinet with a smoked door.
      const rack = zone.in(zone.object(null, [2.28, 0, wz + .45]));
      rack.part(null, 'box', '#20262c', [0, 1.1, -.36], [.78, 2.2, .04], null, 'hardware');
      for (const side of [-1, 1]) rack.part(null, 'box', graphite, [side * .37, 1.1, 0], [.04, 2.2, .76], null, 'hardware');
      for (const y of [.05, 2.17]) rack.part(null, 'bevel', graphite, [0, y, 0], [.78, .1, .76], null, 'hardware');
      for (let u = 0; u < 9; u++) {
        const y = .22 + u * .21;
        rack.part(null, 'bevel', u % 4 === 3 ? '#4a545f' : '#343c46', [0, y + .08, -.02], [.66, .17, .62], null, 'hardware');
        for (let k = 0; k < 4; k++) rack.fine.part(null, 'box', k === (u * 3) % 4 ? '#ffb454' : k % 2 ? '#5df2a5' : '#5ad8ff', [-.24 + k * .05, y + .1, .295], [.024, .024, .006], null, 'light');
        rack.fine.part(null, 'box', '#1a1f25', [.12, y + .08, .295], [.28, .08, .004]);
      }
      rack.part(null, 'box', '#2b3350', [0, 1.1, .37], [.7, 2.0, .02], null, 'smoked');
      rack.part(null, 'tube', brass, [.29, 1.1, .39], [.02, .3, .02], null, 'hardware');
      zone.block(2.28, wz + .45, .8, .8);
      // Cable tray under the ceiling, feeding the cabinet.
      const tray = zone.ceiling, ty = H - .6, tz = -3.5;
      for (const dz of [-.17, .17]) tray.part(null, 'box', graphite, [0, ty, tz + dz], [5.3, .06, .025], null, 'hardware');
      for (let x = -2.5; x <= 2.5; x += .5) tray.part(null, 'box', graphite, [x, ty - .02, tz], [.03, .02, .34], null, 'hardware');
      for (const x of [-2.3, -.75, .75, 2.3]) tray.rod(null, graphite, [x, ty, tz], [x, H, tz], .012, 'hardware');
      [cyan, violet, cream, pink, '#f0b35a'].forEach((tint, i) => tray.rod(null, tint, [-2.62, ty + .025, tz - .12 + i * .06], [2.3, ty + .025, tz - .12 + i * .06], .017));
      for (let i = 0; i < 3; i++) tray.rod(null, [cyan, violet, pink][i], [2.18 + i * .1, ty, tz - .12 + i * .06], [2.18 + i * .1, 2.2, wz + .3 + i * .08], .017);
      // Prototype bench.
      const bz = -2.4, by = bench(s, -.2, bz, 2.7, oak[1]);
      for (let i = 0; i < 3; i++) part(null, 'bevel', [steel, '#3f4658', '#d1c09e'][i], [-.82 + i * .62, .51, bz], [.5, .28, .44]);
      part(null, 'box', '#2f5d63', [-.95, by + .006, bz], [.95, .012, .6]);
      for (const [x, z, turn] of [[-1.15, bz - .05, .2], [-.7, bz + .1, -.3]]) {
        part(null, 'box', '#2e7d5b', [x, by + .022, z], [.3, .014, .2], [0, turn, 0]);
        fine(null, 'box', ink, [x - .05, by + .04, z], [.08, .02, .08], [0, turn, 0]);
        fine(null, 'box', brass, [x + .09, by + .04, z], [.03, .03, .14], [0, turn, 0], 'hardware');
        fine(null, 'ball', '#5df2a5', [x + .02, by + .042, z + .06], [.013, .013, .013], null, 'light');
        fine(null, 'ball', '#ff6b8f', [x - .1, by + .042, z + .06], [.013, .013, .013], null, 'light');
      }
      fineRod(null, pink, [-1.05, by + .045, bz - .02], [-.8, by + .045, bz + .06], .008);
      rod(null, graphite, [1.05, by, bz - .32], [1.05, by + .5, bz - .3], .012, 'hardware');
      rod(null, graphite, [1.05, by + .5, bz - .3], [.78, by + .4, bz - .12], .012, 'hardware');
      part(null, 'ring', brass, [.74, by + .39, bz - .1], [.1, .1, 1], flat, 'hardware');
      const rover = zone.in(zone.object(null, [-.22, by, bz + .14], .7));
      rover.part(null, 'bevel', '#e8e4da', [0, .1, 0], [.2, .07, .3]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rover.part(null, 'drum', ink, [sx * .12, .05, sz * .1], [.1, .04, .1], lying);
      rover.part(null, 'ball', cyan, [0, .17, .08], [.05, .045, .05], null, 'gloss');
      rover.fine.rod(null, graphite, [0, .13, -.1], [0, .3, -.12], .005);
      rover.fine.part(null, 'ball', pink, [0, .3, -.12], [.015, .015, .015], null, 'light');
      part(null, 'bevel', '#d9d4c8', [.22, by + .15, bz - .22], [.42, .3, .28]);
      part(null, 'plane', 'white', [.16, by + .16, bz - .078], [.24, .18, 1], null, 'screen2');
      for (let i = 0; i < 3; i++) fine(null, 'tube', i ? graphite : pink, [.37, by + .08 + i * .075, bz - .075], [.04, .02, .04], facing);
      part(null, 'bevel', steel, [.5, by + .02, bz + .2], [.14, .03, .14], null, 'hardware');
      part(null, 'bevel', ink, [.5, by + .16, bz + .22], [.16, .3, .02], [-.3, 0, 0], 'gloss');
      part(null, 'plane', 'white', [.5, by + .163, bz + .232], [.14, .27, 1], [-.3, 0, 0], 'screen1');
      for (let i = 0; i < 3; i++) part(null, 'bevel', violet, [.02 + i * .07, by + .03 + (i === 1 ? .07 : 0), bz + .28], [i === 1 ? .2 : .05, i === 1 ? .04 : .1, .08]);
      laptop(zone, .88, by, bz + .14, Math.PI - .2, 0);
      stool(zone, -.9, -3.2, .8, '#527880');
      stool(zone, .35, -3.2, .8, '#527880');
      zone.person({ at: [1.42, 0, -3.2], yaw: -.6, pose: 'present', seed: 'engineering-architect' });
      zone.person({ at: [1.55, 0, -2.4], yaw: -1.45, pose: 'tablet', seed: 'engineering-reviewer' });
    },
  },

  assurance: {
    glow: violet, look: [-1.4, -1.3, -.3, 1.65],
    text: ['Assurance: every build is checked', 'Testers and security reviewers', 'The device wall and the tap tester'],
    build(s) {
      const { zone, part, high, fine, wz, accent, room } = s, { rod } = zone, fineRod = zone.fine.rod;
      rug(zone, -.25, -2.25, 3.8, 2.2, '#7f7494', '#544c66');
      // Device wall: tablets above, phones below, each wired to a hub rail. One fails its test.
      high(null, 'bevel', '#2c3340', [-1.2, 1.84, wz + .02], [2.9, 1.5, .05], null, 'hardware');
      const device = (x, y, w, h, i) => {
        high(null, 'bevel', ink, [x, y, wz + .1], [w + .03, h + .03, .024], null, 'gloss');
        high(null, 'plane', 'white', [x, y, wz + .114], [w, h, 1], null, 'screen' + i % 3);
        fine(null, 'tube', steel, [x, y, wz + .07], [.04, .05, .04], facing, 'hardware');
        fine(null, 'ball', i === 4 ? '#ffb454' : '#5df2a5', [x, y - h / 2 - .06, wz + .06], [.022, .022, .01], null, 'light');
        fineRod(null, '#7b8594', [x + .04, y - h / 2 - .02, wz + .055], [x + .04, 1.22, wz + .055], .006);
      };
      for (let i = 0; i < 4; i++) device(-2.3 + i * .73, 2.22, .52, .36, i);
      for (let i = 0; i < 7; i++) device(-2.4 + i * .4, 1.58, .2, .4, i + 1);
      high(null, 'box', steel, [-1.2, 1.2, wz + .07], [2.7, .05, .05], null, 'hardware');
      // Security shield and the test checklist.
      high(null, 'plane', accent, [1.0, 1.9, wz + .012], [2.0, 2.0, 1], null, 'glow');
      high(null, 'drum', '#1c2233', [1.0, 1.9, wz + .03], [1.05, .05, 1.05], facing, 'gloss');
      high(null, 'ring', brass, [1.0, 1.9, wz + .058], [.535, .535, .5], null, 'hardware');
      zone.high.decal(null, { key: 'shield-' + room.id, size: [384, 384], transparent: true, draw: (ctx, w, h) => drawings.shield(ctx, w, h, accent), at: [1.0, 1.9, wz + .06], scale: [.95, .95] });
      s.picture('checks', 2.15, 1.82, .8, 1.22, [384, 586], (ctx, w, h) => checklist(ctx, w, h, 'TEST CHECKLIST', ['Install and launch', 'Sign in and out', 'Offline mode', 'Accessibility', 'Security scan', 'Store rules'], '#746b88', 4), { rim: walnut, finish: 'wood' });
      high(null, 'bevel', brass, [2.15, 2.44, wz + .06], [.22, .07, .03], null, 'hardware');
      const top = credenza(s, 1.6, 1.9);
      for (let i = 0; i < 3; i++) part(null, 'bevel', i % 2 ? '#f4f0e7' : '#d9d4c8', [.95 + (i === 2 ? .04 : 0), top + .045 + i * .08, wz + .3], [.3 - i * .03, .075, .2], [0, i * .12, 0]);
      part(null, 'bevel', brass, [1.6, top + .08, wz + .3], [.17, .15, .07], null, 'metal');
      part(null, 'loop', steel, [1.6, top + .19, wz + .3], [.055, .07, .06], null, 'hardware');
      plant(zone, 2.25, wz + .3, .4, 2, top);
      // Test bench: a row of phones on a dock and a robot finger tapping through a build.
      const bz = -2.4, by = bench(s, -.3, bz, 2.5, oak[3]);
      part(null, 'bevel', graphite, [-1.0, by + .03, bz - .2], [.95, .06, .16], null, 'hardware');
      for (let i = 0; i < 5; i++) {
        part(null, 'bevel', ink, [-1.36 + i * .18, by + .2, bz - .2], [.14, .28, .018], [-.22, 0, 0], 'gloss');
        part(null, 'plane', 'white', [-1.36 + i * .18, by + .203, bz - .189], [.12, .25, 1], [-.22, 0, 0], 'screen' + i % 3);
      }
      const rx = .12;
      part(null, 'bevel', '#e8e4da', [rx, by + .02, bz], [.52, .04, .52]);
      for (const side of [-1, 1]) rod(null, steel, [rx + side * .22, by, bz - .2], [rx + side * .22, by + .44, bz - .2], .014, 'hardware');
      rod(null, steel, [rx - .25, by + .44, bz - .2], [rx + .25, by + .44, bz - .2], .014, 'hardware');
      part(null, 'bevel', ink, [rx, by + .05, bz + .04], [.17, .02, .32], null, 'gloss');
      part(null, 'plane', 'white', [rx, by + .062, bz + .04], [.15, .29, 1], flat, 'screen1');
      const head = zone.object(null, [rx, by + .44, bz - .2], 0, true), arm = zone.in(head), home = head.position.x;
      arm.part(null, 'bevel', graphite, [0, 0, 0], [.1, .08, .1], null, 'hardware');
      arm.part(null, 'box', violet, [0, 0, .052], [.07, .02, .004], null, 'light');
      arm.rod(null, steel, [0, 0, 0], [0, -.08, .22], .012, 'hardware');
      arm.rod(null, cream, [0, -.08, .22], [0, -.33, .22], .009);
      zone.animate(time => {
        head.position.x = home + Math.round(Math.sin(time * .9) * 2) * .03;
        head.position.y = by + .44 + Math.abs(Math.sin(time * 5)) * .04;
      });
      part(null, 'bevel', graphite, [-.95, by + .018, bz + .22], [.42, .03, .22]);
      for (let i = 0; i < 3; i++) {
        part(null, 'drum', ink, [-1.07 + i * .12, by + .045, bz + .22], [.085, .022, .085], null, 'gloss');
        fine(null, 'drum', ['#5ad8ff', '#ffd27a', '#ff9fcd'][i], [-1.07 + i * .12, by + .058, bz + .22], [.06, .004, .06], null, 'light');
      }
      part(null, 'bevel', '#e8e4da', [-.42, by + .08, bz + .12], [.22, .15, .2]);
      fine(null, 'box', 'white', [-.42, by + .1, bz + .26], [.14, .004, .12], [.5, 0, 0]);
      part(null, 'bevel', walnut, [.52, by + .01, bz + .18], [.24, .014, .32], [0, .2, 0], 'wood');
      part(null, 'box', 'white', [.52, by + .02, bz + .17], [.2, .006, .27], [0, .2, 0]);
      laptop(zone, .72, by, bz - .12, Math.PI - .15, 2);
      stool(zone, .1, -3.2, .8, '#746b88');
      // Cart of spare test devices at the inner end.
      const cart = zone.in(zone.object(null, [2.05, 0, -2.3], -.35));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        cart.rod(null, steel, [sx * .34, .1, sz * .22], [sx * .34, 1.2, sz * .22], .014, 'hardware');
        cart.part(null, 'ball', ink, [sx * .34, .05, sz * .22], [.05, .05, .05]);
      }
      for (let i = 0; i < 3; i++) {
        cart.part(null, 'bevel', i ? '#3f4658' : oak[2], [0, .28 + i * .44, 0], [.76, .04, .52], null, i ? 'hardware' : 'wood');
        for (let k = 0; k < 3; k++) cart.part(null, 'bevel', ink, [-.24 + k * .24, .37 + i * .44, 0], [.03, .16 + (i + k) % 2 * .08, .3], [0, 0, .12], 'gloss');
      }
      zone.block(2.05, -2.3, .85, .7);
      zone.person({ at: [-1.0, 0, -3.45], yaw: 2.9, pose: 'tablet', seed: 'assurance-tester' });
      zone.person({ at: [1.2, 0, -2.85], yaw: -2.0, pose: 'talk', seed: 'assurance-reviewer' });
    },
  },

  creative: {
    glow: pink, look: [-1.45, -1.5, -.6, 1.6],
    text: ['Creative: design, brand and content', 'Designers beside the photo corner', 'Mood boards, swatches and a pen display'],
    build(s) {
      const { zone, part, high, fine, wz, room } = s, { rod } = zone;
      rug(zone, -.75, -2.45, 3.1, 2.2, '#b77f90', '#7a5564');
      s.picture('mood', -1.5, 1.85, 2.2, 1.4, [880, 560], drawings.mood, { rim: oak[0], finish: 'wood' });
      for (let i = 0; i < 5; i++) fine(null, 'bevel', ['#e9c7b0', '#b9a3e6', '#8fd0c1', '#f0a0b8', '#f3c969'][i], [-2.42 + i * .17, 1.2 + (i % 2) * .05, wz + .06], [.14, .19, .012], [0, 0, (i - 2) * .08], 'fabric');
      // Color chips, light to deep in each brand family.
      ['#f6c1cf', pink, '#b4235f', '#c9b6f5', violet, '#4a1fa3', '#a8ebf5', cyan, '#0b7285', '#ffe2ae', '#f0b35a', '#c7772e'].forEach((tint, i) => {
        const x = .02 + Math.floor(i / 3) * .2, y = 2.33 - (i % 3) * .43;
        high(null, 'box', tint, [x, y + .035, wz + .025], [.17, .31, .03], null, 'gloss');
        high(null, 'box', '#fbf8f1', [x, y - .155, wz + .025], [.17, .07, .03]);
      });
      const top = credenza(s, -1.5, 2.1);
      for (let i = 0; i < 3; i++) {
        part(null, 'drum', '#e3ddd0', [-2.3 + i * .2, top + .08, wz + .3 + (i % 2) * .08], [.15, .16, .15], null, 'hardware');
        part(null, 'drum', [pink, violet, cyan][i], [-2.3 + i * .2, top + .165, wz + .3 + (i % 2) * .08], [.15, .015, .15]);
      }
      part(null, 'drum', graphite, [-1.25, top + .11, wz + .3], [.2, .22, .2], null, 'hardware');
      for (let i = 0; i < 4; i++) rod(null, ['#f1ece0', '#e9c7b0', '#f1ece0', '#cfe8f2'][i], [-1.25 + (i - 1.5) * .04, top + .05, wz + .3], [-1.25 + (i - 1.5) * .1, top + .62 - i % 2 * .1, wz + .27 + i * .02], .028);
      for (let i = 0; i < 6; i++) fine(null, 'box', ['#f6c1cf', pink, violet, cyan, '#f0b35a', cream][i], [-.75, top + .012 + i * .004, wz + .34], [.07, .004, .3], [0, (i - 2.5) * .22, 0]);
      // Photo corner: paper backdrop, softbox, and a camera on a tripod aimed at a small still life.
      const px = 1.8, pz = -3.95, legs = (scope, at, top, reach) => { for (let k = 0; k < 3; k++) scope.rod(null, graphite, [at[0], top, at[1]], [at[0] + Math.sin(k * 2.1 + .5) * reach, .02, at[1] + Math.cos(k * 2.1 + .5) * reach], .013, 'hardware'); };
      for (const side of [-1, 1]) {
        rod(null, graphite, [px + side * .88, .2, pz], [px + side * .88, 2.62, pz], .02, 'hardware');
        legs(zone, [px + side * .88, pz], .3, .26);
      }
      part(null, 'tube', '#f1e3dc', [px, 2.56, pz], [.12, 1.7, .12], lying);
      part(null, 'box', '#f2dcd3', [px, 1.3, pz + .04], [1.55, 2.5, .012]);
      part(null, 'box', '#f2dcd3', [px, .022, pz + .75], [1.55, .014, 1.45]);
      part(null, 'soft', '#f2dcd3', [px, .08, pz + .14], [1.55, .26, .3]);
      part(null, 'bevel', '#fbf8f1', [px, .3, pz + .7], [.42, .6, .42]);
      part(null, 'ball', pink, [px - .06, .73, pz + .7], [.13, .13, .13], null, 'gloss');
      part(null, 'cone', violet, [px + .12, .73, pz + .62], [.13, .26, .13], null, 'gloss');
      part(null, 'loop', cyan, [px + .02, .68, pz + .84], [.07, .07, .08], [0, .4, 0], 'gloss');
      const lamp = zone.in(zone.object(null, [1.0, 0, -3.1], 1.85));
      lamp.rod(null, graphite, [0, .3, 0], [0, 1.75, 0], .018, 'hardware');
      legs(lamp, [0, 0], .32, .32);
      lamp.part(null, 'bevel', ink, [0, 1.85, .05], [.62, .62, .28]);
      lamp.part(null, 'box', '#fff4dc', [0, 1.85, .2], [.54, .54, .02], null, 'light');
      lamp.part(null, 'plane', '#ffe9c4', [0, 1.85, .23], [1.4, 1.4, 1], null, 'glow');
      const cam = zone.in(zone.object(null, [1.85, 0, -2.2], Math.PI));
      legs(cam, [0, 0], 1.38, .36);
      cam.part(null, 'tube', graphite, [0, 1.42, 0], [.07, .1, .07], null, 'hardware');
      cam.part(null, 'bevel', ink, [0, 1.54, 0], [.24, .16, .13]);
      cam.part(null, 'tube', '#20262c', [0, 1.54, .13], [.12, .16, .12], facing, 'gloss');
      cam.part(null, 'tube', '#6fb6c9', [0, 1.54, .212], [.09, .005, .09], facing, 'gloss');
      cam.part(null, 'bevel', ink, [0, 1.65, -.01], [.1, .06, .08]);
      cam.part(null, 'plane', 'white', [0, 1.54, -.067], [.16, .1, 1], [0, Math.PI, 0], 'screen1');
      cam.fine.part(null, 'ball', '#ff5a6e', [.09, 1.6, -.066], [.008, .008, .004], null, 'light');
      // Pen display on an easel, with a drawing in progress.
      const stand = zone.object(null, [.2, 0, -2.3], -.55), easel = zone.in(stand);
      for (const side of [-1, 1]) easel.rod(null, walnut, [side * .42, .02, .15], [side * .06, 2.0, -.12], .022, 'wood');
      easel.rod(null, walnut, [0, .02, -.6], [0, 1.95, -.12], .022, 'wood');
      easel.part(null, 'bevel', walnut, [0, .98, .1], [.9, .04, .12], null, 'wood');
      easel.part(null, 'bevel', ink, [0, 1.36, .03], [1.0, .64, .04], [-.18, 0, 0], 'gloss');
      zone.decal(stand, { key: 'pen-' + room.id, size: [512, 320], draw: drawings.canvas, at: [0, 1.365, .056], scale: [.92, .57], rotation: [-.18, 0, 0] });
      easel.fine.rod(null, pink, [.25, 1.22, .13], [.34, 1.09, .2], .008);
      stool(zone, -.09, -1.83, .8, '#9e6a7e');
      zone.block(.2, -2.3, .9, .7);
      zone.block(1.8, -3.5, 1.7, 1.5);
      zone.person({ at: [-.25, 0, -3.45], yaw: .5, pose: 'present', seed: 'creative-director' });
      zone.person({ at: [1.9, 0, -1.6], yaw: Math.PI, pose: 'stand', seed: 'creative-photographer' });
    },
  },

  growth: {
    glow: pink, look: [-1.75, -1.35, -.25, 1.65],
    text: ['Growth: campaigns and audiences', 'Five marketers and writers', 'Calendar, sample charts and a podcast'],
    build(s) {
      const { zone, part, high, fine, wz, room } = s, { rod } = zone;
      rug(zone, .55, -2.4, 3.6, 2.1, '#6d9c90', '#44695f');
      s.picture('calendar', -1.6, 1.85, 2.0, 1.3, [960, 624], drawings.calendar, { rim: oak[0], finish: 'wood' });
      s.picture('chart', .3, 1.92, 1.5, .9, [640, 384], drawings.chart, { lit: false, rim: ink, finish: 'gloss' });
      s.picture('audience', 1.95, 1.92, 1.4, .9, [640, 412], drawings.audience, { lit: false, rim: ink, finish: 'gloss' });
      high(null, 'box', pink, [.3, 1.41, wz + .02], [1.5, .02, .02], null, 'light');
      high(null, 'box', cyan, [1.95, 1.41, wz + .02], [1.4, .02, .02], null, 'light');
      const top = credenza(s, -1.6, 1.9);
      for (let i = 0; i < 4; i++) part(null, 'bevel', [cream, '#8bc1b2', '#f0a0b8', '#3f4658'][i], [-2.2, top + .018 + i * .034, wz + .3], [.3, .03, .4], [0, i * .15 - .2, 0]);
      part(null, 'taper', brass, [-1.6, top + .1, wz + .3], [.13, .2, .13], null, 'metal');
      part(null, 'ball', brass, [-1.6, top + .26, wz + .3], [.07, .07, .07], null, 'metal');
      plant(zone, -1.0, wz + .3, .42, 1, top);
      // Megaphone sculpture: the horn points up into the room, with rings of sound in the brand colors.
      part(null, 'bevel', '#e3ddd0', [2.2, .31, -3.75], [.56, .62, .56], null, 'stone');
      fine(null, 'box', brass, [2.2, .42, -3.465], [.3, .08, .006], null, 'hardware');
      const horn = zone.in(zone.object(null, [2.2, .62, -3.72], -.7)), along = d => [0, .42 + .33 * d, .94 * d];
      horn.rod(null, brass, [0, 0, 0], along(-.05), .02, 'hardware');
      horn.part(null, 'cone', '#f4efe6', along(0), [.5, .62, .5], [-1.907, 0, 0], 'gloss');
      horn.part(null, 'tube', pink, along(-.1), [.2, .05, .2], [1.234, 0, 0], 'gloss');
      horn.part(null, 'ring', brass, along(.31), [.25, .25, .9], [-.337, 0, 0], 'hardware');
      horn.part(null, 'tube', graphite, along(-.36), [.13, .16, .13], [1.234, 0, 0], 'hardware');
      horn.part(null, 'bevel', graphite, [0, .24, -.1], [.06, .22, .08], [.3, 0, 0], 'hardware');
      [violet, cyan, pink].forEach((tint, i) => horn.part(null, 'ring', tint, along(.5 + i * .17), [.3 + i * .1, .3 + i * .1, 1], [-.337, 0, 0], 'light'));
      zone.block(2.2, -3.75, .6, .6);
      // Podcast table: two microphones on arms, headphones, a small mixer and an On air light.
      const tx = 1.15, tz = -2.35, ty = .975;
      roundTable(zone, tx, tz, .62, .95, walnut);
      zone.block(tx, tz, 1.2, 1.2);
      for (const side of [-1, 1]) {
        const x = tx + side * .22;
        part(null, 'drum', graphite, [x, ty + .015, tz - .25], [.14, .03, .14], null, 'hardware');
        rod(null, graphite, [x, ty, tz - .25], [x, ty + .42, tz - .2], .012, 'hardware');
        rod(null, graphite, [x, ty + .42, tz - .2], [x + side * .2, ty + .36, tz], .012, 'hardware');
        part(null, 'tube', ink, [x + side * .22, ty + .33, tz], [.07, .16, .07], [0, 0, side * .9], 'gloss');
        part(null, 'ball', '#3a404a', [x + side * .27, ty + .37, tz], [.05, .055, .05]);
        part(null, 'loop', ink, [tx + side * .36, ty + .09, tz + .28], [.085, .085, .1], [0, side * .7, 0]);
        for (const ear of [-1, 1]) fine(null, 'ball', side < 0 ? pink : cyan, [tx + side * .36 + ear * .07 * Math.cos(.7), ty + .04, tz + .28 - side * ear * .07 * Math.sin(.7)], [.03, .045, .04]);
      }
      part(null, 'bevel', ink, [tx, ty + .03, tz + .08], [.34, .05, .22]);
      for (let i = 0; i < 8; i++) fine(null, 'tube', [cyan, cream, pink, cream][i % 4], [tx - .12 + (i % 4) * .08, ty + .065, tz + .04 + Math.floor(i / 4) * .09], [.03, .025, .03]);
      part(null, 'bevel', '#e8336a', [tx, ty + .08, tz - .42], [.32, .12, .05], null, 'light');
      zone.decal(null, { key: 'onair-' + room.id, size: [256, 96], draw: drawings.onAir, at: [tx, ty + .08, tz - .392], scale: [.3, .1] });
      stool(zone, tx - .88, tz, .8, '#5d8b83');
      stool(zone, tx + .88, tz, .8, '#5d8b83');
      zone.person({ at: [tx - .88, 0, tz], yaw: Math.PI / 2, pose: 'sit-talk', seat: .8, seed: 'growth-host' });
      zone.person({ at: [tx + .88, 0, tz], yaw: -Math.PI / 2, pose: 'sit-talk', seat: .8, seed: 'growth-guest' });
      zone.person({ at: [-.35, 0, -3.5], yaw: .35, pose: 'present', seed: 'growth-planner' });
    },
  },

  publishing: {
    glow: cyan, look: [-1.4, -1.5, -.25, 1.65],
    text: ['Publishing: releases and store listings', 'Release specialists at their desks', 'Listings, checklist and launch countdown'],
    build(s) {
      const { zone, part, high, fine, wz, room, accent } = s;
      rug(zone, -.45, -2.3, 3.5, 2.2, '#a88a55', '#6e5a36');
      // Store listing wall: invented app tiles, each with a name bar and a row of stars.
      high(null, 'bevel', '#f4f0e7', [-1.42, 1.8, wz + .02], [2.5, 1.62, .04]);
      zone.high.decal(null, { key: 'listing-' + room.id, size: [640, 48], transparent: true, lit: true, draw: drawings.listing, at: [-1.42, 2.47, wz + .045], scale: [2.3, .17] });
      const glyphs = [
        mark => { mark('loop', 0, 0, [.11, .11, .05]); mark('disc', 0, 0, [.09, .09, 1]); },
        mark => mark('cone', .01, 0, [.2, .2, .02], [0, 0, -Math.PI / 2]),
        mark => { mark('bevel', 0, .02, [.26, .18, .02]); mark('cone', -.06, -.09, [.08, .08, .02], [0, 0, Math.PI]); },
        mark => [.1, .16, .22].forEach((tall, k) => mark('box', -.08 + k * .08, tall / 2 - .11, [.055, tall, .012])),
        mark => { mark('loop', -.02, .02, [.08, .08, .05]); mark('box', .07, -.07, [.03, .1, .012], [0, 0, .78]); },
        mark => { mark('box', 0, 0, [.22, .06, .012]); mark('box', 0, 0, [.06, .22, .012]); },
        mark => [-.07, 0, .07].forEach(dy => { mark('box', .03, dy, [.17, .03, .012]); mark('disc', -.1, dy, [.035, .035, 1]); }),
        mark => { mark('ball', .01, .02, [.075, .12, .008], [0, 0, -.6]); mark('box', -.05, -.07, [.02, .1, .012], [0, 0, -.6]); },
      ];
      [violet, cyan, pink, '#f0b35a', '#2f9e8f', '#f07860', '#4f5fd0', '#5aa65a'].forEach((tint, i) => {
        const x = -2.32 + (i % 4) * .6, y = 2.1 - Math.floor(i / 4) * .68;
        high(null, 'bevel', tint, [x, y, wz + .075], [.42, .42, .06], null, 'gloss');
        glyphs[i]((shape, dx, dy, size, turn) => fine(null, shape, 'white', [x + dx, y + dy, wz + .108], size, turn));
        fine(null, 'box', '#3a3f4a', [x - .06, y - .27, wz + .045], [.3, .028, .004]);
        for (let k = 0; k < 5; k++) fine(null, 'box', k < 4 || i % 3 ? brass : '#d8d2c4', [x - .17 + k * .05, y - .32, wz + .045], [.034, .034, .004]);
      });
      s.picture('release', .45, 1.82, .85, 1.3, [384, 588], (ctx, w, h) => checklist(ctx, w, h, 'RELEASE CHECKLIST', ['Version number', 'Screenshots', 'Store text', 'Privacy details', 'Final test build', 'Send for review'], '#927846', 4), { rim: walnut, finish: 'wood' });
      high(null, 'bevel', brass, [.45, 2.48, wz + .06], [.22, .07, .03], null, 'hardware');
      s.picture('countdown', 1.85, 1.97, 1.5, .85, [512, 290], drawings.countdown, { lit: false, rim: ink, finish: 'gloss', rate: 1 });
      high(null, 'box', cyan, [1.85, 1.49, wz + .02], [1.5, .02, .02], null, 'light');
      // Release boxes: taped and labelled like parcels, waiting on a pallet.
      const parcel = (scope, x, y, z, w, h, d, turn, i) => {
        scope.part(null, 'bevel', i % 2 ? carton : '#d3b384', [x, y + h / 2, z], [w, h, d], [0, turn, 0]);
        scope.part(null, 'box', [accent, cyan, accent, pink, violet][i % 5], [x, y + h / 2, z], [w * .16, h + .008, d + .008], [0, turn, 0]);
        scope.fine.part(null, 'box', 'white', [x + w * .28 * Math.cos(turn), y + h * .62, z + d / 2 - w * .28 * Math.sin(turn) + .004], [w * .26, h * .3, .004], [0, turn, 0]);
      };
      part(null, 'bevel', oak[2], [1.95, .07, -3.7], [1.5, .1, .95], null, 'wood');
      [[1.55, .12, -3.72, .62, .46, .6, 0], [2.3, .12, -3.72, .64, .52, .62, 0], [1.62, .58, -3.74, .5, .36, .5, .15], [2.27, .64, -3.7, .46, .32, .46, -.1], [1.9, .96, -3.73, .4, .28, .4, .3]]
        .forEach((box, i) => parcel(zone, ...box, i));
      zone.block(1.95, -3.7, 1.5, .95);
      // Packing table with an open box, tape, a scale and a model rocket for launch day.
      const bz = -2.3, by = bench(s, -.6, bz, 2.3, oak[2]);
      part(null, 'bevel', carton, [-1.3, by + .15, bz], [.5, .3, .4]);
      for (const side of [-1, 1]) part(null, 'box', '#d3b384', [-1.3, by + .34, bz + side * .27], [.5, .012, .2], [side * -.7, 0, 0]);
      part(null, 'ball', '#f4efe6', [-1.3, by + .29, bz], [.2, .06, .15]);
      part(null, 'bevel', graphite, [-.85, by + .05, bz + .22], [.2, .07, .07], [0, .3, 0]);
      part(null, 'drum', '#d9c08a', [-.78, by + .08, bz + .2], [.13, .05, .13], [Math.PI / 2, 0, .3]);
      part(null, 'bevel', steel, [-.45, by + .035, bz - .12], [.38, .06, .32], null, 'hardware');
      part(null, 'box', '#d9dde2', [-.45, by + .075, bz - .14], [.32, .012, .24], null, 'metal');
      fine(null, 'box', '#5df2a5', [-.45, by + .04, bz + .042], [.1, .03, .004], null, 'light');
      parcel(zone, -.45, by + .08, bz - .14, .22, .16, .2, .2, 3);
      laptop(zone, .0, by, bz + .02, Math.PI - .15, 1);
      part(null, 'drum', walnut, [.38, by + .015, bz + .05], [.22, .03, .22], null, 'wood');
      part(null, 'tube', '#f4efe6', [.38, by + .2, bz + .05], [.12, .32, .12], null, 'gloss');
      part(null, 'cone', pink, [.38, by + .44, bz + .05], [.12, .17, .12], null, 'gloss');
      for (let k = 0; k < 3; k++) part(null, 'box', violet, [.38 + Math.sin(k * 2.1) * .075, by + .09, bz + .05 + Math.cos(k * 2.1) * .075], [.02, .12, .07], [0, k * 2.1, 0]);
      fine(null, 'ball', cyan, [.38, by + .27, bz + .108], [.028, .028, .012], null, 'gloss');
      // Hand truck with two boxes on their way out.
      const truck = zone.in(zone.object(null, [1.05, 0, -2.6], .5));
      for (const side of [-1, 1]) {
        truck.rod(null, steel, [side * .2, .12, -.05], [side * .2, 1.35, -.22], .018, 'hardware');
        truck.part(null, 'drum', ink, [side * .27, .12, -.08], [.24, .07, .24], lying);
      }
      truck.rod(null, steel, [-.2, 1.35, -.22], [.2, 1.35, -.22], .018, 'hardware');
      truck.part(null, 'bevel', steel, [0, .03, .14], [.5, .03, .34], null, 'hardware');
      parcel(truck, 0, .05, .14, .42, .4, .34, 0, 0);
      parcel(truck, 0, .45, .12, .36, .3, .3, .1, 1);
      zone.block(1.05, -2.6, .7, .7);
      zone.person({ at: [.45, 0, -3.45], yaw: 2.95, pose: 'tablet', seed: 'publishing-release' });
      zone.person({ at: [-.6, 0, -3.1], yaw: .3, pose: 'talk', seed: 'publishing-packer' });
    },
  },

  knowledge: {
    glow: violet, look: [-1.7, -.55, .1, 1.5],
    text: ['Knowledge: guides, skills and reports', 'Three desks beside the reading nook', 'Bookcases, the archive and skill recipes'],
    build(s) {
      const { zone, part, high, fine, wz } = s, { rod } = zone;
      part(null, 'drum', '#5d7257', [-.1, .028, -1.85], [3.2, .02, 3.2], null, 'carpet');
      part(null, 'drum', '#8a9c7c', [-.1, .034, -1.85], [2.85, .022, 2.85], null, 'carpet');
      bookcase(zone, -1.72, wz + .22, 0, 1.85, 2.45);
      bookcase(zone, .18, wz + .22, 0, 1.85, 2.45);
      zone.block(-.77, wz + .22, 3.8, .45);
      // Library ladder on a brass rail.
      rod(null, brass, [-2.62, 2.22, wz + .5], [1.08, 2.22, wz + .5], .014, 'hardware');
      for (const x of [-2.6, -.77, 1.06]) rod(null, brass, [x, 2.22, wz + .5], [x, 2.22, wz + .4], .012, 'hardware');
      for (const side of [-1, 1]) rod(null, walnut, [-.75 + side * .2, .03, -3.2], [-.75 + side * .2, 2.26, wz + .5], .022, 'wood');
      for (let i = 1; i < 7; i++) {
        const k = i / 7.3, y = .03 + k * 2.23, z = -3.2 + k * (wz + 3.7);
        rod(null, walnut, [-.95, y, z], [-.55, y, z], .016, 'wood');
      }
      // Archive cabinet with labelled drawers, under the skill recipe board.
      const ax = 1.9, az = wz + .3;
      part(null, 'bevel', walnut, [ax, .7, az], [1.45, 1.24, .56], null, 'wood');
      part(null, 'box', graphite, [ax, .05, az], [1.35, .1, .48], null, 'hardware');
      part(null, 'bevel', '#e3ddd0', [ax, 1.34, az], [1.5, .04, .6], null, 'stone');
      for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) {
        const x = ax - .56 + c * .28, y = .25 + r * .29;
        part(null, 'bevel', (c + r) % 2 ? '#a0683f' : '#9b6239', [x, y, az + .275], [.25, .25, .03], null, 'wood');
        fine(null, 'bevel', brass, [x, y - .04, az + .298], [.09, .025, .02], null, 'hardware');
        fine(null, 'box', cream, [x, y + .05, az + .292], [.12, .05, .004]);
      }
      zone.block(ax, az, 1.5, .6);
      for (let i = 0; i < 2; i++) {
        part(null, 'bevel', ['#8c9a7d', '#c0a482'][i], [1.45 + i * .4, 1.46, az], [.36, .2, .42]);
        fine(null, 'box', cream, [1.45 + i * .4, 1.47, az + .212], [.2, .08, .004]);
      }
      s.picture('recipes', 1.9, 2.08, 1.4, .93, [768, 512], drawings.recipes, { rim: walnut, finish: 'wood' });
      // Reading nook: two armchairs, a side table and a floor lamp.
      armchair(zone, -1.1, -1.85, 1.15, '#6f7f68');
      armchair(zone, .95, -1.7, -1.2, '#8a6f58');
      zone.block(-1.1, -1.85, .9, .9);
      zone.block(.95, -1.7, .9, .9);
      roundTable(zone, -.1, -2.3, .34, .62, walnut);
      for (let i = 0; i < 3; i++) part(null, 'bevel', ['#416e5c', cream, '#7f5447'][i], [-.18, .66 + i * .04, -2.34], [.26, .035, .2], [0, i * .25, 0]);
      mug(zone.fine, .06, .645, -2.18, '#a9b797');
      part(null, 'drum', graphite, [-.1, .03, -3.1], [.4, .04, .4], null, 'hardware');
      rod(null, brass, [-.1, .03, -3.1], [-.1, 1.78, -3.1], .016, 'hardware');
      rod(null, brass, [-.1, 1.78, -3.1], [-.1, 1.88, -2.72], .014, 'hardware');
      part(null, 'taper', '#f1e2c4', [-.1, 1.72, -2.7], [.5, .34, .5], [Math.PI, 0, 0], 'fabric');
      part(null, 'ball', '#ffe2ae', [-.1, 1.64, -2.7], [.1, .08, .1], null, 'light');
      part(null, 'plane', '#ffb968', [-.1, 1.62, -2.44], [.95, .95, 1], null, 'glow');
      // Globe that turns slowly on a tilted axis.
      const gx = 2.15, gz = -2.45;
      for (let k = 0; k < 3; k++) rod(null, walnut, [gx, .64, gz], [gx + Math.sin(k * 2.1) * .3, .02, gz + Math.cos(k * 2.1) * .3], .022, 'wood');
      rod(null, brass, [gx, .6, gz], [gx, .74, gz], .02, 'hardware');
      part(null, 'ring', brass, [gx, 1.1, gz], [.39, .39, .8], [0, .4, .41], 'hardware');
      const globe = zone.object(null, [gx, 1.1, gz], 0, true), land = zone.in(globe);
      globe.rotation.order = 'ZYX';
      globe.rotation.z = .41;
      land.part(null, 'ball', '#4f86a8', [0, 0, 0], [.34, .34, .34], null, 'gloss');
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4, b = Math.sin(i * 1.7) * .9;
        land.part(null, 'ball', i % 2 ? '#8fae7c' : '#b9b077', [Math.cos(b) * Math.sin(a) * .262, Math.sin(b) * .262, Math.cos(b) * Math.cos(a) * .262], [.11 + i % 3 * .012, .1, .11]);
      }
      zone.animate(time => { globe.rotation.y = time * .25; });
      zone.block(gx, gz, .7, .7);
      plant(zone, 2.4, -1.25, 1.1, 4);
      zone.person({ at: [.95, 0, -1.7], yaw: -1.2, pose: 'sit-drink', seat: .57, seed: 'knowledge-reader' });
      zone.person({ at: [.55, 0, -3.4], yaw: 1.15, pose: 'listen', seed: 'knowledge-guest' });
      zone.person({ at: [1.4, 0, -3.0], yaw: -2.0, pose: 'talk', seed: 'knowledge-librarian' });
    },
  },

  // Departments that are not in the list above: a project wall and a small meeting corner.
  other: {
    glow: cyan, look: [-1.4, -1.5, -.2, 1.6],
    text: ['A team room with its own project wall', 'The team at work along the desks', 'Plans and progress on the project wall'],
    build(s) {
      const { zone, high, wz, room } = s;
      rug(zone, -.3, -2.6, 3.8, 2.2, room.carpet ?? '#5d6b7a', graphite);
      high(null, 'box', walnut, [-1.4, 1.85, wz + .015], [2.4, 1.4, .04], null, 'wood');
      high(null, 'plane', 'white', [-1.4, 1.85, wz + .04], [2.3, 1.3, 1], null, 'planning');
      wallScreen(zone.high, 1.25, 1.9, wz + .04, 0, 1.8, 1.0, 1);
      credenza(s, 1.25, 1.9);
      sofa(zone, -1.4, -3.75, 0, 2.3, '#5a6b8e', room.accent);
      roundTable(zone, -1.3, -2.6, .45, .55, walnut);
      armchair(zone, .2, -2.5, -1.2, '#6d5b8c');
      zone.block(-1.4, -3.75, 2.3, .9);
      zone.person({ at: [1.3, 0, -3.2], yaw: 2.9, pose: 'present', seed: room.id + '-host' });
      zone.person({ at: [.2, 0, -2.5], yaw: -1.2, pose: 'sit-talk', seat: .57, seed: room.id + '-guest' });
    },
  },
};
const themeOf = room => themes[room.name.toLowerCase()] ?? themes.other;

export default {
  type: 'department',
  mood: { lamp: '#ffdcae', glow: 7 },
  tour(room) {
    const { far, centre, first, end } = layout(room), theme = themeOf(room), at = x => centre + far * x;
    const [ex, ez, lx, ly] = theme.look;
    return [
      { eye: [room.doorway, 1.8, -3.55], look: [at(1.5), 1.2, -1.1], text: theme.text[0] },
      { eye: [at(-2.2), 1.8, end - .35], look: [at(1.9), 1.0, first + 1.4], text: theme.text[1] },
      { eye: [at(ex), 1.8, Math.min(ez, end - .05)], look: [at(lx), ly, -4.3], text: theme.text[2] },
    ];
  },
  build(room, kit, plan) {
    const W = room.width, H = room.height, theme = themeOf(room), accent = room.accent ?? brass;
    const seats = plan.seats.filter(seat => seat.room === room.id).map(seat => [seat.x - room.x, seat.z - room.z]);
    const { far, centre, half, end } = layout(room, seats);
    const zone = mirrored(kit.in(kit.object(null, [centre, 0, 0])), far);
    const { part } = zone, high = zone.high.part, fine = zone.fine.part;
    const back = -4.37, wz = back + .055;

    // Theme wall: walnut base, pale stone, and a dark band that carries the department sign.
    part(null, 'box', graphite, [0, .06, back], [half * 2, .12, .13], null, 'hardware');
    part(null, 'box', walnut, [0, .58, back], [half * 2, .93, .1], null, 'wood');
    for (let x = -half + .15; x < half - .05; x += .3) fine(null, 'box', '#6f4127', [x, .58, wz], [.012, .9, .006]);
    part(null, 'box', theme.glow, [0, 1.058, wz + .004], [half * 2 - .08, .024, .02], null, 'light');
    high(null, 'box', stone, [0, 1.87, back], [half * 2, 1.6, .1], null, 'stone');
    high(null, 'box', '#4b3226', [0, 2.89, back], [half * 2, .44, .12], null, 'wood');
    for (const y of [2.67, 3.115]) high(null, 'box', brass, [0, y, back], [half * 2, .018, .14], null, 'hardware');
    zone.high.decal(null, { key: 'dept-sign-' + room.id, size: [1024, 128], transparent: true, draw: signText(room.name, accent), at: [0, 2.89, wz + .012], scale: [Math.min(half * 2 - .4, 3.4), .42] });

    const picture = (name, x, y, w, h, size, draw, { lit = true, rim = graphite, finish = 'hardware', rate = 0 } = {}) => {
      high(null, 'box', rim, [x, y, wz + .015], [w + .08, h + .08, .04], null, finish);
      zone.high.decal(null, { key: name + '-' + room.id, size, draw, at: [x, y, wz + .038], scale: [w, h], lit, rate });
    };
    // With three rows of desks the zone is too shallow for the theme pieces, so the room keeps only the wall and its sign.
    if (end > -1.6) theme.build({ zone, room, part, high, fine, wz, H, end, accent, picture });

    // Lamps: pendants over the theme zone and a light line over every row of desks.
    for (const x of [-1.7, 0, 1.7]) pendant(zone, x, Math.min(-2.3, end - .5), H, 1.05, brass, .55);
    for (const z of new Set(seats.map(seat => seat[1]))) linearLamp(kit, 0, z + .35, H, Math.min(W - 1.8, 5.6));
    // Plants beside the door and in the front corners, felt panels on the solid side wall.
    plant(kit, -far * (W / 2 - .5), -3.95, 1.05, 2);
    for (const side of [-1, 1]) plant(kit, side * (W / 2 - .55), 4.0, 1.15 - side * .1, 5 + side);
    const solid = room.corner ? (room.order ? -far : 0) : far;
    if (solid) {
      for (let i = 0; i < 3; i++) kit.high.part(null, 'bevel', [accent, room.carpet ?? graphite, cream][i], [solid * (W / 2 - .13), 1.95, 1.0 + i * 1.02], [.06, 1.5, .9], null, 'fabric');
      kit.high.part(null, 'box', brass, [solid * (W / 2 - .12), 2.76, 2.02], [.03, .02, 3.1], null, 'hardware');
    }
  },
};
