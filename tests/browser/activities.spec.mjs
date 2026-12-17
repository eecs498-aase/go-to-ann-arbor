import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Reuse the production busy predicates, save hooks and tracker wiring verbatim.
const main = readFileSync('Web/js/main.js', 'utf8');
const start = main.indexOf('const questSystem = createQuests(');
const end = main.indexOf('mapSystem.onHuntActive = diagHunt.active;', start);
if (start < 0 || end < 0) throw Error('Update the activity wiring boundaries for main.js');
const wiring = main.slice(start, end)
  .replace('createDiagHunt({', 'createDiagHunt({ clock, random,')
  .replace('createTimeTrial({', 'createTimeTrial({ clock,');
const padStart = main.indexOf('onQuestPad:');
const padEnd = main.indexOf('onToggleMap:', padStart);
if (padStart < 0 || padEnd < 0) throw Error('Update the controller callback boundaries for main.js');
const body = readFileSync('tests/browser/world.mjs', 'utf8')
  .replace('// ACTIVITY_WIRING', () => wiring)
  .replace('// PAD_CALLBACKS', () => main.slice(padStart, padEnd));

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/js/main.js', route => route.fulfill({ contentType: 'text/javascript', body }));
  await page.goto('/');
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => Boolean(window.world))).toBe(true);
});
test.afterEach(async ({ page }) => expect((await page.pageErrors()).map(e => e.message)).toEqual([]));

async function beginHunt(page) {
  await page.evaluate(() => world.move(world.huntStart));
  await page.keyboard.press('u');
  await expect(page.locator('#hunt-dialog')).toBeVisible();
  await page.keyboard.press('Enter');
  await page.evaluate(() => world.tick());
  await expect(page.locator('#hunt-count')).toHaveText('0 / 5 found');
}

test('hunt pickups, hint, best time, retry, timeout and reload', async ({ page }) => {
  await beginHunt(page);
  await page.keyboard.press('j');
  await page.evaluate(() => world.tick());
  await expect(page.locator('#hunt-clue')).not.toHaveText('');
  for (let i = 0; i < 5; i++) {
    await page.evaluate(i => { world.move(world.items[i]); world.tick(1000); }, i);
    await page.keyboard.press('u');
  }
  await expect(page.locator('#hunt-title')).toHaveText('FOUND ALL FIVE');
  const best = await page.evaluate(() => world.diagHunt.snapshot().best);
  expect(best).toBeGreaterThan(0);
  await page.locator('#hunt-primary').click();
  await page.evaluate(() => world.tick(210000));
  await expect(page.locator('#hunt-title')).toHaveText('Time’s up');
  await page.reload();
  expect(await page.evaluate(() => world.diagHunt.snapshot().best)).toBe(best);
});

test('both vehicle categories finish, save separately and survive reload', async ({ page }) => {
  for (const mode of ['car', 'cyclist']) {
    await page.evaluate(mode => world.move(world.start, mode), mode);
    await page.keyboard.press('o');
    await page.evaluate(() => world.tick(0));
    await expect(page.locator('#trial-countdown')).toHaveText('3');
    await page.evaluate(() => world.driveCourse());
    await expect(page.locator('#trial-results')).toBeVisible();
    await page.locator('#trial-done').click();
  }
  await page.reload();
  const times = await page.evaluate(() => world.timeTrial.snapshot().times);
  expect(times.car).toBeGreaterThan(0);
  expect(times.cyclist).toBeGreaterThan(times.car);
});

test('pursuit closes dialogue, allows hunt and preserves tracked progress', async ({ page }) => {
  await page.evaluate(() => world.move(world.quests[0].giver));
  await page.keyboard.press('u');
  await expect(page.locator('#quest-dialogue')).toBeVisible();
  await page.evaluate(() => { world.trafficSystem.policePursuitActive = true; world.tick(); });
  await expect(page.locator('#quest-dialogue')).toBeHidden();
  await page.evaluate(() => { world.trafficSystem.policePursuitActive = false; });
  await page.keyboard.press('u');
  await page.keyboard.press('Enter');
  await page.evaluate(() => { world.trafficSystem.policePursuitActive = true; });
  await beginHunt(page);
  await page.evaluate(() => world.move(world.start, 'car'));
  await page.keyboard.press('o');
  expect(await page.evaluate(() => world.timeTrial.active())).toBe(false);
  await page.evaluate(() => world.tick());
  expect(await page.evaluate(() => world.diagHunt.active())).toBe(false);
  await page.reload();
  expect(await page.evaluate(() => world.map.route)).toBe('diag-welcome');
  await page.evaluate(() => world.move(world.quests[0].steps[0]));
  await page.keyboard.press('u');
  await page.evaluate(() => world.move(world.quests[0].giver));
  await page.keyboard.press('u');
  await page.keyboard.press('Enter');
  await page.reload();
  await expect(page.locator('#quest-journal-completed')).toContainText('Campus postcard');
});

