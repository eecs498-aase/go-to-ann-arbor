// tour-data.js against the city it tours: every stop is a real place, named, with a fact that fits its card, and the
// tours are shaped as the design asks (docs/landmark-tour/design.md).
import '../support/env.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

const { TOURS } = await import('../../Web/js/tour-data.js');
const { LANDMARKS, TELEPORT_LOCATIONS } = await import('../../Web/js/city-config.js');
const { ARRIVE } = await import('../../Web/js/tour-play.js');

const landmark = (id) => LANDMARKS.find((l) => l.id === id && !l.art);
const each = (fn) => TOURS.flatMap((t) => t.stops.map((s, i) => fn(t, s, i)));

describe('tour-data.js', () => {
  test('lists the three launch tours: campus, downtown and river', () => {
    assert.deepEqual(TOURS.map((t) => t.id), ['campus', 'downtown', 'river']);
  });

  test('every tour has an id, a name, a travel hint and a list of stops', () => {
    for (const t of TOURS) {
      assert.match(t.id, /^[a-z][a-z0-9-]*$/, `tour id "${t.id}"`);
      assert.ok(typeof t.name === 'string' && t.name.trim(), `${t.id}: name`);
      assert.ok(typeof t.travel === 'string' && t.travel.trim(), `${t.id}: travel`);
      assert.ok(Array.isArray(t.stops), `${t.id}: stops`);
    }
  });

  test('tour ids are unique', () => {
    const ids = TOURS.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  test('every tour has 3 to 8 stops', () => {
    for (const t of TOURS) assert.ok(t.stops.length >= 3 && t.stops.length <= 8, `${t.id} has ${t.stops.length} stops`);
  });

  test('no stop appears twice in one tour', () => {
    for (const t of TOURS) {
      const ids = t.stops.map((s) => s.id);
      assert.equal(new Set(ids).size, ids.length, `${t.id}: ${ids.join(', ')}`);
    }
  });

  test('every stop has a fact of 40 to 160 characters, a full sentence', () => {
    each((t, s) => {
      assert.equal(typeof s.fact, 'string', `${t.id}/${s.id}`);
      assert.ok(s.fact.length >= 40 && s.fact.length <= 160, `${t.id}/${s.id}: ${s.fact.length} characters`);
      assert.match(s.fact, /^[A-Z0-9"'‘“]/, `${t.id}/${s.id} starts a sentence`);
      assert.match(s.fact, /[.!?]["'’”]?$/, `${t.id}/${s.id} ends a sentence`);
    });
  });

  test('every stop is a viewpoint in TELEPORT_LOCATIONS', () => {
    each((t, s) => {
      const v = TELEPORT_LOCATIONS[s.id];
      assert.ok(v, `${t.id}/${s.id} is not in TELEPORT_LOCATIONS`);
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.z), `${t.id}/${s.id}: viewpoint x/z`);
    });
  });

  test('every stop is named, by LANDMARKS or by its own name', () => {
    each((t, s) => assert.ok(s.name || landmark(s.id)?.name, `${t.id}/${s.id} has no name`));
  });

  test('a stop gives its own name only where LANDMARKS has none', () => {
    each((t, s) => {
      if (s.name) assert.equal(landmark(s.id), undefined, `${t.id}/${s.id} renames the landmark "${landmark(s.id)?.name}"`);
    });
  });

  test("a landmark stop's viewpoint is within 250 m of the landmark", () => {
    each((t, s) => {
      const v = TELEPORT_LOCATIONS[s.id], m = landmark(s.id);
      if (!m) return;
      const d = Math.hypot(v.x - m.x, v.z - m.z);
      assert.ok(d <= 250, `${t.id}/${s.id}: viewpoint ${Math.round(d)} m from the landmark`);
    });
  });

  test('consecutive stops are more than ARRIVE apart, so one arrival never counts for the next', () => {
    for (const t of TOURS) {
      for (let i = 1; i < t.stops.length; i++) {
        const a = TELEPORT_LOCATIONS[t.stops[i - 1].id], b = TELEPORT_LOCATIONS[t.stops[i].id];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        assert.ok(d > ARRIVE, `${t.id}: ${t.stops[i - 1].id} → ${t.stops[i].id} is ${Math.round(d)} m`);
      }
    }
  });
});
