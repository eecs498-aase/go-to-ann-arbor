import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { FoodDelivery, deliveryRestaurants, loadDeliveryAddresses } from '../Web/js/food-delivery.js';
import { GEO } from '../Web/js/city-geodata.js';
import { inTown } from '../Web/js/city-config.js';

const restaurants = [{ name: 'Restaurant A', x: 0, z: 0 }, { name: 'Restaurant B', x: 400, z: 0 }];
const addresses = [300, 350, 700, 800, 850, 900].map((x) => ({ name: `${x} Main St`, x, z: 0 }));
function setup(options = {}) {
  let position = { x: 0, z: 0 }, able = true;
  const map = { waypoint: { name: 'Original route', x: 12, z: 20 } }, notices = [];
  const activity = new FoodDelivery({ restaurants, loadAddresses: async () => addresses, position: () => position,
    canInteract: () => able, map, random: () => 0, notice: (text) => notices.push(text), ...options });
  return { activity, map, notices, move: (p) => { position = p; }, able: (value) => { able = value; } };
}
function deliver(ctx) {
  ctx.move(ctx.map.waypoint); assert.equal(ctx.activity.interact(), true);
  ctx.move(ctx.map.waypoint); assert.equal(ctx.activity.interact(), true);
}

test('pickup hides the address, requires proximity and permission, then drop-off requires its assigned address', async () => {
  const ctx = setup(), { activity, map } = ctx;
  await activity.startShift();
  assert.equal(activity.status().stop.name, 'Restaurant A');
  assert.equal(activity.status().carrying, false);
  assert.equal(JSON.stringify(activity.status()).includes('Main St'), false);
  assert.equal(activity.interactionLabel(), 'Pick up food');
  ctx.able(false); assert.equal(activity.interact(), false); // riding, fallen, sitting, or otherwise unavailable
  ctx.able(true); ctx.move({ x: 16, z: 0 }); assert.equal(activity.interact(), false);
  ctx.move({ x: 15, z: 0 }); assert.equal(activity.interact(), true);
  assert.equal(activity.status().carrying, true);
  assert.equal(map.waypoint.name, '300 Main St');
  assert.equal(activity.interact(), false);
  ctx.move({ x: 313, z: 0 }); assert.equal(activity.interact(), false);
  ctx.move({ x: 312, z: 0 }); assert.equal(activity.interact(), true);
  assert.equal(activity.status().delivered, 1);
  assert.equal(activity.status().carrying, false);
  assert.equal(map.waypoint.name, 'Restaurant B');
});

test('round clear pauses the timer; next round adds an order and restores the full timer', async () => {
  const ctx = setup(), { activity, map } = ctx;
  await activity.startShift(); activity.update(25);
  deliver(ctx); deliver(ctx);
  assert.equal(activity.status().state, 'round-clear');
  assert.equal(activity.status().total, 2);
  assert.equal(map.waypoint, null);
  activity.update(200); assert.equal(activity.status().remaining, 155);
  assert.equal(activity.interact(), false);
  assert.equal(activity.startRound(), true);
  assert.equal(activity.status().round, 2);
  assert.equal(activity.status().required, 3);
  assert.equal(activity.status().remaining, 180);
  assert.equal(activity.status().delivered, 0);
  deliver(ctx); deliver(ctx); deliver(ctx);
  assert.equal(activity.status().total, 5);
  activity.endShift(); assert.equal(map.waypoint.name, 'Original route');
});

test('timeout clears carried food, blocks interaction, preserves progress, and allows retry of the same round', async () => {
  const ctx = setup(), { activity, map } = ctx;
  await activity.startShift(); deliver(ctx);
  ctx.move(map.waypoint); activity.interact(); activity.update(180);
  assert.equal(activity.status().state, 'timeout');
  assert.equal(activity.status().carrying, false);
  assert.equal(activity.status().delivered, 1);
  assert.equal(activity.interact(), false);
  assert.equal(map.waypoint.name, 'Original route');
  map.waypoint = { name: 'New route', x: 100, z: 100 };
  activity.startRound();
  assert.equal(activity.status().round, 1);
  assert.equal(activity.status().remaining, 180);
  assert.equal(activity.status().delivered, 0);
  assert.equal(activity.status().total, 1);
  activity.endShift(); assert.equal(map.waypoint.name, 'New route');
});

test('manually clearing GPS does not remove the objective; end restores the original route exactly once', async () => {
  const ctx = setup(), { activity, map } = ctx;
  await activity.startShift(); map.waypoint = null;
  assert.equal(activity.status().stop.name, 'Restaurant A');
  assert.equal(activity.interact(), true);
  assert.equal(map.waypoint.name, '300 Main St');
  activity.endShift(); assert.equal(map.waypoint.name, 'Original route');
  map.waypoint = null; activity.endShift(); assert.equal(map.waypoint, null);
});

