// node --test tests/   (the side quests' and inventory's rules, Web/js/side-quests-core.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QuestBook, QUESTS, ITEMS, REACH, MAX_ACTIVE } from '../Web/js/side-quests-core.js';

// the places the quests name, spread far apart so only one is ever in reach
const PLACES = {};
['library', 'diag', 'hill', 'nickels', 'kerrytown', 'market', 'union', 'burton', 'stadium', 'amtrak', 'cascades', 'arb', 'gallup']
  .forEach((id, i) => { PLACES[id] = { x: i * 1000, z: 0, name: id }; });
const at = (id) => ({ x: PLACES[id].x, z: PLACES[id].z });
const types = (events) => events.map((e) => e.type);

test('every quest names only known places and items', () => {
  for (const q of QUESTS) {
    assert.ok(PLACES[q.giver], `${q.id} giver`);
    for (const s of q.steps) {
      if (s.item) assert.ok(ITEMS[s.item], `${q.id} item ${s.item}`);
      for (const p of s.pickups || []) assert.ok(PLACES[p.at], `${q.id} pickup ${p.at}`);
      for (const id of s.places || []) assert.ok(PLACES[id], `${q.id} place ${id}`);
      if (s.to) assert.ok(PLACES[s.to], `${q.id} to ${s.to}`);
    }
    for (const item of Object.keys(q.reward.items || {})) assert.ok(ITEMS[item], `${q.id} reward ${item}`);
  }
});

test('a quest is offered only at its giver, and accepted once', () => {
  const b = new QuestBook(PLACES);
  assert.deepEqual(b.offersAt(at('diag')), []);
  assert.deepEqual(b.offersAt(at('library')).map((o) => o.quest.id), ['overdue-books']);
  assert.deepEqual(b.accept('overdue-books', at('diag')), [], 'not from across town');
  assert.deepEqual(types(b.accept('overdue-books', at('library'))), ['accepted']);
  assert.deepEqual(b.accept('overdue-books', at('library')), [], 'not twice');
  assert.equal(b.active.length, 1);
  assert.equal(b.tracked, 'overdue-books');
  assert.deepEqual(b.offersAt(at('library')), []);
});

test('Overdue Books: collect three, deliver them, the reward once', () => {
  const b = new QuestBook(PLACES);
  b.accept('overdue-books', at('library'));
  assert.equal(b.pickupsShown().length, 3);
  // flying over a book doesn't pick it up
  assert.deepEqual(b.update(at('diag'), false), []);
  assert.deepEqual(types(b.update(at('diag'))), ['picked']);
  assert.deepEqual(b.update(at('diag')), [], 'a pickup is taken once');
  assert.equal(b.inventory.book, 1);
  // delivering too soon does nothing: the step is still collecting
  b.update(at('library'));
  assert.equal(b.inventory.book, 1);
  b.update(at('hill'));
  assert.deepEqual(types(b.update(at('nickels'))), ['picked', 'step']);
  assert.equal(b.inventory.book, 3);
  assert.equal(b.pickupsShown().length, 0);
  assert.equal(b.target(at('diag')).label, 'library');
  assert.deepEqual(types(b.update(at('library'))), ['delivered', 'completed']);
  assert.equal(b.inventory.book, undefined, 'the books are handed over');
  assert.equal(b.inventory.camera, 1);
  assert.equal(b.points, 100);
  // standing there again gives nothing more, and it isn't offered again
  assert.deepEqual(b.update(at('library')), []);
  assert.deepEqual(b.offersAt(at('library')), []);
  assert.deepEqual(b.accept('overdue-books', at('library')), []);
  assert.equal(b.points, 100);
  assert.equal(b.inventory.camera, 1);
});

test('a delivery waits until the whole count is held', () => {
  const b = new QuestBook(PLACES);
  b.accept('overdue-books', at('library'));
  b.active[0].step = 1; // at the deliver step holding only two
  b.inventory.book = 2;
  assert.deepEqual(b.update(at('library')), []);
  assert.equal(b.inventory.book, 2, 'nothing taken');
});

