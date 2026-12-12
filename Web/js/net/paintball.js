// Paintball (spec.md): a marker in the player's hand on foot, a hopper of paintballs on top of it, a crosshair to aim
// with, and the paint where the balls land. In a room the others see the marker and the balls fly, and a ball that
// hits one of them takes a quarter of their health; four and they're out, back 5 s later with full health and paint.
//
// Who decides what: the shooter's game sees its ball hit someone and says so ('hit'); the one hit takes the damage
// in their own game and tells everyone their health ('hp'). The server only relays (server/src/room.js).
//
// Controls on foot: P takes the marker out or puts it away. With it out, left click or F fires (held: as fast as
// the marker goes), R reloads, the right mouse button held aims (the camera closes in). F and R are the marker's
// while it's out, not getting in or the music; taking a vehicle puts it away.

import * as THREE from 'three/webgpu';
import { PAINT } from './protocol.js';
import { polygonContains } from '../building-collision.js';
import { shapeOf, insideBody } from './paint-shapes.js';

const HOPPER = 20, RESERVE = 100, RELOAD_MS = 1500, OUT_MS = 5000, SHIELD_MS = 3000;
const G = 9.81, BALL_LIFE = 3, STEP = 0.25; // gravity, a ball's life (s), the collision step along its path (m)
const MAX_BALLS = 128, MAX_SPLATS = 240, SPLAT_LIFE = 90; // s
const GUN_GRIP = new THREE.Vector3(0, 0, 0), MUZZLE = new THREE.Vector3(0, 0.07, 0.5);

