// Multiplayer v1, wired into the game (design.md §5.5).
//
// Nothing goes over the network until the player starts or opens a room (?room=<id>), so single-player is
// unchanged. In a room: the local player is sent to the others, the others are drawn as smoothed ghosts, traffic
// lights and walk signals run on the shared room clock, and there's a player list and chat.

import { createConnection } from './connection.js';
import { createLocalSender } from './local-sender.js';
import { createRemotePlayers } from './remote-players.js';
import { createMultiplayerUI } from './ui.js';
import { leaveRoomClock, updateSignalShift } from './room-clock.js';
import { ROOM_ID } from './protocol.js';
import { roomIdFrom } from './room-code.js';
import { createRemotePhysics } from './remote-physics.js';
import { createPaintball } from './paintball.js';
import { FLAG } from './protocol.js';

// The room server on Cloudflare (server/, `npm run deploy`). Every page uses it, wherever the page is served from,
// so a room link works for anyone who opens it.
export const DEPLOYED_SERVER = 'wss://go-to-ann-arbor-rooms.go-to-ann-arbor-rooms.workers.dev';

const COLORS = ['#ff5a5f', '#ffb400', '#00a699', '#4fa3ff', '#a66cff', '#ff7ac6', '#7ed957', '#ff8c42'];
const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

function store(key, value) {
  try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch { return null; }
  return value;
}

function serverUrl() {
  return DEPLOYED_SERVER;
}

function randomRoomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => BASE32[b & 31]).join('');
}

function roomFromUrl() {
  const id = new URLSearchParams(location.search).get('room');
  return id && ROOM_ID.test(id) ? id : null;
}

function setRoomInUrl(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('room', id); else url.searchParams.delete('room');
  history.replaceState(history.state, '', url);
  return url.href;
}

