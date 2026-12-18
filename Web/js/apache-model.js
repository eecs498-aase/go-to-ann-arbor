import * as THREE from 'three/webgpu';
import { attribute, abs, step, smoothstep, mix, color, float, vec2, fract, max, clamp, texture, select } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LoftGeometry } from 'three/addons/geometries/LoftGeometry.js';
import { part } from './vehicles.js';
import { createRotorDisc } from './helicopter.js';
import { TIER, XBOX } from './device-tier.js';

// The AH-64D Apache Longbow's airframe (design.md 3, phase P5): the player's own helicopter. The police helicopter and
// the ones parked at the airport stay H145s (design.md Q4); the player's tilt pivot carries both, and `fitCraft` shows
// the one the craft taken is (airport.js dress).
//
// All of it is made here in code, no model files: a lofted, faceted fuselage with the stepped tandem cockpit (the
// gunner low in front, the pilot higher behind, flat-plate canopies), the TADS turret on the nose with its two sensor
// "ears" and the PNVS over it, the M230 in its chin turret (turned to where the gun aims: `aimGun`), the engine
// nacelles with their IR-suppressing exhausts, the stub wings with two pylons each and a rail at each tip, the Longbow
// radome on top of the mast, the slender tail boom with the flare dispensers, the fin with the tail rotor on its left,
// the low stabilator, and wheels: two mains and a tail wheel. The stores on the pylons are the loadout's
// (`setLoadout`). One material, coloured by each vertex's part: FS 34031 Helo Drab, flat, with faint panel lines,
// exhaust staining along the boom and "U.S. ARMY" on each side of it.
//
// Coordinates are the tilt pivot's (controllers.js): +z the nose, +x the left side, y up, the wheels' feet at y 0.02
// (as the H145's skids are), the main rotor's hub over the origin.

const LOW = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
const P = { PAINT: 0, GLASS: 1, DARK: 2, METAL: 3, TYRE: 4, RADOME: 5, STORE: 6, SCREEN: 7 };

// the figures other code needs (design.md 3.1, 3.4): the hub and the radome's heights, the rotors, the wheels' contact
// points [across, along] for landing (controllers.js helicopterFloor), the rotor's reach for flying into things, the
// chase camera's distance and height (far and high enough to see the whole aircraft and look over its radome)
const APACHE = {
  hub: [0, 3.9, 0],
  tailHub: [0.26, 3.35, -9.05],
  contacts: [[0, 0], [-1.05, 1.75], [1.05, 1.75], [0, -8.35], [0, -4.2]],
  // the pilot's eye in the back seat, for the cockpit view (cameras.js)
  eye: [0, 2.7, 1.7],
  contactReach: 9,
  rotorRadius: 6,
  exitSide: 3.2,
  exitEnd: 10.5,
  chaseDistance: 15.5,
  chaseHeight: 6.2,
  cameraTarget: 2.1
};
// the main rotor (7.3 m blades, 4 of them) and the tail rotor, as helicopter.js createRotorDisc draws them; no painted
// tips (tipPaint past the tip)
const MAIN = { blades: 4, inner: 0.4, tip: 7.3, gripTo: 0.95, gripChord: 0.24, chord: 0.53, thickness: 0.07, tipPaint: 99, coning: 0.035 };
const TAIL = { blades: 4, inner: 0.14, tip: 1.4, gripTo: 0, gripChord: 0.25, chord: 0.25, thickness: 0.04, tipPaint: 99, coning: 0 };

// --- geometry helpers ----------------------------------------------------------------------------------------------------

