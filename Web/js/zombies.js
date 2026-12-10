// Zombies at night, with a paintball gun. When the game shows night (lighting.js's look is 'midnight': the Night
// button, or "Now" after dark) and the player is on foot, zombies come out some tens of metres away and shamble toward
// them. On foot at night the player carries a paintball gun: a click on the city (a click, not a drag, so the orbit
// camera still works) or the fire key shoots a paintball along the view, in an arc. A zombie goes down after enough
// hits. By day none come out. Bodies are the town's own people (pedestrians.js PersonRig and PersonCrowd), tinted.
// Mob kinds are rows of MOBS, so another kind is one more row.
import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { groundHeight } from './terrain.js';
import { TOUCH_DEVICE } from './device-tier.js';
import { log } from '../lamp-game.js';

// what each kind of mob is, by level: hit points, size, walking speed (m/s) and the tint on the town's people
const MOBS = {
  zombie: [
    null,
    { level: 1, hp: 3, scale: 1.0, speed: 1.1, tint: [0.42, 1.0, 0.36], glow: [0.02, 0.07, 0.015] }
  ]
};
// the paintball gun: damage per ball, shots a second and its paint
const GUN = [{ kills: 0, damage: 1, rate: 4, paint: 0xff2f9a }];

const BALL_SPEED = 38, GRAVITY = 9.8, BALL_R = 0.06, MAX_BALLS = 48;
const SPAWN_NEAR = 30, SPAWN_FAR = 45;
const _dir = new THREE.Vector3(), _ndc = new THREE.Vector2(), _ray = new THREE.Raycaster(), _m = new THREE.Matrix4();

export class Zombies {
  constructor({ scene, cm, cameraSystem, canvas, notice, isNight, setTime, busy, onChange }) {
    this.onChange = onChange;
    this.scene = scene;
    this.cm = cm;
    this.cameraSystem = cameraSystem;
    this.canvas = canvas;
    this.notice = notice;
    this.isNight = isNight;
    this.setTime = setTime;
    this.busy = busy || (() => false);
    this.cap = TOUCH_DEVICE ? 6 : 12;
    this.list = []; // the mobs alive: { kind, level, x, z, yaw, hp, rig, wobble, sink }
    this.balls = [];
    this.score = 0;
    this.kills = 0;
    this.tier = 1;
    this.spawnIn = 2;
    this.cooldown = 0;
    this.night = false;
    this.mapDots = 0;
    this.build();
    this.listen();
    this.debugHandle();
  }

