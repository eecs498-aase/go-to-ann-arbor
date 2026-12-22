import * as THREE from 'three/webgpu';
import { uv, smoothstep, attribute, vec3, mix, float, sin, atan } from 'three/tsl';
import { random } from '../lamp-game.js';
import { TIER, XBOX } from './device-tier.js';
import { drawOver } from './terrain.js';
import { ROAD_LAYER_PULL } from './ground-lifts.js';

// Fire, smoke and blasts (car-damage.js, building-damage.js, main.js). A car's fire: soft flames licking up off it,
// drawn added to what's behind them, under a column of smoke that swells, darkens and drifts as it rises. Smoke on its
// own from a car's engine bay as it's hurt: thin and white, then thick and black. A blast (`explode`): a ball of flame
// thrown out and rising as it cools from white through orange to dull red, sparks, the car's own pieces flung off it
// (wall-debris.js), a ring of dust kicked along the ground, a mushroom of black smoke after, a flash of light on
// everything near, and a burnt patch left on the road for a minute and a half. Then `onBlast(x, y, z, power, at, mine)` hands
// the push of it to what's round it: the cars, the people, the buildings and the player (main.js).
// (`power` 1 is a car's fuel tank going up; the push and the look grow with it)

const LEAN = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const MAX_FIRE = LEAN ? 120 : 280;
const MAX_SMOKE = LEAN ? 150 : 380;
const MAX_SCORCH = 24;
const SCORCH_LIE = 90;
// the drift of the smoke as it rises (m/s: a light breeze)
const WIND_X = 0.7, WIND_Z = 0.35;

