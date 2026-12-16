// Paintball rules (Web/js/paintball.js): firing, cooldown, auto-aim, hits, lives, respawn, rounds, with fake players
import { press, release, win, doc } from './setup.mjs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from './fakes/three.mjs';

const { Paintball } = await import('../../Web/js/paintball.js');

const CAMPUS = { x: 842, z: 300, r: 110 };
const FRAME = 1 / 60;

// a fake controller manager (controllers.js) holding one player
function fakePlayer(x, z, heading, mode = 'person') {
  const ent = () => cm.entities[cm.activeMode];
  const cm = {
    activeMode: mode,
    entities: {},
    ground: 0,
    walls: [], // [{ minX, maxX, minZ, maxZ, maxY }]
    getActiveEntity: () => ent(),
    getGroundHeight: () => cm.ground,
    shotStopsAt: (px, py, pz) => cm.walls.some((w) => px > w.minX && px < w.maxX && pz > w.minZ && pz < w.maxZ && py < w.maxY),
    clearAt: () => true
  };
  for (const m of ['person', 'car', 'cyclist', 'helicopter', 'kayak']) {
    cm.entities[m] = { position: { x, y: 0, z }, heading, mesh: { visible: true } };
  }
  return { cm };
}

let scene, players, notices, respawns, pb;
function setup({ p1 = [842, 280, 0], p2 = [842, 330, Math.PI], start = true } = {}) {
  scene = new Scene();
  players = [fakePlayer(...p1), fakePlayer(...p2)];
  notices = [];
  respawns = [];
  pb = new Paintball({
    scene,
    players: () => players,
    // as main.js's paintRespawn: on foot, there, facing that way
    respawn: (i, x, z, heading) => {
      respawns.push({ i, x, z, heading });
      const cm = players[i].cm;
      cm.activeMode = 'person';
      Object.assign(cm.entities.person, { heading, position: { x, y: cm.ground, z } });
    },
    notice: (text, secs) => notices.push(text)
  });
  if (start) {
    pb.start();
    // put them back where the test wants them (start() respawns both somewhere random)
    place(0, ...p1); place(1, ...p2);
    respawns.length = 0;
    pb.update(FRAME); // the first frame, which notes what each player is in
    pb.safe = 0;
  }
}
function place(i, x, z, heading, y = 0) {
  const e = players[i].cm.getActiveEntity();
  e.position = { x, y, z };
  e.heading = heading;
}
function run(seconds, dt = FRAME, enabled = true) {
  for (let t = 0; t < seconds - 1e-9; t += dt) pb.update(dt, enabled);
}
// shots fired by player i so far: counted by the ball meshes put in the scene
function ballsOf(i) { return pb.root.children.filter((m) => m.material === pb.ballMats[i]).length; }
let fired;
function countShots() {
  fired = [0, 0];
  const push = pb.shots.push.bind(pb.shots);
  pb.shots.push = (s) => { fired[s.owner]++; return push(s); };
}

beforeEach(() => setup());
afterEach(() => pb.dispose());

test('start: five lives each, hearts shown, both respawned on foot', () => {
  setup({ start: false });
  pb.start();
  assert.deepEqual(pb.lives, [5, 5]);
  assert.equal(respawns.length, 2);
  for (const el of pb.hud) assert.equal(el.style.display, '');
  assert.equal(pb.hud[0].textContent, 'P1  ♥♥♥♥♥');
  assert.equal(pb.hud[1].textContent, 'P2  ♥♥♥♥♥');
  assert.match(notices[0], /Paintball/);
});

test('spawn spot: both at one spot in central campus, side by side 2 m apart, facing the same way', () => {
  for (let k = 0; k < 200; k++) {
    respawns.length = 0;
    pb.respawnBoth();
    const [a, b] = respawns;
    assert.equal(a.i, 0); assert.equal(b.i, 1);
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    assert.ok(Math.hypot(mid.x - CAMPUS.x, mid.z - CAMPUS.z) <= CAMPUS.r + 1e-9, 'the spot is within the campus circle');
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 2) < 1e-9, 'two metres apart');
    assert.equal(a.heading, b.heading, 'facing the same way');
    // the left player stands on the left of the way they face (right of heading h is (-cos h, sin h))
    const right = (b.x - a.x) * -Math.cos(a.heading) + (b.z - a.z) * Math.sin(a.heading);
    assert.ok(right > 1.99, 'right player to the right');
    assert.equal(pb.safe, 1.5);
  }
});

test('the spawn spot leaves room for both: clearAt is asked for 2.5 m', () => {
  const asked = [];
  players[0].cm.clearAt = (x, z, r) => { asked.push(r); return true; };
  pb.respawnBoth();
  assert.deepEqual(asked, [2.5]);
});

test('spawn spots avoid walls, and fall back to the Diag when nothing is clear', () => {
  // only the east half of campus is clear
  for (const p of players) p.cm.clearAt = (x) => x > CAMPUS.x;
  for (let k = 0; k < 50; k++) assert.ok(pb.freeSpot(players[0].cm).x > CAMPUS.x);
  for (const p of players) p.cm.clearAt = () => false;
  assert.deepEqual(pb.freeSpot(players[0].cm), { x: CAMPUS.x, z: CAMPUS.z });
});

