import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const EMBER = '#ff792f';
const MINT = '#a8e2cf';
const DEFAULT_LABELS = ['Strategy', 'Design', 'Development', 'Research', 'Quality', 'Operations'];

// All artwork is generated locally. No models, fonts or network requests are needed.
function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function screenTexture(index) {
  return canvasTexture(640, 384, (c, w, h) => {
    c.fillStyle = '#142323'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#243635'; c.fillRect(0, 0, w, 30);
    ['#ff795f', '#e9ba6b', '#98ceb7'].forEach((color, i) => {
      c.fillStyle = color; c.beginPath(); c.arc(17 + i * 17, 15, 4, 0, Math.PI * 2); c.fill();
    });
    c.fillStyle = '#1a2c2a'; c.fillRect(0, 30, 108, h);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i === index ? '#54736b' : '#3a514c';
      c.fillRect(14 + (i % 3) * 5, 53 + i * 25, 66 - (i % 2) * 14, 5);
    }
    if (index % 3 === 1) {
      c.fillStyle = '#e4d9bd'; c.fillRect(132, 54, 480, 304);
      c.fillStyle = '#234b42'; c.fillRect(154, 77, 436, 72);
      c.fillStyle = '#e78552'; c.beginPath(); c.arc(515, 113, 23, 0, 7); c.fill();
      [0, 1, 2].forEach(i => {
        c.fillStyle = ['#c4c8ad', '#c4a67c', '#d0bd9e'][i]; c.fillRect(154 + i * 149, 171, 137, 120);
        c.fillStyle = '#34564a'; c.fillRect(163 + i * 149, 306, 111, 7);
        c.fillStyle = '#85927b'; c.fillRect(163 + i * 149, 323, 74, 5);
      });
    } else if (index % 3 === 2) {
      c.fillStyle = '#a8e2cf'; c.font = 'bold 29px monospace'; c.fillText('72.8%', 140, 86);
      c.fillStyle = '#66867b'; c.fillRect(140, 102, 125, 5);
      for (let i = 0; i < 12; i++) {
        const bh = 35 + ((i * 29 + index * 13) % 135);
        c.fillStyle = i > 8 ? '#ff9255' : '#699b88'; c.fillRect(140 + i * 38, 295 - bh, 24, bh);
      }
      c.strokeStyle = '#3a514c'; c.lineWidth = 1;
      [140, 190, 240, 295].forEach(y => { c.beginPath(); c.moveTo(131, y); c.lineTo(612, y); c.stroke(); });
      c.fillStyle = '#77958a'; c.fillRect(141, 331, 340, 6);
    } else {
      const colors = ['#83c7ab', '#d4b780', '#86a8b4', '#bb9bb6', '#708b80'];
      for (let row = 0; row < 17; row++) {
        c.fillStyle = '#4e6b60'; c.fillRect(126, 53 + row * 17, 12, 3);
        let x = 155 + (row % 4) * 17;
        for (let j = 0; j < 3 + row % 3; j++) {
          c.fillStyle = colors[(row + j + index) % colors.length];
          const width = 24 + ((row * 31 + j * 13) % 67);
          c.fillRect(x, 53 + row * 17, width, 5); x += width + 10;
        }
      }
    }
    c.fillStyle = '#75b49a'; c.fillRect(0, h - 12, w, 12);
  });
}

