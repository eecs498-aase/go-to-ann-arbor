import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { load, save } from '../lamp-game.js';
import { feedSquirrel } from './player-squirrel.js';

const HEISTS = [
  { title: 'Grand Theft Pizza', food: 'pizza', x: 849, z: 225, shout: 'THAT WAS FOURTEEN DOLLARS.', win: 'One small bite for squirrel. One entire lunch for squirrel.' },
  { title: 'Fries Before Guys', food: 'fries', x: 829, z: 240, shout: 'YOU CAN HAVE ONE. NOT THE WHOLE THING.', win: 'You said you only wanted one fry.' },
  { title: 'The Everything Bagel', food: 'bagel', x: 869, z: 227, shout: 'I HAVE AN EXAM. I NEED THOSE CARBS.', win: 'Everything bagel. Nothing left for the student.' }
];
const KEY = 'squirrelHeists';
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function foodModel(kind) {
  const group = new THREE.Group();
  const mat = (color) => new THREE.MeshStandardNodeMaterial({ color, roughness: 0.85 });
  const add = (geo, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh); return mesh;
  };
  if (kind === 'pizza') {
    const shape = new THREE.Shape().moveTo(0, 0.27).lineTo(-0.22, -0.17).lineTo(0.22, -0.17).closePath();
    const slice = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false });
    slice.rotateX(Math.PI / 2);
    add(slice, mat(0xffcd4e), 0, 0.035);
    const crust = add(new THREE.CylinderGeometry(0.035, 0.035, 0.46, 10), mat(0xb66b2d), 0, 0.035, -0.17);
    crust.rotation.z = Math.PI / 2;
    const pepperoni = mat(0xac3425);
    for (const [x, z] of [[0, 0.12], [-0.08, -0.07], [0.09, -0.08]]) add(new THREE.CylinderGeometry(0.042, 0.042, 0.008, 10), pepperoni, x, 0.043, z);
  } else if (kind === 'fries') {
    add(new THREE.BoxGeometry(0.2, 0.17, 0.12), mat(0xd83e32), 0, 0.085);
    const potato = mat(0xffd05a);
    for (let i = 0; i < 9; i++) {
      const fry = add(new THREE.BoxGeometry(0.027, 0.18 + (i % 3) * 0.025, 0.027), potato, (i % 3 - 1) * 0.055, 0.21, (Math.floor(i / 3) - 1) * 0.035);
      fry.rotation.z = (i % 3 - 1) * 0.16;
    }
  } else {
    const bagel = add(new THREE.TorusGeometry(0.14, 0.055, 10, 24), mat(0xc58b44), 0, 0.06);
    bagel.rotation.x = Math.PI / 2;
    const sesame = mat(0xf2dca5), seed = new THREE.SphereGeometry(0.009, 4, 3);
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4, r = 0.12 + (i % 3) * 0.02;
      add(seed, sesame, Math.sin(a) * r, 0.112, Math.cos(a) * r);
    }
  }
  return group;
}

function marker(color, radius) {
  const geometry = new THREE.RingGeometry(radius * 0.85, radius, 40);
  geometry.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geometry, new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
}

function sign(words, color) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#182228'; ctx.beginPath(); ctx.roundRect(3, 3, 506, 122, 24); ctx.fill();
  ctx.fillStyle = color; ctx.font = 'bold 46px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(words, 256, 65);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteNodeMaterial({ map, transparent: true, depthWrite: false, depthTest: false }));
  sprite.scale.set(2.8, 0.7, 1); sprite.renderOrder = 1000; return sprite;
}

