// node --test tests/car-blame.test.mjs   (pushing off a car that's overlapped, and whose doing a wreck is)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nudgeOff, blame, drove } from '../Web/js/car-blame.js';

test('a car put down on a parked one eases it off, however long they overlap', () => {
  // the push of controllers.js shoveParked: a sports car right on top of a sedan, a frame at a time
  let v = 0;
  for (let frame = 0; frame < 30; frame++) v += nudgeOff(v, 1.8, 0.5);
  assert.ok(v > 0 && v <= 2, `slides off at ${v} m/s`); // (it was 18 m/s a frame, and blew up)
});

test('a light touch pushes as gently as it always did, and one already moving off is left alone', () => {
  assert.equal(nudgeOff(0, 0.05, 0.5), 0.5);
  assert.equal(nudgeOff(12, 1.8, 0.5), 0);
  assert.equal(nudgeOff(-1, 1.8, 0.5), 3, 'one coming the other way is turned round');
});

test('the player is to blame for a car they drove into, not for one that ran into them standing still', () => {
  assert.equal(drove(0, 0), false);
  assert.equal(drove(0.4, -0.3), false, 'rolling');
  assert.equal(drove(9, -4), true);
  assert.equal(blame({ hp: 0 }, false).mine, undefined);
  assert.equal(blame({ hp: 0 }, true).mine, true);
});

test('blame stays with a car once it is there, and a car with no damage has none', () => {
  const d = blame({ hp: 0.5 }, true);
  assert.equal(blame(d, false).mine, true, 'a later knock from someone else does not clear it');
  assert.equal(blame(null, true), null);
});
