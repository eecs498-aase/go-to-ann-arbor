import * as THREE from 'three/webgpu';
import { polygonContains } from './building-collision.js';

const RANGE = 48;
const MAGAZINE = 6;
const COLORS = [0xeafa56, 0xff67a7, 0x6cf8ef, 0xff9d4d];
const MARK_LIMIT = 60;
const MARK_LIFE = 24;
const FRONT = new THREE.Vector3(0, 0, 1);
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
  for (let distance = Math.min(0.65, limit); previous < limit; distance = Math.min(distance + 0.65, limit)) {
    if (heightAt(distance) <= 0) {
      let a = previous, b = distance;
      for (let i = 0; i < 7; i++) {
        const middle = (a + b) / 2;
        if (heightAt(middle) > 0) a = middle;
        else b = middle;
      }
      ray.at(b, point);
      const { x, y, z } = point;
      const dx = ground(x - 0.2, z, y) - ground(x + 0.2, z, y);
      const dz = ground(x, z - 0.2, y) - ground(x, z + 0.2, y);
      hit = { distance: b, normal: new THREE.Vector3(dx, 0.4, dz).normalize() };
      break;
    }
    previous = distance;
  }
  if (!hit) return null;
  if (hit.normal.dot(ray.direction) > 0) hit.normal.negate();
  hit.position = ray.at(hit.distance, new THREE.Vector3());
  return hit;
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

function makeMarker() {
  const marker = new THREE.Group();
  marker.name = 'Equipped paintball marker';
  const shell = new THREE.MeshBasicMaterial({ color: 0x8bb933, depthTest: false, depthWrite: false });
  const grip = new THREE.MeshBasicMaterial({ color: 0x253834, depthTest: false, depthWrite: false });
  const tip = new THREE.MeshBasicMaterial({ color: 0xf6c54d, depthTest: false, depthWrite: false });
  const part = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 100;
    mesh.frustumCulled = false;
    marker.add(mesh);
    return mesh;
  };
  part(new THREE.BoxGeometry(0.105, 0.12, 0.26), shell, 0, 0, 0);
  part(new THREE.BoxGeometry(0.085, 0.14, 0.09), grip, 0, -0.09, 0.05).rotation.x = -0.25;
  part(new THREE.CylinderGeometry(0.023, 0.035, 0.31, 12), grip, 0, 0.012, -0.23).rotation.x = Math.PI / 2;
  part(new THREE.CylinderGeometry(0.032, 0.035, 0.075, 12), tip, 0, 0.012, -0.39).rotation.x = Math.PI / 2;
  part(new THREE.CylinderGeometry(0.031, 0.035, 0.08, 12), grip, 0, 0.085, -0.01);
  part(new THREE.SphereGeometry(0.091, 14, 10), shell, 0, 0.147, 0.01).scale.set(0.84, 0.61, 1.36);
  part(new THREE.BoxGeometry(0.075, 0.012, 0.09), tip, 0, 0.187, 0.029);
  marker.visible = false;
  return marker;
}

export class Paintball {
  constructor({ scene, controller, cameraSystem, canvas, selectCamera, notice, blocked, playingActivity }) {
    Object.assign(this, { controller, cameraSystem, canvas, selectCamera, notice, blocked, playingActivity });
    this.group = new THREE.Group();
    this.group.name = 'Paintball effects';
    scene.add(this.group);
    this.marker = makeMarker();
    this.group.add(this.marker);
    this.markerOffset = new THREE.Vector3();
    this.paint = makeSplat();
    this.ball = new THREE.SphereGeometry(0.065, 8, 6);
    this.palette = COLORS.map((color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false }));
    this.launcher = document.getElementById('btn-paintball');
    this.hud = document.getElementById('paintball-hud');
    this.reticle = document.getElementById('paintball-reticle');
    this.ammoText = this.hud.querySelector('[data-ammo]');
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
    this.ground = (x, z, y) => controller.getGroundHeight(x, z, 'person', y);
    this.nearby = (x, z, r) => controller.nearColliders(x, z, r);
    this.input = new AbortController();
    const options = { signal: this.input.signal };

    this.launcher.addEventListener('click', () => this.toggle(), options);
    this.reloadButton.addEventListener('click', () => this.reload(), options);

