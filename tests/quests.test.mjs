import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QuestPlay } from '../Web/js/quests.js';

const start = { x: 839.5, y: 10, z: 300.5 };
const outside = { x: 808, y: 10, z: 235 };
const inside = { x: 808, y: 10, z: 224 };

function makeQuest(claimReward = () => 100, options = {}) {
  const person = { position: { ...start }, grounded: true, speed: 1 };
  const cyclist = { position: { ...start }, speed: 3 };
  const controller = {
    activeMode: 'person',
    entities: { person, cyclist },
    getGroundHeight: () => 10
  };
  const notices = [];
  const displays = [];
  const cleanup = [];
  const marker = {
    position: { set(x, y, z) { this.value = [x, y, z]; } },
    removeFromParent() { cleanup.push('marker'); },
    geometry: { dispose() { cleanup.push('geometry'); } },
    material: { dispose() { cleanup.push('material'); } }
  };
  let activityActive = false;
  let lastView;
  const quest = new QuestPlay({
    controller, start, marker,
    markerHeight: () => 14.2,
    activityActive: () => activityActive,
    onChange: (pin, active, view) => {
      lastView = view;
      displays.push({ pin, active, ...(view?.trackedId === 'books-for-class' ? { view } : {}) });
    },
    notice: (...args) => notices.push(args),
    claimReward,
    ...options
  });
  return {
    quest, person, cyclist, controller, marker, displays, notices, cleanup,
    get view() { return lastView; },
    setActivity(value) { activityActive = value; },
    move(position, mapOpen = false) {
      const wasOutside = quest.beforeMovement(mapOpen);
      Object.assign(controller.activeMode === 'cyclist' ? cyclist.position : person.position, position);
      quest.afterMovement(wasOutside);
    }
  };
}

test('the journal opens within 10 meters on foot and selecting Diag publishes the destination', () => {
  const game = makeQuest();
  const { quest, person, controller, displays, marker } = game;
  assert.equal(displays[0].pin.name, 'The Diag · Block M');
  assert.equal(displays[0].active, false);
  assert.deepEqual(marker.position.value, [839.5, 14.2, 300.5]);

  person.position.x = start.x + 10.01;
  assert.equal(quest.canOpenJournal(), false);
  person.position.x = start.x + 10;
  controller.activeMode = 'car';
  assert.equal(quest.canOpenJournal(), false);
  controller.activeMode = 'person';
  game.setActivity(true);
  assert.equal(quest.canOpenJournal(), false);
  game.setActivity(false);
  assert.equal(quest.canOpenJournal(), true);
  assert.equal(quest.track('diag-to-kinesiology'), true);
  assert.equal(displays.at(-1).active, true);
  assert.equal(displays.at(-1).pin.name, 'School of Kinesiology · Main Entrance');
  assert.deepEqual(marker.position.value, [808, 14.2, 222.6]);
});

test('only an on-foot ground-level crossing claims a reward', () => {
  const claims = [];
  const game = makeQuest((...args) => { claims.push(args); return 100; });
  game.quest.track('diag-to-kinesiology');

  Object.assign(game.person.position, outside);
  game.controller.activeMode = 'car';
  game.move(inside);
  game.controller.activeMode = 'person';
  game.move(inside); // Vehicle exit inside the area.

  Object.assign(game.person.position, outside);
  Object.assign(game.person.position, inside); // Teleport before movement.
  game.move(inside);

  Object.assign(game.person.position, outside);
  game.move(inside, true); // Full map open.
  Object.assign(game.person.position, { ...outside, y: 15 });
  game.move({ ...inside, y: 15 });
  assert.deepEqual(claims, []);

  Object.assign(game.person.position, outside);
  game.move(inside);
  assert.deepEqual(claims, [['diag-to-kinesiology', 100, {
    trackedId: 'diag-to-kinesiology', diagStage: 'complete', booksStage: 'available', arbStage: 'available'
  }]]);
  assert.deepEqual(game.displays.at(-1), { pin: null, active: false });
  assert.equal(game.marker.visible, false);
  assert.deepEqual(game.notices.at(-1), ['Quest Complete · School of Kinesiology · +100 coins', 3, 'quest']);
});

test('a failed save leaves the objective active and an earlier claim completes without another payout', () => {
  const outcomes = [null, 0];
  const game = makeQuest(() => outcomes.shift());
  game.quest.track('diag-to-kinesiology');
  Object.assign(game.person.position, outside);
  game.move(inside);
  assert.equal(game.displays.at(-1).active, true);
  assert.match(game.notices.at(-1)[0], /Could not save reward/);

  game.move(outside);
  game.move(inside);
  assert.deepEqual(game.displays.at(-1), { pin: null, active: false });
  assert.deepEqual(game.notices.at(-1), ['Quest Complete · School of Kinesiology', 3, 'quest']);
  game.move(outside);
  game.move(inside);
  assert.equal(game.notices.length, 2);
});

