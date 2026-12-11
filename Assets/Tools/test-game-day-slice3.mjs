import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Evaluate pure timeline exports without loading the browser renderer.
function moduleBody(path, names, args = {}, prefix = '') {
  const source = readFileSync(path, 'utf8').replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
  return new Function(...Object.keys(args), `${prefix}\n${source}\nreturn { ${names.join(', ')} };`)(...Object.values(args));
}
const stadium = moduleBody('Web/js/michigan-game-day-stadium.js',
  ['GAME_DAY_PLAYS', 'ALL_LOOP_SECONDS', 'allHourAtSeconds', 'crowdShareAtHour',
    'possessionAtHour', 'scoreAtHour', 'playerPose', 'ballPose']);
const { GAME_DAY_PLAYS, possessionAtHour, scoreAtHour, playerPose, ballPose } = stadium;
const { townTime } = await import('data:text/javascript,' + encodeURIComponent(readFileSync('Web/js/town-clock.js', 'utf8')));
assert.equal(townTime('now', Date.parse('2026-12-10T14:00:00Z')).hour, 9);
assert.equal(townTime('now', Date.parse('2026-07-10T13:00:00Z')).hour, 9);
assert.equal(townTime('now', Date.parse('2026-03-08T06:59:00Z')).hour, 1 + 59 / 60);
assert.equal(townTime('now', Date.parse('2026-03-08T07:00:00Z')).hour, 3);
assert.equal(townTime('now', Date.parse('2026-11-01T05:59:00Z')).hour, 1 + 59 / 60);
assert.equal(townTime('now', Date.parse('2026-11-01T06:00:00Z')).hour, 1);
assert.equal(GAME_DAY_PLAYS.length, 10);
assert.equal(new Set(GAME_DAY_PLAYS.map((p) => p.name)).size, 10);
assert.equal(new Set(GAME_DAY_PLAYS.map((play, index) => {
  const state = { index, phase: 'michigan', action: .75 };
  const ball = ballPose(state);
  return `${ball.x.toFixed(2)},${ball.z.toFixed(2)}`;
})).size, 10, 'every scoring play has a distinct ball route');
assert.equal(stadium.ALL_LOOP_SECONDS, 360);
for (const [seconds, hour] of [[0, 8], [40, 9], [80, 10], [160, 12], [300, 15.5], [320, 16], [359.99, 16.99975], [360, 8], [720, 8]]) {
  assert.ok(Math.abs(stadium.allHourAtSeconds(seconds) - hour) < .001, `ALL ${seconds}s`);
}
for (const [hour, crowd] of [[8, 0], [10, 0], [11, .5], [12, 1], [15.5, 1], [15.75, .5], [16, 0], [17, 0]]) {
  assert.equal(stadium.crowdShareAtHour(hour), crowd);
}
for (let i = 0; i < 10; i++) {
  const at = (fraction) => 12 + (i + fraction) * 3.5 / 10;
  for (const [fraction, down] of [[.02, 1], [.12, 2], [.22, 3]]) {
    const state = possessionAtHour(at(fraction));
    assert.equal(state.index, i); assert.equal(state.phase, 'osu'); assert.equal(state.down, down);
    assert.equal(scoreAtHour(at(fraction)), i * 7);
  }
  assert.equal(possessionAtHour(at(.32)).phase, 'punt');
  const action = possessionAtHour(at(.7));
  assert.equal(action.phase, 'michigan');
  const play = GAME_DAY_PLAYS[i];
  if (play.pass) {
    const flight = { ...action, action: (play.throwAt + play.catchAt) / 2 };
    assert.equal(ballPose(flight).airborne, true);
    const caught = { ...action, action: play.catchAt };
    assert.equal(ballPose(caught).airborne, false);
    assert.deepEqual([ballPose(caught).x, ballPose(caught).z],
      [playerPose(caught, 0, play.runner).x, playerPose(caught, 0, play.runner).z]);
  }
  assert.ok(playerPose(possessionAtHour(at(.879)), 0, play.runner).z >= 45.7,
    'carrier reaches the end zone before the score changes');
  assert.equal(scoreAtHour(at(.879)), i * 7);
  const touchdown = possessionAtHour(at(.881));
  assert.equal(touchdown.phase, 'celebrate');
  assert.ok(playerPose(touchdown, 0, play.runner).z >= 45.7);
  assert.equal(scoreAtHour(at(.881)), (i + 1) * 7);
}
assert.equal(scoreAtHour(15.5), 70);
assert.equal(possessionAtHour(15.5), null);
assert.equal(stadium.crowdShareAtHour(16), 0);
const scoringSteps = new Set();
for (let second = 0; second <= 12600; second++) scoringSteps.add(scoreAtHour(12 + second / 3600));
assert.deepEqual([...scoringSteps], Array.from({ length: 11 }, (_, i) => i * 7));

