import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { random, log } from '../lamp-game.js';
import { groundHeight, riverDepth, waterLevel, stadiumGround } from './terrain.js';
import { bowlSurface } from './stadium-shape.js';
import { roofHeightAt, isStadium } from './controllers.js';
import { isTypingInField } from './city-config.js';
import { TIER, XBOX } from './device-tier.js';
import {
  GUN, HYDRA, MISSILES, HELLFIRE_MODES, JAGM_MODES, SPIKE_MODES, STINGER_MODES,
  LOADOUTS, WEAPON_ORDER, WEAPON_READY, WEAPON_NAMES, armLoadout, DEFAULT_LOADOUT
} from './apache.js';
import { createApacheFlares } from './apache-flares.js';
import { createApacheMissiles } from './apache-missiles.js';

// The Apache's weapons (design.md 4, design-p2-p3-p4-fusion-zh.md): M230 chain gun, Hydra 70 rockets, AGM-114K/L
// Hellfire, AGM-179 JAGM, Spike NLOS (MITL missile camera), AIM-92 Stinger (IR + flare countermeasure), and M130 flares.
//
// Keys:
//   Tab / Shift+Tab : cycle weapons (GUN -> RKT -> MSL -> JAGM -> SPIKE -> ATA)
//   [ / ]           : burst / salvo / missile submode (L-LOFT, K-LOFT, DUAL/MMW/SAL, CAM/AUTO, SLAVE/BORE)
//   K / Left click  : fire (in Spike cam: optical terminal lock)
//   Right click / Enter : quick lock under crosshair (in Spike cam: optical terminal lock)
//   P               : laser designator on/off (with gentle LASE TRK auto-track assist)
//   U               : FCR radar mode (GTM -> ATM -> OFF)
//   Z / Shift+Z     : next / previous radar priority target
//   J               : dispense flares (hold for repeated salvos)
//   ;               : re-enter airborne Spike camera (or restore AUTO inside Spike cam)
//   Esc             : exit Spike missile camera back to prior view + zoom
//   \               : cycle preset loadout (while landed)

const LOW = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const MAX_ROUNDS = LOW ? 60 : 200;
const G = 9.8;
const DEG = Math.PI / 180;
const LOS_REACH = 4000;
const CLICK_MOVE = 6, CLICK_MS = 350;
const REARM_STILL = 3; // s on the ground, still

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += random(); return (s - 2) * 1.73; };

