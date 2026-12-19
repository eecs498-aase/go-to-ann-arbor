import * as THREE from 'three/webgpu';
import { Fn, If, Loop, uniform, uniformArray, vec2, vec3, vec4, float, abs, max, min, sin, fract, length, smoothstep, mix, atan, color, positionLocal, positionGeometry, modelWorldMatrix } from 'three/tsl';
import { random, log } from '../lamp-game.js';
import { TIER, XBOX } from './device-tier.js';

// What a hit does to a building (controllers.js smashWall and settleParked, main.js's blasts): anything heavy and fast
// enough, by the energy it brings (half its mass times its speed into the wall squared), or a blast near enough. Each
// wall takes so much before it shows it, by what it's made of: a house's clapboard cracks under a car at about 25 mph
// and breaks open at about 35, brick and stone take more, a downtown block's concrete far more. Cracks spread from where
// it was hit; a hole is broken through, dark inside, its edge ragged with broken pieces of the wall and its rubble at
// the foot of the wall; a blast scorches the wall black. Hit again near a hole, the hole grows. A house, garage or shed
// that's taken enough (a tow truck or a semi at speed does it at once, a car in a few hard hits) comes down: its walls
// and roof fold down and out into a heap of its own pieces, leaning the way it was pushed, under a cloud of dust, and
// it's no longer in the way. A downtown block, a church or a landmark never comes down. Nothing of it is kept for the
// next play.
//
// The coming down is drawn by the houses' own materials (houses.js, and the shadows' stand-ins: scene-culling.js),
// whose corners inside a fallen house's box are moved down and out as it falls (collapseNode): each fallen house is
// three numbers' worth of uniforms, not a copy of its model.

const LEAN = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const MAX_HOLES = LEAN ? 24 : 56, MAX_CRACKS = LEAN ? 24 : 56, MAX_SCORCH = LEAN ? 16 : 32, MAX_RUBBLE = LEAN ? 600 : 1800;
// how much each wall takes (J) before it cracks, before it's broken open, and in all before it comes down (for a house
// of 100 m²: a bigger one takes more)
const WALLS = {
  siding: { crack: 45e3, hole: 120e3, down: 1.4e6 },
  shake: { crack: 45e3, hole: 120e3, down: 1.4e6 },
  stucco: { crack: 60e3, hole: 170e3, down: 2.2e6 },
  brick: { crack: 80e3, hole: 230e3, down: 3e6 },
  stone: { crack: 120e3, hole: 330e3, down: 4.5e6 },
  block: { crack: 150e3, hole: 420e3, down: Infinity }
};
// the energy a car's tank going up brings to a wall right beside it (J)
const BLAST_J = 600e3;