// A cross-section at z from its right half, bottom to top ([x, y] pairs, the last on the middle line), mirrored, in
// the winding helicopter.js's lofts use
function section(z, right) {
  const R = right.map(([x, y]) => new THREE.Vector3(x, y, z));
  const L = R.slice(0, -1).reverse().map((p) => new THREE.Vector3(-p.x, p.y, p.z));
  return [new THREE.Vector3(0, right[0][1], z), ...R, ...L].reverse();
}
// a faceted box-like section: flat sides, chamfered top and bottom corners (the Apache's angular fuselage)
const boxy = (z, hw, bot, top, k = 0.28) => {
  const h = top - bot;
  return section(z, [[hw * 0.62, bot], [hw, bot + h * k * 0.7], [hw, top - h * k], [hw * 0.58, top], [0, top]]);
};
// a canopy's section: a flat-plate frustum, `base` its sill, `top` its roof
const pane = (z, hw, base, top, roof) => section(z, [[hw, base], [hw * 0.97, base + (top - base) * 0.5], [roof, top], [0, top]]);
// an airfoil-ish section (fins, the stabilator) in the plane at height y, from leading edge to trailing
function foil(cx, y, cz, halfT, chord, vertical = false) {
  const pts = [[0, 0.5], [halfT, 0.18], [halfT * 0.6, -0.25], [0, -0.5], [-halfT * 0.6, -0.25], [-halfT, 0.18]];
  return pts.map(([t, c]) => (vertical ? new THREE.Vector3(cx + t, y, cz + c * chord) : new THREE.Vector3(cx, y + t, cz + c * chord)));
}
// a cylinder from a to b
function rod(a, b, r, id, segs = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(r, r, len, segs);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return part(g, id);
}
const box = (w, h, d, x, y, z, id) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), id);
// a wheel turning about x
const wheel = (r, wdt, x, y, z) => part(new THREE.CylinderGeometry(r, r, wdt, 14).rotateZ(Math.PI / 2).translate(x, y, z), P.TYRE);

