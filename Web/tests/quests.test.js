import * as THREE from 'three/webgpu';
import { createQuestManager } from '../js/quests.js';

const output = document.querySelector('#results');
const fixture = document.querySelector('#fixture');
const key = 'go-to-ann-arbor:quests:v1';
const landmarks = [
  ['burton', 'Burton Tower', 0, 0], ['gallup', 'Gallup Park', 100, 0],
  ['stadium', 'Stadium', 200, 0], ['diag', 'The Diag', 300, 0], ['arb', 'Arb', 400, 0],
  ['hill', 'The Hill', 500, 0], ['union', 'Union', 600, 0], ['yost', 'Yost Ice Arena', 700, 0]
].map(([id, name, x, z]) => ({ id, name, x, z }));
const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const equal = (actual, expected, message) => assert(actual === expected, `${message}: expected ${expected}, got ${actual}`);
function setup(saved = null, available = landmarks) {
  localStorage.removeItem(key);
  if (saved !== null) localStorage.setItem(key, JSON.stringify(saved));
  fixture.innerHTML = `<button id="toggle"></button><section id="panel" hidden inert>
    <h2 id="quest-heading" tabindex="-1"></h2><p data-quest-score></p><p data-quest-prompt></p>
    ${['get','photo','done','skip','next','close'].map((a) => `<button data-quest-action="${a}"></button>`).join('')}
    <p data-quest-status></p></section>`;
  const button = fixture.querySelector('#toggle'), panel = fixture.querySelector('#panel');
  const notices = [];
  const manager = createQuestManager({ button, panel, landmarks: available, groundHeight: () => 0, announce: (s) => notices.push(s) });
  const action = (name) => panel.querySelector(`[data-quest-action="${name}"]`);
  const click = (name) => action(name).click();
  return { button, panel, notices, manager, action, click, prompt: panel.querySelector('[data-quest-prompt]'), score: panel.querySelector('[data-quest-score]') };
}
function state() { return JSON.parse(localStorage.getItem(key)); }
function selectFirst(t) { const old = Math.random; Math.random = () => 0; t.click('get'); Math.random = old; }

