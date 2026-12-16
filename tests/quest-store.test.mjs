import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { Box3, BoxGeometry, CanvasTexture, Group, Mesh, MeshStandardNodeMaterial, Sprite, SpriteNodeMaterial, Vector3 } from '../Web/three-fork/three.webgpu.js';
import { QuestPlay, SHIPPED_QUEST_REWARDS } from '../Web/js/quests.js';
import { catalogForRewards, itemState, matchesStoreCar, selectedStoreItem, selectedStoreOutfit, transactStoreItem } from '../Web/js/store.js';

const main = readFileSync(new URL('../Web/js/main.js', import.meta.url), 'utf8');
const diag = readFileSync(new URL('../Web/js/diag-m.js', import.meta.url), 'utf8');
const photo = readFileSync(new URL('../Web/js/quest-photo.js', import.meta.url), 'utf8');
const cityMap = readFileSync(new URL('../Web/js/city-map.js', import.meta.url), 'utf8');
const parkedSource = readFileSync(new URL('../Web/js/parked-cars.js', import.meta.url), 'utf8');

function sourceBlock(source, pattern, label) {
  const match = source.match(pattern);
  assert.ok(match, `Could not find ${label}; update the test harness if the game wiring moved.`);
  return match[0];
}

// Exercise initApp's production wiring with the real quest module and small stand-ins
// for the renderer, controls, DOM, and persistent storage.
const rules = [
  sourceBlock(diag, /^const AT = .+$/m, 'the Block M anchor') + '\nconst DIAG_BLOCK_M = AT;',
  sourceBlock(main, /^  let getInWords = [\s\S]*?^  let playerEconomy = .+$/m, 'Store state'),
  ...[
    'loadPlayerEconomy', 'questActionHint', 'getInNow', 'getInOrOut', 'renderEconomy', 'claimQuestReward', 'saveQuestProgress',
    'actOnStoreItem', 'applyStoreRide', 'isPersonalStoreCar', 'takeOutStoreRide', 'openQuestJournal'
  ].map((name) => sourceBlock(main, new RegExp(`^  function ${name}\\([^\\n]*\\n[\\s\\S]*?^  }`, 'm'), name)),
  sourceBlock(main, /^  const questMarker = buildQuestMarker\(\);[\s\S]*?^  \}\);/m, 'quest initialization'),
  sourceBlock(main, /^  applyStoreRide\('cyclist'\);\n  applyStoreRide\('car'\);$/m, 'restore equipped rides'),
  sourceBlock(main, /^  document\.getElementById\('fullmap-quests-btn'\)\.addEventListener\('click', openQuestJournal\);$/m, 'Quests button on the full map'),
  sourceBlock(main, /^  storePopover\.addEventListener\('beforetoggle',[\s\S]*?^  \}\);/m, 'Store opening')
].join('\n');

const movement = sourceBlock(main, /^    const outsideQuestEntrance = quest\.beforeMovement[^\n]*\n[\s\S]*?^    quest\.afterMovement\(outsideQuestEntrance\);/m, 'quest movement hooks');

const blockM = { x: 839.5, y: 10, z: 300.5 };
const outside = { x: 808, y: 10, z: 235 };
const inside = { x: 808, y: 10, z: 224 };
const questId = 'diag-to-kinesiology';
const hoodieId = 'maize-hoodie';