// --- the airframe ---------------------------------------------------------------------------------------------------------
function buildAirframeGeometry() {
  const parts = [];
  // 1. The fuselage, nose to tail: [z, half width, belly, roof]; the roof drops under each canopy
  const stations = [
    [5.05, 0.22, 1.00, 1.36],
    [4.70, 0.42, 0.88, 1.62],
    [4.10, 0.50, 0.82, 1.80],
    [3.10, 0.54, 0.78, 1.86],
    [2.85, 0.56, 0.78, 2.26],
    [1.40, 0.58, 0.80, 2.34],
    [1.05, 0.62, 0.82, 2.62],
    [-0.20, 0.64, 0.86, 2.62],
    [-1.40, 0.58, 0.95, 2.50],
    [-2.40, 0.42, 1.25, 2.38],
    [-3.40, 0.30, 1.55, 2.28],
    [-6.50, 0.24, 1.72, 2.22],
    [-8.60, 0.20, 1.80, 2.22],
    [-9.25, 0.13, 1.88, 2.18]
  ];
  parts.push(part(new LoftGeometry(stations.map(([z, hw, b, t]) => boxy(z, hw, b, t)), { capStart: true, capEnd: true }), P.PAINT));


  // 3. The TADS turret on the nose, its two sensor "ears" and their windows; the PNVS over it
  parts.push(part(new THREE.SphereGeometry(0.38, 14, 10).scale(1, 0.95, 1.05).translate(0, 1.05, 5.25), P.PAINT));
  for (const sx of [-1, 1]) {
    parts.push(part(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12).rotateZ(Math.PI / 2).translate(sx * 0.42, 1.0, 5.25), P.PAINT));
    parts.push(box(0.17, 0.17, 0.04, sx * 0.42, 1.0, 5.44, P.DARK));
  }
  parts.push(box(0.24, 0.2, 0.04, 0, 1.03, 5.62, P.DARK));
  parts.push(part(new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.5, 5.02), P.PAINT));
  parts.push(box(0.14, 0.1, 0.04, 0, 1.5, 5.18, P.DARK));

  // 4. The engine nacelles either side under the rotor, their intakes, the pylons joining them to the fuselage, and the
  // "black hole" IR-suppressing exhausts turned out at their backs
  for (const sx of [-1, 1]) {
    parts.push(part(new THREE.CylinderGeometry(0.34, 0.38, 2.5, 12).rotateX(Math.PI / 2).translate(sx * 0.9, 2.22, -0.55), P.PAINT));
    parts.push(part(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 12).rotateX(Math.PI / 2).translate(sx * 0.9, 2.22, 0.71), P.DARK));
    parts.push(box(0.5, 0.26, 2.0, sx * 0.58, 2.12, -0.5, P.PAINT));
    parts.push(part(new THREE.BoxGeometry(0.36, 0.42, 0.8).rotateY(sx * 0.45).translate(sx * 1.08, 2.22, -2.05), P.PAINT));
    parts.push(part(new THREE.BoxGeometry(0.26, 0.3, 0.05).rotateY(sx * 0.45 + sx * Math.PI / 2).translate(sx * 1.33, 2.22, -2.2), P.DARK));
  }
  // the rotor pylon over the cabin, and the static mast up through the hub to the radome
  parts.push(part(new THREE.CylinderGeometry(0.26, 0.36, 1.0, 12).translate(0, 3.1, 0), P.PAINT));
  parts.push(rod([0, 3.95, 0], [0, 4.25, 0], 0.11, P.METAL));
  // 5. The Longbow radome: the flattened "mushroom" on top of the mast
  parts.push(part(new THREE.SphereGeometry(0.62, 20, 10).scale(1, 0.42, 1).translate(0, 4.45, 0), P.RADOME));

  // 6. The stub wings, their four pylons and the wingtip rails
  for (const sx of [-1, 1]) {
    const wing = new LoftGeometry([0.55, 1.6, 2.62].map((x) => foil(sx * x, 1.62 - (x - 0.55) * 0.02, 0.55, 0.075 - x * 0.008, 1.1 - x * 0.08)).map((s) => (sx > 0 ? s : s.reverse())),
      { capStart: true, capEnd: true });
    parts.push(part(wing, P.PAINT));
    for (const x of [1.3, 2.0]) parts.push(box(0.1, 0.3, 0.62, sx * x, 1.42, 0.55, P.PAINT));
    parts.push(box(0.08, 0.12, 0.9, sx * 2.66, 1.6, 0.58, P.METAL));
  }

  // 7. The tail: the fin (swept, the tail rotor's gearbox at its top), the stabilator low at its foot, the flare
  // dispensers on the boom
  parts.push(part(new LoftGeometry([
    foil(0, 2.15, -8.75, 0.1, 1.35, true), foil(0, 3.05, -9.0, 0.09, 1.0, true), foil(0, 3.85, -9.3, 0.07, 0.72, true)
  ].map((s) => s.reverse()), { capStart: true, capEnd: true }), P.PAINT));
  parts.push(part(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 10).rotateZ(Math.PI / 2).translate(0.12, 3.35, -9.05), P.PAINT));
  parts.push(part(new LoftGeometry([-1.7, -0.6, 0, 0.6, 1.7].map((x) => foil(x, 2.02, -8.5, 0.035 * (1 - Math.abs(x) * 0.2), 0.78 - Math.abs(x) * 0.08)), { capStart: true, capEnd: true }), P.PAINT));
  if (!LOW) for (const sx of [-1, 1]) parts.push(box(0.08, 0.2, 0.36, sx * 0.27, 2.0, -5.1, P.DARK));

  // 8. The wheels: two mains on their struts and trailing arms, a tail wheel under the boom
  for (const sx of [-1, 1]) {
    parts.push(rod([sx * 0.5, 1.02, 1.95], [sx * 1.0, 0.36, 1.78], 0.07, P.METAL));
    parts.push(rod([sx * 0.55, 0.9, 1.35], [sx * 1.0, 0.36, 1.75], 0.045, P.METAL));
    parts.push(wheel(0.31, 0.2, sx * 1.08, 0.33, 1.75));
  }
  parts.push(rod([0, 1.82, -8.2], [0, 0.22, -8.35], 0.05, P.METAL));
  parts.push(wheel(0.17, 0.12, 0, 0.19, -8.35));

  // 9. Small things: the boarding handholds, the antennas on the boom
  if (!LOW) {
    for (const sx of [-1, 1]) parts.push(box(0.03, 0.03, 0.5, sx * 0.6, 1.35, 3.6, P.METAL));
    parts.push(box(0.02, 0.3, 0.12, 0, 2.38, -4.0, P.DARK));
    parts.push(box(0.02, 0.22, 0.1, 0, 2.34, -6.8, P.DARK));
  }
  return mergeGeometries(parts);
}

