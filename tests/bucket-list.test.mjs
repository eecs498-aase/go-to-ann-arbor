// node --test tests/bucket-list.test.mjs   (the bucket list's rules, Web/js/bucket-list.js, and how features report)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BucketList, THINGS, THING, KINDS, YEARS, ORIENTATION, fortuneOf, fortuneWords } from '../Web/js/bucket-list.js';
import { report, onReport } from '../Web/js/game-events.js';

const made = (over = {}) => {
  const paid = [], kept = [];
  let clock = 0;
  const b = new BucketList({ pay: (n, why) => paid.push([n, why]), keep: (s) => kept.push(JSON.parse(JSON.stringify(s))), now: () => clock, ...over });
  return { b, paid, kept, tick: (ms) => { clock += ms; } };
};

test('the list is sound: ids once, known kinds, a line on how, sensible pay', () => {
  assert.equal(THING.size, THINGS.length);
  for (const t of THINGS) {
    assert.ok(KINDS[t.kind], t.id);
    assert.ok(t.name && t.how, t.id);
    assert.ok(Array.isArray(t.by), t.id);
    assert.ok(t.cash >= 0 && (t.again ?? 0) <= Math.max(t.cash, 0), `${t.id} pays no more the second time`);
  }
  for (const id of ORIENTATION) assert.ok(THING.has(id), id);
  assert.equal(YEARS.at(-1).at, THINGS.length, 'a Legend has done all of it');
  assert.equal(YEARS[1].at, ORIENTATION.length, 'the orientation makes a Sophomore');
});

test('the first time stamps and pays; the next pays less and stamps nothing', () => {
  const { b, paid } = made();
  const one = b.finish('carillon');
  assert.deepEqual([one.first, one.cash, b.stamps], [true, 50, 1]);
  const two = b.finish('carillon');
  assert.deepEqual([two.first, two.cash, b.stamps], [false, 15, 1]);
  assert.deepEqual(paid.map((p) => p[0]), [50, 15]);
  assert.equal(b.finish('no-such-thing'), null);
});

test('a counted one stamps when the count is made', () => {
  const { b, paid } = made();
  assert.equal(b.finish('talk').part, 1);
  assert.equal(b.finish('talk').first, false);
  assert.equal(b.has('talk'), false);
  assert.equal(b.finish('talk').first, true);
  assert.deepEqual(paid, [[30, THING.get('talk').name]]);
  assert.equal(b.finish('paint', { times: 25 }).first, true, 'more than enough at once is enough');
});

test('five stamps make a Sophomore, and the bonus starts with the next thing', () => {
  const { b } = made();
  const got = ORIENTATION.map((id) => b.finish(id));
  assert.deepEqual(got.map((g) => g.year?.name ?? null), [null, null, null, null, 'Sophomore']);
  assert.equal(got.at(-1).cash, THING.get('streetrace').cash);
  assert.equal(b.finish('carillon').cash, 55);
});

test('a card is lucky for its suit for a while, a Major for everything', () => {
  const { b, tick } = made();
  b.setFortune({ name: 'Ace of Wands', suit: 'Wands', major: false }, 10);
  assert.equal(b.finish('streetrace').cash, 150);
  assert.equal(b.finish('carillon').cash, 50, 'not a race');
  tick(10 * 60e3);
  assert.equal(b.luck(), null);
  assert.equal(b.finish('streetrace').cash, 40);
  b.setFortune({ name: 'The Sun', major: true });
  assert.equal(b.finish('monaco').cash, 135);
  assert.equal(fortuneOf(null, 0), null);
  assert.match(fortuneWords(fortuneOf({ name: 'Two of Cups', suit: 'Cups' }, 0)), /exploring pays 2×/);
});

test('what is on in town multiplies too, and says why', () => {
  const { b } = made({ extra: (kind) => (kind === 'work' ? [{ why: 'Snow', times: 1.5 }] : []) });
  const w = b.earn(20, 'work', 'a delivery');
  assert.equal(w.cash, 30);
  assert.deepEqual(w.why, ['Snow 1.5×']);
  assert.equal(b.worth(0, 'work').cash, 0);
});

test('a save comes back, and a broken one does no harm', () => {
  const { b, kept } = made();
  b.finish('diag'); b.finish('talk');
  const again = new BucketList({ saved: kept.at(-1) });
  assert.ok(again.has('diag'));
  assert.equal(again.part.talk, 1);
  for (const saved of [null, 7, 'x', { done: 3, part: [] }, { done: { diag: 'yes', nope: 4 }, part: { talk: -2 }, fortune: { kind: 'x' } }]) {
    const c = new BucketList({ saved });
    assert.equal(c.stamps, 0);
    assert.equal(c.luck(), null);
  }
  b.reset();
  assert.equal(b.stamps, 0);
});

test('a new player is led through the orientation, then to what is near and new', () => {
  const { b } = made();
  assert.deepEqual(b.next({ howMany: 1 }).map((t) => t.id), ['diag']);
  b.finish('tarot'); // (done out of order)
  assert.deepEqual(b.next({ howMany: 9 }).map((t) => t.id), ['diag', 'backpack', 'gear', 'streetrace']);
  for (const id of ORIENTATION) if (!b.has(id)) b.finish(id);
  const spots = { fieldgoal: { x: 10, z: 0 }, darts: { x: 5000, z: 0 } };
  const day = b.next({ from: { x: 0, z: 0 }, where: (id) => spots[id] || null, howMany: 40 }).map((t) => t.id);
  assert.equal(day[0], 'fieldgoal');
  assert.ok(day.indexOf('fight') > day.indexOf('hoops'), 'the night things wait for the night');
  assert.ok(!day.includes('diag'), 'nothing already done');
});

test('a report reaches whoever listens, and one bad listener stops nobody', () => {
  const heard = [], was = console.error;
  console.error = () => {};
  const off = onReport(() => { throw new Error('mine'); });
  const off2 = onReport((id, r) => heard.push([id, r.t]));
  report('streetrace', { t: 61 });
  off(); off2();
  report('streetrace', { t: 62 });
  console.error = was;
  assert.deepEqual(heard, [['streetrace', 61]]);
});