function makeGame(storage = new Map(), startingCar = { kind: 'sports', hex: 0xffcb05 }, parked = []) {
  const person = { position: { ...blockM }, grounded: true, speed: 1 };
  const cyclist = { position: { ...blockM }, speed: 3 };
  const notices = [];
  let journalOpened = 0;
  let openMapJournal;
  const mapSystem = { isFullMapOpen: false, toggleFullMap(open) { this.isFullMapOpen = open; } };
  const questMarker = { position: { set() {} }, material: { map: {} } };
  const elQuestObjective = {};
  const elCoinBalance = {};
  const elStoreBalance = {};
  const elStoreRides = {};
  const elStoreFeedback = {};
  const cards = new Map();
  const starts = [];
  const golf = { active: false, quit() { this.active = false; } };
  let onStoreToggle;
  let equipped;
  let rejectSave = false;
  let writes = 0;
  const controllerManager = {
    activeMode: 'person',
    entities: { person, cyclist, car: { speed: 0 } },
    enterOrExit(_parkedCars, _traffic, preview) { return preview ? { mode: 'car' } : null; },
    getGroundHeight() { return 10; },
    resetInput() {},
    carLook: startingCar,
    setStoreOutfit({ top }) { equipped = top === 1; },
    setStoreBike(item) { cyclist.color = item?.color ?? 0x0078e8; cyclist.label = item?.name ?? 'Cyclist'; },
    restyleCar(look) { this.carLook = look; this.entities.car.label = look.kind; }
  };
  const context = {
    QuestPlay, SHIPPED_QUEST_REWARDS, catalogForRewards, itemState, matchesStoreCar, selectedStoreItem, selectedStoreOutfit, transactStoreItem,
    controllerManager, golf, mapSystem, elQuestObjective, elCoinBalance,
    buildQuestMarker: () => questMarker, createArbPhotoTexture: () => ({}), scene: { add() {} },
    showQuestJournal() {},
    questPopover: { showPopover() { journalOpened++; } },
    questList: { querySelector: () => ({ focus() {} }) },
    document: { getElementById(id) {
      assert.equal(id, 'fullmap-quests-btn');
      return { addEventListener(event, listener) {
        assert.equal(event, 'click');
        openMapJournal = listener;
      } };
    } },
    input: () => ({ kind: 'keyboard' }),
    elStoreBalance, elStoreRides, elStoreFeedback,
    OWN_CAR: { kind: 'sports', hex: 0xffcb05 },
    isOwnLook: (look) => look.kind === 'sports' && look.hex === 0xffcb05,
    buildStoreCard(item) {
      const card = { action: { setAttribute() {} }, price: {}, shortfall: {} };
      if (item.mode) card.takeOut = {};
      cards.set(item.id, card);
      return card;
    },
    showStoreCategory() {},
    cameraSystem: { initialized: false },
    fishing: { active: false }, parkedCars: {
      take(_car, look) { parked.push(look); },
      recallStoreCar(look) {
        for (let i = parked.length - 1; i >= 0; i--) {
          if (parked[i].kind === look.kind && parked[i].hex === look.hex) parked.splice(i, 1);
        }
      }
    },
    leaveCurrentCar: () => controllerManager.carLook,
    trafficSystem: { driveBus() {}, boardBus() {} },
    touchControls: { setGetOutWords() {}, setEnabled() {} },
    storePopover: {
      hidePopover() {},
      addEventListener(event, handler) {
        assert.equal(event, 'beforetoggle');
        onStoreToggle = handler;
      }
    },
    selectMode(mode) { controllerManager.activeMode = mode; },
    goToStart(mode) { starts.push(mode); },
    setDialName() {},
    teeToPlay: () => -1, spotToFish: () => -1,
    renderControlHints() {},
    groundHeight: () => 10, LIFT: { lawn: 0.1 },
    showNotice: (message) => notices.push(message),
    load: (key) => JSON.parse(storage.get(key) ?? 'null'),
    save(key, value) {
      if (rejectSave) return false;
      storage.set(key, JSON.stringify(value));
      writes++;
      return true;
    }
  };

  const hooks = runInNewContext(`
    ${rules}
    ({
      interact: getInOrOut,
      track: (id, replay) => quest.track(id, replay),
      actOnStoreItem,
      applyStoreRide,
      takeOut(id) { takeOutStoreRide(storeCatalog.find((item) => item.id === id)); },
      hint: getInNow,
      status: () => quest.status,
      move(dt, elapsed) { ${movement} }
    });
  `, context, { filename: 'quest-store-game-hooks.js' });

  return {
    ...hooks, storage, person, cyclist, notices, mapSystem, questMarker, elQuestObjective, starts, parked, cards,
    golf, hoodieActionButton: cards.get(hoodieId).action, elHoodiePrice: cards.get(hoodieId).price,
    hoodieShortfall: cards.get(hoodieId).shortfall, elStoreFeedback, elStoreRides, controllerManager,
    setMode(mode) { controllerManager.activeMode = mode; },
    place(position) { Object.assign(person.position, position); },
    walkTo(position) {
      // This runs inside the production before/after quest movement checks.
      controllerManager.update = () => Object.assign(person.position, position);
      hooks.move(1 / 60, 1);
    },
    rideTo(position) {
      controllerManager.update = () => Object.assign(cyclist.position, position);
      hooks.move(1 / 60, 1);
    },
    finishWalk() {
      this.place(outside);
      this.walkTo(inside);
    },
    openStore() { onStoreToggle({ newState: 'open' }); },
    openQuestsFromMap() { openMapJournal(); },
    actInStore(id = hoodieId) { hooks.actOnStoreItem(id); },
    failSaves(value) { rejectSave = value; },
    get balance() { return elCoinBalance.textContent; },
    get storeBalance() { return elStoreBalance.textContent; },
    get equipped() { return equipped; },
    get writes() { return writes; },
    get journalOpened() { return journalOpened; },
    get saved() { return context.load('playerEconomy'); }
  };
}

