// Go To Ann Arbor multiplayer: one Durable Object per room (design.md §3).
//
// It relays players' StateFrames, keeps the room clock, settings and owner, and lets a dropped player resume their
// id. It runs no game simulation. It uses the WebSocket Hibernation API: whatever must survive a hibernation is in
// storage ('room', 'resume:<token>') or in each socket's attachment; the in-memory maps are caches only.

import { DurableObject } from 'cloudflare:workers';
import {
  PROTOCOL_VERSION, MAX_PLAYERS, MAX_JSON_BYTES, MAX_BINARY_BYTES, RESUME_MS, SILENCE_MS,
  STATE_FRAME_BYTES, RELAYED_FRAME_BYTES, FLAG, MAX_SPEED_MS, RATE, PAINT, readFrame
} from './protocol.js';

const OPEN = 1;
const ALARM_MS = 5000;
const CLOSE = { full: 4001, version: 4002, badJoin: 4003, abuse: 4004, silent: 4005, replaced: 4006 };
const SETTING_KEYS = ['timeOfDay', 'weatherObs', 'density'];

function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// three finite numbers, each within `max` of zero: a position or a velocity
function vec3(v, max) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) <= max) ? v.map((n) => Math.round(n * 100) / 100) : null;
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, max);
}

function jsonSize(value) {
  try { return JSON.stringify(value ?? null).length; } catch { return Infinity; }
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;               // { start, nextId, owner, settings }, mirrored in storage
    this.att = new WeakMap();       // ws → attachment (cache of ws.deserializeAttachment())
    this.lastFrame = new Map();     // id → Uint8Array (relayed form, 30 B)
    this.lastPos = new Map();       // id → { t, x, y, z }
    this.lastSeen = new Map();      // id → epoch ms
    this.buckets = new Map();       // id → { state, control, chat }
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get('room')) || null;
    });
  }

  // ---- sockets and attachments ----

  attachment(ws) {
    let a = this.att.get(ws);
    if (!a) {
      a = ws.deserializeAttachment() || { id: null, connectedAt: Date.now() };
      this.att.set(ws, a);
    }
    return a;
  }

  setAttachment(ws, a) {
    ws.serializeAttachment(a);
    this.att.set(ws, a);
  }

  joined(except) {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const a = this.attachment(ws);
      if (a.id !== null && !a.gone) out.push({ ws, a });
    }
    return out;
  }

  // where a player was in their last frame, or null
  positionOf(id) {
    return this.lastPos.get(id) || null;
  }

  send(ws, obj) {
    try { if (ws.readyState === OPEN) ws.send(JSON.stringify(obj)); } catch { /* closing */ }
  }

  broadcast(obj, except) {
    const text = JSON.stringify(obj);
    for (const { ws } of this.joined(except)) {
      try { if (ws.readyState === OPEN) ws.send(text); } catch { /* closing */ }
    }
  }

  roomMs() {
    return (Date.now() - this.room.start) >>> 0;
  }

  async loadRoom() {
    if (!this.room) {
      this.room = { start: Date.now(), nextId: 1, owner: null, settings: { timeOfDay: null, weatherObs: null, density: null } };
      await this.ctx.storage.put('room', this.room);
    }
    return this.room;
  }

  async ensureAlarm() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + ALARM_MS);
  }

  // Lets a player go: their id is kept for RESUME_MS under their token, and everyone else hears they left.
  async release(ws, a, { keepResume = true } = {}) {
    if (a.gone) return;
    a.gone = true;
    this.setAttachment(ws, a);
    if (a.id === null) return;
    if (keepResume && a.resume) {
      await this.ctx.storage.put('resume:' + a.resume, { id: a.id, name: a.name, look: a.look, until: Date.now() + RESUME_MS });
    }
    this.lastFrame.delete(a.id);
    this.lastPos.delete(a.id);
    this.lastSeen.delete(a.id);
    this.buckets.delete(a.id);
    this.broadcast({ t: 'left', id: a.id }, ws);
  }

  async kick(ws, code, reason, opts) {
    const a = this.attachment(ws);
    if (reason) this.send(ws, { t: 'error', code, message: reason });
    await this.release(ws, a, opts);
    try { ws.close(code, reason || ''); } catch { /* already closed */ }
  }

  // Token buckets; a player who keeps going far over the limit is disconnected (design.md §3.3).
  take(id, kind) {
    let b = this.buckets.get(id);
    if (!b) this.buckets.set(id, (b = {}));
    const [rate, burst] = RATE[kind];
    const now = Date.now();
    const k = b[kind] || (b[kind] = { tokens: burst, at: now, over: 0, overAt: now });
    k.tokens = Math.min(burst, k.tokens + ((now - k.at) / 1000) * rate);
    k.at = now;
    if (k.tokens >= 1) { k.tokens -= 1; return 'ok'; }
    if (now - k.overAt > 1000) { k.over = 0; k.overAt = now; }
    k.over++;
    return k.over > rate * 3 ? 'abuse' : 'drop';
  }

  // ---- HTTP entry: the Worker forwards the WebSocket upgrade here ----

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket upgrade', { status: 426 });
    await this.loadRoom();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    this.setAttachment(server, { id: null, connectedAt: Date.now() });
    await this.ensureAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---- messages ----

  async webSocketMessage(ws, message) {
    const a = this.attachment(ws);
    if (a.gone) return;
    if (a.id !== null) this.lastSeen.set(a.id, Date.now());

    if (typeof message !== 'string') return this.onBinary(ws, a, message);

    if (message.length > MAX_JSON_BYTES) return;
    let msg;
    try { msg = JSON.parse(message); } catch { return; }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;

    if (a.id === null) {
      if (msg.t === 'join') return this.onJoin(ws, a, msg);
      return this.kick(ws, CLOSE.badJoin, 'join first', { keepResume: false });
    }

    const kind = msg.t === 'chat' ? 'chat' : msg.t === 'shot' || msg.t === 'hit' || msg.t === 'hp' ? 'paint' : 'control';
    const verdict = this.take(a.id, kind);
    if (verdict === 'abuse') return this.kick(ws, CLOSE.abuse, 'too many messages');
    if (verdict === 'drop') return;

    switch (msg.t) {
      case 'ping':
        return this.send(ws, { t: 'pong', c: msg.c, r: this.roomMs() });
      case 'chat': {
        const text = cleanText(msg.text, 200);
        if (text) this.broadcast({ t: 'chat', id: a.id, text });
        return;
      }
      case 'look': {
        if (jsonSize(msg.look) > 256) return;
        a.look = msg.look ?? null;
        this.setAttachment(ws, a);
        return this.broadcast({ t: 'look', id: a.id, look: a.look }, ws);
      }
      case 'away':
      case 'back':
        a.away = msg.t === 'away';
        this.setAttachment(ws, a);
        return this.broadcast({ t: msg.t, id: a.id }, ws);
      case 'train-taken':
      case 'train-freed': {
        const trainId = cleanText(String(msg.trainId ?? ''), 32);
        if (!trainId) return;
        // kept with the player, so a newcomer's welcome says which trains are taken (and leaving frees it)
        a.train = msg.t === 'train-taken' ? trainId : null;
        this.setAttachment(ws, a);
        return this.broadcast({ t: msg.t, id: a.id, trainId }, ws);
      }
      case 'settings':
        return this.onSettings(ws, a, msg);
      // Paintball: shots for the others to see fly; a hit the shooter's game saw, for the one it hit (whose game takes
      // the damage) and the rest; and a player's health, as their own game has it
      case 'shot': {
        const o = vec3(msg.o, 1e5), v = vec3(msg.v, PAINT.ballSpeed * 1.5);
        if (o && v) this.broadcast({ t: 'shot', id: a.id, o, v }, ws);
        return;
      }
      case 'hit': {
        const target = Number(msg.target), at = vec3(msg.at, 1e5);
        if (!Number.isInteger(target) || target === a.id || !at) return;
        const them = this.joined().find((o) => o.a.id === target);
        if (!them) return;
        // (from out of range: their last positions say no)
        const mine = this.positionOf(a.id), theirs = this.positionOf(target);
        if (mine && theirs && Math.hypot(mine.x - theirs.x, mine.y - theirs.y, mine.z - theirs.z) > PAINT.maxRange + 60) return;
        return this.broadcast({ t: 'hit', id: a.id, target, at }, ws);
      }
      case 'hp': {
        const hp = Number(msg.hp), by = msg.by == null ? null : Number(msg.by);
        if (!Number.isInteger(hp) || hp < 0 || hp > PAINT.maxHp) return;
        a.hp = hp;
        this.setAttachment(ws, a);
        return this.broadcast({ t: 'hp', id: a.id, hp, by: Number.isInteger(by) ? by : null }, ws);
      }
      default:
        return;
    }
  }

  async onJoin(ws, a, msg) {
    if (msg.v !== PROTOCOL_VERSION) return this.kick(ws, CLOSE.version, 'protocol version ' + PROTOCOL_VERSION + ' required', { keepResume: false });
    const name = cleanText(msg.name, 20);
    if (!name) return this.kick(ws, CLOSE.badJoin, 'a name is required', { keepResume: false });
    const look = msg.look ?? null;
    if (jsonSize(look) > 256) return this.kick(ws, CLOSE.badJoin, 'look too large', { keepResume: false });

    const room = await this.loadRoom();
    const now = Date.now();
    let id = null;

    // Resume: from a dropped connection's record, or by taking over a still-open socket with the same token.
    if (typeof msg.resume === 'string' && /^[0-9a-f]{32}$/.test(msg.resume)) {
      for (const other of this.joined(ws)) {
        if (other.a.resume === msg.resume) {
          id = other.a.id;
          other.a.gone = true; // same player continues: no 'left'
          this.setAttachment(other.ws, other.a);
          this.send(other.ws, { t: 'error', code: CLOSE.replaced, message: 'opened elsewhere' });
          try { other.ws.close(CLOSE.replaced, 'opened elsewhere'); } catch { /* closed */ }
        }
      }
      if (id === null) {
        const rec = await this.ctx.storage.get('resume:' + msg.resume);
        if (rec && rec.until > now) id = rec.id;
        await this.ctx.storage.delete('resume:' + msg.resume);
      }
    }

    const others = this.joined(ws);
    if (others.length >= MAX_PLAYERS) return this.kick(ws, CLOSE.full, 'room full', { keepResume: false });

    if (id === null || others.some((o) => o.a.id === id)) {
      const taken = new Set(others.map((o) => o.a.id));
      do {
        id = room.nextId;
        room.nextId = room.nextId >= 0xffff ? 1 : room.nextId + 1;
      } while (taken.has(id));
    }
    if (room.owner === null) room.owner = id;
    await this.ctx.storage.put('room', room);

    const resume = hex(crypto.getRandomValues(new Uint8Array(16)));
    const player = { id, name, look, resume, away: false, joinedAt: now, connectedAt: a.connectedAt };
    this.setAttachment(ws, player);
    this.lastSeen.set(id, now);

    const pub = (p) => ({ id: p.id, name: p.name, look: p.look, away: !!p.away, train: p.train || null, hp: p.hp ?? PAINT.maxHp });
    this.send(ws, {
      t: 'welcome', id, resume, owner: room.owner, roomStart: room.start, roomMs: this.roomMs(),
      settings: room.settings, players: others.map((o) => pub(o.a))
    });
    for (const o of others) {
      const frame = this.lastFrame.get(o.a.id);
      if (frame) try { ws.send(frame); } catch { /* closing */ }
    }
    this.broadcast({ t: 'joined', player: pub(player) }, ws);
  }

  async onSettings(ws, a, msg) {
    const room = this.room;
    if (a.id !== room.owner || !msg.settings || typeof msg.settings !== 'object') return;
    for (const key of SETTING_KEYS) {
      if (!(key in msg.settings)) continue;
      const value = msg.settings[key];
      if (key === 'density' && value !== null && !(typeof value === 'number' && value >= 0 && value <= 2)) continue;
      if (key === 'timeOfDay' && value !== null && typeof value !== 'string' && typeof value !== 'number') continue;
      if (jsonSize(value) > 768) continue;
      room.settings[key] = value;
    }
    await this.ctx.storage.put('room', room);
    this.broadcast({ t: 'settings', id: a.id, settings: room.settings });
  }

  onBinary(ws, a, message) {
    if (a.id === null) return this.kick(ws, CLOSE.badJoin, 'join first', { keepResume: false });
    const buf = message instanceof ArrayBuffer ? message : message.buffer;
    if (!buf || buf.byteLength > MAX_BINARY_BYTES) return;
    if (buf.byteLength !== STATE_FRAME_BYTES) return; // v1 only knows StateFrames

    const verdict = this.take(a.id, 'state');
    if (verdict === 'abuse') return this.kick(ws, CLOSE.abuse, 'too many frames');
    if (verdict === 'drop') return;

    const f = readFrame(buf);
    if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || !Number.isFinite(f.z)) return;
    const prev = this.lastPos.get(a.id);
    if (prev && !(f.flags & FLAG.teleport)) {
      const dt = (f.t - prev.t) >>> 0;
      if (dt >= 0x80000000) return; // older than the last frame
      const dist = Math.hypot(f.x - prev.x, f.y - prev.y, f.z - prev.z);
      if (dist / (Math.max(dt, 16) / 1000) > MAX_SPEED_MS) return;
    }
    this.lastPos.set(a.id, { t: f.t, x: f.x, y: f.y, z: f.z });

    const out = new Uint8Array(RELAYED_FRAME_BYTES);
    out[0] = a.id & 0xff;
    out[1] = a.id >> 8;
    out.set(new Uint8Array(buf), 2);
    this.lastFrame.set(a.id, out);
    for (const o of this.joined(ws)) {
      try { if (o.ws.readyState === OPEN) o.ws.send(out); } catch { /* closing */ }
    }
  }

  async webSocketClose(ws, code, reason) {
    await this.release(ws, this.attachment(ws));
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, reason); } catch { /* already closed */ }
  }

  async webSocketError(ws) {
    await this.release(ws, this.attachment(ws));
  }

  // ---- housekeeping: silence, expired resumes, owner hand-over ----

  async alarm() {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.attachment(ws);
      if (a.gone) continue;
      if (a.id === null) {
        if (now - a.connectedAt > SILENCE_MS) await this.kick(ws, CLOSE.silent, 'no join', { keepResume: false });
        continue;
      }
      if (!this.lastSeen.has(a.id)) this.lastSeen.set(a.id, now); // woke from hibernation: start counting now
      if (now - this.lastSeen.get(a.id) > SILENCE_MS) await this.kick(ws, CLOSE.silent, 'silent too long');
    }

    const pending = new Set();
    const records = await this.ctx.storage.list({ prefix: 'resume:' });
    const expired = [];
    for (const [key, rec] of records) {
      if (rec.until <= now) expired.push(key);
      else pending.add(rec.id);
    }
    if (expired.length) await this.ctx.storage.delete(expired);

    const live = this.joined();
    if (this.room && this.room.owner !== null && !live.some((o) => o.a.id === this.room.owner) && !pending.has(this.room.owner)) {
      this.room.owner = live.length ? Math.min(...live.map((o) => o.a.id)) : null;
      await this.ctx.storage.put('room', this.room);
      if (this.room.owner !== null) this.broadcast({ t: 'owner', id: this.room.owner });
    }

    if (this.ctx.getWebSockets().length || pending.size) await this.ctx.storage.setAlarm(now + ALARM_MS);
  }
}
