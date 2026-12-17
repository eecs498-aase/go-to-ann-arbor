import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HuntState, HUNT_STOPS } from '../Web/js/campus-hunt-state.js';

test('hunt requires starting, ordered on-foot collection, and resets hints between stops', () => {
  const state = new HuntState();
  assert.equal(state.collect(HUNT_STOPS[0], 'person'), false);
  state.start();
  assert.equal(state.collect(HUNT_STOPS[1], 'person'), false);
  assert.equal(state.collect(HUNT_STOPS[0], 'car'), false);
  for (let i = 0; i < 5; i++) state.revealHint();
  assert.equal(state.hintLevel, 3);
  assert.equal(state.collect(HUNT_STOPS[0], 'person'), true);
  assert.equal(state.hintLevel, 0);
  assert.equal(state.completed, false);
  assert.equal(state.collect(HUNT_STOPS[0], 'person'), false);
  assert.equal(state.collect(HUNT_STOPS[1], 'person'), true);
  assert.equal(state.completed, false);
  for (const stop of HUNT_STOPS.slice(2)) {
    assert.equal(state.completed, false);
    assert.equal(state.collect(stop, 'person'), true);
  }
  assert.equal(state.completed, true);
  assert.equal(state.collect(HUNT_STOPS[1], 'person'), false);
  state.start();
  assert.equal(state.index, 0);
  assert.equal(state.hintLevel, 0);
  assert.equal(state.completed, false);
});

test('stamp proximity has an eight-metre boundary', () => {
  const state = new HuntState(); state.start();
  const stop = state.stop;
  assert.equal(state.canCollect({ x: stop.x + 8, z: stop.z }, 'person'), true);
  assert.equal(state.canCollect({ x: stop.x + 8.01, z: stop.z }, 'person'), false);
});

// Exercise the actual UI switching function without loading the game's renderer/assets.
const main = await readFile(new URL('../Web/js/main.js', import.meta.url), 'utf8');
const travelSource = main.slice(main.indexOf('  function travelBy(mode) {'), main.indexOf('  // Reset game:', main.indexOf('  function travelBy(mode) {')));
function travelFixture(enabled) {
  const calls = [];
  const left = { position: { x: 123, y: 8, z: 456 }, heading: 1.2 };
  const entities = { person: left, car: { position: { x: 1000, z: 1000 } } };
  const cm = { entities, activeMode: 'person', getActiveEntity: () => left,
    teleportActiveTo: (...args) => calls.push(['place', ...args]) };
  const travel = new Function('controllerManager', 'document', 'GROUND_KINDS', 'airportPart', 'retakeGround', 'selectMode', 'goToStart', 'getInOrOut', `${travelSource}; return travelBy;`)(
    cm, { getElementById: () => ({ checked: enabled }) }, new Set(), { made: {} }, () => {},
    mode => { calls.push(['select', mode]); cm.activeMode = mode; }, mode => calls.push(['start', mode]), () => {});
  return { cm, calls, travel };
}
test('transportation enabled preserves position and heading with exact placement', () => {
  const { calls, travel } = travelFixture(true); travel('car');
  assert.deepEqual(calls, [['select', 'car'], ['place', 123, 456, 1.2, null, { exact: true }]]);
});
test('transportation disabled retains existing distant-vehicle travel behavior', () => {
  const { calls, travel } = travelFixture(false); travel('car');
  assert.deepEqual(calls, [['select', 'car'], ['start', 'car']]);
});
