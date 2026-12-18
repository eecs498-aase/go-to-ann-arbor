import * as THREE from 'three/webgpu';
import { random } from '../lamp-game.js';
import { CAR_PARTS } from './cars.js';

// What a crash does to a car (controllers.js for the player's and the parked cars it hits, main.js for the ones in
// traffic): its health (`hp`, 1 new, 0 wrecked) and the dents in its body. A hit is a change of the car's speed (`dv`,
// m/s): under about 6 mph nothing shows; a 35 mph one takes about two fifths of a car's health and pushes its panels in
// by half a metre where it was hit (about what a crash test's frontal crush is at that speed); one at 56 mph or more
// wrecks it outright. A heavier car takes the same hit better. Hurt, it smokes from under its hood, white and then
// black, and the engine loses its pull; wrecked, it catches fire, burns a few seconds and goes up (explosions.js), and
// what's left burns out, charred black, its glass gone.
//
// The dents are a field over the car's own frame (x across, y up, z toward the nose): each pushes the body in, the
// way it was hit, deepest where it was hit and fading smoothly to nothing a radius away, with a little crinkle in the
// metal. Being a function of where each corner of the model was, the corners shared by two pieces move together and
// nothing tears open; they're kept as a short list, so the same dents can be laid on a fresh copy of the model
// (a parked car's when it's drawn on its own, parked-cars.js). The model keeps where its corners were
// (`restPosition`), which the paint's lamps, glass and trim are drawn from (cars.js, so they stay where they were on
// the panel), and how hurt each is (`damage`: x scraped and crushed, y burnt, z its glass broken).

const DENT_DV = 2.5;       // m/s: below this, nothing
const WRECK_DV = 25;       // m/s: one hit this hard takes all of a car's health
const CRUSH_PER_DV = 0.032; // m of crush for each m/s of the hit
const MAX_CRUSH = 0.75;    // m: the most a panel goes in
const SMOKE_HP = 0.6;      // white smoke below this
const BLACK_HP = 0.3;      // black below this
const QUICK_DV = 33;       // m/s: a hit this hard sets it alight to go up at once
const BURN_OUT = 40;       // s a wreck burns on after it's gone up
const MAX_DENTS = 18;

// A fresh car's damage
function createDamage(mass = 1500) {
  return { hp: 1, dents: [], fuse: -1, fire: 0, burn: 0, burnt: false, blown: false, out: false, after: 0, glass: 0, mass, dirty: false, scorchT: 0, shown: 0 };
}

// The share of its health a hit of `dv` takes from a car of `mass` kg
function woundOf(dv, mass = 1500) {
  if (!(dv > DENT_DV)) return 0;
  const k = (dv - DENT_DV) / (WRECK_DV - DENT_DV);
  return Math.min(1, k * k * (1500 / Math.max(600, mass)) ** 0.35);
}

// Hit: a change of speed `dv` at `at` (the car's own frame), pushing its body in along `dir` (unit, its own frame).
// Answers whether it caught fire with it.
function hurt(d, dv, at = null, dir = null, spec = null) {
  if (!d || d.blown || !(dv > DENT_DV)) return false;
  const loss = woundOf(dv, d.mass);
  d.hp = Math.max(0, d.hp - loss);
  if (at && dir) {
    const depth = Math.min(MAX_CRUSH, CRUSH_PER_DV * (dv - DENT_DV * 0.6));
    const radius = Math.min(1.25, 0.32 + dv * 0.032);
    const c = spec ? toSurface(at, dir, spec) : at;
    addDent(d, c.x, c.y, c.z, dir.x, dir.y, dir.z, depth, radius);
  }
  // (the glass goes as the car's wrecked: crazed all round below a fifth of its health)
  if (d.hp < 0.2) d.glass = Math.max(d.glass, 0.4);
  if (d.hp <= 0 && d.fuse < 0) {
    d.fuse = dv > QUICK_DV ? 0.6 + random() * 0.6 : 5 + random() * 4;
    d.fire = Math.max(d.fire, 0.15);
    return true;
  }
  return false;
}

// One more dent (or the one already there deepened)
function addDent(d, x, y, z, dx, dy, dz, depth, radius) {
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  for (const e of d.dents) {
    const near = Math.hypot(e.x - x, e.y - y, e.z - z) < Math.max(e.r, radius) * 0.45;
    if (near && e.dx * dx + e.dy * dy + e.dz * dz > 0.5) {
      e.depth = Math.min(MAX_CRUSH, e.depth + depth * 0.6);
      e.r = Math.min(1.4, Math.max(e.r, radius) * 1.05);
      d.dirty = true;
      return;
    }
  }
  d.dents.push({ x, y, z, dx, dy, dz, depth, r: radius, seed: random() * 100 });
  if (d.dents.length > MAX_DENTS) {
    let k = 0;
    for (let i = 1; i < d.dents.length; i++) if (d.dents[i].depth * d.dents[i].r < d.dents[k].depth * d.dents[k].r) k = i;
    d.dents.splice(k, 1);
  }
  d.dirty = true;
}