function buildOffice(host, onSelect, initialLabels, initialActive) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    host.setAttribute('aria-label', 'The interactive office requires WebGL.');
    return { dispose() {}, select() {}, labels() {} };
  }
  const mobile = matchMedia('(max-width: 700px)').matches;
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.4 : 1.8));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;outline:none;';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Interactive office. Use left and right arrows to explore six workstations; Enter to select.');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 8, -8, .1, 100);
  camera.position.set(16, 17.5, 21);
  camera.lookAt(0, 1, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentScene = new RoomEnvironment();
  const environment = pmrem.fromScene(environmentScene, .04);
  scene.environment = environment.texture;
  scene.environmentIntensity = .42;
  environmentScene.dispose();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight('#e7f3ec', '#564235', 2.2));
  const sun = new THREE.DirectionalLight('#ffe4c1', 4.4);
  sun.position.set(-3, 13, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 11, bottom: -10, near: .5, far: 35 });
  sun.shadow.normalBias = .025;
  sun.shadow.bias = -.00015;
  sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#bbdcd2', 1.1);
  fill.position.set(8, 6, -7); scene.add(fill);

  const staticRoot = new THREE.Group();
  const living = new THREE.Group();
  scene.add(staticRoot, living);
  const geo = {
    box: new THREE.BoxGeometry(1, 1, 1),
    round: new RoundedBoxGeometry(1, 1, 1, 2, .10),
    sphere: new THREE.SphereGeometry(1, 16, 12),
    cylinder: new THREE.CylinderGeometry(.5, .5, 1, 16),
    cone: new THREE.ConeGeometry(.5, 1, 12),
    plane: new THREE.PlaneGeometry(1, 1),
    torus: new THREE.TorusGeometry(1, .15, 6, 20),
  };
  const materials = new Map();
  function mat(color, roughness = .7, metalness = 0, extra = {}) {
    const key = JSON.stringify([color, roughness, metalness, extra]);
    if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));
    return materials.get(key);
  }
  const charcoal = mat('#262f2d', .65), dark = mat('#172220', .55), black = mat('#131b1a', .5);
  const cream = mat('#e9dfc8', .86), wall = mat('#c8c6af', .93), walnut = mat('#866246', .6);
  const gold = mat('#c7a56a', .32, .65), silver = mat('#8e9a94', .4, .7);
  const orange = mat(EMBER, .5), mint = mat(MINT, .5);
  const woodTex = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#aa8560'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 650; i++) {
      c.strokeStyle = i % 3 ? 'rgba(58,34,20,.045)' : 'rgba(248,221,174,.08)';
      c.lineWidth = 1 + i % 2; c.beginPath();
      const y = (i * 71.3) % h;
      c.moveTo(0, y); c.bezierCurveTo(145, y + (i % 13) * 2, 290, y - (i % 9) * 3, w, y + i % 7); c.stroke();
    }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(1, 2);
  const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: .68, color: '#d1b58c' });
  function mesh(parent, shape, material, pos, scale, rotation, cast = true) {
    const m = new THREE.Mesh(typeof shape === 'string' ? geo[shape] : shape, material);
    if (pos) m.position.set(...pos);
    if (scale) m.scale.set(...scale);
    if (rotation) m.rotation.set(...rotation);
    m.castShadow = cast; m.receiveShadow = true;
    parent.add(m); return m;
  }
  const box = (p, m, pos, scale, r, cast) => mesh(p, 'round', m, pos, scale, r, cast);
  function rod(parent, a, b, radius, material) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const part = mesh(parent, 'cylinder', material, start.clone().add(end).multiplyScalar(.5).toArray(), [radius * 2, start.distanceTo(end), radius * 2]);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
    return part;
  }
  function ball(parent, material, pos, scale) { return mesh(parent, 'sphere', material, pos, scale); }

  // The thick floating slab and fine parquet establish the architectural cutaway.
  box(staticRoot, dark, [0, -.28, 0], [14.45, .48, 10.45], null, false);
  box(staticRoot, gold, [0, -.065, 0], [14.18, .035, 10.18], null, false);
  box(staticRoot, walnut, [0, -.03, 0], [14.1, .08, 10.1], null, false);
  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 7; col++) {
      const x = -6 + col * 2;
      mesh(staticRoot, 'box', wood, [x, .024, -4.75 + row * .5], [1.984, .032, .483], null, false);
    }
  }
  // Open on the two sides nearest the viewer; the window has a tangible frame.
  box(staticRoot, wall, [0, 1.97, -5.02], [14.2, 3.9, .17], null, false);
  box(staticRoot, wall, [-7.02, 1.97, 0], [.17, 3.9, 10.1], null, false);
  box(staticRoot, dark, [0, .22, -4.9], [14, .37, .08]);
  box(staticRoot, dark, [-6.91, .22, 0], [.08, .37, 10]);
  box(staticRoot, cream, [0, 3.93, -5.02], [14.3, .1, .24]);
  box(staticRoot, cream, [-7.02, 3.93, 0], [.24, .1, 10.2]);
  const warmLight = mat('#ffe2a1', .6, 0, { emissive: '#ffc87c', emissiveIntensity: 1.5 });
  box(staticRoot, warmLight, [0, 3.79, -4.91], [13.7, .035, .035], null, false);
  box(staticRoot, warmLight, [-6.91, 3.79, 0], [.035, .035, 9.7], null, false);
  const windowGlass = mat('#a3beb3', .3, .16, { emissive: '#8cbaa9', emissiveIntensity: .18 });
  box(staticRoot, dark, [-1.6, 2.3, -4.89], [8.65, 2.45, .14]);
  box(staticRoot, windowGlass, [-1.6, 2.3, -4.795], [8.38, 2.18, .035]);
  // Skyline behind glazing, desaturated and quiet enough to keep the desks central.
  for (let i = 0; i < 20; i++) {
    const bh = .2 + (i * .173) % .8;
    box(staticRoot, mat(i % 2 ? '#86a99c' : '#92b1a3'), [-5.58 + i * .417, 1.22 + bh / 2, -4.75], [.3, bh, .018], null, false);
  }
  [-5.83, -3.72, -1.6, .52, 2.63].forEach(x => box(staticRoot, charcoal, [x, 2.3, -4.69], [.055, 2.37, .07]));
  box(staticRoot, charcoal, [-1.6, 2.3, -4.68], [8.57, .045, .08]);
  box(staticRoot, wood, [-1.6, 1.07, -4.7], [8.9, .12, .42]);
  // Fine vertical timber acoustic slats and an abstract gallery on the side wall.
  for (let i = 0; i < 30; i++) box(staticRoot, walnut, [-6.89, 1.92, -4.62 + i * .14], [.075, 3.44, .052]);
  const artwork = canvasTexture(320, 420, (c, w, h) => {
    c.fillStyle = '#e9ddc1'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#26433a'; c.beginPath(); c.arc(148, 212, 108, Math.PI, 0); c.lineTo(256, 360); c.lineTo(40, 360); c.fill();
    c.fillStyle = '#ed8850'; c.beginPath(); c.arc(215, 95, 43, 0, 7); c.fill();
    c.strokeStyle = '#c2a269'; c.lineWidth = 4;
    for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(148, 213, 72 - i * 8, Math.PI, 0); c.stroke(); }
  });
  box(staticRoot, dark, [-6.8, 2.33, 1.2], [.12, 1.65, 1.26]);
  mesh(staticRoot, 'plane', new THREE.MeshStandardMaterial({ map: artwork, roughness: .9 }), [-6.729, 2.33, 1.2], [1.13, 1.5, 1], [0, Math.PI / 2, 0]);
  box(staticRoot, dark, [-6.79, .63, 1.15], [.53, 1.1, 2.45]);
  box(staticRoot, wood, [-6.73, 1.21, 1.15], [.71, .1, 2.6]);
  for (let i = 0; i < 3; i++) box(staticRoot, gold, [-6.448, .82, .36 + i * .78], [.025, .035, .28]);

  function plant(parent, x, y, z, size = 1, potColor = '#c6b99b') {
    const p = new THREE.Group(); p.position.set(x, y, z); p.scale.setScalar(size); parent.add(p);
    mesh(p, 'cylinder', mat(potColor, .9), [0, .23, 0], [.52, .46, .52]);
    mesh(p, 'cylinder', mat('#3e3930'), [0, .466, 0], [.45, .025, .45]);
    mesh(p, 'torus', mat(potColor, .9), [0, .45, 0], [.239, .239, .18], [Math.PI / 2, 0, 0]);
    const greens = [mat('#315a42'), mat('#537852'), mat('#6e8e5c'), mat('#3f6c4c')];
    for (let i = 0; i < 10; i++) {
      const angle = i * 2.39996;
      const radius = .25 + (i % 3) * .11, height = .85 + (i % 4) * .15;
      const tip = [Math.sin(angle) * radius, height, Math.cos(angle) * radius];
      rod(p, [0, .44, 0], tip, .012, greens[0]);
      const leaf = ball(p, greens[i % 4], tip, [.105, .34, .035]);
      leaf.rotation.set(Math.cos(angle) * .65, angle, -Math.sin(angle) * .65);
    }
  }
  plant(staticRoot, -6, .06, -3.7, 1.35, '#c4ad88');
  plant(staticRoot, 6.1, .06, 4.05, 1.35, '#8f9a82');
  plant(staticRoot, -6.65, 1.27, 1.87, .55);
  // Hospitality corner: cabinetry, espresso machine, cups, floating shelves.
  box(staticRoot, charcoal, [4.83, .69, -4.35], [3.27, 1.25, 1.13]);
  box(staticRoot, cream, [4.83, 1.35, -4.3], [3.42, .12, 1.25]);
  [3.79, 4.83, 5.87].forEach(x => {
    box(staticRoot, mat('#3d4a41'), [x, .73, -3.765], [.99, 1.07, .035]);
    box(staticRoot, gold, [x, 1.03, -3.735], [.3, .035, .03]);
  });
  box(staticRoot, silver, [4.15, 1.7, -4.38], [.9, .62, .6]);
  box(staticRoot, black, [4.15, 1.7, -4.045], [.75, .46, .04]);
  box(staticRoot, silver, [4.15, 1.48, -3.98], [.78, .05, .3]);
  rod(staticRoot, [4.01, 1.83, -3.97], [4.01, 1.68, -3.97], .025, silver);
  box(staticRoot, orange, [4.42, 1.83, -4.01], [.08, .08, .025]);
  function mug(parent, x, y, z, material = cream, size = 1) {
    mesh(parent, 'cylinder', material, [x, y + .09 * size, z], [.16 * size, .18 * size, .16 * size]);
    mesh(parent, 'cylinder', mat('#443126'), [x, y + .182 * size, z], [.126 * size, .007, .126 * size]);
    mesh(parent, 'torus', material, [x + .09 * size, y + .10 * size, z], [.06 * size, .06 * size, .06 * size]);
  }
  mug(staticRoot, 4.05, 1.5, -3.98);
  box(staticRoot, wood, [5.21, 2.55, -4.68], [2.5, .09, .53]);
  box(staticRoot, wood, [5.21, 3.31, -4.68], [2.5, .09, .53]);
  plant(staticRoot, 5.87, 2.61, -4.65, .47);
  for (let i = 0; i < 5; i++) box(staticRoot, [cream, orange, charcoal][i % 3], [4.28 + i * .19, 2.85, -4.66], [.13, .47 + i % 2 * .1, .28], [0, 0, i === 4 ? -.12 : 0]);
  [4.45, 4.86, 5.27].forEach(x => mug(staticRoot, x, 3.37, -4.64, cream, 1.2));
  // A small leather bench and soft ottoman occupy the front corner.
  const leather = mat('#b67b50', .86);
  box(staticRoot, leather, [-5.61, .66, 3.89], [2.03, .29, 1.04]);
  box(staticRoot, leather, [-6.22, 1.03, 3.89], [.33, .81, 1.03]);
  box(staticRoot, leather, [-5.61, 1.1, 4.31], [2.03, .93, .23]);
  [-6.24, -4.97].forEach(x => [-.32, .32].forEach(z => rod(staticRoot, [x, .08, 3.89 + z], [x, .54, 3.89 + z], .035, dark)));
  box(staticRoot, mat('#607f6d'), [-5.88, .94, 3.75], [.45, .31, .5], [0, .2, .15]);
  mesh(staticRoot, 'cylinder', walnut, [-4.21, .42, 4.05], [.8, .15, .8]);
  mesh(staticRoot, 'cylinder', charcoal, [-4.21, .23, 4.05], [.2, .4, .2]);
  box(staticRoot, cream, [-4.19, .525, 4.06], [.32, .025, .41], [0, .2, 0]);

  const selections = [];
  const animatedPeople = [];
  const labelTextures = [];
  const hits = [];
  const hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  const skins = ['#ad785a', '#e0ae86', '#79533f', '#c18b64', '#dcac87', '#956b50'];
  const shirts = ['#d4bb91', '#638375', '#c27f58', '#70878e', '#b3a692', '#405e52'];
  function person(x, z, index) {
    const base = new THREE.Group(); base.position.set(x, 0, z); staticRoot.add(base);
    const skin = mat(skins[index], .88), shirt = mat(shirts[index], .92);
    const pants = mat(index % 2 ? '#3b4647' : '#333a39', .95);
    // Five-star chair, upholstered seat, curved back and arm rests.
    mesh(base, 'cylinder', silver, [0, .37, .12], [.09, .54, .09]);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      rod(base, [0, .16, .12], [Math.cos(a) * .42, .12, .12 + Math.sin(a) * .42], .025, charcoal);
      ball(base, black, [Math.cos(a) * .42, .08, .12 + Math.sin(a) * .42], [.065, .065, .045]);
    }
    box(base, charcoal, [0, .69, .08], [.83, .17, .71]);
    box(base, mat('#59645c', .96), [0, .78, .03], [.71, .09, .6]);
    box(base, charcoal, [0, 1.16, .39], [.79, .79, .12], [-.12, 0, 0]);
    for (let i = 0; i < 5; i++) box(base, mat('#48534d'), [-.27 + i * .135, 1.19, .466], [.025, .54, .025], [-.12, 0, 0]);
    [-1, 1].forEach(side => {
      rod(base, [side * .43, .72, .15], [side * .43, 1.01, .09], .028, charcoal);
      box(base, charcoal, [side * .43, 1.04, -.04], [.13, .075, .45]);
      // Bent legs with tapered trouser cuffs and low shoes on the floor.
      rod(base, [side * .16, .85, -.02], [side * .2, .7, -.43], .135, pants);
      rod(base, [side * .2, .7, -.43], [side * .21, .24, -.48], .10, pants);
      ball(base, mat('#e2ded2'), [side * .21, .19, -.49], [.083, .1, .085]);
      box(base, mat(index % 2 ? '#ded9c8' : '#252c2a'), [side * .21, .13, -.57], [.19, .16, .34]);
      box(base, cream, [side * .21, .073, -.57], [.2, .035, .34]);
    });
    ball(base, pants, [0, .87, -.02], [.29, .17, .22]);
    ball(base, shirt, [0, 1.22, -.055], [.345, .45, .225]);
    box(base, shirt, [0, 1.04, -.075], [.55, .33, .38]);
    rod(base, [0, 1.53, -.08], [0, 1.69, -.105], .10, skin);
    // Seated anatomy: fabric sleeves, exposed forearms, and fingers at the keyboard.
    const hands = [];
    [-1, 1].forEach(side => {
      const shoulder = [side * .29, 1.45, -.06], elbow = [side * .37, 1.23, -.32];
      ball(base, shirt, shoulder, [.15, .19, .16]);
      rod(base, shoulder, elbow, .105, shirt);
      const arm = new THREE.Group(); arm.position.set(x + elbow[0], elbow[1], z + elbow[2]); living.add(arm);
      rod(arm, [0, 0, 0], [-side * .09, .048, -.34], .064, skin);
      ball(arm, skin, [-side * .09, .048, -.36], [.082, .037, .095]);
      for (let f = 0; f < 4; f++) rod(arm, [-side * .09 - .045 + f * .029, .045, -.39], [-side * .09 - .045 + f * .029, .038, -.455], .011, skin);
      hands.push(arm);
    });
    const head = new THREE.Group(); head.position.set(x, 1.9, z - .105); living.add(head);
    head.rotation.set(-.08, index % 2 ? -.18 : .12, 0);
    ball(head, skin, [0, 0, 0], [.225, .28, .215]);
    ball(head, skin, [0, -.06, -.182], [.15, .17, .085]);
    [-1, 1].forEach(side => {
      ball(head, skin, [side * .22, -.015, .005], [.045, .076, .05]);
      ball(head, mat('#f0e4cf'), [side * .076, .029, -.207], [.043, .022, .013]);
      ball(head, dark, [side * .076, .026, -.219], [.016, .017, .008]);
      box(head, mat('#392d25'), [side * .078, .077, -.205], [.073, .016, .02], [0, 0, side * .06]);
    });
    ball(head, skin, [0, -.026, -.238], [.037, .062, .048]);
    box(head, mat('#815442'), [0, -.12, -.229], [.073, .012, .012]);
    const hair = mat(['#272521', '#372b26', '#24231f', '#4d3829', '#5f4531', '#252624'][index], .98);
    ball(head, hair, [0, .16, .027], [.235, .18, .223]);
    ball(head, hair, [0, .065, .13], [.226, .18, .13]);
    for (let h = 0; h < 6; h++) ball(head, hair, [-.15 + h * .057, .185 + Math.sin(h) * .025, -.112], [.072, .09, .105]);
    if (index === 1 || index === 4) {
      ball(head, hair, [0, -.04, .2], [.2, .25, .11]);
      ball(head, hair, [.04, .16, .29], [.115, .13, .13]);
      mesh(head, 'torus', gold, [.05, .16, .3], [.1, .1, .1]);
    }
    if (index === 3 || index === 5) {
      ball(head, hair, [0, -.142, -.15], [.157, .105, .079]);
      ball(head, skin, [0, -.095, -.227], [.092, .045, .02]);
    }
    if (index === 0 || index === 3) {
      [-1, 1].forEach(side => mesh(head, 'torus', charcoal, [side * .08, .03, -.23], [.06, .045, .025]));
      rod(head, [-.02, .04, -.23], [.02, .04, -.23], .009, charcoal);
    }
    // Headset ear cups make the front-facing silhouette read as an active teammate.
    if (index === 2 || index === 5) {
      mesh(head, 'torus', charcoal, [0, .055, .01], [.25, .28, .23], [0, 0, 0]);
      [-1, 1].forEach(side => ball(head, charcoal, [side * .245, .01, .01], [.065, .103, .074]));
      rod(head, [.25, -.02, -.03], [.16, -.13, -.23], .013, charcoal);
    }
    animatedPeople.push({ head, hands, phase: index * 1.71, rotation: head.rotation.clone() });
  }

  function roundedPath(width, depth, radius) {
    const p = new THREE.Shape(), x = -width / 2, y = -depth / 2;
    p.moveTo(x + radius, y); p.lineTo(x + width - radius, y); p.quadraticCurveTo(x + width, y, x + width, y + radius);
    p.lineTo(x + width, y + depth - radius); p.quadraticCurveTo(x + width, y + depth, x + width - radius, y + depth);
    p.lineTo(x + radius, y + depth); p.quadraticCurveTo(x, y + depth, x, y + depth - radius);
    p.lineTo(x, y + radius); p.quadraticCurveTo(x, y, x + radius, y); return p;
  }
  const ringShape = roundedPath(3.3, 3.02, .24);
  ringShape.holes.push(new THREE.Path(roundedPath(3.08, 2.8, .17).getPoints()));
  const ringGeometry = new THREE.ShapeGeometry(ringShape);
  for (let index = 0; index < 6; index++) {
    const x = (index % 3 - 1) * 4, z = index < 3 ? -1.9 : 1.5;
    // A woven rug, black steel desk legs, warm timber top, and cable management.
    box(staticRoot, mat(index < 3 ? '#6c7868' : '#687267', .99), [x, .061, z + .43], [3.16, .04, 2.87], null, false);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: .13, depthWrite: false });
    const ring = mesh(living, ringGeometry, ringMaterial, [x, .095, z + .43], [1, 1, 1], [-Math.PI / 2, 0, 0], false);
    const accentMaterial = new THREE.MeshStandardMaterial({ color: '#668476', emissive: '#668476', emissiveIntensity: .14, roughness: .5 });
    selections.push({ ring, ringMaterial, accentMaterial });
    [-1.18, 1.18].forEach(dx => {
      box(staticRoot, charcoal, [x + dx, .65, z], [.075, 1.12, .94]);
      box(staticRoot, dark, [x + dx, .12, z], [.33, .075, 1.05]);
    });
    box(staticRoot, charcoal, [x, .87, z - .38], [2.43, .065, .065]);
    box(staticRoot, wood, [x, 1.25, z], [2.92, .12, 1.3]);
    box(living, accentMaterial, [x, 1.204, z + .645], [2.78, .025, .018]);
    box(staticRoot, dark, [x + 1.01, .62, z - .1], [.36, .72, .55]);
    box(staticRoot, charcoal, [x + 1.01, .64, z + .188], [.29, .6, .015]);
    ball(staticRoot, mint, [x + 1.01, .82, z + .203], [.02, .02, .012]);
    // Monitor: aluminium stand, sculpted bezel, emissive crisp local artwork.
    box(staticRoot, charcoal, [x - .24, 1.33, z - .29], [.58, .035, .35]);
    rod(staticRoot, [x - .24, 1.34, z - .29], [x - .24, 1.7, z - .35], .044, silver);
    box(staticRoot, black, [x - .24, 1.87, z - .36], [1.53, .91, .095]);
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTexture(index), toneMapped: false });
    mesh(staticRoot, 'plane', screenMat, [x - .24, 1.88, z - .307], [1.416, .797, 1], null, false);
    ball(staticRoot, mint, [x + .39, 1.464, z - .301], [.016, .009, .009]);
    box(staticRoot, mat('#718175', .95), [x - .19, 1.324, z + .23], [1.38, .018, .57]);
    box(staticRoot, cream, [x - .28, 1.35, z + .24], [.82, .035, .285]);
    for (let row = 0; row < 4; row++) for (let k = 0; k < 11; k++) {
      box(staticRoot, k === 0 && row === 0 ? orange : mat('#abb3a4'), [x - .64 + k * .071, 1.372, z + .142 + row * .061], [.056, .012, .042]);
    }
    ball(staticRoot, cream, [x + .4, 1.36, z + .25], [.065, .031, .105]);
    // Open notebook / tablet, pen, a little green companion, and coffee.
    box(staticRoot, mat('#decba4'), [x + .98, 1.331, z + .2], [.41, .025, .51], [0, -.12, 0]);
    box(staticRoot, cream, [x + .97, 1.348, z + .2], [.36, .009, .47], [0, -.12, 0]);
    rod(staticRoot, [x + 1.06, 1.36, z + .08], [x + 1.1, 1.36, z + .33], .011, charcoal);
    mug(staticRoot, x - 1.08, 1.314, z + .15, index % 2 ? cream : orange);
    plant(staticRoot, x + 1.14, 1.314, z - .39, .35, '#baa780');
    const label = canvasTexture(640, 112, () => {});
    labelTextures.push(label);
    box(staticRoot, dark, [x -.06, 1.19, z + .666], [1.48, .22, .03]);
    mesh(staticRoot, 'plane', new THREE.MeshBasicMaterial({ map: label, transparent: true, toneMapped: false }), [x - .06, 1.19, z + .684], [1.38, .24, 1], null, false);
    person(x - .24, z + 1.10, index);
    const target = mesh(living, 'box', hitMaterial, [x, 1.15, z + .4], [3.16, 2.3, 2.8], null, false);
    target.userData.station = index; hits.push(target);
  }

  // Merge the entire immobile set by material. Furniture detail stays inexpensive.
  function batchGroup(group) {
    const buckets = new Map();
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert();
    group.traverse(object => {
      if (!object.isMesh) return;
      const key = `${object.material.uuid}-${object.castShadow}`;
      if (!buckets.has(key)) buckets.set(key, { material: object.material, cast: object.castShadow, geometries: [] });
      // RoundedBoxGeometry is non-indexed; normalize the primitives before merging.
      const transformed = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
      const transform = new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld);
      buckets.get(key).geometries.push(transformed.applyMatrix4(transform));
    });
    group.clear();
    for (const bucket of buckets.values()) {
      const geometry = mergeGeometries(bucket.geometries, false);
      bucket.geometries.forEach(g => g.dispose());
      if (geometry) {
        const combined = new THREE.Mesh(geometry, bucket.material);
        combined.castShadow = bucket.cast; combined.receiveShadow = true;
        group.add(combined);
      }
    }
  }
  batchGroup(staticRoot);
  animatedPeople.forEach(({ head, hands }) => { batchGroup(head); hands.forEach(batchGroup); });

  let active = Number.isInteger(initialActive) ? initialActive : -1;
  let currentLabels = initialLabels;
  let hover = -1, focused = -1, raf = 0, disposed = false, inView = true, lastFrame = 0;
  const pointer = new THREE.Vector2(), raycaster = new THREE.Raycaster();
  const bounds = new THREE.Box3(new THREE.Vector3(-7.3, -.56, -5.3), new THREE.Vector3(7.3, 4.04, 5.3));
  function fit() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height || disposed) return;
    renderer.setSize(width, height, false);
    camera.updateMatrixWorld();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const aspect = width / height, halfHeight = Math.max((maxY - minY) / 2, (maxX - minX) / (2 * aspect)) * 1.025;
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    camera.left = cx - halfHeight * aspect; camera.right = cx + halfHeight * aspect;
    camera.top = cy + halfHeight; camera.bottom = cy - halfHeight;
    camera.updateProjectionMatrix();
    render();
  }
  function updateSelection() {
    selections.forEach((s, i) => {
      const selected = i === active, pointed = i === hover || i === focused;
      s.ringMaterial.color.set(selected ? EMBER : MINT);
      s.ringMaterial.opacity = selected ? .88 : pointed ? .64 : .13;
      s.accentMaterial.color.set(selected ? EMBER : pointed ? MINT : '#668476');
      s.accentMaterial.emissive.copy(s.accentMaterial.color);
      s.accentMaterial.emissiveIntensity = selected ? .7 : pointed ? .45 : .14;
    });
    canvas.style.cursor = hover >= 0 ? 'pointer' : 'default';
    render();
  }
  function labels(nextLabels) {
    currentLabels = nextLabels;
    labelTextures.forEach((texture, i) => {
      const c = texture.image.getContext('2d');
      const label = String(nextLabels?.[i] ?? DEFAULT_LABELS[i]);
      c.clearRect(0, 0, 640, 112);
      c.fillStyle = '#a8e2cf'; c.font = '600 47px sans-serif'; c.fillText(String(i + 1).padStart(2, '0'), 12, 73);
      c.fillStyle = '#e6e2cc'; c.font = '500 35px sans-serif';
      const clipped = label.length > 24 ? `${label.slice(0, 23)}…` : label;
      c.fillText(clipped.toUpperCase(), 103, 69, 520);
      texture.needsUpdate = true;
    });
    render();
  }
  function render() { if (!disposed && host.clientWidth && host.clientHeight) renderer.render(scene, camera); }
  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(hits, false)[0]?.object.userData.station ?? -1;
  }
  let pointerStart = null;
  function pointerMove(event) {
    if (event.pointerType === 'touch') return;
    const hit = pick(event);
    if (hit !== hover) { hover = hit; updateSelection(); }
  }
  function pointerDown(event) { if (event.isPrimary !== false && event.button === 0) pointerStart = { x: event.clientX, y: event.clientY, id: event.pointerId }; }
  function pointerUp(event) {
    if (!pointerStart || event.pointerId !== pointerStart.id) return;
    const distance = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
    pointerStart = null;
    if (distance > 9) return;
    const hit = pick(event);
    if (hit >= 0) onSelect(hit);
  }
  function pointerLeave() { pointerStart = null; hover = -1; updateSelection(); }
  function keyDown(event) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const current = focused < 0 ? Math.max(0, active) : focused;
      focused = event.key === 'Home' ? 0 : event.key === 'End' ? 5 : (current + (event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowUp' ? -3 : event.key === 'ArrowDown' ? 3 : 1) + 6) % 6;
      canvas.setAttribute('aria-label', `${String(currentLabels?.[focused] ?? DEFAULT_LABELS[focused])}, workstation ${focused + 1} of 6. Press Enter to select.`);
      updateSelection();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault(); onSelect(focused < 0 ? Math.max(0, active) : focused);
    }
  }
  function blur() { focused = -1; updateSelection(); }
  function focus() { focused = active >= 0 && active < 6 ? active : 0; updateSelection(); }
  function animate(now) {
    raf = 0;
    if (disposed || reducedMotion || document.hidden || !inView) return;
    if (now - lastFrame >= (mobile ? 1000 / 30 : 1000 / 45)) {
      lastFrame = now;
      const t = now * .001;
      animatedPeople.forEach(({ head, hands, phase, rotation }) => {
        head.rotation.x = rotation.x + Math.sin(t * .75 + phase) * .035;
        head.rotation.y = rotation.y + Math.sin(t * .38 + phase) * .065;
        head.position.y = 1.9 + Math.sin(t * 1.3 + phase) * .008;
        hands.forEach((arm, i) => { arm.rotation.x = Math.sin(t * 6.2 + phase + i * 2) * .025; });
      });
      selections.forEach((s, i) => { if (i === active) s.ringMaterial.opacity = .8 + Math.sin(t * 2) * .1; });
      render();
    }
    raf = requestAnimationFrame(animate);
  }
  function resume() {
    cancelAnimationFrame(raf); raf = 0;
    if (!disposed && !document.hidden && inView) {
      render();
      if (!reducedMotion) raf = requestAnimationFrame(animate);
    }
  }
  function motionChange() { reducedMotion = motionQuery.matches; resume(); }
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointerleave', pointerLeave);
  canvas.addEventListener('pointercancel', pointerLeave);
  canvas.addEventListener('keydown', keyDown);
  canvas.addEventListener('focus', focus);
  canvas.addEventListener('blur', blur);
  document.addEventListener('visibilitychange', resume);
  motionQuery.addEventListener('change', motionChange);
  const resizeObserver = new ResizeObserver(fit); resizeObserver.observe(host);
  const intersectionObserver = new IntersectionObserver(entries => { inView = entries[0]?.isIntersecting ?? true; resume(); });
  intersectionObserver.observe(host);
  labels(initialLabels); updateSelection(); fit(); resume();
  // Static shadows are recalculated only when needed, rather than for every key tap.
  renderer.shadowMap.autoUpdate = false;
  return {
    select(value) { active = Number.isInteger(value) && value >= 0 && value < 6 ? value : -1; updateSelection(); },
    labels,
    dispose() {
      disposed = true; cancelAnimationFrame(raf);
      resizeObserver.disconnect(); intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', resume);
      motionQuery.removeEventListener('change', motionChange);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointerup', pointerUp);
      canvas.removeEventListener('pointerleave', pointerLeave);
      canvas.removeEventListener('pointercancel', pointerLeave);
      canvas.removeEventListener('keydown', keyDown);
      canvas.removeEventListener('focus', focus);
      canvas.removeEventListener('blur', blur);
      const geometries = new Set(Object.values(geo)), allMaterials = new Set(materials.values()), textures = new Set([woodTex, artwork, ...labelTextures]);
      scene.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => allMaterials.add(m));
      });
      allMaterials.forEach(material => { Object.values(material).forEach(v => { if (v?.isTexture) textures.add(v); }); material.dispose(); });
      geometries.forEach(geometry => geometry.dispose()); textures.forEach(texture => texture.dispose());
      environment.dispose(); sun.shadow.dispose(); renderer.dispose(); renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

/** Sized by its parent. Selection is controlled by `active` and reported through `onSelect(index)`. */
export default function Office({ onSelect, active = -1, stations = DEFAULT_LABELS }) {
  const host = useRef(null), engine = useRef(null), callback = useRef(onSelect);
  callback.current = onSelect;
  useEffect(() => {
    engine.current = buildOffice(host.current, index => callback.current?.(index), stations, active);
    return () => { engine.current?.dispose(); engine.current = null; };
    // Three owns this scene; prop updates below do not recreate its WebGL context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { engine.current?.select(active); }, [active]);
  useEffect(() => { engine.current?.labels(stations); }, [stations]);
  return <div ref={host} style={{ width: '100%', height: '100%', minHeight: 0, overflow: 'hidden' }} />;
}