// Exercise the actual quest controller with a light DOM and Three.js stand-in.
class Object3D {
  constructor() {
    this.children = []; this.position = { x: 0, y: 0, z: 0, set: (x, y, z) => Object.assign(this.position, { x, y, z }) };
    this.rotation = { x: 0, y: 0, z: 0, set: (x, y, z) => Object.assign(this.rotation, { x, y, z }) };
    this.scale = { x: 1, y: 1, z: 1, set: (x, y, z) => Object.assign(this.scale, { x, y, z }) };
    this.matrix = {};
  }
  add(...objects) { for (const obj of objects) { this.children.push(obj); obj.parent = this; } }
  removeFromParent() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); }
  updateMatrix() {}
}
let matrixCalls = 0, createdMeshes = 0;
class Mesh extends Object3D {
  constructor(_geometry, _material, count = 0) { super(); createdMeshes++; this.instanceMatrix = {}; this.instanceColor = {}; this.count = count; }
  setMatrixAt() { matrixCalls++; }
  setColorAt() {}
  computeBoundingSphere() { this.boundingSphere = {}; }
}
let disposedResources = 0, createdResources = 0;
class Disposable { constructor() { createdResources++; } dispose() { disposedResources++; } }
const THREE = { Group: Object3D, Mesh, InstancedMesh: Mesh, Object3D,
  MeshStandardMaterial: Disposable, BoxGeometry: Disposable, ConeGeometry: Disposable,
  CylinderGeometry: Disposable, SphereGeometry: Disposable, TorusGeometry: Disposable,
  PlaneGeometry: Disposable, MeshBasicNodeMaterial: Disposable, CanvasTexture: Disposable,
  Color: class { constructor(hex) { this.hex = hex; } }, DoubleSide: 2, SRGBColorSpace: 'srgb' };
class Element {
  constructor() { this.handlers = {}; this.classList = { toggle() {} }; this.check = { textContent: '' }; this.hidden = false; this.dataset = {}; }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  removeEventListener(type) { delete this.handlers[type]; }
  click(type = 'click') { this.handlers[type]?.(); }
  setAttribute() {}
  focus() {}
  querySelector() { return this.check; }
}
const ids = ['game-day-hud', 'game-day-phase', 'game-day-scoreboard', 'game-day-score-status',
  'game-day-score', 'game-day-play', 'game-day-count', 'game-day-next', 'game-day-preview',
  'game-day-reset', 'game-day-reset-confirm', 'game-day-reset-yes', 'game-day-reset-cancel'];
