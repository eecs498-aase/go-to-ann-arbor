import test from 'node:test';
import assert from 'node:assert/strict';
import { controls, frameTime, resetMotion, beginFrame, stepMotion } from '../../Web/js/squirrel/motion.js';
import { tryAttachment, stepAttachment, syncAttachment } from '../../Web/js/squirrel/climbing.js';
import { startRound, stepHeist, HEISTS } from '../../Web/js/squirrel/heists.js';
import { squirrelTakeoff } from '../../Web/js/squirrel/camera.js';

function vector(x = 0, y = 0, z = 0) {
  return { x, y, z, set(x, y, z) { Object.assign(this, { x, y, z }); return this; },
    copy(p) { return this.set(p.x, p.y, p.z); }, add(p) { return this.set(this.x + p.x, this.y + p.y, this.z + p.z); } };
}
function world() {
  const s = { position: vector(), heading: 0 }; resetMotion(s);
  return { s, keys: {}, getGroundHeight: () => 0, nearColliders: () => [], resolveHorizontalCollision() {} };
}
function frame(w, dt = 1 / 60) {
  dt = frameTime(dt); if (!dt) return;
  const input = controls(w.keys), pressed = beginFrame(w.s, input, dt);
  if (!pressed) tryAttachment(w.s, input, w);
  if (!stepAttachment(w.s, input, w, dt, pressed)) stepMotion(w.s, input, w, dt);
}
function advance(w, seconds, rate = 60) { for (let i = 0; i < Math.round(seconds * rate); i++) frame(w, 1 / rate); }
function treeWorld() {
  const w = world(); w.tree = { kind: 'tree', x: 0, z: 0, trunk: 0.3, height: 10 };
  w.collider = { knock: w.tree, maxY: 10 }; w.nearColliders = () => [w.collider];
  w.s.position.z = -0.65; w.keys.forward = true;
  return w;
}
function personWorld() {
  const w = world(); w.person = { x: 0, z: 0, placed: true, rig: { s: 1, yaw: 0.4 } };
  w.squirrelPeople = [w.person]; w.s.position.z = -0.5; w.keys.forward = true;
  return w;
}
function glider() { const w = treeWorld(); advance(w, 1.2); w.keys = { up: true }; frame(w); w.keys = {}; return w; }