// The canopies, a mesh of their own (seen through from the cockpit view: attachApache setInside): the gunner's low in
// front, the pilot's stepped up behind, flat plates
function buildCanopyGeometry() {
  return mergeGeometries([
    part(new LoftGeometry([
      pane(4.78, 0.30, 1.56, 1.66, 0.18), pane(4.30, 0.47, 1.76, 2.17, 0.30), pane(3.05, 0.52, 1.82, 2.24, 0.32), pane(2.88, 0.52, 1.82, 2.22, 0.32)
    ], { capStart: true, capEnd: true }), P.GLASS),
    part(new LoftGeometry([
      pane(2.97, 0.42, 2.20, 2.30, 0.24), pane(2.55, 0.53, 2.26, 2.80, 0.32), pane(1.40, 0.55, 2.30, 2.84, 0.32), pane(1.02, 0.52, 2.40, 2.64, 0.30)
    ], { capStart: true, capEnd: true }), P.GLASS)
  ]);
}

// What the pilot sees of the cockpits from the back seat (only drawn in the cockpit view): both tubs dark inside, the
// pilot's instrument panel tipped up toward them with its two display screens, and ahead and below, low in the front
// cockpit, the gunner's seat back, shoulders and helmet
function buildCockpitGeometry() {
  const tipped = (w, h, d, x, y, z, id) => part(new THREE.BoxGeometry(w, h, d).rotateX(-0.3).translate(x, y, z), id);
  return mergeGeometries([
    // the tubs, just over the fuselage's top under each canopy
    box(0.98, 0.04, 1.45, 0, 2.36, 2.15, P.DARK),
    box(0.9, 0.04, 1.35, 0, 1.86, 3.65, P.DARK),
    // the panel and its displays
    tipped(0.8, 0.03, 0.22, 0, 2.39, 2.52, P.DARK),
    tipped(0.17, 0.012, 0.12, 0.19, 2.408, 2.515, P.SCREEN),
    tipped(0.17, 0.012, 0.12, -0.19, 2.408, 2.515, P.SCREEN),
    // the gunner
    box(0.5, 0.3, 0.08, 0, 1.97, 3.12, P.DARK),
    box(0.42, 0.1, 0.2, 0, 1.98, 3.26, P.STORE),
    part(new THREE.SphereGeometry(0.12, 12, 8).scale(1, 1.05, 1.1).translate(0, 2.09, 3.3), P.RADOME)
  ]);
}

// The M230 in its chin turret: turned by `aimGun` (its pivot under the gunner's seat)
function buildGunGeometry() {
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.2, 0.22, 0.18, 12), P.METAL),
    box(0.26, 0.24, 0.62, 0, -0.14, 0.12, P.METAL),
    rod([0, -0.16, 0.4], [0, -0.16, 1.85], 0.042, P.METAL, 6),
    rod([0, -0.16, 1.7], [0, -0.16, 1.88], 0.06, P.DARK, 8)
  ]);
}
const GUN_PIVOT = [0, 0.78, 3.35];

// The rotating hubs: the main rotor's mast, hub and blade grips (its blades are the disc), the tail rotor's hub
function buildMainHubGeometry() {
  const parts = [rod([0, -0.32, 0], [0, 0.05, 0], 0.17, P.METAL), part(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 12), P.METAL)];
  for (let b = 0; b < 4; b++) parts.push(part(new THREE.BoxGeometry(0.9, 0.08, 0.2).translate(0.75, 0, 0).rotateY(b * Math.PI / 2), P.METAL));
  return mergeGeometries(parts);
}
function buildTailHubGeometry() {
  return mergeGeometries([part(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 10).rotateZ(Math.PI / 2), P.METAL)]);
}

