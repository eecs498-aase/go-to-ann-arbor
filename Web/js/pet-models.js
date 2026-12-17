import * as THREE from 'three/webgpu';
import { Body } from './animal-models.js';

const unit = new Body([{ name: 'root', at: [0, 0, 0] }]);
unit.ball([0, 0, 0], 1, { bones: ['root'], segs: 16, mat: () => [0, 0, 0, 0] });
const round = unit.geometry({ skinned: false });
const pointed = new THREE.ConeGeometry(1, 2, 5);
const materials = new Map();

function part(parent, color, x, y, z, width, height, depth, shape = round) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color }));
  const mesh = new THREE.Mesh(shape, materials.get(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  parent.add(mesh);
  return mesh;
}

// Local dimensions in head radii. Root scale converts to metres, facing +Z.
export function createPetModel(species) {
  const dog = species === 'dog', cat = species === 'cat', ferret = species === 'ferret';
  if (!dog && !cat && !ferret) throw new RangeError(species);
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  const tail = new THREE.Group(), legs = [];
  root.scale.setScalar(dog ? .11 : cat ? .066 : .042);
  root.add(body, tail);
  body.add(head);
  const coat = dog ? 0xd89749 : cat ? 0x778597 : 0x895e46;
  const dark = dog ? 0x804320 : cat ? 0x394456 : 0x432c25;
  const cream = 0xffecd0, black = 0x17121a;
  const length = ferret ? 5 : 3.4, height = ferret ? 1.48 : 3.15;
  const radius = ferret ? .76 : 1.08;
  part(body, coat, 0, 0, length/2, radius, radius, length/2 + .85);
  part(body, cream, 0, .46, length, .8, 1.1, .75);
  head.position.set(0, ferret ? .75 : 1.45, length + .67);
  part(head, ferret ? cream : coat, 0, 0, 0, 1, .94, .92);
  const snout = dog ? 1.37 : cat ? .95 : 1.15;
  part(head, cream, 0, -.24, .76, .57, .42, snout - .68);
  part(head, dog ? black : 0xbd696a, 0, -.12, snout, dog ? .27 : .16, .14, .13);
  for (const side of [-1, 1]) {
    if (dog) part(head, dark, side*.93, -.06, -.09, .32, .89, .55);
    else part(head, dark, side*.64, .77, -.13, .43, cat ? .74 : .36, .34, cat ? pointed : round);
    if (ferret) part(head, dark, side*.46, .1, .68, .46, .28, .23);
    part(head, black, side*.43, .13, ferret ? .9 : .8, .13, .17, .13);
    for (const rear of [true, false]) {
      const pivot = new THREE.Group();
      root.add(pivot);
      const reach = height - .21;
      part(pivot, ferret ? dark : coat, 0, -reach/2, 0, .29, reach*.56, .34);
      part(pivot, cream, 0, -reach, .11, .34, .22, .46);
      legs.push({ pivot, side, rear });
    }
  }
  for (let i = 0; i < 8; i++) {
    const r = .32 - i*.018;
    part(tail, i > 5 ? dark : coat, 0, cat ? i*i*.023 : 0, -.48-i*.36, r, r, .43);
  }
  const pet = { root, body, head, tail, legs, species, height, length, radius };
  updatePetPose(pet, 'idle', 0);
  return pet;
}

export function updatePetPose(pet, pose, seconds) {
  const { body, head, tail, legs, species, height, length, radius } = pet;
  const sit = pose === 'seated', trot = pose === 'trotting';
  const phase = seconds * 13;
  const hip = sit ? radius : height;
  const tilt = sit ? Math.asin((height - hip) / length) : 0;
  body.position.set(0, hip, -length/2);
  body.rotation.x = -tilt + .014*Math.sin(seconds*3);
  head.rotation.x = tilt + .055*Math.sin(trot ? phase*2 : seconds*2);
  head.rotation.y = .12*Math.sin(seconds*1.6);
  tail.position.copy(body.position);
  tail.rotation.x = sit ? -.12 : species === 'cat' ? 1.05 : species === 'dog' ? .62 : -.25;
  tail.rotation.y = (sit ? 1 : 0) + (trot ? .38 : .16)*Math.sin(seconds*5);
  for (const { pivot, side, rear } of legs) {
    pivot.position.set(side*radius*.68, rear ? hip : height, -length/2 + (rear ? 0 : length*Math.cos(tilt)));
    const swing = trot ? side*(rear ? -1 : 1)*Math.sin(phase) : 0;
    pivot.rotation.x = sit && rear ? -.91 : .44*swing;
    pivot.scale.y = sit && rear ? (hip-.24)/((height-.21)*Math.cos(.91)) : 1;
  }
}