const elements = Object.fromEntries(ids.map((id) => [id, new Element()]));
const rows = Object.fromEntries(['pioneer', 'golf', 'burns'].map((id) => [id, new Element()]));
const document = { getElementById: (id) => elements[id], querySelector: (selector) => rows[selector.match(/"(.*?)"/)[1]] };
const saved = new Map();
let now = 0, elapsed = 0, autoHour = 8, resetCalls = 0, rewardCalls = 0, stadiumDisposes = 0;
let person = null, carLook = { kind: 'sedan', hex: 0xabcdef, style: 2 };
const stadiumUpdates = [];
const game = moduleBody('Web/js/michigan-game-day.js',
  ['createMichiganGameDay', 'gameDayPhase', 'gameDayPreviewHour', 'MICHIGAN_CAR_LOOK',
    'isMichiganRewardLook', 'defaultPaintAfterGameDayReset'],
  { THREE, load: (key) => saved.get(key), save: (key, value) => saved.set(key, value),
    townTime: (_id, instant) => autoHour === null ? townTime('now', instant) : { hour: autoHour },
    createMichiganGameDayStadium: () => ({ update: (...args) => stadiumUpdates.push(args), dispose() { stadiumDisposes++; } }),
    scoreAtHour, allHourAtSeconds: stadium.allHourAtSeconds,
    playAtHour: possessionAtHour, GAME_DAY_PLAYS, document,
    Date: { now: () => now }, performance: { now: () => elapsed } });
