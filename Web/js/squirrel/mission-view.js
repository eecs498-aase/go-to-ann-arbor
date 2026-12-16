import * as THREE from 'three/webgpu';
import { PersonCrowd } from '../pedestrians.js';
import { HEISTS, carrying } from './heists.js';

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

export class MissionView {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'Squirrel heists'; this.group.visible = false;
    scene.add(this.group);
    this.foods = HEISTS.map(h => foodModel(h.food));
    this.homeRing = marker(0xffcb05, 1.5); this.foodRing = marker(0x71e8ff, 0.75);
    this.homeSign = sign('STASH', '#ffcb05'); this.foodSign = sign('FREE LUNCH*', '#91eaff');
    this.ownerSign = sign('HEY! MY LUNCH!', '#ffbe9b'); this.stash = new THREE.Group();
    this.group.add(...this.foods, this.homeRing, this.foodRing, this.homeSign, this.foodSign, this.ownerSign, this.stash);
    this.foods.forEach(f => { f.visible = false; });
    this.homeRing.renderOrder = this.foodRing.renderOrder = 999;
    this.crowd = new PersonCrowd(1, { farDistance: Infinity });
    this.group.add(...this.crowd.meshes);
    this.direction = new THREE.Vector3();
    this.panel = document.createElement('aside');
    this.panel.className = 'squirrel-mission panel'; this.panel.hidden = true;
    this.panel.setAttribute('aria-label', 'Squirrel missions');
    this.panel.innerHTML = '<div class="sq-eyebrow">DIAG CRIME WAVE <span class="sq-count"></span></div><h2></h2><p class="sq-objective" role="status" aria-live="polite"></p><div class="sq-target"><span class="sq-arrow" aria-hidden="true">↑</span><span class="sq-distance"></span></div><p class="sq-quote"></p><button type="button" class="sq-replay">Steal lunch again</button>';
    document.body.append(this.panel);
    this.ui = Object.fromEntries(['count', 'objective', 'arrow', 'distance', 'quote', 'replay'].map(k => [k, this.panel.querySelector(`.sq-${k}`)]));
    this.ui.title = this.panel.querySelector('h2');
  }
  setVisible(active) { this.group.visible = active; this.panel.hidden = !active; }
  setHome(home, completed) {
    this.homeRing.position.copy(home); this.homeRing.position.y += 0.15;
    this.homeSign.position.copy(home); this.homeSign.position.y += 1.1;
    this.stash.position.copy(home);
    this.stash.clear();
    for (let i = 0; i < completed; i++) this.addTrophy(i);
  }
  prepare(state, location) {
    for (const food of this.foods) {
      this.group.add(food); food.visible = false;
      food.rotation.set(0, 0, 0); food.scale.setScalar(1);
    }
    if (state.phase === 'complete') return;
    this.foodRing.position.copy(location); this.foodRing.position.y += 0.15;
    this.foodSign.position.copy(location); this.foodSign.position.y += 1;
    this.foods[state.index].visible = true;
  }
  take(index, squirrel) {
    const food = this.foods[index];
    squirrel.body.bones.find(b => b.name === 'head').add(food);
    food.position.set(0, -0.015, 0.16); food.rotation.set(-0.18, 0, 0); food.scale.setScalar(0.9);
  }
  putAway(index) { const food = this.foods[index]; this.group.add(food); food.visible = false; }
  addTrophy(index) {
    const trophy = this.foods[index].clone(true); trophy.visible = true; trophy.scale.setScalar(1);
    trophy.position.set((index - 1) * 0.42, 0.08, 0); trophy.rotation.set(0, index * 1.2, 0);
    this.stash.add(trophy);
  }
  render({ state, squirrel, student, home, foodAt, camera, dt, elapsed, ground }) {
    const { index, phase, escapeTime } = state, hasFood = carrying(state), done = phase === 'complete';
    const h = HEISTS[Math.min(index, HEISTS.length - 1)], p = squirrel.position;
    const distance = target => Math.hypot(target.x - p.x, target.z - p.z);
    const food = this.foods[index];
    if (phase === 'seek') {
      food.position.copy(foodAt); food.position.y += 0.24 + Math.sin(elapsed * 3) * 0.04; food.rotation.y = elapsed * 0.45;
      student.heading = Math.atan2(p.x - student.position.x, p.z - student.position.z);
    }
    this.foodRing.visible = this.foodSign.visible = phase === 'seek';
    this.ownerSign.visible = phase === 'chase';
    this.ownerSign.position.copy(student.position); this.ownerSign.position.y += 2.2;
    this.homeSign.visible = distance(home) > 3;
    for (const label of [this.homeSign, this.foodSign, this.ownerSign]) {
      const width = Math.min(2.8, Math.max(0.35, label.position.distanceTo(camera.position) * 0.19));
      label.scale.set(width, width * 0.25, 1);
    }
    this.homeRing.material.opacity = phase === 'chase' ? 0.7 + Math.sin(elapsed * 5) * 0.2 : 0.55;
    this.crowd.begin();
    if (!done) {
      student.rig.update(dt, student.position.x, student.position.z, student.heading, ground, student);
      this.crowd.add(student.rig, 0);
    }
    this.crowd.end();
    const climb = squirrel.climbing;
    const escape = climb?.kind === 'person' ? 'Clinging to a student! Space to leap off before they shake you loose.'
      : climb ? climb.height >= 2 ? `Hang on! Lose the student in ${Math.max(0, Math.ceil(2.5 - escapeTime))}s.`
        : 'Climb at least 2 m to get out of reach.' : 'Escape! Sprint to your stash, or climb a tree.';
    const objective = done ? 'Three lunches. Zero remorse.' : phase === 'escaped' ? 'Lost them! Jump down or climb down, then return to your gold stash.'
      : hasFood ? escape : phase === 'retry' ? 'Caught! Let the student return, then try again.'
        : phase === 'celebrate' ? 'Lunch break! Your belly is getting rounder. Next heist coming up…' : `Run into the floating ${h.food} to steal it.`;
    const ui = this.ui;
    ui.count.textContent = `${index} / ${HEISTS.length} stashed · ${squirrel.meals} snacks eaten`;
    ui.title.textContent = done ? 'Campus menace certified.' : phase === 'celebrate' ? 'Lunch secured.' : h.title;
    const displayed = hasFood && squirrel.gliding ? 'Gliding! Steer toward your gold stash. Backward brakes and descends.' : objective;
    if (ui.objective.textContent !== displayed) ui.objective.textContent = displayed;
    ui.quote.textContent = phase === 'escaped' ? '“Fine. Keep it. I have a lecture.”' : hasFood ? `“${h.shout}”` : phase === 'seek' ? '*The student disagrees about the “free” part.' : '';
    ui.replay.hidden = !done; this.panel.dataset.phase = phase;
    ui.arrow.parentElement.hidden = !hasFood && phase !== 'seek';
    if (hasFood || phase === 'seek') {
      const target = hasFood ? home : foodAt;
      camera.getWorldDirection(this.direction);
      const angle = Math.atan2(this.direction.x, this.direction.z) - Math.atan2(target.x - p.x, target.z - p.z);
      ui.arrow.style.transform = `rotate(${angle}rad)`;
      ui.distance.textContent = `${hasFood ? 'Stash' : 'Snack'} ${Math.round(distance(target))} m${hasFood ? ` · student ${Math.round(distance(student.position))} m away` : ''}`;
    }
  }
  dispose() {
    this.panel.remove();
    // Reparent carried food before traversing; shared trophy resources are disposed once.
    this.group.add(...this.foods);
    const geometries = new Set(), materials = new Set(), textures = new Set();
    this.group.traverse(o => {
      if (o.geometry) geometries.add(o.geometry);
      for (const material of o.material ? Array.isArray(o.material) ? o.material : [o.material] : []) {
        materials.add(material); if (material.map) textures.add(material.map);
      }
    });
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose());
    this.group.removeFromParent();
  }
}