test('trial excludes hunt and quest input, reset discards the run', async ({ page }) => {
  await page.evaluate(() => world.move(world.start, 'cyclist'));
  await page.keyboard.press('o');
  expect(await page.evaluate(() => world.timeTrial.active())).toBe(true);
  for (const target of ['hunt-dialog', 'quest-dialogue']) {
    await page.evaluate(id => world.move(id === 'hunt-dialog' ? world.huntStart : world.quests[0].giver), target);
    await page.keyboard.press('u');
    await expect(page.locator('#' + target)).toBeHidden();
  }
  await page.evaluate(() => {
    world.move(world.start, 'cyclist');
    world.controller.placementRevision = 1;
    world.tick();
  });
  expect(await page.evaluate(() => world.timeTrial.active())).toBe(false);
  expect(await page.evaluate(() => world.timeTrial.snapshot().times)).toEqual({});
});

test('unreadable and obsolete storage recover to fresh activities', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('lamp.save.go-to-ann-arbor.quests', '{');
    localStorage.setItem('lamp.save.go-to-ann-arbor.diag-hunt', '{"revision":-1,"best":5}');
    localStorage.setItem('lamp.save.go-to-ann-arbor.time-trial', '{"version":-1,"times":{"car":5}}');
  });
  await page.reload();
  expect(await page.evaluate(() => world.questSystem.snapshot())).toEqual({});
  expect(await page.evaluate(() => world.diagHunt.snapshot().best)).toBeNull();
  expect(await page.evaluate(() => world.timeTrial.snapshot().times)).toEqual({});
});

test.describe('touch layout', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 }, reducedMotion: 'reduce' });
  test('tap Talk, accept the quest and inspect the M', async ({ page }, info) => {
    const action = page.locator('[data-touch-tap="quest"]');
    await page.evaluate(() => { world.move(world.quests[0].giver); world.tick(); });
    await expect(action).toHaveAccessibleName('Talk to Maya');
    await action.tap();
    const dialogue = page.locator('#quest-dialogue');
    await expect(dialogue).toBeInViewport({ ratio: 1 });
    await info.attach('touch-dialogue', { body: await page.screenshot(), contentType: 'image/png' });
    await dialogue.getByRole('button', { name: 'I’ll help' }).tap();
    await page.evaluate(() => { world.move(world.quests[0].steps[0]); world.tick(); });
    await action.tap();
    expect(await page.evaluate(() => world.questSystem.entries()[0].phase)).toBe('turn-in');
  });
});

test('repeated hunt cancellation releases controls and does not duplicate UI', async ({ page }) => {
  await page.evaluate(() => world.move(world.huntStart));
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('u');
    await page.keyboard.press('Enter');
    await page.evaluate(() => world.tick());
    await expect(page.locator('#hunt-tray > *')).toHaveCount(5);
    await page.keyboard.press('Escape');
    await page.evaluate(() => world.tick());
    await expect(page.locator('#hunt-hud')).toBeHidden();
  }
  expect(await page.evaluate(() => world.diagHunt.snapshot().best)).toBeNull();
});

test('map prioritizes activity pins and blocks teleport only during timed runs', async ({ page }) => {
  const events = await page.evaluate(async () => {
    const { CityMapSystem } = await import('/js/city-map.js');
    const events = [];
    // Exercise the production hit tests without creating the tile renderer.
    const map = Object.assign(Object.create(CityMapSystem.prototype), {
      viewZoom: 2, questMarkers: world.map.questMarkers,
      onHuntActive: world.diagHunt.active, onTrialState: world.timeTrial.mapState,
      onTeleport: () => events.push('teleport'), onQuestSelect: id => events.push(id),
      onTrialSelect: () => events.push('trial'), focusHunt: () => events.push('hunt'),
      renderFullMap() {},
    });
    function click({ x, z }) {
      map.viewCenterX = x - 25;
      map.viewCenterZ = z + 35;
      map.teleportAt(450, 230, 800, 600);
    }
    const street = { x: 100, z: 100 };
    click(world.quests[0].giver);
    click(world.huntStart);
    click(world.start);
    click(street);
    world.move(world.huntStart);
    world.diagHunt.interact();
    world.diagHunt.pad({ go: true });
    events.push(world.diagHunt.active());
    click(street);
    world.diagHunt.pad({ back: true });
    world.move(world.start, 'car');
    events.push(world.timeTrial.begin());
    click(street);
    world.timeTrial.pad({ back: true });
    click(street);
    return events;
  });
  expect(events).toEqual(['diag-welcome', 'hunt', 'trial', 'teleport', true, true, 'teleport']);
});

