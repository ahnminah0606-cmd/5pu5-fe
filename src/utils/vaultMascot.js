import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createVaultMascot({ frontFeet = false } = {}) {
  const root = new THREE.Group();
  const graphite = new THREE.MeshStandardMaterial({ color: 0x171b20, metalness: 0.42, roughness: 0.34 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x191d21, roughness: 0.78 });
  const pins = new THREE.MeshStandardMaterial({ color: 0x3c4451, metalness: 0.75, roughness: 0.39 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xf4f6f2, roughness: 0.27, emissive: 0xa0b0ad, emissiveIntensity: 0.09 });
  function part(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  // Rounded chip housing, two ears and three pins per cheek match the home mascot.
  part(new RoundedBoxGeometry(0.51, 0.48, 0.32, 4, 0.07), graphite, 0, 0.31, 0);
  const ear = new RoundedBoxGeometry(0.073, 0.11, 0.094, 3, 0.025);
  const pin = new RoundedBoxGeometry(0.14, 0.018, 0.029, 3, 0.008);
  const lens = new THREE.SphereGeometry(1, 16, 12);
  const paw = new RoundedBoxGeometry(0.078, 0.098, 0.15, 3, 0.026);
  const feet = [], eyes = [];
  for (const side of [-1, 1]) {
    part(ear, graphite, side * 0.143, 0.564, 0.01);
    for (let i = 0; i < 3; i++) part(pin, pins, side * 0.307, 0.268 + i * 0.049, 0.018);
    const eye = part(lens, ceramic, side * 0.076, 0.331, 0.16);
    eye.scale.set(0.019, 0.036, 0.009);
    eyes.push(eye);
    for (const depth of [-1, 1]) feet.push({ mesh: part(paw, rubber, side * 0.14 + (frontFeet ? depth * 0.045 : 0), 0.052, depth * 0.095), side, depth });
  }
  root.visible = false;
  function update(seconds) {
    root.visible = true;
    const walkSeconds = seconds * 1.3;
    const travel = THREE.MathUtils.smootherstep(walkSeconds, 0, 2.8);
    root.position.set(1.95 - 1.13 * travel, 0, -18.54 + 0.15 * travel);
    root.rotation.y = -0.74 + 0.52 * travel;
    pose(seconds, 1 - THREE.MathUtils.smoothstep(walkSeconds, 2.2, 2.85));
  }
  function pose(seconds, strength = 1) {
    root.visible = true;
    const stride = Math.sin(seconds * 14.3) * strength;
    for (const {mesh, depth, side} of feet) {
      const step = stride * side * depth;
      mesh.position.x = side * 0.14 + (frontFeet ? depth * 0.045 : 0) + step * (frontFeet ? 0.012 : 0.033);
      mesh.position.z = depth * 0.095 + step * 0.039;
      mesh.position.y = 0.052 + Math.max(0, step) * 0.031;
    }
    const blink = Math.max(0, 1 - Math.abs((seconds % 4.3) - 3.72) / 0.095);
    for (const eye of eyes) eye.scale.y = 0.036 * (1 - 0.85 * blink);
  }
  return {root, update, pose};
}
