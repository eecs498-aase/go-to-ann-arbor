import * as THREE from 'three/webgpu';
import { uv, smoothstep, attribute, vec3, mix } from 'three/tsl';
import { random, log } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { TIER, XBOX } from './device-tier.js';
import { FLARES, ASE } from './apache.js';

// M130 countermeasure flares & unified IR decoy registry (design.md 4.6, design-p2-p3-p4-fusion-zh.md 2.4).
//
// - Dispenses magnesium flares from the tail-boom dispensers ([±0.27, 2.0, -5.1]) in alternating programmed salvos.
// - Also supports passive defensive flares from the police helicopter when a player Stinger closes in.
// - Every burning flare registers its live position, velocity and infrared intensity in `active`, consumed identically
//   by both player and police Stinger seekers.
// - Night-safe lighting: at most 2 smooth point lights on full tier (1 on light, 0 on phone/slow/xbox) so explosion
//   flashes are never starved and HUD readability is preserved.

const LOW = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const MAX_FLARES = LOW ? 24 : 48;
const FLARE_LIGHTS = LOW ? 0 : TIER.name === 'light' ? 1 : 2;
const G = 9.8;
const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)');

function createApacheFlares({ scene, explosions, audio }) {
  for (const old of scene.children.filter((c) => c.name === 'ApacheFlares')) {
    scene.remove(old);
    old.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  const group = new THREE.Group();
  group.name = 'ApacheFlares';
  scene.add(group);

  // Burning magnesium flare billboard: blinding white-hot core with warm gold halo, never tone-mapped flat
  const geo = new THREE.PlaneGeometry(1, 1);
  const heatAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLARES), 1);
  heatAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('heat', heatAttr);

  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.blending = THREE.AdditiveBlending;
  mat.toneMapped = false;
  {
    const h = attribute('heat', 'float');
    const d = uv().sub(0.5).length().mul(2);
    const core = smoothstep(0.45, 0.0, d);
    const halo = smoothstep(1.0, 0.12, d);
    const col = mix(vec3(1.0, 0.65, 0.22), vec3(1.0, 0.98, 0.9), core);
    mat.colorNode = col.mul(halo.mul(0.55).add(core.mul(1.8))).mul(h.mul(2.1));
  }
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_FLARES);
  mesh.name = 'FlareCores';
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = 7;
  group.add(mesh);

  // Capped dynamic point lights kept in scene at zero so turning them on compiles nothing
  const lights = [];
  for (let i = 0; i < FLARE_LIGHTS; i++) {
    const l = new THREE.PointLight(0xffe2a8, 0, 65, 1.5);
    l.position.set(0, -1000, 0);
    group.add(l);
    lights.push(l);
  }

  const pool = Array.from({ length: MAX_FLARES }, () => ({
    live: false, owner: 'player', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    age: 0, life: FLARES.burn, ir: 0, trailCarry: 0, phase: 0
  }));
  let cursor = 0;
  const active = [];

  const state = {
    left: FLARES.count,
    full: FLARES.count,
    salvoQueue: 0,
    salvoClock: 0,
    holdClock: 0,
    sideTurn: 0,
    hissClock: 0,
    policeCooldown: 0
  };

  const _pos = new THREE.Vector3(), _vel = new THREE.Vector3();
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

  function spawn(owner, x, y, z, vx, vy, vz) {
    const f = pool[cursor];
    cursor = (cursor + 1) % MAX_FLARES;
    f.live = true;
    f.owner = owner;
    f.x = x; f.y = y; f.z = z;
    f.vx = vx; f.vy = vy; f.vz = vz;
    f.age = 0;
    f.life = FLARES.burn * (0.92 + random() * 0.16);
    f.ir = 0.4;
    f.trailCarry = 0;
    f.phase = random() * Math.PI * 2;
    return f;
  }

  function dispenseOnePlayer(h, pivotQ, heliVel) {
    if (state.left <= 0) return false;
    const idx = state.sideTurn & 1;
    state.sideTurn ^= 1;
    const side = idx === 0 ? 1 : -1;
    const disp = FLARES.dispensers[idx];
    h.tiltPivot.localToWorld(_pos.set(disp[0], disp[1], disp[2]));
    _vel.set(
      side * (FLARES.ejectSide + (random() - 0.5) * 2.5),
      FLARES.ejectDown + (random() - 0.5) * 1.5,
      FLARES.ejectBack + (random() - 0.5) * 2.0
    ).applyQuaternion(pivotQ).add(heliVel);
    spawn('player', _pos.x, _pos.y, _pos.z, _vel.x, _vel.y, _vel.z);
    state.left--;
    audio?.cue('flarePop', _pos, 0.9);
    if (state.hissClock <= 0) {
      audio?.cue('flareHiss', _pos, 0.6);
      state.hissClock = 0.7;
    }
    return true;
  }

  // Triggered on J press: queues a programmed 2-flare alternating salvo
  function trigger(notice = () => {}) {
    if (state.left <= 0) { notice('Flares empty', 1.4); return false; }
    state.salvoQueue = Math.min(state.left, Math.max(state.salvoQueue, FLARES.salvo));
    state.salvoClock = 0;
    state.holdClock = FLARES.holdInterval;
    log(`[apache] flares released (${state.left - state.salvoQueue} left)`);
    return true;
  }

  // Passive defensive salvo from the police helicopter when an IR missile closes in (design-p2-p3-p4-fusion-zh.md 2.4)
  function triggerPolice(ph) {
    if (!ph?.active || !ph.position || state.policeCooldown > 0) return false;
    state.policeCooldown = ASE.policeFlareCooldown;
    const hdg = ph.heading ?? 0;
    const sn = Math.sin(hdg), cs = Math.cos(hdg);
    const sp = ph.speed ?? 0;
    const baseVx = sn * sp, baseVz = cs * sp;
    // 3 flares (left, right, center-low) to form a convincing thermal cloud with angular separation
    for (const side of [-1, 1, -0.5]) {
      const rx = cs * side, rz = -sn * side;
      spawn(
        'police',
        ph.position.x + rx * 1.2,
        ph.position.y + 1.0,
        ph.position.z + rz * 1.2,
        baseVx + rx * (10 + random() * 4) - sn * (5 + random() * 3),
        -3.5 - random() * 2.5,
        baseVz + rz * (10 + random() * 4) - cs * (5 + random() * 3)
      );
    }
    audio?.cue('flarePop', ph.position, 0.85);
    log('[apache] police helicopter released defensive flares');
    return true;
  }

  function rearm() {
    state.left = FLARES.count;
    state.salvoQueue = 0;
  }

  function clear() {
    for (const f of pool) f.live = false;
    active.length = 0;
    mesh.count = 0;
    for (const l of lights) { l.intensity = 0; l.position.y = -1000; }
  }

  // Infrared intensity curve (0..peakIR) as magnesium ignites, sustains, then burns out
  function irOf(age, life) {
    if (age < 0.15) return FLARES.peakIR * (0.25 + 0.75 * (age / 0.15));
    const tail = life * 0.76;
    if (age < tail) return FLARES.peakIR - (FLARES.peakIR - 2.2) * ((age - 0.15) / Math.max(0.1, tail - 0.15));
    return 2.2 * Math.max(0, 1 - (age - tail) / Math.max(0.1, life - tail));
  }

  function update(dt, camera, h, pivotQ, heliVel, armed, held) {
    dt = Math.min(dt, 0.05);
    if (state.hissClock > 0) state.hissClock = Math.max(0, state.hissClock - dt);
    if (state.policeCooldown > 0) state.policeCooldown = Math.max(0, state.policeCooldown - dt);

    if (armed && h) {
      if (held && state.salvoQueue <= 0 && state.left > 0) {
        state.holdClock -= dt;
        if (state.holdClock <= 0) {
          state.salvoQueue = Math.min(state.left, FLARES.salvo);
          state.salvoClock = 0;
          state.holdClock = FLARES.holdInterval;
        }
      }
      if (state.salvoQueue > 0) {
        state.salvoClock -= dt;
        while (state.salvoClock <= 0 && state.salvoQueue > 0) {
          if (!dispenseOnePlayer(h, pivotQ, heliVel)) { state.salvoQueue = 0; break; }
          state.salvoQueue--;
          state.salvoClock += FLARES.interval;
        }
      }
    } else {
      state.salvoQueue = 0;
    }

    active.length = 0;
    const perPixel = camera ? 2 * Math.tan((camera.fov || 55) * Math.PI / 360) / Math.max(200, window.innerHeight) : 0;
    const cx = camera?.position.x ?? 0, cy = camera?.position.y ?? 0, cz = camera?.position.z ?? 0;
    const drag = Math.exp(-FLARES.drag * dt);
    const spacing = LOW ? 7.5 : 3.5;
    const flickerAmt = reducedMotion?.matches ? 0.03 : 0.14;
    let n = 0;

    for (const f of pool) {
      if (!f.live) continue;
      f.age += dt;
      if (f.age >= f.life) { f.live = false; continue; }
      const x0 = f.x, y0 = f.y, z0 = f.z;
      f.vx *= drag;
      f.vz *= drag;
      f.vy = f.vy * drag - G * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;

      const floor = groundHeight(f.x, f.z) + 0.18;
      if (f.y <= floor) {
        f.y = floor;
        f.vx *= 0.2; f.vz *= 0.2; f.vy = 0;
        f.age = Math.max(f.age, f.life - 0.18);
      }

      f.ir = irOf(f.age, f.life);
      if (f.ir > 0.1) active.push(f);

      // Thick white smoke trail while burning
      const seg = Math.hypot(f.x - x0, f.y - y0, f.z - z0);
      f.trailCarry += seg;
      const thick = Math.min(1, f.ir / 2.2);
      while (f.trailCarry >= spacing) {
        f.trailCarry -= spacing;
        const t = 1 - f.trailCarry / Math.max(seg, 1e-6);
        explosions.trail(x0 + (f.x - x0) * t, y0 + (f.y - y0) * t, z0 + (f.z - z0) * t, f.vx * 0.2, f.vy * 0.1, f.vz * 0.2, thick * 0.9);
      }

      if (camera) {
        const dist = Math.hypot(f.x - cx, f.y - cy, f.z - cz);
        const flick = 1 + Math.sin(f.age * 37 + f.phase) * flickerAmt;
        const r = Math.max(1.35 * (0.65 + 0.35 * thick), dist * perPixel * 11) * flick;
        _p.set(f.x, f.y, f.z);
        _s.set(r, r, r);
        mesh.setMatrixAt(n, _m.compose(_p, camera.quaternion, _s));
        heatAttr.array[n] = (f.ir / FLARES.peakIR) * flick;
        n++;
      }
    }

    mesh.count = n;
    if (n) {
      mesh.instanceMatrix.needsUpdate = true;
      heatAttr.needsUpdate = true;
    }

    // Assign capped dynamic lights to the newest brightest flares (smooth intensity, never overexposing HUD)
    if (lights.length) {
      let li = 0;
      for (let i = active.length - 1; i >= 0 && li < lights.length; i--) {
        const f = active[i];
        const L = lights[li++];
        L.position.set(f.x, f.y, f.z);
        L.intensity = 420 * (f.ir / FLARES.peakIR);
      }
      for (; li < lights.length; li++) {
        lights[li].intensity = 0;
        lights[li].position.y = -1000;
      }
    }
  }

  function dispose() {
    scene.remove(group);
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  return {
    update, trigger, triggerPolice, rearm, clear, dispose,
    activeFlares: () => active,
    left: () => state.left,
    full: () => state.full,
    state
  };
}

export { createApacheFlares };
