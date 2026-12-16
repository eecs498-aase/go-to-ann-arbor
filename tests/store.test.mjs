import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';
import { catalogForRewards, itemState, transactStoreItem } from '../Web/js/store.js';
import { SHIPPED_QUEST_REWARDS } from '../Web/js/quests.js';

const wallet = (coins) => ({ coins, ownedItemIds: [] });
const items = () => catalogForRewards(SHIPPED_QUEST_REWARDS);
const item = (id) => items().find((entry) => entry.id === id);

test('catalog prices fit shipped rewards, and the hatchback stays hidden until reachable after the hoodie', () => {
  assert.equal(catalogForRewards([100, 125]).some(({ id }) => id === 'compact-hatchback'), false);
  assert.deepEqual(SHIPPED_QUEST_REWARDS, [100, 125, 175]);
  assert.equal(item('maize-hoodie').price, 80);
  assert.equal(item('compact-hatchback').price, 320);
  assert.ok(catalogForRewards([100]).every(({ price }) => price <= 100));
  for (const category of ['Hoodies', 'Shirts', 'Shoes', 'Pants', 'Bikes', 'Cars']) {
    const products = items().filter((entry) => entry.category === category);
    assert.ok(products.length >= 4, `${category} needs at least four options`);
    assert.ok(new Set(products.map((entry) => entry.price)).size > 1);
  }
  assert.ok(items().filter((entry) => entry.mode === 'car').every(({ price }) => price + 80 <= 400));
});

test('each item has a local product image and description', async () => {
  for (const product of items()) {
    assert.match(product.image, /^data\/store\/[^/]+\.png$/);
    assert.ok(product.imageAlt.includes(product.name));
    await access(new URL(`../Web/${product.image}`, import.meta.url));
  }
});

test('purchases and equipping are separate, with independent apparel slots and legacy hoodie selection', () => {
  let state = { ...wallet(300), ownedItemIds: ['maize-hoodie'], selectedMerchId: 'maize-hoodie' };
  assert.equal(itemState(state, item('maize-hoodie')).selected, true);
  for (const [id, slot] of [['campus-sneakers', 'selectedShoesId'], ['campus-chinos', 'selectedPantsId']]) {
    const purchase = transactStoreItem(state, item(id));
    assert.equal(purchase.action, 'buy');
    assert.equal(purchase.state.coins, state.coins - item(id).price);
    assert.equal(purchase.state[slot], undefined);
    const equip = transactStoreItem(purchase.state, item(id));
    assert.equal(equip.action, 'equip');
    assert.equal(equip.state.coins, purchase.state.coins);
    assert.equal(equip.state[slot], id);
    const unequip = transactStoreItem(equip.state, item(id));
    assert.equal(unequip.action, 'unequip');
    assert.equal(unequip.state[slot], null);
    assert.equal(unequip.state.coins, equip.state.coins);
    assert.ok(unequip.state.ownedItemIds.includes(id));
    state = equip.state;
  }
  assert.equal(state.selectedMerchId, 'maize-hoodie');
  assert.equal(state.selectedShoesId, 'campus-sneakers');
  assert.equal(state.selectedPantsId, 'campus-chinos');
});

test('owned rides can be selected independently without another charge', () => {
  const bike = item('campus-bike');
  const car = item('compact-hatchback');
  assert.equal(transactStoreItem(wallet(319), car), null);
  assert.equal(itemState(wallet(319), car).shortfall, 1);
  const boughtBike = transactStoreItem(wallet(460), bike).state;
  const selectedBike = transactStoreItem(boughtBike, bike);
  const boughtCar = transactStoreItem(selectedBike.state, car).state;
  const selectedCar = transactStoreItem(boughtCar, car);
  assert.equal(selectedCar.action, 'select');
  assert.equal(selectedCar.state.coins, 0);
  assert.equal(selectedCar.state.selectedBikeId, bike.id);
  assert.equal(selectedCar.state.selectedCarId, car.id);
  assert.equal(itemState({ ...wallet(0), selectedCarId: car.id }, car).selected, false);
  const unequip = transactStoreItem(JSON.parse(JSON.stringify(selectedCar.state)), car);
  assert.equal(unequip.action, 'unequip');
  assert.equal(unequip.state.selectedCarId, null);
  assert.equal(unequip.state.selectedBikeId, bike.id);
  assert.deepEqual(unequip.state.ownedItemIds, [bike.id, car.id]);
  const bikeUnequip = transactStoreItem(unequip.state, bike);
  assert.equal(bikeUnequip.state.selectedBikeId, null);
  assert.deepEqual(bikeUnequip.state.ownedItemIds, [bike.id, car.id]);
});

test('a shirt replaces the hoodie in the top slot and can be removed without affecting other slots', () => {
  const shirt = items().find(({ category }) => category === 'Shirts');
  assert.ok(shirt);
  const state = { ...wallet(0), ownedItemIds: ['maize-hoodie', shirt.id, 'campus-chinos'],
    selectedMerchId: 'maize-hoodie', selectedPantsId: 'campus-chinos' };
  const changed = transactStoreItem(state, shirt).state;
  assert.equal(changed.selectedMerchId, shirt.id);
  assert.equal(itemState(changed, item('maize-hoodie')).selected, false);
  const removed = transactStoreItem(changed, shirt).state;
  assert.equal(removed.selectedMerchId, null);
  assert.equal(removed.selectedPantsId, 'campus-chinos');
});
