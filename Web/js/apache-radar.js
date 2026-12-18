import * as THREE from 'three/webgpu';
import { log } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { roofHeightAt, isStadium } from './controllers.js';
import { TIER, XBOX } from './device-tier.js';
import { RADOME, FCR } from './apache.js';

// The Longbow's AN/APG-78 fire-control radar, FCR (design.md 5.1, 5.4; phase P2), on the helicopter the player flies.
//
// - Two modes, U to step through them: the ground mode (GTM) sweeps a 90° sector ahead of the nose back and forth, the
//   air mode (ATM) turns all the way round; or off.
// - The beam moves across the sector, and a target is looked at as the beam passes its bearing: its position is the one
//   it had then, until the beam comes round again (a scanning radar's picture, not a live one).
// - It looks from the top of the mast (RADOME, apache.js), and only what that point can see is found: the ground and
//   buildings in the way hide a target (`clear`). So the helicopter can hide behind a building with only the radome
//   over the roof, and still find what's beyond: the Longbow's "mast masking".
// - What it finds is classed (a car, a truck or bus, a police car, a helicopter, an aeroplane), moving or still, and the
//   16 most threatening are ranked: the police helicopter first, then aircraft, police cars, moving vehicles, stationary
//   ones, nearer before farther. The first is the selected one; Z steps through the list.
// - What it finds is shown on the helmet display (apache-hud.js): a symbol and priority number on each target, the
//   selected one boxed, and a small radar scope with the beam and the targets around the helicopter.
//
// The targets: the traffic (not the bikes), the buses, the parked cars (only within FCR.stillReach: there are
// thousands), the police helicopter while it's up, and the made-up flights (planes.js `sim`). Never the real flights
// from the live feed (design.md Q2), never people or animals.

const LOW = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const CANDIDATES = LOW ? 32 : FCR.candidates;
const TWO_PI = Math.PI * 2;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the class's rank (design.md 5.1: by threat) and its name on the HUD
const CLASSES = {
  heli: { rank: 1000, name: 'HELO' },
  fixed: { rank: 700, name: 'FXD WING' },
  police: { rank: 520, name: 'POLICE' },
  truck: { rank: 380, name: 'TRUCK' },
  wheeled: { rank: 360, name: 'WHEELED' }
};

