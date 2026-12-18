// Smoke test against a running room server (design.md §9).
//   npm run dev            (in one terminal: wrangler dev on :8787)
//   npm run test:smoke     (in another; SERVER=wss://… to test a deployed Worker)
// Uses Node's built-in WebSocket (Node 22+).

import assert from 'node:assert/strict';
import { FLAG, STATE_FRAME_BYTES, PROTOCOL_VERSION, MAX_PLAYERS } from '../src/protocol.js';

const SERVER = (process.env.SERVER || 'ws://localhost:8787').replace(/\/$/, '');
const HTTP = SERVER.replace(/^ws/, 'http');

function frame({ seq = 1, t = 0, x = 0, y = 0, z = 0, flags = 0, mode = 1 } = {}) {
  const b = new ArrayBuffer(STATE_FRAME_BYTES), v = new DataView(b);
  v.setUint16(0, seq, true); v.setUint32(2, t, true);
  v.setFloat32(6, x, true); v.setFloat32(10, y, true); v.setFloat32(14, z, true);
  v.setUint8(26, mode); v.setUint8(27, flags);
  return b;
}

class Client {
  constructor(room) {
    this.inbox = [];
    this.waiters = [];
    this.closed = null;
    this.ws = new WebSocket(`${SERVER}/room/${room}`);
    this.ws.binaryType = 'arraybuffer';
    this.ws.onmessage = (e) => this.push(typeof e.data === 'string' ? JSON.parse(e.data) : { t: 'binary', data: e.data });
    this.ws.onclose = (e) => { this.closed = e.code; this.push({ t: 'closed', code: e.code }); };
    this.open = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
  }
  push(m) {
    const i = this.waiters.findIndex((w) => w.test(m));
    if (i >= 0) this.waiters.splice(i, 1)[0].resolve(m); else this.inbox.push(m);
  }
  next(test, ms = 3000) {
    const pred = typeof test === 'string' ? (m) => m.t === test : test;
    const i = this.inbox.findIndex(pred);
    if (i >= 0) return Promise.resolve(this.inbox.splice(i, 1)[0]);
    return new Promise((resolve, reject) => {
      const w = { test: pred, resolve };
      this.waiters.push(w);
      setTimeout(() => { const j = this.waiters.indexOf(w); if (j >= 0) { this.waiters.splice(j, 1); reject(new Error('timed out waiting for ' + (typeof test === 'string' ? test : 'message'))); } }, ms);
    });
  }
  none(t, ms = 400) {
    return this.next(t, ms).then((m) => { throw new Error('unexpected ' + JSON.stringify(m)); }, () => true);
  }
  send(obj) { this.ws.send(typeof obj === 'object' && !(obj instanceof ArrayBuffer) ? JSON.stringify(obj) : obj); }
  async join(name, extra = {}) {
    await this.open;
    this.send({ t: 'join', name, look: { color: '#3a7' }, tier: 'desktop', v: PROTOCOL_VERSION, ...extra });
    this.welcome = await this.next('welcome');
    return this.welcome;
  }
  close() { try { this.ws.close(1000); } catch { /* closed */ } }
}

