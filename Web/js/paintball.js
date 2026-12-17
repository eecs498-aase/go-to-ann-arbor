import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isTypingInField } from './city-config.js';
import { boxHit, personHit } from './paintball-collision.js';
import { createPaintballHud } from './paintball-hud.js';

const SLOTS = [
  { name: 'Fists' },
  { name: 'Single shot', rounds: 1, cooldown: 0.29, speed: 49, size: 0.12 },
  { name: 'Burst', rounds: 3, cooldown: 0.63, speed: 45, size: 0.10 },
  { name: 'Big splat', rounds: 1, cooldown: 0.79, speed: 34, size: 0.25 },
  { name: 'Stow' }
];
const COLORS = [
  { name: 'Maize', css: '#ffcb05' },
  { name: 'Blue', css: '#46a5ff' },
  { name: 'Coral', css: '#ff557e' },
  { name: 'Mint', css: '#52edb2' }
];
const STOW = 4, TAGS_OUT = 3, PROJECTILES = 48, SPLATS = 100, MARKERS = 18;
const RANGE = 44, FIGHT_RADIUS = 34, GRAVITY = 8;
const FIGHT_TIME = 35, AREA_COOLDOWN = 100;
const distSq = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const between = (lo, hi) => lo + Math.random() * (hi - lo);
const toColor = COLORS.map(({ css }) => new THREE.Color(css));
const championColor = new THREE.Color('#eab675');
const front = new THREE.Vector3(0, 0, 1);
const up = new THREE.Vector3(0, 1, 0);

function splatGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 32; i++) {
    const a = i * Math.PI / 16;
    const r = 0.65 + 0.22 * Math.sin(a * 9) + 0.12 * Math.cos(a * 13);
    const x = r * Math.cos(a), y = r * Math.sin(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const shapes = [shape];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 0.85 + (i % 3) * 0.18;
    const drop = new THREE.Shape();
    drop.absellipse(Math.cos(a) * r, Math.sin(a) * r, 0.09, 0.05, 0, Math.PI * 2, false, a);
    shapes.push(drop);
  }
  return new THREE.ShapeGeometry(shapes, 5);
}

