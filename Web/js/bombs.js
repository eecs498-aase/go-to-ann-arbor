import * as THREE from 'three/webgpu';

// Lamp: bombs the player throws (Q on foot, one taken from the inventory: loot.js; main.js throwBomb). A bomb leaves
// the hand ahead of the player at THROW_SPEED, THROW_PITCH above level, with the player's own speed, about 15 m on the
// flat; it falls, bounces off the ground (BOUNCE) and off walls, trunks, posts and cars (controllers.js solidAt), rolls
// to a stop, its red light blinking faster as the fuse burns down, and goes off FUSE seconds after the throw. The blast
// is drawn here: a fireball, a ring running out over the ground, smoke rising and spreading, and a scorch mark that
// stays half a minute. What it does to the town (things knocked over, cars flipped, people thrown, the bang and the
// shake) is main.js's (blastAt), told through `onBlast`. The scene's matrices aren't updated each frame
// (main.js matrixWorldAutoUpdate), so everything here updates its own.

const G = 9.8;
const R = 0.13; // the bomb's radius (m)
const FUSE = 3; // s from the throw to the blast
const THROW_SPEED = 13; // m/s out of the hand
const THROW_PITCH = 0.5; // rad above level (about 29 degrees)
const BOUNCE = 0.35; // of its fall kept going back up off the ground
const SLIDE = 0.6; // of its speed along the ground kept through a bounce
const ROLL_DRAG = 2.5; // /s, rolling to a stop
const WALL_BOUNCE = 0.4; // of its speed into a wall kept coming back off it
const STEP = 1 / 120; // s, the longest physics step
const MAX_LIVE = 8; // bombs in the air or on the ground at once
const POOL = 4; // blasts drawn at once (fireball, ring, smoke, scorch); a fifth takes the oldest's
const SCORCH_HOLD = 25, SCORCH_GONE = 35; // s: the scorch mark stays, then fades out by
const PUFFS = 6;

let parts = null;
function bombParts() {
  if (parts) return parts;
  parts = {
    ball: new THREE.SphereGeometry(R, 14, 10),
    band: new THREE.CylinderGeometry(R * 1.04, R * 1.04, R * 0.5, 14),
    cap: new THREE.CylinderGeometry(R * 0.32, R * 0.4, R * 0.5, 8),
    lamp: new THREE.SphereGeometry(R * 0.28, 8, 6),
    sphere: new THREE.SphereGeometry(1, 18, 12),
    puff: new THREE.SphereGeometry(1, 12, 8),
    ring: new THREE.RingGeometry(0.82, 1, 48),
    disc: new THREE.CircleGeometry(1, 32),
    shell: new THREE.MeshStandardNodeMaterial({ color: 0x24272b, roughness: 0.45, metalness: 0.6 }),
    strap: new THREE.MeshStandardNodeMaterial({ color: 0x8a1f14, roughness: 0.6 }),
    lampOn: new THREE.MeshStandardNodeMaterial({ color: 0xff2a1a, emissive: 0xff2a1a, emissiveIntensity: 3 })
  };
  return parts;
}