export class SquirrelMissions {
  constructor({ scene, cm, cameraSystem, notice }) {
    this.cm = cm; this.cameraSystem = cameraSystem; this.notice = notice;
    this.group = new THREE.Group(); this.group.name = 'Squirrel heists'; this.group.visible = false; scene.add(this.group);
    this.foods = HEISTS.map((h) => foodModel(h.food));
    this.foods.forEach((f) => { f.visible = false; this.group.add(f); });
    this.homeRing = marker(0xffcb05, 1.5); this.foodRing = marker(0x71e8ff, 0.75);
    this.homeSign = sign('STASH', '#ffcb05'); this.foodSign = sign('FREE LUNCH*', '#91eaff');
    this.ownerSign = sign('HEY! MY LUNCH!', '#ffbe9b');
    this.stash = new THREE.Group();
    this.group.add(this.homeRing, this.foodRing, this.homeSign, this.foodSign, this.ownerSign, this.stash);
    this.homeRing.renderOrder = this.foodRing.renderOrder = 999;
    this.crowd = new PersonCrowd(1, { farDistance: Infinity });
    this.crowd.meshes.forEach((m) => this.group.add(m));
    this.student = { type: 'person', position: new THREE.Vector3(), heading: 0, speed: 0, rig: new PersonRig({ seed: 18.3, scale: 1.02, hair: 0.25, armSwing: 1.3 }) };
    this.ground = (_, x, z) => cm.getGroundHeight(x, z, 'person', this.student.position.y);
    const saved = load(KEY);
    this.index = Number.isInteger(saved?.completed) ? Math.max(0, Math.min(HEISTS.length, saved.completed)) : 0;
    this.phase = 'seek'; this.timer = this.chaseTime = 0; this.wasActive = false;
    this.home = null; this.foodAt = null; this.previous = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.panel = document.createElement('aside'); this.panel.className = 'squirrel-mission panel'; this.panel.hidden = true;
    this.panel.setAttribute('aria-label', 'Squirrel missions');
    this.panel.innerHTML = '<div class="sq-eyebrow">DIAG CRIME WAVE <span class="sq-count"></span></div><h2></h2><p class="sq-objective" role="status" aria-live="polite"></p><div class="sq-target"><span class="sq-arrow" aria-hidden="true">↑</span><span class="sq-distance"></span></div><p class="sq-quote"></p><button type="button" class="sq-replay">Steal lunch again</button>';
    document.body.appendChild(this.panel);
    this.ui = Object.fromEntries(['count', 'objective', 'arrow', 'distance', 'quote', 'replay'].map((k) => [k, this.panel.querySelector(`.sq-${k}`)]));
    this.ui.title = this.panel.querySelector('h2');
    this.ui.replay.addEventListener('click', () => this.reset());
  }

  clearSpot(x, z) {
    // Resolve the same solid geometry as walking, including benches and tree trunks.
    const position = new THREE.Vector3(x, this.cm.getGroundHeight(x, z, 'person'), z);
    const body = { type: 'person', position, speed: 0 };
    for (let i = 0; i < 3; i++) this.cm.resolveHorizontalCollision(position, 0.45, null, body);
    position.y = this.cm.getGroundHeight(position.x, position.z, 'person', position.y);
    return position;
  }

  chooseHome() {
    let best = null, near = 65;
    for (const c of this.cm.colliders) {
      const tree = c.knock;
      if (tree?.kind !== 'tree' || tree.down) continue;
      const d = Math.hypot(tree.x - 851, tree.z - 242);
      if (d < near) { best = tree; near = d; }
    }
    // Put the stash on the approach side of the tree, clear of its trunk and foliage.
    const dx = best ? 851 - best.x : 0, dz = best ? 242 - best.z : 0;
    const len = Math.hypot(dx, dz) || 1;
    this.home = this.clearSpot(best ? best.x + dx / len * 3.2 : 843, best ? best.z + dz / len * 3.2 : 249);
    this.homeRing.position.copy(this.home); this.homeRing.position.y += 0.15;
    this.homeSign.position.copy(this.home); this.homeSign.position.y += 1.1;
    this.stash.position.copy(this.home);
  }

