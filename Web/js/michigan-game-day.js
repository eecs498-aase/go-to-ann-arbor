import * as THREE from 'three/webgpu';
import { load, save } from '../lamp-game.js';
import { townTime } from './town-clock.js';
import { createMichiganGameDayStadium, scoreAtHour, allHourAtSeconds, playAtHour, GAME_DAY_PLAYS } from './michigan-game-day-stadium.js';

// Pioneer uses the open southwest corner of W Stadium Blvd and S Main St; the other checkpoints use mapped parking.
const STOPS = [
  { id: 'pioneer', name: 'Pioneer High School', x: -192, z: 1758, tents: [[-18, -10], [10, -10]] },
  { id: 'golf', name: 'U-M Golf Course', x: 425.2, z: 1829.4, tents: [[-12, 14], [6, 16]] },
  { id: 'burns', name: 'Burns Park', x: 1785, z: 1588, tents: [[-34, -13], [-53, 6]] }
];
const SAVE_KEY = 'michiganGameDay';
const BLUE = 0x00274c, MAIZE = 0xffcb05;
const ANI = { x: -180, z: 1470 }; // open ground west of the stadium, off S Main St and Potter Ave
export const MICHIGAN_CAR_LOOK = Object.freeze({ kind: 'sports', hex: BLUE, style: 7, nos: true });
export const isMichiganRewardLook = (look) => look?.kind === MICHIGAN_CAR_LOOK.kind
  && look.hex === BLUE && (look.style & 7) === 7;
export const defaultPaintAfterGameDayReset = (look) => isMichiganRewardLook(look)
  ? { ...look, hex: MAIZE, style: 0 } : null;

export function gameDayPhase(hour) {
  if (hour < 9) return 'upcoming';
  if (hour < 12) return 'pregame';
  if (hour < 15.5) return 'live';
  return 'final';
}
export function gameDayPreviewHour(mode, elapsedSeconds, autoHour) {
  if (mode === 'all') return allHourAtSeconds(elapsedSeconds);
  if (mode === 'pregame') return 11;
  if (mode === 'live') return Math.min(16, 12 + Math.max(0, elapsedSeconds) / 50 * 3.5);
  if (mode === 'final') return 16;
  return autoHour;
}