// `cm`: the player's controllers (controllers.js: the helicopter, the colliders); `traffic`: traffic.js's system;
// `parkedCars`: parked-cars.js's; `planes()`: planes.js's map of flights now
function createApacheRadar({ cm, traffic, parkedCars = null, planes = () => null }) {
  const state = {
    mode: 'gtm', // 'gtm' | 'atm' | 'off'
    beam: 0, // rad: the beam's bearing off the nose (+ left), or (ATM) off north
    dir: 1, // the GTM sweep's way across
    scans: 0,
    progress: 0, // 0..1 through this scan
    lostTimer: 0 // s remaining to show TGT LOST after a selected target disappears
  };
  const tracks = new Map(); // id -> track
  const list = []; // the priority list, best first
  let selectedId = 0;
  let autoPick = true; // select list[0] once on first scan after radar enable/mode change
  const ids = new WeakMap();
  let nextId = 1;
  const idOf = (ref) => { let id = ids.get(ref); if (!id) ids.set(ref, (id = nextId++)); return id; };

  // --- the targets there are --------------------------------------------------------------------------------------------
  // Each candidate: { id, ref, src: 'traffic' | 'parked' | 'heli' | 'plane', cls, bearing (world, from north), d }
  const pool = [];
  const candidates = [];
  let cursor = 0; // candidates are sorted by the order the beam meets them; the next one not yet looked at
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), mast = new THREE.Vector3();

  function trafficClass(v) {
    if (v.cruiser) return 'police';
    if (v.bus || v.big || v.bodyType === 'semi' || v.bodyType === 'wedgetruck') return 'truck';
    return 'wheeled';
  }

  function gather(h) {
    pool.length = 0;
    const px = h.position.x, pz = h.position.z;
    const ground = state.mode === 'gtm';
    const R2 = FCR.reach * FCR.reach, S2 = FCR.stillReach * FCR.stillReach;
    const add = (ref, src, cls, x, z, air) => {
      const dx = x - px, dz = z - pz;
      pool.push({ id: idOf(ref), ref, src, cls, air, d: Math.hypot(dx, dz), bearing: Math.atan2(dx, dz) });
    };
    if (ground) {
      for (const list of [traffic?.cars, traffic?.buses]) {
        if (!list) continue;
        for (const v of list) {
          if (!(v.placed || v.out) || v.taken || v.onTrail || v.bodyType === 'bicycle' || v.bodyType === 'ebike') continue;
          const dx = v.x - px, dz = v.z - pz, d2 = dx * dx + dz * dz;
          if (d2 > ((v.speed ?? 0) > FCR.moving ? R2 : S2)) continue;
          add(v, 'traffic', v.bus ? 'truck' : trafficClass(v), v.x, v.z, false);
        }
      }
      for (const c of parkedCars?.colliders ?? []) {
        const p = c.parked;
        if (!p) continue;
        const dx = p.x - px, dz = p.z - pz;
        if (dx * dx + dz * dz < S2) add(p, 'parked', 'wheeled', p.x, p.z, false);
      }
    }
    // the air: the police helicopter and the made-up flights; the ground mode picks out only those low over the ground
    const ph = traffic?.policeHeli;
    if (ph?.active && ph.position && !ph.taken) {
      const low = ph.position.y - groundHeight(ph.position.x, ph.position.z) < 120;
      if (!ground || low) add(ph, 'heli', 'heli', ph.position.x, ph.position.z, true);
    }
    const flights = planes();
    if (flights) for (const [key, p] of flights) {
      if (!p.sim) continue; // (never the real ones: design.md Q2)
      p._key = key;
      const low = p.y - groundHeight(p.x, p.z) < 120;
      if (ground && !low) continue;
      const dx = p.x - px, dz = p.z - pz;
      if (dx * dx + dz * dz < R2 && p.y < 9000) add(p, 'plane', 'fixed', p.x, p.z, true);
    }
    // the nearest, the air ones always
    pool.sort((a, b) => (b.air - a.air) || (a.d - b.d));
    candidates.length = 0;
    for (let i = 0; i < pool.length && candidates.length < CANDIDATES; i++) candidates.push(pool[i]);
    // in the order the beam will meet them
    const heading = h.heading;
    for (const c of candidates) c.order = ground ? wrapAngle(c.bearing - heading) * state.dir : ((c.bearing - state.beam) % TWO_PI + TWO_PI) % TWO_PI;
    candidates.sort((a, b) => a.order - b.order);
    cursor = 0;
  }

  // --- where a target is now ----------------------------------------------------------------------------------------------
  function alive(t) {
    const r = t.ref;
    switch (t.src) {
      case 'traffic': return Boolean((r.placed || r.out) && !r.taken);
      case 'parked': return true;
      case 'heli': return Boolean(r.active);
      case 'plane': return planes()?.get(r._key) === r;
    }
    return false;
  }
  // The middle of the target now (its live position, not the radar's last look), into `out`
  function pointOf(t, out) {
    const r = t.ref;
    switch (t.src) {
      case 'traffic': return out.set(r.x, (r._gy ?? groundHeight(r.x, r.z)) + (r.bus || r.big ? 1.6 : 0.8), r.z);
      case 'parked': return out.set(r.x, (r.g ?? groundHeight(r.x, r.z)) + (r.y || 0) + 0.8, r.z);
      case 'heli': return out.set(r.position.x, r.position.y + 1.4, r.position.z);
      case 'plane': return out.set(r.x, r.y, r.z);
    }
    return out.set(0, 0, 0);
  }
  // its velocity now (m/s), into `out`
  function velocityOf(t, out) {
    const r = t.ref;
    switch (t.src) {
      case 'traffic': { const s = r.speed ?? 0, y = (r.yaw ?? 0) + (r.yawOffset ?? 0); return out.set(Math.sin(y) * s, 0, Math.cos(y) * s); }
      case 'heli': return out.set(Math.sin(r.heading ?? 0) * (r.speed ?? 0), 0, Math.cos(r.heading ?? 0) * (r.speed ?? 0));
      case 'plane': return out.set(r.vx ?? 0, r.vy ?? 0, r.vz ?? 0);
    }
    return out.set(0, 0, 0);
  }

  // --- line of sight (design.md 5.4) ------------------------------------------------------------------------------------
  // Whether nothing solid lies between (x0, y0, z0) and (x1, y1, z1): the ground, sampled along it, and the buildings
  // and walls (not trees, poles or parked cars, which a radar's beam goes through or past); the last few metres before
  // the target aren't tested (its own box, the car beside it)
  const near = [];
  function clear(x0, y0, z0, x1, y1, z1, endPad = 4) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < endPad + 1) return true;
    const end = 1 - endPad / len;
    // the ground, every 12 m (and the endpoints' own ground: a target on a hilltop is seen over the hill)
    const n = Math.ceil(len / 12);
    for (let i = 1; i < n; i++) {
      const t = (i / n) * end;
      const y = y0 + dy * t;
      if (y < groundHeight(x0 + dx * t, z0 + dz * t) + 0.5) return false;
    }
    // buildings: the colliders near each 60 m stretch of the line, the stretch tested against each one's box and roof
    const hlen = Math.hypot(dx, dz) || 1;
    const chunks = Math.max(1, Math.ceil(hlen * end / 60));
    for (let k = 0; k < chunks; k++) {
      const ta = (k / chunks) * end, tb = ((k + 1) / chunks) * end;
      const ya = y0 + dy * ta, yb = y0 + dy * tb;
      const xm = x0 + dx * (ta + tb) / 2, zm = z0 + dz * (ta + tb) / 2;
      // (well over every roof: nothing to test)
      if (Math.min(ya, yb) - groundHeight(xm, zm) > 140) continue;
      near.length = 0;
      for (const c of cm.nearColliders(xm, zm, hlen * (tb - ta) / 2 + 4)) near.push(c);
      for (const c of near) {
        if (c.parked || c.thin || isStadium(c)) continue;
        const top = c.maxY;
        if (Math.min(ya, yb) > top) continue;
        // where the stretch crosses the box in x and z
        let t0 = ta, t1 = tb;
        for (const [o, d, lo, hi] of [[x0, dx, c.minX, c.maxX], [z0, dz, c.minZ, c.maxZ]]) {
          if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 1; t1 = 0; } continue; }
          let a = (lo - o) / d, b = (hi - o) / d;
          if (a > b) { const s = a; a = b; b = s; }
          if (a > t0) t0 = a;
          if (b < t1) t1 = b;
        }
        if (t0 > t1) continue;
        // through it, a few samples against the roof's own height there
        const steps = Math.max(1, Math.ceil((t1 - t0) * len / 3));
        for (let s = 0; s <= steps; s++) {
          const t = t0 + (t1 - t0) * s / steps;
          const x = x0 + dx * t, y = y0 + dy * t, z = z0 + dz * t;
          if (y <= roofHeightAt(c, x, z) && y >= (c.minY ?? -1e4)) return false;
        }
      }
    }
    return true;
  }

  // --- each frame ---------------------------------------------------------------------------------------------------------
  let on = false;
  function update(dt, h, armed) {
    if (state.lostTimer > 0) state.lostTimer = Math.max(0, state.lostTimer - dt);
    const want = armed && state.mode !== 'off';
    if (!want) {
      if (on) { tracks.clear(); list.length = 0; selectedId = 0; autoPick = true; candidates.length = 0; on = false; }
      return;
    }
    if (!on) { on = true; autoPick = true; state.beam = state.mode === 'gtm' ? -FCR.gtmSector / 2 : h.heading; state.dir = 1; state.progress = 0; gather(h); }
    h.tiltPivot.updateWorldMatrix(true, false);
    h.tiltPivot.localToWorld(mast.set(...RADOME));

    // the beam's step this frame, and the candidates it passes
    let done = false;
    if (state.mode === 'gtm') {
      const half = FCR.gtmSector / 2;
      const step = FCR.gtmSector / FCR.gtmScan * dt * state.dir;
      state.beam += step;
      if (state.beam > half || state.beam < -half) { state.beam = Math.max(-half, Math.min(half, state.beam)); done = true; }
      state.progress = state.dir > 0 ? (state.beam + half) / FCR.gtmSector : (half - state.beam) / FCR.gtmSector;
      const reached = state.beam * state.dir;
      while (cursor < candidates.length && (done || candidates[cursor].order <= reached)) look(candidates[cursor++], h);
    } else {
      const step = TWO_PI / FCR.atmScan * dt;
      state.progress += step / TWO_PI;
      state.beam = wrapAngle(state.beam + step);
      if (state.progress >= 1) { state.progress = 1; done = true; }
      const reached = state.progress * TWO_PI;
      while (cursor < candidates.length && (done || candidates[cursor].order <= reached)) look(candidates[cursor++], h);
    }
    if (done) finishScan(h);
  }

  // the beam passes a candidate: seen, if it's there, in range and nothing's in the way
  function look(c, h) {
    const t = tracks.get(c.id) ?? { id: c.id, ref: c.ref, src: c.src, cls: c.cls, air: c.air, x: 0, y: 0, z: 0, vx: 0, vz: 0, moving: false, seen: -99, range: 0, rank: 0, n: 0 };
    if (!alive(t)) return;
    pointOf(t, _a);
    if (state.mode === 'gtm' && Math.abs(wrapAngle(Math.atan2(_a.x - h.position.x, _a.z - h.position.z) - h.heading)) > FCR.gtmSector / 2 + 0.05) return;
    const range = Math.hypot(_a.x - mast.x, _a.y - mast.y, _a.z - mast.z);
    if (range > FCR.reach) return;
    if (!clear(mast.x, mast.y, mast.z, _a.x, _a.y + (t.air ? 0 : 0.6), _a.z, t.air ? 8 : 4)) return;
    velocityOf(t, _b);
    t.x = _a.x; t.y = _a.y; t.z = _a.z; t.vx = _b.x; t.vz = _b.z;
    t.moving = Math.hypot(_b.x, _b.z) > FCR.moving;
    t.seen = state.scans;
    t.range = range;
    tracks.set(t.id, t);
  }

  function finishScan(h) {
    state.scans++;
    // tracks not seen again lately go
    for (const [id, t] of tracks) if (state.scans - 1 - t.seen >= FCR.drop || !alive(t)) tracks.delete(id);
    // the priority list
    const px = h.position.x, pz = h.position.z;
    list.length = 0;
    for (const t of tracks.values()) {
      t.range = Math.hypot(t.x - px, t.y - h.position.y, t.z - pz);
      t.rank = CLASSES[t.cls].rank + (t.moving ? 120 : 0) - t.range / 40;
      list.push(t);
    }
    list.sort((a, b) => b.rank - a.rank);
    if (list.length > FCR.shown) list.length = FCR.shown;
    list.forEach((t, i) => { t.n = i + 1; });
    // Keep cursor on the same entity across priority reorders; if the selected track disappears, clear it rather than
    // silently swapping under the player's trigger (design-p2-p3-p4-zh.md 2, design-p2-p3-p4-fusion-zh.md 3.3B).
    if (selectedId) {
      if (!list.some((t) => t.id === selectedId)) {
        selectedId = 0;
        state.lostTimer = 2.0;
      }
    } else if (autoPick && list.length) {
      selectedId = list[0].id;
      autoPick = false;
    }
    // the next scan: GTM sweeps back the other way, ATM goes on round
    if (state.mode === 'gtm') state.dir = -state.dir;
    state.progress = 0;
    gather(h);
  }

  // --- the controls -------------------------------------------------------------------------------------------------------
  function cycleMode() {
    state.mode = state.mode === 'gtm' ? 'atm' : state.mode === 'atm' ? 'off' : 'gtm';
    tracks.clear(); list.length = 0; selectedId = 0; autoPick = true; state.lostTimer = 0; on = false;
    log(`[apache] radar ${state.mode === 'off' ? 'off' : state.mode.toUpperCase()}`);
    return state.mode;
  }
  // Z: the next target in the list (the one after the selected; back to the first after the last)
  function next() {
    if (!list.length) return null;
    autoPick = false;
    state.lostTimer = 0;
    const i = list.findIndex((t) => t.id === selectedId);
    selectedId = list[(i + 1) % list.length].id;
    return selected();
  }
  // Shift+Z: the previous target in the list
  function prev() {
    if (!list.length) return null;
    autoPick = false;
    state.lostTimer = 0;
    const i = list.findIndex((t) => t.id === selectedId);
    selectedId = list[i <= 0 ? list.length - 1 : i - 1].id;
    return selected();
  }
  function selectById(id) {
    if (!id) { selectedId = 0; autoPick = false; return null; }
    if (list.some((t) => t.id === id)) {
      selectedId = id;
      autoPick = false;
      state.lostTimer = 0;
      return selected();
    }
    return null;
  }
  function clearSelection() { selectedId = 0; autoPick = false; }
  const selected = () => (selectedId && list.find((t) => t.id === selectedId)) || null;

  // All valid air targets right now (police helicopter + made-up sim flights; never live OpenSky flights: design.md Q2)
  function airTargets() {
    const out = [];
    const ph = traffic?.policeHeli;
    if (ph?.active && ph.position && !ph.taken) {
      out.push({ id: idOf(ph), ref: ph, src: 'heli', cls: 'heli', air: true, kind: 'heli' });
    }
    const flights = planes();
    if (flights) for (const [key, p] of flights) {
      if (!p.sim) continue;
      p._key = key;
      out.push({ id: idOf(p), ref: p, src: 'plane', cls: 'fixed', air: true, kind: p.kind === 'jet' ? 'jet' : 'prop' });
    }
    return out;
  }

  // Find the closest live target (air or ground) within `maxCone` rad of a ray `(ox, oy, oz) + dir * t`, clear of LOS
  function findInCone(ox, oy, oz, dx, dy, dz, maxCone, maxRange = 6000, airOnly = false) {
    const cosMin = Math.cos(maxCone);
    let best = null, bestScore = Infinity;
    const consider = (t) => {
      if (!alive(t)) return;
      pointOf(t, _a);
      const vx = _a.x - ox, vy = _a.y - oy, vz = _a.z - oz;
      const dist = Math.hypot(vx, vy, vz);
      if (dist < 15 || dist > maxRange) return;
      const dot = (vx * dx + vy * dy + vz * dz) / dist;
      if (dot < cosMin) return;
      const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (ang >= bestScore) return;
      if (!clear(ox, oy, oz, _a.x, _a.y + (t.air ? 0 : 0.6), _a.z, t.air ? 8 : 4)) return;
      bestScore = ang;
      best = t;
    };
    for (const a of airTargets()) consider(a);
    if (!airOnly) {
      // Check current radar tracks first, then nearby live vehicles
      const seen = new Set();
      for (const t of list) { seen.add(t.id); consider(t); }
      for (const arr of [traffic?.cars, traffic?.buses]) {
        if (!arr) continue;
        for (const v of arr) {
          if (!(v.placed || v.out) || v.taken || v.onTrail || v.bodyType === 'bicycle' || v.bodyType === 'ebike') continue;
          const id = idOf(v);
          if (seen.has(id)) continue;
          consider({ id, ref: v, src: 'traffic', cls: v.bus ? 'truck' : trafficClass(v), air: false });
        }
      }
      for (const c of parkedCars?.colliders ?? []) {
        const p = c.parked;
        if (!p) continue;
        const id = idOf(p);
        if (seen.has(id)) continue;
        const dd = Math.hypot(p.x - ox, p.z - oz);
        if (dd > FCR.stillReach) continue;
        consider({ id, ref: p, src: 'parked', cls: 'wheeled', air: false });
      }
    }
    return best;
  }

  function readout() {
    return { mode: state.mode, beam: state.beam, dir: state.dir, progress: state.progress, scans: state.scans, list, selected: selected(),
      lost: state.lostTimer > 0, sector: FCR.gtmSector, reach: FCR.reach, on, classes: CLASSES };
  }

  function reset() { tracks.clear(); list.length = 0; selectedId = 0; autoPick = true; state.lostTimer = 0; candidates.length = 0; on = false; }

  return { update, readout, cycleMode, next, prev, selectById, clearSelection, selected, reset, state, CLASSES, clear, pointOf, velocityOf, alive, idOf, airTargets, findInCone };
}

export { createApacheRadar };
