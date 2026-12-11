import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { random, log } from '../lamp-game.js';
import { groundHeight, riverDepth, waterLevel, stadiumGround } from './terrain.js';
import { bowlSurface } from './stadium-shape.js';
import { roofHeightAt, isStadium } from './controllers.js';
import { isTypingInField } from './city-config.js';
import { TIER, XBOX } from './device-tier.js';
import { GUN, HYDRA, LOADOUTS, WEAPON_ORDER, WEAPON_READY, WEAPON_NAMES, armLoadout, DEFAULT_LOADOUT } from './apache.js';

// The Apache's weapons (design.md 4, phase P1): the M230 chain gun and Hydra 70 rockets, fired from the hardpoints
// apache.js lists, on the helicopter the player flies (the H145 until the Apache's airframe comes, P5).
//
// - The line of sight (LOS) is the camera's: the middle of the view, as the pilot's helmet sight is (design.md 4.4).
//   It's cast into the city each frame; where it meets the ground, the water, a building or a vehicle is the aim
//   point, and its distance the laser range (the LRF, design.md 5.2) the fire control works from.
// - The gun follows the LOS within its turret's limits, leads for the aircraft's own motion and lifts for the round's
//   drop; K held (or a click) fires a burst of the length chosen with ] and [. Every round is a tracer.
// - Rockets fly where the fire control's ballistic solution says, once the pilot has the nose within 12° of the LOS
//   (the steering cursor on the HUD); a press fires a salvo (1, 2, 4 or 8), rippled from alternate pods.
// - Every round and rocket is tested each frame along the whole stretch it flew (a swept segment: a round goes 13 m a
//   frame) against the ground, the river, building colliders, traffic, parked cars, people and the police helicopter,
//   and explodes where it first meets one (explosions.js). Animals are never hit (APP.md's rule). Nothing hit is
//   harmed (design.md 1, 6.2).
// - Landing and sitting still for a few seconds rearms the loadout; \ on the ground changes it (the four presets).
// - The fire-control radar (apache-radar.js, P2) runs while the weapons are up; its picture is the helmet display's.
//
// Keys (design.md 7): Tab the next weapon, K fire (held for the gun; a mouse click also fires, told apart from a
// drag that orbits the camera), ] and [ the burst or salvo, P the laser designator on and off (for the Hellfire K, P3),
// U the radar's mode (GTM, ATM, off), Z the radar's next target, \ the loadout (landed).

const LOW = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const MAX_ROUNDS = LOW ? 60 : 200;
const G = 9.8;
const LOS_REACH = 4000;
const CLICK_MOVE = 6, CLICK_MS = 350;
const REARM_STILL = 3; // s on the ground, still

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += random(); return (s - 2) * 1.73; };

