import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Daylight outside, and a mood for each room while the visitor is inside it.
const daylightMood = { sky: '#e3f4ff', floor: '#886858', ambient: 1.53, sun: 3.45, environment: .3, lamp: '#ffe2b8', glow: 0 };

export function lighting(renderer, scene, small = false) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const interior = new RoomEnvironment();
  const environment = pmrem.fromScene(interior, .035);
  interior.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  const sky = new THREE.HemisphereLight(daylightMood.sky, daylightMood.floor, daylightMood.ambient);
  const fill = new THREE.DirectionalLight('#e2efff', .78);
  fill.position.set(9, 11, 16);
  const sun = new THREE.DirectionalLight('#ffe6c5', daylightMood.sun);
  sun.castShadow = true;
  const size = small ? 1024 : 2048;
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow, { normalBias: .03, bias: -.0002, radius: 3 });
  // One lamp follows the visitor from room to room. Its color comes from the room.
  const lamp = new THREE.PointLight(daylightMood.lamp, 0, 15, 1.6);
  scene.add(sky, fill, sun, sun.target, lamp);
  const now = { ...daylightMood, sky: new THREE.Color(daylightMood.sky), floor: new THREE.Color(daylightMood.floor), lamp: new THREE.Color(daylightMood.lamp) };
  let goal = daylightMood;
  const color = new THREE.Color();
  scene.environmentIntensity = now.environment;

  return {
    sun, lamp,
    // Fit the shadow map to the part of the building in view.
    aim(x, y, z, radius) {
      sun.position.set(x - radius * .62, y + radius * 1.55, z + radius * .95);
      sun.target.position.set(x, y, z);
      sun.target.updateMatrixWorld();
      Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: radius * 4 });
      sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    },
    mood(next) { goal = { ...daylightMood, ...next }; },
    // Move towards the current mood. Returns true while the light is still changing.
    update(delta, position) {
      const mix = 1 - Math.exp(-delta * 3.2);
      if (position) lamp.position.lerp(position, mix);
      let left = 0;
      for (const key of ['ambient', 'sun', 'environment', 'glow']) {
        const step = (goal[key] - now[key]) * mix;
        now[key] += step;
        left = Math.max(left, Math.abs(goal[key] - now[key]));
      }
      for (const key of ['sky', 'floor', 'lamp']) now[key].lerp(color.set(goal[key]), mix);
      sky.color.copy(now.sky);
      sky.groundColor.copy(now.floor);
      sky.intensity = now.ambient;
      sun.intensity = now.sun;
      lamp.color.copy(now.lamp);
      lamp.intensity = now.glow;
      scene.environmentIntensity = now.environment;
      return left > .01;
    },
    settle(position) { this.update(10, position); },
    dispose() { environment.dispose(); sun.shadow.dispose(); },
  };
}