    let press = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) {
        press = null;
        return;
      }
      if (this.equipped && e.button === 0) press = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
    }, options);
    canvas.addEventListener('pointermove', (e) => {
      if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) press.dragged = true;
    }, options);
    canvas.addEventListener('pointerup', (e) => {
      if (press?.id !== e.pointerId) return;
      if (!press.dragged && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 5) this.fire();
      press = null;
    }, { ...options, capture: true });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, (e) => { if (press?.id === e.pointerId) press = null; }, options);
    }
  }

  canEquip() {
    const person = this.controller.entities.person;
    return this.controller.activeMode === 'person' && !person.onBus && !person.chute
      && !person.fallen && !person.swing && !person.sitting && !this.playingActivity() && !this.blocked();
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
    this.selectCamera('pov', true);
    this.equipped = this.cameraSystem.steadyOrbit = true;
    this.refresh();
    this.status.textContent = 'Paintball equipped. Drag to aim and click or press J to fire.';
  }

  stow() {
    if (!this.equipped) return;
    if (this.cameraSystem.activePresetId === 'pov') this.selectCamera(this.previousCamera, true);
    this.equipped = this.cameraSystem.steadyOrbit = false;
    this.marker.visible = false;
    this.refresh();
  }

  refresh() {
    this.launcher.setAttribute('aria-pressed', String(this.equipped));
    this.hud.hidden = this.reticle.hidden = !this.equipped;
    this.ammoText.textContent = `${this.ammo} / ${MAGAZINE}`;
    this.reloadButton.disabled = this.ammo === MAGAZINE || this.reloading > 0;
    this.reloadButton.firstChild.textContent = this.reloading > 0 ? 'Reloading… ' : 'Reload ';
  }

  reload() {
    if (!this.equipped || !this.canEquip()) return false;
    if (this.ammo < MAGAZINE && !this.reloading) {
      this.reloading = 0.75;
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
    this.cooldown = 0.17;
    this.refresh();

    const camera = this.cameraSystem.camera;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const sight = new THREE.Ray(camera.position.clone(), direction);
    const aim = findPaintImpact(sight, RANGE, this.nearby, this.ground)?.position ?? sight.at(RANGE, new THREE.Vector3());
    const origin = this.controller.entities.person.position.clone();
    origin.y += 1.42;
    const path = new THREE.Ray(origin, aim.sub(origin).normalize());
    const impact = findPaintImpact(path, RANGE, this.nearby, this.ground);
    const end = impact?.position ?? path.at(RANGE, new THREE.Vector3());
    const material = this.palette[this.nextColor++ % this.palette.length];
    const mesh = new THREE.Mesh(this.ball, material);
    mesh.position.copy(origin);
    this.group.add(mesh);
    this.shots.push({ mesh, origin, end, impact, time: 0, duration: Math.max(0.06, origin.distanceTo(end) / 77) });
  }

  mark(impact, material) {
    if (this.marks.length >= MARK_LIMIT) this.marks.shift().mesh.removeFromParent();
    const mesh = new THREE.Mesh(this.paint, material);
    // The visual road and sidewalk layers sit just above the walking surface.
    const lift = impact.normal.y > 0.75 ? 0.13 : 0.075;
    mesh.position.copy(impact.position).addScaledVector(impact.normal, lift);
    mesh.quaternion.setFromUnitVectors(FRONT, impact.normal);
    mesh.rotateZ(this.nextColor * 2.4);
    this.group.add(mesh);
    this.marks.push({ mesh, remaining: MARK_LIFE });
    this.flash = 0.2;
  }

  update(dt) {
    if (this.equipped && (!this.canEquip() || this.cameraSystem.activePresetId !== 'pov')) this.stow();
    const camera = this.cameraSystem.camera;
    this.marker.visible = this.equipped && !document.body.classList.contains('hud-minimized');
    if (this.marker.visible) {
      const kick = this.cooldown * 0.23;
      this.markerOffset.set(Math.min(0.47, camera.aspect * 0.37), -0.36 - this.reloading * 0.18, -0.84 + kick);
      this.marker.position.copy(this.markerOffset.applyQuaternion(camera.quaternion)).add(camera.position);
      this.marker.quaternion.copy(camera.quaternion);
    }
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloading) {
      this.reloading = Math.max(0, this.reloading - dt);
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
      if (mark.remaining < 1) mark.mesh.scale.setScalar(mark.remaining);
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
    for (const { mesh } of [...this.shots, ...this.marks]) mesh.removeFromParent();
    this.shots.length = this.marks.length = 0;
    this.refresh();
  }

  dispose() {
    this.input.abort();
    this.reset();
    const markerMaterials = new Set();
    for (const part of this.marker.children) {
      part.geometry.dispose();
      markerMaterials.add(part.material);
    }
    for (const material of markerMaterials) material.dispose();
    this.group.removeFromParent();
    this.paint.dispose();
    this.ball.dispose();
    for (const material of this.palette) material.dispose();
  }
}
