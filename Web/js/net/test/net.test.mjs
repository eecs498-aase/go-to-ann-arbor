// node --test Web/js/net/test   (plain ESM, no browser needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as client from '../protocol.js';
import * as server from '../../../../server/src/protocol.js';
import { createInterpBuffer } from '../interp.js';

test('client and server protocol constants match', () => {
  for (const key of Object.keys(server)) {
    if (typeof server[key] === 'function') continue;
    assert.deepEqual(client[key], server[key], key);
  }
  assert.equal(String(client.ROOM_ID), String(server.ROOM_ID));
});

test('frame round-trips through encode → relay → decode', () => {
  const buf = client.encodeFrame({ seq: 65535, t: 123456789, x: 1234.5, y: 12.25, z: -987.75, yaw: -2.5, pitch: 0.3, roll: -0.2, speed: 33.3, vy: -4.2, mode: 3, flags: client.FLAG.teleport | client.FLAG.boost });
  assert.equal(buf.byteLength, client.STATE_FRAME_BYTES);
  const relayed = new Uint8Array(client.RELAYED_FRAME_BYTES);
  relayed[0] = 7; relayed.set(new Uint8Array(buf), 2);
  const f = client.decodeRelayed(relayed.buffer);
  assert.equal(f.id, 7); assert.equal(f.seq, 65535); assert.equal(f.t, 123456789);
  assert.equal(f.x, 1234.5); assert.equal(f.y, 12.25); assert.equal(f.z, -987.75);
  assert.ok(Math.abs(f.yaw + 2.5) < 1e-3);
  assert.ok(Math.abs(f.pitch - 0.3) < 0.03 && Math.abs(f.roll + 0.2) < 0.03);
  assert.ok(Math.abs(f.speed - 33.3) < 0.01 && Math.abs(f.vy + 4.2) < 0.01);
  assert.equal(f.mode, 3); assert.equal(f.flags, client.FLAG.teleport | client.FLAG.boost);
  // and the server reads the same frame
  const s = server.readFrame(buf);
  assert.equal(s.x, 1234.5); assert.equal(s.flags, f.flags);
});

test('seqNewer handles wrap-around', () => {
  assert.ok(client.seqNewer(1, 0));
  assert.ok(client.seqNewer(0, 65535));
  assert.ok(!client.seqNewer(65535, 0));
  assert.ok(!client.seqNewer(5, 5));
});

const fr = (seq, t, x, extra = {}) => ({ seq, t, x, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, vy: 0, mode: 1, flags: 0, ...extra });

test('interpolates between frames, drops stale and duplicate ones', () => {
  const b = createInterpBuffer();
  assert.equal(b.sample(0), null);
  assert.ok(b.push(fr(1, 1000, 0), 0));
  assert.ok(b.push(fr(2, 1100, 10), 100));
  assert.ok(!b.push(fr(2, 1100, 99), 101)); // duplicate
  assert.ok(!b.push(fr(1, 1000, 99), 102)); // older
  assert.equal(b.sample(1050).x, 5);
  assert.equal(b.sample(1000).x, 0);
  assert.equal(b.sample(900).x, 0); // before the first: held
});

test('yaw interpolates the short way round', () => {
  const b = createInterpBuffer();
  b.push(fr(1, 0, 0, { yaw: 3.0 }), 0);
  b.push(fr(2, 100, 0, { yaw: -3.0 }), 100);
  const y = b.sample(50).yaw;
  assert.ok(Math.abs(Math.abs(y) - Math.PI) < 0.02, String(y));
});

test('extrapolates past the newest frame for at most 250 ms', () => {
  const b = createInterpBuffer();
  b.push(fr(1, 0, 0, { speed: 10, yaw: Math.PI / 2 }), 0); // heading +x
  assert.ok(Math.abs(b.sample(100).x - 1) < 1e-6);
  assert.ok(Math.abs(b.sample(5000).x - 2.5) < 1e-6);
});