test('the Block M opens the journal within 10 m and selection moves the objective', () => {
  const game = makeGame();
  assert.equal(game.mapSystem.questPin.name, 'The Diag · Block M');
  assert.equal(game.elQuestObjective.hidden, true);
  game.place({ x: blockM.x + 10.01 });
  assert.equal(game.hint(), 'Get in');
  game.interact();
  assert.equal(game.status(), 'available');
  game.place({ x: blockM.x + 10 });
  assert.equal(game.hint(), 'View Quests');
  game.interact();
  assert.equal(game.journalOpened, 1);
  assert.equal(game.status(), 'available');
  game.track(questId);
  assert.equal(game.status(), 'active');
  assert.equal(game.mapSystem.questPin.name, 'School of Kinesiology · Main Entrance');
  assert.equal(game.elQuestObjective.hidden, false);
  assert.equal(game.hint(), 'View Quests');
});

test('vehicle mode, an active golf round, and an open map take priority over quest acceptance', () => {
  const game = makeGame();
  game.setMode('car');
  game.interact();
  assert.equal(game.status(), 'available');
  game.setMode('person');
  game.golf.active = true;
  assert.equal(game.hint(), 'Stop golfing');
  game.interact();
  assert.equal(game.golf.active, false);
  assert.equal(game.status(), 'available');
  game.mapSystem.isFullMapOpen = true;
  game.interact();
  assert.equal(game.status(), 'available');
});

test('the full-map Quests button opens the same journal from anywhere', () => {
  const game = makeGame();
  game.place({ x: 1100, z: 500 });
  game.mapSystem.isFullMapOpen = true;
  game.openQuestsFromMap();
  assert.equal(game.journalOpened, 1);
  assert.equal(game.mapSystem.isFullMapOpen, false);
  assert.equal(game.status(), 'available');
  assert.deepEqual(game.person.position, { x: 1100, y: 10, z: 500 });
});

test('the pickup prop lifts the books above ground and makes the stack visible at walking scale', () => {
  const source = sourceBlock(main, /^  const bookStack = new THREE.Group\(\);[\s\S]*?^  scene.add\(bookStack\);/m, 'book pickup stand');
  const scene = new Group();
  runInNewContext(source, { THREE: { BoxGeometry, Group, Mesh, MeshStandardNodeMaterial }, scene });
  const [stand, ...books] = scene.children[0].children;
  assert.equal(books.length, 3);
  const standTop = new Box3().setFromObject(stand).max.y;
  const lowestBook = new Box3().setFromObject(books[0]);
  assert.ok(standTop >= 0.8);
  assert.ok(lowestBook.min.y >= standTop - 0.001);
  assert.ok(lowestBook.getSize(new Vector3()).x >= 0.6);
});

