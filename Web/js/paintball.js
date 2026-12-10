import * as THREE from 'three/webgpu';
import { polygonContains } from './building-collision.js';

const RANGE = 48;
const MAGAZINE = 6;
const RELOAD_TIME = 0.75;
const FIRE_COOLDOWN = 0.17;
const AIM_DRAG_THRESHOLD = 5;
const OCCLUSION_MARGIN = 0.08;
const COLORS = [0xeafa56, 0xff67a7, 0x6cf8ef, 0xff9d4d];
const MARK_LIMIT = 60;
const MARK_LIFE = 24;
const FRONT = new THREE.Vector3(0, 0, 1);
const CENTER = new THREE.Vector2();
const point = new THREE.Vector3();
const localRay = new THREE.Ray();
const bounds = new THREE.Box3();

function boxHit(ray, collider, bottom, top) {
  const { obb, minX, maxX, minZ, maxZ } = collider;
  const testRay = obb ? localRay : ray;
  if (obb) {
    const { cx, cz, hx, hz, cs, sn } = obb;
    const { x, y, z } = ray.origin;
    const d = ray.direction;
    localRay.origin.set((x - cx) * cs - (z - cz) * sn, y, (x - cx) * sn + (z - cz) * cs);
    localRay.direction.set(d.x * cs - d.z * sn, d.y, d.x * sn + d.z * cs);
    bounds.min.set(-hx, bottom, -hz);
    bounds.max.set(hx, top, hz);
  } else {
    bounds.min.set(minX, bottom, minZ);
    bounds.max.set(maxX, top, maxZ);
  }
  if (!testRay.intersectBox(bounds, point)) return null;
  const distance = point.distanceTo(testRay.origin);
  const normal = new THREE.Vector3();
  for (const axis of ['x', 'y', 'z']) {
    if (Math.abs(point[axis] - bounds.min[axis]) < 0.001) normal[axis] = -1;
    else if (Math.abs(point[axis] - bounds.max[axis]) < 0.001) normal[axis] = 1;
  }
  if (obb) {
    const { x, z } = normal;
    normal.x = x * obb.cs + z * obb.sn;
    normal.z = -x * obb.sn + z * obb.cs;
  }
  return { distance, normal: normal.normalize() };
}

function polygonHit(ray, polygon, bottom, top, limit) {
  const o = ray.origin;
  const d = ray.direction;
  let hit = null;
  for (const ring of [polygon.outer, ...polygon.holes]) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const divisor = d.x * dz - d.z * dx;
      if (Math.abs(divisor) < 1e-7) continue;
      const x = a.x - o.x, z = a.z - o.z;
      const distance = (x * dz - z * dx) / divisor;
      const along = (x * d.z - z * d.x) / divisor;
      const y = o.y + distance * d.y;
      if (distance <= 0.03 || distance >= limit || along < 0 || along > 1 || y < bottom || y > top) continue;
      limit = distance;
      hit = { distance, normal: new THREE.Vector3(dz, 0, -dx).normalize() };
    }
  }
  if (d.y < -1e-7) {
    const distance = (top - o.y) / d.y;
    if (distance > 0.03 && distance < limit && polygonContains(polygon, o.x + d.x * distance, o.z + d.z * distance)) {
      hit = { distance, normal: new THREE.Vector3(0, 1, 0) };
    }
  }
  return hit;
}

// Scenery uses the city's solid footprints rather than walking or vehicle meshes.
export function findPaintImpact(ray, maxDistance, nearby, ground) {
  if (maxDistance <= 0.03) return null;
  const midpoint = ray.at(maxDistance / 2, new THREE.Vector3());
  let hit = null;
  for (const collider of nearby(midpoint.x, midpoint.z, maxDistance / 2)) {
    if (collider.disabled || !Number.isFinite(collider.maxY)) continue;
    const { minX, minZ, maxX, maxZ } = collider;
    const bottom = collider.minY ?? ground((minX + maxX) / 2, (minZ + maxZ) / 2, ray.origin.y) - 0.3;
    const top = collider.maxY;
    const limit = hit?.distance ?? maxDistance;
    // Cheap broad-phase rejection before walking a detailed building outline.
    bounds.min.set(minX, bottom, minZ);
    bounds.max.set(maxX, top, maxZ);
    if (!ray.intersectsBox(bounds)) continue;
    const candidate = collider.polygon
      ? polygonHit(ray, collider.polygon, bottom, top, limit)
      : boxHit(ray, collider, bottom, top);
    if (candidate && candidate.distance > 0.03 && candidate.distance < limit && candidate.normal.lengthSq()) hit = candidate;
  }

  const heightAt = (t) => {
    ray.at(t, point);
    return point.y - ground(point.x, point.z, point.y);
  };
  const limit = hit?.distance ?? maxDistance;
  let previous = 0;
  const step = 0.35;
  for (let distance = Math.min(step, limit); previous < limit; distance = Math.min(distance + step, limit)) {
    if (heightAt(distance) <= 0) {
      let a = previous, b = distance;
      for (let i = 0; i < 9; i++) {
        const middle = (a + b) / 2;
        if (heightAt(middle) > 0) a = middle;
        else b = middle;
      }
      ray.at(b, point);
      const { x, y, z } = point;
      const dx = ground(x - 0.2, z, y) - ground(x + 0.2, z, y);
      const dz = ground(x, z - 0.2, y) - ground(x, z + 0.2, y);
      hit = { distance: b, normal: new THREE.Vector3(dx, 0.4, dz).normalize(), ground: true };
      break;
    }
    previous = distance;
  }
  if (!hit) return null;
  if (hit.normal.dot(ray.direction) > 0) hit.normal.negate();
  hit.position = ray.at(hit.distance, new THREE.Vector3());
  return hit;
}