test('teleport flag and long jumps snap instead of sliding', () => {
  const b = createInterpBuffer();
  b.push(fr(1, 0, 0), 0);
  b.push(fr(2, 100, 1000, { flags: client.FLAG.teleport }), 100);
  assert.equal(b.sample(50).x, 1000);
  const c = createInterpBuffer();
  c.push(fr(1, 0, 0), 0);
  c.push(fr(2, 100, 80), 100); // 80 m in one frame, no flag
  assert.equal(c.sample(50).x, 80);
});

test('delay adapts to the send rate and stays in 100–250 ms', () => {
  const b = createInterpBuffer();
  for (let i = 1; i < 60; i++) b.push(fr(i, i * 66, i), i * 66);
  assert.ok(b.delay >= 100 && b.delay <= 200, String(b.delay));
  const j = createInterpBuffer();
  for (let i = 1; i < 60; i++) j.push(fr(i, i * 66, i), i * 66 + (i % 2 ? 60 : 0));
  assert.ok(j.delay > b.delay && j.delay <= 250, String(j.delay));
});

test('roomIdFrom accepts a code or a link, and refuses anything else', async () => {
  const { roomIdFrom } = await import('../room-code.js');
  assert.equal(roomIdFrom(' QA5QEWORQ3YYZDQR '), 'qa5qeworq3yyzdqr');
  assert.equal(roomIdFrom('http://localhost:8137/?mpdebug=&room=qa5qeworq3yyzdqr'), 'qa5qeworq3yyzdqr');
  assert.equal(roomIdFrom('hello'), null);
  assert.equal(roomIdFrom(''), null);
});

test('driving into another player\'s car bounces this player off it', async () => {
  const { createRemotePhysics } = await import('../remote-physics.js');
  const reports = [];
  const car = { type: 'car', heading: 0, speed: 15, vx: 0, vz: 0, angularVel: 0, boxW: 0.86, boxL: 2.18, position: { x: 0, y: 0, z: 0 } };
  const cm = { activeMode: 'car', getActiveEntity: () => car, reportCollision: (...r) => reports.push(r) };
  // their car, standing still 6 m ahead, crosswise
  const players = new Map([[2, { leftAt: null, body: { x: 0, y: 0, z: 6, yaw: Math.PI / 2, mode: 'car', prevX: 0, prevZ: 6, vx: 0, vz: 0 } }]]);
  const physics = createRemotePhysics({ controllerManager: cm, players });
  physics.step(1 / 60); // (the first frame sets where it was)
  for (let i = 0; i < 30; i++) { car.position.z += car.speed / 60; physics.step(1 / 60); }
  assert.ok(car.position.z < 6 - 2.18 - 0.86 + 0.05, `stopped short of their car, at z ${car.position.z.toFixed(2)}`);
  assert.ok(car.speed < 15, 'slowed by the hit');
  assert.ok(reports.length > 0 && reports[0][2] === 'vehicle', 'heard as a crash into a car');
  // nobody's car is solid from a bridge above it
  players.get(2).body.y = 10;
  car.position.z = 3.5; car.speed = 5;
  physics.step(1 / 60);
  assert.equal(car.position.z, 3.5);
});

test('paintball: a ball hits a player on foot, a car only where it is, and nobody under a bridge', async () => {
  const { insideBody, shapeOf } = await import('../paint-shapes.js');
  const walker = { x: 10, y: 2, z: 5, yaw: 0, mode: 'person' };
  assert.ok(insideBody(walker, 10.2, 3.2, 5)); // the chest
  assert.ok(!insideBody(walker, 10.6, 3.2, 5)); // beside them
  assert.ok(!insideBody(walker, 10, 4.5, 5)); // over their head
  assert.ok(shapeOf('person').hurts && shapeOf('cyclist').hurts && !shapeOf('car').hurts);
  const car = { x: 0, y: 0, z: 0, yaw: Math.PI / 2, mode: 'car' }; // pointing along +x
  assert.ok(insideBody(car, 2, 1, 0)); // its nose
  assert.ok(!insideBody(car, 0, 1, 2)); // past its side
  assert.ok(!insideBody(car, 0, 2, 0)); // over its roof
  assert.equal(shapeOf('train'), null);
});