export function createMichiganGameDay({ scene, groundHeight, getPlayer, getPerson, onReward, onResetReward, onNotice }) {
  const group = new THREE.Group();
  group.name = 'MichiganGameDayTailgates';
  scene.add(group);
  const geometries = new Set(), materials = new Set();
  const geometry = (g) => { geometries.add(g); return g; };
  const material = (hex) => { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92 }); materials.add(m); return m; };
  const blue = material(BLUE), maize = material(MAIZE), white = material(0xe9e9df), skin = material(0xc99870);
  const pole = geometry(new THREE.CylinderGeometry(0.075, 0.075, 2.7, 6));
  const roof = geometry(new THREE.ConeGeometry(5.5, 2.1, 4));
  const band = geometry(new THREE.BoxGeometry(7.4, 0.22, 0.35));
  const torso = geometry(new THREE.CylinderGeometry(0.28, 0.34, 1.2, 6));
  const head = geometry(new THREE.SphereGeometry(0.22, 6, 4));
  const ring = geometry(new THREE.TorusGeometry(4.5, 0.19, 5, 32));
  const beacon = geometry(new THREE.CylinderGeometry(0.13, 0.2, 2.2, 6));
  const cap = geometry(new THREE.SphereGeometry(0.37, 8, 6));
  const dummy = new THREE.Object3D();

  function mesh(g, m, x, y, z, parent = group) {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  function tent(parent, x, z, accent) {
    const y = groundHeight(x, z);
    const canopy = mesh(roof, accent ? maize : blue, x, y + 3.65, z, parent);
    canopy.rotation.y = Math.PI / 4;
    for (const dx of [-3.35, 3.35]) for (const dz of [-3.35, 3.35]) {
      mesh(pole, white, x + dx, groundHeight(x + dx, z + dz) + 1.35, z + dz, parent);
    }
    mesh(band, accent ? blue : maize, x, y + 2.8, z - 3.5, parent);
  }
  for (const [index, stop] of STOPS.entries()) {
    const site = new THREE.Group();
    site.name = `Tailgate ${stop.name}`;
    group.add(site);
    for (const [i, [dx, dz]] of stop.tents.entries()) tent(site, stop.x + dx, stop.z + dz, i === 1);
    const y = groundHeight(stop.x, stop.z);
    const checkpoint = mesh(ring, maize, stop.x, y + 0.16, stop.z, site);
    checkpoint.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const x = stop.x + side * 6.2, py = groundHeight(x, stop.z);
      mesh(beacon, blue, x, py + 1.1, stop.z, site);
      mesh(cap, maize, x, py + 2.3, stop.z, site);
    }
    // Five fans stand under each tent, with only two instanced draw calls per site.
    const count = 10;
    for (const [g, m, height] of [[torso, index % 2 ? maize : blue, 0.7], [head, skin, 1.48]]) {
      const fans = new THREE.InstancedMesh(g, m, count);
      for (let i = 0; i < count; i++) {
        const [tx, tz] = stop.tents[Math.floor(i / 5)];
        const [fx, fz] = [[-2, -1.4], [0, -1.4], [2, -1.4], [-1, 1.2], [1, 1.2]][i % 5];
        const x = stop.x + tx + fx;
        const z = stop.z + tz + fz;
        dummy.position.set(x, groundHeight(x, z) + height, z);
        dummy.rotation.set(0, (i * 2.4) % (2 * Math.PI), 0);
        dummy.updateMatrix();
        fans.setMatrixAt(i, dummy.matrix);
      }
      fans.instanceMatrix.needsUpdate = true;
      site.add(fans);
    }
  }

  // Ani stays by the Big House after the tailgates close, so earned visits can be redeemed later.
  const ani = new THREE.Group();
  ani.name = 'Ani';
  ani.position.set(ANI.x, groundHeight(ANI.x, ANI.z), ANI.z);
  scene.add(ani);
  mesh(geometry(new THREE.CylinderGeometry(0.28, 0.35, 0.95, 8)), blue, 0, 1.18, 0, ani);
  mesh(head, skin, 0, 1.88, 0, ani);
  mesh(geometry(new THREE.CylinderGeometry(0.27, 0.3, 0.18, 8)), maize, 0, 2.08, 0, ani);
  const limb = geometry(new THREE.CylinderGeometry(0.11, 0.12, 0.8, 6));
  for (const side of [-1, 1]) {
    mesh(limb, blue, side * 0.18, 0.42, 0, ani);
    mesh(limb, blue, side * 0.39, 1.24, 0, ani).rotation.z = side * 0.25;
  }
  mesh(geometry(new THREE.BoxGeometry(0.56, 0.14, 0.41)), maize, 0, 1.25, 0.23, ani);
  const stadium = createMichiganGameDayStadium(scene);

  const saved = load(SAVE_KEY);
  const valid = new Set(STOPS.map((s) => s.id));
  const visited = new Set((saved?.version === 1 || saved?.version === 2) && Array.isArray(saved.visited)
    ? saved.visited.filter((id) => valid.has(id)) : []);
  let unlocked = saved?.version === 2 && saved.unlocked === true;
  const saveQuest = () => save(SAVE_KEY, { version: 2, visited: [...visited], unlocked });
  const panel = document.getElementById('game-day-hud');
  const phaseText = document.getElementById('game-day-phase');
  const scorePanel = document.getElementById('game-day-scoreboard');
  const scoreStatus = document.getElementById('game-day-score-status');
  const scoreText = document.getElementById('game-day-score');
  const playText = document.getElementById('game-day-play');
  const countText = document.getElementById('game-day-count');
  const nextText = document.getElementById('game-day-next');
  const preview = document.getElementById('game-day-preview');
  const resetButton = document.getElementById('game-day-reset');
  const resetConfirm = document.getElementById('game-day-reset-confirm');
  const resetYes = document.getElementById('game-day-reset-yes');
  const resetCancel = document.getElementById('game-day-reset-cancel');
  const rows = STOPS.map((stop) => document.querySelector(`[data-game-day-stop="${stop.id}"]`));
  let override = preview?.value || 'auto';
  let phase = null, eventHour = 0, clockHour = 0, realMinuteKey = -1;
  let shownScore = -1, shownMinute = -1, shownPlay = -1, shownAction = '', nearAni = false, confirmingReset = false, previewDirty = false;
  let previewStartedAt = performance.now();
  const resetBlocked = new Set();
  function setConfirmingReset(on) {
    confirmingReset = on;
    if (resetConfirm) resetConfirm.hidden = !on;
    resetButton?.setAttribute('aria-expanded', String(on));
  }
  const onPreview = () => { override = preview.value; previewStartedAt = performance.now(); previewDirty = true; setConfirmingReset(false); };
  const onReset = () => {
    if (override !== 'all') return;
    setConfirmingReset(true);
    resetYes?.focus();
  };
  const onCancelReset = () => { setConfirmingReset(false); resetButton?.focus(); };
  const onConfirmReset = () => {
    if (override !== 'all' || !confirmingReset) return;
    visited.clear();
    unlocked = false;
    resetBlocked.clear();
    const at = getPlayer()?.position;
    if (at) for (const stop of STOPS) {
      if (Math.hypot(at.x - stop.x, at.z - stop.z) <= 4.8) resetBlocked.add(stop.id);
    }
    saveQuest();
    const paintRestored = onResetReward?.();
    setConfirmingReset(false);
    render();
    onNotice?.(paintRestored ? 'Game Day reset · default car paint restored'
      : 'Game Day visits and car unlock cleared', 3);
    resetButton?.focus();
  };
  preview?.addEventListener('change', onPreview);
  resetButton?.addEventListener('click', onReset);
  resetYes?.addEventListener('click', onConfirmReset);
  resetCancel?.addEventListener('click', onCancelReset);
  setConfirmingReset(false);

  function render() {
    const words = { upcoming: 'Starts at 9:00 AM', pregame: 'Pregame · 9:00 AM–noon', live: 'Michigan vs Ohio State · live', final: 'FINAL · Michigan vs Ohio State' };
    const hour = Math.floor(eventHour), minute = Math.floor((eventHour - hour) * 60);
    if (phaseText) phaseText.textContent = override === 'all'
      ? `ALL · ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} · ${words[phase]}` : words[phase];
    if (scorePanel) scorePanel.hidden = phase !== 'live' && phase !== 'final';
    if (scoreStatus) scoreStatus.textContent = phase === 'live' ? 'LIVE' : 'FINAL';
    if (scoreText) scoreText.textContent = `MICHIGAN ${shownScore} · OHIO STATE 0`;
    if (playText) {
      playText.hidden = phase !== 'live';
      if (shownPlay >= 0) playText.textContent = shownAction === 'celebrate'
        ? `Touchdown ${shownPlay + 1}/10 · ${GAME_DAY_PLAYS[shownPlay].name}`
        : shownAction === 'punt' ? 'Ohio State punts · three-and-out'
        : shownAction.startsWith('osu') ? `Ohio State · ${shownAction.slice(3)} down · three-and-out`
          : `Michigan ${shownPlay + 1}/10 · ${GAME_DAY_PLAYS[shownPlay].name}`;
    }
    if (countText) countText.textContent = `${visited.size}/3`;
    rows.forEach((row, i) => {
      if (!row) return;
      const done = visited.has(STOPS[i].id);
      row.classList.toggle('visited', done);
      row.querySelector('.game-day-check').textContent = done ? '✓' : `${i + 1}`;
    });
    if (nextText) {
      let message;
      if (nearAni) message = visited.size < 3 ? 'Ani: visit all three tailgates first'
        : unlocked ? 'Ani: press E to use your Michigan car' : 'Ani: press E to unlock your Michigan car';
      else if (unlocked) message = 'Michigan car unlocked · Ani can restore it near the Big House';
      else if (visited.size === 3) message = 'All stops visited · find Ani near the Big House';
      else if (phase === 'pregame') message = 'Visit each glowing checkpoint on foot or in a vehicle';
      else if (phase === 'upcoming') message = 'Tailgates open at 9:00 AM Ann Arbor time';
      else message = 'Tailgate visits resume at the next pregame';
      nextText.textContent = message;
    }
    if (panel) panel.dataset.phase = phase;
    if (resetButton) resetButton.hidden = override !== 'all';
    if (override !== 'all' && confirmingReset) setConfirmingReset(false);
  }

  function update() {
    const now = Date.now();
    const perfNow = performance.now();
    let changed = previewDirty;
    previewDirty = false;
    const minuteKey = Math.floor(now / 60000);
    if (minuteKey !== realMinuteKey) {
      realMinuteKey = minuteKey;
      clockHour = townTime('now', now).hour;
    }
    const autoHour = clockHour + (now % 60000) / 3600000;
    eventHour = gameDayPreviewHour(override, (perfNow - previewStartedAt) / 1000, autoHour);
    const next = gameDayPhase(eventHour);
    if (next !== phase) { phase = next; group.visible = phase === 'pregame'; changed = true; }
    const score = scoreAtHour(eventHour);
    if (score !== shownScore) { shownScore = score; changed = true; }
    const minute = Math.floor(eventHour * 60);
    if (override === 'all' && minute !== shownMinute) { shownMinute = minute; changed = true; }
    const play = playAtHour(eventHour);
    const action = play?.phase === 'osu' ? `osu${play.down}` : play?.phase ?? '';
    if ((play?.index ?? -1) !== shownPlay || action !== shownAction) {
      shownPlay = play?.index ?? -1; shownAction = action; changed = true;
    }
    stadium.update(eventHour, perfNow / 1000, override === 'final');
    if (changed) render();
    const close = personNearAni();
    if (close !== nearAni) { nearAni = close; render(); }
    if (phase !== 'pregame') return;
    const at = getPlayer();
    if (!at?.position) return;
    const { x, y, z } = at.position;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y)) return;
    for (const stop of STOPS) {
      if (resetBlocked.has(stop.id)) {
        if (Math.hypot(x - stop.x, z - stop.z) > 4.8) resetBlocked.delete(stop.id);
        continue;
      }
      if (visited.has(stop.id) || Math.hypot(x - stop.x, z - stop.z) > 4.8) continue;
      if (Math.abs(y - groundHeight(stop.x, stop.z)) > 3.5) continue;
      visited.add(stop.id);
      saveQuest();
      render();
    }
  }
  function personNearAni() {
    const p = getPerson?.()?.position;
    return !!p && Math.hypot(p.x - ANI.x, p.z - ANI.z) < 3.2
      && Math.abs(p.y - groundHeight(ANI.x, ANI.z)) < 2.5;
  }
  function tryInteract(e) {
    if (!personNearAni()) return false;
    if (e?.repeat) return true;
    if (visited.size < STOPS.length) { onNotice?.('Visit all three tailgates first', 2.5); return true; }
    if (!unlocked) { unlocked = true; saveQuest(); }
    const applied = onReward?.();
    onNotice?.(applied ? 'Michigan car unlocked · maize and blue!' : 'Your Michigan car is already ready', 3);
    render();
    return true;
  }
  update();
  return {
    update,
    tryInteract,
    dispose() {
      preview?.removeEventListener('change', onPreview);
      resetButton?.removeEventListener('click', onReset);
      resetYes?.removeEventListener('click', onConfirmReset);
      resetCancel?.removeEventListener('click', onCancelReset);
      group.removeFromParent();
      ani.removeFromParent();
      stadium.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
