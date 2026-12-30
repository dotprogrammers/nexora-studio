import { createGrounds } from './grounds.js';
import { createLandscape } from './landscape.js';
import { createLife } from './life.js';
import { createLifts } from './lifts.js';
import { storeyShell } from './shell.js';
import assistant from './rooms/assistant.js';
import board from './rooms/board.js';
import cafe from './rooms/cafe.js';
import ceo from './rooms/ceo.js';
import department from './rooms/department.js';
import executives from './rooms/executives.js';
import forecourt from './rooms/forecourt.js';
import gallery from './rooms/gallery.js';
import gaming from './rooms/gaming.js';
import gate from './rooms/gate.js';
import hall from './rooms/hall.js';
import lounge from './rooms/lounge.js';
import noc from './rooms/noc.js';
import power from './rooms/power.js';
import reception from './rooms/reception.js';
import security from './rooms/security.js';
import servers from './rooms/servers.js';
import terrace from './rooms/terrace.js';
import vr from './rooms/vr.js';
import wellness from './rooms/wellness.js';
import workshop from './rooms/workshop.js';

// Every file in rooms/ describes one type of room.
const rooms = [
  assistant, board, cafe, ceo, department, executives, forecourt, gallery, gaming, gate, hall,
  lounge, noc, power, reception, security, servers, terrace, vr, wellness, workshop,
];

export const parts = {
  shell: storeyShell, grounds: createGrounds, landscape: createLandscape, lifts: createLifts, life: createLife,
  rooms: Object.fromEntries(rooms.map(room => [room.type, room])),
};