test('quest teardown releases its marker and render resources', () => {
  const { quest, cleanup } = makeQuest();
  quest.dispose();
  assert.deepEqual(cleanup, ['marker', 'geometry', 'material']);
});

test('Books tracks pickup and handoff and preserves progress when switching and reloading', () => {
  const commits = [];
  const game = makeQuest((id, reward, progress) => {
    commits.push({ id, reward, progress });
    return reward;
  }, { saveProgress: (progress) => { commits.push({ progress }); return true; } });
  const { quest, person, displays } = game;
  assert.equal(quest.track('books-for-class'), true);
  assert.equal(displays.at(-1).pin.name, 'North Quad · Course books');
  assert.equal(quest.interact(), false);
  Object.assign(person.position, { x: 646.8, y: 10, z: -150 });
  game.move({ z: -143.9 });
  assert.equal(quest.interactionHint(), 'Pick up books');
  assert.equal(quest.interact(), true);
  assert.equal(displays.at(-1).pin.name, 'Mason Hall · Room 1437');
  quest.track('diag-to-kinesiology');
  quest.track('books-for-class');
  const saved = commits.at(-1).progress;
  const restored = makeQuest((id, reward, progress) => {
    commits.push({ id, reward, progress });
    return reward;
  }, { progress: saved });
  assert.equal(restored.displays.at(-1).pin.name, 'Mason Hall · Room 1437');
  Object.assign(restored.person.position, { x: 793, y: 10, z: 330.8 });
  restored.move({ x: 770 });
  assert.equal(restored.quest.interactionHint(), '');
  assert.deepEqual(commits.at(-1), {
    id: 'books-for-class', reward: 125,
    progress: { trackedId: 'books-for-class', diagStage: 'active', booksStage: 'complete', arbStage: 'available' }
  });
  assert.equal(restored.displays.at(-1).pin, null);
});

test('Books requires an on-foot approach, clears it on teleport, and keeps progress retryable', () => {
  let writable = true;
  const game = makeQuest(undefined, { saveProgress: () => writable });
  game.quest.track('books-for-class');
  Object.assign(game.person.position, { x: 646.8, y: 10, z: -143.9 });
  game.move({ z: -143.9 });
  assert.equal(game.quest.interactionHint(), '');
  game.controller.activeMode = 'car';
  game.move({ z: -150 });
  game.move({ z: -143.9 });
  assert.equal(game.quest.interact(), false);
  game.controller.activeMode = 'person';
  game.move({ z: -150 });
  game.move({ z: -143.9 });
  game.controller.teleportRevision = 1;
  assert.equal(game.quest.interact(), false);
  game.move({ z: -150 });
  game.move({ z: -143.9 });
  writable = false;
  assert.equal(game.quest.interact(), true);
  assert.equal(game.displays.at(-1).pin.name, 'North Quad · Course books');
  writable = true;
  assert.equal(game.quest.interact(), true);
  assert.equal(game.displays.at(-1).pin.name, 'Mason Hall · Room 1437');
});

test('Arb accepts a moving bike across either approach radius and places the photo by that route', () => {
  const routes = [
    { outside: { x: 1948.2, z: 475 }, inside: { x: 1948.2, z: 450 }, approach: 'geddes', photo: { x: 1952.6, z: 372.5 } },
    { outside: { x: 1730, z: -103 }, inside: { x: 1750, z: -103 }, approach: 'washington-heights', photo: { x: 1806.8, z: -120 } }
  ];
  for (const { outside, inside, approach, photo } of routes) {
    const writes = [];
    const game = makeQuest(undefined, { saveProgress: (progress) => { writes.push(progress); return true; } });
    assert.equal(game.quest.track('walk-into-the-arb'), true);
    assert.match(game.view.objective, /Bike.*Geddes.*Washington Heights/);
    assert.equal(game.view.areas.length, 2);

    Object.assign(game.person.position, outside);
    game.move(inside);
    assert.equal(writes.length, 1, 'walking in does not count');
    game.controller.activeMode = 'cyclist';
    Object.assign(game.cyclist.position, inside);
    game.move({ x: inside.x + 1 });
    assert.equal(writes.length, 1, 'teleporting into the area does not count');
    game.move(outside);
    game.move(inside);
    assert.equal(writes.at(-1).arbStage, 'photo');
    assert.equal(writes.at(-1).arbApproach, approach);
    assert.deepEqual({ x: game.view.arbPhoto.x, z: game.view.arbPhoto.z }, photo);
    assert.match(game.view.objective, /Dismount.*photo/);
  }
});