// --- the stores on the pylons ---------------------------------------------------------------------------------------------
// One per station of the loadout (apache.js armLoadout): its store's shape where the station is
function buildStoresGeometry(stations) {
  const parts = [];
  for (const st of stations) {
    if (st.store === 'M230') continue;
    const [x, y, z] = st.pos;
    if (st.store === 'M261') {
      // the 19-tube Hydra pod: a drum, its tubes' dark mouths at the front
      parts.push(part(new THREE.CylinderGeometry(0.21, 0.21, 1.55, 14).rotateX(Math.PI / 2).translate(x, y, z), P.STORE));
      parts.push(part(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 14).rotateX(Math.PI / 2).translate(x, y, z + 0.78), P.DARK));
    } else if (st.store === 'M299' || st.store === 'M299J') {
      // the four-rail launcher and its missiles, two over two
      parts.push(box(0.46, 0.1, 1.45, x, y + 0.12, z, P.METAL));
      const n = Math.max(0, Math.min(4, st.left ?? 4));
      for (let k = 0; k < n; k++) {
        const ox = (k % 2 ? -1 : 1) * 0.13, oy = k < 2 ? -0.02 : -0.24;
        parts.push(part(new THREE.CylinderGeometry(0.09, 0.09, 1.4, 10).rotateX(Math.PI / 2).translate(x + ox, y + oy, z - 0.05), P.STORE));
        parts.push(part(new THREE.SphereGeometry(0.09, 10, 6).scale(1, 1, 2.2).translate(x + ox, y + oy, z + 0.65), st.store === 'M299J' ? P.DARK : P.STORE));
      }
    } else if (st.store === 'SPIKE') {
      // the Spike NLOS launcher: a box of four tubes
      parts.push(box(0.5, 0.48, 1.9, x, y - 0.05, z, P.STORE));
      for (const [ox, oy] of [[-0.12, 0.07], [0.12, 0.07], [-0.12, -0.17], [0.12, -0.17]]) parts.push(box(0.17, 0.17, 0.02, x + ox, y + oy, z + 0.96, P.DARK));
    } else if (st.store === 'ATAS') {
      // the twin Stinger launcher on the wingtip rail
      for (const oy of [0.1, -0.1]) parts.push(part(new THREE.CylinderGeometry(0.07, 0.07, 1.45, 8).rotateX(Math.PI / 2).translate(x, y + oy, z), P.STORE));
      parts.push(box(0.06, 0.32, 0.4, x, y, z, P.METAL));
    }
  }
  return parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry();
}

// --- the paint --------------------------------------------------------------------------------------------------------------
// "U.S. ARMY" in black, for the tail boom's sides
function letteringTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 76;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  g.font = 'bold 58px Arial, Helvetica, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('U.S. ARMY', c.width / 2, c.height / 2 + 3);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

