import * as THREE from 'three/webgpu';
import { deliveryBuildingTargets, deliveryShopBuildings, findDeliveryBuilding } from './food-delivery-buildings.js';
import { LIFT } from './ground-lifts.js';

export function deliverySpotGeometry(stop, groundHeight) {
  const ring = new THREE.RingGeometry(2.5, 3.3, 40).rotateX(-Math.PI / 2);
  const positions = ring.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = stop.x + positions.getX(i), z = stop.z + positions.getZ(i);
    positions.setXYZ(i, x, groundHeight(x, z) + LIFT.lawn + 0.02, z);
  }
  ring.computeVertexNormals(); ring.computeBoundingBox(); ring.computeBoundingSphere();
  return ring;
}

export function deliveryHighlightGeometry(building) {
  // The city's building meshes use world coordinates. Build the overlay in that same frame directly.
  const vertices = [], rings = [building.polygon.outer, ...building.polygon.holes];
  const bottom = building.bottom, top = building.top;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      vertices.push(a.x, bottom, a.z, b.x, bottom, b.z, b.x, top, b.z,
        a.x, bottom, a.z, b.x, top, b.z, a.x, top, a.z);
    }
  }
  const contour = rings[0].map((p) => new THREE.Vector2(p.x, p.z));
  const holes = rings.slice(1).map((ring) => ring.map((p) => new THREE.Vector2(p.x, p.z)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
  const points = contour.concat(...holes);
  for (const face of faces) {
    for (const i of face) vertices.push(points[i].x, top, points[i].y);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// A small overlay independent of the GPS waypoint, which players can clear themselves.
export class FoodDeliveryHighlight {
  constructor({ scene, colliders, shopBays = [], groundHeight }) {
    this.groundHeight = groundHeight;
    this.buildings = deliveryBuildingTargets(colliders, groundHeight);
    this.shopBuildings = deliveryShopBuildings(shopBays, groundHeight);
    this.group = new THREE.Group(); this.group.name = 'FoodDeliveryHighlight';
    this.group.visible = false; scene.add(this.group);
    this.fill = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.13,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.outline = new THREE.LineBasicNodeMaterial({ transparent: true, opacity: 0.85,
      depthTest: false, depthWrite: false, fog: false });
    this.marker = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.9,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.spot = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.9,
      depthTest: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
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
    const key = stop ? `${status.stage}|${stop.x}|${stop.z}|${stop.sign ?? ''}` : '';
    if (key === this.key) return;
    this.key = key; this._clear();
    if (!stop) return;
    const color = status.carrying ? 0x66ffc4 : 0xffd24a;
    for (const material of [this.fill, this.outline, this.marker, this.spot]) material.color.setHex(color);
    const building = this.shopBuildings.get(stop.sign) || findDeliveryBuilding(this.buildings, stop);
    const ground = this.groundHeight(stop.x, stop.z);
    let top = ground + 6;
    if (building) {
      const geometry = deliveryHighlightGeometry(building);
      this._mesh(geometry, this.fill, new THREE.Vector3());
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), this.outline);
      edges.renderOrder = 1001; this.group.add(edges);
      top = Math.max(top, building.top + 4);
    }
    // The ring marks the exact interaction anchor; the downward arrow is visible above the roof.
    this._mesh(deliverySpotGeometry(stop, this.groundHeight), this.spot, new THREE.Vector3());
    const arrow = new THREE.ConeGeometry(2, 3.5, 4); arrow.rotateZ(Math.PI);
    this._mesh(arrow, this.marker, new THREE.Vector3(stop.x, top, stop.z));
    this.group.visible = true;
  }

  dispose() {
    this._clear(); this.group.removeFromParent();
    this.fill.dispose(); this.outline.dispose(); this.marker.dispose(); this.spot.dispose();
  }
}
