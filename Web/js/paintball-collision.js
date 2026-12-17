import * as THREE from 'three/webgpu';
import { polygonContains } from './building-collision.js';

const axes = ['x', 'y', 'z'];
const localStart = new THREE.Vector3(), localDelta = new THREE.Vector3();
const min = new THREE.Vector3(), max = new THREE.Vector3();
const nearest = new THREE.Vector3();

// The segment is parametrized from 0 to 1. Keep the entry face for paint on the surface.
export function boxHit(box, start, delta, limit, normal) {
  const obb = box.obb;
  if (obb) {
    const x = start.x - obb.cx, z = start.z - obb.cz;
    localStart.set(x * obb.cs - z * obb.sn, start.y, x * obb.sn + z * obb.cs);
    localDelta.set(delta.x * obb.cs - delta.z * obb.sn, delta.y, delta.x * obb.sn + delta.z * obb.cs);
    min.set(-obb.hx, box.minY ?? 0, -obb.hz);
    max.set(obb.hx, box.maxY, obb.hz);
  } else {
    localStart.copy(start);
    localDelta.copy(delta);
    min.set(box.minX, box.minY ?? 0, box.minZ);
    max.set(box.maxX, box.maxY, box.maxZ);
  }
  let enter = 0, exit = limit, face = 'y', sign = 1;
  for (const axis of axes) {
    const p = localStart[axis], d = localDelta[axis];
    if (Math.abs(d) < 1e-8) {
      if (p < min[axis] || p > max[axis]) return Infinity;
      continue;
    }
    const a = (min[axis] - p) / d, b = (max[axis] - p) / d;
    if (Math.min(a, b) > enter) {
      enter = Math.min(a, b);
      face = axis;
      sign = d > 0 ? -1 : 1;
    }
    exit = Math.min(exit, Math.max(a, b));
    if (exit < enter) return Infinity;
  }
  if (box.polygon) {
    const { polygon } = box;
    const probe = Math.min(exit, enter + 1e-5);
    if (!polygonContains(polygon, start.x + delta.x * probe, start.z + delta.z * probe)) {
      let hit = Infinity, nx = 0, nz = 0;
      for (const ring of [polygon.outer, ...polygon.holes]) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const a = ring[j], b = ring[i], ex = b.x - a.x, ez = b.z - a.z;
          const cross = delta.x * ez - delta.z * ex;
          if (Math.abs(cross) < 1e-8) continue;
          const x = a.x - start.x, z = a.z - start.z;
          const t = (x * ez - z * ex) / cross, u = (x * delta.z - z * delta.x) / cross;
          if (t < enter || t > exit || t >= hit || u < 0 || u > 1) continue;
          hit = t;
          nx = ez * Math.sign(-cross);
          nz = -ex * Math.sign(-cross);
        }
      }
      if (hit < Infinity) normal.set(nx, 0, nz).normalize();
      return hit;
    }
  }
  normal.set(0, 0, 0);
  normal[face] = sign;
  if (obb) {
    const { x, z } = normal;
    normal.x = x * obb.cs + z * obb.sn;
    normal.z = -x * obb.sn + z * obb.cs;
  }
  return enter;
}

export function personHit(start, delta, x, y, z, scale, normal) {
  // An upright ellipsoid keeps tags away from the empty corners of a character's bounds.
  const w = 0.36 * scale, h = 0.78 * scale, centerY = y + 0.9 * scale;
  localStart.set((start.x - x) / w, (start.y - centerY) / h, (start.z - z) / w);
  localDelta.set(delta.x / w, delta.y / h, delta.z / w);
  const a = localDelta.lengthSq(), b = localStart.dot(localDelta);
  const c = localStart.lengthSq() - 1;
  const d = b * b - a * c;
  if (d < 0 || a < 1e-9) return Infinity;
  const t = c <= 0 ? 0 : (-b - Math.sqrt(d)) / a;
  if (t < 0 || t > 1) return Infinity;
  nearest.copy(localStart).addScaledVector(localDelta, t);
  normal.set(nearest.x / w, nearest.y / h, nearest.z / w).normalize();
  if (!normal.lengthSq()) normal.set(0, 1, 0);
  return t;
}