// A point on the body's surface: from `at` back out against `dir` (the way it was pushed in) to the edge of the car's box
const _s = { x: 0, y: 0, z: 0 };
function toSurface(at, dir, spec) {
  const hw = (spec.halfWidth ? Math.max(...spec.halfWidth.map((p) => p[1])) : 0.9) + 0.02;
  const top = Math.max(1.2, ...(spec.cabin?.roofY || [[0, 1.45]]).map((p) => p[1]));
  let x = Math.max(-hw, Math.min(hw, at.x)), y = Math.max(0.3, Math.min(top, at.y)), z = Math.max(spec.zRear, Math.min(spec.zFront, at.z));
  // (out against the push until outside, then back half a step)
  for (let i = 0; i < 60; i++) {
    if (Math.abs(x) >= hw || z >= spec.zFront || z <= spec.zRear || y >= top) break;
    x -= dir.x * 0.05; y -= dir.y * 0.05; z -= dir.z * 0.05;
  }
  _s.x = Math.max(-hw, Math.min(hw, x)); _s.y = Math.max(0.2, Math.min(top, y)); _s.z = Math.max(spec.zRear, Math.min(spec.zFront, z));
  return _s;
}

// Where the engine is, in the car's own frame (under the hood; at the back of a rear-engined one it would be, but none
// is drawn so): the heart of its smoke and its fire
function engineOf(spec, out = new THREE.Vector3()) {
  return out.set(0, (spec.bumperLine?.[0] ?? 0.75) + 0.15, spec.zFront - 0.85);
}

// The car's model (BufferGeometry from cars.js buildCarGeometry), readied to be hurt: where each corner was, and none
// hurt yet. Answers it.
function damageable(geo) {
  if (geo.userData.dmg) return geo;
  const pos = geo.attributes.position;
  geo.setAttribute('restPosition', new THREE.BufferAttribute(new Float32Array(pos.array), 3));
  const dmg = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  dmg.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('damage', dmg);
  pos.setUsage(THREE.DynamicDrawUsage);
  geo.attributes.normal?.setUsage(THREE.DynamicDrawUsage);
  geo.userData.dmg = { restNormal: null, baseNormal: null };
  return geo;
}

// (the normals the model's corners would be given as it is, and as it was: what a dent changes is laid on its own)
function workedNormals(geo) {
  const u = geo.userData.dmg;
  if (u.baseNormal) return;
  const nor = geo.attributes.normal;
  u.restNormal = new Float32Array(nor.array);
  geo.computeVertexNormals();
  u.baseNormal = new Float32Array(geo.attributes.normal.array);
  nor.array.set(u.restNormal);
  geo.attributes.normal = nor;
}

const crinkle = (x, y, z, s) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + s) * 43758.5453;
  return v - Math.floor(v);
};

// Lay the car's dents on its model (and its scraped paint and broken glass with them)
function shapeGeometry(geo, d, spec) {
  if (!geo?.userData.dmg || !d) return;
  d.dirty = false;
  // (the normals of the model as it was, worked out before the first dent moves it)
  if (d.dents.length) workedNormals(geo);
  const rest = geo.attributes.restPosition.array, pos = geo.attributes.position.array;
  const part = geo.attributes.partId?.array, dmg = geo.attributes.damage.array;
  const n = geo.attributes.position.count, dents = d.dents;
  const glass = Math.max(d.glass, d.blown ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const id = part ? Math.round(part[i]) : CAR_PARTS.BODY;
    const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
    let ox = 0, oy = 0, oz = 0, scrape = 0;
    if (id !== CAR_PARTS.TYRE && id !== CAR_PARTS.ALLOY) {
      for (const e of dents) {
        const rx = x - e.x, ry = (y - e.y) * 1.25, rz = z - e.z;
        const t2 = (rx * rx + ry * ry + rz * rz) / (e.r * e.r);
        if (t2 >= 1) continue;
        const w = (1 - t2) * (1 - t2);
        const k = e.depth * w * (0.78 + 0.44 * crinkle(x, y, z, e.seed));
        ox += e.dx * k; oy += e.dy * k; oz += e.dz * k;
        scrape = Math.max(scrape, w * Math.min(1, e.depth / 0.16));
      }
      const off = Math.hypot(ox, oy, oz), most = MAX_CRUSH * 1.15;
      if (off > most) { const s = most / off; ox *= s; oy *= s; oz *= s; }
    }
    pos[i * 3] = x + ox; pos[i * 3 + 1] = Math.max(0.05, y + oy); pos[i * 3 + 2] = z + oz;
    dmg[i * 3] = scrape;
    // (the glass broken where a dent's deep, or all round once the car's wrecked or gone up)
    dmg[i * 3 + 2] = id === CAR_PARTS.WINDOW ? Math.max(scrape > 0.3 ? 1 : 0, glass) : 0;
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.damage.needsUpdate = true;
  if (dents.length) {
    // the light on it as it's bent: the change the dents make to each corner's normal, laid on the normal it had
    const u = geo.userData.dmg, nor = geo.attributes.normal;
    geo.computeVertexNormals();
    const now = geo.attributes.normal.array, base = u.baseNormal, was = u.restNormal;
    for (let i = 0; i < n * 3; i += 3) {
      let a = was[i] + now[i] - base[i], b = was[i + 1] + now[i + 1] - base[i + 1], c = was[i + 2] + now[i + 2] - base[i + 2];
      const l = Math.hypot(a, b, c) || 1;
      a /= l; b /= l; c /= l;
      now[i] = a; now[i + 1] = b; now[i + 2] = c;
    }
    if (geo.attributes.normal !== nor) { nor.array.set(now); geo.attributes.normal = nor; }
    nor.needsUpdate = true;
  }
  geo.computeBoundingSphere();
  scorchGeometry(geo, d, spec);
}

// Its paint burnt, from the engine outward as the fire spreads (d.burn 0..1); all of it once it's burnt out
const _e = new THREE.Vector3();
function scorchGeometry(geo, d, spec) {
  if (!geo?.userData.dmg || !d) return;
  const rest = geo.attributes.restPosition.array, dmg = geo.attributes.damage.array, n = geo.attributes.position.count;
  const e = engineOf(spec, _e), reach = d.burn * (spec.zFront - spec.zRear + 1.5);
  const all = d.out ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const dist = Math.hypot(rest[i * 3] - e.x, rest[i * 3 + 1] - e.y, rest[i * 3 + 2] - e.z);
    dmg[i * 3 + 1] = Math.max(all, Math.min(1, Math.max(0, (reach - dist) / 1.2)));
  }
  geo.attributes.damage.needsUpdate = true;
  d.shown = d.burn;
}

