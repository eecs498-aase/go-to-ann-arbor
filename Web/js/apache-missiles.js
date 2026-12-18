import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { log } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { TIER, XBOX } from './device-tier.js';
import { MISSILES, ASE } from './apache.js';

// Guided missiles (P3), Spike NLOS man-in-the-loop camera, and ASE / police helicopter Stinger retaliation
// (design-p2-p3-p4-fusion-zh.md 2.1–2.5, 3.3).
//
// Flight physics:
//   1. Rail arming (0..arm): ballistic separation, guidance & fuze inhibited.
//   2. Boost / sustain (arm..burn): rocket thrust (or speed-regulated cruise for Spike), exhaust + thick trail.
//   3. Coast (burn..life): parasitic drag + turn-induced drag + gravity; available G scales with (v / vRef)^2.
//   4. Stall / depletion: if v < vStall after burnout, fins lose authority -> BALLISTIC -> airburst self-destruct.

const LOW = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const MAX_MISSILES = LOW ? 16 : 32;
const G = 9.8;
const DEG = Math.PI / 180;
const SPIKE_FOVS = [55, 28, 12];
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function buildMissileGeometry() {
  const parts = [];
  const body = new THREE.CylinderGeometry(0.085, 0.085, 1.55, 8).rotateX(Math.PI / 2);
  const nose = new THREE.ConeGeometry(0.085, 0.42, 8).rotateX(Math.PI / 2).translate(0, 0, 0.98);
  const finH = new THREE.BoxGeometry(0.42, 0.025, 0.28).translate(0, 0, -0.58);
  const finV = new THREE.BoxGeometry(0.025, 0.42, 0.28).translate(0, 0, -0.58);
  parts.push(body, nose, finH, finV);
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

function createApacheMissiles({
  scene, cm, radar, flares, explosions, audio, sweep,
  traffic = null, planes = () => null, notice = () => {}, cameraSystem = null
}) {
  for (const old of scene.children.filter((c) => c.name === 'ApacheMissiles')) {
    scene.remove(old);
    old.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  const group = new THREE.Group();
  group.name = 'ApacheMissiles';
  scene.add(group);

  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x3b4036, roughness: 0.55, metalness: 0.35 });
  const mesh = new THREE.InstancedMesh(buildMissileGeometry(), mat, MAX_MISSILES);
  mesh.name = 'GuidedMissiles';
  mesh.frustumCulled = false;
  mesh.count = 0;
  group.add(mesh);

  const pool = Array.from({ length: MAX_MISSILES }, () => ({
    live: false, id: 0, kind: 'hellfireL', owner: 'player', submode: 'dual', loft: true,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    age: 0, life: 30, trailCarry: 0,
    state: 'ARM', // ARM | LOFT | GUIDE | ACTIVE | COAST | BALLISTIC | STALL | DECOYED | MANUAL | LOCKED
    target: null, // { id, ref, src, cls, air, kind }
    tx: 0, ty: 0, tz: 0, tvx: 0, tvy: 0, tvz: 0,
    lostFor: 0,
    decoyed: false, decoyCharge: 0, decoyFlare: null,
    // Spike MITL steering angles (yaw +left, pitch +up)
    yaw: 0, pitch: 0,
    prevLosX: 0, prevLosY: 0, prevLosZ: 0, hasPrevLos: false
  }));
  let cursor = 0, seq = 0;

  // --- Stinger pre-launch IR seeker state ------------------------------------------------------------------------------
  const seeker = {
    active: false,
    acquiring: false,
    locked: false,
    progress: 0,
    target: null, // target descriptor or flare wrapper { isFlare, flare, x, y, z, vx, vy, vz }
    aspect: '', // 'TAIL' | 'SIDE' | 'HEAD' | 'FLARE'
    range: 0,
    tx: 0, ty: 0, tz: 0,
    toneClock: 0
  };

  // --- Spike NLOS camera & MITL state ----------------------------------------------------------------------------------
  const spikeCam = {
    active: false,
    missile: null,
    holdTimer: 0, // post-impact freeze window (0.8s, skippable via Esc)
    holdPos: new THREE.Vector3(),
    holdLook: new THREE.Vector3(),
    fovIdx: 0,
    prevPreset: 'chase',
    prevZoom: 1,
    dragging: false,
    dragX: 0, dragY: 0,
    lastPointerId: -1,
    steerYaw: 0, steerPitch: 0
  };

  // --- ASE (RWR/MAW) & police helicopter retaliation state -------------------------------------------------------------
  const ase = {
    provoked: 0, // s remaining in hostile retaliation window
    rwrProgress: 0, // 0..1 over ASE.rwrLockTime (2.5s)
    rwrLock: false,
    rwrBearing: 0, // world bearing from player to threat
    rwrToneClock: 0,
    policeCooldown: 0,
    mawActive: false,
    mawBearing: 0,
    mawRange: 0,
    mawToneClock: 0,
    evadedTimer: 0,
    impactTimer: 0
  };

  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _v = new THREE.Vector3();
  const _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _z = new THREE.Vector3(0, 0, 1);

  // --- IR Signature & Aspect Math (shared by pre-launch Stinger seeker & in-flight IR missiles) ------------------------
  // Returns { signal, aspect, dist, tx, ty, tz, tvx, tvy, tvz } or null if occluded / dead
  function evaluateAirIR(ox, oy, oz, t) {
    if (t.isFlare) {
      const f = t.flare;
      if (!f.live || f.ir <= 0.1) return null;
      const dx = f.x - ox, dy = f.y - oy, dz = f.z - oz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 8 || dist > 6500) return null;
      if (radar && !radar.clear(ox, oy, oz, f.x, f.y, f.z, 2)) return null;
      const d0 = 400;
      return { signal: f.ir / ((dist / 1000) * (dist / 1000) + (d0 / 1000) * (d0 / 1000)), aspect: 'FLARE', dist, tx: f.x, ty: f.y, tz: f.z, tvx: f.vx, tvy: f.vy, tvz: f.vz };
    }
    if (t.isPlayer) {
      const h = t.ref;
      const tx = h.position.x, ty = h.position.y + 1.8, tz = h.position.z;
      const tvx = Math.sin(h.heading) * h.speed, tvy = h.verticalSpeed || 0, tvz = Math.cos(h.heading) * h.speed;
      const dx = tx - ox, dy = ty - oy, dz = tz - oz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 10 || dist > 6500) return null;
      if (radar && !radar.clear(ox, oy, oz, tx, ty, tz, 6)) return null;
      const d0 = 450;
      // Apache has "black hole" IR-suppressed exhausts: base IR 0.95, slightly hotter from sides/rear
      const sp = Math.hypot(tvx, tvz);
      let aspectMul = 1.0, aspect = 'SIDE';
      if (sp > 2) {
        const dot = (dx * tvx + dz * tvz) / (Math.hypot(dx, dz) * sp + 1e-6);
        if (dot > 0.65) { aspectMul = 1.15; aspect = 'TAIL'; }
        else if (dot < -0.65) { aspectMul = 0.78; aspect = 'HEAD'; }
      }
      return { signal: (0.95 * aspectMul) / ((dist / 1000) * (dist / 1000) + (d0 / 1000) * (d0 / 1000)), aspect, dist, tx, ty, tz, tvx, tvy, tvz };
    }
    if (!radar || !radar.alive(t)) return null;
    radar.pointOf(t, _a);
    radar.velocityOf(t, _b);
    const dx = _a.x - ox, dy = _a.y - oy, dz = _a.z - oz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 15 || dist > MISSILES.stinger.maxRange) return null;
    if (!radar.clear(ox, oy, oz, _a.x, _a.y, _a.z, 8)) return null;
    const baseIR = t.kind === 'jet' ? 1.6 : 1.0;
    const sp = Math.hypot(_b.x, _b.y, _b.z);
    let aspectMul = 1.0, aspect = 'SIDE';
    if (sp > 2) {
      // dot > 0 means target moves away from seeker -> looking into tailpipe (tail-chase!)
      const dot = (dx * _b.x + dy * _b.y + dz * _b.z) / (dist * sp + 1e-6);
      if (dot > 0.6) { aspectMul = t.kind === 'jet' ? 1.5 : 1.15; aspect = 'TAIL'; }
      else if (dot < -0.6) { aspectMul = t.kind === 'jet' ? 0.55 : 0.75; aspect = 'HEAD'; }
    }
    const d0 = 450;
    const signal = (baseIR * aspectMul) / ((dist / 1000) * (dist / 1000) + (d0 / 1000) * (d0 / 1000));
    return { signal, aspect, dist, tx: _a.x, ty: _a.y, tz: _a.z, tvx: _b.x, tvy: _b.y, tvz: _b.z };
  }

  // Minimum IR signal needed to acquire lock (corresponds to ~6 km jet tail-chase, ~3.4 km jet head-on, ~4.2 km heli)
  const IR_MIN_LOCK = 0.062;

  function updateStingerSeeker(dt, h, cam, stingerMode, armed) {
    if (!armed || !cam) {
      seeker.active = false; seeker.acquiring = false; seeker.locked = false; seeker.progress = 0; seeker.target = null;
      return;
    }
    seeker.active = true;
    const spec = MISSILES.stinger;
    const ox = h.position.x, oy = h.position.y + 1.6, oz = h.position.z;
    cam.getWorldDirection(_v);
    const fx = _v.x, fy = _v.y, fz = _v.z;

    let best = null, bestScore = 0;

    // 1. In SLAVE mode, give priority to P2 radar selected air target within slaveCone (±36°)
    const radSel = stingerMode?.slave ? radar?.selected() : null;
    if (radSel && radSel.air) {
      const candidate = { id: radSel.id, ref: radSel.ref, src: radSel.src, cls: radSel.cls, air: true, kind: radSel.cls === 'heli' ? 'heli' : (radSel.ref.kind === 'jet' ? 'jet' : 'prop') };
      const ev = evaluateAirIR(ox, oy, oz, candidate);
      if (ev && ev.signal >= IR_MIN_LOCK) {
        const dot = ((ev.tx - ox) * fx + (ev.ty - oy) * fy + (ev.tz - oz) * fz) / ev.dist;
        if (dot >= Math.cos(spec.slaveCone)) {
          best = { target: candidate, ev };
          bestScore = ev.signal * 2.0;
        }
      }
    }

    // 2. Scan all air targets + live burning flares inside seekerCone (±12°)
    const cosCone = Math.cos(spec.seekerCone);
    const airList = radar ? radar.airTargets() : [];
    for (const t of airList) {
      const ev = evaluateAirIR(ox, oy, oz, t);
      if (!ev || ev.signal < IR_MIN_LOCK) continue;
      const dot = ((ev.tx - ox) * fx + (ev.ty - oy) * fy + (ev.tz - oz) * fz) / ev.dist;
      if (dot < cosCone) continue;
      const score = ev.signal * (0.4 + 0.6 * dot);
      if (score > bestScore) { bestScore = score; best = { target: t, ev }; }
    }
    // Own / nearby burning flares inside the seeker cone also attract the IR seeker!
    if (flares) {
      for (const f of flares.activeFlares()) {
        if (f.age < 0.08) continue;
        const wrap = { isFlare: true, flare: f, id: -1 };
        const ev = evaluateAirIR(ox, oy, oz, wrap);
        if (!ev || ev.signal < IR_MIN_LOCK * 1.4) continue;
        const dot = ((ev.tx - ox) * fx + (ev.ty - oy) * fy + (ev.tz - oz) * fz) / ev.dist;
        if (dot < cosCone) continue;
        const score = ev.signal * 0.75 * (0.4 + 0.6 * dot);
        if (score > bestScore) { bestScore = score; best = { target: wrap, ev }; }
      }
    }

    if (best) {
      const same = seeker.target && (
        (best.target.isFlare && seeker.target.isFlare && best.target.flare === seeker.target.flare) ||
        (!best.target.isFlare && !seeker.target.isFlare && best.target.id === seeker.target.id)
      );
      if (!same) seeker.progress = 0;
      seeker.target = best.target;
      seeker.tx = best.ev.tx; seeker.ty = best.ev.ty; seeker.tz = best.ev.tz;
      seeker.range = best.ev.dist;
      seeker.aspect = best.ev.aspect;
      seeker.acquiring = true;
      seeker.progress = Math.min(1, seeker.progress + dt / spec.lockTime);
      seeker.locked = seeker.progress >= 1;
      // Provoke police helicopter if the player is actively locking it!
      if (!best.target.isFlare && best.target.src === 'heli') provokePolice();
    } else {
      seeker.acquiring = false;
      seeker.locked = false;
      seeker.progress = Math.max(0, seeker.progress - dt * 2.5);
      if (seeker.progress <= 0) seeker.target = null;
    }

    // Audio seeker growl / lock tone
    seeker.toneClock -= dt;
    if (seeker.toneClock <= 0) {
      if (seeker.locked) {
        audio?.cue('stingerLock', h.position, 0.75);
        seeker.toneClock = 0.22;
      } else {
        audio?.cue('stingerGrowl', h.position, seeker.acquiring ? 0.55 : 0.32);
        seeker.toneClock = seeker.acquiring ? 0.24 : 0.42;
      }
    }
  }

  // --- Launch a guided missile -----------------------------------------------------------------------------------------
  function launch({
    kind, owner = 'player', submode = 'dual', loft = true,
    pos, dir, baseVel, target = null, aimPoint = null, autoCam = false
  }) {
    const spec = MISSILES[kind];
    if (!spec) return null;
    const m = pool[cursor];
    cursor = (cursor + 1) % MAX_MISSILES;
    const spd = spec.launch;
    const dx = dir.x, dy = dir.y, dz = dir.z;
    const dlen = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / dlen, uy = dy / dlen, uz = dz / dlen;

    m.live = true;
    m.id = ++seq;
    m.kind = kind;
    m.owner = owner;
    m.submode = submode;
    m.loft = Boolean(loft);
    m.x = pos.x; m.y = pos.y; m.z = pos.z;
    m.vx = baseVel.x + ux * spd;
    m.vy = baseVel.y + uy * spd;
    m.vz = baseVel.z + uz * spd;
    m.age = 0;
    m.life = spec.life;
    m.trailCarry = 0;
    m.state = 'ARM';
    m.target = target;
    m.lostFor = 0;
    m.decoyed = false;
    m.decoyCharge = 0;
    m.decoyFlare = null;
    m.hasPrevLos = false;

    if (aimPoint) {
      m.tx = aimPoint.x; m.ty = aimPoint.y; m.tz = aimPoint.z;
      m.tvx = aimPoint.vx ?? 0; m.tvy = aimPoint.vy ?? 0; m.tvz = aimPoint.vz ?? 0;
    } else if (target && !target.isFlare && !target.isPlayer && radar && radar.alive(target)) {
      radar.pointOf(target, _a);
      radar.velocityOf(target, _b);
      m.tx = _a.x; m.ty = _a.y; m.tz = _a.z;
      m.tvx = _b.x; m.tvy = _b.y; m.tvz = _b.z;
    } else if (target?.isPlayer) {
      const h = target.ref;
      m.tx = h.position.x; m.ty = h.position.y + 1.6; m.tz = h.position.z;
      m.tvx = Math.sin(h.heading) * h.speed; m.tvy = h.verticalSpeed || 0; m.tvz = Math.cos(h.heading) * h.speed;
    } else if (target?.isFlare) {
      const f = target.flare;
      m.tx = f.x; m.ty = f.y; m.tz = f.z;
      m.tvx = f.vx; m.tvy = f.vy; m.tvz = f.vz;
    } else {
      m.tx = pos.x + ux * 1800; m.ty = groundHeight(pos.x + ux * 1800, pos.z + uz * 1800); m.tz = pos.z + uz * 1800;
      m.tvx = 0; m.tvy = 0; m.tvz = 0;
    }

    m.yaw = Math.atan2(ux, uz);
    m.pitch = Math.asin(Math.max(-0.9, Math.min(0.9, uy)));

    // If player shot at police helicopter, provoke it!
    if (owner === 'player' && target?.src === 'heli') provokePolice();

    explosions.muzzle(pos.x, pos.y, pos.z, 1.05);
    audio?.cue('missile', pos, owner === 'player' ? 1 : 0.85);
    log(`[apache] ${owner} launched ${spec.name}${loft && (kind === 'hellfireL' || kind === 'hellfireK') ? ' (LOFT)' : ''}`);

    if (kind === 'spike' && owner === 'player' && autoCam) {
      enterSpikeCam(m);
    }
    return m;
  }

  // --- Proportional Navigation helper (3D APN with G-limit) ------------------------------------------------------------
  // Computes desired lateral acceleration (ax, ay, az) clamped by availG * G, and returns commanded G magnitude
  const _pnOut = { ax: 0, ay: 0, az: 0, gUsed: 0 };
  function computeAPN(m, tx, ty, tz, tvx, tvy, tvz, navN, availG, dt) {
    const rx = tx - m.x, ry = ty - m.y, rz = tz - m.z;
    const r2 = rx * rx + ry * ry + rz * rz;
    const r = Math.sqrt(r2) || 1;
    const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;
    const rvx = tvx - m.vx, rvy = tvy - m.vy, rvz = tvz - m.vz;
    // Closing speed
    const vc = Math.max(v * 0.5, -(rx * rvx + ry * rvy + rz * rvz) / r);
    // LOS angular rate omega = (r x v_rel) / r^2
    const ox = (ry * rvz - rz * rvy) / (r2 + 1);
    const oy = (rz * rvx - rx * rvz) / (r2 + 1);
    const oz = (rx * rvy - ry * rvx) / (r2 + 1);
    // a_cmd = N * vc * (omega x u_v) + gravity compensation perpendicular to velocity
    let ax = navN * vc * (oy * uz - oz * uy);
    let ay = navN * vc * (oz * ux - ox * uz) + G;
    let az = navN * vc * (ox * uy - oy * ux);
    // Project out component along velocity so guidance steers purely laterally
    const along = ax * ux + ay * uy + az * uz;
    ax -= along * ux; ay -= along * uy; az -= along * uz;
    const amag = Math.hypot(ax, ay, az);
    const maxA = availG * G;
    if (amag > maxA && amag > 1e-6) {
      const k = maxA / amag;
      ax *= k; ay *= k; az *= k;
      _pnOut.gUsed = availG;
    } else {
      _pnOut.gUsed = amag / G;
    }
    _pnOut.ax = ax; _pnOut.ay = ay; _pnOut.az = az;
    return _pnOut;
  }

  // Steer smoothly toward a unit direction (dx, dy, dz) within availG
  function steerTowardDir(m, dx, dy, dz, availG, gain = 4.0) {
    const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;
    let ax = (dx - ux) * v * gain;
    let ay = (dy - uy) * v * gain + G;
    let az = (dz - uz) * v * gain;
    const along = ax * ux + ay * uy + az * uz;
    ax -= along * ux; ay -= along * uy; az -= along * uz;
    const amag = Math.hypot(ax, ay, az);
    const maxA = availG * G;
    if (amag > maxA && amag > 1e-6) {
      const k = maxA / amag;
      ax *= k; ay *= k; az *= k;
      _pnOut.gUsed = availG;
    } else {
      _pnOut.gUsed = amag / G;
    }
    _pnOut.ax = ax; _pnOut.ay = ay; _pnOut.az = az;
    return _pnOut;
  }

  // --- Spike NLOS Camera Control (design-p2-p3-p4-zh.md & fusion-zh.md 3.2/3.3C) ---------------------------------------
  function enterSpikeCam(m) {
    if (!cameraSystem || !m?.live) return false;
    if (!spikeCam.active) {
      spikeCam.prevPreset = cameraSystem.activePresetId;
      spikeCam.prevZoom = cameraSystem.zoomMultiplier;
    }
    spikeCam.active = true;
    spikeCam.missile = m;
    spikeCam.holdTimer = 0;
    spikeCam.fovIdx = 0;
    spikeCam.dragging = false;
    spikeCam.steerYaw = 0;
    spikeCam.steerPitch = 0;
    cameraSystem.setFov(SPIKE_FOVS[0]);
    cameraSystem.override = (dt, pos, look) => updateSpikeCamOverride(dt, pos, look);
    cm.autoHover = true;
    log('[apache] Spike NLOS camera active (auto-hover hold)');
    return true;
  }

  function exitSpikeCam(silent = false) {
    if (!spikeCam.active) return false;
    spikeCam.active = false;
    spikeCam.missile = null;
    spikeCam.holdTimer = 0;
    spikeCam.dragging = false;
    cm.autoHover = false;
    if (cameraSystem) {
      cameraSystem.override = null;
      cameraSystem.zoomMultiplier = spikeCam.prevZoom;
      cameraSystem.setCameraPreset(spikeCam.prevPreset, false);
    }
    if (!silent) notice(`Back to ${spikeCam.prevPreset === 'pov' ? 'Cockpit' : spikeCam.prevPreset === 'action' ? 'Low' : 'Chase'}`, 1.4);
    log('[apache] exited Spike NLOS camera');
    return true;
  }

  function updateSpikeCamOverride(dt, pos, look) {
    const m = spikeCam.missile;
    if (m && m.live) {
      const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
      const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;
      // Camera sits right at the EO nose seeker, clear of the missile body
      pos.set(m.x + ux * 1.4, m.y + uy * 1.4, m.z + uz * 1.4);
      look.set(m.x + ux * 60, m.y + uy * 60, m.z + uz * 60);
      spikeCam.holdPos.copy(pos);
      spikeCam.holdLook.copy(look);
      return 26;
    }
    if (spikeCam.holdTimer > 0) {
      spikeCam.holdTimer -= dt;
      // Step slightly back from blast point so the player sees the explosion clearly
      pos.copy(spikeCam.holdPos);
      look.copy(spikeCam.holdLook);
      if (spikeCam.holdTimer <= 0) {
        exitSpikeCam(false);
        return false;
      }
      return 18;
    }
    exitSpikeCam(false);
    return false;
  }

  // Pointer & keyboard steering hooks called by apache-weapons.js while spikeCam.active
  function spikeDrag(dx, dy) {
    const m = spikeCam.missile;
    if (!spikeCam.active || !m?.live) return;
    if (m.state !== 'MANUAL') {
      const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
      m.yaw = Math.atan2(m.vx, m.vz);
      m.pitch = Math.asin(Math.max(-0.85, Math.min(0.65, m.vy / v)));
      m.state = 'MANUAL';
      m.target = null;
    }
    const fovScale = SPIKE_FOVS[spikeCam.fovIdx] / 55;
    m.yaw = wrapAngle(m.yaw - dx * 0.0032 * fovScale);
    m.pitch = Math.max(-0.92, Math.min(0.52, m.pitch - dy * 0.0026 * fovScale));
  }

  function spikeWheel(deltaY) {
    if (!spikeCam.active || !cameraSystem) return;
    spikeCam.fovIdx = Math.max(0, Math.min(SPIKE_FOVS.length - 1, spikeCam.fovIdx + (deltaY > 0 ? -1 : 1)));
    cameraSystem.setFov(SPIKE_FOVS[spikeCam.fovIdx]);
  }

  function spikeSetAuto() {
    const m = spikeCam.missile;
    if (!spikeCam.active || !m?.live) return false;
    m.state = 'GUIDE';
    m.target = null;
    return true;
  }

  // Optical terminal lock inside Spike camera: locks nearest visible vehicle/heli within ±4.5° of nose
  function spikeOpticalLock() {
    const m = spikeCam.missile;
    if (!spikeCam.active || !m?.live || !radar) return false;
    const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;
    const found = radar.findInCone(m.x, m.y, m.z, ux, uy, uz, 4.5 * DEG, 5000, false);
    if (found) {
      m.target = found;
      m.state = 'LOCKED';
      m.lostFor = 0;
      radar.pointOf(found, _a);
      m.tx = _a.x; m.ty = _a.y; m.tz = _a.z;
      if (found.src === 'heli') provokePolice();
      notice('SPIKE: OPTICAL LOCK', 1.2);
      log(`[apache] Spike NLOS optical lock on ${found.cls}`);
      return true;
    }
    // Otherwise lock the ground point straight ahead along the EO line of sight
    let gx = m.x + ux * 1500, gy = m.y + uy * 1500, gz = m.z + uz * 1500;
    for (let d = 60; d <= 3500; d += 40) {
      const px = m.x + ux * d, py = m.y + uy * d, pz = m.z + uz * d;
      const g = groundHeight(px, pz);
      if (py <= g + 1) { gx = px; gy = g; gz = pz; break; }
    }
    m.target = null;
    m.tx = gx; m.ty = gy; m.tz = gz;
    m.tvx = m.tvy = m.tvz = 0;
    m.state = 'GUIDE';
    notice('SPIKE: POINT LOCK', 1.1);
    return true;
  }

  // Re-enter an airborne Spike missile's camera (key ;)
  function reenterSpikeCam() {
    if (spikeCam.active) return false;
    for (let i = pool.length - 1; i >= 0; i--) {
      const m = pool[i];
      if (m.live && m.kind === 'spike' && m.owner === 'player') {
        return enterSpikeCam(m);
      }
    }
    return false;
  }

  // --- Step a single guided missile ------------------------------------------------------------------------------------
  function stepMissile(m, dt, h, laser) {
    const spec = MISSILES[m.kind];
    const x0 = m.x, y0 = m.y, z0 = m.z;
    const v0 = Math.hypot(m.vx, m.vy, m.vz) || 1;
    let ux = m.vx / v0, uy = m.vy / v0, uz = m.vz / v0;

    // 1. Propulsion
    if (m.kind === 'spike') {
      if (m.age < spec.burn) {
        const diff = spec.cruiseSpeed - v0;
        const a = Math.max(-45, Math.min(spec.thrust, diff * 3.5));
        m.vx += ux * a * dt; m.vy += uy * a * dt; m.vz += uz * a * dt;
      }
    } else if (m.age >= spec.arm * 0.4 && m.age < spec.burn) {
      const burnDt = Math.min(dt, spec.burn - m.age);
      m.vx += ux * spec.thrust * burnDt;
      m.vy += uy * spec.thrust * burnDt;
      m.vz += uz * spec.thrust * burnDt;
    }

    // 2. Guidance & Seeker State Machine (after rail arming)
    let gUsed = 0;
    const vNow = Math.hypot(m.vx, m.vy, m.vz) || 1;
    ux = m.vx / vNow; uy = m.vy / vNow; uz = m.vz / vNow;
    const availG = spec.maxG * Math.min(1, (vNow / spec.vRef) * (vNow / spec.vRef));

    if (m.age < spec.arm) {
      m.state = 'ARM';
    } else if (m.age >= spec.burn && vNow < spec.vStall) {
      // Aerodynamic energy exhaustion / stall!
      if (m.state !== 'STALL') {
        m.state = 'STALL';
        log(`[apache] ${spec.name} energy depleted (${Math.round(vNow)} m/s)`);
      }
    } else if (m.state !== 'BALLISTIC' && m.state !== 'STALL') {
      if (m.kind === 'hellfireK') {
        gUsed = guideSAL(m, spec, dt, availG, laser);
      } else if (m.kind === 'hellfireL') {
        gUsed = guideMMW(m, spec, dt, availG);
      } else if (m.kind === 'jagm') {
        gUsed = guideJAGM(m, spec, dt, availG, laser);
      } else if (m.kind === 'stinger') {
        gUsed = guideStinger(m, spec, dt, availG, h);
      } else if (m.kind === 'spike') {
        gUsed = guideSpike(m, spec, dt, availG);
      }
    }

    // 3. Parasitic drag + turn-induced drag + gravity
    const vCur = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const dragDecel = spec.drag * vCur * vCur + spec.turnDrag * (gUsed * G) * (gUsed * G) / Math.max(vCur, 40);
    const nextV = Math.max(10, vCur - dragDecel * dt);
    const scale = nextV / vCur;
    m.vx *= scale;
    m.vy = m.vy * scale - G * dt;
    m.vz *= scale;

    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.z += m.vz * dt;
    m.age += dt;

    // 4. Exhaust flame & smoke trail
    const burning = m.age < spec.burn && m.kind !== 'spike';
    const seg = Math.hypot(m.x - x0, m.y - y0, m.z - z0);
    const spacing = burning ? (LOW ? 14 : 7.5) : (LOW ? 26 : 16);
    m.trailCarry += seg;
    while (m.trailCarry >= spacing) {
      m.trailCarry -= spacing;
      const t = 1 - m.trailCarry / Math.max(seg, 1e-6);
      explosions.trail(x0 + (m.x - x0) * t, y0 + (m.y - y0) * t, z0 + (m.z - z0) * t, m.vx * 0.08, m.vy * 0.08, m.vz * 0.08, burning ? 0.95 : 0.25);
    }
    if (burning) {
      const vl = Math.hypot(m.vx, m.vy, m.vz) || 1;
      explosions.exhaust(m.x - m.vx / vl * 0.95, m.y - m.vy / vl * 0.95, m.z - m.vz / vl * 0.95, 0.55);
    }

    // 5. Proximity fuze check (Stinger vs air targets / player / decoyed flare)
    if (m.age >= spec.arm && spec.prox > 0) {
      let proxHit = null;
      if (m.decoyed && m.decoyFlare?.live) {
        const f = m.decoyFlare;
        if (segPointDist(x0, y0, z0, m.x, m.y, m.z, f.x, f.y, f.z) <= spec.prox) {
          proxHit = { x: f.x, y: f.y, z: f.z, what: 'a flare decoy', isPlayer: false };
        }
      } else if (m.owner === 'police' && h) {
        const px = h.position.x, py = h.position.y + 1.6, pz = h.position.z;
        if (segPointDist(x0, y0, z0, m.x, m.y, m.z, px, py, pz) <= spec.prox + 2.5) {
          proxHit = { x: px, y: py, z: pz, what: 'player Apache', isPlayer: true };
        }
      } else if (m.owner === 'player' && m.target && !m.target.isFlare && radar?.alive(m.target)) {
        radar.pointOf(m.target, _a);
        const rad = m.target.kind === 'jet' ? 16 : spec.prox;
        if (segPointDist(x0, y0, z0, m.x, m.y, m.z, _a.x, _a.y, _a.z) <= rad) {
          proxHit = { x: _a.x, y: _a.y, z: _a.z, what: m.target.cls, isPlayer: false };
        }
      }
      if (proxHit) {
        detonate(m, proxHit.x, proxHit.y, proxHit.z, 'air', 0, 1, 0, null, proxHit.what, proxHit.isPlayer);
        return;
      }
    }

    // 6. Swept terrain / building / vehicle / air collision check (after arming)
    if (m.age >= spec.arm) {
      const got = sweep(x0, y0, z0, m.x, m.y, m.z);
      if (got) {
        detonate(m, got.x, got.y, got.z, got.surface, got.nx, got.ny, got.nz, got.wall, got.what, false);
        return;
      }
    }

    // 7. Self-destruct on timeout or severe stall
    if (m.age >= m.life || (m.state === 'STALL' && nextV < spec.vStall * 0.65)) {
      detonate(m, m.x, m.y, m.z, 'air', 0, 1, 0, null, 'airburst self-destruct', false);
    }
  }

  function segPointDist(x0, y0, z0, x1, y1, z1, px, py, pz) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const l2 = dx * dx + dy * dy + dz * dz;
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy + (pz - z0) * dz) / l2)) : 0;
    return Math.hypot(x0 + dx * t - px, y0 + dy * t - py, z0 + dz * t - pz);
  }

  function detonate(m, x, y, z, surface, nx, ny, nz, wall, what, hitPlayer) {
    const spec = MISSILES[m.kind];
    m.live = false;
    explosions.blast(surface === 'air' ? 'air' : spec.blast, x, y, z, surface, nx, ny, nz, wall);
    if (hitPlayer) {
      cm.jolt = 0.95;
      ase.impactTimer = 2.2;
      notice('IMPACT! Missile hit (use [J] flares)', 2.4);
      log('[apache] police Stinger impacted near Apache');
    } else {
      log(`[apache] ${spec.name} hit ${what}`);
    }
    if (spikeCam.active && spikeCam.missile === m) {
      // Pull hold camera slightly back so the blast fills the frame for 0.8s
      const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
      spikeCam.holdPos.set(x - (m.vx / v) * 28, y - (m.vy / v) * 28 + 10, z - (m.vz / v) * 28);
      spikeCam.holdLook.set(x, y, z);
      spikeCam.holdTimer = 0.85;
    }
  }

  // --- Guidance Laws per Seeker ----------------------------------------------------------------------------------------

  function applyLoftOrAPN(m, spec, tx, ty, tz, tvx, tvy, tvz, availG, dt, allowLoft) {
    const dx = tx - m.x, dy = ty - m.y, dz = tz - m.z;
    const hDist = Math.hypot(dx, dz);
    const diveAng = Math.atan2(-dy, Math.max(1, hDist));
    // Loft over downtown buildings when far and not yet at terminal dive angle (~28°)
    if (allowLoft && m.loft && hDist > 420 && diveAng < 28 * DEG && m.age < 10) {
      m.state = 'LOFT';
      const climb = Math.min(22 * DEG, 12 * DEG + (hDist / 4000) * 10 * DEG);
      const ux = dx / (hDist || 1), uz = dz / (hDist || 1);
      const res = steerTowardDir(m, ux * Math.cos(climb), Math.sin(climb), uz * Math.cos(climb), availG, 3.2);
      m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
      return res.gUsed;
    }
    const res = computeAPN(m, tx, ty, tz, tvx, tvy, tvz, spec.navN, availG, dt);
    m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
    return res.gUsed;
  }

  // 1. Hellfire K (Semi-Active Laser)
  function guideSAL(m, spec, dt, availG, laser) {
    const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;
    let seeSpot = false;
    if (laser?.active && !laser.blocked) {
      const dx = laser.x - m.x, dy = laser.y - m.y, dz = laser.z - m.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const dot = (dx * ux + dy * uy + dz * uz) / dist;
      const inFov = dot >= Math.cos(spec.fov);
      const clear = !radar || radar.clear(m.x, m.y, m.z, laser.x, laser.y + 0.5, laser.z, 4);
      if (inFov && clear && dist <= spec.maxRange) {
        seeSpot = true;
        m.tx = laser.x; m.ty = laser.y; m.tz = laser.z;
        m.tvx = laser.vx || 0; m.tvy = laser.vy || 0; m.tvz = laser.vz || 0;
        m.lostFor = 0;
        m.state = 'GUIDE';
      }
    }
    if (!seeSpot) {
      // LOAL grace climb during early flight so blind-fired K missiles can climb over buildings and catch the laser
      if (m.age < 2.8 && m.loft) {
        m.state = 'LOFT';
        const hLen = Math.hypot(ux, uz) || 1;
        const c = 18 * DEG;
        const res = steerTowardDir(m, (ux / hLen) * Math.cos(c), Math.sin(c), (uz / hLen) * Math.cos(c), availG, 2.6);
        m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
        return res.gUsed;
      }
      m.lostFor += dt;
      if (m.lostFor > spec.memory) {
        m.state = 'BALLISTIC';
        return 0;
      }
      m.state = 'COAST';
      m.tx += m.tvx * dt; m.ty += m.tvy * dt; m.tz += m.tvz * dt;
    }
    return applyLoftOrAPN(m, spec, m.tx, m.ty, m.tz, m.tvx, m.tvy, m.tvz, availG, dt, true);
  }

  // 2. Hellfire L (Millimetre-Wave Fire-and-Forget, FCR handoff -> active terminal radar)
  function guideMMW(m, spec, dt, availG) {
    const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;
    // Extrapolate handoff point during midcourse
    m.tx += m.tvx * dt; m.ty += m.tvy * dt; m.tz += m.tvz * dt;
    const distEst = Math.hypot(m.tx - m.x, m.ty - m.y, m.tz - m.z);

    if (distEst <= spec.activeRange) {
      // Terminal active MMW radar turns ON — completely immune to flares, checks missile's own LOS & cone
      let locked = false;
      if (m.target && radar && radar.alive(m.target)) {
        radar.pointOf(m.target, _a);
        radar.velocityOf(m.target, _b);
        const dx = _a.x - m.x, dy = _a.y - m.y, dz = _a.z - m.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        const dot = (dx * ux + dy * uy + dz * uz) / dist;
        const drift = Math.hypot(_a.x - m.tx, _a.z - m.tz);
        if (dot >= Math.cos(spec.activeCone) && drift < 85 && radar.clear(m.x, m.y, m.z, _a.x, _a.y + 0.6, _a.z, 4)) {
          locked = true;
          m.tx = _a.x; m.ty = _a.y; m.tz = _a.z;
          m.tvx = _b.x; m.tvy = _b.y; m.tvz = _b.z;
          m.lostFor = 0;
          m.state = 'ACTIVE';
        }
      }
      if (!locked) {
        m.lostFor += dt;
        if (m.lostFor > spec.memory) {
          m.state = 'BALLISTIC';
          return 0;
        }
        m.state = 'COAST';
      }
    } else {
      m.state = 'GUIDE';
    }
    return applyLoftOrAPN(m, spec, m.tx, m.ty, m.tz, m.tvx, m.tvy, m.tvz, availG, dt, true);
  }

  // 3. JAGM (Dual-Mode: SAL priority when laser is live & visible, seamless MMW fallback)
  function guideJAGM(m, spec, dt, availG, laser) {
    if (m.submode === 'sal') return guideSAL(m, spec, dt, availG, laser);
    if (m.submode === 'mmw') return guideMMW(m, spec, dt, availG);
    // DUAL mode: try laser first; if laser is off or blocked, seamlessly fall back to MMW without losing track
    const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;
    if (laser?.active && !laser.blocked) {
      const dx = laser.x - m.x, dy = laser.y - m.y, dz = laser.z - m.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      if ((dx * ux + dy * uy + dz * uz) / dist >= Math.cos(spec.fov) && (!radar || radar.clear(m.x, m.y, m.z, laser.x, laser.y + 0.5, laser.z, 4))) {
        m.tx = laser.x; m.ty = laser.y; m.tz = laser.z;
        m.tvx = laser.vx || 0; m.tvy = laser.vy || 0; m.tvz = laser.vz || 0;
        m.lostFor = 0;
        m.state = 'GUIDE';
        return applyLoftOrAPN(m, spec, m.tx, m.ty, m.tz, m.tvx, m.tvy, m.tvz, availG, dt, true);
      }
    }
    return guideMMW(m, spec, dt, availG);
  }

  // 4. AIM-92 Stinger (Passive IR + Dual-Color CCM Flare Countermeasure + Police Self-Defense Trigger)
  function guideStinger(m, spec, dt, availG, h) {
    const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const ux = m.vx / v, uy = m.vy / v, uz = m.vz / v;

    // If already decoyed onto a flare, chase that flare until proximity airburst or flare burnout
    if (m.decoyed) {
      const f = m.decoyFlare;
      if (f?.live && f.ir > 0.1) {
        const res = computeAPN(m, f.x, f.y, f.z, f.vx, f.vy, f.vz, spec.navN, availG, dt);
        m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
        return res.gUsed;
      }
      m.state = 'BALLISTIC';
      return 0;
    }

    if (!m.target) { m.state = 'BALLISTIC'; return 0; }
    const ev = evaluateAirIR(m.x, m.y, m.z, m.target);
    if (!ev) {
      m.lostFor += dt;
      if (m.lostFor > spec.memory) { m.state = 'BALLISTIC'; return 0; }
      m.state = 'COAST';
      m.tx += m.tvx * dt; m.ty += m.tvy * dt; m.tz += m.tvz * dt;
      const res = computeAPN(m, m.tx, m.ty, m.tz, m.tvx, m.tvy, m.tvz, spec.navN, availG, dt);
      m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
      return res.gUsed;
    }

    // Trigger police helicopter passive defensive flares when player's Stinger closes within 900 m
    if (m.owner === 'player' && m.target.src === 'heli' && ev.dist < ASE.policeFlareRange) {
      flares?.triggerPolice(m.target.ref);
    }

    // Gimbal limit (±40°) & angular tracking rate limit (25°/s)
    const lx = (ev.tx - m.x) / ev.dist, ly = (ev.ty - m.y) / ev.dist, lz = (ev.tz - m.z) / ev.dist;
    const dotGimbal = lx * ux + ly * uy + lz * uz;
    let losRate = 0;
    if (m.hasPrevLos) {
      const d = Math.max(-1, Math.min(1, lx * m.prevLosX + ly * m.prevLosY + lz * m.prevLosZ));
      losRate = Math.acos(d) / Math.max(dt, 1e-3);
    }
    m.prevLosX = lx; m.prevLosY = ly; m.prevLosZ = lz; m.hasPrevLos = true;

    if (dotGimbal < Math.cos(spec.gimbal) || losRate > spec.maxTrackRate) {
      m.lostFor += dt;
      if (m.lostFor > spec.memory) { m.state = 'BALLISTIC'; return 0; }
      m.state = 'COAST';
      return 0;
    }

    // Evaluate all burning flares in IFOV (±6° around LOS to target) with Stinger CCM logic
    if (!m.target.isFlare && flares) {
      const cosIfov = Math.cos(spec.ifov);
      let flareSum = 0, bestFlare = null, bestFlareSig = 0;
      const targetSpeed = Math.hypot(ev.tvx, ev.tvy, ev.tvz);
      for (const f of flares.activeFlares()) {
        const fev = evaluateAirIR(m.x, m.y, m.z, { isFlare: true, flare: f });
        if (!fev) continue;
        const flx = (fev.tx - m.x) / fev.dist, fly = (fev.ty - m.y) / fev.dist, flz = (fev.tz - m.z) / fev.dist;
        const sepDot = Math.max(-1, Math.min(1, flx * lx + fly * ly + flz * lz));
        if (sepDot < cosIfov) continue;
        const sepAng = Math.acos(sepDot);
        // Dual-color CCM: flare right on top of a non-maneuvering target is attenuated (0.50);
        // flares separating 0.8°..5.5° (especially with evasive maneuver or multi-flare salvo) overwhelm CCM.
        const ccm = sepAng < 0.8 * DEG && targetSpeed < 10 ? 0.50 : sepAng < 5.5 * DEG ? 0.92 : 0.65;
        const wSig = fev.signal * ccm;
        flareSum += wSig;
        if (wSig > bestFlareSig) { bestFlareSig = wSig; bestFlare = f; }
      }
      const ratio = flareSum / Math.max(ev.signal, 1e-4);
      if (ratio > spec.decoyRatio && bestFlare) {
        m.decoyCharge += dt * (ratio - 0.9);
        if (m.decoyCharge >= spec.decoyChargeTime) {
          m.decoyed = true;
          m.decoyFlare = bestFlare;
          m.state = 'DECOYED';
          if (m.owner === 'police') {
            ase.evadedTimer = 2.6;
            notice('MISSILE DECOYED!', 1.8);
            log('[apache] player flares decoyed incoming police Stinger');
          } else {
            notice('STINGER DECOYED BY FLARES', 1.8);
            log('[apache] player Stinger decoyed by flares');
          }
          return 0;
        }
      } else {
        m.decoyCharge = Math.max(0, m.decoyCharge - dt * 0.6);
      }
    }

    m.lostFor = 0;
    m.state = 'GUIDE';
    m.tx = ev.tx; m.ty = ev.ty; m.tz = ev.tz;
    m.tvx = ev.tvx; m.tvy = ev.tvy; m.tvz = ev.tvz;
    const res = computeAPN(m, ev.tx, ev.ty, ev.tz, ev.tvx, ev.tvy, ev.tvz, spec.navN, availG, dt);
    m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
    return res.gUsed;
  }

  // 5. Spike NLOS (Auto-cruise / MITL manual steering / Optical terminal lock)
  function guideSpike(m, spec, dt, availG) {
    // Keyboard WASD / Arrow steering when player is in Spike camera
    if (spikeCam.active && spikeCam.missile === m && cm.keys) {
      const k = cm.keys;
      const yawIn = (k.left ? 1 : 0) - (k.right ? 1 : 0);
      const pitchIn = (k.backward ? 1 : 0) - (k.forward ? 1 : 0); // S pulls nose up, W pushes nose down (flight intuitive)
      if (Math.abs(yawIn) > 0.05 || Math.abs(pitchIn) > 0.05) {
        if (m.state !== 'MANUAL') {
          const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
          m.yaw = Math.atan2(m.vx, m.vz);
          m.pitch = Math.asin(Math.max(-0.85, Math.min(0.65, m.vy / v)));
          m.state = 'MANUAL';
          m.target = null;
        }
        const fovScale = SPIKE_FOVS[spikeCam.fovIdx] / 55;
        m.yaw = wrapAngle(m.yaw + yawIn * 0.95 * fovScale * dt);
        m.pitch = Math.max(-0.92, Math.min(0.52, m.pitch + pitchIn * 0.72 * fovScale * dt));
      }
    }

    if (m.state === 'MANUAL') {
      const dx = Math.cos(m.pitch) * Math.sin(m.yaw);
      const dy = Math.sin(m.pitch);
      const dz = Math.cos(m.pitch) * Math.cos(m.yaw);
      const res = steerTowardDir(m, dx, dy, dz, availG, 4.5);
      m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
      return res.gUsed;
    }

    // Optical terminal lock on a moving vehicle/heli
    if (m.state === 'LOCKED' && m.target) {
      if (radar && radar.alive(m.target)) {
        radar.pointOf(m.target, _a);
        radar.velocityOf(m.target, _b);
        const clear = radar.clear(m.x, m.y, m.z, _a.x, _a.y + 0.6, _a.z, 4);
        if (clear) {
          m.tx = _a.x; m.ty = _a.y; m.tz = _a.z;
          m.tvx = _b.x; m.tvy = _b.y; m.tvz = _b.z;
          m.lostFor = 0;
        } else {
          m.lostFor += dt;
          if (m.lostFor > spec.memory) { m.state = 'GUIDE'; m.target = null; }
        }
      } else {
        m.state = 'GUIDE';
        m.target = null;
      }
      const res = computeAPN(m, m.tx, m.ty, m.tz, m.tvx, m.tvy, m.tvz, spec.navN, availG, dt);
      m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
      return res.gUsed;
    }

    // AUTO cruise: climb above city skyline until within ~600m of target, then dive cleanly onto (tx, ty, tz)
    m.state = 'GUIDE';
    const dx = m.tx - m.x, dz = m.tz - m.z;
    const hDist = Math.hypot(dx, dz);
    const floor = groundHeight(m.x, m.z);
    if (hDist > 520) {
      const cruiseY = Math.max(floor + 95, m.ty + 90);
      const wy = Math.max(-0.3, Math.min(0.42, (cruiseY - m.y) / Math.max(220, hDist * 0.45)));
      const ux = dx / (hDist || 1), uz = dz / (hDist || 1);
      const c = Math.sqrt(Math.max(0.1, 1 - wy * wy));
      const res = steerTowardDir(m, ux * c, wy, uz * c, availG, 3.0);
      m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
      return res.gUsed;
    }
    const res = computeAPN(m, m.tx, m.ty, m.tz, 0, 0, 0, spec.navN, availG, dt);
    m.vx += res.ax * dt; m.vy += res.ay * dt; m.vz += res.az * dt;
    return res.gUsed;
  }

  // --- Police Helicopter Conditional Retaliation & ASE Warnings (Scheme A + Provoke-only) ------------------------------
  function provokePolice() {
    const ph = traffic?.policeHeli;
    if (!ph?.active || ph.taken) return;
    if (ase.provoked <= 0) log('[apache] police helicopter alerted (hostile retaliation active)');
    ase.provoked = ASE.retaliateDuration;
  }

  function updateASE(dt, h, armed) {
    if (ase.provoked > 0) ase.provoked = Math.max(0, ase.provoked - dt);
    if (ase.policeCooldown > 0) ase.policeCooldown = Math.max(0, ase.policeCooldown - dt);
    if (ase.evadedTimer > 0) ase.evadedTimer = Math.max(0, ase.evadedTimer - dt);
    if (ase.impactTimer > 0) ase.impactTimer = Math.max(0, ase.impactTimer - dt);

    ase.rwrLock = false;
    ase.mawActive = false;

    if (!armed || !h) { ase.rwrProgress = 0; return; }

    // 1. Check incoming live police missiles for MAW
    let nearestThreat = null, nearestDist = Infinity;
    for (const m of pool) {
      if (!m.live || m.owner !== 'police' || m.decoyed || m.state === 'BALLISTIC' || m.state === 'STALL') continue;
      const d = Math.hypot(m.x - h.position.x, m.y - h.position.y, m.z - h.position.z);
      if (d < nearestDist) { nearestDist = d; nearestThreat = m; }
    }
    if (nearestThreat) {
      ase.mawActive = true;
      ase.mawRange = nearestDist;
      ase.mawBearing = Math.atan2(nearestThreat.x - h.position.x, nearestThreat.z - h.position.z);
      ase.mawToneClock -= dt;
      if (ase.mawToneClock <= 0) {
        audio?.cue('mawAlert', h.position, 0.9);
        ase.mawToneClock = 0.22;
      }
    } else {
      ase.mawToneClock = 0;
    }

    // 2. Stage 1 RWR tracking radar lock from provoked police helicopter -> launches Stinger at 2.5s
    const ph = traffic?.policeHeli;
    if (ph?.active && !ph.taken && ase.provoked > 0 && ase.policeCooldown <= 0 && !ase.mawActive) {
      const dx = h.position.x - ph.position.x, dy = (h.position.y + 1.6) - (ph.position.y + 1.4), dz = h.position.z - ph.position.z;
      const dist = Math.hypot(dx, dy, dz);
      const inRange = dist >= ASE.minRange && dist <= ASE.maxRange;
      const los = inRange && (!radar || radar.clear(ph.position.x, ph.position.y + 1.4, ph.position.z, h.position.x, h.position.y + 1.6, h.position.z, 6));
      if (los) {
        ase.rwrLock = true;
        ase.rwrBearing = Math.atan2(ph.position.x - h.position.x, ph.position.z - h.position.z);
        ase.rwrProgress += dt / ASE.rwrLockTime;
        ase.rwrToneClock -= dt;
        if (ase.rwrToneClock <= 0) {
          audio?.cue('rwrLock', h.position, 0.72);
          ase.rwrToneClock = Math.max(0.18, 0.42 - ase.rwrProgress * 0.2);
        }
        if (ase.rwrProgress >= 1) {
          // Stage 2: Launch police Stinger at player's Apache!
          ase.rwrProgress = 0;
          ase.policeCooldown = ASE.fireCooldown;
          const hdg = ph.heading ?? 0;
          const sp = ph.speed ?? 0;
          launch({
            kind: 'stinger', owner: 'police', loft: false,
            pos: { x: ph.position.x, y: ph.position.y + 0.8, z: ph.position.z },
            dir: { x: dx, y: dy + 4, z: dz },
            baseVel: { x: Math.sin(hdg) * sp, y: 0, z: Math.cos(hdg) * sp },
            target: { isPlayer: true, ref: h, id: -999 }
          });
          notice('MISSILE LAUNCH! Press [J] for flares', 2.2);
        }
      } else {
        ase.rwrProgress = Math.max(0, ase.rwrProgress - dt * 1.6);
      }
    } else {
      ase.rwrProgress = 0;
    }
  }

  // --- Frame update & rendering ----------------------------------------------------------------------------------------
  function update(dt, { h, cam, armed, weapon, stingerMode, laser }) {
    dt = Math.min(dt, 0.05);

    // Exit Spike camera cleanly if player left helicopter, opened map, entered split-screen, or teleported
    if (spikeCam.active && (!armed || cm.activeMode !== 'helicopter')) {
      exitSpikeCam(true);
    }

    // Stinger pre-launch seeker runs when Stinger is selected (and not inside Spike cam)
    if (weapon === 'stinger' && !spikeCam.active) {
      updateStingerSeeker(dt, h, cam, stingerMode, armed);
    } else {
      seeker.active = false; seeker.acquiring = false; seeker.locked = false; seeker.progress = 0; seeker.target = null;
    }

    // Active radar selection on police helicopter also alerts it
    if (armed && radar?.selected()?.src === 'heli') provokePolice();

    updateASE(dt, h, armed);

    let n = 0;
    for (const m of pool) {
      if (!m.live) continue;
      stepMissile(m, dt, h, laser);
      if (!m.live) continue;
      // Don't draw the active Spike missile right inside its own nose camera
      if (spikeCam.active && spikeCam.missile === m) continue;
      const v = Math.hypot(m.vx, m.vy, m.vz) || 1;
      _w.set(m.vx / v, m.vy / v, m.vz / v);
      _q.setFromUnitVectors(_z, _w);
      mesh.setMatrixAt(n++, _m.compose(_p.set(m.x, m.y, m.z), _q, _s));
    }
    mesh.count = n;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  }

  // Latest active player missile for compact HUD status readout
  function activePlayerMissile() {
    let best = null;
    for (const m of pool) {
      if (!m.live || m.owner !== 'player') continue;
      if (!best || m.id > best.id) best = m;
    }
    return best;
  }

  function readout() {
    const m = activePlayerMissile();
    const sm = spikeCam.missile;
    const spikeInfo = spikeCam.active ? {
      active: true,
      live: Boolean(sm?.live),
      mode: sm?.state === 'MANUAL' ? 'MANUAL' : sm?.state === 'LOCKED' ? 'LOCKED' : 'AUTO',
      rem: sm?.live ? Math.max(0, Math.ceil(sm.life - sm.age)) : 0,
      alt: sm?.live ? Math.max(0, Math.round(sm.y - groundHeight(sm.x, sm.z))) : 0,
      spd: sm?.live ? Math.round(Math.hypot(sm.vx, sm.vy, sm.vz)) : 0,
      rng: sm?.live ? Math.hypot(sm.tx - sm.x, sm.ty - sm.y, sm.tz - sm.z) : 0,
      fov: SPIKE_FOVS[spikeCam.fovIdx],
      lockedTarget: sm?.live && sm.state === 'LOCKED' ? { x: sm.tx, y: sm.ty, z: sm.tz } : null
    } : null;

    let inFlight = null;
    if (m) {
      const dist = Math.hypot(m.tx - m.x, m.ty - m.y, m.tz - m.z);
      const spd = Math.max(60, Math.hypot(m.vx, m.vy, m.vz));
      inFlight = {
        kind: m.kind,
        name: MISSILES[m.kind].name,
        state: m.state,
        tof: Math.min(99, Math.ceil(dist / spd)),
        rem: Math.max(0, Math.ceil(m.life - m.age)),
        canCam: m.kind === 'spike' && !spikeCam.active
      };
    }

    return {
      seeker: { ...seeker },
      inFlight,
      spikeCam: spikeInfo,
      ase: {
        rwrLock: ase.rwrLock,
        rwrProgress: ase.rwrProgress,
        rwrBearing: ase.rwrBearing,
        mawActive: ase.mawActive,
        mawBearing: ase.mawBearing,
        mawRange: ase.mawRange,
        evaded: ase.evadedTimer > 0,
        impact: ase.impactTimer > 0
      }
    };
  }

  function clear() {
    exitSpikeCam(true);
    for (const m of pool) m.live = false;
    mesh.count = 0;
    ase.provoked = 0; ase.rwrProgress = 0; ase.rwrLock = false; ase.mawActive = false;
  }

  function dispose() {
    exitSpikeCam(true);
    scene.remove(group);
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  return {
    update, launch, readout, provokePolice,
    enterSpikeCam, exitSpikeCam, reenterSpikeCam,
    spikeDrag, spikeWheel, spikeSetAuto, spikeOpticalLock,
    isSpikeCam: () => spikeCam.active,
    hasLive: () => pool.some((m) => m.live),
    clear, dispose
  };
}

export { createApacheMissiles };
