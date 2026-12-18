// Run with Node 22.15 or later: node --test tests/campus-activities.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { installBrowser } from '../native/host/shim/env.js';

const web = new URL('../Web/', import.meta.url);
const html = readFileSync(new URL('index.html', web), 'utf8');
// Resolve the same Three.js modules as the game's import map.
const imports = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
registerHooks({
  resolve(specifier, context, next) {
    const prefix = Object.keys(imports).find((key) => key.endsWith('/') && specifier.startsWith(key));
    const path = imports[specifier] ?? (prefix && imports[prefix] + specifier.slice(prefix.length));
    return next(path ? new URL(path, web).href : specifier, context);
  }
});

function installPage(now, storage) {
  installBrowser({
    now, storage, ownClock: true, userAgent: 'Campus activity tests',
    createGL: () => null, readFile: () => null,
    log(level, message) { if (level === 'error') assert.fail(message); }
  }, html);
}

installPage(() => 0);
const { Scene, Vector3 } = await import('three/webgpu');
const { load, save } = await import('../Web/lamp-game.js');
const { CityMapSystem } = await import('../Web/js/city-map.js');
const { createCampusQuest } = await import('../Web/js/campus-quest.js');
const { createBikeTimeTrial, crossesBikeGate } = await import('../Web/js/bike-time-trial.js');
const { GEO } = await import('../Web/js/city-geodata.js');

const TOUR_STOPS = [
  'East Quad', 'The Diag', 'Hill Auditorium', 'Michigan League',
  'University of Michigan Museum of Art', 'Michigan Union'
];
const ANSWERS = [
  'East University Avenue', 'M', 'A row of columns', 'Michigan League',
  'University of Michigan Museum of Art', 'The Diag'
];
const BIKE_ROADS = ['E University Ave', 'E University Ave', 'Hill St', 'Church St', 'Church St'];

test('map canvas teleports near tour pins and the controller selects pins', (t) => {
  const f = fixture(t);
  const { map, el } = f;
  el('tour-start').click();
  el('tour-map').click();
  const rect = map.fullCanvas.getBoundingClientRect();
  for (const pointerType of ['mouse', 'touch']) {
    for (const type of ['pointerdown', 'pointerup']) {
      map.fullCanvas.dispatchEvent(new PointerEvent(type, {
        button: 0, pointerId: 1, pointerType,
        clientX: rect.left + rect.width / 2 + 15,
        clientY: rect.top + rect.height / 2
      }));
    }
  }
  assert.equal(f.mapTeleports(), 2);
  map.campusClue.hidden = true;
  map.gamepad({ move: { x: 0, y: 0 }, pan: { x: 0, y: 0 }, zoom: 0, go: true }, 0);
  assert.equal(map.campusClue.hidden, false);
  assert.match(map.campusClue.textContent, /East Quad/);
  assert.equal(f.mapTeleports(), 2);
});

test('the stop picker opens every tour clue when map pins overlap', (t) => {
  const { map, el, mapTeleports } = fixture(t);
  assert.equal(map.campusMapTour.hidden, true);
  el('tour-start').click();
  el('tour-map').click();
  const position = map.campusStops[0];
  map.setCampusTour(map.campusStops.map((stop) => ({ ...stop, x: position.x, z: position.z })), 0);
  assert.equal(map.campusMapTour.hidden, false);
  assert.equal(new Set(map.campusPinButtons.map((pin) => pin.style.transform)).size, 1);
  const canvas = map.fullCanvas.getBoundingClientRect();
  const left = canvas.left + 300, top = canvas.top + 200;
  map.campusPicker.getBoundingClientRect = () => ({ left, top, right: left + 264, bottom: top + 44 });
  for (const [index, button] of map.campusPickerButtons.entries()) {
    button.getBoundingClientRect = () => ({
      left: left + index * 44, right: left + (index + 1) * 44, top, bottom: top + 44, width: 44, height: 44
    });
  }
  for (const [index, button] of map.campusPickerButtons.entries()) {
    assert.match(button.getAttribute('aria-label'), new RegExp(TOUR_STOPS[index]));
    button.click();
    assert.match(map.campusClue.textContent, new RegExp(TOUR_STOPS[index]));
    map.selectCampusStop((index + 1) % TOUR_STOPS.length);
    Object.assign(map.cursor, { on: true, x: 322 + index * 44, y: 222 });
    map.gamepad({ move: { x: 0, y: 0 }, pan: { x: 0, y: 0 }, go: true }, 0);
    assert.match(map.campusClue.textContent, new RegExp(TOUR_STOPS[index]));
  }
  assert.equal(mapTeleports(), 0);
});