  setRound() {
    this.foods.forEach((f) => { this.group.add(f); f.visible = false; f.rotation.set(0, 0, 0); f.scale.setScalar(1); });
    this.chaseTime = this.timer = this.escapeTime = 0;
    if (this.index >= HEISTS.length) { this.phase = 'complete'; return; }
    this.phase = 'seek';
    const h = HEISTS[this.index]; this.foodAt = this.clearSpot(h.x, h.z);
    this.ownerAt = this.clearSpot(this.foodAt.x + 2.1, this.foodAt.z - 0.9);
    this.student.position.copy(this.ownerAt); this.student.rig.placed = false;
    this.foodRing.position.copy(this.foodAt); this.foodRing.position.y += 0.15;
    this.foodSign.position.copy(this.foodAt); this.foodSign.position.y += 1.0;
    this.foods[this.index].visible = true;
  }

  steal() {
    this.phase = 'chase'; this.chaseTime = this.escapeTime = 0;
    const food = this.foods[this.index], squirrel = this.cm.entities.squirrel;
    squirrel.body.bones.find((b) => b.name === 'head').add(food);
    food.position.set(0, -0.015, 0.16); food.rotation.set(-0.18, 0, 0); food.scale.setScalar(0.9);
    this.notice(`${HEISTS[this.index].shout} Run to your stash!`, 3);
  }

  caught() {
    const food = this.foods[this.index]; this.group.add(food); food.visible = false;
    this.phase = 'retry'; this.timer = 1.5;
    this.notice('Busted. The student reclaimed their lunch. Try again.', 3);
  }

  bank() {
    const food = this.foods[this.index]; this.group.add(food); food.visible = false;
    const trophy = food.clone(true); trophy.visible = true; trophy.scale.setScalar(1);
    trophy.position.set((this.index - 1) * 0.42, 0.08, 0); trophy.rotation.set(0, this.index * 1.2, 0);
    this.stash.add(trophy);
    feedSquirrel(this.cm.entities.squirrel);
    this.notice(`Nom. ${HEISTS[this.index].win}`, 3.5);
    this.index++; save(KEY, { completed: this.index });
    this.phase = 'celebrate'; this.timer = 3.5;
  }

  moveStudent(target, speed, dt) {
    const s = this.student, p = s.position, d = distance(p, target);
    s.speed = d > 0.4 ? speed : 0;
    if (!s.speed || !(dt > 0)) return;
    const heading = Math.atan2(target.x - p.x, target.z - p.z);
    // Look a little ahead and choose a clear side round walls, rather than walking through them.
    let best = heading;
    for (const offset of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const a = heading + offset, x = p.x + Math.sin(a), z = p.z + Math.cos(a);
      const y = this.cm.getGroundHeight(x, z, 'person', p.y);
      if (!this.cm.solidAt(x, y + 0.3, z) && !this.cm.solidAt(x, y + 1.3, z)) { best = a; break; }
    }
    s.heading = best;
    const steps = Math.ceil(dt / (1 / 60));
    for (let i = 0; i < steps; i++) {
      const step = Math.min(d, s.speed * dt / steps);
      p.x += Math.sin(best) * step; p.z += Math.cos(best) * step;
      this.cm.resolveHorizontalCollision(p, 0.3, null, s);
      p.y = this.cm.getGroundHeight(p.x, p.z, 'person', p.y);
    }
  }

