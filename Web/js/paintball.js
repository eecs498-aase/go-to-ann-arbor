// Paintball mode (main.js, backtick): two players side by side (split-screen.js), each with a paintball gun from the
// start. Left Shift shoots the left-hand player's, Right Shift the right-hand player's (a browser tells the two Shifts
// apart by their code), only on foot: in anything else the same Shift is its handbrake (controllers.js,
// keyboard-pad.js), and a Shift held through getting in or out does nothing until it's let go and pressed again. Aiming is only turning: a shot flies the way the player (or what they're in) faces, nudged up or
// down onto the other player when they're roughly ahead, so a roof or a helicopter isn't out of reach. Shots stop at
// buildings and the ground. Each player has five lives; a hit costs the one hit a life, and both start again on foot
// together at one spot somewhere in central campus, side by side and facing the same way. The last life lost ends the round: the other wins, and a
// new round starts with five each. Carrying the gun stops nothing else: getting in and out, driving and flying go on.
import * as THREE from 'three/webgpu';

const LIVES = 5;
const SPEED = 62; // m/s
const GRAVITY = 9.8;
const LIFE = 2.2; // s a shot flies before it's gone
const COOLDOWN = 0.3; // s between shots
const STEPS = 4; // sub-steps a frame, so a fast ball can't pass through a player
const RESPAWN_DELAY = 0.7; // s, the splat seen before both are moved
const SAFE_AFTER = 1.5; // s no hit counts after a respawn
const AIM_CONE = 0.45; // rad either side of facing where the shot is nudged up or down onto the other player
const AIM_RANGE = 140; // m
// central campus round the Diag (city-config.js TELEPORT_LOCATIONS.diag), and how far from it a player may land
const CAMPUS = { x: 842, z: 300, r: 110 };
const BESIDE = 1; // m either side of the spawn spot: the two stand 2 m apart
const COLORS = [0xffcb05, 0x3d8bff]; // maize for the left player, blue for the right
// each way of getting around as a target: its radius and height, and how high a shot leaves it
const BODY = {
  person: { r: 0.55, h: 1.85, gun: 1.25 }, car: { r: 2.1, h: 1.6, gun: 1.3 }, cyclist: { r: 0.9, h: 1.8, gun: 1.4 },
  helicopter: { r: 3.8, h: 3.4, gun: 1.2 }, kayak: { r: 1.8, h: 1.2, gun: 0.9 }
};
const bodyOf = (mode) => BODY[mode] || BODY.person;

function makeGun(color) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.6, metalness: 0.2 });
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.BoxGeometry(0.07, 0.1, 0.32), dark, 0, 0, 0.04); // body
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 10).rotateX(Math.PI / 2), dark, 0, 0.02, 0.33); // barrel
  add(new THREE.BoxGeometry(0.05, 0.13, 0.06), dark, 0, -0.1, -0.03).rotation.x = 0.3; // grip
  add(new THREE.SphereGeometry(0.075, 12, 8), paint, 0, 0.11, 0.0); // hopper of paint
  for (const m of g.children) { m.castShadow = false; m.receiveShadow = false; }
  return g;
}