test('each Shift fires only its own player\'s gun, every 0.3 s while held', () => {
  countShots();
  place(1, 900, 330, 0); // out of the way
  press('ShiftLeft');
  run(1);
  release('ShiftLeft');
  assert.equal(fired[1], 0);
  assert.ok(fired[0] >= 3 && fired[0] <= 4, `left fired ${fired[0]} in 1 s`);
  press('ShiftRight');
  run(1);
  release('ShiftRight');
  assert.ok(fired[1] >= 3 && fired[1] <= 4, `right fired ${fired[1]} in 1 s`);
});

test('no shots in a car, on a bike, in the helicopter or kayak', () => {
  countShots();
  for (const mode of ['car', 'cyclist', 'helicopter', 'kayak']) {
    players[0].cm.activeMode = mode;
    run(FRAME);
    press('ShiftLeft');
    run(0.5);
    release('ShiftLeft');
  }
  assert.equal(fired[0], 0);
});

test('Shift held while getting out of a car only fires once pressed again', () => {
  countShots();
  players[0].cm.activeMode = 'car';
  run(FRAME);
  press('ShiftLeft'); // the handbrake
  run(0.2);
  players[0].cm.activeMode = 'person'; // gets out still holding it
  run(0.5);
  assert.equal(fired[0], 0, 'held through getting out: no shot');
  release('ShiftLeft'); run(FRAME);
  press('ShiftLeft'); run(FRAME);
  assert.equal(fired[0], 1, 'pressed again: fires');
});

test('Shift is ignored while the map is open, for made-up events, and with Cmd; blur lets go', () => {
  countShots();
  press('ShiftLeft');
  run(0.5, FRAME, false);
  assert.equal(fired[0], 0, 'map open');
  release('ShiftLeft');
  press('ShiftLeft', { isTrusted: false }); run(0.2);
  press('ShiftLeft', { metaKey: true }); run(0.2);
  assert.equal(fired[0], 0);
  press('ShiftLeft'); win.dispatch('blur'); run(0.2);
  assert.equal(fired[0], 0, 'blur lets Shift go');
});

test('a shot facing the other player hits: one life lost, both respawn after 0.7 s', () => {
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  run(1.8);
  assert.deepEqual(pb.lives, [5, 4]);
  assert.equal(pb.hud[1].textContent, 'P2  ♥♥♥♥♡');
  assert.ok(notices.some((n) => /Player 2 hit · 4 lives left/.test(n)), notices.join(' | '));
  assert.equal(respawns.length, 2, 'both respawned');
});

test('the respawn waits 0.7 s, then 1.5 s of no hits', () => {
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  let t = 0;
  while (pb.pending === 0 && t < 2) { pb.update(FRAME); t += FRAME; }
  assert.ok(pb.pending > 0, 'a hit happened');
  run(0.6);
  assert.equal(respawns.length, 0, 'not yet');
  run(0.15);
  assert.equal(respawns.length, 2);
  assert.ok(pb.safe > 1.4);
  // a hit straight away doesn't count
  place(0, 842, 280, 0); place(1, 842, 290, Math.PI);
  pb.hit = () => assert.fail('hit while protected');
  press('ShiftLeft'); run(0.5); release('ShiftLeft');
});

test('one life each: two hits in the same moment count once', () => {
  // both fire at each other at once
  press('ShiftLeft'); press('ShiftRight'); run(FRAME); release('ShiftLeft'); release('ShiftRight');
  run(1.2);
  assert.equal(pb.lives[0] + pb.lives[1], 9, `lives ${pb.lives}`);
});

test('five hits: winner shown and a new round with five lives each', () => {
  for (let k = 0; k < 5; k++) {
    place(0, 842, 280, 0); place(1, 842, 320, Math.PI);
    pb.safe = 0;
    press('ShiftLeft'); run(FRAME); release('ShiftLeft');
    run(2);
  }
  assert.ok(notices.some((n) => n === 'Player 1 wins! New round'), notices.join(' | '));
  assert.deepEqual(pb.lives, [5, 5]);
  assert.equal(pb.hud[1].textContent, 'P2  ♥♥♥♥♥');
  assert.ok(notices.some((n) => /1 life left/.test(n)), 'singular at one life');
});

test('auto-aim reaches a player on a roof, and from a roof one below', () => {
  // (the ground under the shot is at 0; the one up high stands on a roof)
  for (const [shooterY, targetY] of [[0, 6], [6, 0]]) {
    setup();
    place(0, 842, 280, 0, shooterY); place(1, 842, 330, Math.PI, targetY);
    press('ShiftLeft'); run(FRAME); release('ShiftLeft');
    run(1.2);
    assert.equal(pb.lives[1], 4, `shooter at ${shooterY} m, target at ${targetY} m`);
    pb.dispose();
  }
  setup();
});

test('auto-aim reaches the helicopter up high', () => {
  players[1].cm.activeMode = 'helicopter';
  place(1, 842, 360, Math.PI, 20);
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  run(2);
  assert.equal(pb.lives[1], 4);
});