async function newRoom() {
  const r = await fetch(`${HTTP}/new`);
  assert.equal(r.status, 200);
  const { room } = await r.json();
  assert.match(room, /^[a-z2-7]{16}$/);
  return room;
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('health and routing', async () => {
  assert.equal((await fetch(`${HTTP}/`)).status, 200);
  assert.equal((await fetch(`${HTTP}/room/short`)).status, 400);
  assert.equal((await fetch(`${HTTP}/room/abcdefghijklmnop`)).status, 426);
  assert.equal((await fetch(`${HTTP}/nope`)).status, 404);
});

test('join, welcome, joined, frame relay, chat, ping', async () => {
  const room = await newRoom();
  const a = new Client(room), b = new Client(room);
  const wa = await a.join('Ann');
  assert.equal(wa.owner, wa.id);
  assert.match(wa.resume, /^[0-9a-f]{32}$/);
  assert.deepEqual(wa.players, []);
  const wb = await b.join('Bo');
  assert.equal(wb.players.length, 1);
  assert.equal(wb.players[0].name, 'Ann');
  assert.equal((await a.next('joined')).player.name, 'Bo');

  a.send(frame({ seq: 1, t: 1000, x: 10, z: 20 }));
  const got = await b.next('binary');
  assert.equal(got.data.byteLength, STATE_FRAME_BYTES + 2);
  const v = new DataView(got.data);
  assert.equal(v.getUint16(0, true), wa.id);
  assert.equal(v.getFloat32(2 + 6, true), 10);
  assert.equal(v.getFloat32(2 + 14, true), 20);
  await a.none('binary'); // never echoed to the sender

  a.send({ t: 'chat', text: '  hi\u0007 there ' });
  assert.equal((await b.next('chat')).text, 'hi there');
  assert.equal((await a.next('chat')).id, wa.id);

  a.send({ t: 'ping', c: 42 });
  const pong = await a.next('pong');
  assert.equal(pong.c, 42);
  assert.ok(pong.r >= 0);

  a.send({ t: 'away' });
  assert.equal((await b.next('away')).id, wa.id);

  b.close();
  assert.equal((await a.next('left')).id, wb.id);
  a.close();
});

test('newcomer gets existing players\' last frames', async () => {
  const room = await newRoom();
  const a = new Client(room);
  const wa = await a.join('Ann');
  a.send(frame({ seq: 1, t: 10, x: 5 }));
  await new Promise((r) => setTimeout(r, 150));
  const b = new Client(room);
  await b.join('Bo');
  const got = await b.next('binary');
  assert.equal(new DataView(got.data).getUint16(0, true), wa.id);
  a.close(); b.close();
});

test('speed check drops jumps unless teleport flag is set', async () => {
  const room = await newRoom();
  const a = new Client(room), b = new Client(room);
  await a.join('Ann'); await b.join('Bo');
  a.send(frame({ seq: 1, t: 1000, x: 0 }));
  await b.next('binary');
  a.send(frame({ seq: 2, t: 1066, x: 5000 })); // 75 km/s
  await b.none('binary');
  a.send(frame({ seq: 3, t: 1132, x: 5000, flags: FLAG.teleport }));
  const got = await b.next('binary');
  assert.equal(new DataView(got.data).getFloat32(2 + 6, true), 5000);
  a.close(); b.close();
});

test('resume keeps the id; old socket replaced', async () => {
  const room = await newRoom();
  const a = new Client(room), b = new Client(room);
  const wa = await a.join('Ann'); await b.join('Bo');
  a.close();
  assert.equal((await b.next('left')).id, wa.id);
  const a2 = new Client(room);
  const wa2 = await a2.join('Ann', { resume: wa.resume });
  assert.equal(wa2.id, wa.id);
  assert.equal((await b.next('joined')).player.id, wa.id);

  // same token while still connected: the older socket gets 4006 and the id carries over
  const a3 = new Client(room);
  const wa3 = await a3.join('Ann', { resume: wa2.resume });
  assert.equal(wa3.id, wa.id);
  assert.equal((await a2.next('closed')).code, 4006);
  a3.close(); b.close();
});

test('bad version → 4002, frame before join → 4003', async () => {
  const room = await newRoom();
  const a = new Client(room);
  await a.open;
  a.send({ t: 'join', name: 'Old', v: 999 });
  assert.equal((await a.next('closed')).code, 4002);
  const b = new Client(room);
  await b.open;
  b.send(frame());
  assert.equal((await b.next('closed')).code, 4003);
});

test('settings: only the owner can change them', async () => {
  const room = await newRoom();
  const a = new Client(room), b = new Client(room);
  await a.join('Ann'); await b.join('Bo');
  b.send({ t: 'settings', settings: { timeOfDay: 'night' } });
  await a.none('settings');
  a.send({ t: 'settings', settings: { timeOfDay: 'dusk', density: 0.5, bogus: 1 } });
  const s = await b.next('settings');
  assert.equal(s.settings.timeOfDay, 'dusk');
  assert.equal(s.settings.density, 0.5);
  assert.equal(s.settings.bogus, undefined);
  a.close(); b.close();
});

test('a taken train is relayed and named in a newcomer\'s welcome', async () => {
  const room = await newRoom();
  const a = new Client(room), b = new Client(room);
  const wa = await a.join('Ann'); await b.join('Bo');
  a.send({ t: 'train-taken', trainId: 'wolverine-351' });
  const got = await b.next('train-taken');
  assert.equal(got.trainId, 'wolverine-351'); assert.equal(got.id, wa.id);
  const c = new Client(room);
  const wc = await c.join('Cy');
  assert.equal(wc.players.find((p) => p.id === wa.id).train, 'wolverine-351');
  a.send({ t: 'train-freed', trainId: 'wolverine-351' });
  assert.equal((await c.next('train-freed')).trainId, 'wolverine-351');
  a.close(); b.close(); c.close();
});

test('paintball: shots and hits are relayed, health is kept for newcomers', async () => {
  const room = await newRoom();
  const a = new Client(room), b = new Client(room);
  const wa = await a.join('Ann'); const wb = await b.join('Bo');
  a.send({ t: 'shot', o: [1, 2, 3], v: [0, 1, 85] });
  const shot = await b.next('shot');
  assert.equal(shot.id, wa.id); assert.deepEqual(shot.v, [0, 1, 85]);
  a.send({ t: 'shot', o: [1, 2, 3], v: [0, 0, 9999] }); // too fast: dropped
  a.send({ t: 'hit', target: wb.id, at: [1, 2, 9] });
  const hit = await b.next('hit');
  assert.equal(hit.target, wb.id); assert.equal(hit.id, wa.id);
  b.send({ t: 'hp', hp: 75, by: wa.id });
  const hp = await a.next('hp');
  assert.equal(hp.hp, 75); assert.equal(hp.by, wa.id);
  const c = new Client(room);
  const wc = await c.join('Cy');
  assert.equal(wc.players.find((p) => p.id === wb.id).hp, 75);
  assert.equal(wc.players.find((p) => p.id === wa.id).hp, 100);
  a.close(); b.close(); c.close();
});

test(`room full at ${MAX_PLAYERS} → 4001`, async () => {
  const room = await newRoom();
  const clients = [];
  for (let i = 0; i < MAX_PLAYERS; i++) { const c = new Client(room); await c.join('P' + i); clients.push(c); }
  const extra = new Client(room);
  await extra.open;
  extra.send({ t: 'join', name: 'Late', v: PROTOCOL_VERSION });
  assert.equal((await extra.next('closed')).code, 4001);
  clients.forEach((c) => c.close());
});

let failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, '\n ', e.message); }
}
console.log(failed ? `${failed} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