export function aimPaintShot(sight, origin, nearby, ground) {
  const aimedImpact = findPaintImpact(sight, RANGE, nearby, ground);
  const target = aimedImpact?.position ?? sight.at(RANGE, new THREE.Vector3());
  const launchDirection = target.clone().sub(origin);
  const distance = launchDirection.length();
  const path = new THREE.Ray(origin, launchDirection.normalize());

  // The launch path can be blocked before the crosshair's target. Keep the sight hit
  // when both rays find the same surface, including shallow angles along the road.
  const blocker = findPaintImpact(path, Math.min(RANGE, distance - OCCLUSION_MARGIN), nearby, ground);
  const impact = blocker ?? aimedImpact;
  return { impact, end: impact?.position ?? target };
}

function makeSplat() {
  const shapes = [new THREE.Shape()];
  for (let i = 0; i < 30; i++) {
    const angle = i * Math.PI / 15;
    const r = 0.17 + 0.14 * Math.abs(Math.sin(i * 5.71));
    const x = r * Math.cos(angle), y = r * Math.sin(angle);
    if (i === 0) shapes[0].moveTo(x, y);
    else shapes[0].lineTo(x, y);
  }
  shapes[0].closePath();
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4;
    const distance = 0.32 + 0.022 * i;
    const drop = new THREE.Shape();
    drop.absellipse(distance * Math.cos(angle), distance * Math.sin(angle), 0.025, 0.014, 0, Math.PI * 2, false, angle);
    shapes.push(drop);
  }
  return new THREE.ShapeGeometry(shapes, 5);
}

export class Paintball {
  constructor({ scene, controller, cameraSystem, canvas, selectCamera, notice, blocked, playingActivity, ground, loadSurfaces, onWalkChange }) {
    Object.assign(this, { controller, cameraSystem, canvas, selectCamera, notice, blocked, playingActivity, ground, loadSurfaces, onWalkChange });
    this.group = new THREE.Group();
    this.aim = new THREE.Raycaster();
    this.group.name = 'Paintball effects';
    scene.add(this.group);
    this.paint = makeSplat();
    this.ball = new THREE.SphereGeometry(0.065, 8, 6);
    this.palette = COLORS.map((color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false }));
    this.launcher = document.getElementById('btn-paintball');
    this.hud = document.getElementById('paintball-hud');
    this.reticle = document.getElementById('paintball-reticle');
    this.marker = document.getElementById('paintball-marker');
    this.ammoText = this.hud.querySelector('[data-ammo]');
    this.magazine = this.hud.querySelector('.paintball-magazine');
    this.status = this.hud.querySelector('[role="status"]');
    this.reloadButton = this.hud.querySelector('button');
    this.ammo = MAGAZINE;
    this.equipped = false;
    this.reloading = 0;
    this.cooldown = 0;
    this.flash = 0;
    this.shots = [];
    this.marks = [];
    this.nextColor = 0;
    this.nearby = (x, z, r) => controller.nearColliders(x, z, r);
    this.input = new AbortController();
    const options = { signal: this.input.signal };

    this.launcher.addEventListener('click', () => this.toggle(), options);
    this.reloadButton.addEventListener('click', () => this.reload(), options);
    window.addEventListener('resize', () => this.placeReticle(), options);
    if (typeof ResizeObserver !== 'undefined') {
      this.canvasResize = new ResizeObserver(() => this.placeReticle());
      this.canvasResize.observe(canvas);
    }