test('the Arb photo replaces the diamond on the existing world marker and restores it afterward', () => {
  const source = [
    sourceBlock(photo, /function createArbPhotoTexture\(\) \{[\s\S]*?^}/m, 'Arb photo image'),
    sourceBlock(photo, /function setQuestMarkerImage\([^\n]*\n[\s\S]*?^}/m, 'world marker image swap')
  ].join('\n');
  const methods = ['fillRect', 'beginPath', 'moveTo', 'quadraticCurveTo', 'lineTo', 'fill', 'fillText'];
  const ctx = Object.fromEntries(methods.map((name) => [name, () => {}]));
  const { createArbPhotoTexture, setQuestMarkerImage } = runInNewContext(`${source}\n({ createArbPhotoTexture, setQuestMarkerImage });`, {
    THREE: { CanvasTexture },
    document: { createElement: () => ({ getContext: () => ctx }) }
  });
  const diamond = new CanvasTexture({});
  const print = createArbPhotoTexture();
  const marker = new Sprite(new SpriteNodeMaterial({ map: diamond }));
  marker.position.set(1952.6, 14.2, 372.5);
  setQuestMarkerImage(marker, diamond, print, true);
  assert.equal(marker.material.map, print);
  assert.ok(marker.material.map.isCanvasTexture);
  assert.deepEqual(marker.position.toArray(), [1952.6, 14.2, 372.5]);
  assert.deepEqual(marker.scale.toArray(), [2.4, 2, 1]);
  setQuestMarkerImage(marker, diamond, print, false);
  assert.equal(marker.material.map, diamond);
  assert.deepEqual(marker.scale.toArray(), [2.4, 2.4, 1]);
});

test('visiting Kinesiology before accepting leaves the reward unclaimed', () => {
  const game = makeGame();
  game.finishWalk();
  assert.equal(game.status(), 'available');
  assert.equal(game.balance, '0 coins');
  assert.equal(game.writes, 0);
});

test('driving or teleporting in never completes the quest; walking back in does', () => {
  const game = makeGame();
  game.track(questId);
  game.setMode('car');
  game.finishWalk();
  assert.equal(game.status(), 'active');
  game.setMode('person');
  game.walkTo(inside);
  assert.equal(game.status(), 'active', 'exited a vehicle inside');
  game.place(outside);
  game.place(inside);
  game.walkTo({ z: 223.5 });
  assert.equal(game.status(), 'active', 'teleported inside before movement');
  game.finishWalk();
  assert.equal(game.status(), 'complete');
  assert.equal(game.mapSystem.questPin, null);
  assert.equal(game.questMarker.visible, false);
  assert.equal(game.elQuestObjective.hidden, true);
});

test('the first completion awards 100 coins and replay after reload cannot award more', () => {
  const game = makeGame();
  game.track(questId);
  game.finishWalk();
  assert.equal(game.balance, '100 coins');
  assert.deepEqual(game.saved.claimedQuestIds, [questId]);
  assert.match(game.notices.at(-1), /Quest Complete.*\+100 coins/);
  const reloaded = makeGame(game.storage);
  assert.equal(reloaded.balance, '100 coins');
  reloaded.track(questId, true);
  reloaded.finishWalk();
  assert.equal(reloaded.status(), 'complete');
  assert.equal(reloaded.balance, '100 coins');
  assert.doesNotMatch(reloaded.notices.at(-1), /\+100 coins/);
  assert.equal(reloaded.writes, 2);
});