// ---- Fallen houses, for the houses' materials (collapseNode) -------------------------------------------------------
// Each: [cx, cz, cos, sin] its box's middle and turn, [half length + margin, half width + margin, ground, how far down
// it's come 0..1], [lean x, lean z, seed, height]
const MAX_DOWN = 40;
const downValues = Array.from({ length: MAX_DOWN * 3 }, () => new THREE.Vector4());
const downArray = uniformArray(downValues, 'vec4');
const downCount = uniform(0, 'int');
let collapse = null;
// The position a house's corner is drawn at, moved down and out if it's in a house that's come down (positionNode)
function collapseNode() {
  if (collapse) return collapse;
  collapse = Fn(() => {
    const wp = modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz;
    const off = vec3(0.0).toVar();
    If(downCount.greaterThan(0), () => {
      Loop(downCount, ({ i }) => {
        const k = i.mul(3);
        const A = downArray.element(k), B = downArray.element(k.add(1)), C = downArray.element(k.add(2));
        const dx = wp.x.sub(A.x), dz = wp.z.sub(A.y);
        const u = dx.mul(A.z).add(dz.mul(A.w)), v = dz.mul(A.z).sub(dx.mul(A.w));
        If(abs(u).lessThan(B.x).and(abs(v).lessThan(B.y)).and(B.w.greaterThan(0.0)), () => {
          const t = B.w, H = max(C.w, 2.0);
          const h = max(wp.y.sub(B.z), 0.0), hn = min(h.div(H), 1.0);
          const edge = max(abs(u).div(B.x), abs(v).div(B.y));
          const n1 = fract(sin(dx.mul(12.9898).add(dz.mul(78.233)).add(h.mul(37.719)).add(C.z)).mul(43758.5453));
          const n2 = fract(sin(dx.mul(39.3468).add(dz.mul(11.135)).add(h.mul(83.155)).add(C.z)).mul(24634.6345));
          const n3 = fract(sin(dx.mul(73.156).add(dz.mul(52.235)).add(h.mul(9.151)).add(C.z)).mul(12345.6789));
          // down into a heap highest in the middle, its storeys stacked in the order they stood, ragged
          const heap = float(0.3).add(float(1.0).sub(edge).mul(min(H.mul(0.22), 1.7)));
          const dy = hn.mul(heap).add(n1.sub(0.5).mul(0.7).mul(hn)).sub(h).mul(t);
          // and out: the walls falling away from its middle, the whole of it leaning the way it was pushed, crumpled
          const r = max(length(vec2(dx, dz)), 0.5);
          const spread = h.mul(0.32).mul(t);
          const lean = h.mul(0.45).mul(t);
          off.assign(vec3(
            dx.div(r).mul(spread).add(C.x.mul(lean)).add(n2.sub(0.5).mul(0.9).mul(t).mul(hn)),
            dy,
            dz.div(r).mul(spread).add(C.y.mul(lean)).add(n3.sub(0.5).mul(0.9).mul(t).mul(hn))
          ));
        });
      });
    });
    return positionLocal.add(off);
  })();
  return collapse;
}
// (laid on a material: houses.js's, scene-culling.js's shadow stand-ins)
function collapsible(mat) {
  if (mat && !mat.positionNode) mat.positionNode = collapseNode();
  return mat;
}

// The nearest point of a building's outline to (x, z), and its wall's outward normal there (toward (x, z), or away
// from its middle when (x, z) is inside it); `hint` (nx, nz) breaks a tie
function wallPoint(c, x, z, hnx = 0, hnz = 0, out = {}) {
  let ring = c.polygon?.outer;
  if (!ring && c.obb) {
    const o = c.obb, ux = o.cs, uz = -o.sn, vx = o.sn, vz = o.cs;
    ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: o.cx + ux * o.hx * b + vx * o.hz * a, z: o.cz + uz * o.hx * b + vz * o.hz * a }));
  }
  if (!ring) ring = [{ x: c.minX, z: c.minZ }, { x: c.maxX, z: c.minZ }, { x: c.maxX, z: c.maxZ }, { x: c.minX, z: c.maxZ }];
  let best = Infinity, bx = x, bz = z, ex = 1, ez = 0, mx = 0, mz = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    mx += a.x / n; mz += a.z / n;
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    if (L2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
    const px = a.x + dx * t, pz = a.z + dz * t, d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < best) { best = d; bx = px; bz = pz; ex = dx; ez = dz; }
  }
  const L = Math.hypot(ex, ez) || 1;
  let nx = ez / L, nz = -ex / L;
  // (outward: away from its middle, or the way the hit came from)
  const away = (bx - mx) * nx + (bz - mz) * nz, hinted = hnx * nx + hnz * nz;
  if (Math.abs(hinted) > 0.3 ? hinted < 0 : away < 0) { nx = -nx; nz = -nz; }
  out.x = bx; out.z = bz; out.nx = nx; out.nz = nz; out.d = Math.sqrt(best);
  return out;
}

