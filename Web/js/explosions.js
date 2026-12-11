import * as THREE from 'three/webgpu';
import { uv, smoothstep, attribute, vec3, float, mix } from 'three/tsl';
import { random } from '../lamp-game.js';
import { groundHeight, drawOver } from './terrain.js';
import { ROAD_LAYER_PULL } from './ground-lifts.js';
import { TIER, XBOX } from './device-tier.js';

// Explosions (design.md 6.1): what every 30 mm round, rocket and missile makes where it hits, and the smoke trails
// rockets and missiles leave in flight. Nothing hit is changed (no damage: design.md 6.2); the explosion just happens.
//
// Each explosion is a fireball (soft additive billboards, white-hot to orange to dull red as they cool), a flash (one
// of a few point lights kept in the scene at zero, so lighting one compiles nothing; none on a phone or the Xbox), a
// dark smoke column that rises, swells and thins, dust thrown up off the ground or sparks off a wall, flying debris that
// falls and bounces, and a scorch mark on the ground that fades over a minute. Over water it's spray instead of dust
// and scorch (water-splash.js). Each kind is one instanced draw.

const LOW = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const MAX_FIRE = LOW ? 120 : 320;
const MAX_SMOKE = LOW ? 420 : 1400;
const MAX_DEBRIS = LOW ? 120 : 360;
const MAX_SCORCH = LOW ? 24 : 72;
const LIGHTS = LOW ? 0 : TIER.name === 'light' ? 2 : 4;
const SCORCH_FADE = 60;
const G = 9.8;

// By munition (design.md 6.1): `fire` the fireball's radius (m), `fires` its billboards, `fireLife` (s); `smoke` puffs of
// radius `smokeR` lasting `smokeLife`; `debris` pieces; `dust` puffs off the ground; the flash's `light` intensity
// and `reach` (m); the `scorch` mark's radius
const SIZES = {
  small: { fire: 1.1, fires: 3, fireLife: 0.24, smoke: 2, smokeR: 0.7, smokeLife: 2.4, debris: 3, dust: 3, light: 60, reach: 14, scorch: 0.8, throw: 7 },
  medium: { fire: 5, fires: 9, fireLife: 0.65, smoke: 12, smokeR: 3, smokeLife: 8, debris: 14, dust: 10, light: 900, reach: 45, scorch: 2.8, throw: 18 },
  large: { fire: 8, fires: 12, fireLife: 0.95, smoke: 18, smokeR: 4.5, smokeLife: 12, debris: 24, dust: 14, light: 2400, reach: 80, scorch: 4.6, throw: 24 },
  air: { fire: 3.4, fires: 7, fireLife: 0.5, smoke: 6, smokeR: 1.8, smokeLife: 5, debris: 6, dust: 0, light: 500, reach: 40, scorch: 0, throw: 14 }
};

// (lit, so a little lighter than they look: the smoke still reads dark against the ground at dusk)
const SMOKE_DARK = [0x4a4642, 0x55504a, 0x5e5953, 0x423e39];
const DUST = [0xa89880, 0x9c8c74, 0xb4a48a];
const TRAIL = [0xd8d6d0, 0xcfccc4, 0xe2e0da];
const DEBRIS_DIRT = [0x4a4034, 0x5a4e3e, 0x3a332b];
const DEBRIS_METAL = [0x2b2d30, 0x45484c, 0x1d1e20, 0x5a5550];

const pick = (list) => list[Math.floor(random() * list.length)];