// opts: scene, controllerManager, getDisplayMode, getCameraPosition, tier, and for the shared room settings
// getSettings() → { timeOfDay, weatherObs } here now, onSettings(settings) to show the room's; railways to share
// which trains players have taken
// cameraSystem, canvas: for the paintball marker's aim and mouse; cue(kind, at, k): a sound from the game's audio
export function initMultiplayer({ scene, controllerManager, getDisplayMode, getCameraPosition, cameraSystem = null, canvas = null, cue = () => {}, tier = 'desktop', railways = null, getSettings = () => ({}), onSettings = () => {}, onJoin }) {
  let name = store('mp-name') || 'Player ' + Math.floor(1000 + Math.random() * 9000);
  let color = store('mp-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
  store('mp-name', name); store('mp-color', color);

  let conn = null, sender = null, roomId = null;
  const info = new Map(); // id → { id, name, color, away }
  const remote = createRemotePlayers({ scene, getCameraPosition, controllerManager, tier });
  const cm = controllerManager;
  const physics = createRemotePhysics({ controllerManager, players: remote.players });
  // Paintball: tags counted here from the health the players send (0, and who hit them)
  function tagged(by, target) {
    const shooter = info.get(by), them = target === null ? info.get(conn?.id) : info.get(target);
    if (shooter) shooter.tags = (shooter.tags || 0) + 1;
    refreshList();
    if (target === null) ui.toast(`${shooter?.name || 'Someone'} tagged you out!`);
    else if (by === conn?.id) ui.toast(`You tagged ${them?.name || 'someone'} out!`);
    else ui.toast(`${shooter?.name || 'Someone'} tagged ${them?.name || 'someone'} out`);
  }
  const paint = createPaintball({
    scene, controllerManager, getDisplayMode, cameraSystem, canvas, remote, cue,
    getConn: () => (conn?.status === 'open' ? conn : null),
    getMyColor: () => color,
    onTagged: (by) => tagged(by, null)
  });
  const lookNow = () => ({ color, car: cm.carLook ? { kind: cm.carLook.kind, hex: cm.carLook.hex, style: cm.carLook.style ?? 0 } : undefined });
  let lookKey = JSON.stringify(lookNow()), lookCheckAt = 0;
  const amHost = () => !conn || conn.owner === conn.id;

  // The trains others are driving are theirs to draw: off the line here while they have them (railways.js)
  const remoteTrains = new Map(); // trainId → player id
  function trainTaken(trainId, by, on) {
    if (!railways?.setRemoteTaken || typeof trainId !== 'string') return;
    if (on) remoteTrains.set(trainId, by); else remoteTrains.delete(trainId);
    railways.setRemoteTaken(trainId, on);
  }
  function freeTrainsOf(id) {
    for (const [trainId, by] of [...remoteTrains]) if (by === id) trainTaken(trainId, id, false);
  }
  // ... and the ones this player takes go to them
  if (railways?.take && railways?.release) {
    const take = railways.take, release = railways.release;
    railways.take = (t, ...rest) => { const r = take(t, ...rest); conn?.send({ t: 'train-taken', trainId: t.name }); return r; };
    railways.release = (t, ...rest) => { const r = release(t, ...rest); conn?.send({ t: 'train-freed', trainId: t.name }); return r; };
  }

  // Room settings (the host's time of day and weather): weather observations are sent only while small
  function shareSettings(partial) {
    if (!conn || !amHost()) return;
    const settings = {};
    for (const [k, v] of Object.entries(partial)) {
      if (v === undefined) continue;
      if (k === 'weatherObs' && JSON.stringify(v ?? null).length > 700) continue;
      settings[k] = v;
    }
    if (Object.keys(settings).length) conn.send({ t: 'settings', settings });
  }

  const ui = createMultiplayerUI({
    getName: () => name,
    onName(next) {
      if (!next) return;
      name = next.slice(0, 20);
      store('mp-name', name);
      if (conn) ui.toast('Your new name shows next time you join.');
    },
    onStart() { start(); },
    onJoin(text) {
      const id = roomIdFrom(text);
      if (!text) return 'Type the room code first.';
      if (!id) return 'That isn’t a room code. It looks like qa5qeworq3yyzdqr.';
      join(id);
      return null;
    },
    onLeave() { leave(); },
    onChat(text) { conn?.send({ t: 'chat', text }); }
  });

  const colorOf = (look) => (typeof look?.color === 'string' ? look.color : '#4fa3ff');
  function refreshList() {
    ui.setPlayers([...info.values()].sort((a, b) => a.id - b.id), conn?.id, conn?.owner);
  }

  async function start() {
    const server = serverUrl();
    if (!server) { ui.setStatus('No multiplayer server is set up for this page yet.'); return; }
    let id = randomRoomId();
    try {
      const r = await fetch(server.replace(/^ws/, 'http') + '/new');
      if (r.ok) id = (await r.json()).room || id;
    } catch { /* offline or blocked: a room id made here works the same */ }
    join(id);
  }

  function join(id) {
    const server = serverUrl();
    if (!server) { ui.setStatus('No multiplayer server is set up for this page yet.'); ui.open(); return; }
    if (conn) leave();
    roomId = id;
    const link = setRoomInUrl(id);
    ui.setInRoom(true, link);
    ui.setStatus('Connecting…');
    conn = createConnection({ url: `${server}/room/${id}`, name, look: lookNow(), tier });
    sender = createLocalSender({ controllerManager, getDisplayMode, send: (buf) => conn?.sendFrame(buf), extraFlags: () => (paint.armed ? FLAG.armed : 0) });

    conn.on('status', (status, reason) => {
      ui.setStatus(status === 'open' ? '' : status === 'reconnecting' ? `Reconnecting…${reason ? ' (' + reason + ')' : ''}` : status === 'closed' && reason ? `Disconnected: ${reason}` : status === 'connecting' ? 'Connecting…' : '');
    });
    conn.on('welcome', (m) => {
      const tagsBefore = new Map([...info].map(([id, p]) => [id, p.tags || 0]));
      info.clear();
      info.set(m.id, { id: m.id, name, color, away: false, tags: tagsBefore.get(m.id) || 0 });
      for (const p of m.players) {
        info.set(p.id, { id: p.id, name: p.name, color: colorOf(p.look), away: p.away, tags: tagsBefore.get(p.id) || 0 });
        remote.add(p);
        if (p.train) trainTaken(p.train, p.id, true);
      }
      // anyone we drew before a reconnect who isn't here any more fades out, and their train goes back
      for (const id of remote.players.keys()) if (!info.has(id)) { remote.left(id); freeTrainsOf(id); }
      // the room's time of day and weather: the host's. A new room takes this player's; a room with some, theirs.
      const s = m.settings || {};
      if (m.owner === m.id && s.timeOfDay == null) shareSettings(getSettings());
      else onSettings(s);
      sender.teleport();
      refreshList();
      ui.toast(m.players.length ? `Joined a room with ${m.players.length} other${m.players.length === 1 ? '' : 's'}` : 'Room started. Send the link to a friend!');
      onJoin?.();
    });
    conn.on('joined', ({ player }) => {
      const known = info.has(player.id);
      info.set(player.id, { id: player.id, name: player.name, color: colorOf(player.look), away: player.away, tags: info.get(player.id)?.tags || 0 });
      remote.add(player);
      refreshList();
      if (!known) ui.toast(`${player.name} joined`);
    });
    conn.on('left', ({ id }) => {
      const p = info.get(id);
      info.delete(id);
      remote.left(id);
      freeTrainsOf(id);
      refreshList();
      if (p) ui.toast(`${p.name} left`);
    });
    conn.on('frame', (buf) => remote.frame(buf));
    conn.on('look', ({ id, look }) => { const p = info.get(id); if (p) p.color = colorOf(look); remote.look(id, look); refreshList(); });
    conn.on('away', ({ id }) => { const p = info.get(id); if (p) p.away = true; remote.setAway(id, true); refreshList(); });
    conn.on('back', ({ id }) => { const p = info.get(id); if (p) p.away = false; remote.setAway(id, false); refreshList(); });
    conn.on('owner', (id) => { refreshList(); if (id === conn?.id) ui.toast('You are the host now: the time of day is yours to set'); });
    conn.on('settings', (m) => { if (m.id !== conn?.id) onSettings(m.settings || {}); });
    conn.on('train-taken', (m) => trainTaken(m.trainId, m.id, true));
    conn.on('train-freed', (m) => trainTaken(m.trainId, m.id, false));
    // paintball
    conn.on('shot', (m) => paint.onShot(m));
    conn.on('hit', (m) => paint.onHit(m, conn?.id));
    conn.on('hp', (m) => {
      remote.setHp(m.id, m.hp);
      if (m.hp === 0 && Number.isInteger(m.by)) tagged(m.by, m.id);
    });
    conn.on('chat', ({ id, text }) => {
      const p = info.get(id);
      ui.chat(p?.name || 'Someone', text, p?.color || '#ccc');
    });
  }

  function leave() {
    conn?.close();
    conn = null; sender = null; roomId = null;
    info.clear();
    remote.clear();
    paint.reset();
    for (const trainId of [...remoteTrains.keys()]) trainTaken(trainId, null, false);
    leaveRoomClock();
    setRoomInUrl(null);
    ui.setInRoom(false);
    ui.setStatus('');
  }

  document.addEventListener('visibilitychange', () => {
    if (!conn) return;
    conn.send({ t: document.hidden ? 'away' : 'back' });
  });
  window.addEventListener('pagehide', () => conn?.close());

  // ?mpdebug: the pieces on window.__mp, for looking at them from the console
  if (new URLSearchParams(location.search).has('mpdebug')) {
    window.__mp = { remote, controllerManager, railways, remoteTrains, paint, get conn() { return conn; }, info };
  }

  const fromUrl = roomFromUrl();
  if (fromUrl) { join(fromUrl); }

  return {
    get inRoom() { return !!conn; },
    // outside a room, or the room's host: free to change the time of day
    get isHost() { return amHost(); },
    shareSettings,
    get roomId() { return roomId; },
    teleported() { sender?.teleport(); },
    tick(dt, elapsed) {
      updateSignalShift(elapsed);
      if (conn?.status === 'open') {
        sender?.tick();
        // a different car taken: the others see its paint and body
        const now = performance.now();
        if (now - lookCheckAt > 1000) {
          lookCheckAt = now;
          const key = JSON.stringify(lookNow());
          if (key !== lookKey) { lookKey = key; conn.setLook(lookNow()); }
        }
      }
      remote.update(dt);
      // other players are solid: this player bumps off them
      if (conn) physics.step(dt);
      paint.tick(dt, conn?.id ?? null);
    }
  };
}