test('a failed reward save preserves the quest and allows a retry', () => {
  const game = makeGame();
  game.track(questId);
  const accepted = game.saved;
  game.failSaves(true);
  game.finishWalk();
  assert.equal(game.status(), 'active');
  assert.equal(game.balance, '0 coins');
  assert.deepEqual(game.saved, accepted);
  assert.match(game.notices.at(-1), /Could not save reward/);
  game.failSaves(false);
  game.finishWalk();
  assert.equal(game.balance, '100 coins');
  assert.equal(game.writes, 2);
});

test('the Store refreshes the saved wallet and disables an unaffordable Buy', () => {
  const game = makeGame();
  game.storage.set('playerEconomy', JSON.stringify({ coins: 79 }));
  game.openStore();
  assert.equal(game.storeBalance, '79 coins');
  assert.equal(game.hoodieActionButton.disabled, true);
  assert.equal(game.hoodieShortfall.textContent, 'You need 1 more coin.');
  game.actInStore();
  assert.equal(game.saved.coins, 79);
  assert.equal(game.writes, 0);
});

test('buying the hoodie deducts 80 coins once, and equipping it survives reload', () => {
  const game = makeGame();
  game.track(questId);
  game.finishWalk();
  game.openStore();
  assert.equal(game.elHoodiePrice.textContent, 'Classic pullover · 80 coins');
  game.actInStore();
  assert.equal(game.balance, '20 coins');
  assert.equal(game.storeBalance, '20 coins');
  assert.deepEqual(game.saved.ownedItemIds, [hoodieId]);
  assert.equal(game.equipped, false);
  assert.equal(game.hoodieActionButton.textContent, 'Equip');

  const reloaded = makeGame(game.storage);
  reloaded.openStore();
  assert.equal(reloaded.hoodieActionButton.textContent, 'Equip');
  reloaded.actInStore();
  assert.equal(reloaded.saved.selectedMerchId, hoodieId);
  assert.equal(reloaded.balance, '20 coins');
  assert.equal(reloaded.writes, 1);

  const equipped = makeGame(game.storage);
  assert.equal(equipped.equipped, true);
  assert.equal(equipped.hoodieActionButton.textContent, 'Unequip');
  assert.equal(equipped.hoodieActionButton.disabled, false);
  assert.equal(equipped.balance, '20 coins');
  equipped.track(questId);
  equipped.finishWalk();
  assert.equal(equipped.saved.coins, 20);
  assert.equal(equipped.saved.selectedMerchId, hoodieId);
  assert.deepEqual(equipped.saved.ownedItemIds, [hoodieId]);
  equipped.actInStore();
  const unequipped = makeGame(game.storage);
  assert.equal(unequipped.equipped, false);
  assert.equal(unequipped.hoodieActionButton.textContent, 'Equip');
  assert.equal(unequipped.saved.coins, 20);
  assert.deepEqual(unequipped.saved.ownedItemIds, [hoodieId]);
});

test('failed purchase and equip writes leave the last saved balance and outfit intact', () => {
  const storage = new Map([['playerEconomy', JSON.stringify({ coins: 100 })]]);
  const game = makeGame(storage);
  game.failSaves(true);
  game.actInStore();
  assert.deepEqual(game.saved, { coins: 100 });
  assert.equal(game.hoodieActionButton.textContent, 'Buy');
  assert.match(game.elStoreFeedback.textContent, /Could not save the purchase/);
  game.failSaves(false);
  game.actInStore();
  game.failSaves(true);
  game.actInStore();
  assert.equal(game.saved.coins, 20);
  assert.equal(game.saved.selectedMerchId, undefined);
  assert.equal(game.equipped, false);
  assert.equal(game.hoodieActionButton.textContent, 'Equip');
  assert.match(game.elStoreFeedback.textContent, /Could not save the outfit/);
});