test('no auto-aim outside the cone: turned well away, the shot misses', () => {
  place(0, 842, 280, 0.8); // ~46 degrees off
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  assert.ok(Math.abs(pb.shots[0].vy + 9.8 * FRAME) < 1e-9, 'flat (only one frame of gravity)');
  run(2.5);
  assert.deepEqual(pb.lives, [5, 5]);
});

test('no auto-aim beyond 140 m', () => {
  place(1, 842, 430, Math.PI, 10);
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  assert.ok(Math.abs(pb.shots[0].vy + 9.8 * FRAME) < 1e-9, 'flat (only one frame of gravity)');
});

test('a wall between them stops the shot, with a splat', () => {
  players[0].cm.walls.push({ minX: 830, maxX: 860, minZ: 300, maxZ: 305, maxY: 10 });
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  run(1.2);
  assert.deepEqual(pb.lives, [5, 5]);
  assert.equal(pb.shots.length, 0);
  assert.equal(pb.splats.length, 1);
  const s = pb.splats[0].mesh.position;
  assert.ok(s.z > 299 && s.z < 306, `splat at z ${s.z}`);
});

test('the ground stops a shot', () => {
  place(0, 842, 280, Math.PI); // facing away, nothing to aim at
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  run(2.5);
  assert.equal(pb.shots.length, 0);
  assert.equal(pb.splats.length, 1);
  assert.ok(Math.abs(pb.splats[0].mesh.position.y - 0.02) < 1e-9);
});

test('at the slowest frame rate (dt capped at 0.05 s) a shot still can\'t pass through a player', () => {
  for (let z = 310; z <= 400; z += 7.3) {
    setup();
    place(1, 842, z, Math.PI);
    press('ShiftLeft'); run(0.05, 0.05); release('ShiftLeft');
    run(2.5, 0.05);
    assert.equal(pb.lives[1], 4, `missed at ${z - 280} m`);
    pb.dispose();
  }
  setup();
});

test('splats are capped at 40 and fade after 4 s', () => {
  place(0, 842, 280, Math.PI);
  place(1, 1500, 280, 0);
  press('ShiftLeft'); run(20); release('ShiftLeft');
  assert.ok(pb.splats.length <= 40);
  run(6.5); // (the last shots land up to 2.2 s after, then fade 4 s later)
  assert.equal(pb.splats.length, 0);
});

test('the gun shows only on foot, and only while the mode is on', () => {
  run(FRAME);
  assert.equal(pb.guns[0].visible, true);
  players[0].cm.activeMode = 'car';
  run(FRAME);
  assert.equal(pb.guns[0].visible, false);
  pb.stop();
  pb.placeGun(1, players[1].cm);
  assert.equal(pb.guns[1].visible, false);
});

test('stop clears shots, splats and hearts; update does nothing after', () => {
  press('ShiftLeft'); run(0.1); release('ShiftLeft');
  pb.splat(0, 0, 0, 0);
  pb.stop();
  assert.equal(pb.shots.length, 0); assert.equal(pb.splats.length, 0);
  assert.equal(pb.root.children.filter((m) => m.geometry === pb.ballGeo || m.geometry === pb.splatGeo).length, 0);
  for (const el of pb.hud) assert.equal(el.style.display, 'none');
  run(1);
  assert.equal(pb.shots.length, 0);
});

test('turning off mid-respawn and on again leaves hits counting', () => {
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  let t = 0;
  while (pb.pending === 0 && t < 2) { pb.update(FRAME); t += FRAME; }
  pb.stop();
  pb.start();
  place(0, 842, 280, 0); place(1, 842, 320, Math.PI);
  run(1.6);
  press('ShiftLeft'); run(FRAME); release('ShiftLeft');
  run(1.2);
  assert.deepEqual(pb.lives, [5, 4]);
});

test('without a second player nothing happens', () => {
  players = [];
  pb.update(FRAME);
  pb.respawnBoth();
});

test('dispose removes its listeners and hearts', () => {
  const before = win.count('keydown');
  pb.dispose();
  assert.equal(win.count('keydown'), before - 1);
  assert.ok(!doc.body.children.includes(pb.hud[0]));
  setup(); // for afterEach
});

// The city's scene doesn't update matrices by itself (main.js: matrixWorldAutoUpdate false), so anything paintball draws
// must hang off pb.root, which main.js adds to dynamicRoots. Meshes added straight to the scene never moved or showed.
test('guns, shots and splats all hang off one root group in the scene, none straight on the scene', () => {
  assert.ok(scene.children.includes(pb.root));
  assert.equal(scene.children.length, 1, 'only the root is on the scene');
  for (const g of pb.guns) assert.equal(g.parent, pb.root);
  press('ShiftLeft');
  for (let k = 0; k < 30; k++) pb.update(FRAME);
  release('ShiftLeft');
  assert.ok(ballsOf(0) + pb.splats.length > 0, 'something was fired');
  for (const s of pb.shots) assert.equal(s.mesh.parent, pb.root);
  for (const s of pb.splats) assert.equal(s.mesh.parent, pb.root);
});