function createApacheWeapons({
  scene, cm, traffic, explosions, audio, canvas, notice = () => {},
  camera = () => null, enabled = () => true, radar = null,
  planes = () => null, cameraSystem = null
}) {
  for (const old of scene.children.filter((c) => c.name === 'ApacheWeapons')) {
    scene.remove(old);
    old.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  const group = new THREE.Group();
  group.name = 'ApacheWeapons';
  scene.add(group);

  // tracers: thin bright streaks, their front at the round, drawn added to what's behind
  const tracerMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  tracerMat.blending = THREE.AdditiveBlending;
  tracerMat.toneMapped = false;
  tracerMat.colorNode = vec3(1.0, 0.42, 0.12).mul(3.2);
  const tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), tracerMat, MAX_ROUNDS);
  tracers.frustumCulled = false;
  tracers.count = 0;
  // rockets: a slim olive body
  const rocketMat = new THREE.MeshStandardNodeMaterial({ color: 0x3d4030, roughness: 0.6, metalness: 0.3 });
  const rockets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1.4, 6).rotateX(Math.PI / 2), rocketMat, 64);
  rockets.frustumCulled = false;
  rockets.count = 0;
  group.add(tracers, rockets);

  const rounds = Array.from({ length: MAX_ROUNDS }, () => ({ live: false, kind: 'gun', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, n: 0, trailCarry: 0 }));
  let roundCursor = 0, roundSeq = 0;

  // --- the loadout and what's selected ------------------------------------------------------------------------------
  const state = {
    loadout: armLoadout(DEFAULT_LOADOUT),
    weapon: 'gun',
    burst: 1, // index into GUN.bursts
    salvo: 1, // index into HYDRA.salvos
    hellfireMode: 0, // index into HELLFIRE_MODES (default L-LOFT)
    jagmMode: 0, // index into JAGM_MODES (default DUAL)
    spikeMode: 0, // index into SPIKE_MODES (default CAM)
    stingerMode: 0, // index into STINGER_MODES (default SLAVE)
    laser: false,
    armed: false,
    // the line of sight: where it meets something, and its range from the helicopter (the LRF)
    los: { hit: false, x: 0, y: 0, z: 0, range: 0, what: '' },
    // laser designator with gentle LASE TRK auto-track assist (design-p2-p3-p4-fusion-zh.md 3.3A)
    laserTrack: { active: false, tracking: false, blocked: false, target: null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, offTimer: 0 },
    quickTarget: null, // target picked by Right-click / Enter when not in radar list
    gunLimit: false,
    rocketAz: 0,
    rocketEl: 0,
    rocketOk: false,
    // missile launch envelope evaluation for the HUD constraint box
    mslEnv: { canFire: false, loal: false, reason: '', label: '' },
    stillFor: 0,
    onFloor: false,
    shotsFired: 0
  };

  function ammo(weapon, subVariant = null) {
    return state.loadout.stations.reduce((n, s) => {
      if (s.weapon !== weapon) return n;
      if (subVariant && s.sub) return n + (s.sub[subVariant] ?? 0);
      return n + s.left;
    }, 0);
  }
  const carried = (weapon) => state.loadout.stations.some((s) => s.weapon === weapon);

  // --- what's in the way: the ground, water, buildings, vehicles, people, air targets -------------------------------
  const CELL = 32;
  const cells = new Map();
  const cellKey = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);
  function indexTargets(cx, cz) {
    for (const list of cells.values()) list.length = 0;
    const reach2 = 3000 * 3000;
    const add = (t) => {
      const k = cellKey(Math.floor(t.x / CELL), Math.floor(t.z / CELL));
      let list = cells.get(k);
      if (!list) cells.set(k, (list = []));
      list.push(t);
    };
    for (const list of [traffic?.cars, traffic?.buses]) {
      if (!list) continue;
      for (const v of list) {
        if (!(v.placed || v.out) || v.taken) continue;
        const dx = v.x - cx, dz = v.z - cz;
        if (dx * dx + dz * dz < reach2) { v._target = 1; add(v); }
      }
    }
    const peds = traffic?.peds;
    if (peds) for (const p of peds) {
      if (!p.placed) continue;
      const dx = p.x - cx, dz = p.z - cz;
      if (dx * dx + dz * dz < reach2) { p._target = 2; add(p); }
    }
  }
  const nearTargets = [];
  function targetsAlong(x0, z0, x1, z1) {
    nearTargets.length = 0;
    const pad = 8;
    for (let ix = Math.floor((Math.min(x0, x1) - pad) / CELL); ix <= Math.floor((Math.max(x0, x1) + pad) / CELL); ix++) {
      for (let iz = Math.floor((Math.min(z0, z1) - pad) / CELL); iz <= Math.floor((Math.max(z0, z1) + pad) / CELL); iz++) {
        const list = cells.get(cellKey(ix, iz));
        if (list) for (const t of list) nearTargets.push(t);
      }
    }
    return nearTargets;
  }

  let surfaceKind = 'ground';
  function surfaceAt(x, z, y) {
    const g = groundHeight(x, z);
    surfaceKind = 'ground';
    if (y - g > 6) return g;
    const bowl = bowlSurface(x, z);
    if (bowl !== null) return stadiumGround() + bowl;
    if (riverDepth(x, z) > 0.08) {
      const w = waterLevel(x, z);
      if (w != null && w > g) { surfaceKind = 'water'; return w; }
    }
    return g;
  }

  const slab = [0, 0];
  function segBox(x0, y0, z0, dx, dy, dz, minX, maxX, minY, maxY, minZ, maxZ) {
    let t0 = 0, t1 = 1;
    const axes = [[x0, dx, minX, maxX], [y0, dy, minY, maxY], [z0, dz, minZ, maxZ]];
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
      let a = (lo - o) / d, b = (hi - o) / d;
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) return null;
    }
    slab[0] = t0; slab[1] = t1;
    return slab;
  }

  const hit = { t: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, surface: 'ground', wall: null, what: '' };
  const colliderList = [];
  function sweep(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return null;
    let best = 1.01;
    const g0 = groundHeight(x0, z0), g1 = groundHeight(x1, z1);
    const clear = Math.min(y0, y1) - Math.max(g0, g1);
    if (clear < 25 + len * 0.1) {
      const n = Math.max(1, Math.ceil(len / 2.5));
      let lastT = 0, lastGap = y0 - surfaceAt(x0, z0, y0);
      if (lastGap <= 0) { best = 0; hit.surface = surfaceKind; }
      else {
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const y = y0 + dy * t;
          const gap = y - surfaceAt(x0 + dx * t, z0 + dz * t, y);
          if (gap <= 0) {
            best = lastT + (t - lastT) * (lastGap / Math.max(1e-6, lastGap - gap));
            hit.surface = surfaceKind;
            break;
          }
          lastT = t; lastGap = gap;
        }
      }
      if (best <= 1) { hit.nx = 0; hit.ny = 1; hit.nz = 0; hit.wall = null; hit.what = hit.surface; }
    }
    if (clear < 260) {
      const mx = x0 + dx * 0.5, mz = z0 + dz * 0.5;
      colliderList.length = 0;
      for (const c of cm.nearColliders(mx, mz, Math.hypot(dx, dz) * 0.5 + 2)) colliderList.push(c);
      for (const c of colliderList) {
        if (isStadium(c)) continue;
        const span = segBox(x0, y0, z0, dx, dy, dz, c.minX, c.maxX, c.minY ?? -1e4, c.maxY, c.minZ, c.maxZ);
        if (!span || span[0] >= best) continue;
        const a = span[0], b = Math.min(span[1], best);
        const step = Math.max(0.1 / len, Math.min(0.6 / len, (b - a) / 3));
        for (let t = a; t <= b + 1e-6; t += step) {
          const x = x0 + dx * t, y = y0 + dy * t, z = z0 + dz * t;
          const top = roofHeightAt(c, x, z);
          if (y > top || y < (c.minY ?? -1e4)) continue;
          best = t;
          const h = Math.hypot(dx, dz) || 1;
          if (y > top - 0.6 && dy < 0) { hit.nx = 0; hit.ny = 1; hit.nz = 0; } else { hit.nx = -dx / h; hit.ny = 0; hit.nz = -dz / h; }
          hit.surface = c.parked ? 'vehicle' : 'building';
          hit.wall = c.wall ?? null;
          hit.what = c.parked ? 'a parked car' : c.thin ? 'a tree or pole' : 'a building';
          break;
        }
      }
    }
    if (clear < 40) {
      for (const v of targetsAlong(x0, z0, x1, z1)) {
        const person = v._target === 2;
        const gy = v._gy ?? groundHeight(v.x, v.z);
        const yaw = (v.yaw ?? 0) + (v.yawOffset ?? 0), sn = Math.sin(yaw), cs = Math.cos(yaw);
        const ox = x0 - v.x, oz = z0 - v.z;
        const la0 = ox * sn + oz * cs, lc0 = ox * cs - oz * sn;
        const lda = dx * sn + dz * cs, ldc = dx * cs - dz * sn;
        const hl = person ? 0.3 : (v.halfL ?? 2.3), hw = person ? 0.3 : v.bus || v.big ? 1.3 : 0.95;
        const top = person ? 1.8 : v.bus || v.big ? 3.3 : 1.7;
        const span = segBox(lc0, y0 - gy, la0, ldc, dy, lda, -hw, hw, 0, top, -hl, hl);
        if (!span || span[0] >= best) continue;
        best = span[0];
        const h = Math.hypot(dx, dz) || 1;
        hit.nx = -dx / h; hit.ny = 0.3; hit.nz = -dz / h;
        hit.surface = person ? 'ground' : 'vehicle';
        hit.wall = null;
        hit.what = person ? 'someone' : v.bus ? 'a bus' : 'a car';
      }
    }
    // the police helicopter, while it's up
    const ph = traffic?.policeHeli;
    if (ph?.active && ph.position) {
      const cx = ph.position.x, cy = ph.position.y + 1.4, cz = ph.position.z, r = 5;
      const ox = x0 - cx, oy = y0 - cy, oz = z0 - cz;
      const t = Math.max(0, Math.min(1, -(ox * dx + oy * dy + oz * dz) / (len * len)));
      const ex = ox + dx * t, ey = oy + dy * t, ez = oz + dz * t;
      if (ex * ex + ey * ey + ez * ez < r * r && t < best) {
        best = t;
        hit.nx = -dx / len; hit.ny = -dy / len; hit.nz = -dz / len;
        hit.surface = 'air'; hit.wall = null; hit.what = 'the police helicopter';
      }
    }
    // made-up flights (`sim: true` only; never live OpenSky flights: design.md Q2)
    const flights = planes?.();
    if (flights) {
      for (const p of flights.values()) {
        if (!p.sim) continue;
        const isJet = p.kind === 'jet';
        const r = isJet ? 16 : 5.5;
        const ox = x0 - p.x, oy = y0 - p.y, oz = z0 - p.z;
        const t = Math.max(0, Math.min(1, -(ox * dx + oy * dy + oz * dz) / (len * len)));
        const ex = ox + dx * t, ey = oy + dy * t, ez = oz + dz * t;
        if (ex * ex + ey * ey + ez * ez < r * r && t < best) {
          best = t;
          hit.nx = -dx / len; hit.ny = -dy / len; hit.nz = -dz / len;
          hit.surface = 'air'; hit.wall = null; hit.what = isJet ? 'an aircraft' : 'a small plane';
        }
      }
    }
    if (best > 1) return null;
    hit.t = best;
    hit.x = x0 + dx * best; hit.y = y0 + dy * best; hit.z = z0 + dz * best;
    return hit;
  }

  // --- Flares (P4) & Guided Missiles (P3 + ASE) -----------------------------------------------------------------------
  const flares = createApacheFlares({ scene, explosions, audio });
  const missiles = createApacheMissiles({
    scene, cm, radar, flares, explosions, audio, sweep, traffic, planes, notice, cameraSystem
  });

  // --- input ---------------------------------------------------------------------------------------------------------
  globalThis.__apacheInput?.abort();
  const input = globalThis.__apacheInput = new AbortController();
  const signal = { signal: input.signal };
  let triggerHeld = false, triggerPressed = false, clickShots = 0;
  let flareHeld = false;
  const usable = (e) => e.isTrusted && !isTypingInField(e) && !cm.keysSuspended && !e.metaKey && !e.ctrlKey && !e.altKey && state.armed;

  window.addEventListener('keydown', (e) => {
    // Escape exits Spike missile camera first (unless a top-level popover/dialog is open)
    if (e.code === 'Escape' && missiles.isSpikeCam() && e.isTrusted && !document.querySelector('.popover.open, .modal.open')) {
      e.preventDefault();
      e.stopPropagation();
      missiles.exitSpikeCam(false);
      return;
    }
    if (!usable(e)) return;
    switch (e.code) {
      case 'KeyK':
        if (missiles.isSpikeCam()) {
          if (!e.repeat) missiles.spikeOpticalLock();
          break;
        }
        if (!triggerHeld) triggerPressed = true;
        triggerHeld = true;
        break;
      case 'Tab':
        e.preventDefault();
        if (!e.repeat && !missiles.isSpikeCam()) cycleWeapon(e.shiftKey ? -1 : 1);
        break;
      case 'BracketRight': case 'BracketLeft':
        if (!e.repeat && !missiles.isSpikeCam()) stepQuantity(e.code === 'BracketRight' ? 1 : -1);
        break;
      case 'KeyP':
        if (!e.repeat && !missiles.isSpikeCam()) {
          state.laser = !state.laser;
          if (!state.laser) { state.laserTrack.target = null; state.laserTrack.tracking = false; }
          log(`[apache] laser designator ${state.laser ? 'on' : 'off'}`);
        }
        break;
      case 'KeyU':
        if (!e.repeat && radar && !missiles.isSpikeCam()) {
          const mode = radar.cycleMode();
          notice(mode === 'off' ? 'Radar off' : mode === 'gtm' ? 'Radar: ground targets (GTM)' : 'Radar: air targets (ATM)', 1.5);
        }
        break;
      case 'KeyZ':
        if (!e.repeat && radar && !missiles.isSpikeCam()) {
          const t = e.shiftKey ? radar.prev() : radar.next();
          if (t) {
            state.quickTarget = null;
            if (t.src === 'heli') missiles.provokePolice();
            log(`[apache] radar target ${t.n}: ${radar.CLASSES[t.cls].name.toLowerCase()} at ${Math.round(t.range)} m`);
          }
        }
        break;
      case 'KeyJ':
        if (!e.repeat) flares.trigger(notice);
        flareHeld = true;
        break;
      case 'Enter':
        if (!e.repeat) {
          if (missiles.isSpikeCam()) missiles.spikeOpticalLock();
          else quickLockUnderCrosshair();
        }
        break;
      case 'Semicolon':
        if (!e.repeat) {
          if (missiles.isSpikeCam()) {
            missiles.spikeSetAuto();
            notice('SPIKE: AUTO', 1.0);
          } else if (!missiles.reenterSpikeCam()) {
            notice('No Spike missile in flight', 1.2);
          }
        }
        break;
      case 'Backslash':
        if (!e.repeat && !missiles.isSpikeCam()) nextLoadout();
        break;
    }
  }, { ...signal, capture: true });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyK') triggerHeld = false;
    if (e.code === 'KeyJ') flareHeld = false;
  }, signal);
  window.addEventListener('blur', () => { triggerHeld = false; flareHeld = false; spikePointer = null; }, signal);

  // Pointer controls:
  // - In normal flight: short Left click fires; short Right click quick-locks under crosshair.
  // - In Spike missile camera: Left drag steers MITL; short Left/Right click sets optical lock; Wheel zooms FOV.
  let down = null, rightDown = null, spikePointer = null;
  canvas?.addEventListener('contextmenu', (e) => {
    if (state.armed) e.preventDefault();
  }, signal);
  canvas?.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || !state.armed) return;
    if (e.button === 0) {
      down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      if (missiles.isSpikeCam()) {
        spikePointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
    } else if (e.button === 2) {
      rightDown = { x: e.clientX, y: e.clientY, t: performance.now() };
    }
  }, signal);
  canvas?.addEventListener('pointermove', (e) => {
    if (!spikePointer || e.pointerId !== spikePointer.id) return;
    const dx = e.clientX - spikePointer.x, dy = e.clientY - spikePointer.y;
    spikePointer.x = e.clientX; spikePointer.y = e.clientY;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= CLICK_MOVE) down.moved = true;
    if (missiles.isSpikeCam()) missiles.spikeDrag(dx, dy);
  }, signal);
  canvas?.addEventListener('pointerup', (e) => {
    if (spikePointer && e.pointerId === spikePointer.id) {
      if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      spikePointer = null;
    }
    if (e.button === 0 && down) {
      const click = !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < CLICK_MOVE && performance.now() - down.t < CLICK_MS;
      down = null;
      if (click && state.armed) {
        if (missiles.isSpikeCam()) missiles.spikeOpticalLock();
        else clickShots++;
      }
    } else if (e.button === 2 && rightDown) {
      const click = Math.hypot(e.clientX - rightDown.x, e.clientY - rightDown.y) < CLICK_MOVE * 1.5 && performance.now() - rightDown.t < CLICK_MS + 100;
      rightDown = null;
      if (click && state.armed) {
        if (missiles.isSpikeCam()) missiles.spikeOpticalLock();
        else quickLockUnderCrosshair();
      }
    }
  }, signal);
  canvas?.addEventListener('wheel', (e) => {
    if (!state.armed || !missiles.isSpikeCam()) return;
    e.preventDefault();
    missiles.spikeWheel(e.deltaY);
  }, { ...signal, passive: false });

  function cycleWeapon(step) {
    const i0 = WEAPON_ORDER.indexOf(state.weapon);
    for (let k = 1; k <= WEAPON_ORDER.length; k++) {
      const w = WEAPON_ORDER[(i0 + step * k + WEAPON_ORDER.length * 2) % WEAPON_ORDER.length];
      if (carried(w) && WEAPON_READY.has(w)) {
        state.weapon = w;
        burstLeft = 0; salvoLeft = 0;
        log(`[apache] ${WEAPON_NAMES[w]} selected, ${ammo(w)} left`);
        return;
      }
    }
  }

  function nextLoadout() {
    if (!state.onFloor) { notice('Land to change the loadout', 1.5); return; }
    const keys = Object.keys(LOADOUTS);
    state.loadout = armLoadout(keys[(keys.indexOf(state.loadout.key) + 1) % keys.length]);
    flares.rearm();
    cm.entities.helicopter.apache?.setLoadout(state.loadout);
    if (!carried(state.weapon)) state.weapon = 'gun';
    burstLeft = 0; salvoLeft = 0;
    notice(`Loadout: ${state.loadout.name}`, 2);
    log(`[apache] loadout ${state.loadout.name}`);
  }

  function stepQuantity(step) {
    if (state.weapon === 'gun') state.burst = Math.max(0, Math.min(GUN.bursts.length - 1, state.burst + step));
    else if (state.weapon === 'hydra') state.salvo = Math.max(0, Math.min(HYDRA.salvos.length - 1, state.salvo + step));
    else if (state.weapon === 'hellfire') state.hellfireMode = (state.hellfireMode + step + HELLFIRE_MODES.length) % HELLFIRE_MODES.length;
    else if (state.weapon === 'jagm') state.jagmMode = (state.jagmMode + step + JAGM_MODES.length) % JAGM_MODES.length;
    else if (state.weapon === 'spike') state.spikeMode = (state.spikeMode + step + SPIKE_MODES.length) % SPIKE_MODES.length;
    else if (state.weapon === 'stinger') state.stingerMode = (state.stingerMode + step + STINGER_MODES.length) % STINGER_MODES.length;
  }

  // Right-click / Enter: lock nearest visible entity within ±6° of camera crosshair
  function quickLockUnderCrosshair() {
    const cam = camera();
    const h = cm.entities.helicopter;
    if (!cam || !h || !radar) return;
    cam.getWorldDirection(camDir);
    const ox = h.position.x, oy = h.position.y + 1.6, oz = h.position.z;
    const found = radar.findInCone(ox, oy, oz, camDir.x, camDir.y, camDir.z, 6 * DEG, 6000, state.weapon === 'stinger');
    if (found) {
      const synced = radar.selectById(found.id);
      state.quickTarget = synced ? null : found;
      if (found.src === 'heli') missiles.provokePolice();
      // If using laser-capable weapon (Hellfire K or JAGM SAL/DUAL with laser), snap LASE TRK directly onto it!
      const hf = HELLFIRE_MODES[state.hellfireMode];
      const jm = JAGM_MODES[state.jagmMode];
      const wantsLaser = (state.weapon === 'hellfire' && hf.variant === 'K') || (state.weapon === 'jagm' && jm.mode === 'sal') || state.laser;
      if (wantsLaser) {
        state.laser = true;
        state.laserTrack.target = found;
        state.laserTrack.tracking = true;
        state.laserTrack.offTimer = 0;
      }
      notice(`Locked: ${(radar.CLASSES[found.cls]?.name ?? found.cls)}`, 1.2);
    } else {
      state.quickTarget = null;
      state.laserTrack.target = null;
      state.laserTrack.tracking = false;
      notice('Target cleared', 1.0);
    }
  }

  // --- the line of sight and the laser range --------------------------------------------------------------------------
  const camDir = new THREE.Vector3();
  function castLos(cam, h) {
    const L = state.los;
    cam.getWorldDirection(camDir);
    const ox = cam.position.x, oy = cam.position.y, oz = cam.position.z;
    const ahead = Math.max(0, (h.position.x - ox) * camDir.x + (h.position.y - oy) * camDir.y + (h.position.z - oz) * camDir.z) + 4;
    let x = ox + camDir.x * ahead, y = oy + camDir.y * ahead, z = oz + camDir.z * ahead;
    let gone = ahead;
    L.hit = false;
    while (gone < LOS_REACH) {
      const above = y - groundHeight(x, z);
      const step = Math.max(12, Math.min(120, above * 0.8));
      const nx = x + camDir.x * step, ny = y + camDir.y * step, nz = z + camDir.z * step;
      const got = sweep(x, y, z, nx, ny, nz);
      if (got) {
        L.hit = true; L.x = got.x; L.y = got.y; L.z = got.z; L.what = got.what;
        break;
      }
      x = nx; y = ny; z = nz; gone += step;
      if (y > 2500 && camDir.y > 0) break;
    }
    if (!L.hit) { L.x = x; L.y = y; L.z = z; L.what = ''; }
    L.range = Math.hypot(L.x - h.position.x, L.y - h.position.y, L.z - h.position.z);
  }

  // Gentle LASE TRK auto-track assist (design-p2-p3-p4-fusion-zh.md 3.3A):
  // - Snaps within ±3.5° of crosshair onto a visible vehicle/heli when laser is ON.
  // - Respects TADS turret gimbal (±110° az, -60°..+11° el) and terrain/building occlusion (LASE BLOCKED).
  // - Dragging camera > 8° away for > 0.25s releases old target to allow mid-flight retargeting!
  function updateLaser(dt, h, cam) {
    const lt = state.laserTrack;
    if (!state.laser || !cam || missiles.isSpikeCam()) {
      lt.active = false; lt.tracking = false; lt.blocked = false; lt.offTimer = 0;
      return;
    }
    lt.active = true;
    h.tiltPivot.localToWorld(_p.set(0, 1.0, 5.2)); // TADS chin sensor position
    cam.getWorldDirection(camDir);

    // Try acquiring a target under crosshair (±3.5°) if not tracking one
    if (!lt.target && radar) {
      const cand = radar.findInCone(_p.x, _p.y, _p.z, camDir.x, camDir.y, camDir.z, 3.5 * DEG, 7000, false);
      if (cand) { lt.target = cand; lt.offTimer = 0; }
    }

    if (lt.target && radar && radar.alive(lt.target)) {
      radar.pointOf(lt.target, _a);
      radar.velocityOf(lt.target, _b);
      const dx = _a.x - _p.x, dy = _a.y - _p.y, dz = _a.z - _p.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      // Check if player deliberately dragged crosshair > 8° away for > 0.25s to retarget
      const dotView = (dx * camDir.x + dy * camDir.y + dz * camDir.z) / dist;
      if (dotView < Math.cos(8 * DEG)) {
        lt.offTimer += dt;
        if (lt.offTimer > 0.25) {
          lt.target = null;
          lt.tracking = false;
          lt.offTimer = 0;
        }
      } else {
        lt.offTimer = 0;
      }
    } else if (lt.target) {
      lt.target = null;
      lt.tracking = false;
    }

    // Resolve final laser spot coordinates & check TADS gimbal + LOS occlusion
    if (lt.target && radar) {
      radar.pointOf(lt.target, _a);
      radar.velocityOf(lt.target, _b);
      lt.x = _a.x; lt.y = _a.y; lt.z = _a.z;
      lt.vx = _b.x; lt.vy = _b.y; lt.vz = _b.z;
      lt.tracking = true;
      if (lt.target.src === 'heli') missiles.provokePolice();
    } else {
      lt.x = state.los.x; lt.y = state.los.y; lt.z = state.los.z;
      lt.vx = 0; lt.vy = 0; lt.vz = 0;
      lt.tracking = false;
    }

    // Check TADS turret limits & building/terrain occlusion from nose to laser spot
    _v.set(lt.x - _p.x, lt.y - _p.y, lt.z - _p.z);
    const dist = _v.length() || 1;
    _v.divideScalar(dist);
    _w.copy(_v).applyQuaternion(_qi.copy(pivotQ).invert());
    const az = Math.atan2(_w.x, _w.z), el = Math.asin(Math.max(-1, Math.min(1, _w.y)));
    const inGimbal = az >= GUN.az[0] && az <= GUN.az[1] && el >= GUN.el[0] && el <= GUN.el[1];
    const clear = !radar || radar.clear(_p.x, _p.y, _p.z, lt.x, lt.y + 0.5, lt.z, lt.target?.air ? 8 : 4);
    lt.blocked = !inGimbal || !clear || dist > 8000;
  }

  // --- firing -----------------------------------------------------------------------------------------------------------
  let burstLeft = 0, burstByKey = false, gunClock = 0, salvoLeft = 0, rippleClock = 0, podTurn = 0, mslTurn = 0, losFrame = 0;
  const muzzle = new THREE.Vector3(), heliVel = new THREE.Vector3(), pivotQ = new THREE.Quaternion();

  function launch(kind, x, y, z, vx, vy, vz, life) {
    const r = rounds[roundCursor];
    roundCursor = (roundCursor + 1) % MAX_ROUNDS;
    Object.assign(r, { live: true, kind, x, y, z, vx, vy, vz, age: 0, life, n: ++roundSeq, trailCarry: 0 });
    return r;
  }

  function bodyDir(az, el, out) {
    out.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    return out.applyQuaternion(pivotQ);
  }

  const gunAim = { az: 0, el: 0 };
  function aimGun(h) {
    const L = state.los;
    h.tiltPivot.localToWorld(muzzle.set(...GUN.pos));
    const R = Math.hypot(L.x - muzzle.x, L.y - muzzle.y, L.z - muzzle.z);
    const k = GUN.drag, frac = Math.min(0.9, R * k / GUN.muzzle);
    const tof = -Math.log(1 - frac) / k;
    _v.set(L.x - heliVel.x * tof - muzzle.x, L.y + 0.5 * G * tof * tof - heliVel.y * tof - muzzle.y, L.z - heliVel.z * tof - muzzle.z).normalize();
    _w.copy(_v).applyQuaternion(_qi.copy(pivotQ).invert());
    const az = Math.atan2(_w.x, _w.z), el = Math.asin(Math.max(-1, Math.min(1, _w.y)));
    gunAim.az = Math.max(GUN.az[0], Math.min(GUN.az[1], az));
    gunAim.el = Math.max(GUN.el[0], Math.min(GUN.el[1], el));
    state.gunLimit = gunAim.az !== az || gunAim.el !== el;
    h.apache?.aimGun(gunAim.az, gunAim.el);
  }

  function fireGun() {
    const st = state.loadout.stations.find((s) => s.weapon === 'gun');
    if (!st || st.left <= 0) return false;
    bodyDir(gunAim.az + gauss() * GUN.spread, gunAim.el + gauss() * GUN.spread, _v);
    const r = launch('gun', muzzle.x, muzzle.y, muzzle.z, heliVel.x + _v.x * GUN.muzzle, heliVel.y + _v.y * GUN.muzzle, heliVel.z + _v.z * GUN.muzzle, GUN.life);
    st.left--;
    state.shotsFired++;
    explosions.muzzle(muzzle.x + _v.x * 0.6, muzzle.y + _v.y * 0.6, muzzle.z + _v.z * 0.6, 0.55);
    audio?.cue('gun', muzzle, 1);
    return r;
  }

  function rocketHeightAt(el, along, climb, reach) {
    let x = 0, y = 0, vx = along + Math.cos(el) * HYDRA.launch, vy = climb + Math.sin(el) * HYDRA.launch, t = 0;
    const dt = 0.01;
    while (t < HYDRA.life) {
      if (t < HYDRA.burn) { const v = Math.hypot(vx, vy) || 1; vx += vx / v * HYDRA.thrust * dt; vy += vy / v * HYDRA.thrust * dt; }
      const k = Math.exp(-HYDRA.drag * dt);
      vx *= k; vy = vy * k - G * dt;
      const nx = x + vx * dt, ny = y + vy * dt;
      if (nx >= reach) return y + (ny - y) * (reach - x) / Math.max(1e-6, nx - x);
      x = nx; y = ny; t += dt;
      if (vx <= 0) return null;
    }
    return null;
  }

  function rocketSolution(from, to, az) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const reach = Math.hypot(dx, dz), rise = to.y - from.y;
    if (reach < 30) return null;
    const ux = Math.sin(az), uz = Math.cos(az);
    const along = heliVel.x * ux + heliVel.z * uz, climb = heliVel.y;
    let e0 = Math.atan2(rise, reach), e1 = e0 + 0.02;
    let f0 = (rocketHeightAt(e0, along, climb, reach) ?? -1e4) - rise;
    for (let i = 0; i < 6; i++) {
      const h1 = rocketHeightAt(e1, along, climb, reach);
      if (h1 === null) { e1 += 0.05; continue; }
      const f1 = h1 - rise;
      if (Math.abs(f1) < 0.3) return e1;
      const e2 = e1 - f1 * (e1 - e0) / ((f1 - f0) || 1e-6);
      e0 = e1; f0 = f1; e1 = Math.max(-1.2, Math.min(0.9, e2));
    }
    return e1;
  }

  function fireRocket(h) {
    const pods = state.loadout.stations.filter((s) => s.weapon === 'hydra' && s.left > 0);
    if (!pods.length) return false;
    const pod = pods.find((s) => s.side === (podTurn ? -1 : 1)) || pods[0];
    podTurn ^= 1;
    h.tiltPivot.localToWorld(muzzle.set(pod.pos[0], pod.pos[1], pod.pos[2] + 0.9));
    const L = state.los;
    const bearing = h.heading + Math.max(-HYDRA.az, Math.min(HYDRA.az, state.rocketAz));
    let el = rocketSolution(muzzle, L, bearing);
    if (el === null) el = Math.atan2(L.y - muzzle.y, Math.hypot(L.x - muzzle.x, L.z - muzzle.z));
    el = Math.max(HYDRA.el[0], Math.min(HYDRA.el[1], el));
    const b = bearing + gauss() * HYDRA.spread, e = el + gauss() * HYDRA.spread;
    _v.set(Math.cos(e) * Math.sin(b), Math.sin(e), Math.cos(e) * Math.cos(b));
    launch('hydra', muzzle.x, muzzle.y, muzzle.z, heliVel.x + _v.x * HYDRA.launch, heliVel.y + _v.y * HYDRA.launch, heliVel.z + _v.z * HYDRA.launch, HYDRA.life);
    pod.left--;
    state.shotsFired++;
    explosions.muzzle(muzzle.x, muzzle.y, muzzle.z, 0.9);
    audio?.cue('rocket', muzzle, 1);
    return true;
  }

  // --- Missile Launch Envelope & Firing (P3) ---------------------------------------------------------------------------
  function activeTarget() {
    const rad = radar?.selected() ?? null;
    if (rad) return rad;
    if (state.quickTarget && radar?.alive(state.quickTarget)) return state.quickTarget;
    state.quickTarget = null;
    return null;
  }

  function evaluateMissileEnvelope(h) {
    const env = state.mslEnv;
    env.canFire = false; env.loal = false; env.reason = ''; env.label = '';
    const w = state.weapon;
    if (w === 'gun' || w === 'hydra') return env;

    if (w === 'hellfire') {
      const cfg = HELLFIRE_MODES[state.hellfireMode];
      env.label = cfg.id;
      const left = ammo('hellfire', cfg.variant);
      if (left <= 0) { env.reason = `NO HF-${cfg.variant}`; return env; }
      const spec = cfg.variant === 'L' ? MISSILES.hellfireL : MISSILES.hellfireK;
      if (cfg.variant === 'L') {
        const tgt = activeTarget();
        if (!tgt) { env.reason = 'NO TGT'; return env; }
        radar.pointOf(tgt, _a);
        const d = Math.hypot(_a.x - h.position.x, _a.y - h.position.y, _a.z - h.position.z);
        const az = Math.abs(wrapAngle(Math.atan2(_a.x - h.position.x, _a.z - h.position.z) - h.heading));
        if (d < spec.minRange || d > spec.maxRange) { env.reason = 'RANGE'; return env; }
        if (az > spec.loalAz) { env.reason = 'ALIGN'; return env; }
        env.canFire = true;
        env.loal = az > spec.loblAz;
        return env;
      } else {
        // Hellfire K: LOBL if laser active & clear & aligned; LOAL blind-fire allowed within ±45°!
        const lt = state.laserTrack;
        if (lt.active && !lt.blocked) {
          const d = Math.hypot(lt.x - h.position.x, lt.y - h.position.y, lt.z - h.position.z);
          const az = Math.abs(wrapAngle(Math.atan2(lt.x - h.position.x, lt.z - h.position.z) - h.heading));
          if (d < spec.minRange || d > spec.maxRange) { env.reason = 'RANGE'; return env; }
          if (az > spec.loalAz) { env.reason = 'ALIGN'; return env; }
          env.canFire = true;
          env.loal = az > spec.loblAz;
          return env;
        }
        // LOAL allowed even without laser on (climb over cover, then lase!)
        env.canFire = true;
        env.loal = true;
        env.reason = lt.active && lt.blocked ? 'LASE BLK (LOAL)' : 'LOAL (P=LASE)';
        return env;
      }
    }

    if (w === 'jagm') {
      const cfg = JAGM_MODES[state.jagmMode];
      env.label = cfg.id;
      if (ammo('jagm') <= 0) { env.reason = 'NO JAGM'; return env; }
      const spec = MISSILES.jagm;
      const lt = state.laserTrack;
      const tgt = activeTarget();
      if (cfg.mode === 'sal') {
        if (lt.active && !lt.blocked) {
          const az = Math.abs(wrapAngle(Math.atan2(lt.x - h.position.x, lt.z - h.position.z) - h.heading));
          if (az > spec.loalAz) { env.reason = 'ALIGN'; return env; }
          env.canFire = true; env.loal = az > spec.loblAz;
          return env;
        }
        env.canFire = true; env.loal = true; env.reason = 'LOAL (P=LASE)';
        return env;
      }
      // DUAL or MMW: prefer radar/quick target; in DUAL also allow firing on laser spot alone
      if (tgt) {
        radar.pointOf(tgt, _a);
        const d = Math.hypot(_a.x - h.position.x, _a.y - h.position.y, _a.z - h.position.z);
        const az = Math.abs(wrapAngle(Math.atan2(_a.x - h.position.x, _a.z - h.position.z) - h.heading));
        if (d < spec.minRange || d > spec.maxRange) { env.reason = 'RANGE'; return env; }
        if (az > spec.loalAz) { env.reason = 'ALIGN'; return env; }
        env.canFire = true; env.loal = az > spec.loblAz;
        return env;
      }
      if (cfg.mode === 'dual' && lt.active && !lt.blocked) {
        env.canFire = true; env.loal = false;
        return env;
      }
      env.reason = 'NO TGT';
      return env;
    }

    if (w === 'spike') {
      const cfg = SPIKE_MODES[state.spikeMode];
      env.label = cfg.id;
      if (ammo('spike') <= 0) { env.reason = 'NO SPIKE'; return env; }
      env.canFire = true;
      env.loal = true;
      return env;
    }

    if (w === 'stinger') {
      const cfg = STINGER_MODES[state.stingerMode];
      env.label = cfg.id;
      if (ammo('stinger') <= 0) { env.reason = 'NO ATA'; return env; }
      const sk = missiles.readout().seeker;
      if (!sk.locked) {
        env.reason = sk.acquiring ? 'ACQUIRING' : 'NO LOCK';
        return env;
      }
      env.canFire = true;
      return env;
    }
    return env;
  }

  function consumeStation(weapon, subVariant = null) {
    const stations = state.loadout.stations.filter((s) => s.weapon === weapon && (subVariant && s.sub ? (s.sub[subVariant] ?? 0) > 0 : s.left > 0));
    if (!stations.length) return null;
    const st = stations.find((s) => s.side === (mslTurn ? -1 : 1)) || stations[0];
    mslTurn ^= 1;
    if (subVariant && st.sub) st.sub[subVariant]--;
    st.left = st.sub ? (st.sub.L + st.sub.K) : Math.max(0, st.left - 1);
    return st;
  }

  function fireMissile(h) {
    const env = state.mslEnv;
    if (!env.canFire) {
      if (env.reason) notice(`${WEAPON_NAMES[state.weapon]}: ${env.reason}`, 1.3);
      return false;
    }
    const w = state.weapon;
    let kind = 'hellfireL', subVariant = null, submode = 'dual', loft = true, autoCam = false;
    let target = null, aimPoint = null;

    if (w === 'hellfire') {
      const cfg = HELLFIRE_MODES[state.hellfireMode];
      subVariant = cfg.variant;
      kind = cfg.variant === 'L' ? 'hellfireL' : 'hellfireK';
      loft = cfg.loft;
      if (cfg.variant === 'L') {
        target = activeTarget();
      } else if (state.laserTrack.active && !state.laserTrack.blocked) {
        aimPoint = { x: state.laserTrack.x, y: state.laserTrack.y, z: state.laserTrack.z, vx: state.laserTrack.vx, vy: state.laserTrack.vy, vz: state.laserTrack.vz };
      } else {
        aimPoint = { x: state.los.x, y: state.los.y, z: state.los.z };
      }
    } else if (w === 'jagm') {
      const cfg = JAGM_MODES[state.jagmMode];
      kind = 'jagm'; submode = cfg.mode; loft = cfg.loft;
      target = activeTarget();
      if (!target && state.laserTrack.active && !state.laserTrack.blocked) {
        aimPoint = { x: state.laserTrack.x, y: state.laserTrack.y, z: state.laserTrack.z, vx: state.laserTrack.vx, vy: state.laserTrack.vy, vz: state.laserTrack.vz };
      }
    } else if (w === 'spike') {
      const cfg = SPIKE_MODES[state.spikeMode];
      kind = 'spike'; loft = true; autoCam = cfg.autoCam;
      target = activeTarget();
      if (!target) {
        if (state.los.hit) aimPoint = { x: state.los.x, y: state.los.y, z: state.los.z };
        else {
          const fx = h.position.x + Math.sin(h.heading) * 1800, fz = h.position.z + Math.cos(h.heading) * 1800;
          aimPoint = { x: fx, y: groundHeight(fx, fz), z: fz };
        }
      }
    } else if (w === 'stinger') {
      kind = 'stinger'; loft = false;
      const sk = missiles.readout().seeker;
      target = sk.target;
    }

    const st = consumeStation(w, subVariant);
    if (!st) return false;
    h.tiltPivot.localToWorld(muzzle.set(st.pos[0], st.pos[1] - 0.15, st.pos[2] + 0.85));

    // Launch direction: aligned with nose (slightly pitched up for lofting or aimed toward locked Stinger target)
    if (kind === 'stinger' && target) {
      const sk = missiles.readout().seeker;
      _v.set(sk.tx - muzzle.x, sk.ty - muzzle.y, sk.tz - muzzle.z).normalize();
    } else {
      const pitchUp = loft ? 0.14 : 0.02;
      _v.set(Math.sin(h.heading) * Math.cos(pitchUp), Math.sin(pitchUp), Math.cos(h.heading) * Math.cos(pitchUp));
    }

    missiles.launch({ kind, owner: 'player', submode, loft, pos: muzzle, dir: _v, baseVel: heliVel, target, aimPoint, autoCam });
    state.shotsFired++;
    h.apache?.setLoadout(state.loadout);
    return true;
  }

  // --- the rounds and rockets in flight ---------------------------------------------------------------------------------
  function stepRound(r, dt) {
    const x0 = r.x, y0 = r.y, z0 = r.z;
    if (r.kind === 'hydra' && r.age < HYDRA.burn) {
      const v = Math.hypot(r.vx, r.vy, r.vz) || 1;
      const a = HYDRA.thrust * Math.min(dt, HYDRA.burn - r.age) / v;
      r.vx += r.vx * a; r.vy += r.vy * a; r.vz += r.vz * a;
    }
    const k = Math.exp(-(r.kind === 'gun' ? GUN.drag : HYDRA.drag) * dt);
    r.vx *= k; r.vz *= k; r.vy = r.vy * k - G * dt;
    r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
    r.age += dt;
    if (r.kind === 'hydra' && r.age < HYDRA.burn + 0.15) {
      const seg = Math.hypot(r.x - x0, r.y - y0, r.z - z0);
      const spacing = LOW ? 16 : 9;
      r.trailCarry += seg;
      const burning = r.age < HYDRA.burn ? 1 : 0.4;
      while (r.trailCarry >= spacing) {
        r.trailCarry -= spacing;
        const t = 1 - r.trailCarry / Math.max(seg, 1e-6);
        explosions.trail(x0 + (r.x - x0) * t, y0 + (r.y - y0) * t, z0 + (r.z - z0) * t, r.vx, r.vy, r.vz, burning);
      }
      if (r.age < HYDRA.burn) {
        const v = Math.hypot(r.vx, r.vy, r.vz) || 1;
        explosions.exhaust(r.x - r.vx / v * 0.9, r.y - r.vy / v * 0.9, r.z - r.vz / v * 0.9, 0.5);
      }
    }
    const got = sweep(x0, y0, z0, r.x, r.y, r.z);
    if (got) {
      r.live = false;
      if (got.what === 'the police helicopter') missiles.provokePolice();
      if (r.kind === 'gun') {
        explosions.blast('small', got.x, got.y, got.z, got.surface, got.nx, got.ny, got.nz, got.wall);
      } else {
        explosions.blast(got.surface === 'air' ? 'air' : 'medium', got.x, got.y, got.z, got.surface, got.nx, got.ny, got.nz, got.wall);
        log(`[apache] rocket hit ${got.what} at ${Math.round(Math.hypot(got.x - cm.entities.helicopter.position.x, got.z - cm.entities.helicopter.position.z))} m`);
      }
      return;
    }
    if (r.age > r.life) r.live = false;
  }

  let lastCam = null;
  function drawRounds() {
    let nt = 0, nr = 0;
    const perPixel = lastCam ? 2 * Math.tan((lastCam.fov || 55) * Math.PI / 360) / Math.max(200, window.innerHeight) : 0;
    for (const r of rounds) {
      if (!r.live) continue;
      const v = Math.hypot(r.vx, r.vy, r.vz) || 1;
      _w.set(r.vx / v, r.vy / v, r.vz / v);
      _q.setFromUnitVectors(_z, _w);
      if (r.kind === 'gun') {
        const len = Math.min(14, v * 0.017);
        const far = lastCam ? Math.hypot(r.x - lastCam.position.x, r.y - lastCam.position.y, r.z - lastCam.position.z) : 0;
        const wide = Math.max(0.09, far * perPixel * 1.5);
        _s.set(wide, wide, Math.max(len, wide * 6));
        tracers.setMatrixAt(nt++, _m.compose(_p.set(r.x, r.y, r.z), _q, _s));
      } else if (nr < rockets.instanceMatrix.count) {
        _s.set(1, 1, 1);
        rockets.setMatrixAt(nr++, _m.compose(_p.set(r.x, r.y, r.z), _q, _s));
      }
    }
    tracers.count = nt; rockets.count = nr;
    if (nt) tracers.instanceMatrix.needsUpdate = true;
    if (nr) rockets.instanceMatrix.needsUpdate = true;
  }

  // --- each frame -------------------------------------------------------------------------------------------------------
  function update(dt) {
    const h = cm.entities.helicopter;
    const cam = camera();
    if (cam) lastCam = cam;
    const was = state.armed;
    state.armed = Boolean(enabled() && cm.activeMode === 'helicopter' && h.craft !== 'plane' && cam);
    cm.weaponsUp = state.armed && !missiles.isSpikeCam();
    if (!state.armed) {
      triggerHeld = false; triggerPressed = false; clickShots = 0; flareHeld = false;
      burstLeft = 0; salvoLeft = 0;
      h.apache?.aimGun(0, -0.08);
    }
    if (state.armed && !was) log(`[apache] weapons up: ${state.loadout.name} loadout, ${ammo('gun')} rounds`);
    radar?.update(dt, h, state.armed);

    h.tiltPivot.updateWorldMatrix(true, false);
    h.tiltPivot.getWorldQuaternion(pivotQ);
    heliVel.set(Math.sin(h.heading) * h.speed, h.verticalSpeed, Math.cos(h.heading) * h.speed);

    // Always step live flares & missiles so shots in flight finish cleanly
    flares.update(dt, lastCam, h, pivotQ, heliVel, state.armed, flareHeld);

    const anyRounds = rounds.some((r) => r.live);
    if (!state.armed && !anyRounds && !missiles.hasLive()) {
      tracers.count = rockets.count = 0;
      missiles.update(dt, { h, cam: lastCam, armed: false, weapon: state.weapon, stingerMode: STINGER_MODES[state.stingerMode], laser: state.laserTrack });
      return;
    }

    indexTargets(h.position.x, h.position.z);

    if (state.armed) {
      if (!missiles.isSpikeCam()) {
        if (!LOW || (losFrame ^= 1)) castLos(cam, h);
        updateLaser(dt, h, cam);
        aimGun(h);
        const L = state.los;
        state.rocketAz = wrapAngle(Math.atan2(L.x - h.position.x, L.z - h.position.z) - h.heading);
        state.rocketEl = Math.atan2(L.y - h.position.y, Math.hypot(L.x - h.position.x, L.z - h.position.z));
        state.rocketOk = Math.abs(state.rocketAz) <= HYDRA.az && state.rocketEl >= HYDRA.el[0] && state.rocketEl <= HYDRA.el[1];
      } else {
        updateLaser(dt, h, cam);
      }

      // Step guided missiles & Stinger seeker before launch envelope check so seeker lock is fresh
      missiles.update(dt, { h, cam, armed: state.armed, weapon: state.weapon, stingerMode: STINGER_MODES[state.stingerMode], laser: state.laserTrack });
      evaluateMissileEnvelope(h);

      // Handle trigger presses
      const pressed = triggerPressed || clickShots > 0;
      if (pressed && !missiles.isSpikeCam()) {
        if (state.weapon === 'gun') {
          if (ammo('gun') <= 0) notice('Gun: no rounds left', 1.5);
          else { burstLeft = GUN.bursts[state.burst]; burstByKey = triggerPressed && !clickShots; }
        } else if (state.weapon === 'hydra') {
          if (ammo('hydra') <= 0) notice('Rockets: none left', 1.5);
          else if (salvoLeft <= 0) { salvoLeft = HYDRA.salvos[state.salvo]; rippleClock = 0; }
        } else {
          fireMissile(h);
        }
        triggerPressed = false; clickShots = 0;
      }
      if (burstByKey && !triggerHeld) burstLeft = 0;
      if (state.weapon === 'gun' && burstLeft > 0) {
        gunClock += dt;
        while (gunClock >= 1 / GUN.rate && burstLeft > 0) {
          gunClock -= 1 / GUN.rate;
          if (!fireGun()) { burstLeft = 0; break; }
          burstLeft--;
        }
      } else gunClock = Math.min(gunClock + dt, 1 / GUN.rate);
      if (state.weapon === 'hydra' && salvoLeft > 0) {
        rippleClock -= dt;
        while (rippleClock <= 0 && salvoLeft > 0) {
          rippleClock += HYDRA.ripple;
          if (!fireRocket(h)) { salvoLeft = 0; break; }
          salvoLeft--;
        }
      }

      // Rearm ammo + flares + pylon visual stores after resting 3 s on the ground
      state.agl = h.position.y - cm.helicopterFloor(h, h.position.y, false);
      const onFloor = state.onFloor = state.agl < 0.15 && Math.abs(h.speed) < 0.5;
      state.stillFor = onFloor ? state.stillFor + dt : 0;
      const needsRearm = state.loadout.stations.some((s) => s.left < s.full) || flares.left() < flares.full();
      if (state.stillFor > REARM_STILL && needsRearm) {
        state.loadout = armLoadout(state.loadout.key);
        flares.rearm();
        h.apache?.setLoadout(state.loadout);
        notice('Rearmed', 2);
        log(`[apache] rearmed on the ground: ${state.loadout.name}`);
      }
    } else {
      missiles.update(dt, { h, cam: lastCam, armed: false, weapon: state.weapon, stingerMode: STINGER_MODES[state.stingerMode], laser: state.laserTrack });
    }

    for (const r of rounds) if (r.live) stepRound(r, dt);
    drawRounds();
  }

  function submodeLabel() {
    const w = state.weapon;
    if (w === 'hellfire') return HELLFIRE_MODES[state.hellfireMode].id;
    if (w === 'jagm') return JAGM_MODES[state.jagmMode].id;
    if (w === 'spike') return SPIKE_MODES[state.spikeMode].id;
    if (w === 'stinger') return STINGER_MODES[state.stingerMode].id;
    return '';
  }

  // the HUD's & keys card's reading of it all (apache-hud.js, key-card.js)
  function readout() {
    const w = state.weapon;
    const hf = HELLFIRE_MODES[state.hellfireMode];
    const left = w === 'hellfire' ? ammo('hellfire', hf.variant) : ammo(w);
    const mslReadout = missiles.readout();
    return {
      armed: state.armed, weapon: w, name: WEAPON_NAMES[w], left,
      hellfireCounts: w === 'hellfire' ? { L: ammo('hellfire', 'L'), K: ammo('hellfire', 'K'), variant: hf.variant } : null,
      quantity: w === 'gun' ? GUN.bursts[state.burst] : w === 'hydra' ? HYDRA.salvos[state.salvo] : 1,
      submode: submodeLabel(),
      los: state.los,
      gunLimit: w === 'gun' && state.gunLimit,
      rocketAz: state.rocketAz, rocketOk: state.rocketOk, rocketAzLimit: HYDRA.az,
      mslEnv: state.mslEnv,
      laser: state.laser,
      laserTrack: state.laserTrack,
      flares: flares.left(),
      loadout: state.loadout.name,
      firing: burstLeft > 0 || salvoLeft > 0,
      heli: cm.entities.helicopter, agl: state.agl ?? 0,
      radar: radar?.readout() ?? null,
      missiles: mslReadout
    };
  }

  function dispose() {
    input.abort();
    flares.dispose();
    missiles.dispose();
    scene.remove(group);
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  return {
    update, readout, state, dispose, sweep,
    exitSpikeCam: (silent = false) => missiles.exitSpikeCam(silent),
    clearTransient: () => { flares.clear(); missiles.clear(); }
  };
}

export { createApacheWeapons };