test('Books saves pickup, pays 125 once at handoff, and preserves the existing wallet and hoodie', () => {
  const storage = new Map([['playerEconomy', JSON.stringify({
    coins: 20, claimedQuestIds: [questId], ownedItemIds: [hoodieId], selectedMerchId: hoodieId
  })]]);
  const game = makeGame(storage);
  game.track('books-for-class');
  game.place({ x: 646.8, z: -150 });
  game.walkTo({ z: -143.9 });
  game.interact();
  assert.equal(game.saved.questProgress.booksStage, 'delivery');

  const reloaded = makeGame(storage);
  assert.equal(reloaded.mapSystem.questPin.name, 'Mason Hall · Room 1437');
  assert.equal(reloaded.equipped, true);
  reloaded.place({ x: 793, z: 330.8 });
  reloaded.failSaves(true);
  reloaded.walkTo({ x: 770 });
  assert.equal(reloaded.hint(), 'Hand in books');
  assert.equal(reloaded.saved.questProgress.booksStage, 'delivery');
  assert.equal(reloaded.balance, '20 coins');
  reloaded.failSaves(false);
  reloaded.interact();
  assert.equal(reloaded.saved.questProgress.booksStage, 'complete');
  assert.equal(reloaded.balance, '145 coins');
  assert.deepEqual(reloaded.saved.claimedQuestIds, [questId, 'books-for-class']);
  assert.deepEqual(reloaded.saved.ownedItemIds, [hoodieId]);
  assert.equal(reloaded.saved.selectedMerchId, hoodieId);
});

test('biking to the Arb and picking up the photo pays once and preserves the wallet on replay', () => {
  const storage = new Map([['playerEconomy', JSON.stringify({
    coins: 225, claimedQuestIds: [questId, 'books-for-class'],
    questProgress: { trackedId: 'books-for-class', booksStage: 'complete' }
  })]]);
  const finishArb = (game) => {
    game.setMode('cyclist');
    game.rideTo({ x: 1948.2, z: 475 });
    game.rideTo({ z: 450 });
    assert.equal(game.saved.questProgress.arbStage, 'photo');
    game.setMode('person');
    game.place({ x: 1952.6, z: 381 });
    game.walkTo({ z: 372.5 });
    assert.equal(game.hint(), 'Pick up photo');
    game.interact();
  };
  const game = makeGame(storage);
  game.track('walk-into-the-arb');
  finishArb(game);
  assert.equal(game.balance, '400 coins');
  assert.equal(game.saved.questProgress.booksStage, 'complete');
  const replay = makeGame(storage);
  replay.track('walk-into-the-arb', true);
  finishArb(replay);
  assert.equal(replay.balance, '400 coins');
  assert.equal(replay.saved.questProgress.arbStage, 'complete');
  assert.equal(replay.saved.claimedQuestIds.filter((id) => id === 'walk-into-the-arb').length, 1);
});

test('equipping a bike updates the current ride and the Store restores it after reload', () => {
  const storage = new Map([['playerEconomy', JSON.stringify({ coins: 400, ownedItemIds: ['campus-bike'] })]]);
  const game = makeGame(storage);
  game.takeOut('campus-bike');
  assert.deepEqual(game.starts, []);
  game.setMode('cyclist');
  game.actInStore('campus-bike');
  assert.equal(game.saved.selectedBikeId, 'campus-bike');
  assert.equal(game.cyclist.color, 0x237867);

  const reloaded = makeGame(storage);
  assert.match(reloaded.elStoreRides.textContent, /Campus Bike/);
  assert.equal(reloaded.cards.get('campus-bike').takeOut.hidden, false);
  assert.equal(reloaded.cyclist.label, 'Campus Bike');
  reloaded.takeOut('campus-bike');
  assert.deepEqual(reloaded.starts, ['cyclist']);
  assert.equal(reloaded.controllerManager.activeMode, 'cyclist');
  reloaded.actInStore('campus-bike');
  assert.equal(reloaded.cyclist.color, 0x0078e8);
  assert.equal(reloaded.cards.get('campus-bike').takeOut.hidden, true);
  assert.deepEqual(reloaded.saved.ownedItemIds, ['campus-bike']);
  assert.equal(reloaded.balance, '400 coins');
});

