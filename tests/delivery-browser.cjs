// Optional integration suite. Requires Playwright and a local Chrome installation; see docs/delivery-testing.md.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

(async () => {
  const output = mkdtempSync(join(tmpdir(), 'aa-delivery-test-'));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
  const checks = [], errors = [], networkFailures = [], consoleErrors = [];
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => { errors.push(e.message); console.error('PAGE ERROR', e.message); });
    page.on('requestfailed', r => { networkFailures.push({ url: r.url(), error: r.failure()?.errorText }); console.error('REQUEST FAILED', r.url(), r.failure()?.errorText); });
    page.on('console', m => {
      if (m.type() === 'error') { consoleErrors.push(m.text()); console.error('CONSOLE ERROR', m.text().slice(0, 350)); }
      if (/\[frame\] skipped a frame that failed|\[init\] the city couldn't be built/.test(m.text())) { errors.push(m.text()); console.error('GAME ERROR', m.text().slice(0, 350)); }
    });
    await page.route('**/js/main.js', async route => {
      const response = await route.fetch();
      const anchor = 'delivery = createDeliveryUI({ scene, cm: controllerManager, map: mapSystem, groundHeight });';
      const original = await response.text();
      assert.ok(original.includes(anchor), 'Test harness anchor must match main.js');
      const body = original.replace(anchor, anchor + ' window.__missionTest = { cm: controllerManager, delivery, map: mapSystem, scene, cameraSystem, teleportTo, travelBy, resetGame, groundHeight, selectMode, getInOrOut };');
      await route.fulfill({ response, body });
    });
    const base = process.env.DELIVERY_TEST_URL || 'http://127.0.0.1:8000/?tier=slow';
    const loaded = async () => {
      await page.waitForFunction(() => document.getElementById('loading-overlay')?.classList.contains('hidden') || document.getElementById('loading-status')?.textContent.includes("couldn't load"), null, { timeout: 180000 });
      assert.ok(!await page.locator('#loading-status').textContent().then(t => t.includes("couldn't load")), 'City startup failed; inspect network/console diagnostics');
      await page.waitForTimeout(1000);
    };
    await page.goto(base); await loaded();
    const action = page.locator('[data-delivery="action"]');
    const result = page.locator('.delivery-result');
    const objective = page.locator('.delivery-objective');
    const check = async (name, fn) => { await fn(); checks.push(name); console.log('PASS', name); };
    const place = async (x = 1050, z = 506, mode = 'car') => {
      await page.evaluate(({ x, z, mode }) => {
        const t = window.__missionTest; t.map.toggleFullMap(false); t.cm.setMode(mode);
        t.cm.teleportActiveTo(x, z, Math.PI); t.cm.resetInput();
        if (mode === 'car') t.cm.stopCar(t.cm.entities.car);
        t.delivery.update();
      }, { x, z, mode });
      await page.waitForTimeout(500);
    };
    const fresh = async (mode = 'car') => {
      await page.evaluate(() => window.__missionTest.delivery.reset()); await place(1050, 506, mode);
    };
    const active = async () => { await fresh(); await action.click(); assert.match(await objective.textContent(), /Deliver to/); };
    await check('pickup is reachable on foot, by car, and by bicycle', async () => {
      for (const mode of ['person', 'car', 'cyclist']) { await fresh(mode); assert.equal(await action.isEnabled(), true, mode); }
    });
    await check('keyboard pickup, repeat suppression, explicit completion, and result dismissal', async () => {
      await fresh(); await page.keyboard.press('p');
      assert.match(await objective.textContent(), /Deliver to Downtown Library/);
      await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', repeat: true })));
      await place(195, 190); assert.equal(await result.textContent(), '');
      await page.keyboard.press('p'); assert.match(await result.textContent(), /Delivered to Downtown Library/);
      await page.screenshot({ path: join(output, 'completed.png') });
      await page.keyboard.press('p'); assert.match(await action.textContent(), /Start delivery/);
    });
    await check('reverse, sideways slide, airborne, and wrong-floor actions are rejected', async () => {
      await active(); await place(195, 190);
      for (const patch of [{ speed: -10 }, { speed: 0, vx: 8 }, { speed: 0, vz: 8 }, { airborne: true }]) {
        const text = await page.evaluate(patch => {
          const t = window.__missionTest, e = t.cm.getActiveEntity(), before = {};
          for (const key of Object.keys(patch)) { before[key] = e[key]; e[key] = patch[key]; }
          document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
          const text = document.querySelector('.delivery-result').textContent;
          Object.assign(e, before); return text;
        }, patch);
        assert.equal(text, '');
      }
      const text = await page.evaluate(() => {
        const t = window.__missionTest, e = t.cm.getActiveEntity(), y = e.position.y; e.position.y += 6;
        document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
        const text = document.querySelector('.delivery-result').textContent; e.position.y = y; return text;
      }); assert.equal(text, '');
    });
    await check('blocked activity rejects direct button and keyboard actions', async () => {
      await fresh();
      const text = await page.evaluate(() => {
        const t = window.__missionTest; t.cm.entities.person.golf = {};
        document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
        const text = document.querySelector('.delivery-objective').textContent;
        t.cm.entities.person.golf = null; return text;
      }); assert.match(text, /Pick up/);
      await page.waitForTimeout(100);
      await page.locator('#btn-reset').click(); await page.keyboard.press('p');
      assert.match(await objective.textContent(), /Pick up/);
      await page.keyboard.press('Escape');
    });
    await check('typing and modifier shortcuts do not start a mission', async () => {
      await fresh();
      await page.evaluate(() => { const el = document.createElement('input'); el.id = 'delivery-test-input'; document.body.appendChild(el); el.style.cssText = 'position:fixed;top:450px;z-index:200'; el.focus(); });
      await page.keyboard.press('p'); assert.match(await objective.textContent(), /Pick up/);
      await page.evaluate(() => document.getElementById('delivery-test-input').remove());
      await page.keyboard.press('Control+p'); assert.match(await objective.textContent(), /Pick up/);
    });
    await check('map browsing advances timer; clearing GPS keeps the delivery objective', async () => {
      await active(); await page.waitForTimeout(1200);
      const before = await page.locator('.delivery-progress').textContent();
      await page.locator('[data-delivery="find"]').click(); await page.waitForTimeout(1500);
      assert.equal(await page.locator('#delivery-panel').isVisible(), false);
      assert.equal(await page.evaluate(() => window.__missionTest.map.deliveryObjective.id), 'downtown-library');
      await page.screenshot({ path: join(output, 'map.png') });
      await page.evaluate(() => { const t = window.__missionTest; t.map.waypoint = null; t.map.toggleFullMap(false); });
      await page.waitForTimeout(100); assert.notEqual(await page.locator('.delivery-progress').textContent(), before);
      assert.match(await objective.textContent(), /Deliver to/);
    });
    await check('local car exit retains order; teleport, distant shortcut, and unsupported transport cancel', async () => {
      await active();
      await page.evaluate(() => { const t = window.__missionTest; t.getInOrOut(); t.delivery.update(); });
      assert.match(await objective.textContent(), /Deliver to/);
      await page.evaluate(() => window.__missionTest.teleportTo(195, 190)); assert.match(await result.textContent(), /teleported/);
      await active(); await page.evaluate(() => { const t = window.__missionTest; t.cm.entities.cyclist.position.set(3912, t.groundHeight(3912, 520), 520); t.travelBy('cyclist'); });
      assert.match(await result.textContent(), /travel shortcut/);
      await active(); await page.evaluate(() => { const t = window.__missionTest; t.cm.setMode('helicopter'); t.delivery.update(); });
      assert.match(await result.textContent(), /unsupported transport/);
    });
    await check('manual cancellation retains reason and supports another order', async () => {
      await active(); await page.locator('[data-delivery="cancel"]').click();
      assert.match(await result.textContent(), /canceled by you/); await page.waitForTimeout(200);
      assert.match(await result.textContent(), /canceled by you/); await action.click(); await action.click();
      assert.match(await objective.textContent(), /Deliver to/);
    });
    await check('desktop layouts keep mission actions visible and inside viewport', async () => {
      for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }]) {
        await page.setViewportSize(size); await page.waitForTimeout(150);
        const rect = await page.locator('#delivery-panel').boundingBox();
        assert.ok(rect && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= size.width && rect.y + rect.height <= size.height);
        await page.screenshot({ path: join(output, `layout-${size.width}.png`) });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    });
    await check('repeated mission transitions do not add world meshes or duplicate panels', async () => {
      await fresh();
      const counts = await page.evaluate(() => {
        const t = window.__missionTest, before = t.scene.children.length;
        for (let i = 0; i < 30; i++) {
          document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
          t.delivery.cancel('Repeated lifecycle check');
          document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
        }
        return { before, after: t.scene.children.length, panels: document.querySelectorAll('#delivery-panel').length,
          markers: t.scene.children.filter(e => e.name === 'DeliveryObjective').length };
      }); assert.equal(counts.before, counts.after); assert.equal(counts.panels, 1); assert.equal(counts.markers, 1);
    });
    await check('game reset clears mission/result; browser reload does not restore an order', async () => {
      await active(); await page.evaluate(() => window.__missionTest.resetGame());
      assert.equal(await result.textContent(), ''); assert.match(await action.textContent(), /Start delivery/);
      await active(); await page.reload(); await loaded();
      assert.equal(await result.textContent(), ''); assert.match(await action.textContent(), /Start delivery/);
    });
    if (process.env.DELIVERY_TEST_TRAVERSE === '1') await check('continuous ground traversal using movement physics without endpoint teleport', async () => {
      await fresh('cyclist'); await action.click();
      const route = await page.evaluate(() => {
        const t = window.__missionTest, p = t.cm.getActiveEntity().position;
        t.map.waypoint = { x: 195, z: 190, name: 'Downtown Library' };
        return t.map.routeFor(t.map, p.x, p.z).map(p => ({ x: p.x, z: p.z }));
      });
      console.log('Traversal road points:', JSON.stringify(route));
      let next = 1, distance = 0, last = null, reportAt = 0, progressAt = Date.now(), progressPosition = null;
      const start = Date.now(); await page.keyboard.down('w');
      try {
        while (Date.now() - start < 240000) {
          const p = await page.evaluate(target => {
            const t = window.__missionTest, e = t.cm.getActiveEntity();
            // Automated steering changes heading only. All translation, collisions, and speed are the game's.
            e.heading = Math.atan2(target.x - e.position.x, target.z - e.position.z);
            return { x: e.position.x, z: e.position.z, mode: t.cm.activeMode, speed: e.speed, forward: t.cm.keys.forward };
          }, route[next]);
          if (last) distance += Math.hypot(p.x - last.x, p.z - last.z); last = p;
          if (!progressPosition || Math.hypot(p.x - progressPosition.x, p.z - progressPosition.z) > 2) { progressPosition = p; progressAt = Date.now(); }
          if (Date.now() - progressAt > 15000) {
            await page.screenshot({ path: join(output, 'traversal-obstruction.png') });
            throw new Error('Automated driver stalled at a physical obstruction; human route validation is required');
          }
          if (Math.hypot(p.x - route[next].x, p.z - route[next].z) < 7) {
            if (next === route.length - 1) break;
            next++;
          }
          if (Date.now() - reportAt > 10000) { console.log('Traversal', Math.round((Date.now() - start) / 1000), 's', next, '/', route.length - 1, p); reportAt = Date.now(); }
          // Match a held keyboard key's repeat events if another subsystem clears input transiently.
          await page.keyboard.down('w');
          await page.waitForTimeout(150);
        }
      } finally { await page.keyboard.up('w'); }
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(output, 'traversal.png') });
      assert.equal(next, route.length - 1, 'Must reach final waypoint');
      assert.equal(await action.isEnabled(), true, 'Arrival must allow delivery after stopping');
      await action.click(); assert.match(await result.textContent(), /Delivered to/);
      console.log('Continuous traversal distance', Math.round(distance), 'metres');
    });
    await check('disposing the feature removes its panel and world marker', async () => {
      await page.evaluate(() => window.__missionTest.delivery.dispose());
      assert.equal(await page.locator('#delivery-panel').count(), 0);
      assert.equal(await page.evaluate(() => window.__missionTest.scene.children.filter(e => e.name === 'DeliveryObjective').length), 0);
      await page.keyboard.press('p'); await page.waitForTimeout(100);
    });
    assert.deepEqual(errors, []); console.log('PASS no uncaught browser errors');
  } catch (e) {
    if (page) { await page.screenshot({ path: join(output, 'failure.png') }).catch(() => {}); console.error('Loading status:', await page.locator('#loading-status').textContent().catch(() => 'unavailable')); }
    throw e;
  } finally {
    writeFileSync(join(output, 'report.json'), JSON.stringify({ checks, errors, networkFailures, consoleErrors }, null, 2));
    console.log('Browser artifacts:', output); await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
