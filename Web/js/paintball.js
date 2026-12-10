import * as THREE from 'three/webgpu';
import { PERSON_BONES } from './pedestrians.js';

// Keyboard bindings are KeyboardEvent.code values. Mouse buttons use MouseEvent.button.
export const PAINTBALL_BINDINGS = { aim: 'Tab', exit: 'Escape', fire: 0 };
export const paintballFireLabel = () => ['Left click', 'Middle click', 'Right click', 'Mouse 4', 'Mouse 5'][PAINTBALL_BINDINGS.fire];
const INTERACTIVE = 'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [tabindex]:not([tabindex="-1"])';
const LOOK_SENSITIVITY = 0.0025;
const FIRE_INTERVAL = 0.18;

// Local coordinates in metres, with the barrel pointing along +Z.
const GRIPS = [new THREE.Vector3(0.015, -0.055, 0.18), new THREE.Vector3(0, -0.1, 0)];
const MUZZLE = new THREE.Vector3(0, 0, 0.46);
const SHOT_RANGE = 55;
const SPLAT_LIMIT = 128;
const COLORS = [0xff3586, 0xffc42f, 0x39edb0, 0x67beff];
const SPLAT_OUTLINE = [1, 0.69, 0.83, 1.22, 0.77, 1.02, 0.73, 1.19, 0.8, 0.88, 1.13, 0.72];
const UP = new THREE.Vector3(0, 1, 0);
const OUT = new THREE.Vector3(0, 0, 1);

function splatGeometry() {
  const blot = new THREE.Shape();
  SPLAT_OUTLINE.forEach((r, i) => {
    const a = i * Math.PI * 2 / SPLAT_OUTLINE.length;
    blot[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a));
  });
  blot.closePath();
  const drops = [[-1.25, 0.66, 0.18], [1.27, -0.48, 0.23], [0.48, 1.2, 0.14]].map(([x, y, radius]) =>
    new THREE.Shape().absellipse(x, y, radius, radius * 0.74, 0, Math.PI * 2, false));
  return new THREE.ShapeGeometry([blot, ...drops], 6);
}