// One blast's drawing, its own materials (each fades on its own); made up front and used again, so none is made (or
// compiled) as a bomb goes off
function makeBlast(group) {
  const p = bombParts();
  const add = (mat) => ({ transparent: true, depthWrite: false, ...mat });
  const fireMat = new THREE.MeshBasicNodeMaterial(add({ color: 0xffe2a0, blending: THREE.AdditiveBlending }));
  const ringMat = new THREE.MeshBasicNodeMaterial(add({ color: 0xffb070, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const smokeMat = new THREE.MeshBasicNodeMaterial(add({ color: 0x3d3833 }));
  const scorchMat = new THREE.MeshBasicNodeMaterial(add({ color: 0x0c0a09, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const g = new THREE.Group();
  g.name = 'BombBlast';
  const fire = new THREE.Mesh(p.sphere, fireMat);
  const ring = new THREE.Mesh(p.ring, ringMat);
  ring.rotation.x = -Math.PI / 2;
  const scorch = new THREE.Mesh(p.disc, scorchMat);
  scorch.rotation.x = -Math.PI / 2;
  scorch.scale.setScalar(2.4);
  const puffs = [];
  for (let k = 0; k < PUFFS; k++) {
    const m = new THREE.Mesh(p.puff, smokeMat);
    const a = (k / PUFFS) * Math.PI * 2;
    m.userData = { ox: Math.cos(a), oz: Math.sin(a), rise: 1.3 + (k % 3) * 0.35, start: 0.05 + k * 0.04 };
    puffs.push(m);
  }
  fire.renderOrder = ring.renderOrder = 3;
  g.add(fire, ring, scorch, ...puffs);
  g.visible = false;
  group.add(g);
  return { g, fire, ring, scorch, puffs, fireMat, ringMat, smokeMat, scorchMat, t: Infinity, used: 0 };
}

export class Bombs {
  // scene: where they're drawn; groundAt(x, z, y): the ground's height there, from near y; solidAt(x, y, z, r): whether
  // a ball of radius r there is in something solid; onBlast({ x, y, z }): one going off, y its ground; cue(kind, at, k):
  // a sound there
  constructor({ scene, groundAt, solidAt = () => false, onBlast = () => {}, cue = () => {} }) {
    Object.assign(this, { groundAt, solidAt, onBlast, cue });
    this.group = new THREE.Group();
    this.group.name = 'Bombs';
    this.group.matrixAutoUpdate = false; // (it stays where it is, at the origin)
    scene?.add(this.group);
    this.live = []; // bombs thrown and not yet gone off
    this.blasts = Array.from({ length: POOL }, () => makeBlast(this.group));
    this.used = 0;
    this.off = false;
  }

  get count() { return this.live.length; }

  // A bomb out of the hand at (x, y, z), thrown the way `heading` faces (its x along sin, z along cos), with the
  // thrower's own (vx, vz); answers it, or null if there are already MAX_LIVE out
  throwFrom(x, y, z, heading, vx = 0, vz = 0, pitch = THROW_PITCH, speed = THROW_SPEED) {
    if (this.off || this.live.length >= MAX_LIVE) return null;
    const p = bombParts();
    const mesh = new THREE.Group();
    mesh.name = 'Bomb';
    const ball = new THREE.Mesh(p.ball, p.shell);
    const band = new THREE.Mesh(p.band, p.strap);
    const cap = new THREE.Mesh(p.cap, p.shell);
    cap.position.y = R * 0.95;
    const lamp = new THREE.Mesh(p.lamp, p.lampOn);
    lamp.position.y = R * 1.25;
    ball.castShadow = true;
    mesh.add(ball, band, cap, lamp);
    this.group.add(mesh);
    const level = Math.cos(pitch) * speed;
    const b = { mesh, lamp, x, y, z, vx: vx + Math.sin(heading) * level, vy: Math.sin(pitch) * speed, vz: vz + Math.cos(heading) * level,
      t: 0, spin: heading };
    mesh.position.set(x, y, z);
    mesh.updateMatrixWorld(true);
    this.live.push(b);
    this.cue('flick', { x, y, z }, 0.5);
    return b;
  }

  // Each frame; one that fails never stops the game: the bombs are set aside and it's said once in the log
  update(dt) {
    if (this.off) return;
    try { this.step(dt); } catch (e) {
      this.off = true;
      this.group.visible = false;
      console.error(`[bombs] set aside: ${e?.stack || e}`);
    }
  }

  step(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i];
      b.t += dt;
      for (let left = dt; left > 1e-6; left -= STEP) this.move(b, Math.min(STEP, left));
      if (b.t >= FUSE) { this.live.splice(i, 1); this.explode(b); continue; }
      // its red light: blinking twice a second at first, ten times by the end
      const period = 0.5 - 0.4 * (b.t / FUSE);
      b.lamp.visible = (b.t % period) < period * 0.5;
      const sp = Math.hypot(b.vx, b.vz);
      b.spin += sp * dt / R * 0.5;
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.set(sp > 0.3 ? b.spin : 0, Math.atan2(b.vx, b.vz), 0, 'YXZ');
      b.mesh.updateMatrixWorld(true);
    }
    for (const e of this.blasts) if (e.t < SCORCH_GONE) this.animate(e, dt);
  }

  move(b, dt) {
    b.vy -= G * dt;
    // walls, trunks, posts and cars: what it's going into turned back (across and along tried apart, so a glancing
    // hit keeps it going along the wall)
    const nx = b.x + b.vx * dt;
    if (this.solidAt(nx, b.y, b.z, R)) b.vx = -b.vx * WALL_BOUNCE;
    else b.x = nx;
    const nz = b.z + b.vz * dt;
    if (this.solidAt(b.x, b.y, nz, R)) b.vz = -b.vz * WALL_BOUNCE;
    else b.z = nz;
    b.y += b.vy * dt;
    const g = this.groundAt?.(b.x, b.z, b.y);
    if (Number.isFinite(g) && b.y - R < g) {
      b.y = g + R;
      if (b.vy < -1.2) {
        if (b.vy < -3) this.cue('thud', { x: b.x, y: b.y, z: b.z }, Math.min(0.5, -b.vy * 0.06));
        b.vy = -b.vy * BOUNCE;
        b.vx *= SLIDE;
        b.vz *= SLIDE;
      } else {
        b.vy = 0;
        const k = Math.max(0, 1 - ROLL_DRAG * dt);
        b.vx *= k;
        b.vz *= k;
      }
    }
  }

  // Gone off now (the fuse, or `explodeAll`): drawn, and handed to main.js
  explode(b) {
    b.mesh.removeFromParent();
    const g = this.groundAt?.(b.x, b.z, b.y);
    const y = Number.isFinite(g) ? Math.min(b.y - R, g) : b.y - R;
    // the blast drawn in the oldest of the pool's (or one not in use)
    const e = this.blasts.find((s) => s.t >= SCORCH_GONE) || this.blasts.reduce((a, s) => (s.used < a.used ? s : a));
    e.t = 0;
    e.used = ++this.used;
    e.x = b.x; e.y = y; e.z = b.z;
    e.g.visible = true;
    e.fire.position.set(b.x, y + 0.8, b.z);
    e.ring.position.set(b.x, y + 0.15, b.z);
    e.scorch.position.set(b.x, y + 0.04, b.z);
    this.animate(e, 0);
    this.onBlast({ x: b.x, y, z: b.z });
  }

  explodeAll() {
    for (const b of this.live.splice(0)) this.explode(b);
  }

  animate(e, dt) {
    e.t += dt;
    const t = e.t;
    // the fireball: out to 6 m across in a third of a second, white-hot then orange, gone by 0.9 s
    e.fire.visible = t < 0.9;
    if (e.fire.visible) {
      const grow = 1 - (1 - Math.min(1, t / 0.3)) ** 3;
      e.fire.scale.setScalar(0.8 + 2.2 * grow);
      e.fireMat.opacity = t < 0.15 ? 1 : Math.max(0, 1 - (t - 0.15) / 0.75);
      e.fireMat.color.setHex(t < 0.12 ? 0xfff2cc : 0xff9a3c);
    }
    // the ring over the ground: out to 16 m in half a second
    e.ring.visible = t < 0.5;
    if (e.ring.visible) {
      e.ring.scale.setScalar(1 + 15 * (t / 0.5));
      e.ringMat.opacity = 0.7 * (1 - t / 0.5);
    }
    // the smoke: puffs rising and spreading, thickest at half a second, gone by 7 s
    const smoke = t < 7;
    e.smokeMat.opacity = smoke ? 0.6 * Math.min(1, t / 0.4) * (1 - Math.max(0, (t - 1.5) / 5.5)) : 0;
    for (const m of e.puffs) {
      const u = m.userData, s = Math.max(0, t - u.start);
      m.visible = smoke && t > u.start;
      if (!m.visible) continue;
      const spread = 1.2 + Math.min(2.5, s * 1.4);
      m.position.set(e.x + u.ox * spread, e.y + 0.9 + u.rise * s, e.z + u.oz * spread);
      m.scale.setScalar(1 + Math.min(3, s * 0.8));
    }
    // the scorch mark: dark at once, fading out after SCORCH_HOLD s
    e.scorchMat.opacity = t < SCORCH_HOLD ? 0.62 : Math.max(0, 0.62 * (1 - (t - SCORCH_HOLD) / (SCORCH_GONE - SCORCH_HOLD)));
    e.scorch.visible = e.scorchMat.opacity > 0;
    if (t >= SCORCH_GONE) e.g.visible = false;
    e.g.updateMatrixWorld(true);
  }

  // Reset game: nothing in the air, no smoke or scorch left
  reset() {
    for (const b of this.live.splice(0)) b.mesh.removeFromParent();
    for (const e of this.blasts) { e.t = Infinity; e.g.visible = false; }
  }

  // (a change to the game's code while it's played makes new ones: these go)
  dispose() { this.group.removeFromParent(); }
}