  build() {
    const g = this.group = new THREE.Group();
    g.name = 'Zombies';
    g.visible = false;
    // one crowd of bodies for each mob level, its people's colours tinted and a faint glow so they show in the dark
    this.crowds = MOBS.zombie.map((m) => {
      if (!m) return null;
      const crowd = new PersonCrowd(this.cap);
      for (const mesh of crowd.meshes) {
        mesh.material.colorNode = mesh.material.colorNode.mul(vec3(...m.tint));
        mesh.material.emissiveNode = vec3(...m.glow);
        g.add(mesh);
      }
      return crowd;
    });
    // the paintballs in the air
    const ballMat = new THREE.MeshBasicNodeMaterial({ color: 0xffffff });
    this.ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL_R * 1.4, 10, 8), ballMat, MAX_BALLS);
    this.ballMesh.count = 0;
    this.ballMesh.frustumCulled = false;
    this.ballMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ballMesh.setColorAt(0, new THREE.Color());
    g.add(this.ballMesh);
    this.scene.add(g);
    // the count, in plain words under the place signs
    const line = this.line = document.createElement('div');
    line.className = 'zombie-line';
    document.body.appendChild(line);
  }

  // a click that isn't a drag fires toward where it was; the fire key fires straight along the view
  listen() {
    const ac = this.listening = new AbortController(), opt = { signal: ac.signal };
    let down = null;
    this.canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() }; }, opt);
    window.addEventListener('pointerup', (e) => {
      if (!down || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), held = performance.now() - down.t;
      down = null;
      if (moved > 6 || held > 400 || !this.gunOut()) return;
      const r = this.canvas.getBoundingClientRect();
      _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      _ray.setFromCamera(_ndc, this.cameraSystem.camera);
      this.fire(_ray.ray.direction);
    }, opt);
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyY' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (this.gunOut()) this.fire(this.cameraSystem.camera.getWorldDirection(_dir));
    }, opt);
  }

  get gun() { return GUN[this.tier - 1]; }

  // the gun is out on foot at night, while not golfing or fishing
  gunOut() {
    return this.night && this.cm.activeMode === 'person' && !this.busy() && !this.cm.entities.person.fallen;
  }

  // the player's place: on foot, or whatever they're in
  target() {
    const e = this.cm.entities[this.cm.activeMode];
    return (e && e.position) || this.cm.entities.person.position;
  }

  // a paintball from the player's chest toward what the view's direction `dir` points at 40 m out, aimed a little
  // high so its arc comes down there
  fire(dir) {
    if (this.cooldown > 0 || this.balls.length >= MAX_BALLS) return false;
    this.cooldown = 1 / this.gun.rate;
    const cam = this.cameraSystem.camera, p = this.cm.entities.person.position;
    const ax = cam.position.x + dir.x * 40, ay = cam.position.y + dir.y * 40, az = cam.position.z + dir.z * 40;
    const sx = p.x, sy = p.y + 1.45, sz = p.z;
    return this.launch(sx, sy, sz, ax, ay, az);
  }

  launch(sx, sy, sz, ax, ay, az) {
    let dx = ax - sx, dy = ay - sy, dz = az - sz;
    const L = Math.hypot(dx, dy, dz) || 1, t = L / BALL_SPEED;
    dx /= L; dy /= L; dz /= L;
    this.balls.push({ x: sx + dx * 0.6, y: sy + dy * 0.6, z: sz + dz * 0.6, vx: dx * BALL_SPEED, vy: dy * BALL_SPEED + GRAVITY * t / 2,
      vz: dz * BALL_SPEED, life: 4, paint: this.gun.paint, damage: this.gun.damage });
    return true;
  }

  spawn(x, z, kind = 'zombie', level = 1) {
    if (this.list.length >= this.cap) return null;
    if (!MOBS[kind][level]) level = 1;
    const m = MOBS[kind][level];
    const seed = Math.random() * 1000;
    const zb = { kind, level, x, z, yaw: 0, hp: m.hp, wobble: Math.random() * 10, sink: 0, speed: m.speed * (0.85 + Math.random() * 0.3),
      rig: new PersonRig({ seed, scale: m.scale * (0.95 + Math.random() * 0.1), female: Math.random() < 0.4, girth: 0.95 + Math.random() * 0.2,
        hair: Math.random() * 0.4, armSwing: 0.25, stride: 0.7 }) };
    this.list.push(zb);
    log(`[zombies] a level ${level} ${kind} came out at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    return zb;
  }

  // somewhere 30 to 45 m from the player, behind the view where it can be
  spawnNear(dist) {
    const p = this.target(), cam = this.cameraSystem.camera;
    cam.getWorldDirection(_dir);
    const back = Math.atan2(-_dir.x, -_dir.z) + (Math.random() - 0.5) * 2.2;
    const d = dist ?? SPAWN_NEAR + Math.random() * (SPAWN_FAR - SPAWN_NEAR);
    return this.spawn(p.x + Math.sin(back) * d, p.z + Math.cos(back) * d);
  }

  hit(zb, ball) {
    zb.hp -= ball.damage;
    if (zb.hp <= 0 && !zb.down) {
      zb.down = true;
      this.score++;
      this.kills++;
      log(`[zombies] splatted one (${this.score})`);
    }
  }

  update(dt) {
    const night = !!this.isNight();
    if (night !== this.night) { this.night = night; this.onChange?.(); }
    // by day with nothing out and nothing in the air: nothing to do
    if (!night && !this.list.length && !this.balls.length) {
      if (this.group.visible) { this.group.visible = false; this.line.classList.remove('show'); }
      return;
    }
    this.group.visible = true;
    dt = Math.min(dt, 0.1);
    this.cooldown -= dt;
    const p = this.target(), onFoot = this.cm.activeMode === 'person';
    // a new one now and then at night, while there's room
    if (night && onFoot && !this.busy()) {
      this.spawnIn -= dt;
      if (this.spawnIn <= 0 && this.list.length < this.wanted()) { this.spawnNear(); this.spawnIn = 4 + Math.random() * 3; }
    }
    this.moveBalls(dt);
    this.moveMobs(dt, p, night);
    this.line.classList.toggle('show', night || this.list.length > 0);
    this.line.textContent = `Zombies splatted ${this.score}`;
  }

  wanted() { return 1; }

  moveMobs(dt, p, night) {
    for (const c of this.crowds) c?.begin();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const zb = this.list[i];
      // down, or caught out by day: sinks into the ground and goes
      if (zb.down || !night) {
        zb.sink += dt * (zb.down ? 1.2 : 0.8);
        if (zb.sink > 2) { this.list.splice(i, 1); continue; }
      } else {
        const dx = p.x - zb.x, dz = p.z - zb.z, d = Math.hypot(dx, dz);
        zb.wobble += dt;
        // a shamble: lurching on, then dragging, and a little side to side
        const lurch = 0.55 + 0.45 * Math.sin(zb.wobble * 2.3) * Math.sin(zb.wobble * 0.7 + 1);
        const step = Math.min(d - 0.8, zb.speed * Math.max(0.15, lurch) * dt);
        if (step > 0 && d > 0.01) {
          const side = Math.sin(zb.wobble * 1.3) * 0.25;
          const ux = dx / d, uz = dz / d;
          zb.x += (ux - uz * side) * step;
          zb.z += (uz + ux * side) * step;
        }
        zb.yaw = Math.atan2(dx, dz);
      }
      zb.rig.update(dt, zb.x, zb.z, zb.yaw, sunk, zb);
      this.crowds[zb.level].add(zb.rig, Math.hypot(zb.x - p.x, zb.z - p.z));
    }
    for (const c of this.crowds) c?.end();
  }

  moveBalls(dt) {
    const col = new THREE.Color();
    let n = 0;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      let gone = (b.life -= dt) <= 0;
      // in a few steps a frame, so a fast ball can't pass through a zombie between frames
      const STEPS = 4, h = dt / STEPS;
      for (let s = 0; s < STEPS && !gone; s++) {
        b.vy -= GRAVITY * h;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        for (const zb of this.list) {
          if (zb.down) continue;
          const sc = zb.rig.s, base = groundHeight(zb.x, zb.z) - zb.sink;
          if (b.y < base || b.y > base + 1.8 * sc) continue;
          if (Math.hypot(b.x - zb.x, b.z - zb.z) < 0.35 * sc + BALL_R) { this.hit(zb, b); this.splatted(b, zb); gone = true; break; }
        }
        if (!gone && b.y < groundHeight(b.x, b.z)) { this.splatted(b, null); gone = true; }
      }
      if (gone) { this.balls.splice(i, 1); continue; }
    }
    for (const b of this.balls) {
      this.ballMesh.setMatrixAt(n, _m.makeTranslation(b.x, b.y, b.z));
      this.ballMesh.setColorAt(n, col.setHex(b.paint));
      n++;
    }
    this.ballMesh.count = n;
    this.ballMesh.instanceMatrix.needsUpdate = true;
    if (this.ballMesh.instanceColor) this.ballMesh.instanceColor.needsUpdate = true;
  }

  splatted() {}

  // the zombies' places for the minimap (city-map.js draws a dot for each)
  dots() { return this.list.filter((zb) => !zb.down); }

  debugHandle() {
    const self = this;
    window.__zombies = {
      get night() { return self.night; },
      get alive() { return self.list.filter((zb) => !zb.down).length; },
      get score() { return self.score; },
      get hearts() { return self.hearts ?? null; },
      get tier() { return self.tier; },
      get level1() { return self.list.filter((zb) => !zb.down && zb.level === 1).length; },
      get level2() { return self.list.filter((zb) => !zb.down && zb.level === 2).length; },
      get minimapDots() { return self.mapDots; },
      get balls() { return self.balls.length; },
      list() { return self.list.filter((zb) => !zb.down).map((zb) => ({ x: zb.x, z: zb.z, hp: zb.hp, level: zb.level })); },
      spawnNear(d) { const zb = self.spawnNear(d); return zb ? self.list.indexOf(zb) : -1; },
      // in front of the view, `d` metres out and `side` to the right
      spawnAhead(d = 12, side = 0, level = 1) {
        const p = self.cm.entities.person.position, f = self.cameraSystem.camera.getWorldDirection(_dir);
        const L = Math.hypot(f.x, f.z) || 1, fx = f.x / L, fz = f.z / L;
        return self.spawn(p.x + fx * d - fz * side, p.z + fz * d + fx * side, 'zombie', level) ? self.list.length - 1 : -1;
      },
      spawnAt(x, z, level = 1) { return self.spawn(x, z, 'zombie', level) ? self.list.length - 1 : -1; },
      // a paintball from the player straight at the i-th zombie alive (the nearest if left out)
      fireAt(i) {
        const alive = self.list.filter((zb) => !zb.down);
        const p = self.cm.entities.person.position;
        const zb = i == null ? alive.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] : alive[i];
        if (!zb) return false;
        self.cooldown = 0;
        const ty = groundHeight(zb.x, zb.z) + 1.1 * zb.rig.s;
        return self.launch(p.x, p.y + 1.45, p.z, zb.x, ty, zb.z);
      },
      fire() { self.cooldown = 0; return self.gunOut() && self.fire(self.cameraSystem.camera.getWorldDirection(_dir)); },
      setNight(on) { self.setTime(on ? 'midnight' : 'midday'); }
    };
  }

  dispose() {
    this.listening?.abort();
    this.group.removeFromParent();
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.line.remove();
    if (window.__zombies) delete window.__zombies;
  }
}

// the ground under a zombie, lower as it sinks
function sunk(zb, x, z) { return groundHeight(x, z) - zb.sink; }
