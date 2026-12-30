import { chair, laptop, linearLamp, mug, palette, plant, planter, roundTable } from '../props.js';
import { blend, fill, layout, mirrored, signText, stroke, write } from './department.js';

// Workshop studio: a training room. The stage and the presentation wall stand in front of the
// corridor glass, the rows face them, and the aisle runs from the door along the writable wall
// to the coffee point at the back. Drawn for a door on the left, like the department rooms.
const { cream, graphite, ink, walnut, brass, steel, violet, cyan, pink, oak } = palette;
const lying = [0, 0, Math.PI / 2], facing = [Math.PI / 2, 0, 0];
const steps = ['Brief', 'Plan', 'Build', 'Check', 'Hand over'];

// The slide on the presentation wall. One step lights up at a time.
function slide(ctx, w, h, time) {
  fill(ctx, blend(ctx, 0, 0, w, h, '#141b44', '#0b1024'), 0, 0, w, h);
  write(ctx, 'NEXORA WORKSHOP', w * .06, h * .1, h * .05, '#8fe9f5', 'left', 700, 4);
  write(ctx, 'How a project moves', w * .06, h * .25, h * .13, 'white', 'left', 700);
  const now = Math.floor(time / 3) % steps.length;
  steps.forEach((name, i) => {
    const x = w * (.06 + i * .18), on = i === now;
    fill(ctx, on ? blend(ctx, x, 0, x + w * .16, 0, violet, pink) : 'rgba(255,255,255,.1)', x, h * .46, w * .16, h * .24, 18);
    write(ctx, String(i + 1), x + w * .025, h * .53, h * .06, on ? 'white' : '#8fe9f5', 'left', 700);
    write(ctx, name, x + w * .08, h * .61, h * .058, 'white', 'center', 600, 0, w * .14);
    if (i) stroke(ctx, '#8fe9f5', 5, [[x - w * .016, h * .56], [x - w * .006, h * .58], [x - w * .016, h * .6]]);
  });
  write(ctx, 'Every step is checked before the next one starts.', w * .06, h * .84, h * .052, '#c5cdf2', 'left', 500);
  write(ctx, (now + 1) + ' / ' + steps.length, w * .94, h * .84, h * .05, '#8fe9f5', 'right', 600);
}

// Notes left on the writable wall after a session.
function notes(ctx, w, h) {
  fill(ctx, '#fbfbf7', 0, 0, w, h);
  write(ctx, 'Today', w * .04, h * .14, h * .13, '#2c4f9e', 'left', 600);
  stroke(ctx, '#2c4f9e', 5, [[w * .04, h * .23], [w * .16, h * .23]]);
  ['1  Read the brief', '2  Split the work', '3  Review together'].forEach((line, i) => write(ctx, line, w * .04, h * (.38 + i * .17), h * .085, '#2b323c', 'left', 500));
  const ring = (x, y, name, tint) => {
    stroke(ctx, tint, 6, Array.from({ length: 26 }, (_, k) => [w * x + Math.cos(k * .26) * w * .07, h * y + Math.sin(k * .26) * h * .16]));
    write(ctx, name, w * x, h * y, h * .08, '#2b323c', 'center', 600);
  };
  ring(.47, .36, 'Idea', '#0b93ad');
  ring(.66, .62, 'Draft', '#d43f86');
  ring(.85, .34, 'Done', '#2f9e6b');
  stroke(ctx, '#3a3f4a', 5, [[w * .53, h * .44], [w * .6, h * .54]]);
  stroke(ctx, '#3a3f4a', 5, [[w * .72, h * .54], [w * .8, h * .44]]);
  for (let i = 0; i < 4; i++) fill(ctx, ['#f6dc7a', '#f7b0c6', '#a8ebf5', '#c9b6f5'][i], w * (.42 + i * .07), h * .8, w * .055, h * .13);
}