function fixture(t, { savedBest = null, storage } = {}) {
  let now = 0;
  installPage(() => now, storage);
  const scene = new Scene();
  const player = { position: new Vector3(1047.5, 10, 582), heading: 0 };
  const controllers = {
    activeMode: 'person',
    getActiveEntity: () => player,
    getGroundHeight: () => 10
  };
  let mapTeleports = 0;
  const map = new CityMapSystem({
    controllerManager: controllers,
    cameraSystem: { currentLookAt: player.position, currentPos: new Vector3(0, 10, -1) },
    trafficSystem: { cars: [], buses: [] },
    onTeleport: () => { mapTeleports++; }
  });
  const storageKey = 'campus-bike-trial-best-test';
  if (savedBest !== null) save(storageKey, savedBest);
  const tour = createCampusQuest(scene, controllers, map);
  const bike = createBikeTimeTrial({
    scene, controllers, map,
    placeAtStart({ x, z }) {
      controllers.activeMode = 'cyclist';
      player.position.set(x, 10, z);
      bike.cancelTeleport();
    },
    loadBest: () => load(storageKey),
    saveBest: (ms) => save(storageKey, ms)
  });
  t.after(() => {
    if (map.isFullMapOpen) map.toggleFullMap(false);
    bike.dispose();
    tour.dispose();
    map.release();
  });
  const el = (name) => document.querySelector(`[data-${name}]`);
  const answer = (text) => [...document.querySelectorAll('[data-tour-choice]')]
    .find((button) => button.textContent === text);
  const tick = (ms = 0) => {
    now += ms;
    bike.update(now);
    tour.update();
  };
  const arrive = ({ x, z }, y = 10) => {
    player.position.set(x, y, z);
    tick();
  };
  const rideTo = (target, ms = 200) => {
    const position = player.position;
    // Advance in frame-sized steps, keeping movement below the discontinuity limit.
    while (position.distanceTo(target) > 6) {
      position.lerp(target, 6 / position.distanceTo(target));
      tick(ms);
    }
    position.copy(target);
    tick(ms);
  };
  const gateSide = (gate, offset, across = 0, height = 10) => new Vector3(
    gate.x + Math.sin(gate.heading) * offset + Math.cos(gate.heading) * across,
    height,
    gate.z + Math.cos(gate.heading) * offset - Math.sin(gate.heading) * across
  );
  const bikeWorld = scene.getObjectByName('Bike Trial Gates');
  const startBike = () => {
    el('bike-start').click();
    assert.equal(map.bikeTrial, null);
    assert.equal(bikeWorld.visible, false);
    tick(2999);
    assert.equal(map.bikeTrial, null);
    tick(1);
    assert.equal(bikeWorld.visible, true);
    return map.bikeTrial.gates;
  };
  return {
    map, bike, bikeWorld, controllers, player, el, answer, tick, arrive, rideTo, gateSide, startBike,
    mapTeleports: () => mapTeleports, best: () => load(storageKey)
  };
}