// `cm`: the player's controllers (controllers.js), `traffic`: traffic.js's system, `explosions`: explosions.js,
// `audio`: audio-system.js, `canvas`: the city's canvas (for clicks), `notice(text, s)`, `camera()`: the camera aimed
// with, or null when the view isn't one that follows the helicopter, `enabled()`: whether the weapons are up now,
// `radar`: apache-radar.js's, run while they are
function createApacheWeapons({ scene, cm, traffic, explosions, audio, canvas, notice = () => {}, camera = () => null, enabled = () => true,
  radar = null }) {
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
    laser: false,
    armed: false,
    // the line of sight: where it meets something, and its range from the helicopter (the LRF)
    los: { hit: false, x: 0, y: 0, z: 0, range: 0, what: '' },
    gunLimit: false,
    rocketAz: 0, // rad: the LOS's bearing off the nose (the steering cursor), + to the left
    rocketEl: 0,
    rocketOk: false,
    stillFor: 0,
    onFloor: false,
    shotsFired: 0
  };
  const ammo = (weapon) => state.loadout.stations.reduce((n, s) => n + (s.weapon === weapon ? s.left : 0), 0);
  const carried = (weapon) => state.loadout.stations.some((s) => s.weapon === weapon);

  // --- input ---------------------------------------------------------------------------------------------------------
  // (made again with a change of the code: the last run's listeners let go of)
  globalThis.__apacheInput?.abort();
  const input = globalThis.__apacheInput = new AbortController();
  const signal = { signal: input.signal };
  let triggerHeld = false, triggerPressed = false, clickShots = 0;
  const usable = (e) => e.isTrusted && !isTypingInField(e) && !cm.keysSuspended && !e.metaKey && !e.ctrlKey && !e.altKey && state.armed;
  window.addEventListener('keydown', (e) => {
    if (!usable(e)) return;
    switch (e.code) {
      case 'KeyK':
        if (!triggerHeld) triggerPressed = true;
        triggerHeld = true;
        break;
      case 'Tab':
        e.preventDefault();
        if (!e.repeat) cycleWeapon(e.shiftKey ? -1 : 1);
        break;
      case 'BracketRight': case 'BracketLeft':
        if (!e.repeat) stepQuantity(e.code === 'BracketRight' ? 1 : -1);
        break;
      case 'KeyP':
        if (!e.repeat) {
          state.laser = !state.laser;
          log(`[apache] laser designator ${state.laser ? 'on' : 'off'}`);
        }
        break;
      case 'KeyU':
        if (!e.repeat && radar) {
          const mode = radar.cycleMode();
          notice(mode === 'off' ? 'Radar off' : mode === 'gtm' ? 'Radar: ground targets (GTM)' : 'Radar: air targets (ATM)', 1.5);
        }
        break;
      case 'KeyZ':
        if (!e.repeat && radar) {
          const t = radar.next();
          if (t) log(`[apache] radar target ${t.n}: ${radar.CLASSES[t.cls].name.toLowerCase()} at ${Math.round(t.range)} m`);
        }
        break;
      case 'Backslash':
        if (!e.repeat) nextLoadout();
        break;
    }
  }, signal);
  window.addEventListener('keyup', (e) => { if (e.code === 'KeyK') triggerHeld = false; }, signal);
  window.addEventListener('blur', () => { triggerHeld = false; }, signal);
  // a click (not a drag that orbits the camera, nor a touch: no weapons on a touch screen yet) fires
  let down = null;
  canvas?.addEventListener('pointerdown', (e) => {
    down = e.button === 0 && e.pointerType !== 'touch' ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  }, signal);
  canvas?.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return;
    const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < CLICK_MOVE && performance.now() - down.t < CLICK_MS;
    down = null;
    if (click && state.armed) clickShots++;
  }, signal);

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
  // the next of the preset loadouts (design.md 4.3), changed only on the ground
  function nextLoadout() {
    if (!state.onFloor) { notice('Land to change the loadout', 1.5); return; }
    const keys = Object.keys(LOADOUTS);
    state.loadout = armLoadout(keys[(keys.indexOf(state.loadout.key) + 1) % keys.length]);
    cm.entities.helicopter.apache?.setLoadout(state.loadout); // (its stores on the pylons: apache-model.js)
    if (!carried(state.weapon)) state.weapon = 'gun';
    burstLeft = 0; salvoLeft = 0;
    notice(`Loadout: ${state.loadout.name}`, 2);
    log(`[apache] loadout ${state.loadout.name}`);
  }
  function stepQuantity(step) {
    if (state.weapon === 'gun') state.burst = Math.max(0, Math.min(GUN.bursts.length - 1, state.burst + step));
    else if (state.weapon === 'hydra') state.salvo = Math.max(0, Math.min(HYDRA.salvos.length - 1, state.salvo + step));
  }

  // --- what's in the way: the ground, water, buildings, vehicles, people --------------------------------------------
  // Targets near the helicopter, in 32 m cells, built again each frame the weapons are up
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

  // the surface under (x, z) for something at height y: the stadium's bowl, the river's water or the ground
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

  // a segment against an axis-aligned box: [tEnter, tExit] within 0..1, or null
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

  // The first thing the segment from (x0, y0, z0) to (x1, y1, z1) meets, or null. `hit` is reused: copy what's kept.
  const hit = { t: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, surface: 'ground', wall: null, what: '' };
  const colliderList = [];
  function sweep(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return null;
    let best = 1.01;
    // the ground and the water, sampled every 2.5 m (skipped when the whole stretch is well above the ground)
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
    // buildings, walls, trees, poles and parked cars (the collision grid's colliders)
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
          // (onto a roof from above: its face is up; else a wall, turned back the way the round came)
          if (y > top - 0.6 && dy < 0) { hit.nx = 0; hit.ny = 1; hit.nz = 0; } else { hit.nx = -dx / h; hit.ny = 0; hit.nz = -dz / h; }
          hit.surface = c.parked ? 'vehicle' : 'building';
          hit.wall = c.wall ?? null;
          hit.what = c.parked ? 'a parked car' : c.thin ? 'a tree or pole' : 'a building';
          break;
        }
      }
    }
    // traffic and people: each a box turned its way
    if (clear < 40) {
      for (const v of targetsAlong(x0, z0, x1, z1)) {
        const person = v._target === 2;
        const gy = v._gy ?? groundHeight(v.x, v.z);
        const yaw = (v.yaw ?? 0) + (v.yawOffset ?? 0), sn = Math.sin(yaw), cs = Math.cos(yaw);
        // into the box's own frame: along (its forward) and across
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
    if (best > 1) return null;
    hit.t = best;
    hit.x = x0 + dx * best; hit.y = y0 + dy * best; hit.z = z0 + dz * best;
    return hit;
  }

  // --- the line of sight and the laser range --------------------------------------------------------------------------
  const camDir = new THREE.Vector3();
  function castLos(cam, h) {
    const L = state.los;
    cam.getWorldDirection(camDir);
    // from where the helicopter is along the view's line, not from the camera behind it (nothing between counts)
    const ox = cam.position.x, oy = cam.position.y, oz = cam.position.z;
    const ahead = Math.max(0, (h.position.x - ox) * camDir.x + (h.position.y - oy) * camDir.y + (h.position.z - oz) * camDir.z) + 4;
    let x = ox + camDir.x * ahead, y = oy + camDir.y * ahead, z = oz + camDir.z * ahead;
    let gone = ahead;
    L.hit = false;
    while (gone < LOS_REACH) {
      // long steps high over the ground, short ones near it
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

  // --- firing -----------------------------------------------------------------------------------------------------------
  let burstLeft = 0, burstByKey = false, gunClock = 0, salvoLeft = 0, rippleClock = 0, podTurn = 0, losFrame = 0;
  const muzzle = new THREE.Vector3(), heliVel = new THREE.Vector3(), pivotQ = new THREE.Quaternion();

  function launch(kind, x, y, z, vx, vy, vz, life) {
    const r = rounds[roundCursor];
    roundCursor = (roundCursor + 1) % MAX_ROUNDS;
    Object.assign(r, { live: true, kind, x, y, z, vx, vy, vz, age: 0, life, n: ++roundSeq, trailCarry: 0 });
    return r;
  }

  // a direction in the aircraft's frame (az + left, el + up) to the world
  function bodyDir(az, el, out) {
    out.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    return out.applyQuaternion(pivotQ);
  }

  // Where the turret points this frame: at the LOS's aim point, led for the helicopter's own motion and lifted for the
  // round's drop over its time of flight (with the air's drag on it), held within the turret's limits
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
    h.apache?.aimGun(gunAim.az, gunAim.el); // (the chin turret on the model turns with it: apache-model.js)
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

  // The rocket's flight in the vertical plane it's fired in: launched at `el` with the helicopter's speed along it
  // (`along`) and its climb (`climb`), where it is when it has gone `reach` m across (its height), or null if it falls
  // short. Integrated as the rockets themselves are (stepRound).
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

  // the elevation that puts a rocket on the aim point, or null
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
    // alternate sides
    const pod = pods.find((s) => s.side === (podTurn ? -1 : 1)) || pods[0];
    podTurn ^= 1;
    h.tiltPivot.localToWorld(muzzle.set(pod.pos[0], pod.pos[1], pod.pos[2] + 0.9));
    const L = state.los;
    // the bearing: the LOS's, held within the fire control's reach either side of the nose
    const bearing = h.heading + Math.max(-HYDRA.az, Math.min(HYDRA.az, state.rocketAz));
    let el = rocketSolution(muzzle, L, bearing);
    if (el === null) el = Math.atan2(L.y - muzzle.y, Math.hypot(L.x - muzzle.x, L.z - muzzle.z));
    // (the elevation over the horizon the pylons and the aircraft's attitude can give)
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
    // a rocket's smoke trail while its motor burns, a puff every few metres, and its flame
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
    // (a tracer held to about 1.5 pixels across, so a burst far off still shows as streaks)
    const perPixel = lastCam ? 2 * Math.tan((lastCam.fov || 55) * Math.PI / 360) / Math.max(200, window.innerHeight) : 0;
    for (const r of rounds) {
      if (!r.live) continue;
      const v = Math.hypot(r.vx, r.vy, r.vz) || 1;
      _w.set(r.vx / v, r.vy / v, r.vz / v);
      _q.setFromUnitVectors(_z, _w);
      if (r.kind === 'gun') {
        // a streak the length the round flies in about a sixtieth of a second, held to 14 m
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
    cm.weaponsUp = state.armed; // (the chase view frames the gunsight past the rotor: cameras.js)
    if (!state.armed) { triggerHeld = false; triggerPressed = false; clickShots = 0; burstLeft = 0; salvoLeft = 0; h.apache?.aimGun(0, -0.08); }
    if (state.armed && !was) log(`[apache] weapons up: ${state.loadout.name} loadout, ${ammo('gun')} rounds, ${ammo('hydra')} rockets`);
    radar?.update(dt, h, state.armed);
    const any = rounds.some((r) => r.live);
    if (!state.armed && !any) { tracers.count = rockets.count = 0; return; }

    h.tiltPivot.updateWorldMatrix(true, false);
    h.tiltPivot.getWorldQuaternion(pivotQ);
    heliVel.set(Math.sin(h.heading) * h.speed, h.verticalSpeed, Math.cos(h.heading) * h.speed);
    indexTargets(h.position.x, h.position.z);

    if (state.armed) {
      // (on the low tiers the line of sight is cast every other frame)
      if (!LOW || (losFrame ^= 1)) castLos(cam, h);
      aimGun(h);
      const L = state.los;
      state.rocketAz = wrapAngle(Math.atan2(L.x - h.position.x, L.z - h.position.z) - h.heading);
      state.rocketEl = Math.atan2(L.y - h.position.y, Math.hypot(L.x - h.position.x, L.z - h.position.z));
      state.rocketOk = Math.abs(state.rocketAz) <= HYDRA.az && state.rocketEl >= HYDRA.el[0] && state.rocketEl <= HYDRA.el[1];

      // the trigger: a press starts a burst or a salvo; the gun's burst stops when K is let go, a click's runs out
      const pressed = triggerPressed || clickShots > 0;
      if (pressed) {
        if (state.weapon === 'gun') {
          if (ammo('gun') <= 0) notice('Gun: no rounds left', 1.5);
          else { burstLeft = GUN.bursts[state.burst]; burstByKey = triggerPressed && !clickShots; }
        } else if (state.weapon === 'hydra') {
          if (ammo('hydra') <= 0) notice('Rockets: none left', 1.5);
          else if (salvoLeft <= 0) { salvoLeft = HYDRA.salvos[state.salvo]; rippleClock = 0; }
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

      // rearmed after a few seconds still on the ground
      state.agl = h.position.y - cm.helicopterFloor(h, h.position.y, false);
      const onFloor = state.onFloor = state.agl < 0.15 && Math.abs(h.speed) < 0.5;
      state.stillFor = onFloor ? state.stillFor + dt : 0;
      if (state.stillFor > REARM_STILL && state.loadout.stations.some((s) => s.left < s.full)) {
        state.loadout = armLoadout(state.loadout.key);
        notice('Rearmed', 2);
        log(`[apache] rearmed on the ground: ${state.loadout.name}`);
      }
    }

    for (const r of rounds) if (r.live) stepRound(r, dt);
    drawRounds();
  }

  // the HUD's reading of it all (apache-hud.js)
  function readout() {
    const w = state.weapon;
    return {
      armed: state.armed, weapon: w, name: WEAPON_NAMES[w], left: ammo(w),
      quantity: w === 'gun' ? GUN.bursts[state.burst] : w === 'hydra' ? HYDRA.salvos[state.salvo] : 1,
      los: state.los, gunLimit: w === 'gun' && state.gunLimit, rocketAz: state.rocketAz, rocketOk: state.rocketOk,
      rocketAzLimit: HYDRA.az, laser: state.laser, loadout: state.loadout.name,
      firing: burstLeft > 0 || salvoLeft > 0,
      // the flight (for the helmet display's speed, heights, heading, horizon and velocity vector) and the radar's picture
      heli: cm.entities.helicopter, agl: state.agl ?? 0,
      radar: radar?.readout() ?? null
    };
  }

  function dispose() {
    input.abort();
    scene.remove(group);
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  return { update, readout, state, dispose, sweep };
}

export { createApacheWeapons };