  update(dt, elapsed, paused = false) {
    const active = this.cm.activeMode === 'squirrel';
    this.group.visible = active; this.panel.hidden = !active;
    if (!active) {
      if (this.wasActive) this.setRound(); // changing modes drops the snack; no vehicle-assisted escapes
      this.wasActive = false; return;
    }
    const squirrel = this.cm.entities.squirrel, p = squirrel.position;
    if (!this.wasActive) {
      this.chooseHome(); this.setRound();
      // Rebuild earned snacks when returning to squirrel mode or loading a saved game.
      this.stash.clear();
      for (let i = 0; i < this.index; i++) {
        const trophy = this.foods[i].clone(true); trophy.visible = true; trophy.scale.setScalar(1);
        trophy.position.set((i - 1) * 0.42, 0.08, 0); trophy.rotation.set(0, i * 1.2, 0); this.stash.add(trophy);
      }
      this.previous.copy(p); this.wasActive = true;
    }
    dt = paused ? 0 : Math.min(Math.max(0, dt), 0.1);
    if (['chase', 'escaped'].includes(this.phase) && distance(this.previous, p) > 40) this.caught();
    this.previous.copy(p);
    if (this.phase === 'seek' && dt > 0 && distance(p, this.foodAt) < 0.75 && Math.abs(p.y - this.foodAt.y) < 0.7) this.steal();
    if (this.phase === 'chase' || this.phase === 'escaped') {
      this.chaseTime += dt;
      const climb = squirrel.climbing;
      const safe = climb?.kind === 'tree' && climb.height >= 2;
      this.escapeTime = safe ? (this.escapeTime || 0) + dt : 0;
      if (this.phase === 'chase' && this.escapeTime >= 2.5) {
        this.phase = 'escaped';
        this.notice('Lost them! The student has accepted their nutritional defeat. Bring your snack home.', 4);
      }
      if (this.phase === 'escaped') this.moveStudent(this.ownerAt, 2.2, dt);
      else if (this.chaseTime > 1.2) {
        let target = p;
        if (climb?.kind === 'tree') {
          // The owner waits at the foot of the tree rather than trying to walk into its trunk.
          const dx = this.student.position.x - climb.tree.x, dz = this.student.position.z - climb.tree.z;
          const len = Math.hypot(dx, dz) || 1, radius = (climb.tree.trunk || 0.2) + 0.8;
          target = { x: climb.tree.x + dx / len * radius, z: climb.tree.z + dz / len * radius };
        }
        this.moveStudent(target, 4.4 + this.index * 0.15, dt);
      }
      const gap = distance(this.student.position, p);
      if (dt > 0 && !climb && squirrel.grounded && distance(p, this.home) < 1.55 && Math.abs(p.y - this.home.y) < 1.2) this.bank();
      else if (this.phase === 'chase' && dt > 0 && this.chaseTime > 1.6 && gap < 0.85 && Math.abs(p.y - this.student.position.y) < 1.1) this.caught();
    } else if (this.phase === 'retry') {
      this.timer -= dt; this.moveStudent(this.ownerAt, 2.8, dt);
      if (this.timer <= 0 && distance(this.student.position, this.ownerAt) < 0.5) this.setRound();
    } else if (this.phase === 'celebrate') {
      this.timer -= dt; this.moveStudent(this.ownerAt, 2, dt);
      if (this.timer <= 0) this.setRound();
    }
    const food = this.foods[this.index];
    if (this.phase === 'seek' && food) {
      food.position.copy(this.foodAt); food.position.y += 0.24 + Math.sin(elapsed * 3) * 0.04; food.rotation.y = elapsed * 0.45;
      this.student.heading = Math.atan2(p.x - this.student.position.x, p.z - this.student.position.z);
    }
    this.foodRing.visible = this.foodSign.visible = this.phase === 'seek';
    this.ownerSign.visible = this.phase === 'chase';
    this.ownerSign.position.copy(this.student.position); this.ownerSign.position.y += 2.2;
    // Keep nearby signs readable without letting them fill the close squirrel camera.
    this.homeSign.visible = distance(p, this.home) > 3;
    for (const label of [this.homeSign, this.foodSign, this.ownerSign]) {
      const width = Math.min(2.8, Math.max(0.35, label.position.distanceTo(this.cameraSystem.camera.position) * 0.19));
      label.scale.set(width, width * 0.25, 1);
    }
    this.homeRing.material.opacity = this.phase === 'chase' ? 0.7 + Math.sin(elapsed * 5) * 0.2 : 0.55;
    this.crowd.begin();
    if (this.phase !== 'complete') {
      const s = this.student;
      s.rig.update(dt, s.position.x, s.position.z, s.heading, this.ground, s);
      this.crowd.add(s.rig, 0);
    }
    this.crowd.end();
    this.drawHud();
  }

