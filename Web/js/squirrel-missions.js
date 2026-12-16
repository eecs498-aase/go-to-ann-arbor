import * as THREE from 'three/webgpu';
import { PersonRig } from './pedestrians.js';
import { load, save } from '../lamp-game.js';
import { feedSquirrel } from './player-squirrel.js';
import { frameTime } from './squirrel/motion.js';
import { HEISTS, carrying, startRound, stepHeist } from './squirrel/heists.js';
import { MissionView } from './squirrel/mission-view.js';

const SAVE_KEY = 'squirrelHeists';
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export class SquirrelMissions {
  constructor({ scene, cm, cameraSystem, notice }) {
    this.cm = cm; this.cameraSystem = cameraSystem; this.notice = notice;
    this.state = startRound(load(SAVE_KEY)?.completed);
    this.view = new MissionView(scene); this.group = this.view.group; this.panel = this.view.panel;
    this.student = { type: 'person', position: new THREE.Vector3(), heading: 0, speed: 0,
      rig: new PersonRig({ seed: 18.3, scale: 1.02, hair: 0.25, armSwing: 1.3 }) };
    this.ground = (_, x, z) => cm.getGroundHeight(x, z, 'person', this.student.position.y);
    this.previous = new THREE.Vector3(); this.wasActive = false;
    this.home = this.foodAt = this.ownerAt = null;
    this.view.ui.replay.addEventListener('click', () => this.reset());
  }
  get index() { return this.state.index; }
  get phase() { return this.state.phase; }
  get chaseTime() { return this.state.chaseTime; }
  get escapeTime() { return this.state.escapeTime; }
  get timer() { return this.state.timer; }
  clearSpot(x, z) {
    const position = new THREE.Vector3(x, this.cm.getGroundHeight(x, z, 'person'), z);
    const body = { type: 'person', position, speed: 0 };
    for (let i = 0; i < 3; i++) this.cm.resolveHorizontalCollision(position, 0.45, null, body);
    position.y = this.cm.getGroundHeight(position.x, position.z, 'person', position.y);
    return position;
  }
  chooseHome() {
    let tree = null, nearest = 65;
    for (const collider of this.cm.colliders) {
      const candidate = collider.knock;
      if (candidate?.kind !== 'tree' || candidate.down) continue;
      const d = Math.hypot(candidate.x - 851, candidate.z - 242);
      if (d < nearest) { tree = candidate; nearest = d; }
    }
    const dx = tree ? 851 - tree.x : 0, dz = tree ? 242 - tree.z : 0, len = Math.hypot(dx, dz) || 1;
    this.home = this.clearSpot(tree ? tree.x + dx / len * 3.2 : 843, tree ? tree.z + dz / len * 3.2 : 249);
    this.view.setHome(this.home, this.index);
  }
  setRound() {
    this.state = startRound(this.index);
    if (this.phase !== 'complete') {
      const h = HEISTS[this.index];
      this.foodAt = this.clearSpot(h.x, h.z);
      this.ownerAt = this.clearSpot(this.foodAt.x + 2.1, this.foodAt.z - 0.9);
      this.student.position.copy(this.ownerAt); this.student.speed = 0; this.student.rig.placed = false;
    }
    this.view.prepare(this.state, this.foodAt);
  }
  moveStudent(target, speed, dt) {
    const s = this.student, p = s.position, gap = distance(p, target);
    s.speed = gap > 0.4 ? speed : 0;
    if (!s.speed || !dt) return;
    const direct = Math.atan2(target.x - p.x, target.z - p.z);
    let heading = direct;
    for (const offset of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const yaw = direct + offset, x = p.x + Math.sin(yaw), z = p.z + Math.cos(yaw);
      const y = this.cm.getGroundHeight(x, z, 'person', p.y);
      if (!this.cm.solidAt(x, y + 0.3, z) && !this.cm.solidAt(x, y + 1.3, z)) { heading = yaw; break; }
    }
    s.heading = heading;
    const count = Math.ceil(dt * 60);
    for (let i = 0; i < count; i++) {
      const travel = Math.min(distance(p, target), speed * dt / count);
      p.x += Math.sin(heading) * travel; p.z += Math.cos(heading) * travel;
      this.cm.resolveHorizontalCollision(p, 0.3, null, s);
      p.y = this.cm.getGroundHeight(p.x, p.z, 'person', p.y);
    }
  }
  updatePursuit(squirrel, dt) {
    if (this.phase === 'escaped') this.moveStudent(this.ownerAt, 2.2, dt);
    else if (this.phase === 'chase' && this.chaseTime + dt > 1.2) {
      let target = squirrel.position;
      const climb = squirrel.climbing;
      if (climb?.kind === 'tree') {
        const dx = this.student.position.x - climb.tree.x, dz = this.student.position.z - climb.tree.z;
        const length = Math.hypot(dx, dz) || 1, radius = (climb.tree.trunk || 0.2) + 0.8;
        target = { x: climb.tree.x + dx / length * radius, z: climb.tree.z + dz / length * radius };
      }
      this.moveStudent(target, 4.4 + this.index * 0.15, dt);
    } else if (this.phase === 'retry' || this.phase === 'celebrate') this.moveStudent(this.ownerAt, this.phase === 'retry' ? 2.8 : 2, dt);
  }
  apply(event) {
    const h = HEISTS[event.index];
    switch (event.type) {
      case 'stolen':
        this.view.take(event.index, this.cm.entities.squirrel);
        this.notice(`${h.shout} Run to your stash!`, 3); break;
      case 'caught':
        this.view.putAway(event.index);
        this.notice('Busted. The student reclaimed their lunch. Try again.', 3); break;
      case 'escaped':
        this.notice('Lost them! The student has accepted their nutritional defeat. Bring your snack home.', 4); break;
      case 'banked':
        this.view.putAway(event.index); this.view.addTrophy(event.index);
        feedSquirrel(this.cm.entities.squirrel);
        save(SAVE_KEY, { completed: this.index });
        this.notice(`Nom. ${h.win}`, 3.5); break;
      case 'round': this.setRound(); break;
    }
  }
  update(dt, elapsed, paused = false) {
    const active = this.cm.activeMode === 'squirrel'; this.view.setVisible(active);
    if (!active) {
      if (this.wasActive) this.setRound();
      this.wasActive = false; return;
    }
    const squirrel = this.cm.entities.squirrel, p = squirrel.position;
    if (!this.wasActive) {
      this.chooseHome(); this.setRound(); this.previous.copy(p); this.wasActive = true;
    }
    dt = paused ? 0 : frameTime(dt);
    const teleported = carrying(this.state) && distance(this.previous, p) > 40;
    this.previous.copy(p);
    if (dt && !teleported) this.updatePursuit(squirrel, dt);
    const climb = squirrel.climbing;
    const observation = {
      teleported,
      atFood: this.foodAt && distance(p, this.foodAt) < 0.75 && Math.abs(p.y - this.foodAt.y) < 0.7,
      atStash: !climb && squirrel.grounded && distance(p, this.home) < 1.55 && Math.abs(p.y - this.home.y) < 1.2,
      nearStudent: distance(p, this.student.position) < 0.85 && Math.abs(p.y - this.student.position.y) < 1.1,
      safeInTree: climb?.kind === 'tree' && climb.height >= 2,
      studentHome: this.ownerAt && distance(this.student.position, this.ownerAt) < 0.5,
    };
    const result = stepHeist(this.state, observation, dt);
    this.state = result.state;
    for (const event of result.events) this.apply(event);
    this.view.render({ state: this.state, squirrel, student: this.student, home: this.home,
      foodAt: this.foodAt, camera: this.cameraSystem.camera, dt, elapsed, ground: this.ground });
  }
  reset() {
    this.state = startRound(); save(SAVE_KEY, { completed: 0 });
    this.view.stash.clear(); this.setRound();
  }
  dispose() { this.view.dispose(); }
}