    let press = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) {
        press = null;
        return;
      }
      if (this.equipped && e.button === 0) press = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
    }, options);
    canvas.addEventListener('pointermove', (e) => {
      if (press?.id !== e.pointerId || press.dragged) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > AIM_DRAG_THRESHOLD) {
        press.dragged = true;
      } else {
        // Camera movement starts at the same threshold as the firing gesture.
        e.stopImmediatePropagation();
      }
    }, { ...options, capture: true });
    canvas.addEventListener('pointerup', (e) => {
      if (press?.id !== e.pointerId) return;
      if (!press.dragged && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= AIM_DRAG_THRESHOLD) this.fire();
      press = null;
    }, { ...options, capture: true });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, (e) => { if (press?.id === e.pointerId) press = null; }, options);
    }
  }

  canEquip() {
    const person = this.controller.entities.person;
    return this.controller.activeMode === 'person' && !person.onBus && !person.chute
      && !person.fallen && !person.swimming && !person.launched && !person.swing && !person.sitting && !this.cameraSystem.flyover
      && !this.playingActivity() && !this.blocked();
  }

  toggle() {
    if (this.equipped) {
      this.stow();
      return;
    }
    if (!this.canEquip()) {
      this.notice('Equip paintball while walking in the city.', 2.5);
      return;
    }
    this.previousCamera = this.cameraSystem.activePresetId;
    this.previousPitch = this.cameraSystem.orbitPitchOffset;
    this.cameraSystem.orbitPitchOffset = Math.atan2(18 * Math.sin(this.previousPitch) - 1.5, 40);
    this.selectCamera('pov', true);
    this.equipped = this.cameraSystem.steadyOrbit = true;
    this.controller.setAimWalking(true);
    this.onWalkChange();
    this.placeReticle();
    this.prefetchSurfaces();
    this.refresh();
    this.status.textContent = 'Paintball equipped. Move with WASD, drag to aim and click or press J to fire.';
  }

  stow() {
    if (!this.equipped) return;
    if (this.cameraSystem.activePresetId === 'pov') {
      this.cameraSystem.orbitPitchOffset = this.previousPitch;
      this.selectCamera(this.previousCamera, true);
    } else {
      this.cameraSystem.orbitPitchOffset = THREE.MathUtils.clamp(this.cameraSystem.orbitPitchOffset, -0.32, 0.68);
    }
    this.equipped = this.cameraSystem.steadyOrbit = false;
    this.controller.setAimWalking(false);
    this.onWalkChange();
    this.refresh();
  }

  prepareMovement() {
    if (!this.equipped) return;
    if (!this.canEquip() || this.cameraSystem.activePresetId !== 'pov') {
      this.stow();
      return;
    }
    // Fold look yaw into the walker before input is applied, preserving the rendered aim.
    const person = this.controller.entities.person;
    person.heading = THREE.MathUtils.euclideanModulo(person.heading + this.cameraSystem.orbitYawOffset, 2 * Math.PI);
    this.cameraSystem.orbitYawOffset = 0;
  }

  prefetchSurfaces() {
    const { x, z } = this.controller.entities.person.position;
    if (this.surfaceCenter && Math.hypot(x - this.surfaceCenter.x, z - this.surfaceCenter.z) < 18) return;
    this.surfaceCenter = { x, z };
    this.loadSurfaces(x, z, RANGE + 20);
  }

  placeReticle() {
    if (!this.equipped) return;
    const rect = this.canvas.getBoundingClientRect();
    this.reticle.style.left = `${rect.left + rect.width / 2}px`;
    this.reticle.style.top = `${rect.top + rect.height / 2}px`;
  }

  refresh() {
    this.launcher.setAttribute('aria-pressed', String(this.equipped));
    this.hud.hidden = this.reticle.hidden = this.marker.hidden = !this.equipped;
    this.marker.toggleAttribute('data-reloading', this.reloading > 0);
    this.canvas.classList.toggle('paintball-aiming', this.equipped);
    this.reticle.style.setProperty('--paint-color', `#${COLORS[this.nextColor % COLORS.length].toString(16).padStart(6, '0')}`);
    this.magazine.style.setProperty('--paint-left', `${this.ammo / MAGAZINE * 100}%`);
    this.hud.toggleAttribute('data-empty', this.ammo === 0);
    this.ammoText.textContent = `${this.ammo} / ${MAGAZINE}`;
    this.reloadButton.disabled = this.ammo === MAGAZINE || this.reloading > 0;
    this.reloadButton.firstChild.textContent = this.reloading > 0 ? 'Reloading… ' : 'Reload ';
  }

  reload() {
    if (!this.equipped || !this.canEquip()) return false;
    if (this.ammo < MAGAZINE && !this.reloading) {
      this.reloading = RELOAD_TIME;
      this.reloadButton.style.setProperty('--reload-progress', '0%');
      this.refresh();
      this.status.textContent = 'Reloading paintballs.';
    }
    return true;
  }

  fire() {
    if (!this.equipped || !this.canEquip() || !this.cameraSystem.initialized
        || this.cameraSystem.activePresetId !== 'pov' || this.cooldown || this.reloading) return;
    if (!this.ammo) {
      this.notice('Out of paintballs. Reload with R.', 1.2);
      this.status.textContent = 'Out of paintballs. Reload.';
      return;
    }
    this.ammo--;
    this.cooldown = FIRE_COOLDOWN;
    const material = this.palette[this.nextColor++ % this.palette.length];
    this.refresh();
    this.marker.setAttribute('data-firing', '');

    const camera = this.cameraSystem.camera;
    camera.updateMatrixWorld();
    this.aim.setFromCamera(CENTER, camera);
    const origin = this.controller.entities.person.position.clone();
    origin.y += 1.42;
    const { impact, end } = aimPaintShot(this.aim.ray, origin, this.nearby, this.ground);
    const mesh = new THREE.Mesh(this.ball, material);
    mesh.position.copy(origin);
    this.group.add(mesh);
    this.shots.push({ mesh, origin, end, impact, time: 0, duration: THREE.MathUtils.clamp(origin.distanceTo(end) / 102, 0.045, 0.45) });
  }

  mark(impact, material) {
    if (this.marks.length >= MARK_LIMIT) this.marks.shift().mesh.removeFromParent();
    const mesh = new THREE.Mesh(this.paint, material);
    // Keep the decal close to the hit plane so a grazing shot does not look off-target.
    const lift = impact.ground ? 0.055 : 0.04;
    mesh.position.copy(impact.position).addScaledVector(impact.normal, lift);
    mesh.quaternion.setFromUnitVectors(FRONT, impact.normal);
    mesh.rotateZ(this.nextColor * 2.4);
    mesh.scale.setScalar(0.65);
    this.group.add(mesh);
    this.marks.push({ mesh, remaining: MARK_LIFE });
    this.flash = 0.2;
  }

  update(dt) {
    if (this.equipped) {
      if (!this.canEquip() || this.cameraSystem.activePresetId !== 'pov') this.stow();
      else this.prefetchSurfaces();
    }
    if (this.cooldown) {
      this.cooldown = Math.max(0, this.cooldown - dt);
      if (this.cooldown < 0.095) this.marker.removeAttribute('data-firing');
    }
    if (this.reloading) {
      this.reloading = Math.max(0, this.reloading - dt);
      this.reloadButton.style.setProperty('--reload-progress', `${(1 - this.reloading / RELOAD_TIME) * 100}%`);
      if (!this.reloading) {
        this.ammo = MAGAZINE;
        this.refresh();
        this.status.textContent = 'Paintballs reloaded.';
      }
    }
    if (this.shots.length) this.shots = this.shots.filter((shot) => {
      shot.time += dt;
      shot.mesh.position.lerpVectors(shot.origin, shot.end, Math.min(1, shot.time / shot.duration));
      if (shot.time < shot.duration) return true;
      shot.mesh.removeFromParent();
      if (shot.impact) this.mark(shot.impact, shot.mesh.material);
      return false;
    });
    if (this.marks.length) this.marks = this.marks.filter((mark) => {
      mark.remaining -= dt;
      if (mark.remaining <= 0) {
        mark.mesh.removeFromParent();
        return false;
      }
      const age = MARK_LIFE - mark.remaining;
      if (age < 0.13) mark.mesh.scale.setScalar(THREE.MathUtils.lerp(0.65, 1, age / 0.13));
      else if (age < 0.2 || mark.remaining < 1) mark.mesh.scale.setScalar(Math.min(1, mark.remaining));
      return true;
    });
    if (this.flash) {
      this.flash = Math.max(0, this.flash - dt);
      this.reticle.toggleAttribute('data-hit', this.flash > 0);
    }
  }

  reset() {
    this.stow();
    this.ammo = MAGAZINE;
    this.reloading = this.cooldown = this.flash = 0;
    this.reticle.removeAttribute('data-hit');
    this.marker.removeAttribute('data-firing');
    this.reloadButton.style.removeProperty('--reload-progress');
    for (const { mesh } of [...this.shots, ...this.marks]) mesh.removeFromParent();
    this.shots.length = this.marks.length = 0;
    this.refresh();
  }

  dispose() {
    this.input.abort();
    this.canvasResize?.disconnect();
    this.reset();
    this.group.removeFromParent();
    this.paint.dispose();
    this.ball.dispose();
    for (const material of this.palette) material.dispose();
  }
}
