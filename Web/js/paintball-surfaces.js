import * as THREE from 'three/webgpu';
import { polygonContains } from './building-collision.js';

// Use the city's collision surfaces. Static render meshes can release their triangle buffers after upload.
export class PaintballSurfaces {
  constructor(nearby, heightAt) {
    this.nearby = nearby;
    this.heightAt = heightAt;
    this.box = new THREE.Box3();
    this.ray = new THREE.Ray();
    this.localRay = new THREE.Ray();
    this.point = new THREE.Vector3();
    this.normal = new THREE.Vector3();
  }

  trace(origin, direction, range) {
    const ray = this.ray.set(origin, direction);
    const mid = ray.at(range * 0.5, this.point);
    let hit = null;
    let nearest = range;
    for (const c of this.nearby(mid.x, mid.z, range * 0.5 + 0.1)) {
      if (c.knock?.down) continue;
      const distance = this.colliderDistance(c, ray, nearest);
      if (distance >= nearest) continue;
      nearest = distance;
      hit = { distance, point: ray.at(distance, new THREE.Vector3()), normal: this.normal.clone(), collider: c };
    }
    return this.groundHit(ray, nearest) ?? hit;
  }

  colliderDistance(c, ray, limit) {
    const minY = c.minY ?? 0;
    this.box.min.set(c.minX, minY, c.minZ);
    this.box.max.set(c.maxX, c.maxY, c.maxZ);
    if (!ray.intersectBox(this.box, this.point) || (!this.box.containsPoint(ray.origin) && this.point.distanceTo(ray.origin) >= limit)) return Infinity;
    if (c.polygon) return this.polygonDistance(c.polygon, minY, c.maxY, ray, limit);

    const o = c.obb;
    let local = ray;
    if (o) {
      local = this.localRay;
      const x = ray.origin.x - o.cx, z = ray.origin.z - o.cz;
      const { x: dx, y: dy, z: dz } = ray.direction;
      local.origin.set(x * o.cs - z * o.sn, ray.origin.y, x * o.sn + z * o.cs);
      local.direction.set(dx * o.cs - dz * o.sn, dy, dx * o.sn + dz * o.cs);
      this.box.min.set(-o.hx, minY, -o.hz);
      this.box.max.set(o.hx, c.maxY, o.hz);
    }
    const p = local.intersectBox(this.box, this.point);
    if (!p) return Infinity;
    const { min, max } = this.box;
    const normal = this.normal.set(0, 0, 0);
    let edge = Infinity;
    for (const axis of ['x', 'y', 'z']) {
      const lo = Math.abs(p[axis] - min[axis]), hi = Math.abs(p[axis] - max[axis]);
      if (Math.min(lo, hi) >= edge) continue;
      edge = Math.min(lo, hi);
      normal.set(0, 0, 0);
      normal[axis] = lo < hi ? -1 : 1;
    }
    if (o) normal.set(normal.x * o.cs + normal.z * o.sn, normal.y, -normal.x * o.sn + normal.z * o.cs);
    if (normal.dot(ray.direction) > 0) normal.negate();
    return p.distanceTo(local.origin);
  }

  polygonDistance(polygon, minY, maxY, { origin, direction }, limit) {
    let nearest = limit;
    for (const ring of [polygon.outer, ...polygon.holes]) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j], b = ring[i], ex = b.x - a.x, ez = b.z - a.z;
        const cross = direction.x * ez - direction.z * ex;
        if (Math.abs(cross) < 1e-9) continue;
        const x = a.x - origin.x, z = a.z - origin.z;
        const t = (x * ez - z * ex) / cross;
        const u = (x * direction.z - z * direction.x) / cross;
        const y = origin.y + t * direction.y;
        if (t < 0 || t >= nearest || u < 0 || u > 1 || y < minY || y > maxY) continue;
        nearest = t;
        this.normal.set(-ez, 0, ex).normalize().multiplyScalar(Math.sign(cross));
      }
    }
    if (Math.abs(direction.y) > 1e-9) {
      for (const y of [minY, maxY]) {
        const t = (y - origin.y) / direction.y;
        if (t < 0 || t >= nearest || !polygonContains(polygon, origin.x + t * direction.x, origin.z + t * direction.z)) continue;
        nearest = t;
        this.normal.set(0, -Math.sign(direction.y), 0);
      }
    }
    return nearest;
  }

  groundHit(ray, limit) {
    const heightAt = (x, z) => this.heightAt(x, z, ray.origin.y);
    const above = (t) => {
      const p = ray.at(t, this.point);
      return p.y - heightAt(p.x, p.z);
    };
    let lo = 0;
    if (above(lo) <= 0) return null;
    while (lo < limit) {
      let hi = Math.min(lo + 0.5, limit);
      if (above(hi) > 0) { lo = hi; continue; }
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) * 0.5;
        if (above(mid) > 0) lo = mid;
        else hi = mid;
      }
      const p = ray.at(hi, new THREE.Vector3());
      p.y = heightAt(p.x, p.z);
      const d = 0.1;
      const normal = new THREE.Vector3(heightAt(p.x - d, p.z) - heightAt(p.x + d, p.z), 2 * d,
        heightAt(p.x, p.z - d) - heightAt(p.x, p.z + d)).normalize();
      return { distance: hi, point: p, normal };
    }
    return null;
  }
}
