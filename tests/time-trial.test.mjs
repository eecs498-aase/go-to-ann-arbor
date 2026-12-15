import assert from 'node:assert/strict';
import test from 'node:test';
import { COUNTDOWN_MS, downtownCourse, TimeTrialRun, inStartArea, trialDirection, trialStartCue, formatTrialTime, readTrialRecords, trialRecordPayload } from '../Web/js/time-trial-rules.js';

const course = {
  id: 'test-loop', revision: 1, gateWidth: 3, gateDepth: 1, start: { x: 0, z: 0 },
  legs: [
    { path: [[0, 0], [10, 0]], forward: [1, 0] },
    { path: [[10, 0], [30, 0]], forward: [1, 0] },
  ],
};
const at = (x, z = 0) => ({ x, z });
const started = (category = 'car') => {
  const run = new TimeTrialRun(course, category, at(0), 0);
  run.update(at(0), COUNTDOWN_MS);
  return run;
};

test('the countdown rejects movement and only starts once GO is sampled', () => {
  const early = new TimeTrialRun(course, 'car', at(0), 0);
  early.update(at(1), 1000);
  assert.equal(early.state, 'ended');
  const held = new TimeTrialRun(course, 'cyclist', at(0), 0);
  held.update(at(0), 2900);
  assert.equal(held.state, 'countdown');
  assert.equal(held.next, 0);
  held.update(at(0), 3020);
  assert.equal(held.started, 3020);
  assert.equal(held.state, 'running');
});

test('a fast forward crossing counts exactly once and reverse recovery is allowed', () => {
  const run = started();
  run.update(at(8), 3100);
  run.update(at(13), 3160);
  assert.equal(run.next, 1);
  run.update(at(9), 3210);
  assert.equal(run.state, 'running');
  assert.equal(run.next, 1);
  run.update(at(15), 3290);
  assert.equal(run.next, 1);
});

test('a later checkpoint cannot advance the run and a direct position jump ends it', () => {
  const run = started();
  run.update(at(30), 3100);
  assert.equal(run.state, 'ended');
  assert.equal(run.next, 0);
  assert.match(run.reason, /position changed/);
  const recovery = started();
  recovery.update(at(-2), 3080);
  recovery.update(at(0), 3150);
  assert.equal(recovery.next, 0);
});

test('a miss is harmless and touching the gate from the far side counts', () => {
  const narrow = { ...course, gateWidth: 1 };
  const run = new TimeTrialRun(narrow, 'car', at(0, 2), 0);
  run.update(at(0, 2), COUNTDOWN_MS);
  run.update(at(8, 2), 3100);
  run.update(at(12, 2), 3150);
  assert.equal(run.next, 0);
  run.update(at(12, 0), 3200);
  run.update(at(11, 0), 3250);
  assert.equal(run.next, 1);
});

test('a detour and an out-of-order checkpoint leave the timer running', () => {
  for (const category of ['car', 'cyclist']) {
    const run = started(category);
    let now = COUNTDOWN_MS;
    function move(x, z) {
      const from = run.last;
      const samples = Math.ceil(Math.hypot(x - from.x, z - from.z) / 2);
      for (let i = 1; i <= samples; i++) {
        run.update(at(from.x + (x - from.x) * i / samples, from.z + (z - from.z) * i / samples), now += 100);
      }
    }
    for (const [x, z] of [[0, 8], [8, 8], [16, 8], [24, 8], [30, 8], [30, 0]]) move(x, z);
    assert.equal(run.state, 'running');
    assert.equal(run.next, 0);
    for (const x of [24, 16, 10, 16, 24, 30]) move(x, 0);
    assert.equal(run.state, 'finished');
    assert.ok(run.elapsed > 4000);
  }
});

test('passing above a checkpoint earns credit only after touching its volume', () => {
  const run = new TimeTrialRun(course, 'car', { ...at(0), y: 0 }, 0, () => 0);
  run.update({ ...at(0), y: 0 }, COUNTDOWN_MS);
  for (const x of [4, 8, 12]) run.update({ ...at(x), y: 5 }, COUNTDOWN_MS + x * 100);
  assert.equal(run.next, 0);
  assert.equal(run.state, 'running');
  run.update({ ...at(10), y: 0 }, 4500);
  assert.equal(run.next, 1);
});

