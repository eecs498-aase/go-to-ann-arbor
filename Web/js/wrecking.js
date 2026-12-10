// Wrecking downtown buildings and building new ones in their place (docs/wrecking-design.md).
// A car driven hard into a downtown building (controllers.js smashWall, a 'block' collider that knows its `building`
// record, buildings.js) wears it down; bigger buildings take more hits. When it gives out it comes down: its
// triangles in the merged chunk (building-footprints.js `wreck` range of the index) are folded to nothing, so the
// walls, roof and shadow go together, its collider is taken out of the player's colliders and a burst of its wall is
// thrown about. On foot in the empty lot, get-in says Build here: a new building rises on the old outline, solid,
// and can be wrecked again.
import * as THREE from 'three/webgpu';
import { log, random } from '../lamp-game.js';
import { polygonContains } from './building-collision.js';

// how many points of damage a building takes: its volume, kept to 3..14 (a hard 25 mph hit does 1, 55 mph 3)
const hitPoints = (b) => {
  const area = (b.maxX - b.minX) * (b.maxZ - b.minZ);
  return Math.max(3, Math.min(14, Math.round(area * (b.height || 8) / 4000)));
};
const FACADES = [0x8e4a38, 0x9a5240, 0xb9b6ae, 0xc6c3bb, 0x6b5a4a, 0xa77d5c, 0x5a6470];

// `addColliders` / `removeColliders`: main.js's, which keep every player's collider cells in step
function createWrecking({ scene, cm, notice, addColliders, removeColliders }) {
  const damage = new Map(); // building record -> points of damage taken
  const lots = []; // { polygons, ground, minGround, built: Mesh | null }
  const group = new THREE.Group();
  group.name = 'WreckingBuilt';
  scene.add(group);

  const colliders = new Map(); // building record -> its colliders (gathered on its first hit)
  const collidersOf = (record) => {
    if (!colliders.has(record)) colliders.set(record, cm.colliders.filter((c) => c.building === record));
    return colliders.get(record);
  };

  function hide(record) {
    if (record.builtMesh) { record.builtMesh.removeFromParent(); record.builtMesh.geometry.dispose(); return; }
    const w = record.wreck, mesh = record.detailChunk;
    const index = mesh?.geometry?.index;
    if (!w || !index) { log('[wrecking] no mesh range for this building'); return; }
    index.array.fill(0, w.start, w.end); // every triangle on one vertex: nothing drawn, nothing cast
    index.needsUpdate = true;
  }

  function collapse(record, at, strength) {
    hide(record);
    removeColliders(collidersOf(record));
    colliders.delete(record);
    // the wall thrown out all round, not only where it was hit
    const cx = (record.minX + record.maxX) / 2, cz = (record.minZ + record.maxZ) / 2;
    const g = at.y ?? record.ground ?? 0;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + random();
      const r = Math.min(record.maxX - record.minX, record.maxZ - record.minZ) * 0.4;
      cm.wallDebris?.smash(cx + Math.sin(a) * r, g, cz + Math.cos(a) * r, Math.sin(a), Math.cos(a), 1, { look: 'block' });
    }
    cm.onWallSmash?.({ x: at.x, y: g + 0.8, z: at.z }, 1, true);
    lots.push({ polygons: record.polygons, ground: record.ground ?? g, minGround: record.minGround ?? g, built: null,
      minX: record.minX, maxX: record.maxX, minZ: record.minZ, maxZ: record.maxZ });
    damage.delete(record);
    notice('Building down · on foot in the lot, Build here', 3);
    log(`[wrecking] building at ${Math.round(cx)}, ${Math.round(cz)} came down`);
  }

  // controllers.js smashWall: a hard hit on collider `c`
  function hit(c, strength, at) {
    const record = c.building;
    if (!record) return;
    const taken = (damage.get(record) || 0) + 1 + 2 * strength;
    const hp = hitPoints(record);
    if (taken >= hp) { collapse(record, at, strength); return; }
    damage.set(record, taken);
    notice(`Building ${Math.round((taken / hp) * 100)}% wrecked`, 1.2);
  }

  // the empty lot (x, z) stands in, or null
  function lotAt(x, z) {
    for (const l of lots) {
      if (l.built || x < l.minX || x > l.maxX || z < l.minZ || z > l.maxZ) continue;
      if (l.polygons.some((p) => polygonContains(p, x, z))) return l;
    }
    return null;
  }

  // a new building on the lot's outline: 2 to 6 storeys, its own facade colour, solid and wreckable
  function build(lot) {
    const height = 7 + Math.floor(random() * 5) * 3.5;
    const color = FACADES[Math.floor(random() * FACADES.length)];
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    const base = Math.min(lot.minGround, lot.ground) - 0.4, top = lot.ground + height;
    const geos = [];
    for (const polygon of lot.polygons) {
      const shape = new THREE.Shape(polygon.outer.map((p) => new THREE.Vector2(p.x, -p.z)));
      for (const h of polygon.holes || []) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.z))));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: top - base, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2); // the shape's (x, -z) on the ground, extruded up
      geo.translate(0, base, 0);
      geos.push(geo);
    }
    const record = { polygons: lot.polygons, height, ground: lot.ground, minGround: lot.minGround,
      minX: lot.minX, maxX: lot.maxX, minZ: lot.minZ, maxZ: lot.maxZ };
    const mesh = new THREE.Mesh(geos[0], material);
    for (let i = 1; i < geos.length; i++) mesh.add(new THREE.Mesh(geos[i], material));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'WreckingBuilding';
    group.add(mesh);
    record.builtMesh = mesh;
    lot.built = mesh;
    const made = lot.polygons.map((polygon) => {
      const xs = polygon.outer.map((p) => p.x), zs = polygon.outer.map((p) => p.z);
      return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs),
        minY: lot.minGround, maxY: top, polygon, wall: { look: 'block' }, building: record };
    });
    colliders.set(record, made);
    addColliders(made);
    // its lot taken again once this one is wrecked (collapse pushes a fresh one)
    lots.splice(lots.indexOf(lot), 1);
    notice(`Built · ${Math.round(height / 3.5)} storeys`, 2);
    log(`[wrecking] built ${height} m at ${Math.round((lot.minX + lot.maxX) / 2)}, ${Math.round((lot.minZ + lot.maxZ) / 2)}`);
  }

  // on foot: Build here, and step the player out to the lot's edge so the new walls don't close round them
  function buildHere(p) {
    const lot = lotAt(p.position.x, p.position.z);
    if (!lot) return false;
    const cx = (lot.minX + lot.maxX) / 2, cz = (lot.minZ + lot.maxZ) / 2;
    let dx = p.position.x - cx, dz = p.position.z - cz;
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    let x = p.position.x, z = p.position.z;
    for (let i = 0; i < 400 && lot.polygons.some((poly) => polygonContains(poly, x, z)); i++) { x += dx * 0.5; z += dz * 0.5; }
    build(lot);
    cm.teleportActiveTo(x + dx * 1.5, z + dz * 1.5, Math.atan2(-dx, -dz));
    return true;
  }

  function dispose() {
    group.removeFromParent();
    group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }

  return { hit, lotAt, buildHere, dispose };
}

export { createWrecking };
