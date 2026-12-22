// node --test tests/walkways.test.mjs   (the walkways over streets: the road is open under them)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALKWAYS, walkwayLift } from '../Web/js/walkways.js';

const block = (x0, x1, z0, z1, height) => ({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, height,
  polygons: [{ outer: [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], holes: [] }] });

test('each walkway leaves room for a bus under it, and is still there', () => {
  for (const { street, x, z } of WALKWAYS) {
    for (const height of [8, 10, 20]) {
      const lift = walkwayLift(block(x - 20, x + 20, z - 3, z + 3, height));
      assert.ok(lift >= 5.5, `${street}: ${lift} m over the street`);
      assert.ok(height - lift >= 2.4 && height - lift <= 9, `${street}: ${height - lift} m tall`);
    }
  }
});

test('any other building stands on the ground, the one next door to a walkway too', () => {
  const { x, z } = WALKWAYS[0];
  assert.equal(walkwayLift(block(0, 40, 0, 40, 20)), 0);
  assert.equal(walkwayLift(block(x + 5, x + 60, z - 30, z + 30, 20)), 0);
});