test('the elapsed time includes a slow frame and finishes only once', () => {
  const run = started();
  run.update(at(8), 3750);
  assert.equal(run.state, 'running');
  run.update(at(14), 3810);
  run.update(at(22), 3910);
  run.update(at(31), 4010);
  assert.equal(run.state, 'finished');
  const elapsed = run.elapsed;
  assert.ok(elapsed >= 750 && elapsed < 1010);
  run.update(at(32), 5000);
  run.end('late duplicate event');
  assert.equal(run.elapsed, elapsed);
  assert.equal(run.state, 'finished');
});

test('quit and invalid timestamps leave the run without a finish', () => {
  const run = started();
  run.end('Quit');
  run.update(at(2), 3100);
  assert.equal(run.state, 'ended');
  assert.equal(run.elapsed, undefined);
  const backwards = started();
  backwards.update(at(0), 2900);
  assert.equal(backwards.state, 'ended');
});

test('the authored loop accepts every gate at an ordinary speed for both categories', () => {
  const step = 0.8;
  for (const mode of ['car', 'cyclist']) {
    assert.ok(inStartArea(downtownCourse, downtownCourse.start));
    const run = new TimeTrialRun(downtownCourse, mode, downtownCourse.start, 0);
    run.update(downtownCourse.start, COUNTDOWN_MS);
    let time = COUNTDOWN_MS;
    for (const { path } of downtownCourse.legs) {
      for (let i = 1; i < path.length; i++) {
        const [x, z] = path[i - 1];
        const [nextX, nextZ] = path[i];
        const distance = Math.hypot(nextX - x, nextZ - z);
        const steps = Math.ceil(distance / step);
        for (let j = 1; j <= steps; j++) {
          time += (distance / steps) / (mode === 'car' ? 12 : 8) * 1000;
          run.update(at(x + (nextX - x) * j / steps, z + (nextZ - z) * j / steps), time);
        }
        assert.notEqual(run.state, 'ended', run.reason);
      }
    }
    assert.equal(run.state, 'finished');
    assert.ok(run.elapsed >= 60000 && run.elapsed <= 180000, `${mode}: ${run.elapsed}`);
  }
});

test('records retain only finite positive times for the current revision and category', () => {
  const saved = trialRecordPayload(course, { car: 95210.91, cyclist: 120500 });
  assert.deepEqual(readTrialRecords(saved, course), { car: 95210.91, cyclist: 120500 });
  assert.deepEqual(readTrialRecords(saved, { ...course, revision: 2 }), {});
  assert.deepEqual(readTrialRecords(trialRecordPayload(course, { car: Infinity, cyclist: -8 }), course), {});
  assert.equal(formatTrialTime(saved.times.car), '1:35.21');
  assert.equal(formatTrialTime(saved.times.cyclist), '2:00.50');
});

test('the start box accepts positions within the marked lane area', () => {
  const { x, z } = downtownCourse.start;
  assert.ok(inStartArea(downtownCourse, at(x + 4, z + 12)));
  assert.ok(!inStartArea(downtownCourse, at(x + 9, z)));
  assert.ok(!inStartArea(downtownCourse, at(x, z + 14)));
});

test('Gate 1 leads north to the Washington turn before pointing east to Gate 2', () => {
  const leg = downtownCourse.legs[1];
  assert.deepEqual(trialDirection(leg, at(-15.6, -60)), {
    target: at(-14.2, -94), text: 'Right onto Washington Street',
  });
  assert.deepEqual(trialDirection(leg, at(12, -91)), {
    target: at(138, -88), text: 'Continue on Washington Street',
  });
});

test('off-route guidance aims at the checkpoint and the old course revision keeps separate records', () => {
  assert.deepEqual(trialDirection(downtownCourse.legs[1], at(110, -20)).target, at(138, -88));
  assert.deepEqual(readTrialRecords(trialRecordPayload({ ...downtownCourse, revision: 1 }, { car: 75000 }), downtownCourse), {});
});

test('start guidance points ahead, back, or sideways and confirms arrival', () => {
  const { x, z, heading } = downtownCourse.start;
  assert.equal(trialStartCue(downtownCourse, at(x, z + 20), heading), '↑ START · 20 m');
  assert.equal(trialStartCue(downtownCourse, at(x, z - 20), heading), '↶ START · 20 m');
  assert.equal(trialStartCue(downtownCourse, at(x - 12, z), heading), '→ START · 12 m');
  assert.equal(trialStartCue(downtownCourse, at(x, z + 10), heading), '⚑ IN START BOX');
});
