// Branch Line's story engine with made-up game events: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStory, lineSecs } from '../Web/js/story/engine.js';

const HERE = { x: 2253, z: -1191 };
const passenger = {
  id: 'p', name: 'Tester',
  rides: [{ id: 'r1', title: 'First', steps: [
    { type: 'goto', at: '1100 Baits Dr', radius: 45, mode: 'car', objective: 'Drive there', wrongMode: 'Car only' },
    { type: 'talk', lines: ['Hello there.', 'Bye.'] },
  ] }],
};

function rig(saved) {
  const log = { objective: [], notice: [], save: [] };
  const story = createStory({
    passenger, saved,
    resolve: async (at) => (at === '1100 Baits Dr' ? HERE : null),
    out: {
      objective: (t) => log.objective.push(t),
      notice: (t) => log.notice.push(t),
      save: (p) => log.save.push(p),
    },
  });
  return { story, log };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const at = (p, extra = {}) => ({ x: p.x, z: p.z, mode: 'car', speed: 0, ...extra });
const far = { x: 0, z: 0 };

async function arrive(story) {
  story.start();
  await flush();
  story.update(0.016, at(far));
  story.update(0.016, at(HERE));
}

test('start shows the objective and resolves the address', async () => {
  const { story, log } = rig();
  story.start();
  await flush();
  assert.equal(log.objective[0], 'Tester · First: Drive there');
  assert.deepEqual(story.state().target, HERE);
});

test('pulling up there in a car moves on to the talk', async () => {
  const { story } = rig();
  await arrive(story);
  assert.equal(story.state().type, 'talk');
});

test('still moving there does not count', async () => {
  const { story } = rig();
  story.start();
  await flush();
  story.update(0.016, at(HERE, { speed: 10 }));
  assert.equal(story.state().type, 'goto');
});

test('the wrong mode warns once and does not count', async () => {
  const { story, log } = rig();
  story.start();
  await flush();
  story.update(0.016, at(HERE, { mode: 'cyclist' }));
  story.update(0.016, at(HERE, { mode: 'cyclist' }));
  assert.equal(story.state().type, 'goto');
  assert.deepEqual(log.notice, ['Car only']);
});

test('arriving by teleport does not count until driven 150 m', async () => {
  const { story } = rig();
  story.start();
  await flush();
  story.event('teleport');
  story.update(0.016, at(HERE));
  story.update(0.016, at(HERE));
  assert.equal(story.state().type, 'goto');
  story.update(0.016, at({ x: HERE.x + 100, z: HERE.z }));
  story.update(0.016, at(HERE));
  assert.equal(story.state().type, 'talk');
});

test('a teleport from far away does not count the jump as driving', async () => {
  const { story } = rig();
  story.start();
  await flush();
  story.update(0.016, at(far));
  story.event('teleport');
  story.update(0.016, at(HERE));
  story.update(0.016, at(HERE));
  assert.equal(story.state().type, 'goto');
});

test('the talk plays each line, then the ride completes and saves', async () => {
  const { story, log } = rig();
  await arrive(story);
  for (let t = 0; t < 20; t += 0.5) story.update(0.5, at(HERE));
  assert.deepEqual(log.notice, ['Hello there.', 'Bye.', 'Ride complete: First']);
  assert.deepEqual(log.save, [{ ride: 1, done: true }]);
  assert.equal(log.objective.at(-1), null);
  assert.equal(story.state().done, true);
});

test('a finished story starts with no objective', () => {
  const { story, log } = rig({ ride: 1, done: true });
  story.start();
  assert.deepEqual(log.objective, [null]);
});

test('an address the data lacks says so', async () => {
  const lost = { ...passenger, rides: [{ id: 'r', title: 'T', steps: [{ type: 'goto', at: '1 Nowhere St', objective: 'x' }] }] };
  const log = [];
  const story = createStory({ passenger: lost, resolve: async () => null,
    out: { objective() {}, notice: (t) => log.push(t), save() {} } });
  story.start();
  await flush();
  assert.deepEqual(log, ["Branch Line can't find 1 Nowhere St"]);
});

test('longer lines stay up longer', () => {
  assert.equal(lineSecs('Hi.'), 2.5);
  assert.ok(lineSecs('one two three four five six seven eight nine ten') > 3);
});
