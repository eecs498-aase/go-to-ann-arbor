import * as THREE from 'three/webgpu';
import { deliveryBuildingTargets, findDeliveryBuilding } from './food-delivery-buildings.js';

// A small overlay independent of the GPS waypoint, which players can clear themselves.
export class FoodDeliveryHighlight {
  constructor({ scene, colliders, groundHeight }) {
    this.groundHeight = groundHeight;
    this.buildings = deliveryBuildingTargets(colliders, groundHeight);
    this.group = new THREE.Group(); this.group.name = 'FoodDeliveryHighlight';
    this.group.visible = false; scene.add(this.group);
    this.fill = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.13,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.outline = new THREE.LineBasicNodeMaterial({ transparent: true, opacity: 0.85,
      depthTest: false, depthWrite: false, fog: false });
    this.marker = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.9,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
  }

  _clear() {
    for (const child of [...this.group.children]) { child.geometry.dispose(); this.group.remove(child); }
    this.group.visible = false;
  }

  _mesh(geometry, material, position) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position); mesh.renderOrder = 1000;
    this.group.add(mesh); return mesh;
  }

  update(status) {
    const stop = status.state === 'active' ? status.stop : null;
    const key = stop ? `${status.stage}|${stop.x}|${stop.z}` : '';
    if (key === this.key) return;
    this.key = key; this._clear();
    if (!stop) return;
    const color = status.carrying ? 0x66ffc4 : 0xffd24a;
    for (const material of [this.fill, this.outline, this.marker]) material.color.setHex(color);
    const building = findDeliveryBuilding(this.buildings, stop);
    const ground = this.groundHeight(stop.x, stop.z);
    let top = ground + 6;
    if (building) {
      // Local coordinates keep a distant building's outline precise on the GPU.
      const origin = new THREE.Vector3(building.polygon.outer[0].x, building.bottom, building.polygon.outer[0].z);
      const points = (ring) => ring.map((p) => new THREE.Vector2(p.x - origin.x, -(p.z - origin.z)));
      const shape = new THREE.Shape(points(building.polygon.outer));
      for (const ring of building.polygon.holes) shape.holes.push(new THREE.Path(points(ring)));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: building.top - building.bottom, bevelEnabled: false, steps: 1 });
      geometry.rotateX(-Math.PI / 2);
      this._mesh(geometry, this.fill, origin);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), this.outline);
      edges.position.copy(origin); edges.renderOrder = 1001; this.group.add(edges);
      top = Math.max(top, building.top + 4);
    }
    // The ring marks the exact interaction anchor; the downward arrow is visible above the roof.
    const ring = new THREE.RingGeometry(2.5, 3.3, 40); ring.rotateX(-Math.PI / 2);
    this._mesh(ring, this.marker, new THREE.Vector3(stop.x, ground + 0.3, stop.z));
    const arrow = new THREE.ConeGeometry(2, 3.5, 4); arrow.rotateZ(Math.PI);
    this._mesh(arrow, this.marker, new THREE.Vector3(stop.x, top, stop.z));
    this.group.visible = true;
  }

  dispose() {
    this._clear(); this.group.removeFromParent();
    this.fill.dispose(); this.outline.dispose(); this.marker.dispose();
  }
}