test('run, sprint, reverse, decelerate', () => {
  const w = world(); w.keys.forward = true; advance(w, 1); assert.equal(w.s.speed, 3.2);
  w.keys.boost = true; advance(w, 0.5); assert.equal(w.s.speed, 6.2);
  w.keys = { backward: true }; advance(w, 1); assert(Math.abs(w.s.speed + 3.2) < 1e-9);
  w.keys = {}; advance(w, 0.3); assert.equal(w.s.speed, 0);
});
test('held jump launches once and lands without bouncing', () => {
  const w = world(); w.keys.up = true; frame(w); assert(w.s.position.y > 0);
  advance(w, 2); assert(w.s.grounded); assert.equal(w.s.position.y, 0);
  w.keys.up = false; frame(w); w.keys.up = true; frame(w); assert(w.s.position.y > 0);
});
test('early jump release produces a shorter hop', () => {
  const peak = held => { const w = world(); let high = 0;
    for (let i = 0; i < 120; i++) { w.keys.up = held || i === 0; frame(w, 1 / 120); high = Math.max(high, w.s.position.y); } return high; };
  assert(peak(true) > peak(false) * 1.5);
});
test('buffered landing and coyote jump both launch', () => {
  const w = world(); Object.assign(w.s, { grounded: false, verticalVel: -1 }); w.s.position.y = 0.02;
  w.keys.up = true; frame(w); frame(w); assert(w.s.position.y > 0 && !w.s.grounded);
  const c = world(); c.s.grounded = false; c.s.position.y = 0.2; c.s.coyote = 0.06;
  c.keys.up = true; frame(c); assert(c.s.verticalVel > 0);
});
test('wall blocks sprint and zeroes speed', () => {
  const w = world(); w.resolveHorizontalCollision = p => { p.z = Math.min(p.z, 1); };
  w.keys = { forward: true, boost: true }; advance(w, 1); assert.equal(w.s.position.z, 1); assert.equal(w.s.speed, 0);
});
test('curbs step up while larger drops become airborne', () => {
  const w = world(); w.getGroundHeight = (x, z) => z > 0.2 ? 0.22 : 0; w.keys.forward = true;
  advance(w, 0.5); assert.equal(w.s.position.y, 0.22); assert(w.s.grounded);
  w.getGroundHeight = () => -3; frame(w); assert(!w.s.grounded);
});
test('30, 60, and 120 Hz travel agree', () => {
  const travel = rate => { const w = world(); w.keys = { forward: true, boost: true }; advance(w, 2, rate); return w.s.position.z; };
  assert(Math.abs(travel(30) - travel(120)) < 0.02); assert(Math.abs(travel(60) - travel(120)) < 0.02);
});
test('bad and stalled frame times do not poison movement', () => {
  const w = world(); w.keys.forward = true;
  for (const dt of [0, -1, NaN, Infinity]) frame(w, dt);
  assert.equal(w.s.position.z, 0); frame(w, 1000); assert(w.s.position.z < 1);
  assert.deepEqual(controls({ forward: NaN, left: Infinity, right: -5 }), controls());
});
test('tree grabs, climbs, circles, holds, and caps height', () => {
  const w = treeWorld(); advance(w, 1); assert.equal(w.s.climbing.kind, 'tree'); assert(w.s.climbing.height > 2);
  const before = w.s.climbing.angle; w.keys = { left: true }; advance(w, 0.3); assert(w.s.climbing.angle > before);
  w.keys = {}; const y = w.s.position.y; advance(w, 0.3); assert.equal(w.s.position.y, y);
  w.keys.forward = true; advance(w, 4); assert.equal(w.s.climbing.height, 4.2);
});
test('tree facing, fallen tree, invalid collider and downward release', () => {
  const away = treeWorld(); away.s.heading = Math.PI; frame(away); assert(!away.s.climbing);
  for (const invalidate of [w => { w.tree.down = true; }, w => { w.collider.maxY = -1e6; }]) {
    const w = treeWorld(); advance(w, 0.4); invalidate(w); frame(w); assert(!w.s.climbing); assert(!w.s.gliding);
  }
  const down = treeWorld(); advance(down, 1); down.keys = { backward: true }; advance(down, 2); assert(!down.s.climbing); assert(down.s.grounded);
});
test('person head perch follows movement and shakes loose', () => {
  const w = personWorld(); advance(w, 0.7); assert.equal(w.s.climbing.kind, 'person'); assert.equal(w.s.climbing.height, 1.65);
  assert.equal(w.s.heading, 0.4); const x = w.s.position.x;
  w.person.x += 0.6; w.keys = {}; syncAttachment(w.s, w); assert(Math.abs(w.s.position.x - x - 0.6) < 1e-9);
  advance(w, 3.4); assert(!w.s.climbing);
});
test('head transform takes precedence over positional perch', () => {
  const w = personWorld(); advance(w, 0.7);
  w.person.rig.headTransform = p => p.set(4, 5, 6);
  const makeHead = () => ({ position: vector(), rotation: {}, up: { ...vector(), applyQuaternion() { return this; } } });
  syncAttachment(w.s, w, makeHead);
  assert.equal(w.s.position.x, 4); assert.equal(w.s.position.z, 6); assert.equal(w.s.position.y, 5.235);
});
test('invalid, seated, teleported and ragdoll people release attachments', () => {
  for (const invalidate of [p => { p.placed = false; }, p => { p.seat = {}; }, p => { p.x += 10; }, p => { p.ragdoll = true; }]) {
    const w = personWorld(); frame(w); invalidate(w.person); syncAttachment(w.s, w); assert(!w.s.climbing);
  }
});
test('mission student is climbable without ambient pedestrians', () => {
  const w = personWorld(); w.squirrelPeople = []; w.squirrelStudent = () => w.person;
  frame(w); assert.equal(w.s.climbing.person, w.person);
});
test('tree leap is outward, clears bark, starts glide, and cannot instantly regrab', () => {
  const w = glider(); assert(w.s.gliding); assert(!w.s.climbing); assert(w.s.climbCooldown > 0);
  assert(w.s.position.z < -0.3); assert(Math.cos(w.s.heading) < -0.99);
  w.keys = { forward: true }; frame(w); assert(!w.s.climbing);
});
test('only tree leaps glide; ordinary and person jumps stay ballistic', () => {
  const w = world(); w.keys.up = true; frame(w); assert(!w.s.gliding);
  const p = personWorld(); advance(p, 0.3); p.keys = { up: true }; frame(p); assert(!p.s.climbing); assert(!p.s.gliding);
});
test('glide carries, steers, limits sink and lands', () => {
  const w = glider(); advance(w, 1); assert(w.s.speed > 5); assert(w.s.verticalVel >= -1.401); assert(w.s.glideBlend > 0.95);
  const heading = w.s.heading; w.keys = { left: true }; advance(w, 0.3); assert(w.s.heading > heading + 0.5);
  w.keys = {}; advance(w, 10); assert(w.s.grounded && !w.s.gliding);
});
test('glide braking descends sooner and boost increases speed', () => {
  const flight = brake => { const w = glider(); w.keys = brake ? { backward: true } : {}; let time = 0;
    while (!w.s.grounded && time < 12) { frame(w); time += 1 / 60; } return time; };
  assert(flight(true) < flight(false) - 0.8);
  const w = glider(); w.keys = { boost: true }; advance(w, 0.3); assert(w.s.speed > 7);
});
test('reset clears motion but leaves earned meal state intact', () => {
  const w = glider(); w.s.meals = 3; resetMotion(w.s);
  assert(w.s.grounded); assert(!w.s.gliding && !w.s.climbing && !w.s.jumpHeld); assert.equal(w.s.meals, 3);
});
test('camera takeoff preserves world boom direction across angle wrap', () => {
  for (const [from, to, orbit] of [[0, Math.PI, 0], [3, -3, 1.1], [-3, 3, -2]]) {
    const t = squirrelTakeoff(from, to, orbit, true);
    assert(Math.abs(Math.sin(t.heading + t.orbitYaw - from - orbit)) < 1e-9);
    assert(Math.cos(t.heading + t.orbitYaw - from - orbit) > 0.999); assert(t.hold);
  }
  assert.deepEqual(squirrelTakeoff(1, NaN, 2, true), { heading: 1, orbitYaw: 2, hold: false });
  assert.equal(squirrelTakeoff(1, 3, 2, false).orbitYaw, 2);
});

