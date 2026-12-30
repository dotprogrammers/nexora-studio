import * as THREE from 'three';
import { variation } from '../variation.js';
import { mug, plant } from './props.js';

// The agents on the roster: one desk and one seated person for each of them.
const warmWhite = '#efe6d1';
const graphite = '#283730';
const darkMetal = '#172521';
const oak = ['#d4a473', '#deaf7e', '#d7a271', '#d9a977', '#c99465'];
const skinTones = ['#f1c5a5', '#ba8257', '#8e5c43', '#cda17d', '#d8956a', '#694637', '#ecd0b6'];
const hairTones = ['#272725', '#40322b', '#271f20', '#825233', '#403535', '#282c30', '#ddd4c8'];
const jackets = ['#557cad', '#c96951', '#74966b', '#a6654d', '#6c6c9c', '#418674', '#c48e53', '#a5779b', '#4f8494', '#c0a482', '#afb9ad'];
function desk(kit, bench, accent, index, yaw) {
  const { part, rod, object } = kit;
  const { part: fine, rod: fineRod } = kit.fine;
  const wood = oak[index % oak.length];
  part(bench, 'plane', 'white', [0, .044, .31], [2.10, 2.04, 1], [-Math.PI / 2, 0, 0], 'contact');
  part(bench, 'bevel', wood, [0, 1.005, .63], [1.65, .103, .89], null, 'wood');
  part(bench, 'bevel', '#b1714b', [0, 1.011, 1.08], [1.613, .066, .025], null, 'wood');
  part(bench, 'box', accent, [0, 1.024, 1.095], [1.51, .013, .008]);
  for (const side of [-1, 1]) {
    part(bench, 'bevel', graphite, [side * .72, .54, .63], [.065, .86, .64]);
    part(bench, 'bevel', darkMetal, [side * .72, .072, .64], [.197, .064, .83]);
  }
  part(bench, 'bevel', '#4d4840', [0, .842, .95], [1.39, .154, .054]);
  const tower = index % 2 ? -.52 : .52;
  part(bench, 'bevel', darkMetal, [tower, .43, .71], [.29, .62, .49]);
  part(bench, 'bevel', graphite, [tower, .43, .965], [.257, .579, .026]);
  for (let j = 0; j < 5; j++) {
    fine(bench, 'box', '#68726b', [tower, .28 + j * .027, .98], [.146, .007, .003]);
  }
  part(bench, 'ball', '#8ad5b1', [tower, .613, .98], [.013, .013, .006], null, 'light');

  // Slightly swivel the display away from the center aisle so its lit face reads in orbit.
  const screenX = index % 2 ? .12 : -.19;
  const monitor = object(bench, [screenX, 0, .88], Math.sign(yaw) * .34);
  part(monitor, 'bevel', darkMetal, [0, 1.066, -.04], [.35, .032, .223]);
  rod(monitor, '#889b93', [0, 1.08, .038], [0, 1.34, .060], .033, 'hardware');
  const display = object(monitor, [0, 1.404, .018]);
  display.rotation.x = -.09;
  part(display, 'bevel', darkMetal, [0, 0, 0], [.793, .478, .055]);
  part(display, 'bevel', '#4d5f57', [0, .016, .033], [.705, .375, .017]);
  for (let vent = 0; vent < 7; vent++) {
    fine(display, 'box', '#242f2d', [0, .118 + vent * .010, .044], [.164, .003, .006]);
  }
  part(display, 'plane', 'white', [0, .012, -.031], [.742, .415, 1], [0, Math.PI, 0], 'screen' + index % 3);
  part(display, 'ball', '#63a58d', [.30, -.204, -.03], [.018, .009, .006], null, 'light');

  part(bench, 'bevel', '#70887b', [0, 1.066, .498], [.84, .016, .326]);
  part(bench, 'bevel', '#d7d2b9', [0, 1.081, .48], [.475, .022, .166]);
  for (let row = 0; row < 4; row++) for (let key = 0; key < 11; key++) {
    fine(bench, 'box', key === 0 && row === 0 ? '#db8c5d' : row % 2 ? '#a6afa1' : '#b9c0ac',
      [(key - 5) * .039, 1.098, .423 + row * .035], [.030, .013, .025]);
  }
  part(bench, 'ball', '#dbdccb', [.34, 1.082, .50], [.059, .027, .080]);
  fine(bench, 'box', '#88857a', [.34, 1.106, .518], [.012, .009, .032]);

  if (index % 4 === 0) {
    const tabletX = .466;
    const tablet = object(bench, [tabletX, 1.19, .89], -.26);
    tablet.rotation.x = .22;
    part(tablet, 'bevel', '#171f24', [0, 0, 0], [.274, .228, .027]);
    part(tablet, 'plane', 'white', [0, .004, -.015], [.246, .199, 1], [0, Math.PI, 0], 'screen2');
  } else if (index % 4 === 1) {
    for (let j = 0; j < 4; j++) part(bench, 'box', [accent, '#cc8359', '#518a76', '#d0b588'][j],
      [.475 + j * .035, 1.068 + j * .008, .906], [.145, .014, .19], [0, j * .19, 0]);
  } else plant(kit.in(bench), .596, .91, .248, index, 1.06);
  const book = object(bench, [-.53, 1.061, .593], -.22);
  part(book, 'bevel', index % 3 ? accent : '#b86d51', [0, .012, 0], [.249, .023, .279]);
  part(book, 'box', '#eee5cc', [0, .028, 0], [.213, .013, .246]);
  for (let j = 0; j < 4; j++) {
    fine(book, 'box', '#c5b799', [.012, .037, -.051 + j * .032], [.128 - j % 3 * .017, .002, .004]);
  }
  fineRod(book, '#495149', [.073, .044, -.091], [.096, .044, .08], .006);
  mug(kit.in(bench).fine, -.66, 1.056, .905, index % 2 ? warmWhite : '#cf7952', .82);
}

