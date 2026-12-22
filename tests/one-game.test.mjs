// node --test tests/one-game.test.mjs   (one thing at a time, the map's pins and what a new game clears)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OneThing } from '../Web/js/one-thing.js';
import { gatherPins, pinAt, pinWords } from '../Web/js/map-things.js';
import { clearSaves, doneBefore, isProgress } from '../Web/js/saves.js';
import { BucketList, THING } from '../Web/js/bucket-list.js';
import { createThingsToDo } from '../Web/js/things-to-do.js';

const session = (id, over = {}) => { const s = { id, name: id, on: false, active: () => s.on, stop: () => { s.on = false; }, ...over }; return s; };

test('starting one thing ends the one before, whichever was listed first', () => {
  const race = session('race'), shift = session('shift'), said = [];
  const one = new OneThing([race, shift], { stopped: (was, now) => said.push(`${was.id}>${now.id}`) });
  shift.on = true; one.look();
  assert.equal(one.current, shift);
  race.on = true; one.look();
  assert.deepEqual([race.on, shift.on, one.current], [true, false, race]);
  shift.on = true; one.look();
  assert.deepEqual([race.on, shift.on], [false, true]);
  assert.deepEqual(said, ['shift>race', 'race>shift']);
  shift.on = false; one.look();
  assert.equal(one.current, null);
});

test('two that may run together do, and it only looks a few times a second', () => {
  const walk = session('walk', { with: ['music'] }), music = session('music');
  let looks = 0;
  const one = new OneThing([walk, music, session('x', { active: () => { looks++; return false; } })], { every: 0.2 });
  walk.on = music.on = true;
  one.update(0.016);
  assert.deepEqual([walk.on, music.on], [true, true]);
  const after = looks;
  for (let i = 0; i < 6; i++) one.update(0.016);
  assert.equal(looks, after);
});

test('pins close together are one, standing where something is left to do', () => {
  const thing = (id, x, done = false) => ({ id, x, z: 0, kind: 'play', name: id, done });
  const pins = gatherPins([thing('done-one', 0, true), thing('a', 5), thing('b', 9), thing('far', 200)], (x) => x, (z) => z);
  assert.deepEqual(pins.map((p) => p.things.map((t) => t.id)), [['a', 'b', 'done-one'], ['far']]);
  assert.equal(pinAt(pins, 202, 3).things[0].id, 'far');
  assert.equal(pinAt(pins, 100, 0), null);
  assert.equal(pinWords(pins[0]), 'a, b');
  assert.equal(pinWords({ things: [thing('x', 0, true)] }), 'x: done');
  assert.match(pinWords({ things: ['p', 'q', 'r', 's', 't'].map((id) => thing(id, 0)) }), /p, q, r and 2 more/);
});

test('a new game clears what was played and leaves the computer and the neighbours alone', () => {
  const kept = { 'lamp.save.wallet': '5', 'lamp.save.bucketList': '{}', 'item-hunt.v1.best.3': '90', 'annArborCampusSkills.v1': '{}', 'go-to-ann-arbor.character': 'frog',
    annArborQuality: 'full', 'nyc-sound': 'off', 'lamp.save.sound-captions': 'true', 'some-other-site': 'x' };
  const store = { ...kept, removeItem(k) { delete this[k]; } };
  Object.defineProperty(store, 'removeItem', { enumerable: false });
  assert.equal(clearSaves(store), 5);
  assert.deepEqual(Object.keys(store).sort(), ['annArborQuality', 'lamp.save.sound-captions', 'nyc-sound', 'some-other-site']);
  assert.equal(isProgress('lamp.save.player'), true);
});

test('a save from before the list is credited with what it did, and not paid for it again', () => {
  const none = doneBefore(() => null);
  assert.ok(Object.keys(none).every((id) => THING.has(id)), 'every one is on the list');
  assert.ok(Object.values(none).every((n) => n === 0), 'and an empty save has done nothing');
  const old = { quests: { status: { 'comet-coffee': 'won', 'diag-fight': 'lost' } }, sideQuests: { completed: ['a', 'b'] }, tour: { done: true }, 'parachute-darts-best': 3.2,
    storeOwned: ['hat:cap', 'car:gt3rs'], witch: { readings: 4 } };
  const paid = [], b = new BucketList({ pay: (n) => paid.push(n) });
  b.credit(doneBefore((k) => old[k] ?? null));
  assert.deepEqual(Object.keys(b.done).sort(), ['coffee', 'darts', 'gear', 'tarot', 'tour']);
  assert.equal(b.part.errands, 2);
  assert.deepEqual(paid, []);
});

test('Go from inside a bank says to leave it, and starts nothing', () => {
  const said = [], began = [];
  let inside = true;
  const things = createThingsToDo({ notice: (t) => said.push(t), inBank: () => inside, playBells: () => began.push('bells') });
  things.start('carillon');
  assert.deepEqual([said.length, began.length], [1, 0]);
  assert.match(said[0], /Leave the bank/);
  inside = false; things.start('carillon');
  assert.deepEqual(began, ['bells']);
});