test('the equipped car survives reload, waits for a stop, and can be taken out after borrowing another car', () => {
  const storage = new Map([['playerEconomy', JSON.stringify({ coins: 400 })]]);
  const game = makeGame(storage);
  const { entities } = game.controllerManager;
  game.setMode('car');
  entities.car.speed = 5;
  game.actInStore('campus-wagon');
  game.actInStore('campus-wagon');
  assert.equal(game.controllerManager.carLook.kind, 'sports');
  entities.car.speed = 0;
  game.walkTo({});
  assert.equal(game.controllerManager.carLook.kind, 'wagon');
  assert.equal(game.saved.selectedCarId, 'campus-wagon');
  assert.equal(game.balance, '185 coins');
  const reloaded = makeGame(storage);
  assert.equal(reloaded.controllerManager.carLook.kind, 'wagon');
  assert.equal(reloaded.controllerManager.entities.car.label, 'Campus Wagon');
  const borrowed = { kind: 'sedan', hex: 0x333333 };
  const fromBorrowed = makeGame(storage, borrowed);
  assert.deepEqual(fromBorrowed.controllerManager.carLook, borrowed);
  fromBorrowed.takeOut('campus-wagon');
  assert.deepEqual(fromBorrowed.parked, [borrowed]);
  assert.deepEqual(fromBorrowed.starts, ['car']);
  assert.equal(fromBorrowed.controllerManager.carLook.kind, 'wagon');
  fromBorrowed.actInStore('campus-wagon');
  assert.equal(fromBorrowed.controllerManager.carLook.kind, 'sports');
  assert.equal(makeGame(storage).saved.selectedCarId, null);
  assert.equal(fromBorrowed.balance, '185 coins');
});

test('Drive now removes every copy of the equipped car left behind by earlier swaps', () => {
  const wagon = { kind: 'wagon', hex: 0x95534e };
  const borrowed = { kind: 'sedan', hex: 0x333333 };
  const otherWagon = { kind: 'wagon', hex: 0x123456 };
  const storage = new Map([['playerEconomy', JSON.stringify({
    ownedItemIds: ['campus-wagon'], selectedCarId: 'campus-wagon'
  })]]);
  const game = makeGame(storage, borrowed, [{ ...wagon }, otherWagon, { ...wagon }]);
  game.takeOut('campus-wagon');
  assert.deepEqual(game.parked, [otherWagon, borrowed]);
  game.parked.push({ ...wagon });
  game.controllerManager.carLook = borrowed;
  game.takeOut('campus-wagon');
  assert.equal(game.parked.filter((car) => car.hex === wagon.hex).length, 0);
});

test('equipping another personal car at a stop also clears its parked copy', () => {
  const wagon = { kind: 'wagon', hex: 0x95534e };
  const storage = new Map([['playerEconomy', JSON.stringify({ ownedItemIds: ['campus-wagon'] })]]);
  const game = makeGame(storage, undefined, [wagon]);
  game.actInStore('campus-wagon');
  assert.equal(game.controllerManager.carLook.kind, 'wagon');
  assert.deepEqual(game.parked, []);
});