const mainSource = readFileSync('Web/js/main.js', 'utf8');
assert.match(mainSource, /createMichiganGameDay\(\{/);
assert.match(mainSource, /gameDay\.update\(\)/);
assert.match(mainSource, /gameDay\.dispose\(\)/);
assert.match(mainSource, /interactOnE = \(e\) => gameDay\.tryInteract\(e\)/);
assert.match(readFileSync('Web/js/controllers.js', 'utf8'), /e\.code === 'KeyE' && this\.interactOnE\?\.\(e\)/);
assert.deepEqual(game.defaultPaintAfterGameDayReset({ ...game.MICHIGAN_CAR_LOOK }),
  { ...game.MICHIGAN_CAR_LOOK, hex: 0xffcb05, style: 0 });
assert.equal(game.defaultPaintAfterGameDayReset(carLook), null);
assert.equal(game.isMichiganRewardLook(carLook), false);
assert.equal(game.gameDayPhase(8.99), 'upcoming');
assert.equal(game.gameDayPhase(9), 'pregame');
assert.equal(game.gameDayPhase(12), 'live');
assert.equal(game.gameDayPhase(15.5), 'final');
assert.equal(game.gameDayPreviewHour('auto', 0, 10.25), 10.25);
let scene = new Object3D();
const player = { position: { x: 0, y: 0, z: 0 } };
const makeController = () => game.createMichiganGameDay({ scene, groundHeight: () => 0,
  getPlayer: () => player, getPerson: () => person,
  onReward: () => { rewardCalls++; carLook = { ...game.MICHIGAN_CAR_LOOK }; return true; },
  onResetReward: () => { resetCalls++; const look = game.defaultPaintAfterGameDayReset(carLook); if (look) carLook = look; return !!look; } });
let controller = makeController();
assert.equal(elements['game-day-hud'].dataset.phase, 'upcoming');
for (const [hour, phase] of [[9, 'pregame'], [10, 'pregame'], [12, 'live'], [15.5, 'final'], [16, 'final']]) {
  autoHour = hour; now += 60000; controller.update();
  assert.equal(elements['game-day-hud'].dataset.phase, phase, `Auto ${hour}`);
  assert.equal(stadiumUpdates.at(-1)[0], hour);
  assert.equal(scene.children[0].visible, phase === 'pregame', `tailgates at ${hour}`);
}
assert.equal(stadiumUpdates.at(-1)[2], false);
for (const [iso, phase] of [
  ['2026-03-08T06:59:00Z', 'upcoming'], ['2026-03-08T07:00:00Z', 'upcoming'],
  ['2026-11-01T05:59:00Z', 'upcoming'], ['2026-11-01T06:00:00Z', 'upcoming'],
  ['2026-07-10T12:59:00Z', 'upcoming'], ['2026-07-10T13:00:00Z', 'pregame'],
  ['2026-07-10T16:00:00Z', 'live'], ['2026-07-10T19:30:00Z', 'final'],
  ['2026-12-10T14:00:00Z', 'pregame'], ['2026-12-10T17:00:00Z', 'live'],
  ['2026-12-10T20:30:00Z', 'final']]) {
  autoHour = null; now = Date.parse(iso); controller.update();
  assert.equal(elements['game-day-hud'].dataset.phase, phase, `Auto ${iso}`);
}
const preview = elements['game-day-preview']; preview.value = 'all'; elapsed = 100000; preview.click('change'); controller.update();
assert.equal(stadiumUpdates.at(-1)[0], 8);
assert.equal(elements['game-day-reset'].hidden, false);
elapsed += 60000; // 09:30 in the six-minute ALL loop
assert.equal(controller.tryInteract({ code: 'KeyE' }), false, 'E passes through away from Ani');
player.position = { x: -192, y: 10, z: 1758 }; controller.update();
assert.equal(saved.has('michiganGameDay'), false, 'vertical distance prevents false visits');
for (const [x, z] of [[-192, 1758], [425.2, 1829.4], [1785, 1588]]) {
  player.position = { x, y: 0, z }; controller.update();
}
assert.equal(saved.get('michiganGameDay').visited.length, 3);
person = { position: { x: -180, y: 0, z: 1470 } };
controller.update();
assert.equal(controller.tryInteract({ repeat: true }), true);
assert.equal(rewardCalls, 0, 'held E does not unlock');
assert.equal(controller.tryInteract({ repeat: false }), true);
assert.equal(rewardCalls, 1);
assert.equal(saved.get('michiganGameDay').unlocked, true);
assert.equal(game.isMichiganRewardLook(carLook), true);
saved.set('unrelatedProgress', { level: 4 });
elapsed += 300000; controller.update(); // wrap to 08:00; visits persist
assert.equal(saved.get('michiganGameDay').visited.length, 3);
assert.equal(saved.get('michiganGameDay').unlocked, true);
assert.equal(stadiumUpdates.at(-1)[0], 8);
controller.dispose();
assert.equal(scene.children.length, 0);
assert.equal(stadiumDisposes, 1);
assert.ok(disposedResources > 0);
for (const id of ['game-day-preview', 'game-day-reset', 'game-day-reset-yes', 'game-day-reset-cancel']) {
  assert.deepEqual(elements[id].handlers, {}, `${id} listener removed`);
}
scene = new Object3D(); controller = makeController();
assert.equal(elements['game-day-count'].textContent, '3/3', 'visits survive recreation');
assert.equal(saved.get('michiganGameDay').unlocked, true);
elements['game-day-reset'].click();
assert.equal(elements['game-day-reset-confirm'].hidden, false);
elements['game-day-reset-cancel'].click();
assert.equal(saved.get('michiganGameDay').visited.length, 3, 'cancel preserves visits');
elements['game-day-reset'].click(); elements['game-day-reset-yes'].click();
assert.deepEqual(saved.get('michiganGameDay').visited, []);
assert.equal(saved.get('michiganGameDay').unlocked, false);
assert.equal(resetCalls, 1);
assert.equal(carLook.hex, 0xffcb05, 'reward paint restored');
assert.deepEqual(saved.get('unrelatedProgress'), { level: 4 });
elapsed += 60000; controller.update(); // ALL 09:30; player still at Burns checkpoint
assert.deepEqual(saved.get('michiganGameDay').visited, [], 'reset blocks immediate revisit');
player.position = { x: 1800, y: 0, z: 1588 }; controller.update();
player.position = { x: 1785, y: 0, z: 1588 }; controller.update();
assert.deepEqual(saved.get('michiganGameDay').visited, ['burns'], 'leaving and returning counts');
carLook = { kind: 'sedan', hex: 0xabcdef, style: 2 };
elements['game-day-reset'].click(); elements['game-day-reset-yes'].click();
assert.equal(carLook.hex, 0xabcdef, 'reset preserves unrelated car');
preview.value = 'final'; preview.click('change'); controller.update();
assert.equal(stadiumUpdates.at(-1)[0], 16);
assert.equal(stadiumUpdates.at(-1)[2], true);
assert.equal(elements['game-day-reset'].hidden, true);
preview.value = 'auto'; preview.click('change');
now = Date.parse('2026-12-10T14:00:00Z'); player.position = { x: 0, y: 0, z: 0 };
controller.update();
assert.equal(elements['game-day-hud'].dataset.phase, 'pregame', 'Auto resumes Detroit clock after previews');
assert.equal(stadiumUpdates.at(-1)[2], false);
assert.equal(elements['game-day-reset'].hidden, true);
controller.dispose();
assert.equal(scene.children.length, 0);
assert.equal(stadiumDisposes, 2);
const canvasCalls = [];
const canvasDocument = { createElement: () => ({ getContext: () => ({
  fillRect() {}, strokeRect() {}, fillText: (...args) => canvasCalls.push(args)
}) }) };
const stadiumScene = new Object3D();
const realStadium = moduleBody('Web/js/michigan-game-day-stadium.js', ['createMichiganGameDayStadium'], {
  THREE, STADIUM: { cx: 0, cz: 0, pitch: { cx: 0, cz: 0, angle: 0 } }, N: 180,
  radiiAt: () => [40, 100], FIELD_Y: -15, WALL_TOP: -13.6, SEAT_TOP: 5,
  AISLE_IN: 1.6, CONCOURSE: 6.5, stadiumGround: () => 0,
  TIER: { name: 'phone' }, XBOX: false, document: canvasDocument
}).createMichiganGameDayStadium(stadiumScene);
assert.equal(realStadium.playerCount, 22);
assert.ok(realStadium.spectatorCount > 1000);
const stadiumGroup = stadiumScene.children[0];
const [crowd, field, boards] = stadiumGroup.children;
realStadium.update(8, 0);
assert.equal(stadiumGroup.visible, false);
assert.equal(crowd.visible, false); assert.equal(field.visible, false); assert.equal(boards.visible, false);
realStadium.update(11, 1);
assert.ok(crowd.children[0].count > 0 && crowd.children[0].count < realStadium.spectatorCount);
realStadium.update(12.5, 2);
assert.equal(crowd.children[0].count, realStadium.spectatorCount);
assert.equal(field.visible, true); assert.equal(boards.visible, true);
const moved = matrixCalls, drawn = canvasCalls.length;
realStadium.update(12.5001, 2.01);
assert.equal(matrixCalls, moved, 'player matrices throttled between frames');
assert.equal(canvasCalls.length, drawn, 'unchanged board not redrawn');
realStadium.update(12.501, 2.06);
assert.ok(matrixCalls > moved, 'player matrices advance after throttle interval');
realStadium.update(15.55, 3);
assert.equal(field.visible, false);
realStadium.update(16, 4);
assert.equal(crowd.visible, false); assert.equal(field.visible, false);
realStadium.update(12.5, 5, true);
assert.equal(crowd.visible, false); assert.equal(field.visible, false, 'Final preview empties stadium');
const fixedSceneChildren = stadiumGroup.children.length;
const fixedResources = createdResources, fixedMeshes = createdMeshes;
for (let second = 0; second < 720; second++) {
  realStadium.update(stadium.allHourAtSeconds(second), second + 6);
  assert.equal(stadiumGroup.children.length, fixedSceneChildren);
}
assert.equal(createdResources, fixedResources, 'two ALL loops allocate no GPU resources');
assert.equal(createdMeshes, fixedMeshes, 'two ALL loops allocate no meshes');
assert.equal(crowd.visible, false); assert.equal(field.visible, false);
const resourcesBefore = disposedResources;
realStadium.dispose();
assert.equal(stadiumScene.children.length, 0);
assert.ok(disposedResources > resourcesBefore, 'stadium GPU resources disposed');
console.log('Game Day timing, DST, scoring, saves, resets, cleanup and controls passed');
