// Campus Courier's rules (Web/js/courier-core.js). Run from the repository's top: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARRIVE_RADIUS, DISPATCH, DISPATCH_RADIUS, MAX_STEP, ROUND_PAR, STOPS, CourierRound,
  groundDistance, hasArrived, legPar, legStart, nearDispatch, starsFor
} from '../Web/js/courier-core.js';
import { TELEPORT_LOCATIONS } from '../Web/js/city-config.js';

const FAR = { x: -5000, z: -5000 }; // nowhere near campus
const near = (stop, d) => ({ x: stop.x + d, z: stop.z });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
// a round already on its way: started, then each stop up to (not including) `leg` delivered after `secs` seconds
function roundAt(leg, secs = 1) {
  const r = new CourierRound();
  r.start();
  for (let i = 0; i < leg; i++) { r.update(secs, FAR); r.update(0, STOPS[i]); }
  return r;
}

test('five stops in their order, each at its teleport arrival', () => {
  assert.deepEqual(STOPS.map((s) => s.id), ['nickels', 'hill', 'burton', 'diag', 'umma']);
  assert.equal(DISPATCH.id, 'union');
  for (const s of [DISPATCH, ...STOPS]) {
    assert.equal(s.x, TELEPORT_LOCATIONS[s.id].x);
    assert.equal(s.z, TELEPORT_LOCATIONS[s.id].z);
  }
  for (const s of STOPS) assert.ok(s.name && s.fact, `${s.id} has a name and a fact`);
  assert.ok(Object.isFrozen(STOPS) && STOPS.every(Object.isFrozen));
});

test('no stop is inside the last one\'s arrival circle', () => {
  for (let i = 0; i < STOPS.length; i++) assert.ok(groundDistance(legStart(i), STOPS[i]) > ARRIVE_RADIUS * 4);
});

test('arrival is within 12 m, edge included', () => {
  const s = STOPS[0];
  assert.equal(ARRIVE_RADIUS, 12);
  assert.equal(hasArrived(s, s), true);
  assert.equal(hasArrived(near(s, 11.99), s), true);
  assert.equal(hasArrived(near(s, 12), s), true);
  assert.equal(hasArrived(near(s, 12.01), s), false);
  assert.equal(hasArrived(near(s, 13), s), false);
  assert.equal(hasArrived({ x: s.x + 9, z: s.z - 7 }, s), true); // diagonal, about 11.4 m
  assert.equal(hasArrived({ x: s.x + 9, z: s.z - 8.5 }, s), false); // diagonal, about 12.4 m
});

test('arrival is measured on the ground plane: height is ignored', () => {
  const s = STOPS[2];
  assert.equal(hasArrived({ x: s.x, y: 400, z: s.z }, s), true);
  assert.equal(hasArrived({ x: s.x + 13, y: 0, z: s.z }, s), false);
});

test('a position that isn\'t one never arrives', () => {
  const s = STOPS[0];
  for (const p of [null, undefined, {}, { x: NaN, z: s.z }, { x: s.x, z: Infinity }]) assert.equal(hasArrived(p, s), false);
});

test('the dispatch point offers a start within 9 m', () => {
  assert.equal(DISPATCH_RADIUS, 9);
  assert.equal(nearDispatch(DISPATCH.x + 9, DISPATCH.z), true);
  assert.equal(nearDispatch(DISPATCH.x + 9.5, DISPATCH.z), false);
  assert.equal(nearDispatch(NaN, DISPATCH.z), false);
});

test('a new round is idle and ignores updates', () => {
  const r = new CourierRound();
  assert.equal(r.phase, 'idle');
  assert.equal(r.target, null);
  assert.equal(r.update(1, STOPS[0]), null);
  assert.equal(r.elapsed, 0);
  assert.equal(r.snapshot(), null);
});

test('start aims at the first stop with a clean clock', () => {
  const r = new CourierRound();
  assert.equal(r.start(), STOPS[0]);
  assert.equal(r.phase, 'running');
  assert.equal(r.leg, 0);
  assert.equal(r.elapsed, 0);
  assert.equal(r.legElapsed, 0);
  assert.deepEqual(r.legTimes, []);
});

test('elapsed time is the sum of update(dt)', () => {
  const r = new CourierRound();
  r.start();
  for (let i = 0; i < 60; i++) r.update(1 / 60, FAR);
  close(r.elapsed, 1);
  close(r.legElapsed, 1);
});

test('one update counts at most MAX_STEP, so a hitch costs nothing', () => {
  const r = new CourierRound();
  r.start();
  r.update(30, FAR);
  close(r.elapsed, MAX_STEP);
});

test('zero, negative and non-number dt add no time', () => {
  const r = new CourierRound();
  r.start();
  for (const dt of [0, -1, NaN, Infinity, undefined, '0.1']) r.update(dt, FAR);
  assert.equal(r.elapsed, 0);
});

test('time left counts down from the leg\'s par and goes below zero without failing', () => {
  const r = new CourierRound();
  r.start();
  close(r.timeLeft, legPar(0));
  r.update(0.2, FAR);
  close(r.timeLeft, legPar(0) - 0.2);
  r.legElapsed = legPar(0) + 5; // long over par
  assert.ok(r.timeLeft < 0);
  assert.equal(r.update(0.1, STOPS[0]).type, 'delivered');
});