test('parked Store recalls replay without taking ambient cars of the same model and paint', () => {
  const take = sourceBlock(parkedSource, /^  function take\([^\n]*\n[\s\S]*?^  }/m, 'parked car take');
  const replay = sourceBlock(parkedSource, /^  function replay\([^\n]*\n[\s\S]*?^  }/m, 'parked car replay');
  const recall = sourceBlock(parkedSource, /^  function recallStoreCar\([^\n]*\n[\s\S]*?^  }/m, 'Store car recall');
  function garage() {
    const ambient = { kind: 'wagon', hex: 0x95534e, home: [10, 20], collider: {} };
    const set = { kind: 'wagon', cars: [ambient], left: [], capacity: 10 };
    const context = {
      sets: [set], colliders: [ambient.collider], history: [], lastX: 0,
      specOf: () => ({}), record: (drop) => ({ ...drop, home: [drop.x, drop.z], collider: {} }),
      rolling: new Set(), goneAt: new Set(), spotKey: (...coords) => coords.join(','),
      streamed: false, nearest: () => ambient, groundHeight: () => 0, kindNow: (kind) => kind,
      onColliders() {}
    };
    const hooks = runInNewContext(`${take}\n${replay}\n${recall}\n({ take, replay, recall: recallStoreCar })`, context);
    return { ...hooks, ...context, ambient, set };
  }
  const original = garage();
  const wagon = { kind: 'wagon', hex: 0x95534e, x: 10, z: 20 };
  original.take(null, wagon);
  original.take(null, { ...wagon, x: 30 });
  original.recall(wagon);
  assert.deepEqual(original.set.cars, [original.ambient]);
  assert.deepEqual(original.colliders, [original.ambient.collider]);
  const reloaded = garage();
  assert.equal(reloaded.replay(JSON.parse(JSON.stringify(original.history))).length, 0);
  assert.deepEqual(reloaded.set.cars, [reloaded.ambient]);
  assert.deepEqual(reloaded.colliders, [reloaded.ambient.collider]);
});

test('Kinesiology acceptance and completion survive reload and an explicit replay pays zero', () => {
  const game = makeGame();
  game.track(questId);
  const walking = makeGame(game.storage);
  assert.equal(walking.status(), 'active');
  assert.equal(walking.mapSystem.questPin.name, 'School of Kinesiology · Main Entrance');
  walking.finishWalk();
  const complete = makeGame(game.storage);
  assert.equal(complete.status(), 'complete');
  assert.equal(complete.balance, '100 coins');
  complete.track(questId, true);
  assert.equal(makeGame(game.storage).status(), 'active');
  complete.finishWalk();
  assert.equal(makeGame(game.storage).status(), 'complete');
  assert.equal(complete.balance, '100 coins');
});

test('a legacy Kinesiology reward restores completion and a failed acceptance can be retried', () => {
  const legacy = makeGame(new Map([['playerEconomy', JSON.stringify({ coins: 100, claimedQuestIds: [questId] })]]));
  assert.equal(legacy.status(), 'complete');
  const fresh = makeGame();
  fresh.failSaves(true);
  assert.equal(fresh.track(questId), false);
  assert.equal(fresh.status(), 'available');
  assert.equal(fresh.saved, null);
  fresh.failSaves(false);
  assert.equal(fresh.track(questId), true);
  assert.equal(makeGame(fresh.storage).status(), 'active');
});

test('the player-one minimap keeps Block M through active objectives and completion', () => {
  const hub = { x: blockM.x, z: blockM.z, name: 'The Diag · Block M' };
  const objective = { x: 808, z: 260 };
  const areas = [{ x: 820, z: 250, radius: 35 }, { x: 830, z: 255, radius: 35 }];
  const draw = sourceBlock(cityMap, /^    if \(r === this && this\.quest[^\n]*\n[\s\S]*?^    }/m, 'minimap quest overlay');
  function pins(questPin, questAreas = [], playerOne = true) {
    const calls = [];
    runInNewContext(`(function () { ${draw} }).call(map)`, {
      map: { questHub: hub, questPin, questAreas },
      get r() { return playerOne ? this.map : {}; },
      ctx: {}, w: 220, h: 150, scale: 1,
      toX: (x) => x - blockM.x, toY: (z) => z - blockM.z,
      drawQuestPin: (_ctx, x, z) => calls.push([x, z]), drawQuestRadius() {}
    });
    return calls;
  }
  assert.deepEqual(pins(hub), [[0, 0]]);
  assert.deepEqual(pins(null), [[0, 0]]);
  assert.deepEqual(pins(objective), [[0, 0], [808 - blockM.x, 260 - blockM.z]]);
  assert.equal(pins(areas[0], areas).length, 3);
  assert.deepEqual(pins(hub, [], false), []);
});