export function colleague(kit, { x, z, accent }, id, index) {
  const { part, rod, object } = kit;
  const { part: fine } = kit.fine;
  const seed = variation(id);
  const pick = (palette, divisor) => palette[Math.floor(seed / divisor) % palette.length];
  const skin = pick(skinTones, 1);
  const hair = pick(hairTones, 7);
  const jacket = pick(jackets, 53);
  const trousers = seed % 2 ? '#535967' : graphite;
  const shoes = seed % 3 ? '#31343b' : '#ded0ba';
  const stationYaw = [1.27, -1.29, 1.52, -1.46][index % 4];
  const deskX = x - Math.sin(stationYaw) * .32;
  const deskZ = z + .32 - Math.cos(stationYaw) * .32;
  const bench = object(null, [deskX, 0, deskZ], stationYaw);
  desk(kit, bench, accent, index, stationYaw);

  part(bench, 'tube', graphite, [0, .343, -.09], [.123, .5, .123]);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * .4;
    const caster = [Math.sin(angle) * .34, .10, Math.cos(angle) * .34 - .09];
    rod(bench, graphite, [0, .19, -.09], caster, .024);
    part(bench, 'ball', graphite, caster, [.045, .04, .047]);
  }
  part(bench, 'bevel', darkMetal, [0, .628, -.115], [.69, .12, .59]);
  part(bench, 'ball', '#586668', [0, .69, -.09], [.347, .073, .27]);
  part(bench, 'bevel', darkMetal, [0, 1.0, -.385], [.68, .63, .095], [.11, 0, 0]);
  part(bench, 'bevel', '#4a6055', [0, 1.018, -.325], [.60, .56, .047], [.11, 0, 0]);
  for (let strip = 0; strip < 7; strip++) {
    part(bench, 'box', '#597062', [(strip - 3) * .069, 1.005, -.431], [.021, .48, .013], [.11, 0, 0]);
  }

  // The person has a separate group, so the desk can stay when they are filtered out.
  const body = object(bench);
  const width = .96 + (seed % 9) * .016;
  for (const side of [-1, 1]) {
    rod(bench, graphite, [side * .35, .63, -.24], [side * .375, .85, -.16], .025);
    part(bench, 'bevel', '#485950', [side * .376, .88, -.09], [.12, .055, .36]);
    rod(body, trousers, [side * .145, .727, -.115], [side * .19, .629, .285], .113 * width);
    rod(body, trousers, [side * .19, .629, .285], [side * .18, .19, .335], .091 * width);
    part(body, 'ball', shoes, [side * .18, .135, .414], [.095, .084, .174]);
    part(body, 'box', '#938b7f', [side * .18, .071, .422], [.166, .028, .237]);
  }

  part(body, 'ball', jacket, [0, .994, -.10], [.277 * width, .322, .174]);
  part(body, 'ball', jacket, [0, 1.149, -.10], [.287 * width, .179, .17]);
  const collar = seed % 3 === 0 ? warmWhite : '#a0a69e';
  part(body, 'ball', collar, [0, 1.254, .025], [.093, .047, .038]);
  part(body, 'box', collar, [0, 1.197, .068], [.037, .099, .016], [-.25, 0, 0]);
  part(body, 'tube', skin, [0, 1.323, -.069], [.137, .148, .138]);
  part(body, 'box', accent, [.125, 1.12, .065], [.063, .034, .018], [0, -.12, 0]);
  const forearms = [];
  for (const side of [-1, 1]) {
    const shoulder = [side * .251 * width, 1.174, -.083];
    const elbow = [side * .271, .986, .145];
    part(body, 'ball', jacket, shoulder, [.121 * width, .139, .105]);
    rod(body, jacket, shoulder, elbow, .083 * width);
    const arm = object(body, elbow, 0, true);
    if (seed % 4 !== 1) {
      rod(arm, jacket, [0, 0, 0], [-side * .064, .046, .139], .064);
      rod(arm, collar, [-side * .058, .042, .128], [-side * .069, .049, .150], .062);
    }
    rod(arm, skin, [0, 0, 0], [-side * .13, .098, .263], .051);
    part(arm, 'ball', skin, [-side * .143, .106, .287], [.06, .032, .072]);
    for (let digit = 0; digit < 4; digit++) {
      fine(arm, 'ball', skin, [-side * .143 + (digit - 1.5) * .023, .102, .335], [.013, .014, .040 - digit * .003]);
    }
    forearms.push(arm);
  }

  const height = 1.536 + (seed % 7) * .014;
  const yaw = (index % 2 ? -.19 : .20) + (seed % 5 - 2) * .05;
  const head = object(body, [0, height, -.055], yaw, true);
  part(head, 'ball', skin, [0, 0, 0], [.17 * width, .208, .161]);
  part(head, 'ball', skin, [0, -.067, .090], [.139 * width, .126, .106]);
  for (const side of [-1, 1]) {
    part(head, 'ball', skin, [side * .17 * width, -.033, -.003], [.035, .065, .04]);
    fine(head, 'ball', '#e0cfc1', [side * .064, .027, .169], [.028, .014, .018]);
    fine(head, 'ball', '#424542', [side * .061, .025, .185], [.013, .014, .009]);
    fine(head, 'ball', '#2c2421', [side * .059, .024, .191], [.007, .009, .004]);
    fine(head, 'ball', '#e5d8c6', [side * .059 - .004, .030, .194], [.003, .004, .003]);
    fine(head, 'ball', '#af7760', [side * .174 * width, -.038, .026], [.018, .034, .011]);
    part(head, 'box', hair, [side * .064, .066, .168], [.063, .013, .013], [0, 0, side * .10]);
  }
  part(head, 'ball', skin, [0, -.026, .177], [.035, .047, .045]);
  part(head, 'ball', '#945b50', [0, -.092, .187], [.040, .010, .016]);
  fine(head, 'ball', '#6d483f', [0, -.091, .201], [.030, .004, .007]);
  const style = Math.floor(seed / 83) % 6;
  part(head, 'ball', hair, [0, style === 4 ? .15 : .12, -.052], [.178 * width, style === 4 ? .087 : .128, .168]);
  part(head, 'ball', hair, [0, .023, -.107], [.172 * width, .153, .099]);
  if (style === 0 || style === 2) {
    part(head, 'ball', hair, [.112, .098, -.167], [.101, .105, .103]);
    part(head, 'ball', hair, [-.141, .018, -.055], [.047, .148, .088]);
  }
  if (style === 1 || style === 5) {
    for (let h = 0; h < 5; h++) {
      part(head, 'ball', hair, [-.121 + h * .055, .164 + Math.sin(h / 2) * .037, .041], [.059, .069, .11]);
    }
  }
  if (style === 2 || style === 3) {
    for (const side of [-1, 1]) {
      part(head, 'ball', hair, [side * .127, -.073, -.073], [.065, .159, .093]);
    }
  }
  if (style === 5) {
    part(head, 'ball', hair, [0, -.113, .093], [.120, .065, .106]);
    part(head, 'ball', skin, [0, -.084, .177], [.072, .029, .024]);
  }
  if (seed % 4 === 0) {
    for (const side of [-1, 1]) {
      part(head, 'loop', graphite, [side * .066, .028, .184], [.058, .038, .033]);
    }
    part(head, 'box', graphite, [0, .032, .193], [.029, .012, .017]);
  } else if (seed % 5 === 0) {
    for (const side of [-1, 1]) {
      part(head, 'ball', graphite, [side * .188, -.012, 0], [.044, .069, .060]);
    }
    rod(head, graphite, [.188, -.036, .016], [.132, -.101, .163], .013);
  }

  return {
    x, z, deskX, deskZ, stationYaw, body, head, yaw, forearms, phase: (seed % 4096) / 651,
    anchor: new THREE.Vector3(deskX - Math.sin(stationYaw) * .055, height + .24, deskZ - Math.cos(stationYaw) * .055),
  };
}


export function animateAgents(people, elapsed, isWorking) {
  people.forEach(({ head, yaw, forearms, phase }, index) => {
    const working = isWorking(index);
    const glance = Math.sin(elapsed * (working ? 1.17 : .65) + phase);
    const attention = Math.max(0, Math.sin(elapsed * .79 + phase)) ** 7;
    head.rotation.y = yaw + glance * (working ? .11 : .25) + attention * (index % 2 ? -.19 : .19);
    head.rotation.x = (working ? .16 : -.027) + .043 * Math.sin(elapsed * 2.05 + phase) + attention * .046;
    head.rotation.z = -.025 + Math.sin(elapsed * 1.60 + phase) * .032;
    forearms.forEach((arm, side) => {
      arm.rotation.x = working ? .045 + Math.sin(elapsed * (13 + index % 4) + phase + side * 2.7) * .14 : .15;
      arm.rotation.y = working ? .039 * Math.sin(elapsed * 6 + phase + side) : (side ? .29 : -.29);
      arm.rotation.z = working ? .028 * Math.sin(elapsed * 10 + phase + side * 2.1) : (side ? -.09 : .09);
    });
  });
}
