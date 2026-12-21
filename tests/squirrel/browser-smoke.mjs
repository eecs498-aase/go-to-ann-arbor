// Real-browser integration check. Node 22+; Chrome executable may be set with CHROME_PATH.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, resolve, dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const repo = process.env.SQUIRREL_REPO || resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const root = join(repo, 'Web');
const outputs = resolve(process.env.SQUIRREL_TEST_OUTPUT || join(tmpdir(), 'squirrel-rebuild-smoke'));
await mkdir(outputs, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = await mkdtemp(join(tmpdir(), 'squirrel-rebuild-chrome-'));
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    if (path === '/') path = '/index.html';
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    let data = await readFile(file);
    if (path === '/js/main.js') data = Buffer.from(data.toString()
      .replace('const squirrelMissions = new SquirrelMissions(', 'const squirrelMissions = window.__sq = new SquirrelMissions(')
      .replace('const controllerManager = new ThirdPersonControllerManager(scene, allColliders);', 'const controllerManager = window.__cm = new ThirdPersonControllerManager(scene, allColliders);')
      .replace('const cameraSystem = new CameraSystem(renderer.domElement, controllerManager, keptCamera);', 'const cameraSystem = window.__cs = new CameraSystem(renderer.domElement, controllerManager, keptCamera);'));
    res.writeHead(200, { 'Content-Type': ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' })[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const chrome = spawn(process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--window-size=1440,1000', '--no-first-run', '--no-default-browser-check', '--enable-gpu', '--use-angle=metal',
  '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
let launchError; chrome.on('error', e => { launchError = e; });
let ws;
try {
  let debugPort;
  for (let i = 0; i < 100; i++) {
    if (launchError) throw launchError;
    try { debugPort = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); break; } catch { await sleep(200); }
  }
  assert(debugPort, 'Chrome did not start');
  const target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, reject) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  let sequence = 0; const pending = new Map(), errors = [];
  ws.addEventListener('message', message => {
    const data = JSON.parse(message.data);
    if (data.id) { pending.get(data.id)?.(data); pending.delete(data.id); }
    else if (data.method === 'Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text);
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(Error(`CDP timed out: ${method}`)); }, 30000);
    pending.set(id, data => { clearTimeout(timer); if (data.error) reject(Error(JSON.stringify(data.error))); else resolve(data.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const ev = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result?.value;
  };
  const shot = async name => {
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(outputs, name + '.png'), Buffer.from(data, 'base64'));
  };
  const ready = async () => {
    for (let i = 0; i < 240; i++) {
      if (errors.length) throw Error(errors.join('\n'));
      if (await ev(`!!window.__cs && !!window.__sq && (!document.getElementById('loading-overlay') || getComputedStyle(document.getElementById('loading-overlay')).opacity === '0' || getComputedStyle(document.getElementById('loading-overlay')).display === 'none')`)) return;
      if (i % 20 === 0) console.log('Loading game', await ev(`document.getElementById('loading-status')?.textContent`));
      await sleep(1000);
    }
    throw Error('Game loading timed out');
  };
  const freeze = async () => ev(`(() => {
    for (const object of [__cm, __cs, __sq]) {
      const update = object.update.bind(object);
      object.update = (...args) => { if (window.__manualStep) return update(...args); };
    }
    window.__run = fn => { window.__manualStep = true; try { return fn(); } finally { window.__manualStep = false; } };
    window.__frames = (count, mission = true) => __run(() => { for (let i = 0; i < count; i++) {
      __cm.update(1/60, i/60); __cs.update(1/60, i/60); if (mission) __sq.update(1/60, i/60);
    }});
    window.__place = (p) => { const s = __cm.entities.squirrel; __cm.resetInput();
      Object.assign(s, { climbing: null, climbCooldown: 0, gliding: false, grounded: true, jumping: false, jumpHeld: false, speed: 0, verticalVel: 0 });
      s.position.copy(p); __sq.previous.copy(s.position);
    };
  })()`);
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp('Page.navigate', { url: `http://127.0.0.1:${server.address().port}` });
  await ready();
  await ev(`document.querySelector('#mode-squirrel').click()`); await sleep(1200);
  assert.equal(await ev('__cm.activeMode'), 'squirrel');
  assert.equal(await ev('__cs.activePresetId'), 'chase');
  await freeze();
  console.log('PASS mode 6 entry and original chase preset');
  await shot('01-squirrel-mode');

  if (!process.env.SQUIRREL_CAMERA_ONLY) {
  // Actual pickup/carry/capture/retry, with render meshes and saved state.
  const caught = await ev(`__run(() => {
    __sq.reset(); __place(__sq.foodAt); __sq.update(1/60, 1);
    const carried = __sq.view.foods[0].parent.name;
    __sq.state.chaseTime = 2; __sq.student.position.copy(__cm.entities.squirrel.position);
    __sq.update(1/60, 2); const phase = __sq.phase;
    __sq.student.position.copy(__sq.ownerAt); __sq.state.timer = 0;
    __sq.update(0, 2, true); const paused = __sq.phase;
    __sq.update(1/60, 3);
    return { carried, phase, paused, retried: __sq.phase };
  })`);
  assert.deepEqual(caught, { carried: 'head', phase: 'retry', paused: 'retry', retried: 'seek' });
  console.log('PASS pickup, carried mesh, capture, paused retry and retry', caught);

  // Ambient animated head attachment, moving follow, ordinary leap, and timed shake-off.
  const head = await ev(`__run(() => {
    const cm = __cm, s = cm.entities.squirrel;
    const person = cm.squirrelPeople.find(p => p.placed && !p.seat && !p.ragdoll && !p.rig?.ragdolling && Math.hypot(p.x-851,p.z-242)<100);
    if (!person) throw Error('No valid ambient pedestrian');
    window.__person = person;
    __place(s.position.clone().set(person.x, cm.getGroundHeight(person.x,person.z,'person'), person.z-.5));
    s.heading = 0; cm.keys.forward = true;
    for (let i=0;i<45;i++) cm.update(1/60,i/60);
    cm.resetInput(); const c=s.climbing;
    return { kind:c?.kind, ambient:c?.person===person, height:c?.height, pitch:s.body.mesh.rotation.x,
      headError:c?.headFrame ? s.position.distanceTo(c.headFrame.position.clone().add(c.headFrame.up)) : 100 };
  })`);
  assert.equal(head.kind, 'person'); assert(head.ambient && head.height > 1.5); assert.equal(head.pitch, 0); assert(head.headError < 0.01);
  await ev('__run(() => { for(let i=0;i<100;i++) __cs.update(1/60,i/60); })'); await shot('02-person-head');
  const follow = await ev(`__run(() => {
    const s=__cm.entities.squirrel,p=__person;
    p.x+=.4;
    // Update the real animated rig before asking attachment to use its head transform.
    p.rig.update(1/60,p.x,p.z,p.heading||p.rig.yaw,(_,x,z)=>__cm.getGroundHeight(x,z,'person'),p);
    __cm.update(1/60,1);
    const f=s.climbing.headFrame;
    const headError=s.position.distanceTo(f.position.clone().add(f.up));
    __cm.keys.up=true; __cm.update(1/60,2); __cm.resetInput();
    return {headError, detached:!s.climbing, gliding:s.gliding}; })`);
  console.log('Person follow result', follow); assert(follow.headError < .01); assert(follow.detached && !follow.gliding);
  const shaken = await ev(`__run(() => {
    const s=__cm.entities.squirrel,p=__person;
    __place(s.position.clone().set(p.x,__cm.getGroundHeight(p.x,p.z,'person'),p.z-.5)); s.heading=0; __cm.keys.forward=true;
    for(let i=0;i<45;i++) __cm.update(1/60,i/60); __cm.resetInput();
    const attached=!!s.climbing;
    for(let i=0;i<220;i++) __cm.update(1/60,i/60);
    return {attached, released:!s.climbing};
  })`);
  console.log('Shake result',shaken); assert(shaken.attached && shaken.released);
  console.log('PASS ambient head perch, moving follow, ballistic leap and shake-off', head);

  }
  // Tree escape, takeoff orbit invariance, widening glide, landing and camera recovery.
  const tree = await ev(`__run(() => {
    const cm=__cm,s=cm.entities.squirrel,m=__sq;
    m.reset(); __place(m.foodAt); m.update(1/60,1);
    const collider=cm.colliders.filter(c=>c.knock?.kind==='tree'&&!c.knock.down&&c.knock.height>=7)
      .sort((a,b)=>Math.hypot(a.knock.x-851,a.knock.z-242)-Math.hypot(b.knock.x-851,b.knock.z-242))[0];
    window.__tree=collider.knock; const t=__tree;
    __place(s.position.clone().set(t.x,cm.getGroundHeight(t.x,t.z,'squirrel'),t.z-((t.trunk||.2)*1.75+.2)));
    s.heading=0; cm.keys.forward=true;
    for(let i=0;i<65;i++){cm.update(1/60,i/60);m.update(1/60,i/60);} cm.resetInput();
    for(let i=0;i<170;i++){cm.update(1/60,i/60);m.update(1/60,i/60);}
    __cs.resetForTeleport(); __cs.orbitYawOffset=1.1; __cs.userOrbitTimer=5;
    for(let i=0;i<30;i++) __cs.update(1/60,i/60);
    return {phase:m.phase,kind:s.climbing?.kind,height:s.climbing?.height};
  })`);
  assert.equal(tree.phase, 'escaped'); assert.equal(tree.kind, 'tree'); assert(tree.height > 2);
  await shot('03-tree-escape');
  const takeoff = await ev(`__run(() => {
    const s=__cm.entities.squirrel,c=__cs, world=s.heading+c.orbitYawOffset;
    const before=c.camera.position.clone(); const angle=s.climbing.angle;
    const look=before.clone(); c.camera.getWorldDirection(look); look.y=0; look.normalize();
    __cm.keys.up=true; __cm.update(1/60,1); c.update(1/60,1); __cm.resetInput();
    const after=look.clone();c.camera.getWorldDirection(after);after.y=0;after.normalize();
    return {worldDelta:Math.atan2(Math.sin(s.heading+c.orbitYawOffset-world),Math.cos(s.heading+c.orbitYawOffset-world)),
      headingDot:Math.sin(s.heading)*look.x+Math.cos(s.heading)*look.z,
      cameraDot:look.dot(after),cameraMoved:c.camera.position.distanceTo(before),gliding:s.gliding,blend:c.squirrelGlide};
  })`);
  console.log('Takeoff result',takeoff); assert(Math.abs(takeoff.worldDelta) < 1e-6); assert(takeoff.headingDot > 0.999);
  assert(takeoff.cameraDot > 0.9); assert(takeoff.cameraMoved < 0.8); assert(takeoff.gliding);
  assert(takeoff.blend > 0 && takeoff.blend < 0.1);
  await ev('__frames(70, false)');
  const wide = await ev(`({blend:__cs.squirrelGlide,distance:Math.hypot(__cs.currentPos.x-__cm.entities.squirrel.position.x,__cs.currentPos.z-__cm.entities.squirrel.position.z),gliding:__cm.entities.squirrel.gliding})`);
  assert(wide.blend > 0.95 && wide.distance > 2.5 && wide.gliding);
  await shot('04-glide'); await ev('__frames(650, false)');
  assert(await ev('__cm.entities.squirrel.grounded && !__cm.entities.squirrel.gliding && __cs.squirrelGlide < .01 && !__cs.squirrelOrbitHold'));
  console.log('PASS tree escape, view-directed leap, orbit continuity, glide framing and landing', takeoff, wide);

  // Action view uses the same compensated orbit, not the old raw heading.
  const action = await ev(`__run(() => {
    const s=__cm.entities.squirrel,c=__cs,t=__tree;
    __place(s.position.clone().set(t.x,__cm.getGroundHeight(t.x,t.z,'squirrel'),t.z-((t.trunk||.2)*1.75+.2)));
    s.heading=0; __cm.keys.forward=true;for(let i=0;i<60;i++)__cm.update(1/60,i/60);__cm.resetInput();
    c.resetForTeleport();c.setCameraPreset('action');c.orbitYawOffset=.5;c.userOrbitTimer=5;
    for(let i=0;i<40;i++)c.update(1/60,i/60);
    const before=c.camera.position.clone(),world=s.heading+c.orbitYawOffset;
    __cm.keys.up=true;__cm.update(1/60,1);c.update(1/60,1);__cm.resetInput();
    return {moved:c.camera.position.distanceTo(before),worldDelta:Math.sin(s.heading+c.orbitYawOffset-world)};
  })`);
  assert(Math.abs(action.worldDelta)<1e-6); assert(action.moved<1);
  console.log('PASS action-camera takeoff continuity', action);

  if (!process.env.SQUIRREL_CAMERA_ONLY) {
  await ev(`__run(() => {__cs.setCameraPreset('chase'); __sq.reset();})`);
  for (let round=0;round<3;round++) {
    const delivered = await ev(`__run(() => {
      __place(__sq.foodAt);__sq.update(1/60,1);const carried=__sq.view.foods[__sq.index].parent.name;
      __place(__sq.home);__sq.update(1/60,2);
      return {carried,index:__sq.index,meals:__cm.entities.squirrel.meals,phase:__sq.phase};
    })`);
    assert.equal(delivered.carried,'head');assert.equal(delivered.index,round+1);assert.equal(delivered.meals,round+1);assert.equal(delivered.phase,'celebrate');
    await ev('__frames(230)');
  }
  const finished=await ev(`({phase:__sq.phase,meals:__cm.entities.squirrel.meals,belly:__cm.entities.squirrel.belly,morph:__cm.entities.squirrel.body.mesh.morphTargetInfluences[0],trophies:__sq.view.stash.children.length,hud:__sq.panel.textContent})`);
  assert.equal(finished.phase,'complete');assert.equal(finished.meals,3);assert(finished.belly>.59&&finished.morph>.59);assert.equal(finished.trophies,3);
  assert(finished.hud.includes('Campus menace certified.')); await shot('05-three-heists-growth');
  console.log('PASS all three rendered heists, exact rewards, trophies, growth and completion');

  await cdp('Page.reload');await ready();
  const saved=await ev(`({meals:__cm.entities.squirrel.meals,belly:__cm.entities.squirrel.belly,index:__sq.index})`);
  assert.equal(saved.meals,3);assert.equal(saved.index,3);assert(saved.belly>=.6);
  await ev(`document.querySelector('#mode-squirrel').click()`);await sleep(100);await freeze();
  await ev('__sq.view.ui.replay.click()');assert.equal(await ev('__sq.index'),0);assert.equal(await ev('__cm.entities.squirrel.meals'),3);
  await ev(`document.querySelector('#reset-confirm').click()`);
  assert.equal(await ev('__cm.entities.squirrel.meals'),0);assert.equal(await ev('__cm.entities.squirrel.belly'),0);assert.equal(await ev('__sq.index'),0);
  // Exercise another mode after squirrel reset.
  await ev(`document.querySelector('#mode-person').click()`);assert.equal(await ev('__cm.activeMode'),'person');
  await ev('__frames(2)');assert(await ev('__sq.panel.hidden'));
  assert.equal(errors.length,0, errors.join('\n'));
  console.log('PASS reload persistence, replay, full reset, other-mode visibility; no runtime exceptions');
  }
  assert.equal(errors.length,0, errors.join('\n'));
  console.log('PASS camera-focused checks; no runtime exceptions');
  console.log('Screenshots:',outputs);
  await cdp('Browser.close');
} finally {
  ws?.close();chrome.kill();server.close();
  await new Promise(r => { if (chrome.exitCode !== null || chrome.signalCode) r(); else { chrome.once('exit',r); setTimeout(r,2000); } });
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(e => console.warn('Temporary profile cleanup:',e.message));
}
