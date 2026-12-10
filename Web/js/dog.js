import * as THREE from 'three/webgpu';
import { groundHeight } from './terrain.js';
import { LIFT } from './ground-lifts.js';

// A single friendly Labrador-style dog for the first dog feature slice.
// Its proportions and warm coat fit the game's grounded, softly detailed animal models.
export function buildDog(group) {
  group.name = 'Dog';

  const dog = new THREE.Group();
  dog.name = 'Labrador';
  group.add(dog);

  const fur = new THREE.MeshStandardMaterial({ color: 0xb9824e, roughness: 0.92 });
  const lightFur = new THREE.MeshStandardMaterial({ color: 0xd9b482, roughness: 0.95 });
  const earFur = new THREE.MeshStandardMaterial({ color: 0x70472f, roughness: 0.95 });
  const innerEar = new THREE.MeshStandardMaterial({ color: 0x9a6048, roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x211b18, roughness: 0.55 });
  const collar = new THREE.MeshStandardMaterial({ color: 0xffcb05, roughness: 0.72 });
  const tag = new THREE.MeshStandardMaterial({ color: 0x315b86, roughness: 0.55, metalness: 0.15 });
  const sphere = new THREE.SphereGeometry(1, 20, 14);

  function ball(name, material, at, size, rotation = null) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.name = name;
    mesh.position.set(...at);
    mesh.scale.set(...size);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    dog.add(mesh);
    return mesh;
  }

  // Barrel, shoulders, neck and head make a compact, recognizable retriever silhouette.
  ball('body', fur, [0, 0.34, -0.04], [0.265, 0.225, 0.47]);
  ball('chest', lightFur, [0, 0.32, 0.28], [0.235, 0.235, 0.24]);
  ball('neck', fur, [0, 0.46, 0.32], [0.19, 0.2, 0.19]);
  ball('head', fur, [0, 0.52, 0.44], [0.205, 0.19, 0.22]);
  ball('muzzle', lightFur, [0, 0.45, 0.605], [0.135, 0.095, 0.14]);
  ball('nose', dark, [0, 0.49, 0.728], [0.052, 0.039, 0.034]);

  // Soft hanging ears, set on each side of the head.
  for (const side of [-1, 1]) {
    ball(`ear ${side}`, earFur, [side * 0.173, 0.43, 0.365], [0.074, 0.145, 0.085], [0, 0, side * -0.18]);
    ball(`ear lining ${side}`, innerEar, [side * 0.188, 0.431, 0.426], [0.034, 0.092, 0.018], [0, 0, side * -0.18]);
    ball(`eye ${side}`, dark, [side * 0.132, 0.555, 0.575], [0.025, 0.03, 0.022]);
  }

  // Four short legs and pale paws ground the dog at the local origin.
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const z = front > 0 ? 0.265 : -0.355;
      ball(`leg ${side} ${front}`, fur, [side * 0.177, 0.17, z], [0.09, 0.19, 0.095], [front * -0.08, 0, side * -0.04]);
      ball(`paw ${side} ${front}`, lightFur, [side * 0.18, 0.045, z + 0.035], [0.094, 0.052, 0.115]);
    }
  }

  // A gently raised tail and a maize collar with a small blue tag.
  ball('tail', fur, [0, 0.49, -0.49], [0.075, 0.19, 0.08], [-0.58, 0, 0]);
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 8, 24), collar);
  collarRing.name = 'maize collar';
  collarRing.position.set(0, 0.435, 0.255);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.castShadow = true;
  dog.add(collarRing);
  ball('collar tag', tag, [0, 0.29, 0.405], [0.036, 0.046, 0.018]);

  return {
    // The dog has its own fixed world position on the sidewalk; the small lift keeps its paws on the slab.
    placeAt(x, z, heading) {
      dog.position.set(x, groundHeight(x, z) + LIFT.slab, z);
      dog.rotation.y = heading;
    }
  };
}