let _mat = null;
function createApacheMaterial() {
  if (_mat) return _mat;
  // (both sides: some of the lofts are wound the other way round)
  const mat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  mat.shadowSide = THREE.BackSide; // (shadows cast by the back faces only: no striping of a face by its own shadow)
  const id = attribute('partId', 'float');
  const is = (k) => step(abs(id.sub(k)), 0.25);
  const p = attribute('position', 'vec3'), n = attribute('normal', 'vec3');
  const isGlass = is(P.GLASS), isDark = is(P.DARK), isMetal = is(P.METAL), isTyre = is(P.TYRE), isRadome = is(P.RADOME), isStore = is(P.STORE);

  // FS 34031 Helo Drab: a near-black olive, flat. Faint panel lines along and across, the exhausts' soot along the boom
  // behind them
  const drab = color(0x33362a);
  // (a seam every 0.95 m along: where z / 0.95 is near a whole number)
  const seamZ = smoothstep(0.475, 0.49, abs(fract(p.z.div(0.95)).sub(0.5)));
  const seamY = smoothstep(0.012, 0.004, abs(p.y.sub(1.35))).mul(step(0.5, abs(n.x)));
  const panels = max(seamZ.mul(step(abs(n.y), 0.7)), seamY).mul(0.18);
  const soot = smoothstep(-1.9, -2.7, p.z).mul(smoothstep(-6.8, -3.2, p.z)).mul(smoothstep(1.95, 2.25, p.y)).mul(0.45);
  // the lettering, read the right way round from either side
  const zA = -6.4, zB = -4.4, yA = 1.84, yB = 2.12;
  const inBand = step(zA, p.z).mul(step(p.z, zB)).mul(step(yA, p.y)).mul(step(p.y, yB)).mul(step(0.5, abs(n.x)));
  const u = select(p.x.greaterThan(0), float(zB).sub(p.z).div(zB - zA), p.z.sub(zA).div(zB - zA));
  const letters = texture(letteringTexture(), vec2(u, p.y.sub(yA).div(yB - yA))).r.mul(inBand);
  const paint = mix(drab.mul(float(1).sub(panels)), color(0x15160f), clamp(soot, 0, 1));
  const painted = mix(paint, color(0x0b0b09), letters);

  // the canopies: dark tinted flat glass in drab frames (the frame bars across, the roof's spine and the sills)
  const arches = max(max(smoothstep(0.035, 0.02, abs(p.z.sub(4.3))), smoothstep(0.035, 0.02, abs(p.z.sub(2.55)))),
    smoothstep(0.04, 0.02, abs(p.z.sub(3.6)).mul(step(1.95, p.y))));
  const spine = smoothstep(0.03, 0.015, abs(p.x));
  const sill = max(smoothstep(1.86, 1.84, p.y).mul(step(2.9, p.z)), smoothstep(2.34, 2.32, p.y).mul(step(p.z, 2.95)));
  const frame = clamp(max(max(arches, spine), sill), 0, 1);
  const glass = mix(mix(color(0x0e1719), color(0x1d2c2e), clamp(n.y.mul(0.5).add(0.5), 0, 1)), drab, frame);

  const radome = drab.mul(1.12);
  const store = color(0x41432f);
  // (the cockpit's displays: dim green, lit from within)
  const isScreen = is(P.SCREEN);
  const col = mix(mix(mix(mix(mix(mix(mix(painted, glass, isGlass), color(0x101211), isDark), color(0x2c2e2a), isMetal), color(0x161616), isTyre), radome, isRadome), store, isStore), color(0x050a06), isScreen);
  mat.colorNode = col;
  mat.emissiveNode = color(0x1d6b2e).mul(isScreen).mul(0.35);
  const glassFace = isGlass.mul(float(1).sub(frame));
  mat.roughnessNode = mix(mix(mix(float(0.86), float(0.5), isMetal), float(0.95), isTyre), float(0.07), glassFace);
  mat.metalnessNode = mix(mix(float(0.0), float(0.55), isMetal), float(0.5), glassFace);
  // The canopies seen from inside (the cockpit view): the frames as they are but the roof's spine (a hand's width over
  // the pilot's head, it would split the view), the panes nearly clear, a faint tint and their gloss left on them
  const bare = clamp(max(arches, sill), 0, 1);
  const inside = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false });
  inside.colorNode = mix(mix(color(0x0e1719), color(0x1d2c2e), clamp(n.y.mul(0.5).add(0.5), 0, 1)), drab, bare);
  inside.opacityNode = mix(float(0.1), float(1), bare);
  inside.roughnessNode = mix(float(0.1), float(0.86), bare);
  inside.metalnessNode = mix(float(0.4), float(0), bare);
  mat.userData.inside = inside;
  _mat = mat;
  return mat;
}

// the navigation lights: red on the left wingtip, green on the right, the anti-collision beacon on the fin, one mesh
function buildNavLights() {
  const lamp = (r, hex, x, y, z) => {
    const g = new THREE.SphereGeometry(r, 8, 8).translate(x, y, z);
    const c = new THREE.Color(hex), n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    return g;
  };
  return new THREE.Mesh(mergeGeometries([
    lamp(0.045, 0xff2b2b, 2.7, 1.62, 0.6), lamp(0.045, 0x22ff66, -2.7, 1.62, 0.6), lamp(0.05, 0xff3b2b, 0, 3.98, -9.32)
  ]), new THREE.MeshBasicNodeMaterial({ vertexColors: true }));
}