test('all six walking checkpoints have guides, map clues and a valid answer', (t) => {
  const f = fixture(t);
  const { map, el, answer, arrive } = f;
  el('tour-start').click();
  assert.deepEqual(map.campusStops.map(({ landmark }) => landmark), TOUR_STOPS);
  assert.equal(map.campusPinButtons.length, 6);
  el('tour-map').click();
  assert.equal(map.isFullMapOpen, true);
  assert.equal(map.viewCenterX, map.campusStops[0].x);
  assert.equal(map.viewCenterZ, map.campusStops[0].z);
  for (const [index, pin] of map.campusPinButtons.entries()) {
    assert.equal(pin.hidden, false, TOUR_STOPS[index]);
    pin.click();
    assert.match(map.campusClue.textContent, new RegExp(TOUR_STOPS[index]));
  }
  assert.equal(f.mapTeleports(), 0);
  map.toggleFullMap(false);

  arrive(map.campusStops.at(-1));
  el('tour-talk').click();
  assert.match(el('tour-dialogue').textContent, /East Quad/);
  assert.equal(map.campusNext, 0);
  for (const [index, stop] of map.campusStops.entries()) {
    arrive(stop);
    assert.equal(el('tour-talk').textContent, `Talk to ${stop.guide}`);
    assert.equal(map.campusPinButtons[index].dataset.state, 'next');
    el('tour-talk').click();
    assert.equal(map.campusNext, index);
    const correct = answer(ANSWERS[index]);
    assert.ok(correct);
    const wrong = [...document.querySelectorAll('[data-tour-choice]')].find((button) => button !== correct);
    wrong.click();
    assert.match(el('tour-feedback').textContent, /Try again/);
    assert.equal(map.campusNext, index);
    correct.click();
    assert.equal(map.campusPinButtons[index].textContent, '✓');
    correct.click();
    assert.equal(map.campusNext, index + 1, 'repeat input cannot double-count');
  }
  assert.match(el('tour-status').textContent, /all 6 checkpoints/);
  el('tour-dismiss').click();
  assert.equal(el('tour-status').textContent, '');
  assert.equal(map.campusPinButtons.filter(({ dataset }) => dataset.state === 'completed').length, 6);
  el('tour-start').click();
  assert.equal(map.campusNext, 0);
  assert.equal(map.campusPinButtons[0].dataset.state, 'next');
});

test('walking progress survives vehicle changes, while conversations require an eligible pedestrian', (t) => {
  const { map, el, answer, arrive, tick, controllers, player } = fixture(t);
  el('tour-start').click();
  const eastQuad = map.campusStops[0];
  arrive(eastQuad, 12);
  assert(el('tour-talk').hidden);
  arrive(eastQuad);
  player.onBus = true;
  tick();
  assert(el('tour-talk').hidden);
  player.onBus = false;
  tick();
  el('tour-talk').click();
  el('tour-map').click();
  tick();
  assert(el('tour-activity').hidden);
  answer(ANSWERS[0]).click();
  assert.equal(map.campusNext, 0);
  map.toggleFullMap(false);
  tick();
  assert.equal(el('tour-activity').hidden, false);
  answer(ANSWERS[0]).click();

  arrive(map.campusStops[1]);
  el('tour-talk').click();
  const samAnswer = answer(ANSWERS[1]);
  for (const mode of ['car', 'cyclist', 'helicopter', 'kayak']) {
    controllers.activeMode = mode;
    tick();
    assert(el('tour-talk').hidden, mode);
    assert(el('tour-activity').hidden, mode);
    samAnswer.click();
    assert.equal(map.campusNext, 1, mode);
  }
  controllers.activeMode = 'person';
  tick();
  assert.equal(el('tour-talk').textContent, 'Talk to Sam');
  el('tour-talk').click();
  answer(ANSWERS[1]).click();
  assert.equal(map.campusNext, 2);
});

