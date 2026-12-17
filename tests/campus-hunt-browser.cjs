// Run with Playwright available through NODE_PATH and a server serving Web/ on port 8765.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    for (const viewport of [{width:1280,height:800}, {width:390,height:844}]) {
      const page = await browser.newPage({viewport});
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      // Test the real page and quest module with controlled player positions, independently of GPU availability.
      await page.route('**/js/main.js', route => route.fulfill({contentType:'text/javascript', body:''}));
      await page.goto('http://127.0.0.1:8765', {waitUntil:'domcontentloaded'});
      await page.evaluate(async () => {
        const { CampusHunt } = await import('/js/campus-hunt.js');
        window.fixtureCM = {activeMode:'car', entity:{position:{x:0,z:0}}, getActiveEntity(){return this.entity;}};
        window.fixtureMap = {waypoint:null, toggleFullMap(open){this.open = open;}};
        window.hunt = new CampusHunt(window.fixtureCM, window.fixtureMap);
        document.body.classList.remove('hud-minimized');
        document.getElementById('loading-overlay').remove();
      });
      await page.getByRole('button', {name:'Campus Scavenger Hunt', exact:true}).click();
      await page.locator('#hunt-start').click();
      assert.equal(await page.locator('#hunt-status').textContent(), 'Stop 1 of 5');
      assert.equal(await page.locator('#hunt-collect').isDisabled(), true);
      assert.equal(await page.locator('#hunt-marker').isVisible(), false);
      for (let i=1;i<=3;i++) {
        await page.locator('#hunt-hint').click();
        assert.equal(await page.locator('#hunt-hints li').count(),i);
      }
      assert.equal(await page.locator('#hunt-hint').isDisabled(),true);
      const bounds = await page.locator('#campus-hunt-panel').boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width);
      await page.locator('#hunt-marker').click();
      assert.equal(await page.evaluate(()=>fixtureMap.waypoint.name),'Block M on the Diag');
      await page.evaluate(()=>{
        fixtureCM.entity.position = {x:843,z:300.5}; hunt.update();
        document.getElementById('campus-hunt-panel').showPopover();
      });
      assert.equal(await page.locator('#hunt-collect').isDisabled(),true);
      await page.evaluate(()=>{fixtureCM.activeMode='person';hunt.update();});
      await page.locator('#hunt-collect').click();
      assert.equal(await page.locator('#hunt-status').textContent(),'Stop 2 of 5');
      assert.equal(await page.locator('#hunt-hints li').count(),0);
      assert.equal(await page.evaluate(()=>fixtureMap.waypoint),null);
      await page.evaluate(()=>{fixtureCM.entity.position={x:648,z:470};hunt.update();});
      await page.locator('#hunt-collect').click();
      assert.equal(await page.locator('#hunt-badge').isVisible(),false);
      const remaining = await page.evaluate(async () => {
        const { HUNT_STOPS } = await import('/js/campus-hunt-state.js');
        return HUNT_STOPS.slice(2);
      });
      for (const stop of remaining) {
        for (let hint = 1; hint <= 3; hint++) {
          await page.locator('#hunt-hint').click();
          assert.equal(await page.locator('#hunt-hints li').count(),hint);
        }
        assert.equal(await page.locator('#hunt-marker').isVisible(),true);
        assert.equal(await page.locator('#hunt-badge').isVisible(),false);
        await page.evaluate(stop => { fixtureCM.entity.position={x:stop.x,z:stop.z}; hunt.update(); }, stop);
        await page.locator('#hunt-collect').click();
      }
      assert.match(await page.locator('#hunt-status').textContent(),/Hunt complete/);
      assert.equal(await page.locator('#hunt-badge').isVisible(),true);
      assert.match(await page.locator('#hunt-stamps').textContent(),/Duderstadt Center/);
      await page.locator('#hunt-restart').click();
      assert.equal(await page.locator('#hunt-badge').isVisible(),false);
      assert.equal(await page.locator('#hunt-status').textContent(),'Stop 1 of 5');
      await page.evaluate(()=>document.getElementById('campus-hunt-panel').hidePopover());
      await page.getByRole('button',{name:'Travel options',exact:true}).click();
      assert.equal(await page.locator('#switch-here').isChecked(),true);
      await page.locator('#switch-here').uncheck();
      assert.equal(await page.locator('#switch-here').isChecked(),false);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(`Quest UI passed at ${viewport.width}×${viewport.height}`);
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
