import * as THREE from 'three/webgpu';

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
  }

  pose(person) {
    const { rig, heading } = person;
    const marker = this.marker;
    const right = -0.13 * rig.s, forward = 0.29 * rig.s;
    marker.visible = true;
    marker.scale.setScalar(rig.s);
    marker.rotation.set(0.5, heading, 0, 'YXZ');
    marker.position.set(
      rig.headPosition.x + Math.cos(heading) * right + Math.sin(heading) * forward,
      rig.headPosition.y - 0.43 * rig.s,
      rig.headPosition.z - Math.sin(heading) * right + Math.cos(heading) * forward
    );
    marker.updateMatrixWorld(true);
    GRIPS.forEach((grip, i) => this.gripTargets[i].copy(grip).applyMatrix4(marker.matrixWorld));
    rig.holdWithBothHands(this.gripTargets);
  }

  hide() {
    this.marker.visible = false;
  }

  dispose() {
    this.marker.removeFromParent();
    for (const mesh of this.marker.children) mesh.geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}
