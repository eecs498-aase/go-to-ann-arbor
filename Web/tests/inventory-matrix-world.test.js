import * as THREE from 'three/webgpu';
import { InventorySystem } from '../js/inventory.js';

const results = document.getElementById('results');
const status = document.getElementById('status');
const checks = [];

function check(name, run) {
  try {
    run();
    checks.push({ name, passed: true });
  } catch (error) {
    checks.push({ name, passed: false, error });
  }
}

function near(actual, expected, message) {
  if (Math.abs(actual - expected) > 1e-5) {
    throw new Error(`${message}: expected ${expected}, got ${actual}`);
  }
}

const scene = new THREE.Scene();
// Match main.js: the static city is updated once, then the scene stops updating world matrices automatically.
scene.updateMatrixWorld(true);
scene.matrixWorldAutoUpdate = false;

const controller = {
  getGroundHeight: () => 0,
  clearSpot: () => true
};
const inventory = new InventorySystem({
  scene,
  load: () => null,
  save: () => true,
  ground: () => 0,
  water: () => false,
  road: () => false,
  notice: () => {},
  getController: () => controller
});

const flyer = inventory.meshes.get('pickup:campus-flyer-01:p1');
const apple = inventory.meshes.get('pickup:diag-apple-test-01:p1');

check('new pickups stay stale until their dynamic root is updated', () => {
  near(flyer.matrixWorld.elements[12], 0, 'unupdated flyer world x');
  inventory.worldRoot.updateMatrixWorld();
  near(flyer.matrixWorld.elements[12], flyer.position.x, 'updated flyer world x');
  near(flyer.matrixWorld.elements[13], flyer.position.y, 'updated flyer world y');
  near(flyer.matrixWorld.elements[14], flyer.position.z, 'updated flyer world z');
});

check('animated pickup movement reaches the world matrix each frame', () => {
  const previousY = flyer.position.y;
  flyer.position.y += 0.25;
  inventory.worldRoot.updateMatrixWorld();
  near(flyer.matrixWorld.elements[13], previousY + 0.25, 'bobbed flyer world y');
});

check('nested apple body inherits its pickup world transform', () => {
  inventory.worldRoot.updateMatrixWorld();
  const fruitGroup = apple.children.find((child) => child.isGroup);
  if (!fruitGroup) throw new Error('Apple body group was not created');
  const expected = new THREE.Matrix4().multiplyMatrices(apple.matrixWorld, fruitGroup.matrix);
  for (let i = 0; i < 16; i++) near(fruitGroup.matrixWorld.elements[i], expected.elements[i], `apple body world matrix element ${i}`);
});

check('dropped items created after startup use the same matrix update root', () => {
  const id = 'campus-flyer-01:p1';
  Object.assign(inventory.state.instances[id], { place: 'dropped', owner: 'p1', x: 123, y: 4, z: -56, heading: 0.4 });
  inventory.syncDroppedMeshes();
  const dropped = inventory.meshes.get(`dropped:${id}`);
  if (!dropped || dropped.parent !== inventory.worldRoot) throw new Error('Dropped flyer was not attached to the dynamic inventory root');
  inventory.worldRoot.updateMatrixWorld();
  near(dropped.matrixWorld.elements[12], 123, 'dropped flyer world x');
  near(dropped.matrixWorld.elements[13], 4 + 0.012, 'dropped flyer world y');
  near(dropped.matrixWorld.elements[14], -56, 'dropped flyer world z');
});

for (const result of checks) {
  const row = document.createElement('li');
  row.textContent = result.passed ? `PASS ${result.name}` : `FAIL ${result.name}: ${result.error.message}`;
  row.dataset.result = result.passed ? 'pass' : 'fail';
  results.append(row);
}

const failed = checks.filter((result) => !result.passed);
status.dataset.result = failed.length ? 'fail' : 'pass';
status.textContent = failed.length
  ? `${failed.length} of ${checks.length} checks failed`
  : `All ${checks.length} checks passed`;

inventory.dispose();
if (failed.length) throw failed[0].error;
