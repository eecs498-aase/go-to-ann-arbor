import { TUNING, clamp } from './motion.js';

export function barkRadius(tree, height) {
  return (tree.trunk || 0.2) * (1 + 0.75 * Math.exp(-height / 0.28))
    * Math.max(0.35, 1 - 0.65 * height / Math.max(2, tree.height || 6)) + 0.04;
}
const radiusOf = c => c.kind === 'person' ? 0.24 : barkRadius(c.tree, c.height);
const pointOf = person => person.position || person;
const validPerson = p => p && p.placed !== false && !p.ragdoll && !p.rig?.ragdolling && !p.seat;
function facing(s, x, z, threshold) {
  const dx = x - s.position.x, dz = z - s.position.z;
  return (Math.sin(s.heading) * dx + Math.cos(s.heading) * dz) / Math.max(0.001, Math.hypot(dx, dz)) >= threshold;
}
function attach(s, target) {
  s.climbing = target;
  s.grounded = s.jumping = s.gliding = false;
  s.speed = s.verticalVel = s.jumpBuffer = s.coyote = s.sit = 0;
}
export function tryAttachment(s, input, world) {
  if (s.climbing || s.climbCooldown > 0 || input.forward <= 0.1) return;
  let target = null, nearest = Infinity;
  for (const collider of world.nearColliders(s.position.x, s.position.z, 2)) {
    const tree = collider.knock;
    if (tree?.kind !== 'tree' || tree.down || !(tree.height > 1.5)) continue;
    const gap = Math.hypot(tree.x - s.position.x, tree.z - s.position.z);
    if (gap >= nearest || gap > barkRadius(tree, 0) + TUNING.radius + 0.28 || !facing(s, tree.x, tree.z, 0.4)) continue;
    const base = world.getGroundHeight(tree.x, tree.z, 'squirrel', s.position.y), height = s.position.y - base;
    if (height < -0.25 || height > 1.3) continue;
    nearest = gap;
    target = { kind: 'tree', tree, collider, base, height: Math.max(0.08, height),
      max: Math.min(6, tree.height * 0.42), angle: Math.atan2(s.position.z - tree.z, s.position.x - tree.x), down: false };
  }
  if (target) { attach(s, target); return; }
  nearest = 0.65;
  for (const person of [world.squirrelStudent?.(), ...(world.squirrelPeople || [])]) {
    if (!validPerson(person)) continue;
    const p = pointOf(person), gap = Math.hypot(p.x - s.position.x, p.z - s.position.z);
    if (gap >= nearest || !facing(s, p.x, p.z, 0.35)) continue;
    const base = world.getGroundHeight(p.x, p.z, 'person'), height = s.position.y - base, max = 1.65 * (person.rig?.s || 1);
    if (height < -0.25 || height > max + 0.15) continue;
    nearest = gap;
    target = { kind: 'person', person, tree: { x: p.x, z: p.z }, base,
      height: clamp(height, 0.08, max), max, angle: Math.atan2(s.position.z - p.z, s.position.x - p.x), down: false, grip: 0 };
  }
  if (target) attach(s, target);
}
function follow(c, world) {
  const p = pointOf(c.person);
  if (!validPerson(c.person) || Math.hypot(p.x - c.tree.x, p.z - c.tree.z) > 5) return false;
  c.tree.x = p.x; c.tree.z = p.z;
  c.base = world.getGroundHeight(p.x, p.z, 'person');
  return true;
}
export function placeAttachment(s, headFrame) {
  const c = s.climbing, perched = c.kind === 'person' && c.height >= c.max - 0.04;
  const radius = perched ? 0 : radiusOf(c);
  s.position.set(c.tree.x + Math.cos(c.angle) * radius, c.base + c.height + (perched ? 0.12 : 0), c.tree.z + Math.sin(c.angle) * radius);
  if (perched && c.person.rig?.headTransform && headFrame) {
    const f = c.headFrame ??= headFrame();
    c.person.rig.headTransform(f.position, f.rotation);
    f.up.set(0, 0.235 * c.person.rig.s, 0).applyQuaternion(f.rotation);
    s.position.copy(f.position).add(f.up);
  }
  s.heading = perched ? (c.person.rig?.yaw ?? s.heading) : Math.atan2(c.tree.x - s.position.x, c.tree.z - s.position.z);
  return perched;
}
export function detach(s, leap, heading = s.heading) {
  const c = s.climbing;
  if (!c) return;
  const radius = radiusOf(c) + TUNING.radius + 0.16;
  if (leap && Number.isFinite(heading)) {
    // Clear the attachment along the launch ray, so the first flight step cannot hit the trunk.
    // Picking the opposite radial side here would send a view-directed leap back into the tree.
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const dx = s.position.x - c.tree.x, dz = s.position.z - c.tree.z;
    const projection = dx * fx + dz * fz;
    const clearance = Math.max(0, -projection + Math.sqrt(Math.max(0,
      projection * projection + radius * radius - dx * dx - dz * dz)));
    s.position.x += fx * clearance; s.position.z += fz * clearance;
    s.heading = heading;
  } else {
    s.position.x = c.tree.x + Math.cos(c.angle) * radius;
    s.position.z = c.tree.z + Math.sin(c.angle) * radius;
  }
  s.gliding = leap && c.kind === 'tree';
  s.climbing = null; s.climbCooldown = 0.7;
  s.grounded = false; s.jumping = true;
  s.verticalVel = leap ? 3.8 : 0;
  s.speed = s.gliding ? TUNING.glide : leap ? 3.6 : 0;
  s.jumpBuffer = s.coyote = 0;
}
// Returns pose parameters when attached, null when the ordinary motion solver should run.
export function stepAttachment(s, input, world, dt, pressed, headFrame) {
  const c = s.climbing;
  if (!c || !(dt > 0)) return null;
  const invalid = c.kind === 'tree' ? c.tree.down || c.collider?.maxY < -1e5
    : !follow(c, world) || (c.grip += dt) > 4;
  if (pressed || invalid) {
    const outward = Math.atan2(Math.cos(c.angle), Math.sin(c.angle));
    const heading = pressed ? world.squirrelJumpHeading?.(outward) ?? outward : s.heading;
    detach(s, pressed, heading);
    return null;
  }
  const before = c.height, vertical = input.forward - input.backward;
  c.height = clamp(c.height + vertical * (input.boost ? 3.8 : 2.6) * dt, 0.08, c.max);
  c.angle += input.turn * 1.8 * dt;
  if (c.height <= 0.08 && vertical < 0) { detach(s, false); return null; }
  if (vertical) c.down = vertical < 0;
  const movement = Math.abs(c.height - before) + Math.abs(input.turn) * radiusOf(c) * dt;
  s.speed = Math.abs(c.height - before) / dt;
  s.phase = (s.phase + movement / 0.4) % 1;
  const perched = placeAttachment(s, headFrame);
  return { perched, down: c.down, movement: Math.min(1, movement / dt / 2.6) };
}
export function syncAttachment(s, world, headFrame) {
  if (s.climbing?.kind !== 'person') return;
  if (follow(s.climbing, world)) placeAttachment(s, headFrame);
  else detach(s, false);
}