test('destinations are unique within a round and in the preferred distance band', async () => {
  const ctx = setup(), { activity, map } = ctx, stops = [];
  await activity.startShift(); deliver(ctx); deliver(ctx); activity.startRound();
  for (let i = 0; i < 3; i++) {
    const pickup = { ...map.waypoint };
    ctx.move(pickup); activity.interact();
    const drop = { ...map.waypoint };
    const d = Math.hypot(drop.x - pickup.x, drop.z - pickup.z);
    assert.ok(d >= 250 && d <= 900); stops.push(drop.name);
    ctx.move(drop); activity.interact();
  }
  assert.equal(new Set(stops).size, 3);
});

test('address fallback widens the band then uses the nearest unused address', async () => {
  for (const x of [1500, 3000]) {
    const ctx = setup({ loadAddresses: async () => [{ x, z: 0, name: `${x} Test St` }] });
    await ctx.activity.startShift(); ctx.activity.interact();
    assert.equal(ctx.map.waypoint.x, x);
    ctx.activity.endShift();
  }
});

test('ending a shift during loading cancels startup; failures can be retried', async () => {
  let finish;
  const ctx = setup({ loadAddresses: () => new Promise((resolve) => { finish = resolve; }) });
  const pending = ctx.activity.startShift();
  assert.equal(ctx.activity.status().loading, true);
  assert.equal(await ctx.activity.startShift(), false);
  ctx.activity.endShift(); finish(addresses); assert.equal(await pending, false);
  assert.equal(ctx.activity.status().state, 'idle');
  assert.equal(ctx.map.waypoint.name, 'Original route');
  let attempts = 0;
  const retry = setup({ loadAddresses: async () => { if (++attempts === 1) throw new Error('Offline'); return addresses; } });
  assert.equal(await retry.activity.startShift(), false);
  assert.equal(retry.activity.status().loading, false);
  assert.equal(await retry.activity.startShift(), true);
});

test('address loading accepts gzip and already decompressed bytes, rejects invalid and duplicate targets', async () => {
  const bytes = Buffer.from(JSON.stringify({ streets: ['Main St'], a: [300, 0, 1, 0, 300, 0, 2, 0,
    400, 0, 1, 0, 500, 0, 3, 0, 600, 0, 4, 9, 700, 0, 0, 0, 9999, 0, 5, 0] }));
  for (const buffer of [bytes, gzipSync(bytes)]) {
    const result = await loadDeliveryAddresses(async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      (x) => x < 1000);
    assert.deepEqual(result, [{ x: 300, z: 0, name: '1 Main St' }, { x: 500, z: 0, name: '3 Main St' }]);
  }
  await assert.rejects(() => loadDeliveryAddresses(async () => null, () => true), /could not be loaded/);
});

test('real city data supplies named food businesses and valid in-town address routes', async () => {
  const types = JSON.parse(await readFile(new URL('../Web/data/shop-types.json', import.meta.url)));
  const candidates = deliveryRestaurants(GEO.signs, (i) => types.types[types.list[i]], () => null, inTown);
  const book = await loadDeliveryAddresses(async () => {
    const b = await readFile(new URL('../Web/data/address-search.json.gz', import.meta.url));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }, inTown);
  assert.ok(candidates.length > 10); assert.ok(book.length > 1000);
  for (const restaurant of candidates) {
    assert.ok(book.some((a) => { const d = Math.hypot(a.x - restaurant.x, a.z - restaurant.z); return d >= 250 && d <= 900; }), restaurant.name);
  }
  const ctx = setup({ restaurants: candidates, loadAddresses: async () => book });
  assert.equal(await ctx.activity.startShift(), true);
  ctx.move(ctx.map.waypoint); ctx.activity.interact();
  assert.equal(inTown(ctx.map.waypoint.x, ctx.map.waypoint.z), true);
});

test('restaurant extraction pairs names with their placed signs and excludes nonfood or invalid businesses', () => {
  const signs = { names: ['Cafe', 'Burger shop', 'Restaurant', ''], list: [
    1, 2, 0, 1, 0, 0, 0, 3, 4, 0, 1, 0, 1, 0, 5, 6, 0, 1, 0, 2, 0, 7, 8, 0, 1, 0, 3, 0,
    999, 0, 0, 1, 0, 2, 0, NaN, 0, 0, 1, 0, 2, 0 ] };
  const types = ['cafe', 'fast_food', 'restaurant', 'restaurant', 'restaurant', 'restaurant'];
  const result = deliveryRestaurants(signs, (i) => types[i], (i) => i === 1 ? { x: 30, z: 40 } : null, (x) => x < 100);
  assert.deepEqual(result, [{ name: 'Burger shop', x: 30, z: 40 }, { name: 'Restaurant', x: 5, z: 6 }]);
});

test('missing candidates leave the shift idle and preserve a null waypoint', async () => {
  for (const options of [{ restaurants: [] }, { loadAddresses: async () => [] }]) {
    const { activity, map, notices } = setup(options); map.waypoint = null;
    assert.equal(await activity.startShift(), false);
    assert.equal(activity.status().state, 'idle'); assert.equal(map.waypoint, null);
    assert.match(notices[0], /Cannot start deliveries/);
  }
  const ctx = setup(); ctx.map.waypoint = null;
  await ctx.activity.startShift(); ctx.activity.endShift(); assert.equal(ctx.map.waypoint, null);
});