test('gate crossing requires forward travel through the opening, including between frames', () => {
  const gate = { x: 0, y: 10, z: 0, heading: 0 };
  const sample = (x, z, y = 10) => ({ x, y, z });
  const crosses = (a, b) => crossesBikeGate(a, b, gate);
  assert(crosses(sample(0, -8), sample(0, 8)));
  assert(crosses(sample(6, -3), sample(-6, 3)));
  assert(!crosses(sample(0, 4), sample(0, -4)), 'reverse crossing');
  assert(!crosses(sample(6, -4), sample(6, 4)), 'outside the posts');
  assert(!crosses(sample(0, -4, 13.1), sample(0, 4, 13.1)), 'above the crossbar');
  assert(!crosses(sample(0, -4, 8), sample(0, 4, 8)), 'below the road');
  assert(!crosses(sample(0, -4), sample(0, -1)), 'approach without crossing');
  assert(crossesBikeGate(sample(-3, 0), sample(3, 0), { ...gate, heading: Math.PI / 2 }));
});

function distanceToRoad({ x, z }, name) {
  let closest = Infinity;
  for (const [road, , , , , points] of GEO.roads) {
    if (road !== name) continue;
    for (let i = 0; i + 3 < points.length; i += 2) {
      const [ax, az, bx, bz] = points.slice(i, i + 4);
      const dx = bx - ax, dz = bz - az;
      const lengthSquared = dx * dx + dz * dz;
      if (!lengthSquared) continue;
      const fraction = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lengthSquared));
      closest = Math.min(closest, Math.hypot(x - ax - fraction * dx, z - az - fraction * dz));
    }
  }
  return closest;
}

function bikePinLabels(map, { minimap = false } = {}) {
  const ctx = minimap ? map.miniCtx : map.fullCtx;
  const labels = [];
  const original = ctx.fillText;
  ctx.fillText = function (text, ...rest) {
    if (this.fillStyle === '#10303c' || this.fillStyle === '#eaffff') labels.push(String(text));
    return original.call(this, text, ...rest);
  };
  try {
    if (minimap) map.renderMinimap();
    else map.renderFullMap();
  } finally { ctx.fillText = original; }
  return labels;
}

test('all five bike gates align with the mapped roads and appear only during the run', (t) => {
  const { map, el, bike, bikeWorld, startBike, rideTo, gateSide } = fixture(t);
  assert.deepEqual(bikePinLabels(map, { minimap: true }), []);
  map.toggleFullMap(true);
  assert.deepEqual(bikePinLabels(map), []);
  map.toggleFullMap(false);
  const gates = startBike();
  assert.equal(gates.length, 5);
  assert.equal(bikeWorld.children.length, 5);
  assert.deepEqual(bikePinLabels(map, { minimap: true }), ['1']);
  gates.forEach((gate, index) => {
    assert(distanceToRoad(gate, BIKE_ROADS[index]) < 1, BIKE_ROADS[index]);
    assert.equal(gate.group.position.x, gate.x);
    assert.equal(gate.group.position.z, gate.z);
  });
  el('bike-map').click();
  assert.equal(map.isFullMapOpen, true);
  assert.deepEqual(bikePinLabels(map).sort(), ['1', '2', '3', '4', '5']);
  map.toggleFullMap(false);

  // Take a parallel path past gate 1, then cross gate 2 while gate 1 is pending.
  rideTo(new Vector3(1070, 10, 560));
  rideTo(new Vector3(1070, 10, 725));
  rideTo(gateSide(gates[1], -3));
  rideTo(gateSide(gates[1], 3));
  assert.equal(map.bikeTrial.next, 0);
  rideTo(gateSide(gates[0], -3));
  rideTo(gateSide(gates[0], 3));
  assert.equal(map.bikeTrial.next, 1);
  assert.deepEqual(bikePinLabels(map, { minimap: true }), ['2']);
  el('bike-map').click();
  assert.deepEqual(bikePinLabels(map).sort(), ['2', '3', '4', '5', '✓']);
  bike.cancelTeleport();
  assert.equal(map.bikeTrial, null);
  assert.equal(bikeWorld.visible, false);
  assert.deepEqual(bikePinLabels(map), []);
});