const tick = (state, o = {}, dt = 0.1) => stepHeist(state, o, dt);
function progress(state, seconds, o = {}) { const events = []; for (let i = 0; i < Math.ceil(seconds * 60); i++) { const r = tick(state, o, 1 / 60); state = r.state; events.push(...r.events); } return { state, events }; }
const stolen = () => tick(startRound(), { atFood: true }).state;
test('saved progress clamps integers and rejects malformed values', () => {
  for (const value of [undefined, NaN, Infinity, '2', 1.5, {}]) assert.equal(startRound(value).index, 0);
  assert.equal(startRound(99).phase, 'complete'); assert.equal(startRound(-5).index, 0);
});
test('all three heists complete, with exactly one reward per delivery', () => {
  let state = startRound(), rewards = 0;
  for (let i = 0; i < HEISTS.length; i++) {
    const take = tick(state, { atFood: true }); state = take.state; assert.equal(take.events[0].type, 'stolen');
    const bank = tick(state, { atStash: true }); state = bank.state;
    rewards += bank.events.filter(e => e.type === 'banked').length;
    const wait = progress(state, 3.7, { atStash: true }); state = wait.state;
    assert.equal(wait.events.filter(e => e.type === 'banked').length, 0);
    assert.equal(state.index, i + 1);
  }
  assert.equal(rewards, 3); assert.equal(state.phase, 'complete');
  assert.equal(tick(state, { atFood: true, atStash: true }).events.length, 0);
});
test('capture has grace period then retry waits for timer and student return', () => {
  let state = progress(stolen(), 1.5, { nearStudent: true }).state; assert.equal(state.phase, 'chase');
  state = progress(state, 0.2, { nearStudent: true }).state; assert.equal(state.phase, 'retry');
  state = progress(state, 2).state; assert.equal(state.phase, 'retry');
  state = tick(state, { studentHome: true }).state; assert.equal(state.phase, 'seek'); assert.equal(state.index, 0);
});
test('banking beats capture in the same frame', () => {
  const state = progress(stolen(), 2).state;
  const r = tick(state, { atStash: true, nearStudent: true });
  assert.equal(r.state.phase, 'celebrate'); assert.deepEqual(r.events.map(e => e.type), ['banked']);
});
test('escape requires continuous safe tree time, then student cannot capture', () => {
  let state = progress(stolen(), 2, { safeInTree: true }).state;
  state = tick(state).state; assert.equal(state.escapeTime, 0);
  state = progress(state, 2.4, { safeInTree: true }).state; assert.equal(state.phase, 'chase');
  const r = progress(state, 0.2, { safeInTree: true });
  assert.equal(r.state.phase, 'escaped'); assert.equal(r.events.filter(e => e.type === 'escaped').length, 1);
  assert.equal(tick(r.state, { nearStudent: true }).state.phase, 'escaped');
});
test('teleport captures carrying squirrel before delivery', () => {
  const r = tick(stolen(), { teleported: true, atStash: true });
  assert.equal(r.state.phase, 'retry'); assert.deepEqual(r.events.map(e => e.type), ['caught']);
});
test('pauses freeze pickups, capture, expired retry and celebrations', () => {
  for (const state of [startRound(), stolen(), { ...startRound(), phase: 'retry', timer: 0 }, { ...startRound(1), phase: 'celebrate', timer: 0 }]) {
    const r = tick(state, { atFood: true, atStash: true, studentHome: true, teleported: true }, 0);
    assert.deepEqual(r.state, state); assert.equal(r.events.length, 0);
  }
});
test('mode-return round restart and replay keep only intended progress', () => {
  const round = startRound(1); const chasing = tick(round, { atFood: true }).state;
  assert.equal(startRound(chasing.index).phase, 'seek'); assert.equal(startRound(chasing.index).index, 1);
  assert.equal(startRound().index, 0);
});


test('view-directed tree leap keeps squirrel facing with the camera, including orbit views', () => {
  for (const view of [0, 1.1, -2.5, Math.PI]) {
    const w = treeWorld(); advance(w, 1);
    w.squirrelJumpHeading = outward => squirrelTakeoff(w.s.heading, outward, view - w.s.heading, true, view).heading;
    const before = { ...w.s.position };
    w.keys = { up: true }; frame(w);
    assert(Math.cos(w.s.heading - view) > .999999);
    assert((w.s.position.x-before.x)*Math.sin(view)+(w.s.position.z-before.z)*Math.cos(view) > 0);
    assert(Math.hypot(w.s.position.x,w.s.position.z) > .4, 'launch clears trunk');
    assert(w.s.gliding && !w.s.climbing);
  }
});