test('Arb restores the photo after reload and pays 175 only for an on-foot pickup', () => {
  const claims = [];
  const game = makeQuest((id, reward, progress) => {
    claims.push({ id, reward, progress });
    return reward;
  }, { progress: { trackedId: 'walk-into-the-arb', arbStage: 'photo', arbApproach: 'washington-heights' } });
  assert.equal(game.view.arbPhoto.x, 1806.8);
  game.controller.activeMode = 'cyclist';
  Object.assign(game.cyclist.position, { x: 1806.8, z: -120 });
  assert.equal(game.quest.interact(), false);
  game.controller.activeMode = 'person';
  Object.assign(game.person.position, { x: 1806.8, z: -126 });
  game.move({ z: -120 });
  assert.equal(game.quest.interactionHint(), 'Pick up photo');
  assert.equal(game.quest.interact(), true);
  assert.equal(game.quest.interact(), false);
  assert.equal(claims.length, 1);
  assert.equal(claims[0].id, 'walk-into-the-arb');
  assert.equal(claims[0].reward, 175);
  assert.equal(claims[0].progress.arbStage, 'complete');
  assert.equal(game.view.arbPhoto, null);
});

test('the Block M opens the quest journal regardless of which quest is tracked', () => {
  const game = makeQuest();
  assert.equal(game.quest.canOpenJournal(), true);
  game.quest.track('books-for-class');
  assert.equal(game.quest.canOpenJournal(), true);
  game.quest.track('diag-to-kinesiology');
  assert.equal(game.quest.status, 'active');
  assert.equal(game.quest.canOpenJournal(), true);
  game.person.position.x += 10.01;
  assert.equal(game.quest.canOpenJournal(), false);
});

test('walking into a Diag-side Mason Hall approach delivers the books automatically', () => {
  const claims = [];
  const game = makeQuest((...args) => { claims.push(args); return 125; }, {
    progress: { trackedId: 'books-for-class', booksStage: 'delivery' }
  });
  game.controller.activeMode = 'car';
  Object.assign(game.person.position, { x: 790, z: 285 });
  game.move({ x: 776 });
  game.controller.activeMode = 'person';
  Object.assign(game.person.position, { x: 775, z: 285 });
  game.move({ x: 774 });
  assert.deepEqual(claims, []);
  Object.assign(game.person.position, { x: 790, z: 285 });
  game.move({ x: 776 });
  assert.deepEqual(claims.map(([id, reward]) => [id, reward]), [['books-for-class', 125]]);
  assert.equal(game.displays.at(-1).pin, null);
  assert.match(game.notices.at(-1)[0], /Quest Complete.*\+125 coins/);
});

test('Kinesiology accepts grounded arrivals outside the east, north, and west faces', () => {
  const routes = [
    [{ x: 832, z: 180 }, { x: 824 }],
    [{ x: 780, z: 128 }, { z: 136 }],
    [{ x: 728, z: 164 }, { x: 736 }]
  ];
  for (const [outside, entry] of routes) {
    const game = makeQuest();
    game.quest.track('diag-to-kinesiology');
    Object.assign(game.person.position, outside);
    game.move(entry);
    assert.equal(game.quest.status, 'complete');
    assert.match(game.notices.at(-1)[0], /Quest Complete.*\+100 coins/);
  }
});

test('a rider already within an Arb approach can unlock the photo by riding inside it', () => {
  const game = makeQuest(undefined, { progress: { trackedId: 'walk-into-the-arb', arbStage: 'ride' } });
  game.controller.activeMode = 'cyclist';
  Object.assign(game.cyclist.position, { x: 1948.2, z: 446 });
  game.move({ z: 446 }); // Landing or mounting a stationary bike is insufficient.
  assert.equal(game.view.arbPhoto, null);
  for (let z = 445; z >= 438; z--) game.move({ z });
  assert.ok(game.view.arbPhoto);
});

test('an airborne bike cannot qualify by crossing, landing inside, or flying within an Arb approach', () => {
  const game = makeQuest();
  game.quest.track('walk-into-the-arb');
  game.controller.activeMode = 'cyclist';
  Object.assign(game.cyclist.position, { x: 1948.2, z: 475 });
  game.cyclist.airborne = true;
  game.move({ z: 450 });
  assert.equal(game.quest.arbStage, 'ride');
  game.move({ z: 438 });
  assert.equal(game.quest.arbStage, 'ride');
  const beforeLanding = game.quest.beforeMovement(false);
  game.cyclist.airborne = false;
  game.cyclist.position.z = 430;
  game.quest.afterMovement(beforeLanding);
  assert.equal(game.quest.arbStage, 'ride');
  game.move({ z: 426 });
  assert.equal(game.quest.arbStage, 'ride');
  game.move({ z: 423 });
  assert.equal(game.quest.arbStage, 'photo');
});

test('an on-foot player already near the unlocked photo can pick it up without a boundary crossing', () => {
  const claims = [];
  const game = makeQuest((...args) => { claims.push(args); return 175; }, {
    progress: { trackedId: 'walk-into-the-arb', arbStage: 'photo', arbApproach: 'geddes' }
  });
  Object.assign(game.person.position, { x: 1958, z: 372.5 });
  game.person.speed = 0;
  assert.equal(game.quest.interactionHint(), 'Pick up photo');
  assert.equal(game.quest.interact(), true);
  assert.equal(claims.length, 1);
});
