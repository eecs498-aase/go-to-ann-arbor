// Each player's map in paintball mode (Web/js/paint-markers.js): themselves in blue, the other player in red
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paintMarkers, radarScale, PAINT_SELF, PAINT_ENEMY, OPEN_MAP_SCALE } from '../../Web/js/paint-markers.js';

const player = (x, z, heading = 0) => ({ getActiveEntity: () => ({ position: { x, y: 0, z }, heading }) });

test('the left player\'s map: left player blue, right player red', () => {
  const a = player(10, 20, 1), b = player(-5, 40, 2);
  const m = paintMarkers(a, [a, b]);
  assert.deepEqual(m.self, { x: 10, z: 20, heading: 1, color: PAINT_SELF });
  assert.deepEqual(m.enemy, { x: -5, z: 40, heading: 2, color: PAINT_ENEMY });
});

test('the right player\'s map: the same two, colours the other way round', () => {
  const a = player(10, 20), b = player(-5, 40);
  const m = paintMarkers(b, [a, b]);
  assert.equal(m.self.x, -5); assert.equal(m.self.color, PAINT_SELF);
  assert.equal(m.enemy.x, 10); assert.equal(m.enemy.color, PAINT_ENEMY);
  assert.notEqual(PAINT_SELF, PAINT_ENEMY);
});

test('markers follow whatever the player is in now', () => {
  let where = { x: 0, z: 0 };
  const a = { getActiveEntity: () => ({ position: { ...where, y: 0 }, heading: 0 }) }, b = player(1, 1);
  where = { x: 300, z: -12 };
  assert.deepEqual([paintMarkers(b, [a, b]).enemy.x, paintMarkers(b, [a, b]).enemy.z], [300, -12]);
});

test('no markers outside paintball mode, or on a radar that isn\'t a player\'s', () => {
  const a = player(0, 0), b = player(1, 1), c = player(2, 2);
  assert.equal(paintMarkers(a, null), null);
  assert.equal(paintMarkers(c, [a, b]), null);
  assert.equal(paintMarkers(null, [a, b]), null);
});

test('an open map zooms out; a closed one keeps the radar\'s own scale', () => {
  assert.equal(radarScale(0.32, false), 0.32);
  assert.equal(radarScale(0.32, true), OPEN_MAP_SCALE);
  assert.ok(OPEN_MAP_SCALE < 0.32 / 3, 'shows several times as much of the city');
});