test('a trial stays active for 20 minutes and a slower ride cannot overwrite a saved record', (t) => {
  const f = fixture(t, { savedBest: 48000 });
  const { map, el, tick, startBike, rideTo, gateSide } = f;
  const gates = startBike();
  el('bike-map').click();
  tick(20 * 60 * 1000);
  assert.equal(el('bike-clock').textContent, '1200.00 s');
  assert.equal(map.bikeTrial.next, 0);
  assert.equal(f.bikeWorld.visible, true);
  map.toggleFullMap(false);

  function finishRide(stepMs) {
    for (const [index, gate] of gates.entries()) {
      rideTo(gateSide(gate, -3), stepMs);
      assert.equal(map.bikeTrial.next, index);
      rideTo(gateSide(gate, 3), stepMs);
      if (index < gates.length - 1) assert.equal(map.bikeTrial.next, index + 1);
    }
    assert.match(el('bike-status').textContent, /Finished/i);
    assert.equal(map.bikeTrial, null);
    assert.equal(f.bikeWorld.visible, false);
  }

  finishRide(200);
  assert.equal(f.best(), 48000);
  startBike();
  finishRide(150);
  assert(f.best() < 48000);
  assert.match(el('bike-status').textContent, /New personal best/);
  assert.equal(el('bike-best').textContent, `Personal best: ${(f.best() / 1000).toFixed(2)} s`);
});

test('changing bike roles or teleporting cancels the trial but preserves the walking tour', (t) => {
  const f = fixture(t, { savedBest: 48000 });
  const { map, el, answer, tick, arrive, controllers, startBike } = f;
  el('tour-start').click();
  arrive(map.campusStops[0]);
  el('tour-talk').click();
  answer(ANSWERS[0]).click();
  assert.equal(map.campusNext, 1);

  el('bike-start').click();
  controllers.activeMode = 'car';
  tick(1000);
  assert.match(el('bike-status').textContent, /Stay on the bike/);
  assert.equal(map.bikeTrial, null);
  assert.equal(map.campusNext, 1);

  for (const mode of ['person', 'car', 'helicopter', 'kayak']) {
    startBike();
    assert.equal(map.campusNext, 1);
    controllers.activeMode = mode;
    tick();
    assert.equal(map.bikeTrial, null, mode);
    assert.equal(f.bikeWorld.visible, false, mode);
    controllers.activeMode = 'cyclist';
    tick();
    assert.equal(map.bikeTrial, null, 'switching back cannot resume a canceled trial');
  }

  startBike();
  f.bike.cancelTeleport();
  assert.match(el('bike-status').textContent, /teleport/i);
  startBike();
  f.player.position.x += 100;
  tick();
  assert.equal(map.bikeTrial, null, 'large position jumps cannot score');
  startBike();
  el('bike-cancel').click();
  assert.equal(map.bikeTrial, null);
  assert.equal(f.best(), 48000);

  controllers.activeMode = 'person';
  arrive(map.campusStops[1]);
  el('tour-talk').click();
  answer(ANSWERS[1]).click();
  assert.equal(map.campusNext, 2);
});


test('reloading keeps the saved personal best and clears both active activities', (t) => {
  const values = new Map();
  const storage = {
    get: (key) => values.get(key),
    set: (key, value) => values.set(key, value),
    remove: (key) => values.delete(key),
    keys: () => [...values.keys()]
  };
  const first = fixture(t, { storage, savedBest: 42500 });
  first.el('tour-start').click();
  first.startBike();
  assert.equal(first.map.campusStops.length, 6);
  assert.equal(first.map.bikeTrial.gates.length, 5);

  const reloaded = fixture(t, { storage });
  assert.equal(reloaded.el('bike-best').textContent, 'Personal best: 42.50 s');
  assert.equal(reloaded.map.bikeTrial, null);
  assert.equal(reloaded.map.campusStops.length, 0);
  assert.equal(reloaded.bikeWorld.visible, false);
  assert.equal(reloaded.el('tour-start').textContent, 'Start Campus Tour');
});
