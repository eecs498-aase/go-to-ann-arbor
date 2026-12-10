// Wrecking buildings and houses, and building new ones in their place (docs/wrecking-design.md).
// A car driven hard into a downtown building or a house (controllers.js smashWall, a collider that knows its
// `building` record, buildings.js) wears it down; bigger buildings take more hits. When it gives out it comes down:
// - a downtown building's triangles in its merged chunk (building-footprints.js `wreck`, a range of the index) are
//   folded to nothing, so its walls, roof and shadow go together;
// - a house is taken out of its streamed square, which is built again without it (houses.js `stream.remove`);
// its colliders go and a burst of its wall is thrown about. On foot in an empty lot, get-in says Build here: one new
// building rises over that lot and every empty lot next to it (a row of wrecked houses becomes one block), solid, and
// can be wrecked again.
import * as THREE from 'three/webgpu';
import { log, random } from '../lamp-game.js';
import { polygonContains } from './building-collision.js';

// how many points of damage a building takes: its volume, kept to 3..14 (a hard 25 mph hit does 1, 55 mph 3)
const hitPoints = (b) => {
  const area = (b.maxX - b.minX) * (b.maxZ - b.minZ);
  return Math.max(3, Math.min(14, Math.round(area * (b.height || 8) / 4000)));
};
// empty lots this close (m, between their bounds) are built over as one
const JOIN = 6;
const FACADES = [0x8e4a38, 0x9a5240, 0xb9b6ae, 0xc6c3bb, 0x6b5a4a, 0xa77d5c, 0x5a6470];