test('arriving delivers the leg, keeps its time and aims at the next stop', () => {
  const r = new CourierRound();
  r.start();
  r.update(0.25, FAR);
  r.update(0.25, near(STOPS[0], 13));
  const e = r.update(0.1, near(STOPS[0], 12));
  assert.equal(e.type, 'delivered');
  assert.equal(e.leg, 0);
  assert.equal(e.stop, STOPS[0]);
  close(e.legTime, 0.6);
  assert.equal(e.next, STOPS[1]);
  assert.equal(r.target, STOPS[1]);
  assert.equal(r.legElapsed, 0);
  close(r.elapsed, 0.6); // the round's clock keeps running across legs
});

test('only the current stop counts: arriving at a later one first does nothing', () => {
  const r = new CourierRound();
  r.start();
  assert.equal(r.update(0.1, STOPS[3]), null);
  assert.equal(r.leg, 0);
});

test('one update delivers at most one stop', () => {
  const r = new CourierRound();
  r.start();
  r.update(0.1, STOPS[0]);
  assert.equal(r.leg, 1);
  assert.deepEqual(r.legTimes.length, 1);
});

test('the fifth delivery finishes the round with its total, par and stars', () => {
  const r = roundAt(4, 2);
  r.update(2, FAR);
  const e = r.update(0, STOPS[4]);
  assert.equal(e.type, 'finished');
  assert.equal(e.leg, 4);
  assert.equal(e.legTimes.length, 5);
  close(e.total, 5 * MAX_STEP); // each leg's 2 s update counted as MAX_STEP
  assert.equal(e.par, ROUND_PAR);
  assert.equal(e.stars, 3);
  assert.equal(r.phase, 'finished');
  assert.equal(r.target, null);
  assert.equal(r.update(1, STOPS[0]), null, 'a finished round ignores updates');
});

test('par is the sum of the legs, and stars follow the total against it', () => {
  close(ROUND_PAR, STOPS.reduce((sum, _, i) => sum + legPar(i), 0));
  assert.equal(starsFor(0), 3);
  assert.equal(starsFor(ROUND_PAR), 3);
  assert.equal(starsFor(ROUND_PAR + 0.01), 2);
  assert.equal(starsFor(ROUND_PAR * 1.5), 2);
  assert.equal(starsFor(ROUND_PAR * 1.5 + 0.01), 1);
  assert.equal(starsFor(NaN), 0);
  assert.equal(starsFor(-1), 0);
});

test('quitting mid-round clears the target, clock and legs', () => {
  const r = roundAt(2);
  r.update(0.2, FAR);
  r.quit();
  assert.equal(r.phase, 'idle');
  assert.equal(r.target, null);
  assert.equal(r.timeLeft, 0);
  assert.equal(r.elapsed, 0);
  assert.deepEqual(r.legTimes, []);
  assert.equal(r.snapshot(), null);
  assert.equal(r.update(1, STOPS[2]), null, 'a quit round delivers nothing');
});

test('quitting a finished round, or one never started, leaves it idle', () => {
  const done = roundAt(5);
  assert.equal(done.phase, 'finished');
  done.quit();
  assert.equal(done.phase, 'idle');
  assert.equal(done.stars, 0);
  const fresh = new CourierRound();
  fresh.quit();
  assert.equal(fresh.phase, 'idle');
});

test('start after quitting begins a fresh round at the first stop', () => {
  const r = roundAt(3);
  r.quit();
  assert.equal(r.start(), STOPS[0]);
  assert.equal(r.elapsed, 0);
  assert.deepEqual(r.legTimes, []);
});

test('snapshot then restore gives the same round, through JSON too', () => {
  const r = roundAt(2, 0.2);
  r.update(0.15, FAR);
  const s = JSON.parse(JSON.stringify(r.snapshot()));
  const back = new CourierRound().restore(s);
  assert.ok(back);
  assert.deepEqual(back.snapshot(), r.snapshot());
  assert.equal(back.target, STOPS[2]);
  // and it carries on as the original would
  assert.deepEqual(back.update(0.1, STOPS[2]), r.update(0.1, STOPS[2]));
});

test('a finished round restores as finished', () => {
  const r = roundAt(5);
  const back = new CourierRound().restore(r.snapshot());
  assert.equal(back.phase, 'finished');
  assert.equal(back.stars, r.stars);
});

test('restore refuses what isn\'t a round and leaves it idle', () => {
  const good = roundAt(2).snapshot();
  const bad = [null, undefined, {}, 'round', { ...good, version: 2 }, { ...good, phase: 'idle' }, { ...good, leg: 5 },
    { ...good, leg: -1 }, { ...good, leg: 1.5 }, { ...good, leg: 3 }, { ...good, elapsed: NaN }, { ...good, legElapsed: -1 },
    { ...good, legTimes: [1, 'x'] }, { ...good, legTimes: null }, { ...good, phase: 'finished' }];
  for (const s of bad) {
    const r = roundAt(1);
    assert.equal(r.restore(s), null, JSON.stringify(s));
    assert.equal(r.phase, 'idle');
  }
});

test('a snapshot keeps its own leg times: later deliveries don\'t change it', () => {
  const r = roundAt(1);
  const s = r.snapshot();
  r.update(0, STOPS[1]);
  assert.equal(s.legTimes.length, 1);
});

test('restore copies the leg times, so the snapshot and round don\'t share them', () => {
  const s = roundAt(2).snapshot();
  const r = new CourierRound().restore(s);
  s.legTimes.push(99);
  assert.equal(r.legTimes.length, 2);
});
