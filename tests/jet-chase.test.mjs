// node --test tests/jet-chase.test.mjs   (outrunning the police jets: a minute in the air with them after you)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJetChase } from '../Web/js/jet-chase.js';

const chase = (secs = 60) => { const said = []; return { said, c: createJetChase({ secs, onStart: () => said.push('start'), onAway: () => said.push('away') }) }; };
const fly = (c, secs, flying = true, stars = 4) => { for (let t = 0; t < secs - 1e-6; t += 0.1) c.update(0.1, flying, stars); };

test('a minute in the helicopter at four stars gets away, once', () => {
  const { said, c } = chase();
  fly(c, 59);
  assert.deepEqual(said, ['start']);
  assert.ok(c.left > 0 && c.left < 2, `${c.left} s left`);
  fly(c, 2);
  assert.deepEqual(said, ['start', 'away']);
  assert.equal(c.left, null);
  fly(c, 120, true, 5);
  assert.deepEqual(said, ['start', 'away'], 'not again in the same chase');
});

test('landing, a hit or the stars going starts it over', () => {
  for (const [flying, stars] of [[false, 4], [true, 0], [true, 3]]) {
    const { said, c } = chase();
    fly(c, 50);
    c.update(0.1, flying, stars);
    fly(c, 50);
    assert.deepEqual(said, ['start', 'start'], `after ${flying ? 'flying on at' : 'landing with'} ${stars} stars`);
    fly(c, 11);
    assert.equal(said.at(-1), 'away');
  }
});

test('no jets, nothing: three stars, or four on the ground', () => {
  const { said, c } = chase();
  fly(c, 100, true, 3);
  fly(c, 100, false, 5);
  assert.deepEqual(said, []);
});
