import * as THREE from 'three/webgpu';

// Keyboard bindings are KeyboardEvent.code values. Mouse buttons use MouseEvent.button.
export const PAINTBALL_BINDINGS = { aim: 'Tab', exit: 'Escape', fire: 0 };
export const paintballFireLabel = () => ['Left click', 'Middle click', 'Right click', 'Mouse 4', 'Mouse 5'][PAINTBALL_BINDINGS.fire];
const INTERACTIVE = 'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [tabindex]:not([tabindex="-1"])';
const LOOK_SENSITIVITY = 0.0025;

// Local coordinates in metres, with the barrel pointing along +Z.
const GRIPS = [new THREE.Vector3(0.015, -0.055, 0.22), new THREE.Vector3(0, -0.1, 0)];

export class Paintball {
  constructor(scene) {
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
    add(new THREE.BoxGeometry(0.069, 0.064, 0.105), dark, 0, -0.022, 0.22);
    add(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 10), dark, 0, 0, 0.31).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.056, 10), orange, 0, 0, 0.432).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8), dark, 0, 0.059, 0.09);
    add(new THREE.SphereGeometry(1, 12, 8), teal, 0, 0.119, 0.07).scale.set(0.064, 0.064, 0.115);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.17, 10), teal, 0, -0.055, -0.123).rotation.x = Math.PI / 2;
    this.materials = [teal, dark, orange];
    this.gripTargets = GRIPS.map(() => new THREE.Vector3());
    this.pitch = 0;
    this.markerPitch = -0.5;
    this.raise = 0;
    this.aiming = false;
    this.requesting = false;
    this.wantsAim = false;
  }

  bind(canvas, { available, onAimChange }) {
    this.canvas = canvas;
    this.available = available;
    this.onAimChange = onAimChange;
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
      this.canvas.requestPointerLock()?.catch(() => this.lockFailed());
    } catch {
      this.lockFailed();
    }
  }

  lockFailed() {
    if (!this.requesting) return;
    this.requesting = false;
    this.exitAim();
  }

  setAiming(aiming) {
    if (aiming === this.aiming) return;
    this.aiming = aiming;
    this.onAimChange(aiming);
  }

  exitAim() {
    this.wantsAim = false;
    this.setAiming(false);
    if (this.canvas && document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  pose(person, dt) {
    const { rig, heading } = person;
    const marker = this.marker;
    const blend = 1 - Math.exp(-dt * 24);
    this.raise = THREE.MathUtils.lerp(this.raise, this.aiming ? 1 : 0, blend);
    this.markerPitch = THREE.MathUtils.lerp(this.markerPitch, this.aiming ? this.pitch : -0.5, blend);
    const right = -0.13 * rig.s, forward = 0.29 * rig.s;
    marker.visible = true;
    marker.scale.setScalar(rig.s);
    marker.rotation.set(-this.markerPitch, heading, 0, 'YXZ');
    marker.position.set(
      rig.headPosition.x + Math.cos(heading) * right + Math.sin(heading) * forward,
      rig.headPosition.y + THREE.MathUtils.lerp(-0.43, -0.19, this.raise) * rig.s,
      rig.headPosition.z - Math.sin(heading) * right + Math.cos(heading) * forward
    );
    marker.updateMatrixWorld(true);
    GRIPS.forEach((grip, i) => this.gripTargets[i].copy(grip).applyMatrix4(marker.matrixWorld));
    rig.holdWithBothHands(this.gripTargets);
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
  }
}