// `ground(x, z)`: the ground's height; `near(x, z, r)`: the colliders round a point (controllers.js nearColliders);
// `debris`: the pieces a wall throws (wall-debris.js); `fx`: dust (explosions.js); `cue(kind, at, i)`: a sound;
// `onDamage(kind, c, at)`: a hole broken ('hole') or a house come down ('down'), for main.js to answer
function createBuildingDamage(scene, { ground = () => 0, near = () => [], debris = null, fx = null, cue = null, onDamage = null } = {}) {
  for (const old of scene.children.filter((c) => c.name === 'BuildingDamage')) {
    scene.remove(old);
    old.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  }
  const group = new THREE.Group();
  group.name = 'BuildingDamage';
  scene.add(group);
  downCount.value = 0;

  // ---- holes: a ragged dark opening facing out of the wall (+z), darkest deep in the middle -------------------------
  const holeShape = new THREE.Shape();
  for (let i = 0, n = 22; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 0.72 + 0.28 * Math.abs(Math.sin(i * 2.7 + 1.3)) * (i % 2 ? 1 : 0.6);
    if (i === 0) holeShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else holeShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const holeGeo = new THREE.ShapeGeometry(holeShape);
  const holeMat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  holeMat.colorNode = mix(color(0x060504), color(0x2c251e), smoothstep(0.35, 1.0, length(positionGeometry.xy)));
  const holes = pool('BuildingHoles', holeGeo, holeMat, MAX_HOLES);

  // ---- cracks: thin dark lines running out from where it was hit, and a ring of them round it --------------------
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const crackMat = new THREE.MeshStandardNodeMaterial({ color: 0x15120f, roughness: 1, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  {
    const q = positionGeometry.xy.mul(2.0), r = length(q), a = atan(q.y, q.x);
    const radial = smoothstep(0.1, 0.0, abs(sin(a.mul(5.0).add(sin(r.mul(7.0).add(a.mul(3.0))).mul(0.7))))).mul(float(1.0).sub(smoothstep(0.55, 1.0, r)));
    const ring = smoothstep(0.035, 0.0, abs(r.sub(0.42).sub(sin(a.mul(9.0)).mul(0.05)))).mul(0.8);
    crackMat.opacityNode = max(radial, ring).mul(float(1.0).sub(smoothstep(0.85, 1.0, r))).mul(0.9);
  }
  const cracks = pool('BuildingCracks', planeGeo, crackMat, MAX_CRACKS);

  // ---- a blast's scorch on the wall -----------------------------------------------------------------------------
  const burnMat = new THREE.MeshStandardNodeMaterial({ color: 0x0c0b0a, roughness: 1, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  {
    const q = positionGeometry.xy.mul(2.0), r = length(q), a = atan(q.y, q.x);
    burnMat.opacityNode = smoothstep(1.0, 0.25, r.add(sin(a.mul(7.0)).mul(0.1)).add(sin(a.mul(3.0).add(1.7)).mul(0.08))).mul(0.85);
  }
  const burns = pool('BuildingScorch', planeGeo, burnMat, MAX_SCORCH);

  // ---- rubble: pieces of the wall lying where they fell, at the foot of a hole or heaped where a house stood -------
  const rubbleMat = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  const rubble = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), rubbleMat, MAX_RUBBLE);
  rubble.name = 'BuildingRubble';
  rubble.frustumCulled = false;
  rubble.castShadow = true;
  rubble.receiveShadow = true;
  rubble.count = 0;
  const col = new THREE.Color();
  for (let i = 0; i < MAX_RUBBLE; i++) rubble.setColorAt(i, col.set(0x888888));
  group.add(rubble);
  let rubbleCursor = 0, rubbleN = 0;

  function pool(name, geo, mat, max) {
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, max, slots: Array.from({ length: max }, () => ({ owner: null, x: 0, y: 0, z: 0, nx: 0, nz: 1, w: 0, h: 0, roll: 0 })), cursor: 0 };
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qr = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  function draw(P, i) {
    const s = P.slots[i];
    if (!s.owner) P.mesh.setMatrixAt(i, zero);
    else {
      q.setFromAxisAngle(Y, Math.atan2(s.nx, s.nz)).multiply(qr.setFromAxisAngle(Z, s.roll));
      P.mesh.setMatrixAt(i, m4.compose(pos.set(s.x, s.y, s.z), q, sc.set(s.w, s.h, 1)));
    }
    P.mesh.count = Math.max(P.mesh.count, i + 1);
    P.mesh.instanceMatrix.needsUpdate = true;
  }
  function place(P, owner, x, y, z, nx, nz, w, h, lift) {
    const i = P.cursor;
    P.cursor = (P.cursor + 1) % P.max;
    Object.assign(P.slots[i], { owner, x: x + nx * lift, y, z: z + nz * lift, nx, nz, w, h, roll: random() * Math.PI * 2 });
    draw(P, i);
    return P.slots[i];
  }
  function clearOwner(P, owner) {
    for (let i = 0; i < P.max; i++) if (P.slots[i].owner === owner) { P.slots[i].owner = null; draw(P, i); }
  }

  // the colours of a wall's broken pieces
  const PIECES = {
    siding: (w) => [w?.hex ?? 0xd8d4c6, 0xf2f0ea, 0x7a6a55], shake: (w) => [w?.hex ?? 0x8a6f52, 0x6e5840, 0xf2f0ea],
    stucco: (w) => [w?.hex ?? 0xd6cdb8, 0xb8b2a6, 0x9a948a], brick: (w) => [w?.hex ?? 0x8a4a3a, 0x7a3f33, 0xb8b2a6],
    stone: (w) => [w?.hex ?? 0xa8a296, 0x8f897d, 0xb8b2a6], block: () => [0xb9b6ae, 0xa7a49c, 0x8a4a3a, 0xc6c3bb]
  };
  const shade = (hex, k) => col.set(hex).multiplyScalar(k).getHex();
  // `n` pieces of `wall` lying round (x, z), spread `r` m (out along (nx, nz) more than back), up to `hi` m high
  function heap(x, z, nx, nz, n, r, wall, hi = 0.25, mound = 0) {
    const tints = (PIECES[wall?.look] || PIECES.block)(wall);
    for (let k = 0; k < n; k++) {
      const a = random() * Math.PI * 2, d = Math.sqrt(random()) * r;
      let px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (nx || nz) { const out = Math.abs((px - x) * nx + (pz - z) * nz); px = x + (px - x) * 0.6 + nx * out * 0.6; pz = z + (pz - z) * 0.6 + nz * out * 0.6; }
      const s = 0.12 + random() ** 2 * 0.55;
      const up = mound ? mound * (1 - d / r) * random() : random() * hi;
      pos.set(px, ground(px, pz) + s * 0.25 + up, pz);
      q.setFromEuler(_e.set((random() - 0.5) * 1.2, random() * Math.PI * 2, (random() - 0.5) * 1.2));
      sc.set(s * (0.8 + random() * 1.6), s * (0.35 + random() * 0.5), s * (0.8 + random()));
      rubble.setMatrixAt(rubbleCursor, m4.compose(pos, q, sc));
      rubble.setColorAt(rubbleCursor, col.set(shade(tints[Math.floor(random() * tints.length)], 0.7 + random() * 0.45)));
      rubbleCursor = (rubbleCursor + 1) % MAX_RUBBLE;
      rubbleN = Math.min(MAX_RUBBLE, rubbleN + 1);
    }
    rubble.count = rubbleN;
    rubble.instanceMatrix.needsUpdate = true;
    if (rubble.instanceColor) rubble.instanceColor.needsUpdate = true;
  }

  // ---- each building's record --------------------------------------------------------------------------------
  const records = new WeakMap();
  const recordOf = (c) => {
    let r = records.get(c);
    if (!r) records.set(c, (r = { taken: 0, holes: [], at: -Infinity, down: null }));
    return r;
  };
  const strengthOf = (c) => {
    const w = WALLS[c.wall?.look] || WALLS.block, H = c.house;
    if (!H) return { crack: w.crack, hole: w.hole, down: Infinity };
    const area = Math.max(20, H.L * H.W), k = Math.min(3, Math.max(0.4, area / 100));
    return H.garage ? { crack: w.crack * 0.6, hole: w.hole * 0.5, down: w.down * 0.3 * k } : { crack: w.crack, hole: w.hole, down: w.down * k };
  };

  // A building hit at (x, y, z) from (nx, nz) (the way out of its wall) by `mass` kg at `speed` m/s into it; `what`:
  // 'car' the player's (whose crash already throws its pieces: controllers.js smashWall), else something else's
  function impact(c, x, y, z, nx, nz, mass, speed, what = 'car') {
    return hit(c, x, y, z, nx, nz, 0.5 * mass * speed * speed, what);
  }
  const _w = {};
  function hit(c, x, y, z, nx, nz, E, what = 'car') {
    if (!c?.wall || !(E > 0) || !(c.maxY > -1e5)) return null;
    const r = recordOf(c);
    if (r.down) return null;
    const S = strengthOf(c);
    if (E < S.crack) return null;
    const now = performance.now();
    // (one crash's several knocks a frame apart are one hit)
    if (now - r.at < 250 && E < (r.lastE || 0) * 1.3) return null;
    r.at = now; r.lastE = E;
    const w = wallPoint(c, x, z, nx, nz, _w);
    const top = c.maxY - 0.3, bottom = c.minY + 0.15;
    // the house comes down once it's taken enough in all
    r.taken += E;
    if (r.taken >= S.down && c.house) { fall(c, r, -w.nx, -w.nz); return 'down'; }
    const hy = Math.max(bottom + 0.4, Math.min(top - 0.4, y));
    if (E >= S.hole) {
      // a hole broken through, or the one beside it made bigger
      const size = Math.min(3.2, 0.55 + Math.sqrt(E / S.hole) * 0.55);
      const near = r.holes.find((h) => h.owner === c && Math.hypot(h.x - w.x, h.z - w.z) < h.w * 0.9 + 0.6 && Math.abs(h.y - hy) < h.h + 0.6);
      if (near) {
        near.w = Math.min(4, near.w + size * 0.35); near.h = Math.min(3.2, near.h + size * 0.3);
        draw(holes, holes.slots.indexOf(near));
      } else {
        const s = place(holes, c, w.x, Math.max(bottom + size * 0.45, hy), w.z, w.nx, w.nz, size * (0.9 + random() * 0.3), size * (0.75 + random() * 0.3), 0.04);
        r.holes.push(s);
        if (r.holes.length > 6) r.holes.shift();
      }
      // its broken edge and the pieces at the foot of the wall
      heap(w.x + w.nx * 0.5, w.z + w.nz * 0.5, w.nx, w.nz, Math.round(14 + size * 10), 1 + size * 0.7, c.wall, 0.2);
      if (what !== 'car') debris?.smash(w.x, ground(w.x, w.z), w.z, w.nx, w.nz, Math.min(1, E / S.hole / 3), c.wall);
      fx?.dust(w.x + w.nx, hy, w.z + w.nz, 3 + size, dustOf(c.wall), 10);
      onDamage?.('hole', c, w);
      log(`[buildings] a hole broken in a ${c.wall.look} wall (${Math.round(E / 1000)} kJ)`);
    } else {
      place(cracks, c, w.x, hy, w.z, w.nx, w.nz, 1.2 + E / S.crack * 0.5, 1.2 + E / S.crack * 0.4, 0.03);
      heap(w.x + w.nx * 0.4, w.z + w.nz * 0.4, w.nx, w.nz, 5, 0.8, c.wall, 0.05);
    }
    return 'hit';
  }

  const dustOf = (wall) => (wall?.look === 'brick' ? 0x8f6f5e : wall?.look === 'block' ? 0xa8a49b : 0x9d968a);

  // A blast at (x, y, z), `power` 1 a car's tank: the walls near it scorched, cracked and broken, by how near they are
  function blast(x, y, z, power = 1) {
    const R = 12 * Math.sqrt(power);
    for (const c of near(x, z, R)) {
      if (!c.wall || !(c.maxY > -1e5) || y > c.maxY + 2 || y < c.minY - 2) continue;
      const w = wallPoint(c, x, z, 0, 0, _w);
      const d = w.d;
      if (d > R) continue;
      const s = 1 - d / R;
      const hy = Math.max(c.minY + 0.6, Math.min(c.maxY - 0.6, y + 0.6));
      // the scorch of it, on a wall right beside it
      if (d < 5) place(burns, c, w.x, hy + 0.4, w.z, w.nx, w.nz, (3 + random()) * Math.sqrt(power) * (1 - d / 7), (2.6 + random()) * Math.sqrt(power) * (1 - d / 7), 0.05);
      hit(c, w.x, hy, w.z, w.nx, w.nz, BLAST_J * power * s * s, 'blast');
    }
  }

  // ---- a house coming down ----------------------------------------------------------------------------------------
  const falling = [];
  let downs = 0;
  function fall(c, r, lx, lz) {
    const H = c.house;
    if (downs >= MAX_DOWN) { log('[buildings] too many houses down already: this one stands'); return; }
    const slot = downs++;
    const g = c.minY, top = Math.max(2.5, c.maxY - g);
    const ll = Math.hypot(lx, lz) || 1;
    downValues[slot * 3].set(H.cx, H.cz, H.ax, H.az);
    downValues[slot * 3 + 1].set(H.L / 2 + 0.9, H.W / 2 + 0.9, g, 0.0001);
    downValues[slot * 3 + 2].set(lx / ll, lz / ll, random() * 50, top);
    downCount.value = downs;
    r.down = { slot, t: 0 };
    falling.push(r);
    // no longer in the way, nor anything's to stand on (as a felled pole is: knockdowns.js)
    r.maxY = c.maxY;
    c.maxY = -1e6;
    clearOwner(holes, c); clearOwner(cracks, c); clearOwner(burns, c);
    // its pieces thrown, its dust, its heap and the sound of it
    const big = Math.max(H.L, H.W);
    debris?.collapse(H.cx, g, H.cz, big, top, c.wall);
    fx?.dust(H.cx, g + top * 0.3, H.cz, big + 6, dustOf(c.wall), 60);
    later.push({ t: 0.9, run: () => fx?.dust(H.cx + lx * 2, g + 1, H.cz + lz * 2, big + 8, dustOf(c.wall), 40) });
    later.push({ t: 1.6, run: () => heap(H.cx, H.cz, 0, 0, Math.round(Math.min(260, 50 + H.L * H.W * 1.1)), big * 0.55 + 1, c.wall, 0, Math.min(1.6, top * 0.2)) });
    cue?.('collapse', { x: H.cx, y: g + 2, z: H.cz }, 1);
    onDamage?.('down', c, { x: H.cx, z: H.cz });
    log(`[buildings] a ${H.garage ? 'garage' : 'house'} comes down (${Math.round(r.taken / 1000)} kJ in all)`);
  }

  const later = [];
  function update(dt) {
    for (let k = later.length - 1; k >= 0; k--) {
      if ((later[k].t -= dt) > 0) continue;
      const job = later[k];
      later.splice(k, 1);
      job.run();
    }
    for (let k = falling.length - 1; k >= 0; k--) {
      const r = falling[k], d = r.down;
      d.t = Math.min(1, d.t + dt / 2.4);
      // slow to give, then down all at once, and settling
      const e = d.t < 0.15 ? d.t / 0.15 * 0.04 : 0.04 + 0.96 * (1 - (1 - (d.t - 0.15) / 0.85) ** 3);
      downValues[d.slot * 3 + 1].w = Math.max(0.0001, e);
      if (d.t >= 1) falling.splice(k, 1);
    }
  }

  // Everything back as it was (Reset game: main.js): the holes, cracks, scorch and rubble gone, the houses standing
  function reset(colliders = []) {
    for (const P of [holes, cracks, burns]) { for (let i = 0; i < P.max; i++) P.slots[i].owner = null; P.mesh.count = 0; P.cursor = 0; }
    rubble.count = rubbleN = rubbleCursor = 0;
    for (const c of colliders) {
      const r = records.get(c);
      if (r?.down && c.maxY < -1e5) c.maxY = r.maxY ?? c.maxY;
      records.delete(c);
    }
    downs = 0; downCount.value = 0; falling.length = 0; later.length = 0;
  }

  return { impact, hit, blast, update, reset, wallPoint };
}

const _e = new THREE.Euler();

export { createBuildingDamage, collapseNode, collapsible, wallPoint, WALLS };