// `waterSplash`: water-splash.js, for a blast on the river; `wallDebris`: wall-debris.js, for pieces of a building's
// own wall; `audio`: audio-system.js; `listener()`: where the ear is, for the sound's delay over distance
function createExplosions(scene, { waterSplash = null, wallDebris = null, audio = null, listener = null } = {}) {
  for (const old of scene.children.filter((c) => c.name === 'Explosions')) {
    scene.remove(old);
    old.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  const group = new THREE.Group();
  group.name = 'Explosions';
  scene.add(group);
  const quad = () => new THREE.PlaneGeometry(1, 1);
  const instAttr = (geo, name, n) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };

  // --- fireballs: soft discs added to what's behind, their heat (0..1) per instance -----------------------------
  const fireGeo = quad();
  const heat = instAttr(fireGeo, 'heat', MAX_FIRE);
  const fireMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  fireMat.blending = THREE.AdditiveBlending;
  fireMat.toneMapped = false;
  {
    const h = attribute('heat', 'float');
    const d = uv().sub(0.5).length().mul(2);
    const disc = smoothstep(1, 0.15, d);
    // white-hot in the middle of a hot one, orange through it, a dull red rim as it cools
    const core = smoothstep(0.55, 0.0, d).mul(h);
    const hue = mix(vec3(0.55, 0.08, 0.02), vec3(1.0, 0.45, 0.1), h.clamp(0, 1));
    fireMat.colorNode = mix(hue, vec3(1.0, 0.92, 0.7), core.clamp(0, 1)).mul(disc).mul(h.mul(2.4).add(0.15));
  }
  const fire = new THREE.InstancedMesh(fireGeo, fireMat, MAX_FIRE);
  fire.name = 'ExplosionFire';
  fire.frustumCulled = false;
  fire.count = 0;
  fire.renderOrder = 6;

  // --- smoke, dust and trails: soft round puffs turned to the camera, their colour per instance ---------------------
  const smokeGeo = quad();
  const fade = instAttr(smokeGeo, 'fade', MAX_SMOKE);
  const smokeMat = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  {
    const d = uv().sub(0.5).length().mul(2);
    smokeMat.opacityNode = smoothstep(1, 0.25, d).pow(1.2).mul(attribute('fade', 'float'));
  }
  const smoke = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
  smoke.name = 'ExplosionSmoke';
  smoke.frustumCulled = false;
  smoke.count = 0;
  smoke.renderOrder = 5;
  const col = new THREE.Color();
  for (let i = 0; i < MAX_SMOKE; i++) smoke.setColorAt(i, col.set(0xffffff));

  // --- debris: small dark pieces thrown out, tumbling, bouncing and lying a few seconds -----------------------------
  const debrisMat = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.1 });
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), debrisMat, MAX_DEBRIS);
  debris.name = 'ExplosionDebris';
  debris.frustumCulled = false;
  debris.castShadow = !LOW;
  debris.count = 0;
  for (let i = 0; i < MAX_DEBRIS; i++) debris.setColorAt(i, col.set(0xffffff));

  // --- scorch marks: dark soft-edged patches laid over the ground and its paving ------------------------------------
  const scorchGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const burn = instAttr(scorchGeo, 'burn', MAX_SCORCH);
  const scorchMat = new THREE.MeshStandardNodeMaterial({ color: 0x0d0b09, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  drawOver(scorchMat, ROAD_LAYER_PULL.marks);
  {
    const d = uv().sub(0.5).length().mul(2);
    // a ragged edge: the rim's darkness wavers round it
    const rim = float(0.75).add(uv().x.mul(13).sin().mul(0.07)).add(uv().y.mul(17).sin().mul(0.06));
    scorchMat.opacityNode = smoothstep(rim, rim.mul(0.35), d).mul(attribute('burn', 'float'));
  }
  const scorch = new THREE.InstancedMesh(scorchGeo, scorchMat, MAX_SCORCH);
  scorch.name = 'ExplosionScorch';
  scorch.frustumCulled = false;
  scorch.count = 0;
  scorch.renderOrder = 1;

  group.add(scorch, debris, smoke, fire);

  // --- the flashes: point lights kept in the scene at zero, far below (as traffic.js keeps its pools) ---------------
  const lights = [];
  for (let i = 0; i < LIGHTS; i++) {
    const l = new THREE.PointLight(0xffb060, 0, 40, 1.6);
    l.position.set(0, -1000, 0);
    group.add(l);
    lights.push({ light: l, age: 1, life: 1, peak: 0 });
  }
  let lightCursor = 0;

  const F = Array.from({ length: MAX_FIRE }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, spin: 0 }));
  const S = Array.from({ length: MAX_SMOKE }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, grow: 2, k: 1, hex: 0, rise: 0 }));
  const D = Array.from({ length: MAX_DEBRIS }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 0.1, hex: 0, still: false }));
  const B = Array.from({ length: MAX_SCORCH }, () => ({ age: SCORCH_FADE, x: 0, y: 0, z: 0, r: 1, rot: 0, k: 1 }));
  let fCur = 0, sCur = 0, dCur = 0, bCur = 0;

  function puff(x, y, z, vx, vy, vz, r, life, hex, k, grow, rise = 0) {
    const s = S[sCur]; sCur = (sCur + 1) % MAX_SMOKE;
    s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz;
    s.r = r; s.life = life; s.age = 0; s.hex = hex; s.k = k; s.grow = grow; s.rise = rise;
  }
  function flame(x, y, z, vx, vy, vz, r, life) {
    const f = F[fCur]; fCur = (fCur + 1) % MAX_FIRE;
    f.x = x; f.y = y; f.z = z; f.vx = vx; f.vy = vy; f.vz = vz; f.r = r; f.life = life; f.age = 0; f.spin = random() * Math.PI * 2;
  }
  function piece(x, y, z, vx, vy, vz, size, hex, life) {
    const d = D[dCur]; dCur = (dCur + 1) % MAX_DEBRIS;
    d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.s = size; d.hex = hex; d.life = life; d.age = 0; d.still = false;
    const spin = 6 + random() * 14;
    d.wx = (random() - 0.5) * spin; d.wy = (random() - 0.5) * spin; d.wz = (random() - 0.5) * spin;
    d.rx = random() * 6; d.ry = random() * 6; d.rz = random() * 6;
  }

  // An explosion of `size` ('small' | 'medium' | 'large' | 'air') at (x, y, z) on `surface` ('ground' | 'water' |
  // 'building' | 'vehicle' | 'air'), the face it hit turned to (nx, ny, nz); `wall` a building collider's material
  // (houses.js, buildings.js `c.wall`) for pieces of it
  function blast(size, x, y, z, surface = 'ground', nx = 0, ny = 1, nz = 0, wall = null) {
    const P = SIZES[size] || SIZES.medium;
    const onGround = surface === 'ground' || surface === 'vehicle';
    // the fireball, its billboards spread about the point and pushed off the face it hit
    for (let i = 0; i < P.fires; i++) {
      const u = random(), v = random(), w = random();
      const off = P.fire * 0.45;
      const ox = (u - 0.5) * 2 * off + nx * P.fire * 0.35, oy = v * off + ny * P.fire * 0.35, oz = (w - 0.5) * 2 * off + nz * P.fire * 0.35;
      const out = P.fire * (0.8 + random() * 1.6);
      flame(x + ox, y + Math.max(0, oy), z + oz, ox / off * out * 0.5 + nx * out * 0.4, 0.6 + random() * out * 0.35 + ny * out * 0.3, oz / off * out * 0.5 + nz * out * 0.4,
        P.fire * (0.55 + random() * 0.6), P.fireLife * (0.7 + random() * 0.6));
    }
    // the smoke: dark, rising and swelling over the fireball; a 30 mm round's a grey puff
    for (let i = 0; i < P.smoke; i++) {
      const a = random() * Math.PI * 2, rr = random() * P.fire * 0.6;
      puff(x + Math.cos(a) * rr + nx * P.fire * 0.3, y + random() * P.fire * 0.6 + ny * 0.3, z + Math.sin(a) * rr + nz * P.fire * 0.3,
        Math.cos(a) * (0.5 + random()) + nx * 1.5, 1.2 + random() * (size === 'small' ? 1 : 3.5), Math.sin(a) * (0.5 + random()) + nz * 1.5,
        P.smokeR * (0.7 + random() * 0.6), P.smokeLife * (0.7 + random() * 0.6), size === 'small' ? pick(DUST) : pick(SMOKE_DARK), size === 'small' ? 0.55 : 0.85, 2.4,
        size === 'small' ? 0 : 0.6 + random() * 0.8);
    }
    // dust thrown up off the ground, low and wide; spray over water; sparks off a wall
    if (surface === 'water') {
      waterSplash?.spray(x, y, z, 0, 0, size === 'small' ? 0.35 : size === 'medium' ? 0.9 : 1, false);
      if (size !== 'small') for (let i = 0; i < 3; i++) waterSplash?.spray(x + (random() - 0.5) * P.fire, y, z + (random() - 0.5) * P.fire, (random() - 0.5) * 4, (random() - 0.5) * 4, 0.8, false);
    } else if (onGround && P.dust) {
      for (let i = 0; i < P.dust; i++) {
        const a = random() * Math.PI * 2, sp = P.throw * (0.25 + random() * 0.35);
        puff(x, y + 0.3, z, Math.cos(a) * sp, 0.6 + random() * 1.8, Math.sin(a) * sp, P.smokeR * (0.6 + random() * 0.5), P.smokeLife * (0.4 + random() * 0.3), pick(DUST), 0.7, 2.8);
      }
    }
    // debris: dirt and stone off the ground, dark metal off a vehicle; a building's own wall (wall-debris.js)
    const kinds = surface === 'vehicle' ? DEBRIS_METAL : DEBRIS_DIRT;
    if (surface !== 'water') {
      for (let i = 0; i < P.debris; i++) {
        const a = random() * Math.PI * 2, sp = P.throw * (0.3 + random() * 0.8);
        piece(x + nx * 0.3, y + 0.2 + ny * 0.3, z + nz * 0.3, Math.cos(a) * sp * 0.6 + nx * sp * 0.5, sp * (0.4 + random() * 0.9) * Math.max(0.3, ny + 0.5), Math.sin(a) * sp * 0.6 + nz * sp * 0.5,
          (size === 'small' ? 0.05 : 0.08) + random() * (size === 'large' ? 0.35 : 0.2), pick(kinds), 5 + random() * 4);
      }
    }
    if (surface === 'building' && wallDebris && size !== 'small') {
      const h = Math.hypot(nx, nz) || 1;
      wallDebris.smash(x, groundHeight(x, z), z, nx / h, nz / h, size === 'large' ? 1 : 0.6, wall);
    }
    // the scorch mark, on the ground under a blast that touched it
    if (P.scorch && onGround) {
      const g = groundHeight(x, z);
      if (y - g < P.fire) {
        const b = B[bCur]; bCur = (bCur + 1) % MAX_SCORCH;
        // (over the lawn, paving and road layers, which lie up to 18 cm over the ground: ground-lifts.js)
        b.x = x; b.y = g + 0.19; b.z = z; b.r = P.scorch * (0.85 + random() * 0.3); b.rot = random() * Math.PI * 2; b.age = 0; b.k = size === 'small' ? 0.55 : 0.85;
        scorchDirty = true;
      }
    }
    // the flash
    if (lights.length && P.light) {
      const L = lights[lightCursor]; lightCursor = (lightCursor + 1) % lights.length;
      L.light.position.set(x + nx * P.fire * 0.5, y + P.fire * 0.4 + ny, z + nz * P.fire * 0.5);
      L.light.distance = P.reach;
      L.peak = P.light; L.age = 0; L.life = Math.max(0.12, P.fireLife * 0.6);
    }
    // and the bang, heard after it's seen at the speed of sound
    if (audio) {
      const ear = listener?.();
      const dist = ear ? Math.hypot(x - ear.x, y - ear.y, z - ear.z) : 0;
      audio.cue('boom', { x, y, z }, size === 'small' ? 0.6 : 1, { delay: dist / 343, size: size === 'air' ? 'medium' : size });
    }
  }

  // A rocket's or missile's smoke trail: one puff at (x, y, z), the rocket going (vx, vy, vz); `thick` 0..1
  function trail(x, y, z, vx, vy, vz, thick = 1) {
    puff(x, y, z, vx * 0.02 + (random() - 0.5) * 0.5, 0.2 + random() * 0.3, vz * 0.02 + (random() - 0.5) * 0.5,
      (0.35 + random() * 0.2) * (0.6 + thick * 0.4), (LOW ? 1.6 : 2.6) + random() * 1.2, pick(TRAIL), 0.5 * thick, 3.2);
  }

  // A muzzle flash at (x, y, z): a small, very short fireball
  function muzzle(x, y, z, size = 0.5) {
    flame(x, y, z, 0, 0, 0, size * (0.8 + random() * 0.4), 0.05);
  }

  // A rocket motor's flame behind it: one frame's billboard
  function exhaust(x, y, z, size = 0.45) {
    flame(x, y, z, 0, 0, 0, size * (0.8 + random() * 0.3), 0.03);
  }

  const m = new THREE.Matrix4(), p = new THREE.Vector3(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), qz = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1), e = new THREE.Euler();
  let scorchDirty = false, liveScorch = 0, liveDebris = 0;

  function update(dt, camera) {
    dt = Math.min(dt, 0.05);
    // (the metres one pixel spans a metre off: far off a fireball and its smoke are held to a few pixels, so a hit
    // 1 km away still shows)
    const perPixel = 2 * Math.tan((camera.fov || 55) * Math.PI / 360) / Math.max(200, window.innerHeight);
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const atLeast = (r, x, y, z, px) => Math.max(r, Math.hypot(x - cx, y - cy, z - cz) * perPixel * px);
    // fireballs: they swell fast, rise a little, slow in the air and cool
    let n = 0;
    const drag = Math.exp(-3.5 * dt);
    for (const f of F) {
      if (f.life <= 0) continue;
      f.age += dt;
      if (f.age >= f.life) { f.life = 0; continue; }
      f.vx *= drag; f.vy = f.vy * drag + 1.5 * dt; f.vz *= drag;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const t = f.age / f.life;
      const r = atLeast(f.r * (0.45 + 0.75 * Math.sqrt(t) + 0.3 * t), f.x, f.y, f.z, f.life > 0.1 ? 10 : 4);
      p.set(f.x, f.y, f.z); sc.set(r, r, r);
      q.copy(camera.quaternion).multiply(qz.setFromAxisAngle(zAxis, f.spin + t * 0.6));
      fire.setMatrixAt(n, m.compose(p, q, sc));
      heat.array[n] = Math.max(0, 1 - t * 1.15) * (t < 0.08 ? 0.6 + t * 5 : 1);
      n++;
    }
    fire.count = n;
    if (n) { fire.instanceMatrix.needsUpdate = true; heat.needsUpdate = true; }

    // smoke: slows in the air, rises (a hot column more), billows out fast then slower, and thins; the same light breeze
    // as the skid smoke
    n = 0;
    const sdrag = Math.exp(-1.2 * dt);
    for (const s of S) {
      if (s.life <= 0) continue;
      s.age += dt;
      if (s.age >= s.life) { s.life = 0; continue; }
      s.vx *= sdrag; s.vz *= sdrag; s.vy = s.vy * Math.exp(-0.5 * dt) + s.rise * dt;
      s.x += (s.vx + 0.6) * dt; s.y += s.vy * dt; s.z += (s.vz + 0.25) * dt;
      // (the puff's radius, so its billboard is twice that across)
      const t = s.age / s.life, r = atLeast(2 * s.r * (1 + Math.sqrt(t) * s.grow), s.x, s.y, s.z, 6);
      p.set(s.x, s.y, s.z); sc.set(r, r, r);
      smoke.setMatrixAt(n, m.compose(p, camera.quaternion, sc));
      smoke.setColorAt(n, col.setHex(s.hex));
      fade.array[n] = Math.min(1, s.age / 0.12) * Math.pow(1 - t, 1.5) * s.k;
      n++;
    }
    smoke.count = n;
    if (n) { smoke.instanceMatrix.needsUpdate = true; smoke.instanceColor.needsUpdate = true; fade.needsUpdate = true; }

    // debris: falls, bounces off the ground once or twice, skids to rest and sinks away
    if (liveDebris || D.some((d) => d.life > 0)) {
      n = 0;
      for (const d of D) {
        if (d.life <= 0) continue;
        d.age += dt;
        if (d.age >= d.life) { d.life = 0; continue; }
        if (!d.still) {
          d.vy -= G * dt;
          d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
          d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
          const floor = groundHeight(d.x, d.z) + d.s * 0.5;
          if (d.y < floor) {
            d.y = floor;
            if (d.vy < -2) { d.vy = -d.vy * 0.25; d.vx *= 0.5; d.vz *= 0.5; d.wx *= 0.5; d.wz *= 0.5; }
            else {
              d.vy = 0;
              const k = Math.exp(-30 * dt); d.vx *= k; d.vz *= k; d.wx *= k; d.wy *= k; d.wz *= k;
              if (Math.hypot(d.vx, d.vz) < 0.2) d.still = true;
            }
          }
        }
        const sink = d.life - d.age < 1 ? d.life - d.age : 1;
        p.set(d.x, d.y - (1 - sink) * d.s, d.z);
        q.setFromEuler(e.set(d.rx, d.ry, d.rz));
        sc.set(d.s, d.s * 0.6, d.s * 0.8);
        debris.setMatrixAt(n, m.compose(p, q, sc));
        debris.setColorAt(n, col.setHex(d.hex));
        n++;
      }
      debris.count = liveDebris = n;
      debris.instanceMatrix.needsUpdate = true;
      if (n) debris.instanceColor.needsUpdate = true;
    }

    // scorch marks fade off the ground over a minute
    if (scorchDirty || liveScorch) {
      n = 0;
      for (const b of B) {
        if (b.age >= SCORCH_FADE) continue;
        b.age += dt;
        p.set(b.x, b.y, b.z); sc.set(b.r * 2, 1, b.r * 2);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, b.rot);
        scorch.setMatrixAt(n, m.compose(p, q, sc));
        burn.array[n] = b.k * Math.min(1, (SCORCH_FADE - b.age) / 20);
        n++;
      }
      scorch.count = liveScorch = n;
      scorch.instanceMatrix.needsUpdate = true;
      burn.needsUpdate = true;
      scorchDirty = false;
    }

    // the flashes die away in a moment
    for (const L of lights) {
      if (L.age >= L.life) { if (L.light.intensity) { L.light.intensity = 0; L.light.position.y = -1000; } continue; }
      L.age += dt;
      const t = Math.min(1, L.age / L.life);
      L.light.intensity = L.peak * (1 - t) * (1 - t);
    }
  }

  // everything gone at once (a teleport, the game reset)
  function clear() {
    for (const f of F) f.life = 0;
    for (const s of S) s.life = 0;
    for (const d of D) d.life = 0;
    for (const b of B) b.age = SCORCH_FADE;
    scorchDirty = true;
    for (const L of lights) L.age = L.life;
  }

  return { blast, trail, muzzle, exhaust, update, clear, SIZES };
}

export { createExplosions };