// The car's fire and smoke this frame (`dt`): what it gives off, and whether it goes up now. Answers
// { smoke 0..1, dark 0..1, fire 0..1, explode }.
const _tick = { smoke: 0, dark: 0, fire: 0, explode: false };
function tickDamage(d, dt) {
  const r = _tick;
  r.smoke = 0; r.dark = 0; r.fire = 0; r.explode = false;
  if (!d) return r;
  if (d.fuse > 0) {
    // alight and going up: the fire grows as the fuse runs down
    d.fuse -= dt;
    d.fire = Math.min(1, d.fire + dt * 0.25);
    d.burn = Math.min(0.85, d.burn + dt * d.fire / 14);
    if (d.fuse <= 0) { d.fuse = 0; d.blown = true; d.burnt = true; d.fire = 1; d.burn = Math.max(d.burn, 0.6); d.glass = 1; d.dirty = true; r.explode = true; }
  } else if (d.blown && !d.out) {
    // gone up: burning on, then dying down to smoke, then out, charred black
    d.after += dt;
    d.fire = Math.max(0, 1 - d.after / BURN_OUT) ** 0.7;
    d.burn = Math.min(1, d.burn + dt / 10);
    if (d.after > BURN_OUT + 25) { d.out = true; d.fire = 0; d.burn = 1; d.dirty = true; }
  }
  r.fire = d.fire;
  if (d.out) return r;
  if (d.fire > 0) { r.smoke = 0.5 + d.fire * 0.5; r.dark = 1; }
  else if (d.blown) { r.smoke = 0.5; r.dark = 0.85; }
  else if (d.hp < SMOKE_HP) {
    r.smoke = Math.min(1, (SMOKE_HP - d.hp) / (SMOKE_HP - BLACK_HP) * 0.6 + (d.hp < BLACK_HP ? 0.4 : 0));
    r.dark = d.hp < BLACK_HP ? 0.6 + (BLACK_HP - d.hp) / BLACK_HP * 0.4 : 0;
  }
  return r;
}

// How much of its pull and top speed a hurt car keeps (none once wrecked)
const pullOf = (d) => (!d ? 1 : d.hp <= 0 || d.fuse >= 0 || d.blown ? 0 : 0.35 + 0.65 * Math.min(1, d.hp / 0.9));

// Turned from the world into the car's own frame: (x, z) about (cx, cz), the car heading `yaw`
function toLocal(x, y, z, cx, cy, cz, yaw, out = { x: 0, y: 0, z: 0 }) {
  const dx = x - cx, dz = z - cz, c = Math.cos(yaw), s = Math.sin(yaw);
  out.x = dx * c - dz * s; out.y = y - cy; out.z = dx * s + dz * c;
  return out;
}
function dirToLocal(nx, nz, yaw, out = { x: 0, y: 0, z: 0 }) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  out.x = nx * c - nz * s; out.y = 0; out.z = nx * s + nz * c;
  return out;
}

export { DENT_DV, WRECK_DV, createDamage, woundOf, hurt, addDent, damageable, shapeGeometry, scorchGeometry, tickDamage, pullOf, engineOf, toLocal, dirToLocal };