function createExplosions(scene, { ground = null, cue = null, sparks = null, debris = null } = {}) {
  for (const old of scene.children.filter((c) => c.name === 'Explosions')) {
    scene.remove(old);
    old.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  }
  const group = new THREE.Group();
  group.name = 'Explosions';
  scene.add(group);
  const groundAt = (x, z, y) => (ground ? ground(x, z, y) : 0);

  // ---- flames: soft round sheets turned to the camera, added to what's behind them ---------------------------------
  const fireGeo = new THREE.PlaneGeometry(1, 1);
  const heatAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FIRE), 1);
  const fireFade = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FIRE), 1);
  heatAttr.setUsage(THREE.DynamicDrawUsage); fireFade.setUsage(THREE.DynamicDrawUsage);
  fireGeo.setAttribute('heat', heatAttr);
  fireGeo.setAttribute('fade', fireFade);
  const fireMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  fireMat.blending = THREE.AdditiveBlending;
  fireMat.toneMapped = false;
  {
    const heat = attribute('heat', 'float'), fade = attribute('fade', 'float');
    const d = uv().sub(0.5).length().mul(2);
    // a ragged edge, so it reads as a lick of flame rather than a disc
    const rag = sin(uv().x.mul(17.0).add(uv().y.mul(11.0))).mul(0.08);
    const soft = smoothstep(1.0, 0.1, d.add(rag));
    const col = mix(mix(vec3(0.45, 0.05, 0.01), vec3(1.0, 0.36, 0.05), smoothstep(0.08, 0.45, heat)), vec3(1.0, 0.86, 0.55), smoothstep(0.62, 1.0, heat));
    fireMat.colorNode = col.mul(2.6);
    fireMat.opacityNode = soft.pow(1.6).mul(fade);
  }
  const fire = new THREE.InstancedMesh(fireGeo, fireMat, MAX_FIRE);
  fire.name = 'ExplosionFire';
  fire.frustumCulled = false;
  fire.count = 0;
  fire.renderOrder = 5;
  group.add(fire);
  const F = Array.from({ length: MAX_FIRE }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 1, r1: 1, heat0: 1, rot: 0, drag: 1 }));
  let fireCursor = 0;

  // ---- smoke: soft puffs, lit by the sun, each its own grey (or a building's dust) --------------------------------
  const smokeGeo = new THREE.PlaneGeometry(1, 1);
  const smokeFade = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SMOKE), 1);
  smokeFade.setUsage(THREE.DynamicDrawUsage);
  smokeGeo.setAttribute('fade', smokeFade);
  const smokeMat = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  {
    const d = uv().sub(0.5).length().mul(2);
    const rag = sin(uv().x.mul(9.0).add(uv().y.mul(7.0))).mul(0.07);
    smokeMat.opacityNode = smoothstep(1.0, 0.0, d.add(rag)).pow(1.5).mul(attribute('fade', 'float'));
  }
  const smoke = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
  smoke.name = 'ExplosionSmoke';
  smoke.frustumCulled = false;
  smoke.count = 0;
  smoke.renderOrder = 4;
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < MAX_SMOKE; i++) smoke.setColorAt(i, white);
  group.add(smoke);
  const S = Array.from({ length: MAX_SMOKE }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 1, r1: 3, a: 0.6, rot: 0, hex: 0x222222, drag: 0.6 }));
  let smokeCursor = 0;

  // ---- burnt patches on the ground under a blast --------------------------------------------------------------------
  const scorchMat = new THREE.MeshStandardNodeMaterial({ color: 0x0b0a09, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  drawOver(scorchMat, ROAD_LAYER_PULL.marks);
  const scorchFade = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SCORCH), 1);
  scorchFade.setUsage(THREE.DynamicDrawUsage);
  const scorchGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  scorchGeo.setAttribute('fade', scorchFade);
  {
    const p = uv().sub(0.5).mul(2), d = p.length();
    // dark in the middle, ragged at its edge, streaked outward as the blast threw it
    const ang = atan(p.y, p.x);
    const streaks = sin(ang.mul(13.0)).mul(0.12).add(sin(ang.mul(5.0)).mul(0.08));
    scorchMat.opacityNode = smoothstep(1.0, 0.35, d.add(streaks)).mul(float(0.88)).mul(attribute('fade', 'float'));
  }
  const scorch = new THREE.InstancedMesh(scorchGeo, scorchMat, MAX_SCORCH);
  scorch.name = 'ExplosionScorch';
  scorch.frustumCulled = false;
  scorch.count = 0;
  scorch.renderOrder = 1;
  group.add(scorch);
  const marks = [];

  // ---- the flash: one light, dark until a blast (kept in the scene from the start: adding a light later makes every
  // shader again) ----------------------------------------------------------------------------------------------------
  const flash = new THREE.PointLight(0xffa04a, 0, 55, 1.6);
  flash.position.set(0, -1000, 0);
  flash.name = 'ExplosionFlash';
  group.add(flash);
  flash.updateMatrixWorld();
  let flashT = Infinity, flashPeak = 0;

  const later = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), rz = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  const col = new THREE.Color();

  function addFire(x, y, z, vx, vy, vz, r0, r1, life, heat0 = 1, drag = 1.5) {
    const f = F[fireCursor]; fireCursor = (fireCursor + 1) % MAX_FIRE;
    f.x = x; f.y = y; f.z = z; f.vx = vx; f.vy = vy; f.vz = vz;
    f.r0 = r0; f.r1 = r1; f.life = life; f.age = 0; f.heat0 = heat0; f.drag = drag;
    f.rot = random() * Math.PI * 2;
  }
  function addSmoke(x, y, z, vx, vy, vz, r0, r1, life, a, hex, drag = 0.6) {
    const s = S[smokeCursor]; smokeCursor = (smokeCursor + 1) % MAX_SMOKE;
    s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz;
    s.r0 = r0; s.r1 = r1; s.life = life; s.age = 0; s.a = a; s.hex = hex; s.drag = drag;
    s.rot = random() * Math.PI * 2;
  }
  // how many of `rate` a second come this frame (a fraction left over is a chance of one more)
  const count = (rate, dt) => { const n = rate * dt; return Math.floor(n) + (random() < n % 1 ? 1 : 0); };

  // A fire burning at (x, y, z), `level` 0..1, over a patch `size` m across (a car's body: about 2 by 4.5): called
  // each frame it burns, with the frame's time
  function burn(x, y, z, level, dt, size = 1.6, yaw = 0, long = 2.2) {
    if (!(level > 0.02)) return;
    const n = count((LEAN ? 18 : 34) * level, dt);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (let k = 0; k < n; k++) {
      const a = (random() - 0.5) * size, b = (random() - 0.5) * long;
      const px = x + a * cs + b * sn, pz = z - a * sn + b * cs;
      const r = 0.35 + level * 0.55 + random() * 0.3;
      addFire(px, y + random() * 0.3, pz, (random() - 0.5) * 0.4 + WIND_X * 0.3, 1.6 + random() * 1.8 * (0.5 + level), (random() - 0.5) * 0.4 + WIND_Z * 0.3,
        r, r * (0.35 + random() * 0.3), 0.45 + random() * 0.45 * (0.6 + level), 0.75 + random() * 0.25, 0.4);
    }
    // the smoke over it: thick and black over a big fire
    fume(x, y + 0.8 + level * 0.8, z, 0.35 + level * 0.65, 1, dt, size * 0.6);
  }

  // Smoke rising from (x, y, z): `level` 0..1 how much, `dark` 0 (white steam off a hurt engine) to 1 (black)
  function fume(x, y, z, level, dark, dt, spread = 0.5) {
    if (!(level > 0.02)) return;
    const n = count((LEAN ? 6 : 11) * level * (0.6 + dark * 0.6), dt);
    for (let k = 0; k < n; k++) {
      const g = Math.round(0xd8 - dark ** 0.6 * 0xc6 + (random() - 0.5) * 14);
      const hex = (g << 16) | (g << 8) | g;
      const r0 = 0.3 + level * 0.35 + dark * 0.3;
      addSmoke(x + (random() - 0.5) * spread, y + random() * 0.2, z + (random() - 0.5) * spread,
        (random() - 0.5) * 0.5 + WIND_X, 1.1 + random() * 0.9 + dark * 0.8, (random() - 0.5) * 0.5 + WIND_Z,
        r0, r0 * (3.2 + dark * 3), 2.6 + random() * 1.8 + dark * 3, (0.28 + dark * 0.42) * (0.6 + level * 0.4), hex, 0.25);
    }
  }

  // A cloud of dust and grit from a wall or a house coming down at (x, y, z), `size` m across, in the colour `hex`
  function dust(x, y, z, size, hex = 0x9d968a, n = 40) {
    n = Math.round(n * (LEAN ? 0.5 : 1));
    const base = new THREE.Color(hex);
    for (let k = 0; k < n; k++) {
      const a = random() * Math.PI * 2, r = random() * size * 0.5;
      const out = 1 + random() * 3.5;
      col.copy(base).multiplyScalar(0.85 + random() * 0.3);
      addSmoke(x + Math.cos(a) * r, y + random() * size * 0.25, z + Math.sin(a) * r,
        Math.cos(a) * out + WIND_X * 0.5, 0.4 + random() * 1.6, Math.sin(a) * out + WIND_Z * 0.5,
        1 + random() * 1.4, 4 + random() * size * 0.35, 5 + random() * 5, 0.55 + random() * 0.25, col.getHex(), 0.8);
    }
  }

  // A blast at (x, y, z), `mine` if it's the player's doing: `power` 1 for a car, more for something bigger; `hex` the car's paint for its flung pieces
  function explode(x, y, z, power = 1, { hex = 0x6c6f73, pieces = true, at = null, mine = false } = {}) {
    const p = Math.max(0.3, power);
    const g = groundAt(x, z, y + 0.5);
    // the fireball: a burst of hot flame thrown out, slowed fast by the air, rising as it cools
    const nBall = Math.round((LEAN ? 18 : 34) * Math.min(1.6, p));
    for (let k = 0; k < nBall; k++) {
      const a = random() * Math.PI * 2, up = random() * 0.9 + 0.1, v = (4 + random() * 7) * Math.sqrt(p);
      const cx = Math.cos(a) * Math.sqrt(1 - up * up), cz = Math.sin(a) * Math.sqrt(1 - up * up);
      const r = (1.4 + random() * 1.8) * Math.sqrt(p);
      addFire(x, y + 0.3, z, cx * v, up * v * 0.9 + 2.5, cz * v, r * 0.6, r * 1.6, 0.6 + random() * 0.6, 1, 3.2);
    }
    // a hot white heart for its first instant
    addFire(x, y + 0.6, z, 0, 3, 0, 2.5 * Math.sqrt(p), 5 * Math.sqrt(p), 0.28, 1, 2);
    // the dust kicked along the ground in a ring
    for (let k = 0; k < (LEAN ? 8 : 14); k++) {
      const a = (k / 14) * Math.PI * 2 + random() * 0.3, v = (6 + random() * 5) * Math.sqrt(p);
      col.setRGB(0.42, 0.4, 0.37).multiplyScalar(0.8 + random() * 0.3);
      addSmoke(x + Math.cos(a) * 0.8, g + 0.4, z + Math.sin(a) * 0.8, Math.cos(a) * v, 0.6 + random() * 0.6, Math.sin(a) * v,
        0.8, 3.2 + random() * 1.5, 2.2 + random() * 1.4, 0.5, col.getHex(), 2.4);
    }
    // the mushroom of black smoke that follows, rising for a while
    later.push({ t: 0.12, run: () => {
      for (let k = 0; k < Math.round((LEAN ? 12 : 24) * Math.min(1.5, p)); k++) {
        const a = random() * Math.PI * 2, r = random() * 1.4;
        const g8 = Math.round(0x16 + random() * 0x18);
        addSmoke(x + Math.cos(a) * r, y + 0.8 + random() * 1.5, z + Math.sin(a) * r,
          Math.cos(a) * (0.6 + random() * 1.4) + WIND_X, 2.6 + random() * 3.4, Math.sin(a) * (0.6 + random() * 1.4) + WIND_Z,
          1.4 * Math.sqrt(p), (4.5 + random() * 3) * Math.sqrt(p), 6 + random() * 5, 0.8, (g8 << 16) | (g8 << 8) | g8, 0.35);
      }
    } });
    sparks?.burst?.(x, y + 0.5, z, Math.round(26 * Math.min(2, p)), 13 * Math.sqrt(p));
    if (pieces) debris?.blast?.(x, g, z, p, hex);
    // the light of it on everything round
    if (flash.parent?.parent) {
      flash.position.set(x, y + 1.5, z);
      flash.updateMatrixWorld();
      flashT = 0;
      flashPeak = 2600 * Math.min(2, p);
    }
    // the burnt patch it leaves on the ground (not under a blast high up a building's wall)
    if (y - g < 3) {
      const mark = marks.length < MAX_SCORCH ? { } : marks.shift();
      Object.assign(mark, { x, y: g, z, r: (3.2 + random() * 1.2) * Math.sqrt(p), yaw: random() * Math.PI * 2, t: 0 });
      marks.push(mark);
      drawMarks();
    }
    cue?.('explosion', { x, y, z }, Math.min(1, 0.65 + p * 0.25));
    onBlast?.(x, y, z, p, at, mine);
  }

  function drawMarks() {
    let n = 0;
    for (const mk of marks) {
      const fade = Math.min(1, mk.t / 0.3) * (mk.t > SCORCH_LIE - 6 ? Math.max(0, (SCORCH_LIE - mk.t) / 6) : 1);
      pos.set(mk.x, mk.y + 0.02, mk.z);
      q.setFromAxisAngle(_Y, mk.yaw);
      sc.set(mk.r * 2, 1, mk.r * 2);
      scorch.setMatrixAt(n, m4.compose(pos, q, sc));
      scorchFade.array[n++] = fade;
    }
    scorch.count = n;
    scorch.visible = n > 0;
    if (n) { scorch.instanceMatrix.needsUpdate = true; scorchFade.needsUpdate = true; }
  }

  let onBlast = null;
  let fireLive = false, smokeLive = false;

  function update(dt, camera) {
    dt = Math.min(dt, 0.05);
    for (let k = later.length - 1; k >= 0; k--) {
      if ((later[k].t -= dt) > 0) continue;
      const job = later[k];
      later.splice(k, 1);
      job.run();
    }
    // the flash fading (gone in about half a second)
    if (flashT < 1.2) {
      flashT += dt;
      flash.intensity = flashT < 1.2 ? flashPeak * Math.exp(-flashT * 7) * (0.85 + Math.random() * 0.3) : 0;
      if (flashT >= 1.2) { flash.position.set(0, -1000, 0); flash.updateMatrixWorld(); }
    }
    if (marks.length) {
      let gone = false;
      for (const mk of marks) mk.t += dt;
      while (marks.length && marks[0].t > SCORCH_LIE) { marks.shift(); gone = true; }
      // (redrawn only while one is fading in or out)
      if (gone || marks.some((mk) => mk.t < 0.35 || mk.t > SCORCH_LIE - 6)) drawMarks();
    }
    if (!camera) return;
    // flames
    let n = 0;
    if (fireLive || F.some((f) => f.age < f.life)) {
      for (const f of F) {
        if (f.age >= f.life) continue;
        f.age += dt;
        if (f.age >= f.life) continue;
        const t = f.age / f.life;
        const k = Math.exp(-f.drag * dt);
        f.vx *= k; f.vz *= k; f.vy = f.vy * k + 2.2 * dt; // (hot: it rises as it slows)
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
        const r = f.r0 + (f.r1 - f.r0) * Math.sqrt(t);
        pos.set(f.x, f.y, f.z);
        q.copy(camera.quaternion).multiply(rz.setFromAxisAngle(Z, f.rot + t * 0.8));
        fire.setMatrixAt(n, m4.compose(pos, q, sc.set(r, r, r)));
        heatAttr.array[n] = f.heat0 * (1 - t * 0.85);
        fireFade.array[n] = Math.min(1, f.age / 0.06) * (1 - t) ** 1.2;
        n++;
      }
    }
    fire.count = n;
    fire.visible = n > 0;
    fireLive = n > 0;
    if (n) { fire.instanceMatrix.needsUpdate = true; heatAttr.needsUpdate = true; fireFade.needsUpdate = true; }
    // smoke
    n = 0;
    if (smokeLive || S.some((s) => s.age < s.life)) {
      for (const s of S) {
        if (s.age >= s.life) continue;
        s.age += dt;
        if (s.age >= s.life) continue;
        const t = s.age / s.life;
        const k = Math.exp(-s.drag * dt);
        // slowed by the air toward the breeze, and still rising as it cools
        s.vx = WIND_X + (s.vx - WIND_X) * k; s.vz = WIND_Z + (s.vz - WIND_Z) * k; s.vy = s.vy * Math.exp(-0.35 * dt) + 0.05 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const r = s.r0 + (s.r1 - s.r0) * Math.sqrt(t);
        pos.set(s.x, s.y, s.z);
        q.copy(camera.quaternion).multiply(rz.setFromAxisAngle(Z, s.rot + t * 0.5));
        smoke.setMatrixAt(n, m4.compose(pos, q, sc.set(r, r, r)));
        smoke.setColorAt(n, col.setHex(s.hex));
        smokeFade.array[n] = s.a * Math.min(1, s.age / 0.35) * (1 - t) ** 1.3;
        n++;
      }
    }
    smoke.count = n;
    smoke.visible = n > 0;
    smokeLive = n > 0;
    if (n) {
      smoke.instanceMatrix.needsUpdate = true;
      if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true;
      smokeFade.needsUpdate = true;
    }
  }

  return { explode, burn, fume, dust, update, set onBlast(fn) { onBlast = fn; }, get onBlast() { return onBlast; } };
}

const _Y = new THREE.Vector3(0, 1, 0);

export { createExplosions };