export class Paintball {
  constructor(scene, surfaces) {
    this.surfaces = surfaces;
    this.marker = new THREE.Group();
    this.marker.name = 'PaintballMarker';
    this.marker.visible = false;
    scene.add(this.marker);

    const teal = new THREE.MeshStandardMaterial({ color: 0x008a90, roughness: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x293346, roughness: 0.85 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xff7225, roughness: 0.65 });
    const add = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      this.marker.add(mesh);
      return mesh;
    };
    add(new THREE.BoxGeometry(0.083, 0.085, 0.25), teal, 0, 0, 0.075);
    add(new THREE.BoxGeometry(0.061, 0.14, 0.063), dark, 0, -0.09, -0.01).rotation.x = -0.19;
    add(new THREE.BoxGeometry(0.069, 0.064, 0.105), dark, 0, -0.022, 0.18);
    add(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 10), dark, 0, 0, 0.31).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.056, 10), orange, 0, 0, 0.432).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8), dark, 0, 0.059, 0.09);
    add(new THREE.SphereGeometry(1, 12, 8), teal, 0, 0.119, 0.07).scale.set(0.064, 0.064, 0.115);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.17, 10), teal, 0, -0.055, -0.123).rotation.x = Math.PI / 2;
    this.materials = [teal, dark, orange];
    this.gripTargets = GRIPS.map(() => new THREE.Vector3());
    this.anchor = new THREE.Vector3();
    this.pitch = 0;
    this.markerPitch = -0.5;
    this.raise = 0;
    this.aiming = false;
    this.requesting = false;
    this.wantsAim = false;
    this.fireHeld = false;
    this.fireCooldown = 0;
    this.shotsPending = 0;
    this.shotsFired = 0;
    this.splatCount = 0;
    this.shotTime = 0;
    this.muzzle = new THREE.Vector3();
    this.splatPose = new THREE.Object3D();
    this.splats = new THREE.InstancedMesh(splatGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false }), SPLAT_LIMIT);
    this.splats.name = 'PaintballSplats';
    this.splats.count = 0;
    this.splats.frustumCulled = false;
    this.tracer = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.tracer.name = 'PaintballTracer';
    this.tracer.visible = false;
    scene.add(this.splats, this.tracer);
  }

  bind(canvas, { available, onAimChange, onLockFailure }) {
    this.canvas = canvas;
    this.available = available;
    this.onAimChange = onAimChange;
    this.onLockFailure = onLockFailure;
    this.events = new AbortController();
    const { signal } = this.events;
    window.addEventListener('keydown', (e) => this.onKeyDown(e), { capture: true, signal });
    window.addEventListener('blur', () => this.exitAim(), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.exitAim(); }, { signal });
    document.addEventListener('focusin', (e) => { if (e.target.closest?.(INTERACTIVE)) this.exitAim(); }, { signal });
    document.addEventListener('pointerlockchange', () => {
      this.requesting = false;
      if (document.pointerLockElement === canvas && this.wantsAim && this.available()) this.setAiming(true);
      else this.exitAim();
    }, { signal });
    document.addEventListener('pointerlockerror', () => this.lockFailed(), { signal });
    document.addEventListener('mousemove', (e) => {
      if (!this.aiming || document.pointerLockElement !== canvas) return;
      this.yaw -= e.movementX * LOOK_SENSITIVITY;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * LOOK_SENSITIVITY, -0.92, 0.88);
    }, { signal });
    // Cancel the mouse press itself; canceling pointerdown can suppress mousemove during the hold.
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== PAINTBALL_BINDINGS.fire || !this.aiming
        || document.pointerLockElement !== canvas || !this.available()) return;
      e.preventDefault();
      this.fireHeld = true;
      this.shotsPending++;
    }, { signal });
    document.addEventListener('mouseup', (e) => {
      if (e.button === PAINTBALL_BINDINGS.fire) this.fireHeld = false;
    }, { signal });
    canvas.addEventListener('contextmenu', (e) => { if (this.aiming && PAINTBALL_BINDINGS.fire === 2) e.preventDefault(); }, { signal });
  }

  onKeyDown(e) {
    const { aim, exit } = PAINTBALL_BINDINGS;
    if (e.code === exit && (this.aiming || this.wantsAim)) {
      this.exitAim(); // The browser can also release pointer lock itself on Escape.
      return;
    }
    if (e.code !== aim || e.defaultPrevented || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || !this.available()
      || e.target.closest?.(INTERACTIVE) || document.activeElement?.closest(INTERACTIVE) || !this.canvas.requestPointerLock) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (this.aiming || this.wantsAim) { this.exitAim(); return; }
    if (this.requesting || document.pointerLockElement) return;
    this.wantsAim = this.requesting = true;
    try {
      this.canvas.requestPointerLock()?.catch((error) => this.lockFailed(error));
    } catch (error) {
      this.lockFailed(error);
    }
  }

  lockFailed(error) {
    if (!this.requesting) return;
    const wanted = this.wantsAim;
    this.requesting = false;
    this.exitAim();
    if (wanted) this.onLockFailure(error);
  }

  setAiming(aiming) {
    if (aiming === this.aiming) return;
    this.aiming = aiming;
    if (aiming) this.pitch = 0;
    this.onAimChange(aiming);
  }

  exitAim() {
    this.wantsAim = false;
    this.fireHeld = false;
    this.fireCooldown = 0;
    this.shotsPending = 0;
    this.setAiming(false);
    if (this.canvas && document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  pose(person, dt) {
    const { rig, heading } = person;
    const head = rig.bonePosition(PERSON_BONES.HEAD, this.anchor);
    const marker = this.marker;
    const blend = 1 - Math.exp(-dt * 24);
    this.raise = THREE.MathUtils.lerp(this.raise, this.aiming ? 1 : 0, blend);
    this.markerPitch = THREE.MathUtils.lerp(this.markerPitch, this.aiming ? this.pitch : -0.5, blend);
    const turn = heading - rig.yaw;
    const yaw = rig.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * this.raise;
    const right = -0.1 * rig.s, forward = 0.2 * rig.s;
    marker.visible = true;
    marker.scale.setScalar(rig.s);
    marker.rotation.set(-this.markerPitch, yaw - 0.42 * (1 - this.raise), 0, 'YXZ');
    marker.position.set(
      head.x + Math.cos(yaw) * right + Math.sin(yaw) * forward,
      head.y + THREE.MathUtils.lerp(-0.33, -0.19, this.raise) * rig.s,
      head.z - Math.sin(yaw) * right + Math.cos(yaw) * forward
    );
    marker.updateMatrixWorld(true);
    GRIPS.forEach((grip, i) => this.gripTargets[i].copy(grip).applyMatrix4(marker.matrixWorld));
    this.muzzle.copy(MUZZLE).applyMatrix4(marker.matrixWorld);
    rig.holdWithBothHands(this.gripTargets);
  }

  updateShots(dt, camera) {
    this.shotTime = Math.max(0, this.shotTime - dt);
    this.tracer.visible = this.shotTime > 0;
    if (!this.aiming || document.pointerLockElement !== this.canvas || !this.available() || !this.marker.visible) return;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (!this.shotsPending && this.fireHeld && this.fireCooldown === 0) this.shotsPending = 1;
    if (!this.shotsPending) return;
    for (let i = 0; i < this.shotsPending; i++) this.fire(camera);
    this.shotsPending = 0;
    this.fireCooldown = FIRE_INTERVAL;
  }

  fire(camera) {
    const eye = camera.position;
    const view = camera.getWorldDirection(new THREE.Vector3());
    const aim = this.surfaces.trace(eye, view, SHOT_RANGE);
    const target = aim?.point ?? eye.clone().addScaledVector(view, SHOT_RANGE);
    const direction = new THREE.Vector3().subVectors(target, this.muzzle);
    const range = Math.min(direction.length() + 0.02, SHOT_RANGE);
    direction.normalize();

    // Check through the short barrel too, in case the marker reaches past a close wall.
    const rear = this.marker.position;
    const barrel = new THREE.Vector3().subVectors(this.muzzle, rear);
    const barrelLength = barrel.length();
    const obstruction = this.surfaces.trace(rear, barrel.divideScalar(barrelLength), barrelLength);
    const hit = obstruction ?? this.surfaces.trace(this.muzzle, direction, range);
    const color = COLORS[this.shotsFired++ % COLORS.length];
    if (hit) this.addSplat(hit, color);

    const start = obstruction ? rear : this.muzzle;
    const end = hit?.point ?? start.clone().addScaledVector(direction, range);
    const delta = new THREE.Vector3().subVectors(end, start);
    const length = delta.length();
    if (length < 0.025) return;
    this.tracer.position.copy(start).lerp(end, 0.5);
    this.tracer.quaternion.setFromUnitVectors(UP, delta.divideScalar(length));
    this.tracer.scale.y = length;
    // The city disables automatic scene-wide matrix updates.
    this.tracer.updateMatrixWorld();
    this.tracer.material.color.setHex(color);
    this.tracer.visible = true;
    this.shotTime = 0.065;
  }

  addSplat(hit, color) {
    const pose = this.splatPose;
    const size = hit.collider?.knock ? 0.13 : 0.22;
    pose.position.copy(hit.point).addScaledVector(hit.normal, 0.014);
    pose.quaternion.setFromUnitVectors(OUT, hit.normal);
    pose.rotateZ(this.splatCount * 2.4);
    pose.scale.set(size, size, 1);
    pose.updateMatrix();
    const slot = this.splatCount++ % SPLAT_LIMIT;
    this.splats.setMatrixAt(slot, pose.matrix);
    this.splats.setColorAt(slot, this.tracer.material.color.setHex(color));
    this.splats.count = Math.max(this.splats.count, slot + 1);
    this.splats.instanceMatrix.needsUpdate = true;
    this.splats.instanceColor.needsUpdate = true;
  }

  hide() {
    this.marker.visible = false;
    this.raise = 0;
    this.markerPitch = -0.5;
    this.exitAim();
  }

  dispose() {
    this.events?.abort();
    this.exitAim();
    this.marker.removeFromParent();
    for (const mesh of this.marker.children) mesh.geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const mesh of [this.splats, this.tracer]) {
      mesh.removeFromParent();
      mesh.dispose?.();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