test('primary pad owns dialogue while the second pad can still walk', async ({ page }) => {
  await page.evaluate(() => {
    world.move(world.quests[0].giver);
    world.primary = world.makePad(true);
    world.second = world.makePad(false);
    world.second.frame('LEFT', 1);
  });
  const dialogue = page.locator('#quest-dialogue');
  await expect(dialogue).toBeHidden();
  await page.evaluate(() => world.primary.frame('LEFT'));
  await expect(dialogue).toBeVisible();
  await page.evaluate(() => {
    world.primary.frame('LEFT', 1);
    world.second.frame('A', 1);
  });
  await expect(dialogue).toBeVisible();
  expect(await page.evaluate(() => [world.primary.movement.forward, world.second.movement.forward])).toEqual([0, 1]);
  await page.evaluate(() => {
    world.primary.frame();
    world.primary.frame('DOWN');
  });
  await expect(dialogue.getByRole('button', { name: 'See you later' })).toBeFocused();
  await page.evaluate(() => world.primary.frame('A'));
  await expect(dialogue).toBeHidden();
  expect(await page.evaluate(() => world.questSystem.snapshot())).toEqual({});
});

test('an occluded quest marker reappears when the obstruction clears', async ({ page }) => {
  const marker = page.locator('#quest-world-markers [data-name="Maya"]');
  await page.evaluate(() => {
    const { x, z } = world.quests[0].giver;
    world.move({ x, z });
    world.camera.position.set(x, 2.15, z + 6);
    world.tick();
  });
  await expect(marker).toBeVisible();
  await page.evaluate(() => {
    world.controller.solidAt = (x, y, z) => z > world.quests[0].giver.z + 2;
    world.tick();
  });
  await expect(marker).toBeHidden();
  await page.evaluate(() => { world.controller.solidAt = () => false; world.tick(); });
  await expect(marker).toBeVisible();
});

test('drag pans without teleport and wheel zoom keeps the cursor anchored', async ({ page }) => {
  const initial = await page.evaluate(async () => {
    const { CityMapSystem } = await import('/js/city-map.js');
    const map = new CityMapSystem({ controllerManager: world.controller, onTeleport: () => map.teleports++ });
    world.cityMap = map;
    map.teleports = 0;
    map.queueFullMap = () => {};
    map.renderFullMap = () => {};
    map.isFullMapOpen = true;
    map.modal.classList.remove('hidden');
    return map.viewZoom;
  });
  const box = await page.locator('#fullmap-canvas').boundingBox();
  const x = Math.floor(box.x + box.width / 2), y = Math.floor(box.y + box.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y + 25, { steps: 5 });
  await page.mouse.up();
  const position = () => page.evaluate(({ x, y }) => {
    const map = world.cityMap;
    const r = map.fullCanvas.getBoundingClientRect();
    return map.screenToWorld(x - r.left, y - r.top, r.width, r.height);
  }, { x: x + 50, y: y + 25 });
  const center = await page.evaluate(() => [world.cityMap.viewCenterX, world.cityMap.viewCenterZ]);
  expect(center[0]).toBeCloseTo(-50 / initial);
  expect(center[1]).toBeCloseTo(-25 / initial);
  const before = await position();
  await page.mouse.wheel(0, -100);
  await expect.poll(() => page.evaluate(() => world.cityMap.viewZoom)).toBeGreaterThan(initial);
  const after = await position();
  expect(after.x).toBeCloseTo(before.x);
  expect(after.z).toBeCloseTo(before.z);
  expect(await page.evaluate(() => world.cityMap.teleports)).toBe(0);
});

for (const activity of ['fishing', 'golf']) {
  test(activity + ' prevents timed starts and releases controls on exit', async ({ page }) => {
    await page.evaluate(name => {
      world[name].active = true;
      world.move(world.huntStart);
    }, activity);
    await page.keyboard.press('u');
    await expect(page.locator('#hunt-dialog')).toBeHidden();
    await page.evaluate(() => world.move(world.start, 'car'));
    await page.keyboard.press('o');
    expect(await page.evaluate(() => world.timeTrial.active())).toBe(false);
    await page.evaluate(name => { world[name].active = false; }, activity);
    await page.keyboard.press('o');
    expect(await page.evaluate(() => world.timeTrial.active())).toBe(true);
    await page.keyboard.press('Escape');
    await beginHunt(page);
  });
}