  drawHud() {
    const ui = this.ui, h = HEISTS[Math.min(this.index, HEISTS.length - 1)];
    const carrying = ['chase', 'escaped'].includes(this.phase), done = this.phase === 'complete';
    const climbing = this.cm.entities.squirrel.climbing;
    const escape = climbing?.kind === 'person' ? 'Clinging to a student! Space to leap off before they shake you loose.' : climbing ? (climbing.height >= 2 ? `Hang on! Lose the student in ${Math.max(0, Math.ceil(2.5 - (this.escapeTime || 0)))}s.` : 'Climb at least 2 m to get out of reach.') : 'Escape! Sprint to your stash, or climb a tree.';
    ui.count.textContent = `${this.index} / ${HEISTS.length} stashed · ${this.cm.entities.squirrel.meals || 0} snacks eaten`;
    ui.title.textContent = done ? 'Campus menace certified.' : this.phase === 'celebrate' ? 'Lunch secured.' : h.title;
    let objective = done ? 'Three lunches. Zero remorse.' : this.phase === 'escaped' ? 'Lost them! Jump down or climb down, then return to your gold stash.' : carrying ? escape : this.phase === 'retry' ? 'Caught! Let the student return, then try again.' : this.phase === 'celebrate' ? 'Lunch break! Your belly is getting rounder. Next heist coming up…' : `Run into the floating ${h.food} to steal it.`;
    if (carrying && this.cm.entities.squirrel.gliding) objective = 'Gliding! Steer toward your gold stash. Backward brakes and descends.';
    if (ui.objective.textContent !== objective) ui.objective.textContent = objective;
    ui.quote.textContent = this.phase === 'escaped' ? '“Fine. Keep it. I have a lecture.”' : carrying ? `“${h.shout}”` : this.phase === 'seek' ? '*The student disagrees about the “free” part.' : '';
    ui.replay.hidden = !done;
    this.panel.dataset.phase = this.phase;
    ui.arrow.parentElement.hidden = !['seek', 'chase', 'escaped'].includes(this.phase);
    if (['seek', 'chase', 'escaped'].includes(this.phase)) {
      const target = carrying ? this.home : this.foodAt, p = this.cm.entities.squirrel.position;
      const gap = Math.round(distance(p, target));
      this.cameraSystem.camera.getWorldDirection(this.direction);
      const angle = Math.atan2(this.direction.x, this.direction.z) - Math.atan2(target.x - p.x, target.z - p.z);
      ui.arrow.style.transform = `rotate(${angle}rad)`;
      const pursuer = carrying ? ` · student ${Math.round(distance(this.student.position, p))} m away` : '';
      ui.distance.textContent = `${carrying ? 'Stash' : 'Snack'} ${gap} m${pursuer}`;
    }
  }

  reset() {
    this.index = 0; save(KEY, { completed: 0 }); this.stash.clear(); this.setRound();
  }

  dispose() {
    this.panel.remove();
    // Food can be attached to the head bone while a run is disposed.
    this.foods.forEach((f) => this.group.add(f));
    const geometries = new Set(), materials = new Set(), textures = new Set();
    this.group.traverse((o) => { if (o.geometry) geometries.add(o.geometry); if (o.material) { materials.add(o.material); if (o.material.map) textures.add(o.material.map); } });
    geometries.forEach((g) => g.dispose()); materials.forEach((m) => m.dispose()); textures.forEach((t) => t.dispose());
    this.group.removeFromParent();
  }
}
