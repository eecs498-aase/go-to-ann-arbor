// tour-play.js's helpers: distances as the HUD gives them, times as the notices give them, and the stops' lookup in
// city-config.js.
import '../support/env.mjs';
import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as lamp from '../support/lamp-game-stub.mjs';

const { distance, clock, resolveTour } = await import('../../Web/js/tour-play.js');
const { LANDMARKS, TELEPORT_LOCATIONS } = await import('../../Web/js/city-config.js');

const FT = 0.3048; // m

describe('distance()', () => {
  test('never says less than 10 ft', () => {
    assert.equal(distance(0), '10 ft');
    assert.equal(distance(1), '10 ft');
  });

  test('gives feet to the nearest 10 below 1,000 ft', () => {
    assert.equal(distance(30), '100 ft'); // 98.4 ft
    assert.equal(distance(100), '330 ft'); // 328.1 ft
    assert.equal(distance(290), '950 ft'); // 951.4 ft
    assert.equal(distance(994 * FT), '990 ft');
  });

  test('switches to miles at 1,000 ft', () => {
    assert.equal(distance(1000 * FT), '0.2 mi');
  });

  test('never says "1000 ft" just under 1,000 ft (995–999 ft rounds up, so it reads in miles)', () => {
    for (const ft of [995, 997, 999.9]) assert.equal(distance(ft * FT), '0.2 mi', `${ft} ft`);
  });

  test('gives miles to one decimal place', () => {
    assert.equal(distance(1609.344), '1.0 mi');
    assert.equal(distance(4023), '2.5 mi');
    assert.equal(distance(16093.44), '10.0 mi');
  });
});

describe('clock()', () => {
  test('gives minutes and two-digit seconds under an hour', () => {
    assert.equal(clock(0), '0:00');
    assert.equal(clock(5), '0:05');
    assert.equal(clock(872), '14:32');
    assert.equal(clock(3599), '59:59');
  });

  test('rounds to the nearest second', () => {
    assert.equal(clock(59.4), '0:59');
    assert.equal(clock(59.6), '1:00');
  });

  test('gives hours, minutes and seconds from an hour on', () => {
    assert.equal(clock(3600), '1:00:00');
    assert.equal(clock(3729), '1:02:09');
    assert.equal(clock(36000), '10:00:00');
  });

  test('treats a negative time as 0:00', () => {
    assert.equal(clock(-12), '0:00');
  });
});

describe('resolveTour()', () => {
  beforeEach(() => lamp.reset());
  const tour = (...stops) => ({ id: 'test', name: 'Test', travel: 'On foot', stops });

  test("keeps the tour's id, name and travel hint", () => {
    const r = resolveTour(tour({ id: 'union', fact: 'A fact.' }));
    assert.equal(r.id, 'test');
    assert.equal(r.name, 'Test');
    assert.equal(r.travel, 'On foot');
  });

  test("takes a landmark stop's name from LANDMARKS, its route end from TELEPORT_LOCATIONS and its place from the landmark", () => {
    const [s] = resolveTour(tour({ id: 'union', fact: 'A fact.' })).stops;
    const view = TELEPORT_LOCATIONS.union, mark = LANDMARKS.find((l) => l.id === 'union');
    assert.deepEqual(s, { id: 'union', name: mark.name, fact: 'A fact.', tx: view.x, tz: view.z, px: mark.x, pz: mark.z });
  });

  test("gives a stop with no landmark its own name, and the viewpoint as its place", () => {
    const [s] = resolveTour(tour({ id: 'mainst', name: 'Main Street', fact: 'A fact.' })).stops;
    assert.equal(s.name, 'Main Street');
    assert.equal(s.px, s.tx);
    assert.equal(s.pz, s.tz);
  });

  test('leaves out a stop that is not in city-config.js, and logs it', () => {
    const r = resolveTour(tour({ id: 'union', fact: 'A.' }, { id: 'nowhere', fact: 'B.' }, { id: 'umma', fact: 'C.' }));
    assert.deepEqual(r.stops.map((s) => s.id), ['union', 'umma']);
    assert.ok(lamp.logs.some((l) => l.includes('[tour] test: no place "nowhere"')), lamp.logs.join('\n'));
  });

  test('leaves out a viewpoint that has no landmark and no name of its own', () => {
    assert.equal(resolveTour(tour({ id: 'mainst', fact: 'A fact.' })).stops.length, 0);
  });

  test('measures the straight-line length from viewpoint to viewpoint', () => {
    const ids = ['cascades', 'arb', 'gallup'];
    const r = resolveTour(tour(...ids.map((id) => ({ id, fact: 'A fact.' }))));
    const v = ids.map((id) => TELEPORT_LOCATIONS[id]);
    const want = Math.hypot(v[1].x - v[0].x, v[1].z - v[0].z) + Math.hypot(v[2].x - v[1].x, v[2].z - v[1].z);
    assert.ok(Math.abs(r.len - want) < 1e-9, `${r.len} vs ${want}`);
  });

  test('gives a one-stop tour no length', () => {
    assert.equal(resolveTour(tour({ id: 'union', fact: 'A fact.' })).len, 0);
  });
});