function markerGeometry() {
  const parts = [
    new THREE.BoxGeometry(0.09, 0.095, 0.31).translate(0, 0.065, 0.13),
    new THREE.CylinderGeometry(0.024, 0.032, 0.23, 8).rotateX(Math.PI / 2).translate(0, 0.068, 0.37),
    new THREE.SphereGeometry(1, 9, 6).scale(0.075, 0.065, 0.12).translate(0, 0.158, 0.14),
    new THREE.BoxGeometry(0.07, 0.125, 0.065).rotateX(-0.22).translate(0, 0, 0.025)
  ];
  for (const [i, part] of parts.entries()) {
    const color = new Float32Array(part.attributes.position.count * 3).fill([0.85, 0.4, 1, 0.14][i]);
    part.setAttribute('color', new THREE.BufferAttribute(color, 3));
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

function playerState(cm, camera) {
  return {
    cm, camera, person: cm.entities.person, equipped: STOW, selected: STOW, color: cm.padIndex || 0,
    enabled: false, open: '', championFinish: false, mouseAim: false, touchAim: false, aim: false, padAim: false,
    mouseFire: false, touchFire: false, padFire: false, padWheel: false, fired: false, pending: false, dodge: false,
    cooldown: 0, dodging: 0, burst: 0, nextRound: 0, strike: null, tags: 0, taggedUntil: 0,
    joinedUntil: 0, feedback: '', feedbackUntil: 0
  };
}

function eligible(p) {
  return p.placed && !p.seat && !p.ragdoll && !p.node && !p.dog && !p.combatRecovering;
}

function bodyPoint(p, out) {
  return out.set(p.x, p.rig.standY - p.rig.standingHeight(0), p.z);
}

export class PaintballPlay {
  constructor({ scene, cm, camera, canvas, peds, ground, cue, disabled, knockPed, feedback }) {
    Object.assign(this, { canvas, peds, ground, cue, disabled, knockPed, feedback });
    this.players = [];
    this.clock = 0;
    this.nextFight = 12;
    this.chaos = false;
    this.areas = [];
    this.fight = null;
    this.round = null;
    this.finishUnlocked = false;
    this.bots = new Map();
    this.sparring = new Map();
    this.balls = [];
    this.splats = [];
    this.nearby = [];
    this.group = new THREE.Group();
    this.group.name = 'Free-roam paintball';
    scene.add(this.group);
    this.markers = this.makeInstances(markerGeometry(), MARKERS, { vertexColors: true });
    this.ballMesh = this.makeInstances(new THREE.SphereGeometry(1, 8, 5), PROJECTILES);
    this.splatMesh = this.makeInstances(splatGeometry(), SPLATS, {
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    this.dummy = new THREE.Object3D();
    this.origin = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.endpoint = new THREE.Vector3();
    this.delta = new THREE.Vector3();
    this.normal = new THREE.Vector3();
    this.testNormal = new THREE.Vector3();
    this.body = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.input = new AbortController();
    this.addPlayer(cm, camera);
    this.bindMouseAndKeyboard();
  }

  makeInstances(geometry, limit, properties) {
    const material = new THREE.MeshBasicMaterial(properties);
    const mesh = new THREE.InstancedMesh(geometry, material, limit);
    mesh.frustumCulled = false;
    mesh.setColorAt(limit - 1, toColor[0]);
    mesh.count = 0;
    this.group.add(mesh);
    return mesh;
  }

  addPlayer(cm, camera) {
    const s = playerState(cm, camera);
    const index = this.players.length;
    this.players.push(s);
    s.hud = createPaintballHud(index, SLOTS, COLORS, {
      equip: (slot) => { if (s.open) this.equip(s, slot); },
      color: () => this.changeColor(s),
      finish: () => this.toggleFinish(s),
      wheel: () => this.toggleWheel(s, 'touch'),
      aim: () => { if (this.available(s) && !s.open) s.touchAim = !s.touchAim; },
      dodge: () => { if (this.available(s) && s.equipped === 0 && !s.open) s.dodge = true; },
      fire: (held) => {
        s.touchFire = held && this.available(s) && !s.open;
        if (s.touchFire) s.pending = true;
      },
      tap: () => { if (this.available(s) && !s.open) s.pending = true; }
    });
    s.hud.update({ available: false });
    return s;
  }

  available(s) {
    const p = s.person;
    return s.enabled && !this.disabled(s) && s.cm.activeMode === 'person'
      && !p.sitting && !p.swing && !p.onBus && !p.swimming && !p.fallen && !p.chute && !p.golf && !p.fishing;
  }

  equip(s, slot) {
    s.open = '';
    s.selected = slot;
    s.equipped = slot;
    s.touchAim = false;
    s.pending = false;
    s.burst = 0;
  }

  changeColor(s) {
    if (s.open) s.color = (s.color + 1) % COLORS.length;
  }

  toggleFinish(s) {
    if (s.open && this.finishUnlocked) s.championFinish = !s.championFinish;
  }

  equipForEvent(s, color) {
    if (s.equipped === STOW || s.equipped === 0) this.equip(s, 1);
    s.color = color;
  }

  toggleWheel(s, source) {
    if (s.open) { s.open = ''; return; }
    if (!this.available(s)) return;
    s.selected = s.equipped;
    s.open = source;
    s.pending = s.mouseFire = s.touchFire = s.padFire = false;
    s.burst = 0;
  }

  cancelInput(s) {
    s.open = '';
    s.aim = s.padAim = s.mouseAim = s.touchAim = false;
    s.padFire = s.mouseFire = s.touchFire = false;
    s.pending = s.fired = s.dodge = false;
    s.burst = 0;
    s.camera.combatAim = false;
  }

  onPad(s, pad) {
    if (!pad || !this.available(s)) {
      if (s.open === 'pad') s.open = '';
      s.padAim = s.padFire = s.padWheel = false;
      return false;
    }
    if (pad.wheel && !s.padWheel && !s.open) this.toggleWheel(s, 'pad');
    s.padWheel = pad.wheel;
    if (s.open === 'pad') {
      if (!pad.wheel) this.equip(s, s.selected);
      else if (Math.hypot(pad.x, pad.y) >= 0.50) {
        s.selected = Math.abs(pad.x) >= Math.abs(pad.y)
          ? (pad.x > 0 ? 1 : 3) : (pad.y > 0 ? 2 : 0);
      }
      if (pad.color) this.changeColor(s);
      if (pad.finish) this.toggleFinish(s);
      if (pad.stow && s.open) this.equip(s, STOW);
      s.padAim = s.padFire = false;
      return true;
    }
    if (s.open || pad.wheel) return true;
    s.padAim = pad.aim;
    s.padFire = pad.fire;
    if (s.equipped === 0 && pad.dodge) s.dodge = true;
    return false;
  }

  bindMouseAndKeyboard() {
    const s = this.players[0];
    const signal = this.input.signal;
    window.addEventListener('keydown', (e) => {
      if (!e.isTrusted || e.repeat || e.metaKey || e.ctrlKey || e.altKey
          || isTypingInField(e) || e.target?.tagName === 'TEXTAREA' || e.target?.isContentEditable || !this.available(s)) return;
      if (e.code === 'KeyQ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggleWheel(s, 'keyboard');
      } else if (s.open && ['Escape', 'Enter', 'Backspace', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'KeyC', 'KeyZ'].includes(e.code)) {
        if (e.code === 'Enter' && e.target?.closest?.('.paintball-wheel')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.code === 'Escape') s.open = '';
        else if (e.code === 'Enter') this.equip(s, s.selected);
        else if (e.code === 'Backspace') this.equip(s, STOW);
        else if (e.code === 'KeyC') this.changeColor(s);
        else if (e.code === 'KeyZ') this.toggleFinish(s);
        else s.selected = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.code);
      } else if (!s.open && s.equipped === 0 && e.code === 'Space') {
        e.preventDefault();
        e.stopImmediatePropagation();
        s.dodge = true;
      }
    }, { capture: true, signal });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (s.equipped === STOW || !this.available(s) || s.open || e.pointerType === 'touch') return;
      if (e.button === 2) {
        s.mouseAim = true;
        s.mouseX = e.clientX;
        s.mouseY = e.clientY;
      } else if (e.button === 0) {
        s.mouseFire = s.pending = true;
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true, signal });
    this.canvas.addEventListener('contextmenu', (e) => {
      if (s.equipped !== STOW && this.available(s)) e.preventDefault();
    }, { signal });
    window.addEventListener('pointermove', (e) => {
      if (!s.mouseAim || s.open || s.equipped === 0) return;
      s.camera.moveCombatAim(e.clientX - s.mouseX, e.clientY - s.mouseY);
      s.mouseX = e.clientX;
      s.mouseY = e.clientY;
    }, { signal });
    window.addEventListener('pointerup', (e) => {
      if (e.button === 2) s.mouseAim = false;
      if (e.button === 0) s.mouseFire = false;
    }, { signal });
    window.addEventListener('pointercancel', () => this.cancelInput(s), { signal });
    window.addEventListener('blur', () => this.cancelInput(s), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.cancelInput(s);
    }, { signal });
  }

  prepare(s, dt, enabled) {
    s.enabled = enabled;
    const p = s.person;
    p.rig.combatPose = null;
    p.combatStep = null;
    s.cooldown = Math.max(0, s.cooldown - dt);
    s.dodging = Math.max(0, s.dodging - dt);
    if (s.joinedUntil <= this.clock && !this.round?.players.has(s)) s.tags = 0;
    if (!this.available(s)) {
      this.cancelInput(s);
      s.strike = null;
      return;
    }
    s.aim = !s.open && (s.mouseAim || s.padAim || s.touchAim);
    s.camera.combatAim = s.aim && s.equipped > 0 && s.equipped < STOW && this.clock >= s.taggedUntil;
    if (s.camera.combatAim) s.camera.userOrbitTimer = 4;
    if (s.open || this.clock < s.taggedUntil) {
      s.pending = s.dodge = false;
      return;
    }
    if (s.dodge && s.equipped === 0 && !s.dodging && !s.strike && !p.jumping) {
      const keys = s.cm.keys;
      const side = (keys.right || 0) - (keys.left || 0);
      const ahead = (keys.forward || 0) - (keys.backward || 0);
      const yaw = p.heading + (side || ahead ? Math.atan2(side, ahead) : Math.PI);
      s.dodgeX = Math.sin(yaw) * 5;
      s.dodgeZ = Math.cos(yaw) * 5;
      s.dodging = 0.28;
    }
    s.dodge = false;
    const pressed = s.pending || s.padFire || s.mouseFire || s.touchFire;
    if (s.equipped === 0) {
      if (pressed && !s.fired && !s.cooldown && !s.dodging) {
        s.strike = { age: 0, heavy: s.aim, hit: false };
        s.cooldown = s.aim ? 0.72 : 0.34;
      }
      const strike = s.strike;
      if (strike) {
        strike.age += dt;
        if (strike.age >= (strike.heavy ? 0.52 : 0.26)) s.strike = null;
      }
      const peak = s.strike?.heavy ? 0.24 : 0.095;
      const age = s.strike?.age ?? 0;
      p.rig.combatPose = { guard: true, strike: s.strike ? Math.max(0, 1 - Math.abs(age - peak) / (peak * 0.8)) : 0, dodge: s.dodging };
      if (s.dodging) p.combatStep = { x: s.dodgeX, z: s.dodgeZ };
    } else if (s.equipped !== STOW) {
      if (pressed && !s.cooldown) {
        s.burst = SLOTS[s.equipped].rounds;
        s.nextRound = this.clock;
        s.cooldown = SLOTS[s.equipped].cooldown;
      }
      const camera = s.camera;
      if (camera.combatAim && !p.jumping) {
        const offset = camera.orbitYawOffset;
        p.heading += offset;
        camera.orbitYawOffset = 0;
      }
      p.rig.combatPose = { marker: true, raised: s.aim || s.burst > 0, pitch: s.aim ? camera.orbitPitchOffset : 0 };
    }
    s.fired = pressed;
    s.pending = false;
  }

  update(dt) {
    this.clock += dt;
    const active = this.players.filter((s) => s.enabled);
    this.nearby = this.peds.filter((p) => p.placed
      && active.some((s) => distSq(p, s.cm.getActiveEntity().position) < (RANGE + 15) ** 2));
    if (this.round) this.nearby.unshift(...this.round.actors);
    this.updateFight();
    for (const s of active) {
      if (this.available(s) && !s.open && this.clock >= s.taggedUntil) {
        if (s.burst && this.clock >= s.nextRound) this.firePlayer(s);
        if (s.strike && !s.strike.hit && s.strike.age >= (s.strike.heavy ? 0.24 : 0.095)) this.strike(s);
      }
    }
    this.updateBots();
    this.updateSparring();
    this.updateBalls(dt);
    this.draw();
    for (const s of this.players) {
      const available = this.available(s);
      const equipped = available && s.equipped < STOW ? SLOTS[s.equipped] : null;
      s.hud.update({ available, equipped, open: available && s.open, selected: s.selected, color: s.color,
        aimed: available && s.camera.combatAim, aimHeld: s.aim, tagged: available && this.clock < s.taggedUntil, tags: s.tags,
        finishUnlocked: this.finishUnlocked, championFinish: s.championFinish,
        fists: s.equipped === 0, engaged: s.joinedUntil > this.clock || this.roundSide(s) != null, feedback: this.clock < s.feedbackUntil ? s.feedback : '' });
    }
  }

  firePlayer(s) {
    s.burst--;
    s.nextRound += 0.11;
    s.joinedUntil = this.clock + 18;
    const p = s.person, slot = SLOTS[s.equipped];
    p.rig.handAt(1, this.origin);
    this.origin.y += 0.07;
    const yaw = p.heading, pitch = s.aim ? s.camera.orbitPitchOffset : 0;
    this.direction.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    if (s.camera.combatAim) {
      // The crosshair is on the camera ray. Converge from the hand, clipping at nearer cover.
      this.target.copy(s.camera.currentLookAt).sub(s.camera.currentPos).normalize().multiplyScalar(RANGE);
      const hit = this.trace(s.camera.currentPos, this.target, s, true);
      this.target.multiplyScalar(hit?.t ?? 1).add(s.camera.currentPos);
      this.direction.subVectors(this.target, this.origin).normalize();
    }
    this.launch(s, this.roundSide(s) ?? s.color, slot, this.origin, this.direction);
  }

  launch(owner, color, slot, at, direction) {
    if (this.balls.length === PROJECTILES) return;
    const team = this.roundSide(owner);
    this.balls.push({ owner, color, team, round: team == null ? null : this.round, size: slot.size, at: at.clone(),
      velocity: direction.clone().multiplyScalar(slot.speed), life: RANGE / slot.speed });
    this.cue('paintball', at, owner.person ? 0.8 : 0.57);
  }

  strike(s) {
    const attack = s.strike;
    attack.hit = true;
    const p = s.person;
    this.origin.copy(p.position);
    this.origin.y += 1.15;
    const reach = attack.heavy ? 1.45 : 1.18;
    const dx = Math.sin(p.heading), dz = Math.cos(p.heading);
    this.delta.set(dx * reach, 0, dz * reach);
    const hit = this.trace(this.origin, this.delta, s, false, true);
    const other = hit?.person;
    if (!other || other.dodging) return;
    const at = this.endpoint.copy(this.origin).addScaledVector(this.delta, hit.t);
    this.meleeHit(other, at, dx, dz, attack.heavy);
    if (!attack.heavy && !other.person && eligible(other) && !this.bots.has(other)) {
      const bout = this.sparring.get(other);
      if (bout?.opponent === s) bout.until = this.clock + 9;
      else this.sparring.set(other, { opponent: s, windup: null, next: this.clock + 0.6, until: this.clock + 9, generation: other.paintballGeneration });
    }
  }

  meleeHit(other, at, dx, dz, heavy) {
    this.cue('thud', at, heavy ? 0.7 : 0.35);
    if (other.person) {
      if (heavy) other.cm.knockDown(dx * 2, 0.4, dz * 2, 0.35, 1.2);
      else other.person.rig.combatStagger = 0.23;
      this.feedback(other, heavy);
    } else if (heavy) {
      this.knockPed(other, dx, dz);
    } else {
      other.rig.combatStagger = 0.23;
    }
  }

  updateSparring() {
    for (const [p, bout] of this.sparring) {
      const s = bout.opponent, at = s.person.position, now = this.clock;
      if (!eligible(p) || !this.available(s) || s.equipped !== 0 || now >= bout.until
          || p.paintballGeneration !== bout.generation || distSq(at, p) > 3 ** 2 || this.bots.has(p)) {
        p.sparringPose = null;
        this.sparring.delete(p);
        continue;
      }
      const yaw = Math.atan2(at.x - p.x, at.z - p.z);
      if (bout.windup === null && now >= bout.next && distSq(at, p) < 1.65 ** 2) {
        bout.windup = now;
        bout.hit = false;
      }
      const age = bout.windup === null ? 0 : now - bout.windup;
      p.sparringPose = { guard: true, yaw, strike: Math.max(0, 1 - Math.abs(age - 0.28) / 0.14) };
      if (age >= 0.28 && !bout.hit) {
        bout.hit = true;
        const dx = Math.sin(yaw), dz = Math.cos(yaw);
        bodyPoint(p, this.origin).y += 1.15;
        this.delta.set(dx * 1.3, 0, dz * 1.3);
        const hit = this.trace(this.origin, this.delta, p, false, true);
        if (hit?.person === s) this.meleeHit(s, this.origin, dx, dz, false);
      }
      if (age >= 0.44) {
        bout.windup = null;
        bout.next = now + 0.85;
      }
    }
  }

  trace(start, delta, owner, aim = false, melee = false, team = this.roundSide(owner)) {
    const cm = this.players[0].cm;
    let closest = 1, target = null, wall = false, parked = null, eventCover = false;
    const colliders = cm.nearColliders(start.x + delta.x * 0.5, start.z + delta.z * 0.5, Math.hypot(delta.x, delta.z) * 0.5 + 1);
    for (const c of colliders) {
      if (c.gone || c.parked?.gone || c.knock?.down || c.stadium) continue;
      const t = boxHit(c, start, delta, closest, this.testNormal);
      if (t >= closest) continue;
      closest = t;
      this.normal.copy(this.testNormal);
      wall = true;
      parked = c.parked ?? null;
      eventCover = c.eventCover === true;
    }
    if (delta.y <= 0.4 || aim) {
      const steps = Math.max(1, Math.ceil(delta.length() * closest / (aim ? 2 : 0.65)));
      const groundGap = (t) => start.y + delta.y * t - this.ground(start.x + delta.x * t, start.z + delta.z * t) - 0.035;
      const stop = closest;
      let previous = groundGap(0);
      for (let i = 1; i <= steps; i++) {
        const t = stop * i / steps, gap = groundGap(t);
        if (gap <= 0 && previous >= 0) {
          closest = t - (stop / steps) * (-gap / Math.max(1e-6, previous - gap));
          this.normal.copy(up);
          wall = true;
          parked = null;
          eventCover = false;
          break;
        }
        previous = gap;
      }
    }
    for (const other of this.players) {
      if (other === owner || !this.available(other) || other.dodging) continue;
      if (!melee && (team != null || !aim) && !this.canTagPlayer(owner, other, team)) continue;
      if (melee && (team != null || this.roundSide(other) != null)) continue;
      const p = other.person.position;
      const t = personHit(start, delta, p.x, p.y, p.z, other.person.rig.s, this.testNormal);
      if (t >= closest) continue;
      closest = t;
      target = other;
      this.normal.copy(this.testNormal);
    }
    for (const other of this.nearby) {
      if (other === owner || !other.placed || other.ragdoll || !other.rig.placed) continue;
      if (other.eventActor ? (melee || team == null || team === other.team || this.bots.get(other)?.outUntil) : team != null) continue;
      if (Math.abs(other.x - start.x) > Math.abs(delta.x) + 0.65 || Math.abs(other.z - start.z) > Math.abs(delta.z) + 0.65) continue;
      const p = bodyPoint(other, this.body);
      const t = personHit(start, delta, p.x, p.y, p.z, other.rig.s, this.testNormal);
      if (t >= closest) continue;
      closest = t;
      target = other;
      this.normal.copy(this.testNormal);
    }
    return wall || target ? { t: closest, person: target, parked: target ? null : parked, eventCover: !target && eventCover } : null;
  }

  roundSide(owner) {
    if (!this.round) return null;
    return owner.person ? this.round.playerTeam(owner) : owner.eventActor ? owner.team : null;
  }

  canTagPlayer(owner, target, team = this.roundSide(owner)) {
    const targetTeam = this.roundSide(target);
    if (team != null || targetTeam != null) {
      return team != null && targetTeam != null && team !== targetTeam && this.clock >= target.taggedUntil;
    }
    return target.joinedUntil > this.clock && this.clock >= target.taggedUntil
      && (!owner.person || owner.joinedUntil > this.clock);
  }

  updateBalls(dt) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.round?.paused) continue;
      const step = Math.min(dt, b.life);
      this.delta.copy(b.velocity).multiplyScalar(step);
      this.delta.y -= GRAVITY * step * step * 0.5;
      const hit = this.trace(b.at, this.delta, b.owner, false, false, b.team);
      if (hit) {
        const p = this.endpoint.copy(b.at).addScaledVector(this.delta, hit.t);
        this.addSplat(p, this.normal, b.color, b.size, hit);
        this.cue('painttag', p, hit.person ? 0.58 : 0.3);
        if (hit.person) this.tag(b.owner, hit.person);
        this.balls.splice(i, 1);
      } else {
        b.at.add(this.delta);
        b.velocity.y -= GRAVITY * step;
        b.life -= step;
        if (b.life <= 0) this.balls.splice(i, 1);
      }
    }
  }

  addSplat(at, normal, color, size, { person, parked, eventCover }) {
    if (this.splats.length === SPLATS) this.splats.shift();
    const point = at.clone().addScaledVector(normal, 0.018);
    const rotation = new THREE.Quaternion().setFromUnitVectors(front, normal);
    let generation;
    if (person) {
      const p = person.person ? person.person.position : bodyPoint(person, this.body);
      const yaw = person.person ? person.person.heading : person.rig.yaw;
      point.sub(p).applyAxisAngle(up, -yaw);
      rotation.premultiply(new THREE.Quaternion().setFromAxisAngle(up, -yaw));
      generation = person.paintballGeneration;
    } else if (parked) {
      point.sub(this.body.set(parked.x, parked.g + parked.y, parked.z)).applyAxisAngle(up, -parked.yaw);
      rotation.premultiply(this.rotation.setFromAxisAngle(up, -parked.yaw));
    }
    this.splats.push({ point, rotation, color, size, person, parked, eventCover, generation, until: this.clock + (person ? 11 : 35) });
  }

  tag(owner, target) {
    if (owner.person) {
      owner.feedback = 'Tag!';
      owner.feedbackUntil = this.clock + 0.28;
    }
    if (target.person) {
      target.tags++;
      if (target.tags === TAGS_OUT) {
        target.taggedUntil = this.clock + 4;
        target.tags = 0;
        this.cancelInput(target);
        if (this.roundSide(target) != null) this.round.taggedOut(target);
      }
      this.feedback(target, false);
      return;
    }
    if (!eligible(target)) return;
    const bot = this.bots.get(target);
    if (bot?.outUntil > this.clock) return;
    if (owner.person && !bot && target.carriesPaintball) this.enlist(target, null, owner);
    const tagged = this.bots.get(target);
    if (!tagged) {
      target.rig.combatStagger = 0.2;
      return;
    }
    tagged.tags++;
    target.rig.combatStagger = 0.16;
    if (tagged.tags >= TAGS_OUT) {
      tagged.outUntil = this.clock + 4;
      target.paintballPose = { out: true };
    }
  }

  enlist(p, team, opponent = null) {
    const bot = { team, opponent, tags: 0, outUntil: 0, until: this.clock + (team == null ? 13 : FIGHT_TIME),
      nextShot: this.clock + between(0.45, 1.2), generation: p.paintballGeneration };
    this.bots.set(p, bot);
    return bot;
  }

  startRound(round) {
    this.endRound();
    for (const p of this.bots.keys()) this.release(p);
    this.fight = null;
    this.round = round;
    for (const actor of round.actors) this.addRoundActor(actor);
  }

  addRoundActor(actor) {
    const bot = this.enlist(actor, actor.team);
    bot.until = Infinity;
    bot.nextShot = this.clock + actor.delay;
    return bot;
  }

  endRound() {
    if (!this.round) return;
    for (const actor of this.round.actors) this.release(actor);
    this.balls = this.balls.filter((ball) => ball.round !== this.round);
    this.splats = this.splats.filter((splat) => !splat.person?.eventActor && !splat.eventCover);
    this.round = null;
    this.nextFight = this.clock + 8;
  }

  setChaos(enabled) {
    if (enabled === this.chaos) return;
    this.nextFight = enabled ? Math.min(this.nextFight, this.clock + 1) : Math.max(this.nextFight, this.clock + 5);
    this.chaos = enabled;
  }

  updateFight() {
    if (this.round) return;
    const now = this.clock;
    this.areas = this.areas.filter((area) => area.until > now);
    const locs = this.players.filter((s) => s.enabled).map((s) => s.cm.getActiveEntity().position);
    if (this.fight) {
      const { at, until } = this.fight;
      const teams = new Set();
      for (const [p, bot] of this.bots) if (bot.team != null && !bot.outUntil && eligible(p)) teams.add(bot.team);
      if (now < until && teams.size === 2 && locs.some((p) => distSq(p, at) < 75 ** 2)) return;
      for (const [p, bot] of this.bots) {
        if (bot.team == null) continue;
        if (bot.outUntil > now) { bot.team = null; bot.until = bot.outUntil; }
        else this.release(p);
      }
      this.areas.push({ x: at.x, z: at.z, ended: now, until: now + (this.eventActive ? 55 : AREA_COOLDOWN) });
      this.fight = null;
      const delay = this.chaos ? between(3, 8) : this.eventActive ? between(10, 23) : between(24, 48);
      this.nextFight = now + delay;
    }
    if (now < this.nextFight) return;
    this.nextFight = now + (this.chaos ? 2 : 5);
    const candidates = this.nearby.filter((p) => eligible(p) && p.carriesPaintball && !p.returning && !p.conversation && !this.bots.has(p)
      && p.rig.placed && !this.sparring.has(p)
      && locs.some((at) => distSq(p, at) > 9 ** 2 && distSq(p, at) < 42 ** 2)
      && this.areas.every((at) => (this.chaos && now - at.ended >= 12) || distSq(p, at) > 60 ** 2));
    for (const a of candidates) {
      const b = candidates.find((p) => {
        const d = distSq(a, p);
        return d > 5 ** 2 && d < 21 ** 2 && this.clearBetween(a, p);
      });
      if (!b) continue;
      this.fight = { at: { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5 }, until: now + FIGHT_TIME };
      this.enlist(a, 0);
      this.enlist(b, 1);
      for (const [team, lead, against] of [[0, a, b], [1, b, a]]) {
        const extra = candidates.find((p) => !this.bots.has(p) && distSq(lead, p) < 12 ** 2
          && distSq(against, p) > 4 ** 2 && this.clearBetween(p, against));
        if (extra) this.enlist(extra, team);
      }
      break;
    }
  }

  clearBetween(a, b) {
    bodyPoint(a, this.origin).y += 1.2;
    bodyPoint(b, this.direction).y += 1.2;
    this.direction.sub(this.origin);
    const cm = this.players[0].cm;
    for (const c of cm.nearColliders((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(this.direction.x, this.direction.z) / 2 + 1)) {
      if (!c.gone && !c.knock?.down && !c.stadium && boxHit(c, this.origin, this.direction, 1, this.testNormal) < 1) return false;
    }
    return true;
  }

  release(p) {
    p.paintballPose = null;
    this.bots.delete(p);
  }

  updateBots() {
    if (this.round?.paused) return;
    for (const [p, bot] of this.bots) {
      const now = this.clock;
      if (!eligible(p) || p.paintballGeneration !== bot.generation || now >= bot.until
          || (!p.eventActor && bot.outUntil && now >= bot.outUntil) || !this.nearby.includes(p)) {
        this.release(p);
        continue;
      }
      if (bot.outUntil || p.pinned) continue;
      let target, best = FIGHT_RADIUS ** 2;
      for (const s of this.players) {
        if (!this.available(s) || !this.canTagPlayer(p, s)) continue;
        if (bot.opponent !== s && bot.team == null) continue;
        const d = distSq(p, s.person.position);
        if (d < best) { target = s; best = d; }
      }
      for (const [q, other] of this.bots) {
        if (bot.team == null || other.team == null || other.team === bot.team || other.outUntil || q.pinned || !eligible(q)) continue;
        const d = distSq(p, q);
        if (d < best) { target = q; best = d; }
      }
      if (!target) { p.paintballPose = null; continue; }
      const to = target.person ? this.target.copy(target.person.position) : bodyPoint(target, this.target);
      const from = bodyPoint(p, this.origin);
      const yaw = Math.atan2(to.x - from.x, to.z - from.z);
      const pitch = Math.atan2(from.y - to.y, Math.sqrt(best));
      const raised = now >= bot.nextShot - 0.36;
      p.paintballPose = { marker: true, yaw, pitch, raised };
      if (now < bot.nextShot || !p.rig.placed) continue;
      bot.nextShot = now + (p.eventActor ? between(1.25, 2.4) : between(0.72, 1.75));
      p.rig.handAt(1, from);
      from.y += 0.06;
      const color = bot.team ?? p.index % 2;
      const slot = SLOTS[1 + p.index % 3];
      to.x += between(-0.48, 0.48);
      to.y += 1.15 + between(-0.25, 0.32) + GRAVITY * best / (2 * slot.speed ** 2);
      to.z += between(-0.48, 0.48);
      this.direction.subVectors(to, from).normalize();
      this.launch(p, color, slot, from, this.direction);
    }
  }

  showMarker(i, rig, color, yaw, pitch, lowered, size = 1, finish = false) {
    const d = this.dummy;
    rig.handAt(1, d.position);
    d.rotation.set(lowered ? 0.55 : pitch, yaw, 0, 'YXZ');
    d.scale.setScalar(rig.s * size);
    this.putInstance(this.markers, i, color, finish ? championColor : null);
  }

  draw() {
    let count = 0;
    for (const s of this.players) {
      const p = s.person, pose = p.rig.combatPose;
      if (!this.available(s) || !pose?.marker || s.equipped === STOW) continue;
      this.showMarker(count++, p.rig, this.roundSide(s) ?? s.color, p.heading, pose.pitch, !pose.raised, s.equipped === 3 ? 1.17 : 1, this.finishUnlocked && s.championFinish);
    }
    for (const p of this.nearby) {
      if (count >= MARKERS) break;
      if (!eligible(p) || !p.paintballVisible || !p.rig.placed || !p.rig.combatPose?.marker) continue;
      if (!this.players.some((s) => s.enabled && distSq(p, s.cm.getActiveEntity().position) < 38 ** 2)) continue;
      this.showMarker(count++, p.rig, this.bots.get(p)?.team ?? p.index % 2, p.rig.yaw, p.paintballPose?.pitch ?? 0, !p.paintballPose?.raised);
    }
    this.finishInstances(this.markers, count);

    const d = this.dummy;
    d.quaternion.identity();
    for (const [i, b] of this.balls.entries()) {
      d.position.copy(b.at);
      d.scale.setScalar(b.size > 0.2 ? 0.074 : 0.048);
      this.putInstance(this.ballMesh, i, b.color);
    }
    this.finishInstances(this.ballMesh, this.balls.length);
    count = 0;
    this.splats = this.splats.filter((s) => s.until > this.clock && !s.parked?.gone && (!s.person || (s.person.person
      ? s.person.enabled && s.person.cm.activeMode === 'person' && !s.person.person.fallen
      : s.person.placed && !s.person.ragdoll && s.person.paintballGeneration === s.generation)));
    for (const s of this.splats) {
      d.position.copy(s.point);
      d.quaternion.copy(s.rotation);
      if (s.person) {
        const p = s.person.person;
        const yaw = p ? p.heading : s.person.rig.yaw;
        if (!p && !s.person.rig.placed) continue;
        d.position.applyAxisAngle(up, yaw).add(p ? p.position : bodyPoint(s.person, this.body));
        d.quaternion.premultiply(this.rotation.setFromAxisAngle(up, yaw));
      } else if (s.parked) {
        const { x, y, z, g, yaw } = s.parked;
        d.position.applyAxisAngle(up, yaw).add(this.body.set(x, g + y, z));
        d.quaternion.premultiply(this.rotation.setFromAxisAngle(up, yaw));
      }
      const size = s.size * Math.min(1, (s.until - this.clock) / 2);
      d.scale.setScalar(size);
      this.putInstance(this.splatMesh, count++, s.color);
    }
    this.finishInstances(this.splatMesh, count);
  }

  putInstance(mesh, index, color, tint = null) {
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
    mesh.setColorAt(index, tint ?? toColor[color]);
  }

  finishInstances(mesh, count) {
    mesh.count = count;
    if (count) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  reset() {
    this.endRound();
    this.fight = null;
    this.areas.length = this.balls.length = this.splats.length = 0;
    this.nextFight = this.clock + 12;
    for (const p of this.bots.keys()) this.release(p);
    for (const p of this.sparring.keys()) p.sparringPose = null;
    this.sparring.clear();
    for (const s of this.players) {
      this.cancelInput(s);
      this.equip(s, STOW);
      s.tags = s.taggedUntil = s.joinedUntil = s.feedbackUntil = s.cooldown = s.dodging = 0;
      s.strike = null;
      s.person.rig.combatPose = null;
      s.person.rig.combatStagger = 0;
      s.person.combatStep = null;
    }
  }

  dispose() {
    this.reset();
    this.input.abort();
    for (const s of this.players) s.hud.dispose();
    for (const mesh of [this.markers, this.ballMesh, this.splatMesh]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.group.removeFromParent();
  }
}