export class Paintball {
  // `players()` gives [{ cm }, { cm }] (left, right) while the mode is on; `respawn(i, x, z, heading)` puts player i on
  // foot there; `notice(text, secs)` shows a line on screen
  constructor({ scene, players, respawn, notice }) {
    this.scene = scene;
    this.players = players;
    this.respawn = respawn;
    this.notice = notice;
    this.active = false;
    this.lives = [LIVES, LIVES];
    this.cool = [0, 0];
    this.held = [false, false];
    this.waits = [false, false];
    this.modeWas = [null, null];
    this.safe = 0;
    this.pending = 0;
    this.shots = [];
    this.splats = [];
    // Everything paintball draws hangs off one group, which main.js adds to the moving parts whose matrices it updates
    // each frame (`dynamicRoots`): the city's scene doesn't update matrices on its own (matrixWorldAutoUpdate false),
    // so anything added straight to it stayed where it was made and was never seen
    this.root = new THREE.Group();
    this.root.name = 'Paintball';
    scene.add(this.root);
    this.guns = COLORS.map((c) => { const g = makeGun(c); g.visible = false; this.root.add(g); return g; });
    this.ballGeo = new THREE.SphereGeometry(0.085, 10, 8);
    this.ballMats = COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    this.splatGeo = new THREE.SphereGeometry(0.32, 12, 6);
    this.splatMats = COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false }));
    // the lives, one row of hearts atop each half
    this.hud = [0, 1].map((i) => {
      const el = document.createElement('div');
      el.className = 'paintball-lives';
      el.setAttribute('aria-label', `Player ${i + 1} lives`);
      Object.assign(el.style, {
        position: 'fixed', top: '14px', left: i ? '75%' : '25%', transform: 'translateX(-50%)', zIndex: 40,
        padding: '4px 12px', borderRadius: '14px', background: 'rgba(10,14,24,0.62)', color: '#fff',
        font: '600 18px/1.3 system-ui, sans-serif', letterSpacing: '0.04em', pointerEvents: 'none', display: 'none',
        whiteSpace: 'nowrap', borderBottom: `3px solid #${COLORS[i].toString(16).padStart(6, '0')}`
      });
      document.body.append(el);
      return el;
    });
    const onKey = (e, down) => {
      if (!e.isTrusted || (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight')) return;
      this.held[e.code === 'ShiftLeft' ? 0 : 1] = down && !e.metaKey;
    };
    this._down = (e) => onKey(e, true);
    this._up = (e) => onKey(e, false);
    this._blur = () => { this.held[0] = this.held[1] = false; };
    window.addEventListener('keydown', this._down, true);
    window.addEventListener('keyup', this._up, true);
    window.addEventListener('blur', this._blur);
  }

  start() {
    this.active = true;
    this.lives = [LIVES, LIVES];
    this.cool = [0, 0];
    this.held = [false, false];
    for (const el of this.hud) el.style.display = '';
    this.drawLives();
    this.respawnBoth();
    this.notice('Paintball: Left Shift and Right Shift shoot on foot · 5 lives each', 4);
  }

  stop() {
    this.active = false;
    this.pending = 0;
    for (const s of this.shots) s.mesh.removeFromParent();
    for (const s of this.splats) s.mesh.removeFromParent();
    this.shots.length = this.splats.length = 0;
    for (const g of this.guns) g.visible = false;
    for (const el of this.hud) el.style.display = 'none';
  }

  drawLives() {
    this.hud.forEach((el, i) => {
      el.textContent = `P${i + 1}  ${'♥'.repeat(this.lives[i])}${'♡'.repeat(LIVES - this.lives[i])}`;
    });
  }

  // a spot in central campus where both players can stand side by side: on the ground, clear of buildings
  freeSpot(cm) {
    for (let tries = 0; tries < 60; tries++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * CAMPUS.r;
      const x = CAMPUS.x + Math.sin(a) * d, z = CAMPUS.z + Math.cos(a) * d;
      if (!cm.clearAt(x, z, BESIDE + 1.5)) continue;
      return { x, z };
    }
    return { x: CAMPUS.x, z: CAMPUS.z };
  }

  // both at the same spot, side by side (the left player on the left), facing the same way
  respawnBoth() {
    const [a] = this.players();
    if (!a) return;
    const p = this.freeSpot(a.cm), h = Math.random() * Math.PI * 2;
    const rx = -Math.cos(h) * BESIDE, rz = Math.sin(h) * BESIDE; // (to the right of facing h)
    this.respawn(0, p.x - rx, p.z - rz, h);
    this.respawn(1, p.x + rx, p.z + rz, h);
    this.safe = SAFE_AFTER;
  }

  fire(i, from, to, toMode) {
    const cm = from.cm, ent = cm.getActiveEntity(), mode = cm.activeMode, body = bodyOf(mode);
    const h = ent.heading, fx = Math.sin(h), fz = Math.cos(h);
    const x = ent.position.x + fx * (body.r + 0.4), z = ent.position.z + fz * (body.r + 0.4);
    const y = ent.position.y + body.gun;
    let vy = 0;
    // up or down onto the other player when they're roughly ahead and in range
    const t = to.cm.getActiveEntity(), tb = bodyOf(toMode);
    const dx = t.position.x - x, dz = t.position.z - z, dist = Math.hypot(dx, dz);
    if (dist > 1 && dist < AIM_RANGE) {
      let off = Math.atan2(dx, dz) - h;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(off) < AIM_CONE) {
        const time = dist / SPEED, dy = t.position.y + tb.h * 0.55 - y;
        vy = Math.max(-30, Math.min(30, (dy + 0.5 * GRAVITY * time * time) / time));
      }
    }
    const mesh = new THREE.Mesh(this.ballGeo, this.ballMats[i]);
    mesh.position.set(x, y, z);
    this.root.add(mesh);
    this.shots.push({ owner: i, x, y, z, vx: fx * SPEED, vy, vz: fz * SPEED, age: 0, mesh });
  }

  splat(i, x, y, z) {
    const mesh = new THREE.Mesh(this.splatGeo, this.splatMats[i]);
    mesh.position.set(x, y, z);
    mesh.scale.set(1, 0.35, 1);
    this.root.add(mesh);
    this.splats.push({ mesh, age: 0 });
    if (this.splats.length > 40) this.splats.shift().mesh.removeFromParent();
  }

  // where the gun is held: at the right hand on foot, out of sight in anything else
  placeGun(i, cm) {
    const g = this.guns[i], ent = cm.getActiveEntity();
    g.visible = this.active && cm.activeMode === 'person' && ent.mesh?.visible !== false;
    if (!g.visible) return;
    const h = ent.heading, fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h);
    g.position.set(ent.position.x + rx * 0.3 + fx * 0.3, ent.position.y + 1.15, ent.position.z + rz * 0.3 + fz * 0.3);
    g.rotation.set(0, h, 0);
  }

  hit(victim, shooter) {
    this.lives[victim] = Math.max(0, this.lives[victim] - 1);
    this.drawLives();
    if (this.lives[victim] === 0) {
      this.notice(`Player ${shooter + 1} wins! New round`, 4);
      this.lives = [LIVES, LIVES];
      this.drawLives();
    } else {
      this.notice(`Player ${victim + 1} hit · ${this.lives[victim]} ${this.lives[victim] === 1 ? 'life' : 'lives'} left`, 2.5);
    }
    this.pending = RESPAWN_DELAY;
    this.safe = Infinity; // nothing counts until both are moved
  }

  // each frame while the mode is on; `enabled` false while the full map is open
  update(dt, enabled = true) {
    if (!this.active) return;
    const players = this.players();
    if (!players[0] || !players[1]) return;
    const modes = players.map((p) => p.cm.activeMode);
    players.forEach((p, i) => this.placeGun(i, p.cm));
    if (this.pending > 0) {
      this.pending -= dt;
      if (this.pending <= 0) { this.pending = 0; this.respawnBoth(); }
    } else this.safe = Math.max(0, this.safe - dt);
    for (let i = 0; i < 2; i++) {
      this.cool[i] = Math.max(0, this.cool[i] - dt);
      if (modes[i] !== this.modeWas[i]) { this.modeWas[i] = modes[i]; if (this.held[i]) this.waits[i] = true; }
      if (!this.held[i]) this.waits[i] = false;
      if (enabled && modes[i] === 'person' && this.held[i] && !this.waits[i] && this.cool[i] === 0) {
        this.cool[i] = COOLDOWN;
        this.fire(i, players[i], players[1 - i], modes[1 - i]);
      }
    }
    const h = dt / STEPS;
    for (let k = this.shots.length - 1; k >= 0; k--) {
      const s = this.shots[k];
      let gone = false;
      for (let step = 0; step < STEPS && !gone; step++) {
        s.vy -= GRAVITY * h;
        s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
        s.age += h;
        // the other player
        const v = 1 - s.owner, t = players[v].cm.getActiveEntity(), tb = bodyOf(modes[v]);
        if (Math.hypot(s.x - t.position.x, s.z - t.position.z) < tb.r && s.y > t.position.y - 0.2 && s.y < t.position.y + tb.h) {
          this.splat(s.owner, s.x, s.y, s.z);
          if (this.safe === 0 && this.pending === 0) this.hit(v, s.owner);
          gone = true;
          break;
        }
        // the ground, or a building in the way
        const cm = players[s.owner].cm;
        const ground = cm.getGroundHeight(s.x, s.z, 'person');
        if (s.y < ground) { this.splat(s.owner, s.x, ground + 0.02, s.z); gone = true; break; }
        if (cm.shotStopsAt(s.x, s.y, s.z)) { this.splat(s.owner, s.x, s.y, s.z); gone = true; break; }
      }
      if (gone || s.age > LIFE) { s.mesh.removeFromParent(); this.shots.splice(k, 1); continue; }
      s.mesh.position.set(s.x, s.y, s.z);
    }
    for (let k = this.splats.length - 1; k >= 0; k--) {
      const s = this.splats[k];
      s.age += dt;
      if (s.age > 4) { s.mesh.removeFromParent(); this.splats.splice(k, 1); }
    }
  }

  dispose() {
    this.stop();
    this.root.removeFromParent();
    for (const el of this.hud) el.remove();
    window.removeEventListener('keydown', this._down, true);
    window.removeEventListener('keyup', this._up, true);
    window.removeEventListener('blur', this._blur);
  }
}