test('Photo Tour needs the camera; the camera takes each photo once and is kept', () => {
  const b = new QuestBook(PLACES);
  assert.equal(b.offersAt(at('union')).find((o) => o.quest.id === 'photo-tour').locked, 'Needs a Disposable Camera');
  assert.deepEqual(types(b.accept('photo-tour', at('union'))), ['locked']);
  assert.equal(b.active.length, 0);
  b.add('camera', 1);
  assert.deepEqual(types(b.accept('photo-tour', at('union'))), ['accepted']);
  assert.deepEqual(b.use('camera', at('arb')), [{ type: 'photo', place: null }], 'nothing in reach');
  assert.deepEqual(types(b.use('camera', at('burton'))), ['photo']);
  assert.deepEqual(b.use('camera', at('burton')), [{ type: 'photo', place: null }], 'not the same place twice');
  b.use('camera', { x: PLACES.hill.x + REACH.photo - 1, z: 0 });
  assert.deepEqual(types(b.use('camera', at('stadium'))), ['photo', 'completed']);
  assert.equal(b.inventory.camera, 1);
  assert.equal(b.inventory.pennant, 1);
});

test('coffee is drunk: one used up, a boost, none to use with none held', () => {
  const b = new QuestBook(PLACES);
  assert.deepEqual(b.use('coffee', at('diag')), []);
  b.add('coffee', 2);
  assert.deepEqual(b.use('coffee', at('diag')), [{ type: 'boost', item: 'coffee', secs: 30 }]);
  assert.equal(b.inventory.coffee, 1);
  b.use('coffee', at('diag'));
  assert.equal(b.inventory.coffee, undefined);
  assert.deepEqual(b.use('coffee', at('diag')), []);
  assert.deepEqual(b.use('pennant', at('diag')), [], 'a keepsake has no use');
});

test('River Walk: each place visited counts once', () => {
  const b = new QuestBook(PLACES);
  b.accept('river-walk', at('amtrak'));
  assert.equal(b.update(at('cascades'))[0].left, 2);
  assert.deepEqual(b.update(at('cascades')), []);
  b.update(at('arb'));
  assert.deepEqual(types(b.update(at('gallup'))), ['marked', 'completed']);
  assert.equal(b.inventory.coffee, 1);
});

test('no more than the limit of quests at once', () => {
  const places = { ...PLACES, kerrytown: PLACES.library, amtrak: PLACES.library };
  const b = new QuestBook(places, [...QUESTS, { id: 'extra', title: 'Extra', giver: 'library', steps: [{ kind: 'visit', places: ['arb'], text: '' }], reward: {} }]);
  for (const o of b.offersAt(at('library'))) b.accept(o.quest.id, at('library'));
  assert.equal(b.active.length, MAX_ACTIVE);
  assert.match(b.offersAt(at('library'))[0].locked, /already have/);
});

test('saved and read back the same; a tampered save is cleaned', () => {
  const b = new QuestBook(PLACES);
  b.accept('overdue-books', at('library'));
  b.update(at('diag'));
  const again = QuestBook.fromJSON(PLACES, JSON.parse(JSON.stringify(b)));
  assert.deepEqual(again.toJSON(), b.toJSON());
  // the book already taken stays taken
  assert.deepEqual(again.update(at('diag')), []);
  const bad = QuestBook.fromJSON(PLACES, {
    v: 1, inventory: { book: -3, coffee: 2.5, gold: 9, camera: 1 }, points: 'lots',
    active: [{ id: 'nope', step: 0 }, { id: 'river-walk', step: 7 }, { id: 'market-run', step: 0, marks: [] }, { id: 'market-run', step: 0 }],
    completed: ['river-walk', 'river-walk', 'fake'], taken: ['x', 3]
  });
  assert.deepEqual(bad.inventory, { camera: 1 });
  assert.deepEqual(bad.active.map((a) => a.id), ['market-run']);
  assert.deepEqual(bad.completed, ['river-walk']);
  assert.deepEqual(bad.taken, ['x']);
  assert.equal(bad.points, 0);
  assert.equal(bad.tracked, 'market-run');
  assert.deepEqual(QuestBook.fromJSON(PLACES, null).toJSON(), new QuestBook(PLACES).toJSON());
});