// --- the whole aircraft, on the player's tilt pivot --------------------------------------------------------------------------
// Builds it into `tiltPivot` (hidden until fitCraft shows it): its own rotor pivots and discs, the gun and the stores.
// Returns what controllers.js keeps as the entity's `apache`.
function attachApache(tiltPivot, stations = []) {
  const mat = createApacheMaterial();
  const root = new THREE.Group();
  root.name = 'Apache';
  root.visible = false;
  const body = new THREE.Mesh(buildAirframeGeometry(), mat);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);
  // the canopies (no shadow cast: glass) and the cockpits inside them, drawn only from the cockpit view
  const canopy = new THREE.Mesh(buildCanopyGeometry(), mat);
  canopy.receiveShadow = true;
  root.add(canopy);
  const cockpit = new THREE.Mesh(buildCockpitGeometry(), mat);
  cockpit.receiveShadow = true;
  cockpit.visible = false;
  root.add(cockpit);

  const gun = new THREE.Mesh(buildGunGeometry(), mat);
  gun.position.set(...GUN_PIVOT);
  gun.rotation.order = 'YXZ';
  gun.rotation.x = 0.08;
  gun.castShadow = !LOW;
  root.add(gun);

  const stores = new THREE.Mesh(buildStoresGeometry(stations), mat);
  stores.castShadow = !LOW;
  root.add(stores);

  const mainRotorPivot = new THREE.Group();
  mainRotorPivot.position.set(...APACHE.hub);
  const hub = new THREE.Mesh(buildMainHubGeometry(), mat);
  hub.castShadow = true;
  mainRotorPivot.add(hub);
  const mainRotorDisc = createRotorDisc(MAIN);
  mainRotorPivot.add(mainRotorDisc.mesh);
  root.add(mainRotorPivot);

  const tailRotorPivot = new THREE.Group();
  tailRotorPivot.position.set(...APACHE.tailHub);
  tailRotorPivot.add(new THREE.Mesh(buildTailHubGeometry(), mat));
  const tailRotorDisc = createRotorDisc(TAIL);
  tailRotorDisc.mesh.rotation.z = -Math.PI / 2; // (the disc turns about its +y, the tail rotor about +x)
  tailRotorPivot.add(tailRotorDisc.mesh);
  root.add(tailRotorPivot);

  root.add(buildNavLights());
  tiltPivot.add(root);

  let storesKey = '';
  return {
    root, gun, mainRotorPivot, tailRotorPivot, mainRotorDisc, tailRotorDisc,
    // the view from the pilot's seat (cameras.js) on or off: the canopies seen through, the cockpits drawn
    setInside(on) {
      canopy.material = on ? mat.userData.inside : mat;
      cockpit.visible = on;
    },
    // the stores the loadout's stations carry now (apache-weapons.js: a new loadout, missiles gone off the rails)
    setLoadout(loadout) {
      const key = loadout.stations.map((s) => `${s.store}${s.left}`).join(',');
      if (key === storesKey) return;
      storesKey = key;
      stores.geometry.dispose();
      stores.geometry = buildStoresGeometry(loadout.stations);
    },
    // the gun turned to `az` (+ left) and `el` (+ up), radians off the nose
    aimGun(az, el) {
      gun.rotation.y += (az - gun.rotation.y) * 0.5;
      gun.rotation.x += (-el - gun.rotation.x) * 0.5;
    }
  };
}

// Shows the Apache or the H145 on the player's helicopter for the craft it is now ('helicopter' the player's own, the
// Apache; 'police' the police helicopter, an H145; 'plane' neither), and hands the entity the rotors, the landing
// points and the camera's figures that go with it. `h145`: the H145's own parts and rotors, as createHelicopterEntity
// made them
function fitCraft(h, kind) {
  const a = h.apache, own = h.h145;
  if (!a || !own) return;
  const apache = kind === 'helicopter';
  a.root.visible = apache;
  for (const o of own.parts) o.visible = kind === 'police';
  const from = apache ? a : own;
  h.mainRotorPivot = from.mainRotorPivot;
  h.tailRotorPivot = from.tailRotorPivot;
  h.mainRotorDisc = from.mainRotorDisc;
  h.tailRotorDisc = from.tailRotorDisc;
  if (apache) {
    Object.assign(h, { contacts: APACHE.contacts, contactReach: APACHE.contactReach, rotorRadius: APACHE.rotorRadius, exitSide: APACHE.exitSide, exitEnd: APACHE.exitEnd,
      chaseDistance: APACHE.chaseDistance, chaseHeight: APACHE.chaseHeight, label: 'Apache', povEye: APACHE.eye });
    h.cameraTargetOffset?.set(0, APACHE.cameraTarget, 0);
  } else {
    for (const k of ['contacts', 'contactReach', 'rotorRadius', 'exitSide', 'exitEnd', 'povEye']) delete h[k];
    h.cameraTargetOffset?.set(0, 1.55, 0);
  }
}

export { attachApache, fitCraft, createApacheMaterial, APACHE, GUN_PIVOT };
