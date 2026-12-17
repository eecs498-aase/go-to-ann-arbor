import * as THREE from 'three/webgpu';

const MATERIALS = {
  tennis: new THREE.MeshStandardMaterial({ color: 0xc9e93b, roughness: 0.82 }),
  stick: new THREE.MeshStandardMaterial({ color: 0x805431, roughness: 0.95 }),
  bone: new THREE.MeshStandardMaterial({ color: 0xe9dfc9, roughness: 0.86 }),
  frisbee: new THREE.MeshStandardMaterial({ color: 0x082b55, roughness: 0.52, metalness: 0.08 }),
  maize: new THREE.MeshBasicMaterial({ color: 0xffcb05, side: THREE.DoubleSide }),
  seam: new THREE.MeshStandardMaterial({ color: 0xf2f0dc, roughness: 0.8 })
};

function mesh(geometry, material, parent, position = [0, 0, 0], rotation = null) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(...position);
  if (rotation) result.rotation.set(...rotation);
  result.castShadow = true;
  result.receiveShadow = true;
  parent.add(result);
  return result;
}

function tennisBall(root) {
  const ball = mesh(new THREE.SphereGeometry(0.16, 20, 14), MATERIALS.tennis, root);
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.009, 5, 32, Math.PI * 1.75), MATERIALS.seam);
  seam.rotation.set(Math.PI / 2, 0, 0.5);
  root.add(seam);
  return ball;
}

function stick(root) {
  const g = new THREE.CylinderGeometry(0.045, 0.065, 0.72, 7, 3);
  mesh(g, MATERIALS.stick, root, [0, 0, 0], [Math.PI / 2, 0, 0.12]);
  mesh(new THREE.IcosahedronGeometry(0.067, 0), MATERIALS.stick, root, [0.05, 0, 0.34]);
}

function bone(root) {
  mesh(new THREE.CapsuleGeometry(0.065, 0.39, 4, 8), MATERIALS.bone, root, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (const z of [-0.26, 0.26]) for (const x of [-0.075, 0.075]) {
    mesh(new THREE.SphereGeometry(0.105, 10, 8), MATERIALS.bone, root, [x, 0, z]);
  }
}

function frisbee(root) {
  mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.075, 32), MATERIALS.frisbee, root);
  const rim = mesh(new THREE.TorusGeometry(0.355, 0.022, 8, 32), MATERIALS.maize, root, [0, 0.04, 0]);
  rim.rotation.x = Math.PI / 2;
  // A block, maize M on the top face of Michigan's navy frisbee.
  const m = new THREE.Shape();
  m.moveTo(-0.17, -0.16); m.lineTo(-0.17, 0.16); m.lineTo(-0.095, 0.16);
  m.lineTo(0, -0.01); m.lineTo(0.095, 0.16); m.lineTo(0.17, 0.16);
  m.lineTo(0.17, -0.16); m.lineTo(0.085, -0.16); m.lineTo(0.085, 0.015);
  m.lineTo(0, -0.12); m.lineTo(-0.085, 0.015); m.lineTo(-0.085, -0.16); m.closePath();
  const logo = mesh(new THREE.ShapeGeometry(m), MATERIALS.maize, root, [0, 0.039, 0]);
  logo.rotation.x = -Math.PI / 2;
}

const BUILDERS = { tennis: tennisBall, stick, bone, frisbee };
const LABELS = { tennis: 'Tennis ball', stick: 'Stick', bone: 'Bone', frisbee: 'Frisbee' };

export function createDogToy(type) {
  const root = new THREE.Group();
  root.name = `Fetch ${LABELS[type] || 'toy'}`;
  (BUILDERS[type] || tennisBall)(root);
  return root;
}