// The marker: a black body and barrel, a grip under it, a gas tank behind, and the hopper on top in the player's
// colour. Held at the grip (the group's origin), pointing along +Z.
function makeMarker(color) {
  const g = new THREE.Group();
  g.name = 'PaintballMarker';
  const dark = new THREE.MeshStandardNodeMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.6 });
  const metal = new THREE.MeshStandardNodeMaterial({ color: 0x8a9099, roughness: 0.3, metalness: 0.9 });
  const hopperMat = new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(color), roughness: 0.25, metalness: 0.05 });
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(0.055, 0.1, 0.32), dark, 0, 0.06, 0.06); // body
  add(new THREE.CylinderGeometry(0.017, 0.019, 0.34, 10), metal, 0, 0.075, 0.38, Math.PI / 2); // barrel
  add(new THREE.BoxGeometry(0.035, 0.12, 0.05), dark, 0, -0.03, 0, -0.25); // grip
  add(new THREE.BoxGeometry(0.012, 0.05, 0.04), metal, 0, 0.005, 0.06); // trigger guard
  add(new THREE.CylinderGeometry(0.034, 0.034, 0.2, 12), metal, 0, 0.04, -0.2, Math.PI / 2); // gas tank
  add(new THREE.CylinderGeometry(0.018, 0.022, 0.06, 10), dark, 0, 0.135, 0.06); // feed neck
  const hopper = add(new THREE.SphereGeometry(0.08, 14, 10), hopperMat, 0, 0.2, 0.04); // the hopper: the ammo on top
  hopper.scale.set(1, 0.85, 1.35);
  g.userData.hopper = hopper;
  g.visible = false;
  return g;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function createPaintball({ scene, controllerManager: cm, getDisplayMode, cameraSystem, canvas, remote, getConn, getMyColor, getName, cue = () => {}, onTagged = () => {} }) {
  // ---- state ----
  let armed = false, hopper = HOPPER, reserve = RESERVE, reloadUntil = 0, lastShot = -Infinity, firing = false;
  let hp = PAINT.maxHp, outUntil = 0, shieldUntil = 0, aiming = false, savedZoom = null;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), hand = new THREE.Vector3();

  // ---- the marker in this player's hand, and in the others' ----
  let myMarker = null, myMarkerColor = null;
  const theirMarkers = new Map(); // player id → marker

  // ---- paintballs in flight and the paint they leave: two instanced meshes, one draw each ----
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 8, 6), new THREE.MeshStandardNodeMaterial({ roughness: 0.25 }), MAX_BALLS);
  const splatMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  const splatMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.16, 12), splatMat, MAX_SPLATS);
  for (const m of [ballMesh, splatMesh]) {
    m.frustumCulled = false;
    m.count = 0;
    m.setColorAt(0, new THREE.Color(1, 1, 1)); // (the instance colours made now, so the material's shader has them)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
  }
  splatMesh.name = 'PaintSplats'; ballMesh.name = 'Paintballs';
  const balls = []; // { p, v, color, mine, age }
  const splats = []; // { p, n, color, at, sx, sy, spin, anchor (player id) or null, local offset }
  let splatNext = 0;
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
  const UP = new THREE.Vector3(0, 0, 1);

  // ---- the HUD: hopper and spare paint, health, the crosshair, a hit flash, the out notice ----
  const hud = el('div', 'pb-hud');
  hud.hidden = true;
  const ammo = el('div', 'pb-ammo');
  const ammoIcon = el('span', 'pb-ammo-icon');
  const ammoCount = el('b', 'pb-ammo-count');
  const ammoSpare = el('span', 'pb-ammo-spare');
  ammo.append(ammoIcon, ammoCount, ammoSpare);
  const health = el('div', 'pb-health');
  const healthFill = el('i');
  const healthText = el('span');
  health.append(healthFill, healthText);
  const keys = el('div', 'pb-keys', 'P put away · Click or F fire · R reload · Right-click aim');
  hud.append(ammo, health, keys);
  const cross = el('div', 'pb-cross');
  cross.hidden = true;
  const flash = el('div', 'pb-flash');
  const outNote = el('div', 'pb-out');
  outNote.hidden = true;
  document.body.append(hud, cross, flash, outNote);

  // just under the toolbar at the top, however many rows it wraps to
  function placeHud() {
    const bar = document.getElementById('hud-toolbar');
    const r = bar && !bar.closest('[hidden]') ? bar.getBoundingClientRect() : null;
    hud.style.top = `${Math.round(r && r.height ? r.bottom + 8 : 16)}px`;
  }
  window.addEventListener('resize', () => { if (!hud.hidden) placeHud(); });

  function drawHud() {
    const reloading = performance.now() < reloadUntil;
    ammoCount.textContent = reloading ? 'Reloading…' : String(hopper);
    ammoSpare.textContent = reloading ? '' : ` / ${reserve}`;
    ammo.classList.toggle('low', !reloading && hopper <= 5);
    healthFill.style.width = `${(hp / PAINT.maxHp) * 100}%`;
    health.classList.toggle('low', hp <= 25);
    healthText.textContent = `${hp}`;
  }

  // ---- out of the marker's way: what's typed into the page's fields ----
  const typing = (e) => e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
  const onFoot = () => getDisplayMode() === 'person' && cm.activeMode === 'person';

  function setArmed(on) {
    on = Boolean(on) && onFoot();
    if (on === armed) return;
    armed = on;
    hud.hidden = !on;
    if (on) placeHud();
    cross.hidden = !on;
    if (!on) { firing = false; setAiming(false); }
    drawHud();
  }

  function setAiming(on) {
    on = on && armed;
    if (on === aiming) return;
    aiming = on;
    cross.classList.toggle('aiming', on);
    if (!cameraSystem) return;
    if (on) { savedZoom = cameraSystem.zoomMultiplier; cameraSystem.zoomMultiplier = Math.max(0.45, (savedZoom ?? 1) * 0.5); }
    else if (savedZoom !== null) { cameraSystem.zoomMultiplier = savedZoom; savedZoom = null; }
  }

  function reload() {
    if (!armed || reserve <= 0 || hopper >= HOPPER || performance.now() < reloadUntil) return;
    reloadUntil = performance.now() + RELOAD_MS;
    drawHud();
    setTimeout(() => {
      const n = Math.min(HOPPER - hopper, reserve);
      hopper += n; reserve -= n;
      drawHud();
    }, RELOAD_MS);
  }

  // ---- input (capture: before the game's own keys) ----
  const onKeyDown = (e) => {
    if (typing(e) || e.repeat && e.code !== 'KeyF') return;
    if (e.code === 'KeyP') { setArmed(!armed); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!armed) return;
    if (e.code === 'KeyF') { firing = true; e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.code === 'KeyR') { reload(); e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const onKeyUp = (e) => {
    if (armed && e.code === 'KeyF') { firing = false; e.stopImmediatePropagation(); }
  };
  const onPointerDown = (e) => {
    if (!armed) return;
    if (e.button === 0) firing = true;
    else if (e.button === 2) { setAiming(true); e.preventDefault(); }
  };
  const onPointerUp = (e) => {
    if (e.button === 0) firing = false;
    else if (e.button === 2) setAiming(false);
  };
  const onContextMenu = (e) => { if (armed) e.preventDefault(); };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  canvas?.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointerup', onPointerUp, true);
  canvas?.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', () => { firing = false; setAiming(false); });

  // ---- what the crosshair is on: along the camera's ray, past this player, to the first player, wall or ground ----
  const ray = { o: new THREE.Vector3(), d: new THREE.Vector3() };
  function aimPoint(out) {
    const cam = cameraSystem?.camera;
    const me = cm.getActiveEntity()?.position;
    if (!cam || !me) return null;
    ray.o.copy(cam.position);
    cam.getWorldDirection(ray.d);
    // start level with this player, so nothing between the camera and them is aimed at
    const start = Math.max(0.5, ray.d.dot(v1.copy(me).sub(ray.o)) + 0.6);
    let near = null;
    for (let t = start; t < start + PAINT.maxRange; t += 0.5) {
      const x = ray.o.x + ray.d.x * t, y = ray.o.y + ray.d.y * t, z = ray.o.z + ray.d.z * t;
      for (const p of remote.players.values()) if (p.body && p.leftAt === null && insideBody(p.body, x, y, z)) { near = p; break; }
      if (near || y <= cm.personFloor(x, z) || solidAt(x, y, z)) { out.set(x, y, z); return { onPlayer: !!near }; }
    }
    out.copy(ray.d).multiplyScalar(start + PAINT.maxRange).add(ray.o);
    return { onPlayer: false };
  }

  // a building or other solid at (x, y, z), from the game's colliders (controllers.js nearColliders)
  function solidAt(x, y, z) {
    for (const c of cm.nearColliders(x, z, 1)) {
      if (y > c.maxY || (c.minY !== undefined && y < c.minY - 0.5)) continue;
      if (c.polygon ? polygonContains(c.polygon, x, z) : c.obb && Math.abs((x - c.obb.cx) * c.obb.cs - (z - c.obb.cz) * c.obb.sn) <= c.obb.hx && Math.abs((x - c.obb.cx) * c.obb.sn + (z - c.obb.cz) * c.obb.cs) <= c.obb.hz) return true;
    }
    return false;
  }

  // ---- firing ----
  const aimAt = new THREE.Vector3();
  function fire(now) {
    if (now < reloadUntil || now < outUntil || now - lastShot < PAINT.fireMs) return;
    if (hopper <= 0) { reload(); return; }
    const me = cm.getActiveEntity();
    if (!myMarker || !me) return;
    aimPoint(aimAt);
    // face where it's fired, so the marker points there
    me.heading = Math.atan2(aimAt.x - me.position.x, aimAt.z - me.position.z);
    poseMine(true);
    const muzzle = myMarker.localToWorld(v2.copy(MUZZLE));
    const d = v3.copy(aimAt).sub(muzzle);
    const dist = d.length();
    if (dist < 0.5) return;
    const v = d.multiplyScalar(PAINT.ballSpeed / dist);
    v.y += 0.5 * G * (dist / PAINT.ballSpeed); // (dropping on its way: aimed that much higher)
    lastShot = now;
    hopper--;
    shoot(muzzle, v, getMyColor(), true);
    getConn()?.send({ t: 'shot', o: [muzzle.x, muzzle.y, muzzle.z], v: [v.x, v.y, v.z] });
    cue('thud', muzzle, 0.12);
    drawHud();
    if (hopper === 0) reload();
  }

  function shoot(o, v, color, mine, shooter = null) {
    if (balls.length >= MAX_BALLS) balls.shift();
    balls.push({ p: new THREE.Vector3().copy(o), v: new THREE.Vector3().copy(v), color: new THREE.Color(color), mine, shooter, age: 0 });
  }

  // ---- paint ----
  function splat(p, n, color, anchor = null) {
    const s = splats[splatNext] || (splats[splatNext] = {});
    splatNext = (splatNext + 1) % MAX_SPLATS;
    s.p = (s.p || new THREE.Vector3()).copy(p).addScaledVector(n, 0.02);
    s.n = (s.n || new THREE.Vector3()).copy(n);
    s.color = (s.color || new THREE.Color()).set(color);
    s.at = performance.now();
    s.sx = 0.7 + Math.random() * 0.8; s.sy = 0.6 + Math.random() * 0.6; s.spin = Math.random() * Math.PI * 2;
    s.anchor = anchor;
    if (anchor) {
      const b = remote.players.get(anchor)?.body;
      if (!b) { s.anchor = null; return; }
      // kept in their frame: it moves and turns with them
      const dx = p.x - b.x, dz = p.z - b.z, sn = Math.sin(-b.yaw), cs = Math.cos(-b.yaw);
      s.lx = dx * cs + dz * sn; s.lz = -dx * sn + dz * cs; s.ly = p.y - b.y;
      const nx = n.x * cs + n.z * sn, nz = -n.x * sn + n.z * cs;
      s.lnx = nx; s.lnz = nz; s.lny = n.y;
    }
  }

  // ---- the others' paint, and getting hit ----
  function onShot(m) {
    const p = remote.players.get(m.id);
    if (!Array.isArray(m.o) || !Array.isArray(m.v)) return;
    shoot(v1.fromArray(m.o), v2.fromArray(m.v), p?.look?.color || '#ff5a5f', false, m.id);
  }

  function onHit(m, myId) {
    const shooter = remote.players.get(m.id);
    const color = shooter?.look?.color || '#ff5a5f';
    const at = v1.fromArray(m.at);
    // (a hit on someone else is already painted here: their ball flew here too)
    if (m.target === myId) return takeHit(m.id, color, at);
  }

  function takeHit(by, color, at) {
    const now = performance.now();
    if (hp <= 0 || now < shieldUntil || now < outUntil) return;
    hp = Math.max(0, hp - PAINT.damage);
    flash.style.setProperty('--paint', color);
    flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
    const me = cm.getActiveEntity();
    if (me?.position) cue('thud', me.position, 0.5);
    getConn()?.send({ t: 'hp', hp, by });
    drawHud();
    if (hp > 0) return;
    // out: down where they stand, knocked the way the ball came, and back in 5 s
    outUntil = now + OUT_MS;
    const dx = me ? me.position.x - at.x : 0, dz = me ? me.position.z - at.z : 0, k = 2.5 / (Math.hypot(dx, dz) || 1);
    if (cm.activeMode === 'person') cm.knockDown?.(dx * k, 1.6, dz * k, 0, 0.6);
    else if (cm.activeMode === 'cyclist') cm.throwRider?.(6, dx * k, dz * k);
    setArmed(false);
    onTagged(by, null); // (null: this player)
    outNote.textContent = `Tagged out by ${remote.players.get(by)?.name || 'someone'}`;
    outNote.hidden = false;
    hud.hidden = false;
    placeHud();
  }

  function respawn() {
    hp = PAINT.maxHp; hopper = HOPPER; reserve = RESERVE; reloadUntil = 0; outUntil = 0;
    shieldUntil = performance.now() + SHIELD_MS;
    outNote.hidden = true;
    getConn()?.send({ t: 'hp', hp });
    if (!armed) hud.hidden = true;
    if (onFoot()) setArmed(true);
    drawHud();
  }

  // ---- per frame ----
  function poseMine(force = false) {
    const me = cm.entities?.person, rig = me?.rig;
    if (!myMarker || !rig || !me.position) return;
    rig.handAt(1, hand);
    let pitch = 0;
    if (aiming || force) { cameraSystem?.camera?.getWorldDirection(v1); pitch = Math.asin(Math.max(-1, Math.min(1, v1.y))); }
    myMarker.position.copy(hand);
    myMarker.rotation.set(-pitch, me.heading || 0, 0, 'YXZ');
    myMarker.updateMatrixWorld(true);
  }

  function tick(dt, myId) {
    const now = performance.now();
    if (outUntil && now >= outUntil) respawn();
    if (armed && !onFoot()) setArmed(false);

    // this player's marker
    const color = getMyColor();
    if (armed && !myMarker) { myMarker = makeMarker(color); myMarkerColor = color; scene.add(myMarker); }
    if (myMarker && myMarkerColor !== color) { myMarker.userData.hopper.material.color.set(color); myMarkerColor = color; }
    if (myMarker) {
      myMarker.visible = armed;
      if (armed) {
        // aiming: turned to where the camera looks
        if (aiming) { cameraSystem?.camera?.getWorldDirection(v1); const me = cm.getActiveEntity(); if (me) me.heading = Math.atan2(v1.x, v1.z); }
        poseMine();
      }
    }
    if (armed && firing) fire(now);
    if (armed) cross.classList.toggle('on-player', !!aimPoint(v3)?.onPlayer);

    // the others' markers, in their hands when they're on foot with them out
    for (const [id, m] of theirMarkers) if (!remote.players.has(id)) { m.removeFromParent(); theirMarkers.delete(id); }
    for (const p of remote.players.values()) {
      const show = !!(p.body?.armed && p.model?.kind === 'person' && p.model.rig && p.leftAt === null);
      let m = theirMarkers.get(p.id);
      if (show && !m) { m = makeMarker(p.look?.color || '#ff5a5f'); scene.add(m); theirMarkers.set(p.id, m); }
      if (!m) continue;
      m.visible = show;
      if (!show) continue;
      p.model.rig.handAt(1, hand);
      m.position.copy(hand);
      m.rotation.set(0, p.body.yaw, 0, 'YXZ');
      m.updateMatrixWorld(true);
    }

    // the balls: on along their arcs, in short steps, till they hit someone, something or the ground
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.age += dt;
      const steps = Math.max(1, Math.ceil((b.v.length() * dt) / STEP));
      const h = dt / steps;
      let gone = b.age > BALL_LIFE;
      for (let s = 0; s < steps && !gone; s++) {
        b.v.y -= G * h;
        b.p.addScaledVector(b.v, h);
        const { x, y, z } = b.p;
        // a player: someone else's (this player's balls say whom they hit; the others' only paint them here)
        for (const p of remote.players.values()) {
          if (!p.body || p.leftAt !== null || p.id === b.shooter || !insideBody(p.body, x, y, z)) continue;
          v2.copy(b.v).normalize().negate();
          splat(b.p, v2, b.color, p.id);
          if (b.mine && shapeOf(p.body.mode)?.hurts) getConn()?.send({ t: 'hit', target: p.id, at: [x, y, z] });
          gone = true;
          break;
        }
        if (gone) break;
        // this player, by someone else's ball: it bursts on them (the shooter's game says if it hurt)
        if (!b.mine) {
          const me = cm.getActiveEntity();
          if (me?.position && insideBody({ x: me.position.x, y: me.position.y, z: me.position.z, yaw: me.heading || 0, mode: getDisplayMode() }, x, y, z)) { gone = true; break; }
        }
        // the ground, a roof or a wall
        const floor = cm.personFloor(x, z);
        if (y <= floor) { splat(v1.set(x, floor, z), v2.set(0, 1, 0), b.color); cue('thud', b.p, 0.05); gone = true; break; }
        if (solidAt(x, y, z)) {
          const hz = Math.hypot(b.v.x, b.v.z) || 1;
          splat(b.p, v2.set(-b.v.x / hz, 0, -b.v.z / hz), b.color);
          gone = true;
        }
      }
      if (gone) balls.splice(i, 1);
    }

    // draw the balls
    ballMesh.count = balls.length;
    tmpQ.identity(); tmpS.set(1, 1, 1);
    balls.forEach((b, i) => { tmpM.compose(b.p, tmpQ, tmpS); ballMesh.setMatrixAt(i, tmpM); ballMesh.setColorAt(i, b.color); });
    ballMesh.instanceMatrix.needsUpdate = true;
    if (ballMesh.instanceColor) ballMesh.instanceColor.needsUpdate = true;

    // draw the paint: dropped after SPLAT_LIFE, and with the player it's on (moved and turned with them)
    let n = 0;
    for (const s of splats) {
      if (!s?.p) continue;
      if (now - s.at > SPLAT_LIFE * 1000) continue;
      if (s.anchor) {
        const b = remote.players.get(s.anchor)?.body;
        if (!b || remote.players.get(s.anchor).leftAt !== null) continue;
        const sn = Math.sin(b.yaw), cs = Math.cos(b.yaw);
        s.p.set(b.x + s.lx * cs + s.lz * sn, b.y + s.ly, b.z - s.lx * sn + s.lz * cs);
        s.n.set(s.lnx * cs + s.lnz * sn, s.lny, -s.lnx * sn + s.lnz * cs);
      }
      tmpQ.setFromUnitVectors(UP, v1.copy(s.n).normalize());
      tmpQ.multiply(new THREE.Quaternion().setFromAxisAngle(UP, s.spin));
      tmpS.set(s.sx, s.sy, 1);
      tmpM.compose(s.p, tmpQ, tmpS);
      splatMesh.setMatrixAt(n, tmpM);
      splatMesh.setColorAt(n, tmpC.copy(s.color));
      n++;
    }
    splatMesh.count = n;
    splatMesh.instanceMatrix.needsUpdate = true;
    if (splatMesh.instanceColor) splatMesh.instanceColor.needsUpdate = true;

    // out: counting down to coming back
    if (outUntil) outNote.dataset.left = String(Math.ceil((outUntil - now) / 1000));
  }

  drawHud();

  return {
    get armed() { return armed; },
    get hp() { return hp; },
    get ammo() { return { hopper, reserve }; },
    setArmed, reload, tick, onShot, onHit, insideBody,
    // (for tests: fire as if the trigger were pulled now)
    fireNow() { if (armed) fire(performance.now() + PAINT.fireMs); },
    // left the room: full health and paint again, nothing in flight
    reset() { hp = PAINT.maxHp; hopper = HOPPER; reserve = RESERVE; outUntil = 0; outNote.hidden = true; balls.length = 0; drawHud(); for (const m of theirMarkers.values()) m.removeFromParent(); theirMarkers.clear(); }
  };
}