// the convex hull of points {x, z} (monotone chain), counter-clockwise
function hull(points) {
  const p = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
const bounds = (pts) => {
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
};
const near = (a, b, d) => a.minX - d <= b.maxX && b.minX - d <= a.maxX && a.minZ - d <= b.maxZ && b.minZ - d <= a.maxZ;

// `addColliders` / `removeColliders`: main.js's, which keep every player's collider cells in step.
// `houseStream`: houses.js streamHouses' stream, whose `remove` takes a house out of its square.
function createWrecking({ scene, cm, notice, addColliders, removeColliders, houseStream = null }) {
  const damage = new Map(); // building record -> points of damage taken
  const lots = []; // the empty lots: { polygons, ground, minGround, minX, maxX, minZ, maxZ }
  const group = new THREE.Group();
  group.name = 'WreckingBuilt';
  scene.add(group);

  const colliders = new Map(); // building record -> its colliders (gathered on its first hit)
  const collidersOf = (record) => {
    if (!colliders.has(record)) colliders.set(record, cm.colliders.filter((c) => c.building === record));
    return colliders.get(record);
  };

  // takes the building out of the picture; false if it couldn't be
  function hide(record) {
    if (record.builtMesh) {
      record.builtMesh.removeFromParent();
      record.builtMesh.traverse((o) => o.geometry?.dispose());
      return true;
    }
    if (record.wreck) {
      const index = record.detailChunk?.geometry?.index;
      if (!index?.array) return false;
      index.array.fill(0, record.wreck.start, record.wreck.end); // every triangle on one vertex: nothing drawn or cast
      index.needsUpdate = true;
      return true;
    }
    return !!houseStream?.remove?.(record);
  }

  function collapse(record, at, wall) {
    if (!hide(record)) { log('[wrecking] could not take this building out of the scene'); return; }
    removeColliders(collidersOf(record));
    colliders.delete(record);
    damage.delete(record);
    // the wall thrown out all round, not only where it was hit
    const cx = (record.minX + record.maxX) / 2, cz = (record.minZ + record.maxZ) / 2;
    const g = at.y ?? record.ground ?? 0;
    const r = Math.min(record.maxX - record.minX, record.maxZ - record.minZ) * 0.4;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + random();
      cm.wallDebris?.smash(cx + Math.sin(a) * r, g, cz + Math.cos(a) * r, Math.sin(a), Math.cos(a), 1, wall);
    }
    cm.onWallSmash?.({ x: at.x, y: g + 0.8, z: at.z }, 1, wall.look !== 'siding' && wall.look !== 'shake');
    lots.push({ polygons: record.polygons, ground: record.ground ?? g, minGround: record.minGround ?? g,
      minX: record.minX, maxX: record.maxX, minZ: record.minZ, maxZ: record.maxZ });
    notice('Building down · on foot in the lot, Build here', 3);
    log(`[wrecking] building at ${Math.round(cx)}, ${Math.round(cz)} came down (${lots.length} empty lots)`);
  }

  // controllers.js smashWall: a hard hit on collider `c`
  function hit(c, strength, at) {
    const record = c.building;
    if (!record) return;
    const taken = (damage.get(record) || 0) + 1 + 2 * strength;
    const hp = hitPoints(record);
    if (taken >= hp) { collapse(record, at, c.wall); return; }
    damage.set(record, taken);
    notice(`Building ${Math.round((taken / hp) * 100)}% wrecked`, 1.2);
  }

  // the empty lot (x, z) stands in, or null
  function lotAt(x, z) {
    for (const l of lots) {
      if (x < l.minX || x > l.maxX || z < l.minZ || z > l.maxZ) continue;
      if (l.polygons.some((p) => polygonContains(p, x, z))) return l;
    }
    return null;
  }

  // the lot and every empty lot joined to it, one next to another
  function joined(lot) {
    const set = [lot];
    for (let i = 0; i < set.length; i++) {
      for (const l of lots) if (!set.includes(l) && near(set[i], l, JOIN)) set.push(l);
    }
    return set;
  }

  // whether outline `ring` reaches into a building still standing (any collider with a building, not these lots')
  function crowds(ring) {
    const b = bounds(ring), poly = { outer: ring, holes: [] };
    for (const c of cm.nearColliders((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 2)) {
      if (!c.polygon || !c.building || !near(c, b, 0)) continue;
      if (c.polygon.outer.some((p) => polygonContains(poly, p.x, p.z))) return true;
      if (ring.some((p) => polygonContains(c.polygon, p.x, p.z))) return true;
    }
    return false;
  }

  // a new building over the lots: one block on their joined outline where that's clear of what's still standing,
  // else one on each lot's own; taller the bigger it is, its own facade colour, solid and wreckable
  function build(set) {
    let polygons = set.flatMap((l) => l.polygons);
    if (set.length > 1) {
      const ring = hull(polygons.flatMap((p) => p.outer));
      if (ring.length >= 3 && !crowds(ring)) polygons = [{ outer: ring, holes: [] }];
    }
    const all = polygons.flatMap((p) => p.outer), box = bounds(all);
    const area = (box.maxX - box.minX) * (box.maxZ - box.minZ);
    const storeys = 2 + Math.floor(random() * 3) + Math.min(6, Math.floor(area / 400));
    const height = storeys * 3.5;
    const ground = Math.max(...set.map((l) => l.ground)), minGround = Math.min(...set.map((l) => l.minGround));
    const material = new THREE.MeshStandardMaterial({ color: FACADES[Math.floor(random() * FACADES.length)], roughness: 0.85 });
    const base = Math.min(minGround, ground) - 0.4, top = ground + height;
    const mesh = new THREE.Group();
    mesh.name = 'WreckingBuilding';
    for (const polygon of polygons) {
      const shape = new THREE.Shape(polygon.outer.map((p) => new THREE.Vector2(p.x, -p.z)));
      for (const h of polygon.holes || []) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.z))));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: top - base, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2); // the shape's (x, -z) on the ground, extruded up
      geo.translate(0, base, 0);
      const m = new THREE.Mesh(geo, material);
      m.castShadow = m.receiveShadow = true;
      mesh.add(m);
    }
    group.add(mesh);
    const record = { polygons, height, ground, minGround, ...box, builtMesh: mesh };
    const made = polygons.map((polygon) => ({ ...bounds(polygon.outer), minY: minGround, maxY: top, polygon,
      wall: { look: 'block' }, building: record }));
    colliders.set(record, made);
    addColliders(made);
    for (const l of set) lots.splice(lots.indexOf(l), 1);
    notice(`Built · ${storeys} storeys${set.length > 1 ? ` over ${set.length} lots` : ''}`, 2);
    log(`[wrecking] built ${storeys} storeys over ${set.length} lot(s), ${polygons.length} outline(s)`);
    return polygons;
  }

  // on foot: Build here, and step the player out past the new walls so they don't close round them
  function buildHere(p) {
    const lot = lotAt(p.position.x, p.position.z);
    if (!lot) return false;
    const polygons = build(joined(lot));
    const box = bounds(polygons.flatMap((q) => q.outer));
    const cx = (box.minX + box.maxX) / 2, cz = (box.minZ + box.maxZ) / 2;
    let dx = p.position.x - cx, dz = p.position.z - cz;
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    let x = p.position.x, z = p.position.z;
    for (let i = 0; i < 400 && polygons.some((q) => polygonContains(q, x, z)); i++) { x += dx * 0.5; z += dz * 0.5; }
    cm.teleportActiveTo(x + dx * 1.5, z + dz * 1.5, Math.atan2(-dx, -dz));
    return true;
  }

  function dispose() {
    group.removeFromParent();
    group.traverse((o) => o.geometry?.dispose());
  }

  return { hit, lotAt, buildHere, dispose };
}

export { createWrecking };
