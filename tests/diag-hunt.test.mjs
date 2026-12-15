import test from 'node:test';
import assert from 'node:assert/strict';
import { HUNT_MS, HUNT_REVISION, HuntRun, huntItems, huntLayout, huntStart, huntBoothCue, readHuntBest } from '../Web/js/diag-hunt-rules.js';

const coords = (layout) => layout.map(({ x, z }) => [x, z]);
const runAt = (now = 1000) => new HuntRun(huntLayout(() => 0), now);

test('choose five stable, distinct items and avoid repeating the prior layout on retry', () => {
  const initial = huntLayout(() => 0);
  assert.deepEqual(coords(huntLayout(() => 0)), coords(initial));
  assert.equal(new Set(initial.map((entry) => entry.id)).size, 5);
  const retry = huntLayout(() => 0, initial);
  assert.notDeepEqual(coords(retry), coords(initial));
  assert.ok(retry.every((a, i) => retry.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.z - b.z) >= 14)));
});

test('skip crowded choices, accept a sole valid layout, and reject missing items', () => {
  const entry = (id, candidates) => ({ id, candidates });
  const pools = [entry('a', [{ x: 0, z: 0 }, { x: 24, z: 0 }]), entry('b', [{ x: 3, z: 0 }])];
  const only = huntLayout(() => 0, null, pools);
  assert.deepEqual(coords(only), [[24, 0], [3, 0]]);
  assert.deepEqual(coords(huntLayout(() => 0, only, pools)), coords(only));
  assert.equal(huntLayout(() => 0, null, [entry('a', [])]), null);
});

test('collect in any order and count only the first pickup of a known item', () => {
  const run = runAt();
  assert.equal(run.collect('invalid', 1100), false);
  for (const { id } of [...huntItems].reverse()) {
    assert.equal(run.collect(id, 1200), true);
    assert.equal(run.collect(id, 1250), false);
  }
  assert.equal(run.found.size, 5);
  assert.equal(run.state, 'complete');
  assert.equal(run.elapsed, 200);
});

test('the deadline rejects a final pickup while preserving the partial count', () => {
  const run = runAt();
  for (const { id } of huntItems.slice(0, 4)) assert.ok(run.collect(id, 1000 + HUNT_MS - 1));
  assert.equal(run.collect(huntItems[4].id, 1000 + HUNT_MS), false);
  assert.equal(run.state, 'timeout');
  assert.equal(run.found.size, 4);
  assert.equal(run.elapsed, undefined);
  assert.equal(run.remaining(1000 + HUNT_MS + 400), 0);
});

test('hints cycle through unfound items without changing progress or time', () => {
  const run = runAt();
  run.collect(huntItems[0].id, 2000);
  for (const { id } of huntItems.slice(1)) assert.equal(run.hint().id, id);
  assert.equal(run.hint().id, huntItems[1].id);
  assert.equal(run.found.size, 1);
  assert.equal(run.remaining(5000), HUNT_MS - 4000);
});

test('only valid revision-scoped completion times load as a best', () => {
  assert.equal(readHuntBest({ revision: HUNT_REVISION, best: 89332.5 }), 89332.5);
  for (const invalid of [null, 0, -1, Infinity, HUNT_MS, '10000']) {
    assert.equal(readHuntBest({ revision: HUNT_REVISION, best: invalid }), null);
  }
  assert.equal(readHuntBest({ revision: HUNT_REVISION + 1, best: 10000 }), null);
});

test('the booth locator directs both Diag arrivals and stays quiet elsewhere', () => {
  assert.equal(huntBoothCue({ x: 845, z: 242 }, Math.PI), '↶ Scavenger Hunt · 50 m');
  assert.equal(huntBoothCue({ x: 846, z: 284 }, 0), '↑ Scavenger Hunt · 8 m');
  assert.equal(huntBoothCue({ x: huntStart.x, z: huntStart.z - 111 }, 0), '');
});