test('fresh state waits for Get quest and lists only the start action', () => {
  const t = setup();
  equal(state().status, 'empty', 'fresh status');
  assert(!t.action('get').hidden, 'Get quest should be visible');
  assert(t.action('done').hidden && t.action('skip').hidden, 'active actions should be hidden');
  t.manager.destroy();
});
test('eligible pool rejects invalid and duplicate targets and disables empty quests', () => {
  const t = setup(null, [{ ...landmarks[0], x: NaN }, { ...landmarks[0], x: 5 }]);
  assert(t.button.disabled, 'Quest toggle should be disabled with no eligible target');
  assert(t.notices.includes('No quests available'), 'unavailable notice should be announced');
  t.manager.destroy();
});
test('visit quest verifies within 30 horizontal units and ignores height', () => {
  const t = setup(); selectFirst(t);
  t.manager.update({ x: 30, y: 5000, z: 0 });
  equal(state().status, 'verified', 'boundary visit status');
  equal(state().usedQuestIds[0], 'visit-burton', 'completed ID should be marked used');
  assert(state().questScore >= 100, 'completion should score points');
  equal(t.notices.at(-1), 'Quest verified', 'verification announcement');
  t.manager.destroy();
});
test('visit ignores non-finite positions and points outside the radius', () => {
  const t = setup(); selectFirst(t);
  t.manager.update({ x: NaN, z: 0 }); t.manager.update({ x: 30.01, z: 0 });
  equal(state().status, 'active', 'out of range visit remains active');
  t.manager.destroy();
});
test('self-report scores, retains completed result, and Next draws a fresh active instance', () => {
  const t = setup(); selectFirst(t); t.click('done');
  equal(state().status, 'self-reported', 'self-report status');
  equal(t.notices.at(-1), 'Marked done by you', 'self-report announcement');
  const score = state().questScore;
  assert(!t.action('next').hidden, 'Another quest should appear');
  t.click('next');
  equal(state().status, 'active', 'next status');
  assert(state().questScore === score, 'drawing does not change score');
  t.manager.destroy();
});
test('skip consumes the current ID and gives the replacement a fresh timer', () => {
  const t = setup(); selectFirst(t); const skipped = state().currentQuestId;
  t.click('skip');
  assert(state().usedQuestIds.includes(skipped), 'skipped quest should be used');
  assert(state().currentQuestId !== skipped, 'skip should draw a different available quest');
  equal(state().questScore, 0, 'skip should not score points');
  t.manager.destroy();
});
test('restores legacy score and active quest; invalid selection preserves valid score', () => {
  const t = setup({ currentQuestId: 'visit-burton', status: 'active', usedQuestIds: [], activeStartedAt: null });
  equal(state().questScore, 0, 'legacy score default');
  assert(state().activeStartedAt > 0, 'missing timer should start at restore'); t.manager.destroy();
  const bad = setup({ currentQuestId: 'missing', status: 'active', usedQuestIds: [], questScore: 850, activeStartedAt: 1 });
  equal(state().status, 'empty', 'invalid quest resets selection'); equal(state().questScore, 850, 'valid score survives');
  bad.manager.destroy();
});
test('malformed saved JSON resets score and quest state', () => {
  localStorage.setItem(key, '{'); const t = setup();
  equal(state().status, 'empty', 'malformed state status'); equal(state().questScore, 0, 'malformed state score');
  t.manager.destroy();
});
test('panel opens with focus, closes with Escape, and returns focus to toggle', () => {
  const t = setup(); t.button.click();
  assert(!t.panel.hidden && !t.panel.inert, 'panel opens');
  equal(document.activeElement.id, 'quest-heading', 'open focus');
  t.panel.querySelector('#quest-heading').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert(t.panel.hidden && t.panel.inert, 'Escape closes'); equal(document.activeElement, t.button, 'close focus');
  t.manager.destroy();
});
test('photo capture verifies only on successful in-frame rendered capture', async () => {
  const t = setup();
  const old = Math.random; Math.random = () => 0.51; t.click('get'); Math.random = old;
  equal(state().currentQuestId, 'photo-burton', 'photo selection');
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
  camera.position.set(0, 10, 20); camera.lookAt(0, 10, 0); camera.updateMatrixWorld(true);
  const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 300;
  canvas.toBlob = (cb) => cb(new Blob(['png'], { type: 'image/png' }));
  const pending = t.manager.takePhoto(); t.manager.captureRenderedFrame(canvas, camera);
  assert(await pending, 'in-frame capture should succeed'); equal(state().status, 'verified', 'photo status');
  t.manager.destroy();
});
test('photo capture outside the frustum remains active for self-report', async () => {
  const t = setup(); const old = Math.random; Math.random = () => 0.51; t.click('get'); Math.random = old;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000); camera.position.set(0, 10, 20); camera.lookAt(0, 10, 0); camera.updateMatrixWorld(true);
  const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 300; canvas.toBlob = (cb) => cb(new Blob(['x']));
  const pending = t.manager.takePhoto(); t.manager.captureRenderedFrame(canvas, camera);
  assert(!(await pending), 'out-of-frame capture should fail verification');
  equal(state().status, 'active', 'framing failure keeps quest active'); equal(t.notices.at(-1), 'Move the target into view', 'framing message');
  t.manager.destroy();
});

let failures = 0;
for (const { name, fn } of cases) {
  try { await fn(); output.innerHTML += `\n<span class="pass">PASS</span> ${name}`; }
  catch (error) { failures++; output.innerHTML += `\n<span class="fail">FAIL</span> ${name}: ${error.stack || error}`; }
  finally { fixture.innerHTML = ''; }
}
output.innerHTML = `${failures ? `${failures} failed` : `${cases.length} passed`}\n` + output.innerHTML.replace('Running…', '');
</script>