export default {
  type: 'workshop',
  mood: { lamp: '#ffdcae', glow: 8 },
  tour(room) {
    const { far, centre, half } = layout(room), at = x => centre + far * x;
    return [
      { eye: [room.doorway, 1.8, -3.55], look: [at(1.2), 1.2, .2], text: 'Workshop studio: rows facing the stage' },
      { eye: [at(-half - .7), 1.8, 2.75], look: [at(.2), 1.75, -4.3], text: 'The presentation wall from the back row' },
      { eye: [at(-half + .15), 1.8, -1.3], look: [-far * (room.width / 2 - .5), 1.35, 2.3], text: 'A writable wall and coffee at the back' },
    ];
  },
  build(room, kit) {
    const W = room.width, H = room.height, accent = room.accent ?? cyan;
    const { far, centre, half } = layout(room);
    const zone = mirrored(kit.in(kit.object(null, [centre, 0, 0])), far);
    const { part, rod } = zone, high = zone.high.part, fine = zone.fine.part;
    const back = -4.37, wz = back + .055, near = -(W / 2 + centre * far) + .08;       // near: the wall beside the door
    const stage = Math.min(half * 2 - .2, 8.5), deck = .22;

    // Presentation wall: walnut slats around a large screen, with felt panels and light lines.
    part(null, 'box', graphite, [0, .06, back], [half * 2, .12, .13], null, 'hardware');
    part(null, 'box', walnut, [0, .6, back], [half * 2, .96, .1], null, 'wood');
    high(null, 'box', '#8a5333', [0, 2.1, back], [half * 2, 2.04, .1], null, 'wood');
    high(null, 'box', brass, [0, 3.13, back], [half * 2, .02, .14], null, 'hardware');
    for (let x = -half + .14; x < half - .05; x += .28) zone.fine.part(null, 'box', '#5f3722', [x, 1.6, wz], [.014, 3.0, .006]);
    const sw = Math.min(stage - 1.5, 4.2), sh = sw * .47, sy = 1.88;
    high(null, 'box', ink, [0, sy, wz + .02], [sw + .12, sh + .12, .05], null, 'gloss');
    zone.high.decal(null, { key: 'workshop-slide-' + room.id, size: [1024, 512], draw: slide, at: [0, sy, wz + .048], scale: [sw, sh], rate: .5 });
    high(null, 'plane', accent, [0, sy, wz + .01], [sw + 1.6, sh + 1.3, 1], null, 'glow');
    for (const side of [-1, 1]) {
      const x = side * (sw / 2 + .16);
      high(null, 'box', side < 0 ? cyan : violet, [x, sy, wz + .01], [.03, sh + .1, .02], null, 'light');
      if (half - sw / 2 > .75) high(null, 'bevel', side < 0 ? '#4d6673' : '#59506e', [side * (sw / 2 + half - .05) / 2 + side * .1, sy, wz + .02], [half - sw / 2 - .45, sh + .1, .05], null, 'fabric');
      high(null, 'bevel', graphite, [side * (sw / 2 + .5), sy + sh / 2 - .12, wz + .1], [.2, .3, .16], null, 'hardware');
    }
    zone.high.decal(null, { key: 'workshop-sign-' + room.id, size: [1024, 96], transparent: true, draw: signText(room.name, '#fff1d6'), at: [0, 2.965, wz + .012], scale: [Math.min(3, half * 2 - .6), .28] });

    // Stage with a light line under its edge, a step, a lectern and the presenter.
    part(null, 'bevel', oak[1], [0, deck / 2, -3.6], [stage, deck, 1.42], null, 'parquet');
    part(null, 'box', brass, [0, deck - .015, -2.885], [stage - .1, .03, .012], null, 'hardware');
    part(null, 'box', accent, [0, .035, -2.875], [stage - .2, .03, .02], null, 'light');
    part(null, 'bevel', oak[4], [-stage / 2 + .75, .055, -2.72], [.9, .11, .34], null, 'parquet');
    zone.block(0, -3.6, stage, 1.42);
    const lx = stage / 2 - .75, lz = -3.3, lectern = zone.object(null, [lx, deck, lz], -.3), desk = zone.in(lectern);
    desk.part(null, 'bevel', walnut, [0, .52, 0], [.5, 1.04, .34], null, 'wood');
    desk.part(null, 'bevel', oak[0], [0, 1.08, -.03], [.66, .05, .5], [-.22, 0, 0], 'wood');
    desk.part(null, 'box', brass, [0, .92, .172], [.5, .02, .006], null, 'hardware');
    desk.rod(null, graphite, [.24, 1.1, .1], [.2, 1.38, -.02], .008, 'hardware');
    desk.part(null, 'ball', ink, [.2, 1.39, -.03], [.022, .03, .022]);
    zone.decal(lectern, { key: 'workshop-lectern', size: [256, 64], transparent: true, draw: signText('Nexora', '#e9cf9c'), at: [0, .72, .173], scale: [.4, .1] });
    laptop(desk, 0, 1.1, -.03, Math.PI, 1);
    zone.person({ at: [stage / 2 - 1.95, deck, -3.4], yaw: -.3, pose: 'present', seed: 'workshop-trainer' });
    plant(zone, stage / 2 - .28, -4.0, .8, 3, deck);
    // Stage lights on a rail under the ceiling.
    const lights = zone.ceiling;
    lights.rod(null, graphite, [-stage / 2 + .3, H - .28, -2.3], [stage / 2 - .3, H - .28, -2.3], .02, 'hardware');
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * stage / 5.4;
      lights.rod(null, graphite, [x, H - .28, -2.3], [x, H, -2.3], .01, 'hardware');
      lights.part(null, 'tube', graphite, [x, H - .4, -2.36], [.14, .22, .14], [-.6, 0, 0], 'hardware');
      lights.part(null, 'tube', '#fff1cf', [x, H - .485, -2.42], [.11, .01, .11], [-.6, 0, 0], 'light');
    }

    // Three rows of seats. A narrow room keeps one aisle beside the door; a wide one gets a second in the middle.
    const count = Math.max(3, Math.min(9, Math.floor((half * 2 - .9) / .88))), gap = count > 6 ? 1.1 : 0;
    const right = half - .7, spots = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < count; i++) {
      const x = right - (count - 1 - i) * .88 - (i < count / 2 ? gap : 0), z = -1.25 + row * 1.2;
      chair(zone, x, z, Math.PI, row === 1 ? '#56707d' : '#4b5a72');
      if ((i + row) % 3 === 0) part(null, 'bevel', oak[3], [x + .3, .9, z - .2], [.3, .03, .26], null, 'wood');
      spots.push([x, z]);
    }
    zone.block(right - (count - 1) * .44 - gap / 2, -.05, (count - 1) * .88 + gap + .7, 3.2);
    const poses = ['sit', 'sit-type', 'sit', 'sit-talk', 'sit', 'sit', 'sit-type', 'sit-talk'];
    [1, 3, 5, 7, 9, 10, 12, 14].filter(seat => seat < spots.length).forEach((seat, i) => {
      const [x, z] = spots[seat];
      zone.person({ at: [x, 0, z], yaw: Math.PI + (i % 3 - 1) * .12, pose: poses[i], seat: .66, seed: 'workshop-guest-' + i });
    });
    for (const seat of [0, 6, 11]) if (seat < spots.length) {
      part(null, 'bevel', ['#7f5447', '#3f4658', '#8c9a7d'][seat % 3], [spots[seat][0] - .36, .19, spots[seat][1] + .1], [.14, .34, .4]);
      fine(null, 'loop', graphite, [spots[seat][0] - .36, .37, spots[seat][1] + .1], [.07, .06, .1], [0, Math.PI / 2, 0]);
    }

    // Writable wall beside the aisle.
    const length = 3.4, mid = .35, board = near + .04;
    high(null, 'box', '#c9ced4', [board - .015, 1.75, mid], [.04, 1.5, length + .1], null, 'hardware');
    zone.high.decal(null, { key: 'workshop-notes-' + room.id, size: [1024, 440], lit: true, draw: notes, at: [board + .012, 1.75, mid], scale: [length, 1.42], rotation: [0, Math.PI / 2, 0] });
    part(null, 'bevel', '#c9ced4', [board + .04, .99, mid], [.1, .03, length], null, 'hardware');
    for (let i = 0; i < 5; i++) fine(null, 'tube', [cyan, violet, pink, graphite, '#2f9e6b'][i], [board + .05, 1.022, mid - 1.2 + i * .12], [.024, .13, .024], facing);
    fine(null, 'bevel', '#59606c', [board + .05, 1.03, mid + 1.2], [.06, .04, .16]);

    // Coffee point in the back corner.
    const cz = 3.3, cx = near + .33, top = .96;
    part(null, 'bevel', walnut, [cx, .5, cz], [.58, .86, 2.1], null, 'wood');
    part(null, 'box', graphite, [cx, .05, cz], [.5, .1, 2.0], null, 'hardware');
    part(null, 'bevel', '#e3ddd0', [cx, top - .02, cz], [.64, .05, 2.16], null, 'stone');
    for (let i = 0; i < 3; i++) fine(null, 'tube', brass, [cx + .295, .78, cz - .7 + i * .7], [.014, .16, .014], facing, 'hardware');
    high(null, 'bevel', walnut, [near + .13, 1.75, cz], [.26, .04, 2.0], null, 'wood');
    for (let i = 0; i < 6; i++) zone.high.part(null, 'taper', i % 2 ? cream : '#cfe8f2', [near + .14, 1.83, cz - .8 + i * .3], [.11, .12, .11], null, i % 2 ? 'solid' : 'gloss');
    zone.block(cx, cz, .64, 2.16);
    part(null, 'bevel', graphite, [cx - .04, top + .24, cz - .6], [.4, .48, .5], null, 'hardware');
    part(null, 'bevel', steel, [cx + .14, top + .03, cz - .6], [.2, .04, .36], null, 'metal');
    for (const dz of [-.1, .1]) part(null, 'tube', brass, [cx + .14, top + .26, cz - .6 + dz], [.035, .1, .035], null, 'metal');
    fine(null, 'box', accent, [cx + .165, top + .4, cz - .6], [.004, .03, .3], null, 'light');
    for (const dz of [-.1, .1]) rod(null, ink, [cx + .14, top + .2, cz - .6 + dz], [cx + .3, top + .17, cz - .6 + dz * 1.6], .014);
    rod(null, steel, [cx + .14, top + .34, cz - .38], [cx + .2, top + .1, cz - .36], .008, 'metal');
    for (let i = 0; i < 3; i++) part(null, 'taper', cream, [cx - .06, top + .53, cz - .74 + i * .14], [.1, .1, .1]);
    part(null, 'box', brass, [cx - .04, top + .485, cz - .6], [.42, .012, .52], null, 'hardware');
    mug(zone.fine, cx + .14, top + .05, cz - .5, cream, .8);
    for (let i = 0; i < 4; i++) part(null, 'taper', cream, [cx + .05, top + .06 + i * .035, cz - .15], [.12, .12, .12]);
    for (let i = 0; i < 3; i++) mug(zone.fine, cx + .1, top, cz + .08 + i * .16, [cream, accent, '#d9a38f'][i], .85);
    part(null, 'drum', '#cfe8f2', [cx, top + .2, cz + .72], [.26, .38, .26], null, 'glass');
    part(null, 'drum', '#9fd6e8', [cx, top + .14, cz + .72], [.23, .24, .23], null, 'water');
    part(null, 'drum', brass, [cx, top + .4, cz + .72], [.28, .03, .28], null, 'metal');
    fine(null, 'tube', brass, [cx + .15, top + .06, cz + .72], [.03, .05, .03], lying, 'metal');
    part(null, 'dome', walnut, [cx - .02, top + .11, cz + .36], [.16, .1, .16], [Math.PI, 0, 0], 'wood');
    for (let i = 0; i < 4; i++) part(null, 'ball', ['#e0a04a', '#c9503f', '#8fae5c', '#e6c24f'][i], [cx - .02 + Math.sin(i * 1.7) * .06, top + .1 + (i === 3 ? .05 : 0), cz + .36 + Math.cos(i * 1.7) * .06], [.05, .05, .05]);
    zone.person({ at: [cx + .8, 0, cz + .55], yaw: -1.9, pose: 'talk', seed: 'workshop-host' });
    // A standing table and greenery along the glass front.
    roundTable(zone, right - 1.0, 3.0, .42, 1.1, cream);
    mug(zone.fine, right - 1.1, 1.125, 3.05, accent, .85);
    mug(zone.fine, right - .88, 1.125, 2.92, cream, .85);
    part(null, 'bevel', ink, [right - 1.0, 1.135, 3.18], [.26, .016, .18], [0, .3, 0], 'gloss');
    zone.block(right - 1.0, 3.0, .84, .84);
    planter(zone, .3, 4.12, Math.min(half * 2 - 1.4, 6), .42, .5);
    plant(zone, half - .5, 2.2, 1.15, 6);

    for (let row = 0; row < 3; row++) linearLamp(zone, 0, -1.25 + row * 1.2, H, Math.min(half * 2 - .6, 7));
    linearLamp(zone, near + 1.3, .9, H, 5.2, Math.PI / 2, '#fff3dc');
  },
};
