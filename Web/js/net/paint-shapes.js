// Paintball (paintball.js): how a player is shaped for the balls, by what they're in

// how a player is shaped for the balls: on foot or on a bike, a capsule (feet y, from-to above them, radius) that
// takes damage; in anything bigger, a box (half width, half length, height) that only gets painted
const PERSON_LIKE = new Set(['person', 'golf', 'fishing', 'swing']);
export function shapeOf(mode) {
  if (PERSON_LIKE.has(mode)) return { capsule: [0.15, 1.7, 0.36], hurts: true };
  if (mode === 'cyclist') return { capsule: [0.3, 1.85, 0.45], hurts: true };
  if (mode === 'kayak') return { capsule: [0, 1.1, 0.5], hurts: true };
  if (mode === 'car') return { box: [0.95, 2.25, 1.55] };
  if (mode === 'motorboat') return { box: [1.0, 2.7, 1.6] };
  if (mode === 'helicopter' || mode === 'plane') return { box: [1.5, 5, 3] };
  return null; // (a train: nothing)
}

// inside player body `b` (x, y, z, yaw, mode) at (x, y, z)?
export function insideBody(b, x, y, z) {
  const s = shapeOf(b.mode);
  if (!s) return false;
  const dx = x - b.x, dz = z - b.z, dy = y - b.y;
  if (s.capsule) {
    const [lo, hi, r] = s.capsule;
    const cy = Math.max(lo, Math.min(hi, dy));
    return dx * dx + dz * dz + (dy - cy) * (dy - cy) <= r * r;
  }
  const [hw, hl, h] = s.box, sn = Math.sin(b.yaw), cs = Math.cos(b.yaw);
  return dy >= 0 && dy <= h && Math.abs(dx * cs - dz * sn) <= hw && Math.abs(dx * sn + dz * cs) <= hl;
}
