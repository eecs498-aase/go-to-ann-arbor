import * as THREE from 'three/webgpu';
import { InventorySystem, INVENTORY_ITEMS, INVENTORY_PICKUPS } from '../js/inventory.js';

const status = document.getElementById('status');
const results = document.getElementById('results');
const checks = [];
const CAPACITY = 8;
const firstSource = INVENTORY_PICKUPS[0].id;

function makeController(start) {
  const entities = {
    person: { position: new THREE.Vector3(...start), heading: 0 },
    car: { position: new THREE.Vector3(30000, 0, 30000), heading: 0 },
    cyclist: { position: new THREE.Vector3(31000, 0, 31000), heading: 0 },
    helicopter: { position: new THREE.Vector3(32000, 0, 32000), heading: 0 },
    kayak: { position: new THREE.Vector3(33000, 0, 33000), heading: 0 }
  };
  return {
    entities,
    activeMode: 'person',
    getActiveEntity() { return entities[this.activeMode]; },
    getGroundHeight() { return 0; },
    clearSpot() { return true; },
    resetInput() {}
  };
}

function createFixture(saved = null, includeP2 = true) {
  const scene = new THREE.Scene();
  // Match main.js startup: the static scene is updated once, then automatic updates are disabled.
  scene.updateMatrixWorld(true);
  scene.matrixWorldAutoUpdate = false;
  const p1 = makeController([0, 0, 0]);
  const p2 = makeController([-10000, 0, -10000]);
  let stored = saved ? structuredClone(saved) : null;
  const notices = [];
  const openChanges = [];
  const inventory = new InventorySystem({
    scene,
    load: () => stored ? structuredClone(stored) : null,
    save: (_key, state) => { stored = structuredClone(state); },
    ground: () => 0,
    water: () => false,
    road: () => false,
    notice: (message) => notices.push(message),
    getController: (seat) => seat === 'p2' ? (includeP2 ? p2 : null) : p1,
    getOtherController: () => includeP2 ? p2 : null,
    onOpenChange: (seat, open) => openChanges.push({ seat, open })
  });
  return {
    scene, p1, p2, inventory, notices, openChanges,
    get saved() { return stored ? structuredClone(stored) : null; },
    dispose() { inventory.dispose(); }
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
}

function near(actual, expected, message, epsilon = 1e-5) {
  if (Math.abs(actual - expected) > epsilon) throw new Error(`${message}: expected ${expected}, got ${actual}`);
}

function pickupAt(fixture, seat, source = firstSource) {
  const id = `${source}:${seat}`;
  const mesh = fixture.inventory.meshes.get(`pickup:${id}`);
  if (!mesh) throw new Error(`Missing pickup mesh ${id}`);
  const controller = seat === 'p2' ? fixture.p2 : fixture.p1;
  controller.activeMode = 'person';
  controller.entities.person.position.copy(mesh.position);
  const picked = fixture.inventory.tryPickup(seat, controller);
  return { id, mesh, picked };
}

function run(name, body) {
  let fixture;
  try {
    fixture = createFixture();
    body(fixture);
    checks.push({ name, passed: true });
  } catch (error) {
    checks.push({ name, passed: false, error });
  } finally {
    fixture?.dispose();
  }
}

run('keyboard shortcut opens and closes inventory', ({ inventory }) => {
  const open = new KeyboardEvent('keydown', { code: 'KeyI', key: 'i', bubbles: true, cancelable: true });
  window.dispatchEvent(open);
  assert(inventory.isOpen('p1'), 'I opens P1 inventory');
  assert(open.defaultPrevented, 'inventory shortcut prevents browser handling');
  const close = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
  window.dispatchEvent(close);
  assert(!inventory.isOpen('p1'), 'Escape closes P1 inventory');
  assert(close.defaultPrevented, 'close shortcut prevents browser handling');
});

run('ten authored pickup locations create one independent copy per player', ({ inventory }) => {
  equal(INVENTORY_PICKUPS.length, 10, 'authored pickup count');
  for (const source of INVENTORY_PICKUPS) {
    for (const seat of ['p1', 'p2']) {
      const id = `${source.id}:${seat}`;
      equal(inventory.state.instances[id].place, 'pickup', `${id} starts in the world`);
      assert(inventory.meshes.has(`pickup:${id}`), `${id} has a physical world mesh`);
    }
  }
});

run('each authored item has a physical model, halo and label', ({ inventory }) => {
  for (const source of INVENTORY_PICKUPS) {
    const mesh = inventory.meshes.get(`pickup:${source.id}:p1`);
    let physicalParts = 0;
    mesh.traverse((part) => { if (part.userData.pickupPhysical) physicalParts++; });
    assert(physicalParts > 0, `${source.type} has visible physical geometry`);
    assert(mesh.userData.pickupGlow, `${source.type} has a glow`);
    assert(mesh.userData.pickupLabel, `${source.type} has a visible item label`);
  }
  assert(INVENTORY_ITEMS.flyer && INVENTORY_ITEMS.produce && INVENTORY_ITEMS.brochure, 'all item definitions exist');
});

run('viewer visibility and map markers follow seat ownership', (fixture) => {
  const { inventory } = fixture;
  inventory.setViewSeat('p1');
  assert(inventory.meshes.get(`pickup:${firstSource}:p1`).visible, 'P1 pickup is visible in P1 view');
  assert(!inventory.meshes.get(`pickup:${firstSource}:p2`).visible, 'P2 duplicate is hidden in P1 view');
  equal(inventory.mapMarkers('p1').length, 10, 'P1 map marker count');
  equal(inventory.mapMarkers('p2').length, 10, 'P2 map marker count');
  const marker = inventory.mapMarkers('p1').find((item) => item.id === `${firstSource}:p1`);
  near(marker.x, inventory.meshes.get(`pickup:${firstSource}:p1`).position.x, 'marker follows pickup x');
  near(marker.z, inventory.meshes.get(`pickup:${firstSource}:p1`).position.z, 'marker follows pickup z');
  const { id } = pickupAt(fixture, 'p1');
  inventory.setViewSeat('p1');
  assert(!inventory.meshes.get(`pickup:${id}`).visible, 'collected P1 copy is hidden');
  assert(inventory.meshes.get(`pickup:${firstSource}:p2`).visible, 'remaining P2 copy is visible');
  assert(!inventory.mapMarkers('p1').some((marker) => marker.id === id), 'collected copy leaves P1 map');
  assert(inventory.mapMarkers('p2').some((marker) => marker.id === `${firstSource}:p2`), 'independent P2 copy remains on map');
});

run('players can collect their separate copies of the same pickup', (fixture) => {
  const p1 = pickupAt(fixture, 'p1');
  const p2 = pickupAt(fixture, 'p2');
  assert(p1.picked && p2.picked, 'both copies can be collected');
  assert(p1.id !== p2.id, 'player copies use distinct instance ids');
  equal(fixture.inventory.state.instances[p1.id].owner, 'p1', 'P1 owns the P1 instance');
  equal(fixture.inventory.state.instances[p2.id].owner, 'p2', 'P2 owns the P2 instance');
});

run('pickup requires on-foot mode, permission and a closed inventory', (fixture) => {
  const { inventory, p1 } = fixture;
  const mesh = inventory.meshes.get(`pickup:${firstSource}:p1`);
  p1.entities.person.position.copy(mesh.position);
  p1.activeMode = 'car';
  equal(inventory.tryPickup('p1', p1), false, 'cannot collect from a vehicle');
  p1.activeMode = 'person';
  equal(inventory.tryPickup('p1', p1, false), false, 'caller can disallow collection');
  inventory.open('p1');
  equal(inventory.tryPickup('p1', p1), false, 'cannot collect while inventory is open');
  inventory.close('p1');
});

run('nearby pickup prompt names the item and keyboard action', (fixture) => {
  const { inventory, p1 } = fixture;
  const mesh = inventory.meshes.get(`pickup:${firstSource}:p1`);
  p1.entities.person.position.copy(mesh.position);
  inventory.updateSeat('p1', p1);
  assert(!inventory.prompts.p1.hidden, 'nearby item prompt is visible');
  assert(inventory.prompts.p1.textContent.includes('Campus event flyer'), 'prompt identifies the pickup');
  assert(inventory.prompts.p1.textContent.includes('Press F'), 'prompt shows the keyboard action');
  inventory.open('p1');
  inventory.updateSeat('p1', p1);
  assert(inventory.prompts.p1.hidden, 'prompt hides while inventory is open');
});

run('collection persists and restores the player inventory after reload', (fixture) => {
  const { id, picked } = pickupAt(fixture, 'p1');
  assert(picked, 'pickup succeeds');
  fixture.inventory.toggleHeld('p1');
  const reloaded = createFixture(fixture.saved);
  try {
    equal(reloaded.inventory.state.players.p1.items[0], id, 'saved item returns to P1');
    equal(reloaded.inventory.state.instances[id].place, 'inventory', 'saved instance remains stored');
    equal(reloaded.inventory.state.instances[id].owner, 'p1', 'saved owner is retained');
    equal(reloaded.inventory.state.players.p1.held, id, 'held state is restored');
  } finally {
    reloaded.dispose();
  }
});

run('inventory capacity stops at eight items and reports full', (fixture) => {
  const { inventory, p1 } = fixture;
  for (const source of INVENTORY_PICKUPS.slice(0, CAPACITY)) {
    const result = pickupAt(fixture, 'p1', source.id);
    assert(result.picked, `collected ${source.id}`);
  }
  equal(inventory.state.players.p1.items.length, CAPACITY, 'capacity reached exactly');
  const ninth = INVENTORY_PICKUPS[CAPACITY];
  const result = pickupAt(fixture, 'p1', ninth.id);
  assert(result.picked, 'nearby full pickup is handled');
  equal(inventory.state.players.p1.items.length, CAPACITY, 'ninth item is not stored');
  assert(fixture.notices.includes('Inventory full'), 'full inventory notice is shown');
  assert(inventory.nearbyName('p1', p1).includes('Inventory full'), 'nearby prompt indicates full capacity');
});

run('dropping removes the item from the carrier and creates a shared world object', (fixture) => {
  const { inventory, p1 } = fixture;
  const { id, picked } = pickupAt(fixture, 'p1');
  assert(picked, 'pickup succeeds before drop');
  p1.entities.person.position.set(10000, 0, 10000);
  inventory.drop('p1');
  equal(inventory.state.players.p1.items.length, 0, 'dropped item is removed from carrier');
  equal(inventory.state.instances[id].place, 'dropped', 'instance now belongs to the world');
  const dropped = inventory.meshes.get(`dropped:${id}`);
  assert(dropped && dropped.parent === inventory.worldRoot, 'dropped model is attached to world root');
  assert(dropped.visible, 'dropped model is visible');
  for (const seat of ['p1', 'p2']) {
    assert(inventory.mapMarkers(seat).some((marker) => marker.id === id && marker.dropped), `${seat} map shows dropped item`);
  }
});

run('the other player can collect an item dropped away from authored pickup locations', (fixture) => {
  const { inventory, p1, p2 } = fixture;
  const { id } = pickupAt(fixture, 'p1');
  p1.entities.person.position.set(10000, 0, 10000);
  inventory.drop('p1');
  const dropped = inventory.meshes.get(`dropped:${id}`);
  p2.entities.person.position.set(dropped.position.x, 0, dropped.position.z);
  assert(inventory.tryPickup('p2', p2), 'P2 can pick up the dropped instance');
  equal(inventory.state.instances[id].place, 'inventory', 'dropped instance returns to inventory');
  equal(inventory.state.instances[id].owner, 'p2', 'P2 becomes owner');
  assert(inventory.state.players.p2.items.includes(id), 'P2 inventory contains dropped instance');
  assert(inventory.state.instances[`${firstSource}:p2`].place === 'pickup', 'P2 authored copy remains independently available');
});

run('dropped positions and shared map markers survive reload', (fixture) => {
  const { inventory, p1 } = fixture;
  const { id } = pickupAt(fixture, 'p1');
  p1.entities.person.position.set(10000, 0, 10000);
  inventory.drop('p1');
  const location = { x: inventory.state.instances[id].x, y: inventory.state.instances[id].y, z: inventory.state.instances[id].z };
  const reloaded = createFixture(fixture.saved);
  try {
    const instance = reloaded.inventory.state.instances[id];
    equal(instance.place, 'dropped', 'dropped state restored');
    near(instance.x, location.x, 'dropped x restored');
    near(instance.y, location.y, 'dropped y restored');
    near(instance.z, location.z, 'dropped z restored');
    assert(reloaded.inventory.meshes.has(`dropped:${id}`), 'dropped physical mesh restored');
    for (const seat of ['p1', 'p2']) assert(reloaded.inventory.mapMarkers(seat).some((marker) => marker.id === id), `${seat} sees restored marker`);
  } finally {
    reloaded.dispose();
  }
});

run('opening inventory protects only that player while the other player stays active', (fixture) => {
  const { inventory, p1, p2, openChanges } = fixture;
  p1.entities.person.position.set(11, 0, 22);
  p1.entities.person.heading = 0.7;
  inventory.open('p1');
  assert(inventory.isOpen('p1'), 'P1 inventory opens');
  assert(!inventory.isOpen('p2'), 'P2 inventory remains closed');
  assert(!inventory.panels.p1.hidden && !inventory.shields.p1.hidden, 'P1 panel and shield are visible');
  equal(openChanges.at(-1).seat, 'p1', 'open callback is seat-local');
  equal(openChanges.at(-1).open, true, 'open callback reports state');
  p1.entities.person.position.set(90, 4, 90);
  p1.entities.person.heading = 2;
  inventory.enforceProtection('p1');
  near(p1.entities.person.position.x, 11, 'P1 x remains paused');
  near(p1.entities.person.position.z, 22, 'P1 z remains paused');
  near(p1.entities.person.heading, 0.7, 'P1 heading remains paused');
  p2.entities.person.position.set(900, 0, 901);
  inventory.enforceProtection('p2');
  near(p2.entities.person.position.x, 900, 'P2 can keep moving');
  const p2Pickup = inventory.meshes.get(`pickup:${firstSource}:p2`);
  p2.entities.person.position.copy(p2Pickup.position);
  inventory.updateSeat('p2', p2);
  assert(!inventory.prompts.p2.hidden, 'P2 can still reach and see a pickup prompt');
  inventory.close('p1');
  assert(!inventory.isOpen('p1') && inventory.panels.p1.hidden && inventory.shields.p1.hidden, 'closing releases P1');
});

run('inventory dialog renders eight slots and action buttons', ({ inventory }) => {
  const { id } = pickupAt({ inventory, p1: makeController([0, 0, 0]), p2: makeController([0, 0, 0]) }, 'p1');
  inventory.open('p1');
  equal(inventory.panels.p1._slots.children.length, CAPACITY, 'slot count');
  assert(inventory.panels.p1._slots.children[0].getAttribute('aria-label').includes('Campus event flyer'), 'slot is labelled with item');
  assert(inventory.panels.p1._toggle && inventory.panels.p1._drop, 'hold and drop actions exist');
  assert(inventory.state.players.p1.items.includes(id), 'item appears in dialog state');
});

run('toolbar count updates as items are collected', (fixture) => {
  const toolbar = document.createElement('div');
  toolbar.id = 'hud-toolbar';
  const compactBar = document.createElement('div');
  compactBar.id = 'compact-bar';
  const p2Hud = document.createElement('div');
  p2Hud.className = 'p2-hud';
  document.body.append(toolbar);
  document.body.append(compactBar, p2Hud);
  try {
    const fresh = createFixture();
    try {
      const button = document.getElementById('btn-inventory');
      const touchButton = document.getElementById('btn-touch-inventory');
      const p2Button = document.getElementById('btn-p2-inventory');
      assert(button, 'inventory toolbar button is created');
      assert(touchButton && p2Button, 'touch and second-player buttons are created');
      equal(button.querySelector('.inventory-count').textContent, '0/8', 'initial count');
      equal(touchButton.querySelector('.inventory-count').textContent, '0/8', 'touch count starts empty');
      equal(p2Button.querySelector('.inventory-count').textContent, '0/8', 'P2 count starts empty');
      touchButton.click();
      assert(fresh.inventory.isOpen('p1') && !fresh.inventory.isOpen('p2'), 'touch button opens only P1 inventory');
      touchButton.click();
      pickupAt(fresh, 'p1');
      equal(button.querySelector('.inventory-count').textContent, '1/8', 'count after collection');
      equal(touchButton.querySelector('.inventory-count').textContent, '1/8', 'touch count after collection');
      equal(p2Button.querySelector('.inventory-count').textContent, '0/8', 'P2 count remains independent');
      assert(button.getAttribute('aria-label').includes('1 of 8'), 'accessible count updates');
      pickupAt(fresh, 'p2');
      equal(p2Button.querySelector('.inventory-count').textContent, '1/8', 'P2 count updates for P2');
      p2Button.click();
      assert(fresh.inventory.isOpen('p2') && !fresh.inventory.isOpen('p1'), 'P2 button opens only P2 inventory');
    } finally {
      fresh.dispose();
    }
  } finally {
    toolbar.remove(); compactBar.remove(); p2Hud.remove();
  }
});

run('holding, stowing and held mesh transforms work on foot', (fixture) => {
  const { inventory, p1 } = fixture;
  const { id } = pickupAt(fixture, 'p1');
  inventory.toggleHeld('p1');
  equal(inventory.state.players.p1.held, id, 'item is held');
  inventory.updateSeat('p1', p1);
  assert(inventory.heldMeshes.p1.visible, 'held item is visible');
  assert(inventory.heldMeshes.p1.parent === inventory.worldRoot, 'held model shares dynamic matrix root');
  inventory.worldRoot.updateMatrixWorld();
  near(inventory.heldMeshes.p1.matrixWorld.elements[12], inventory.heldMeshes.p1.position.x, 'held world x');
  inventory.toggleHeld('p1');
  equal(inventory.state.players.p1.held, null, 'item is stowed');
  p1.activeMode = 'car';
  inventory.toggleHeld('p1');
  equal(inventory.state.players.p1.held, null, 'vehicle cannot hold an item');
  assert(fixture.notices.includes('You need to be on foot to hold an item'), 'on-foot notice shown');
});

run('gamepad actions open, select, hold and close the inventory', (fixture) => {
  const { inventory } = fixture;
  const first = pickupAt(fixture, 'p1');
  const second = pickupAt(fixture, 'p1', INVENTORY_PICKUPS[1].id);
  assert(first.picked && second.picked, 'two items collected');
  inventory.gamepad('p1', { toggle: true });
  assert(inventory.isOpen('p1'), 'toggle opens dialog');
  inventory.gamepad('p1', { step: -1 });
  equal(inventory.selectedId('p1'), first.id, 'navigation selects previous slot');
  equal(inventory.state.players.p1.held, first.id, 'selecting item holds it on foot');
  inventory.gamepad('p1', { hold: true });
  equal(inventory.state.players.p1.held, null, 'hold action stows selected item');
  inventory.gamepad('p1', { close: true });
  assert(!inventory.isOpen('p1'), 'close action closes dialog');
});

run('dropping is rejected while seated in a vehicle', (fixture) => {
  const { inventory, p1 } = fixture;
  const { id } = pickupAt(fixture, 'p1');
  p1.activeMode = 'car';
  inventory.drop('p1');
  assert(inventory.state.players.p1.items.includes(id), 'item remains carried');
  equal(inventory.state.instances[id].place, 'inventory', 'instance remains stored');
  assert(fixture.notices.includes('You need to be on foot to drop an item'), 'on-foot notice shown');
});

run('unsafe terrain can reject a drop without losing the item', (fixture) => {
  const { inventory, p1 } = fixture;
  const { id } = pickupAt(fixture, 'p1');
  p1.entities.person.position.set(10000, 0, 10000);
  p1.clearSpot = () => false;
  inventory.drop('p1');
  assert(inventory.state.players.p1.items.includes(id), 'item remains in inventory');
  equal(inventory.state.instances[id].place, 'inventory', 'instance remains stored');
  assert(fixture.notices.includes('No safe place to drop it'), 'safe-place notice shown');
});

run('reset returns stored and dropped instances to their authored locations', (fixture) => {
  const { inventory, p1 } = fixture;
  const { id } = pickupAt(fixture, 'p1');
  p1.entities.person.position.set(10000, 0, 10000);
  inventory.drop('p1');
  assert(inventory.meshes.has(`dropped:${id}`), 'drop exists before reset');
  inventory.reset();
  equal(inventory.state.players.p1.items.length, 0, 'inventory emptied');
  equal(inventory.state.instances[id].place, 'pickup', 'instance returns to source');
  assert(!inventory.meshes.has(`dropped:${id}`), 'dropped mesh removed');
  equal(inventory.mapMarkers('p1').length, 10, 'P1 source markers restored');
});

run('saved inventory data is sanitized for duplicates, capacity and invalid held ids', (fixture) => {
  const raw = fixture.saved;
  const ids = INVENTORY_PICKUPS.slice(0, CAPACITY + 1).map((source) => `${source.id}:p1`);
  for (const id of ids) Object.assign(raw.instances[id], { place: 'inventory', owner: 'p1' });
  raw.players.p1.items = [ids[0], ids[0], ...ids.slice(1)];
  raw.players.p1.held = ids[CAPACITY];
  const restored = createFixture(raw);
  try {
    equal(restored.inventory.state.players.p1.items.length, CAPACITY, 'restored inventory respects capacity');
    equal(new Set(restored.inventory.state.players.p1.items).size, CAPACITY, 'restored inventory removes duplicates');
    equal(restored.inventory.state.players.p1.held, null, 'held item outside accepted slots is cleared');
    equal(restored.inventory.state.instances[ids[CAPACITY]].place, 'pickup', 'unclaimed overflow item returns to source');
  } finally {
    restored.dispose();
  }
});

run('unsupported save version starts with a clean inventory', (fixture) => {
  const invalid = fixture.saved;
  invalid.version = 999;
  invalid.players.p1.items = [`${firstSource}:p1`];
  const restored = createFixture(invalid);
  try {
    equal(restored.inventory.state.players.p1.items.length, 0, 'unsupported version is discarded');
    equal(restored.inventory.state.instances[`${firstSource}:p1`].place, 'pickup', 'authored pickup is restored');
  } finally {
    restored.dispose();
  }
});

run('pickup matrices update after scene auto updates are disabled', ({ inventory }) => {
  const flyer = inventory.meshes.get(`pickup:${firstSource}:p1`);
  near(flyer.matrixWorld.elements[12], 0, 'new pickup starts with stale world matrix');
  inventory.worldRoot.updateMatrixWorld();
  near(flyer.matrixWorld.elements[12], flyer.position.x, 'pickup world x');
  near(flyer.matrixWorld.elements[13], flyer.position.y, 'pickup world y');
  near(flyer.matrixWorld.elements[14], flyer.position.z, 'pickup world z');
  const previousY = flyer.position.y;
  flyer.position.y += 0.25;
  inventory.worldRoot.updateMatrixWorld();
  near(flyer.matrixWorld.elements[13], previousY + 0.25, 'animated pickup world y');
});

run('nested apple geometry inherits parent rotation and translation', ({ inventory }) => {
  const apple = inventory.meshes.get('pickup:diag-apple-test-01:p1');
  inventory.worldRoot.updateMatrixWorld();
  const body = apple.children.find((child) => child.isGroup);
  assert(body, 'apple body group exists');
  const expected = new THREE.Matrix4().multiplyMatrices(apple.matrixWorld, body.matrix);
  for (let i = 0; i < 16; i++) near(body.matrixWorld.elements[i], expected.elements[i], `apple matrix element ${i}`);
});

run('dropped objects created after startup use the dynamic matrix root', (fixture) => {
  const { inventory } = fixture;
  const id = `${firstSource}:p1`;
  Object.assign(inventory.state.instances[id], { place: 'dropped', owner: 'p1', x: 123, y: 4, z: -56, heading: 0.4 });
  inventory.syncDroppedMeshes();
  const dropped = inventory.meshes.get(`dropped:${id}`);
  assert(dropped && dropped.parent === inventory.worldRoot, 'late dropped item is parented to dynamic root');
  inventory.worldRoot.updateMatrixWorld();
  near(dropped.matrixWorld.elements[12], 123, 'dropped world x');
  near(dropped.matrixWorld.elements[13], 4 + 0.012, 'dropped world y');
  near(dropped.matrixWorld.elements[14], -56, 'dropped world z');
});

for (const result of checks) {
  const row = document.createElement('li');
  row.textContent = result.passed ? `PASS ${result.name}` : `FAIL ${result.name}: ${result.error.message}`;
  row.dataset.result = result.passed ? 'pass' : 'fail';
  results.append(row);
}

const failed = checks.filter((result) => !result.passed);
status.dataset.result = failed.length ? 'fail' : 'pass';
status.textContent = failed.length ? `${failed.length} of ${checks.length} checks failed` : `All ${checks.length} checks passed`;
console.log(`[inventory tests] ${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) throw failed[0].error;
