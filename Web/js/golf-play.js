// Walk up to a mapped tee to practice a hole or start a full round. Golf shots share
// the terrain, course surfaces and wind used by the scene. Full rounds save at each
// tee and after each shot, with local bests tracked by course and setup.
import * as THREE from 'three/webgpu';
import { TurfImpacts } from './golf-impacts.js';
import { golfTurfFocus } from './tsl-materials.js';
import { phoneCanvas } from './device-tier.js';
import { hot, log, random, rumble, sound, save, load, BUTTON } from '../lamp-game.js';
import { setupSceneCulling } from './scene-culling.js';
import { layOutHoles } from './golf.js';
import { GOLF_HOLES } from './golf-holes.js';
import { GOLF_COURSES } from './golf-courses.js';
import { GEO } from './city-geodata.js';
import { groundHeight, waterLevel, riverDepth } from './terrain.js';

// the courses' grass is drawn over the ground a little above its height (golf.js lays it on the city's lawn): the ball,
// the markers and the aim sit on top of it
const TURF = 0.205;
const TEE_MARKS_V = 3; // raised when the tee markers and boards change, so the open game builds them again
const turf = (x, z) => groundHeight(x, z) + TURF;

const DEFAULT_SETTINGS = { swing: 'Three-click', difficulty: 'Medium', tees: 'Standard', green: 'Standard' };
const GREEN_SPEED = { Slow: 8, Standard: 10, Fast: 12 };
const ANGLE = { Low: 0.75, Normal: 1, High: 1.25 };
const SPIN = { Stop: 1.25, Normal: 1, Run: 0.75 };
const DIFFICULTY = { Easy: [0.75, 1.4], Medium: [1, 1], Hard: [1.25, 0.7] };
const holeSets = (name) => name === 'Georgetown Country Club' ? ['9 holes'] : ['All 18', 'Front 9', 'Back 9'];
const courseName = (name) => name === 'hh' ? 'Huron Hills' : name;
const settingsFor = (name, settings) => {
  const result = { ...DEFAULT_SETTINGS, ...settings };
  const sets = holeSets(name);
  if (!sets.includes(result.holeSet)) result.holeSet = sets[0];
  if (!Object.hasOwn(DIFFICULTY, result.difficulty)) result.difficulty = 'Medium';
  return result;
};
const legacyDivision = (name, s) => [name, s.swing, s.tees, s.green];
const division = (name, s) => JSON.stringify([...legacyDivision(name, s), s.holeSet, s.difficulty]);
const bestFor = (name, s, bests = load('golfDivisionBest') || {}) =>
  bests[division(name, s)] ?? (s.difficulty === 'Medium' && s.holeSet === holeSets(name)[0]
    ? bests[JSON.stringify(legacyDivision(name, s))] ??
      (s.swing === DEFAULT_SETTINGS.swing && s.tees === DEFAULT_SETTINGS.tees && s.green === DEFAULT_SETTINGS.green
        ? load('golfBest')?.[name] : undefined) : undefined);
const roundHoles = (name, set) => course().holes.map((h, i) => ({ h, i }))
  .filter(({ h }) => h.course === name && (set === 'Front 9' ? h.ref <= 9 : set === 'Back 9' ? h.ref >= 10 : true))
  .sort((a, b) => a.h.ref - b.h.ref).map(({ i }) => i);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const slope = (x, z) => [(turf(x + 0.25, z) - turf(x - 0.25, z)) * 2,
  (turf(x, z + 0.25) - turf(x, z - 0.25)) * 2];

const YD = 1.0936;
const SHOT_STEP = 1 / 240, MAX_SHOT_STEPS = 96;
const BALL_R = 0.0214, CUP_R = 0.108;
// carry in metres at full power, launch angle in degrees and backspin in rpm (a good amateur's, as a launch monitor
// reads them), and how far a full shot runs on after landing on a fairway (its roll-out, set from these rather than
// from how the ball meets the turf). The ball flies through the air (flight): drag, the lift its backspin gives and
// the wind, so it climbs, hangs and drops steeply as a real one does
const CLUBS = [
  { name: 'Driver', carry: 205, launch: 12.5, spin: 2800, run: 24, tee: true },
  { name: '3 Wood', carry: 185, launch: 11.5, spin: 3600, run: 16 },
  { name: '5 Iron', carry: 155, launch: 15, spin: 5300, run: 9 },
  { name: '7 Iron', carry: 135, launch: 18.5, spin: 6800, run: 6 },
  { name: '9 Iron', carry: 112, launch: 24, spin: 8400, run: 4 },
  { name: 'Wedge', carry: 85, launch: 29, spin: 9300, run: 2.5 },
  { name: 'Sand Wedge', carry: 55, launch: 35, spin: 9800, run: 1.5 },
  { name: 'Chip', carry: 32, launch: 28, spin: 3000, run: 3 },
  { name: 'Putter', carry: 24, launch: 0, putt: true }
];
const PUTTER = CLUBS.length - 1, CHIP = CLUBS.length - 2, SAND = CLUBS.length - 3;
// how a ball takes each surface: bounce, how much of a club's fairway run it gets on landing there, and how hard it
// slows rolling (m/s²): the greens about 10 on the Stimpmeter (a ball let go at 1.83 m/s rolls 3 m), the fairways
// and tees about 6, the rough far slower
const SURFACE = {
  green: { bounce: 0.15, run: 0.7, roll: 0.55, name: 'the green' },
  fairway: { bounce: 0.32, run: 1, roll: 0.9, name: 'the fairway' },
  tee: { bounce: 0.3, run: 1, roll: 1.0, name: 'the tee' },
  rough: { bounce: 0.1, run: 0.2, roll: 4, name: 'the rough' },
  bunker: { bounce: 0, run: 0, roll: 99, name: 'a bunker' }
};

// --- the ball in the air -------------------------------------------------------------------------------------------
// A golf ball (45.9 g, 42.7 mm): drag and the lift of its backspin from the air going by it (Smits & Smith's fit for a
// dimpled ball: CD = 0.24 + 0.18 S, CL = 0.54 S^0.4, S the spin's speed at its surface over the air's), and gravity
const AIR_K = 0.5 * 1.2 * Math.PI * 0.02135 ** 2 / 0.04593; // ½ρA/m, per metre
const SPIN_DECAY = 25; // s: the spin's time to fall to a third
const _acc = { x: 0, y: 0, z: 0 };
// the acceleration of a ball going (vx, vy, vz) with backspin w (rad/s) in a wind (wx, wz)
function airAccel(vx, vy, vz, w, wx, wz) {
  const rx = vx - wx, rz = vz - wz, v = Math.hypot(rx, vy, rz) || 1e-6, h = Math.hypot(rx, rz);
  const S = Math.min(0.4, BALL_R * w / v), cd = 0.24 + 0.18 * S, cl = S > 0 ? 0.54 * S ** 0.4 : 0;
  const drag = AIR_K * cd * v, lift = AIR_K * cl * v * v;
  _acc.x = -drag * rx; _acc.y = -drag * vy - 9.8; _acc.z = -drag * rz;
  // backspin lifts square to the way it goes, up and back in the plane it travels in
  if (h > 1e-4) { const k = lift / (v * h); _acc.x -= k * rx * vy; _acc.y += k * h * h; _acc.z -= k * rz * vy; }
  return _acc;
}
// How far along the ground a ball struck at speed v (launch angle th, spin w) carries in still air before it comes down
// to dh above where it was hit
function carryOf(v, th, w, dh) {
  let x = 0, y = 0, vx = v * Math.cos(th), vy = v * Math.sin(th);
  const dt = 1 / 120;
  for (let t = 0; t < 14; t += dt) {
    const a = airAccel(vx, vy, 0, w, 0, 0);
    vx += a.x * dt; vy += a.y * dt;
    const px = x, py = y;
    x += vx * dt; y += vy * dt;
    w *= 1 - dt / SPIN_DECAY;
    if (vy < 0 && y <= dh) return px + (x - px) * (py - dh) / Math.max(1e-6, py - y);
  }
  return x;
}
// the speed a club sends the ball at to come down d along the ground, dh above (still air)
function launchSpeed(d, th, w, dh) {
  let lo = 1, hi = 110;
  for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (carryOf(m, th, w, dh) < d) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// The trees on the course (their trunks the city's colliders, knockdowns.js): a trunk is solid up to where the crown
// begins, the crown a round mass of branches the ball may clip and drop out of
const TRUNK_TOP = 0.45, CROWN_Y = 0.62, CROWN_RY = 0.36, CROWN_RX = 0.3;
const ZERO_WIND = { x: 0, z: 0 };
const RESULT = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };

const hash01 = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
function inFlat(f, x, z) {
  let inside = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const centre = (f) => { let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; } return [x / (f.length / 2), z / (f.length / 2)]; };
const lineLength = (L) => { let s = 0; for (let i = 2; i < L.length; i += 2) s += Math.hypot(L[i] - L[i - 2], L[i + 1] - L[i - 1]); return s; };
const parFor = (m) => (m < 215 ? 3 : m < 420 ? 4 : 5);
function hazardEdges(rings, origin, cx, cz, reach) {
  const cuts = [0];
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const x = ring[i] - origin.x, z = ring[i + 1] - origin.z;
      const ex = ring[j] - ring[i], ez = ring[j + 1] - ring[i + 1];
      const cross = cx * ez - cz * ex;
      if (Math.abs(cross) < 1e-8) continue;
      const u = (x * cz - z * cx) / cross;
      const d = (x * ez - z * ex) / cross;
      if (u >= 0 && u < 1 && d > 0) cuts.push(d);
    }
  }
  cuts.sort((a, b) => a - b);
  const spans = [];
  for (let i = 1; i < cuts.length && cuts[i - 1] <= reach; i++) {
    const near = cuts[i - 1], far = cuts[i], mid = (near + far) / 2;
    if (far > near && rings.reduce((inside, ring) =>
      inside !== inFlat(ring, origin.x + cx * mid, origin.z + cz * mid), false)) spans.push([near, far]);
  }
  return spans;
}

function distToLine(L, x, z) {
  let best = Infinity;
  for (let i = 2; i < L.length; i += 2) {
    const ax = L[i - 2], az = L[i - 1], dx = L[i] - ax, dz = L[i + 1] - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

// The holes and the surfaces they're played on, worked out once from the course data
let COURSE = null;
function course() {
  if (COURSE?.v === 4) return COURSE;
  const golf = GEO.golf ? layOutHoles(GEO.golf) : { greens: [], tees: [], bunkers: [], fairways: [], pins: [] };
  const holes = [];
  // Huron Hills, as mapped: the tee 4 m along each hole's line, the pin as golf.js places it on the green
  let hx0 = Infinity, hx1 = -Infinity, hz0 = Infinity, hz1 = -Infinity;
  for (const h of GOLF_HOLES) {
    const L = h.line, n = L.length;
    for (let i = 0; i < n; i += 2) { hx0 = Math.min(hx0, L[i]); hx1 = Math.max(hx1, L[i]); hz0 = Math.min(hz0, L[i + 1]); hz1 = Math.max(hz1, L[i + 1]); }
    const ta = Math.atan2(L[3] - L[1], L[2] - L[0]), gx = L[n - 2], gz = L[n - 1], r = hash01(gx, gz);
    const tee = [L[0] + Math.cos(ta) * 4, L[1] + Math.sin(ta) * 4], pin = [gx + (r - 0.5) * 5, gz + (hash01(gz, gx) - 0.5) * 4];
    holes.push({ ref: Number(h.ref) || holes.length + 1, course: 'hh', tee, pin, line: [tee[0], tee[1], ...L.slice(2, -2), pin[0], pin[1]], par: h.par || parFor(lineLength(L)) });
  }
  // every other course's numbered holes, as mapped: the tee on the mapped tee box nearest the hole's start,
  // the pin on the green nearest its end (the line's own ends where the map has none there)
  const teeAt = golf.tees.map((r) => centre(r[0]));
  const nearest = (pts, x, z, r) => { let best = null, bd = r; for (const q of pts) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = q; } } return best; };
  const pinAt = [];
  for (let i = 0; i < golf.pins.length; i += 2) pinAt.push([golf.pins[i], golf.pins[i + 1]]);
  const sizes = {};
  for (const c of GOLF_COURSES) {
    for (const h of c.holes) {
      const L = h.line, n = L.length;
      const tee = [...(nearest(teeAt, L[0], L[1], 35) || [L[0], L[1]])], pin = [...(nearest(pinAt, L[n - 2], L[n - 1], 40) || [L[n - 2], L[n - 1]])];
      holes.push({ ref: Number(h.ref) || c.holes.indexOf(h) + 1, course: c.name, tee, pin, line: [tee[0], tee[1], ...L.slice(2, -2), pin[0], pin[1]], par: h.par || parFor(lineLength(L)) });
    }
    sizes[c.name] = c.holes.length;
  }
  const ring = (rings) => rings.map((r) => {
    const f = r[0];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); }
    return { f, rings: r, x0, x1, z0, z1 };
  });
  COURSE = { v: 4, holes, greens: ring(golf.greens), bunkers: ring(golf.bunkers), tees: ring(golf.tees), fairways: ring(golf.fairways), water: ring(GEO.water || []) };
  log(`[golf] ${holes.length} holes to play: Huron Hills ${GOLF_HOLES.length}, ${Object.entries(sizes).map(([k, v]) => `${k.replace(/ (Golf|Country) .*/, '')} ${v}`).join(', ')}`);
  return COURSE;
}
function surfaceAt(x, z) {
  const c = course();
  const hit = (list) => list.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && inFlat(r.f, x, z));
  if (hit(c.greens)) return 'green';
  if (hit(c.bunkers)) return 'bunker';
  if (hit(c.tees)) return 'tee';
  if (hit(c.fairways)) return 'fairway';
  return 'rough';
}
function nearGreen(x, z) {
  const fringe = 3;
  return course().greens.some(({ f, x0, x1, z0, z1 }) => {
    if (x < x0 - fringe || x > x1 + fringe || z < z0 - fringe || z > z1 + fringe) return false;
    return distToLine(f, x, z) < fringe || distToLine([...f.slice(-2), ...f.slice(0, 2)], x, z) < fringe;
  });
}

function inWater(x, z) {
  const level = waterLevel(x, z);
  return level != null && riverDepth(x, z) > 0.08 && groundHeight(x, z) < level;
}

// a club's sound: a sharp click over a short burst of air for a full shot, a soft tock for a putt; and the ball rattling
// into the cup
// a club meeting the ball: a hard click as the face hits, a short bright metallic ring from the clubhead (a few
// partials that don't share a root, as struck steel and titanium don't), a dry crack under it, then the air
// tearing as the ball leaves; a putt is a soft, low, wooden "tock" with almost no ring and no air
function strikeSound(putt) {
  const R = 48000, n = Math.round(R * (putt ? 0.12 : 0.42)), out = new Float32Array(n);
  let s = 0x1234567, lo = 0, bp = 0, hp = 0;
  const ring = putt ? [[1180, 120, 0.5], [2650, 220, 0.18]] : [[1720, 46, 0.32], [3140, 62, 0.26], [4630, 85, 0.2], [6900, 130, 0.12]];
  for (let i = 0; i < n; i++) {
    const t = i / R;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    const noise = ((s >>> 0) / 4294967296) * 2 - 1;
    // the click: a few hundredths of a millisecond of bright noise
    const click = noise * Math.exp(-t * (putt ? 900 : 1400)) * (putt ? 0.5 : 0.9);
    let v = 0;
    for (const [hz, k, a] of ring) v += Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * k) * a;
    // the crack: low-passed noise, quick
    lo += (noise - lo) * (putt ? 0.08 : 0.25);
    const crack = lo * Math.exp(-t * (putt ? 140 : 60)) * (putt ? 0.9 : 1.2);
    // the air: noise band-passed round 1.5-3 kHz, swelling just after the hit and dying away
    hp = noise - bp; bp += hp * 0.32;
    const air = putt ? 0 : (noise - bp) * 0.5 * (1 - Math.exp(-t * 60)) * Math.exp(-t * 9) * 0.22;
    out[i] = Math.tanh((click + v + crack + air) * 1.4) * 0.75;
  }
  return sound.samples(out, R, putt ? 'putt' : 'club');
}
function cupSound() {
  const n = Math.round(48000 * 0.45), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / 48000;
    let v = 0;
    for (const [at, hz, k] of [[0, 520, 1], [0.11, 610, 0.7], [0.19, 470, 0.5], [0.25, 560, 0.35]]) {
      if (t >= at) v += Math.sin(2 * Math.PI * hz * (t - at)) * Math.exp(-(t - at) * 38) * k;
    }
    out[i] = v * 0.5;
  }
  return sound.samples(out, 48000, 'cup');
}

// two indexed shapes with the same attributes as one
function mergeTwo(a, b) {
  const out = new THREE.BufferGeometry(), na = a.attributes.position.count;
  for (const k of ['position', 'normal', 'uv']) {
    const A = a.attributes[k].array, B = b.attributes[k].array, C = new Float32Array(A.length + B.length);
    C.set(A); C.set(B, A.length);
    out.setAttribute(k, new THREE.BufferAttribute(C, a.attributes[k].itemSize));
  }
  const ia = a.index.array, ib = b.index.array, idx = new Uint32Array(ia.length + ib.length);
  idx.set(ia); for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + na;
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  a.dispose(); b.dispose();
  return out;
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);

export class GolfPlay {
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange }) {
    this.scene = scene;
    this.cm = cm;
    this.cameraSystem = cameraSystem;
    this.notice = notice;
    this.soundOn = soundOn;
    this.onChange = onChange;
    this.on = null; // the round being played
    this.sounds = { v: 2, club: strikeSound(false), putt: strikeSound(true), cup: cupSound() };
    this.build();
  }

  build() {
    const g = this.group = new THREE.Group();
    g.name = 'GolfPlay';
    g.visible = false;
    const white = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x9a9a9a });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), white);
    this.ball.castShadow = true;
    // the club: a steel shaft with a black grip and a head
    const club = this.club = new THREE.Group();
    const steel = new THREE.MeshStandardNodeMaterial({ color: 0xc9ccd0, metalness: 0.9, roughness: 0.3 });
    const black = new THREE.MeshStandardNodeMaterial({ color: 0x1b1b1d, roughness: 0.7 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0075, 1, 8).translate(0, 0.5, 0), steel);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.26, 10).translate(0, 0.13, 0), black);
    this.head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.06).translate(0.035, 0, 0), steel);
    shaft.castShadow = grip.castShadow = this.head.castShadow = true;
    club.add(shaft, grip, this.head);
    this.shaft = shaft;
    this.previewEnabled = load('golfLandingPreview') !== false;
    this.previewGroup = new THREE.Group();
    const markerMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xffdc75, side: THREE.DoubleSide });
    this.carryMarker = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32).rotateX(-Math.PI / 2), markerMaterial);
    this.endMarker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 32).rotateX(-Math.PI / 2), markerMaterial);
    this.rollLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicNodeMaterial({ color: 0xffdc75 }));
    this.previewGroup.add(this.carryMarker, this.endMarker, this.rollLine);
    this.ghostBall = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 2, 12, 8),
      new THREE.MeshBasicNodeMaterial({ color: 0x67dfff, transparent: true, opacity: 0.65, depthWrite: false }));
    this.ghostTrail = new THREE.Line(new THREE.BufferGeometry(),
      new THREE.LineBasicNodeMaterial({ color: 0x67dfff, transparent: true, opacity: 0.55, depthWrite: false }));
    this.ghostBall.visible = this.ghostTrail.visible = this.previewGroup.visible = false;
    g.add(this.ball, club, this.previewGroup, this.ghostBall, this.ghostTrail);
    this.scene.add(g);
    this.buildTeeMarks();
    // the hole, the stroke and the club, in plain words under the place signs; the power meter under it while swinging
    const line = this.line = document.createElement('div');
    line.className = 'golf-line';
    line.innerHTML = `<div class="golf-words"></div>
      <div class="golf-meter"><span class="golf-zone"></span><span class="golf-suggested"></span><i></i>
        <span class="golf-ticks"><span>25%</span><span>50%</span><span>75%</span><span>100%</span></span>
      </div>
      <button type="button" class="golf-fast" hidden>Fast-forward shot</button>
      <div class="golf-controls">
        <button type="button" data-aim="-1" aria-label="Aim left">←</button>
        <button type="button" data-aim="1" aria-label="Aim right">→</button>
        <label>Club <select class="golf-club"></select></label>
        <label>Trajectory <select class="golf-trajectory"><option>Low</option><option selected>Normal</option><option>High</option></select></label>
        <label>Spin <select class="golf-spin"><option>Stop</option><option selected>Normal</option><option>Run</option></select></label>
        <button type="button" class="golf-book">Yardage book</button>
        <button type="button" class="golf-preview">Landing preview</button>
        <button type="button" class="golf-read">Read green</button>
        <button type="button" class="golf-swing">Start swing</button>
      </div>`;
    document.body.appendChild(line);
    this.impacts = new TurfImpacts(this.group, groundHeight);
    this.fastButton = line.querySelector('.golf-fast');
    this.fastButton.onclick = () => this.fastForward();
    this.fastButton.onkeydown = (event) => {
      if (event.repeat) event.preventDefault();
    };
    this.words = line.querySelector('.golf-words');
    this.meter = line.querySelector('.golf-meter');
    this.controls = line.querySelector('.golf-controls');
    this.clubSelect = line.querySelector('.golf-club');
    this.trajectory = line.querySelector('.golf-trajectory');
    this.spin = line.querySelector('.golf-spin');
    this.read = line.querySelector('.golf-read');
    this.swingButton = line.querySelector('.golf-swing');
    this.swingButton.onclick = () => this.activateSwing();
    this.swingButton.onkeydown = (event) => {
      if (event.repeat && (event.code === 'Space' || event.code === 'Enter')) event.preventDefault();
    };
    line.querySelector('.golf-book').onclick = () => this.yardageBook();
    const previewToggle = line.querySelector('.golf-preview');
    previewToggle.setAttribute('aria-pressed', this.previewEnabled);
    previewToggle.onclick = () => {
      this.previewEnabled = !this.previewEnabled;
      save('golfLandingPreview', this.previewEnabled);
      previewToggle.setAttribute('aria-pressed', this.previewEnabled);
      this.updatePreview();
    };
    this.read.onclick = () => this.readGreen();
    this.clubSelect.onchange = () => this.selectClub(Number(this.clubSelect.value));
    this.trajectory.onchange = () => { this.on.trajectory = this.trajectory.value; this.say(); };
    this.spin.onchange = () => { this.on.spin = this.spin.value; this.say(); };
    for (const button of line.querySelectorAll('[data-aim]')) button.onclick = () => {
      if (this.on.phase !== 'address') return;
      this.on.aim += Number(button.dataset.aim) * (this.on.putt ? 0.015 : 0.045);
      this.place();
      this.say();
    };
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'golf-dialog';
    document.body.appendChild(this.dialog);
    this.dialog.onkeydown = (event) => {
      const direction = {
        ArrowUp: BUTTON.UP, ArrowDown: BUTTON.DOWN, ArrowLeft: BUTTON.LEFT, ArrowRight: BUTTON.RIGHT
      }[event.key];
      if (direction && (event.target.tagName !== 'SELECT' || !event.isTrusted)) {
        event.preventDefault();
        this.dialogPad({ pressed: direction });
      } else if (!event.isTrusted && event.key === 'Escape') {
        this.dialogPad({ pressed: BUTTON.B });
      }
    };
  }

  showDialog(title, content) {
    if (this.dialog.open) this.dialog.close();
    this.dialog.innerHTML = `<h2></h2>${content}`;
    this.dialog.querySelector('h2').textContent = title;
    this.dialog.oncancel = null;
    this.dialog.showModal();
  }

  teeMenu(i) {
    const h = course().holes[i];
    this.showDialog(`Hole ${h.ref} · Par ${h.par}`, `
      <button type="button" class="golf-entry" data-play="practice">Practice this hole</button>
      <button type="button" class="golf-entry" data-play="round">Play a round</button>
      <button type="button" data-close>Cancel</button>`);
    this.dialog.querySelector('[data-close]').onclick = () => this.dialog.close();
    for (const button of this.dialog.querySelectorAll('[data-play]')) {
      button.onclick = () => this.setupMenu(i, button.dataset.play === 'practice');
    }
  }

  setupMenu(i, practice) {
    const h = course().holes[i];
    const settings = settingsFor(h.course, load('golfSettings'));
    this.showDialog(practice ? `Practice hole ${h.ref}` : 'Play a round', `
      <form>
        <p data-course></p>
        ${practice ? '' : `<label>Round length <select name="holeSet">${holeSets(h.course).map((set) => `<option>${set}</option>`).join('')}</select></label>`}
        <label>Difficulty <select name="difficulty"><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
        <label>Swing mode <select name="swing"><option>Two-click</option><option>Three-click</option></select></label>
        <label>Tees <select name="tees"><option value="Standard">Standard tees</option></select></label>
        <label>Green speed <select name="green"><option>Slow</option><option>Standard</option><option>Fast</option></select></label>
        ${practice ? '' : '<p data-best></p><label data-ghost hidden>Play against personal best <input type="checkbox" name="ghost"></label>'}
        <button type="submit">Start</button>
        <button type="button" data-back>Back</button>
      </form>`);
    const form = this.dialog.querySelector('form');
    form.querySelector('[data-course]').textContent = courseName(h.course);
    for (const select of form.querySelectorAll('select')) select.value = settings[select.name];
    const selected = () => settingsFor(h.course, Object.fromEntries(new FormData(form)));
    const showBest = () => {
      if (practice) return;
      const chosen = selected(), best = bestFor(h.course, chosen);
      form.querySelector('[data-best]').textContent = Number.isFinite(best) ? `Round best · ${best} strokes` : 'No round best yet';
      form.elements.ghost.checked = false;
      form.elements.ghost.disabled = !this.replayFor(h.course, chosen);
      form.querySelector('[data-ghost]').hidden = form.elements.ghost.disabled;
    };
    showBest();
    form.onchange = (event) => { if (event.target.tagName === 'SELECT') showBest(); };
    form.querySelector('[data-back]').onclick = () => this.teeMenu(i);
    form.onsubmit = (event) => {
      event.preventDefault();
      const settings = selected();
      const ghost = settings.ghost ? this.replayFor(h.course, settings) : null;
      delete settings.ghost;
      if (practice) settings.holeSet = load('golfSettings')?.holeSet;
      save('golfSettings', settings);
      this.dialog.close();
      this.start(practice ? i : roundHoles(h.course, settings.holeSet)[0], settings, practice, false, ghost);
    };
  }

  replayFor(name, settings) {
    const replay = load(`golfReplay:${division(name, settings)}`);
    return replay?.shots && replay.score === bestFor(name, settings) ? replay : null;
  }

  startRecording() {
    const o = this.on, ref = this.holeNumber();
    if (o.practice) return;
    o.recording[ref] ||= [];
    o.ghostShot = o.ghost?.shots[ref]?.[o.swings - 1]?.points;
    o.ghostTime = 0;
    this.ghostTrail.geometry.setDrawRange(0, 0);
    this.ghostBall.visible = this.ghostTrail.visible = false;
    if (o.ghostShot) {
      this.ghostTrail.geometry.dispose();
      this.ghostTrail.geometry = new THREE.BufferGeometry().setFromPoints(
        o.ghostShot.map(([, x, y, z]) => new THREE.Vector3(x, y, z)));
      this.ghostTrail.geometry.setDrawRange(0, 0);
    }
    o.currentShot = { points: [] };
    this.recordPosition(true);
  }

  recordPosition(force = false) {
    const o = this.on, b = o.ball, points = o.currentShot?.points;
    if (!points || (!force && o.hangTime - points.at(-1)[0] < 0.1)) return;
    const round = (value) => Math.round(value * 1000) / 1000;
    const point = [round(o.hangTime), round(b.x), round(b.y), round(b.z)];
    if (points.at(-1)?.[0] === point[0]) points[points.length - 1] = point;
    else points.push(point);
  }

  finishRecording(outcome) {
    const o = this.on;
    if (!o.currentShot) return;
    this.recordPosition(true);
    o.currentShot.outcome = outcome;
    o.recording[this.holeNumber()].push(o.currentShot);
    o.currentShot = null;
  }

  updateGhost(time) {
    const o = this.on, points = o.ghostShot;
    if (!points?.length) return;
    o.ghostTime = time;
    const i = points.findIndex(([t]) => t > o.ghostTime);
    const end = i < 0 ? points.length - 1 : i;
    const a = points[Math.max(0, end - 1)], b = points[end];
    const u = i < 0 ? 1 : clamp((o.ghostTime - a[0]) / (b[0] - a[0] || 1), 0, 1);
    this.ghostBall.position.set(a[1] + u * (b[1] - a[1]), a[2] + u * (b[2] - a[2]), a[3] + u * (b[3] - a[3]));
    this.ghostBall.visible = this.ghostTrail.visible = true;
    this.ghostTrail.geometry.setDrawRange(0, i < 0 ? points.length : i);
  }

  ghostScore() {
    const o = this.on, ghost = o.ghost;
    const holeScore = ghost?.card.find((entry) => entry.ref === this.holeNumber());
    if (!holeScore) return '';
    const delta = o.card.reduce((sum, entry) => sum + entry.strokes -
      (ghost.card.find((other) => other.ref === entry.ref)?.strokes ?? entry.strokes), 0);
    return ` · Ghost ${holeScore.strokes} · ${delta === 0 ? 'Tied' : `${Math.abs(delta)} ${delta > 0 ? 'behind' : 'ahead'}`} overall`;
  }

  landingPreview() {
    const o = this.on, b = o.ball, wind = this.cm.golfWind || ZERO_WIND;
    const power = ['accuracy', 'down'].includes(o.phase) ? o.power : clamp(o.dist / (this.shot().total || 1), 0.002, 1);
    const key = [b.x, b.y, b.z, o.aim, o.club, o.lie, o.trajectory, o.spin, o.settings.green, power, wind.x, wind.z];
    if (this.preview?.key.every((value, i) => value === key[i])) return this.preview;
    const sim = { ...o, ball: { ...b } };
    this.launch(sim, power, o.aim);
    const start = [b.x, b.y, b.z];
    const rollout = o.putt ? [start] : [];
    for (let i = 0; i < 312; i++) {
      const outcome = this.advanceBall(sim, 1 / 12, true);
      if (sim.carryPoint && !rollout.length) rollout.push(sim.carryPoint);
      if (rollout.length) rollout.push([sim.ball.x, sim.ball.y, sim.ball.z]);
      if (outcome) break;
    }
    const end = [sim.ball.x, sim.ball.y, sim.ball.z];
    return this.preview = { key, start, carry: sim.carryPoint || (o.putt ? start : end), end, rollout, rolled: sim.rolled };
  }

  updatePreview() {
    const o = this.on;
    this.previewGroup.visible = this.previewEnabled && ['address', 'power', 'accuracy', 'down'].includes(o.phase);
    if (!this.previewGroup.visible) return;
    const preview = this.landingPreview();
    if (this.drawnPreview === preview) return;
    this.drawnPreview = preview;
    for (const [marker, [x, , z]] of [[this.carryMarker, preview.carry], [this.endMarker, preview.end]]) {
      marker.position.set(x, turf(x, z) + 0.06, z);
    }
    this.carryMarker.visible = !o.putt;
    this.rollLine.visible = preview.rollout.length > 1;
    this.rollLine.geometry.dispose();
    this.rollLine.geometry = new THREE.BufferGeometry().setFromPoints(
      preview.rollout.map(([x, , z]) => new THREE.Vector3(x, turf(x, z) + 0.05, z)));
  }

  yardageBook() {
    if (!this.on || !['address', 'power', 'accuracy'].includes(this.on.phase)) return;
    this.showDialog(`Yardage book · Hole ${this.holeNumber()}`, `
      <canvas width="420" height="300" role="img" aria-label="Overhead hole map"></canvas>
      <p data-yardage></p><p data-hazards></p>
      <button type="button" data-close>Close</button>`);
    this.dialog.querySelector('[data-close]').onclick = () => this.dialog.close();
    this.drawBook();
  }

  drawBook() {
    const o = this.on, h = this.hole(), b = o.ball, preview = this.landingPreview();
    this.bookPreview = preview;
    const canvas = this.dialog.querySelector('canvas'), ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const bounds = [...h.line, b.x, b.z, preview.carry[0], preview.carry[2], preview.end[0], preview.end[2]];
    const xs = bounds.filter((_, i) => i % 2 === 0), zs = bounds.filter((_, i) => i % 2 === 1);
    const x0 = Math.min(...xs) - 24, z0 = Math.min(...zs) - 24;
    const dx = Math.max(...xs) + 24 - x0, dz = Math.max(...zs) + 24 - z0;
    const scale = Math.min(width / dx, height / dz);
    const map = (x, z) => [(x - x0) * scale + (width - dx * scale) / 2, (z - z0) * scale + (height - dz * scale) / 2];
    const trace = (line) => {
      ctx.moveTo(...map(line[0], line[1]));
      for (let i = 2; i < line.length; i += 2) ctx.lineTo(...map(line[i], line[i + 1]));
    };
    const terrain = course();
    ctx.fillStyle = '#223b2e';
    ctx.fillRect(0, 0, width, height);
    for (const [areas, color] of [[terrain.fairways, '#518455'], [terrain.tees, '#73a664'],
      [terrain.greens, '#8fbd70'], [terrain.bunkers, '#e6c98e'], [terrain.water, '#498eae']]) {
      ctx.fillStyle = color;
      for (const area of areas) {
        if (area.x1 < x0 || area.x0 > x0 + dx || area.z1 < z0 || area.z0 > z0 + dz) continue;
        ctx.beginPath();
        for (const ring of area.rings) { trace(ring); ctx.closePath(); }
        ctx.fill('evenodd');
      }
    }
    const cx = Math.cos(o.aim), cz = Math.sin(o.aim);
    const reach = Math.max(lineLength(h.line), o.dist, this.shot().total);
    ctx.beginPath();
    trace([b.x, b.z, b.x + cx * reach, b.z + cz * reach]);
    ctx.strokeStyle = '#ffffff78';
    ctx.stroke();
    if (preview.rollout.length) {
      ctx.beginPath();
      trace(preview.rollout.flatMap(([x, , z]) => [x, z]));
      ctx.strokeStyle = '#ffdc75';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.font = 'bold 12px system-ui';
    const marker = (x, z, label, color) => {
      const [px, py] = map(x, z);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillText(label, Math.min(width - ctx.measureText(label).width, px + 6), py - 4);
    };
    marker(...h.tee, 'Tee', '#c6edb5');
    marker(...h.pin, 'Pin', '#ff9e92');
    if (!o.putt) marker(preview.carry[0], preview.carry[2], 'Carry', '#ffdc75');
    marker(preview.end[0], preview.end[2], 'Finish', '#ffdc75');
    marker(b.x, b.z, 'Ball', '#fff');
    const wind = this.cm.golfWind || ZERO_WIND, speed = Math.hypot(wind.x, wind.z);
    const direction = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round(Math.atan2(wind.x, -wind.z) / (Math.PI / 4)) + 8) % 8];
    const elevation = (turf(...h.pin) - turf(b.x, b.z)) * 3.281;
    const distance = (metres) => o.putt ? `${(metres * 3.281).toFixed(1)} ft` : `${Math.round(metres * YD)} yd`;
    const estimate = o.putt ? `Roll ${distance(preview.rolled)}` :
      `Carry ${distance(Math.hypot(preview.carry[0] - b.x, preview.carry[2] - b.z))} · Finish ${distance(Math.hypot(preview.end[0] - b.x, preview.end[2] - b.z))}`;
    this.dialog.querySelector('[data-yardage]').textContent = `${distance(o.dist)} to pin · ${elevation >= 0 ? '+' : ''}${elevation.toFixed(1)} ft elevation · Wind ${speed ? `${(speed * 2.237).toFixed(1)} mph toward ${direction}` : 'calm'} · ${estimate}`;
    const hazards = [['Bunker', terrain.bunkers], ['Water', terrain.water]].flatMap(([name, areas]) =>
      areas.flatMap(({ rings }) => hazardEdges(rings, b, cx, cz, reach).map(([near, far]) => ({ name, near, far }))));
    this.dialog.querySelector('[data-hazards]').textContent = hazards.sort((a, b) => a.near - b.near)
      .map(({ name, near, far }) => `${name} ${Math.round(near * YD)}–${Math.round(far * YD)} yd`).join(' · ') || 'No hazards on aim line';
  }

  dialogPad(pad) {
    if (!this.dialog.open || !pad?.pressed) return;
    const { pressed } = pad;
    if (pressed & BUTTON.B) {
      const event = new Event('cancel', { cancelable: true });
      if (this.dialog.dispatchEvent(event)) this.dialog.close();
      return;
    }
    const controls = [...this.dialog.querySelectorAll('button, select, input')].filter((el) => !el.disabled && !el.closest('[hidden]'));
    const current = document.activeElement;
    if (pressed & (BUTTON.UP | BUTTON.DOWN)) {
      const index = controls.indexOf(current), move = pressed & BUTTON.UP ? -1 : 1;
      controls[(index < 0 ? 0 : (index + move + controls.length) % controls.length)]?.focus();
    } else if (current.tagName === 'SELECT' && pressed & (BUTTON.LEFT | BUTTON.RIGHT | BUTTON.A)) {
      const move = pressed & BUTTON.LEFT ? -1 : 1;
      current.selectedIndex = (current.selectedIndex + move + current.length) % current.length;
      current.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (pressed & BUTTON.A && controls.includes(current)) current.click();
  }

  readGreen() {
    const o = this.on;
    if (o.phase !== 'address' || !o.putt) return;
    this.showDialog('Read green', '<canvas width="360" height="360" aria-label="Overhead elevation and downhill slope"></canvas><p>Lighter bands are higher. Longer arrows indicate steeper slopes.</p><button type="button">Close</button>');
    this.dialog.querySelector('button').onclick = () => this.dialog.close();
    const c = this.dialog.querySelector('canvas').getContext('2d');
    const [px, pz] = this.hole().pin, b = o.ball;
    const x = (px + b.x) / 2, z = (pz + b.z) / 2;
    const span = Math.max(22, Math.hypot(px - b.x, pz - b.z) + 12);
    const scale = 360 / span;
    const height = turf(x, z);
    for (let row = 0; row < 60; row++) {
      for (let col = 0; col < 60; col++) {
        const wx = x + (col * 6 + 3 - 180) / scale, wz = z + (row * 6 + 3 - 180) / scale;
        const band = Math.floor((turf(wx, wz) - height) / 0.08);
        c.fillStyle = `hsl(145 35% ${clamp(45 + band * 4, 15, 76)}%)`;
        c.fillRect(col * 6, row * 6, 6, 6);
      }
    }
    c.strokeStyle = '#fff';
    for (let sy = 18; sy < 360; sy += 36) {
      for (let sx = 18; sx < 360; sx += 36) {
        const [gx, gz] = slope(x + (sx - 180) / scale, z + (sy - 180) / scale);
        const length = clamp(Math.hypot(gx, gz) * 220, 0, 15);
        if (length < 2) continue;
        c.save();
        c.translate(sx, sy);
        c.rotate(Math.atan2(-gz, -gx));
        c.beginPath();
        c.moveTo(-length / 2, 0);
        c.lineTo(length / 2, 0);
        c.lineTo(length / 2 - 3, -2);
        c.moveTo(length / 2, 0);
        c.lineTo(length / 2 - 3, 2);
        c.stroke();
        c.restore();
      }
    }
    c.font = 'bold 13px system-ui';
    for (const [wx, wz, label, color] of [[px, pz, 'Cup', '#ffd46a'], [b.x, b.z, 'Ball', '#fff']]) {
      const sx = 180 + (wx - x) * scale, sy = 180 + (wz - z) * scale;
      c.fillStyle = color;
      c.beginPath();
      c.arc(sx, sy, 4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#142d23';
      c.lineWidth = 3;
      const offset = label === 'Cup' ? 15 : -8;
      c.strokeText(label, sx + 7, sy + offset);
      c.fillText(label, sx + 7, sy + offset);
    }
  }

  // Every hole's tee shows where to play from: a pair of blue tee markers either side of where the ball goes down, and
  // a post at the back with a dark green board facing back up the way players come. Two instanced draws for every course.
  buildTeeMarks() {
    const holes = course().holes, n = holes.length;
    const g = this.teeMarks = new THREE.Group();
    g.name = 'GolfTeeMarks';
    if (!n) { this.scene.add(g); return; }
    const marker = new THREE.SphereGeometry(0.16, 20, 14).translate(0, 0.13, 0);
    const markers = new THREE.InstancedMesh(marker, new THREE.MeshStandardNodeMaterial({ color: 0x1f5fd0, roughness: 0.35 }), n * 2);
    // the post and its board as one shape: a white post 1.3 m tall, the board across its top
    const post = new THREE.CylinderGeometry(0.035, 0.04, 1.3, 10).translate(0, 0.65, 0);
    const board = new THREE.BoxGeometry(0.84, 0.56, 0.04, 2, 2, 1).translate(0, 1.22, -0.045);
    const sign = mergeTwo(post, board);
    const signs = new THREE.InstancedMesh(sign, new THREE.MeshStandardNodeMaterial({ roughness: 0.6 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const white = new THREE.Color(0xf2f2ee), green = new THREE.Color(0x1d4d2b);
    holes.forEach((h, i) => {
      const [tx, tz] = h.tee, dx = h.line[2] - tx, dz = h.line[3] - tz, L = Math.hypot(dx, dz) || 1;
      const fx = dx / L, fz = dz / L, ax = -fz, az = fx; // down the hole, and across it
      q.setFromAxisAngle(_up, Math.atan2(fx, fz));
      for (const side of [-1, 1]) {
        const x = tx + ax * side * 2.6 + fx * 0.6, z = tz + az * side * 2.6 + fz * 0.6;
        markers.setMatrixAt(i * 2 + (side > 0), m.compose(p.set(x, turf(x, z) - 0.02, z), q, s));
      }
      const x = tx - fx * 3.5 - ax * 3.2, z = tz - fz * 3.5 - az * 3.2;
      signs.setMatrixAt(i, m.compose(p.set(x, turf(x, z), z), q, s));
    });
    // the post white, its board green: the colour goes by height in the shape
    const col = new Float32Array(sign.attributes.position.count * 3), pos = sign.attributes.position;
    for (let v = 0; v < pos.count; v++) (pos.getY(v) > 0.9 && pos.getZ(v) < -0.02 ? green : white).toArray(col, v * 3);
    sign.setAttribute('color', new THREE.BufferAttribute(col, 3));
    signs.material.vertexColors = true;
    markers.castShadow = signs.castShadow = true;
    for (const im of [markers, signs]) { im.computeBoundingSphere(); g.add(im); }
    g.add(this.teeFaces(holes));
    // hidden once the player is well away from the course, as the town's small things are (scene-culling.js), rather
    // than drawn whenever any of it is in view: cut into squares where a course's tees spread wide
    for (const o of g.children) o.userData.cullDistance = 400;
    setupSceneCulling(g, [g]);
    this.teeMarksV = TEE_MARKS_V;
    this.scene.add(g);
  }

  // What each tee's board says, painted into one sheet: the hole's number, its par (the course's scorecard) and its
  // length as played. All the boards' faces are one draw.
  teeFaces(holes) {
    const n = holes.length, COLS = 10, CW = 204, CH = 136, rows = Math.ceil(n / COLS);
    const canvas = document.createElement('canvas');
    canvas.width = COLS * CW; canvas.height = rows * CH;
    const c = canvas.getContext('2d');
    c.textAlign = 'center'; c.textBaseline = 'middle';
    holes.forEach((h, i) => {
      const x0 = (i % COLS) * CW, y0 = Math.floor(i / COLS) * CH;
      c.fillStyle = '#1d4d2b'; c.fillRect(x0, y0, CW, CH);
      c.strokeStyle = '#f2f2ee'; c.lineWidth = 4; c.strokeRect(x0 + 8, y0 + 8, CW - 16, CH - 16);
      c.fillStyle = '#f2f2ee';
      const yd = Math.round(lineLength(h.line) * YD);
      const big = `HOLE ${h.ref}`, small = `PAR ${h.par} · ${yd} YDS`;
      c.font = '700 44px system-ui, sans-serif'; c.fillText(big, x0 + CW / 2, y0 + 56, CW - 30);
      c.font = '600 24px system-ui, sans-serif'; c.fillText(small, x0 + CW / 2, y0 + 100, CW - 30);
    });
    const tex = new THREE.CanvasTexture(phoneCanvas(canvas)); // (half its size on a phone)
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // a face on the back of each board, toward the way players come up to the tee
    const pos = [], uv = [], idx = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const W = 0.78, H = 0.52, Y = 1.22, Z = -0.066;
    holes.forEach((h, i) => {
      const [tx, tz] = h.tee, dx = h.line[2] - tx, dz = h.line[3] - tz, L = Math.hypot(dx, dz) || 1;
      const fx = dx / L, fz = dz / L, ax = -fz, az = fx;
      const x = tx - fx * 3.5 - ax * 3.2, z = tz - fz * 3.5 - az * 3.2;
      q.setFromAxisAngle(_up, Math.atan2(fx, fz));
      m.compose(v.set(x, turf(x, z), z), q, one);
      const u0 = (i % COLS) / COLS, u1 = u0 + 1 / COLS, v1 = 1 - Math.floor(i / COLS) / rows, v0 = v1 - 1 / rows;
      const base = pos.length / 3;
      // looking at it from behind the tee (toward +Z), local +X is on the left: the text starts there
      for (const [lx, ly, uu, vv] of [[W / 2, Y - H / 2, u0, v0], [-W / 2, Y - H / 2, u1, v0], [-W / 2, Y + H / 2, u1, v1], [W / 2, Y + H / 2, u0, v1]]) {
        v.set(lx, ly, Z).applyMatrix4(m);
        pos.push(v.x, v.y, v.z); uv.push(uu, vv);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const faces = new THREE.Mesh(geo, new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }));
    faces.name = 'GolfTeeBoards';
    return faces;
  }

  dispose() {
    this.teeMarks?.removeFromParent();
    this.teeMarks?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.group.removeFromParent();
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.line.remove();
    this.dialog.remove();
    // A live reload restores the round from its snapshot.
    this.on = null;
    golfTurfFocus.value.w = 0;
    this.impacts.clear();
    this.pinTag?.remove();
    this.pinTag = null;
    if (this.cameraSystem.override === this.camHook) this.cameraSystem.override = null;
    const p = this.cm.entities.person;
    if (p.golf) p.golf = null;
  }

  get active() { return !!this.on; }

  firstTee(name) {
    const key = name === 'Huron Hills Golf Course' ? 'hh' : name;
    const holes = course().holes;
    return holes.find((h) => h.course === key && h.ref === 1) ||
      holes.find((h) => h.course === key);
  }

  // the hole whose tee is under or beside the player
  teeNear(x, z) {
    const holes = course().holes;
    let best = -1, bd = 9;
    for (let i = 0; i < holes.length; i++) {
      const d = Math.hypot(holes[i].tee[0] - x, holes[i].tee[1] - z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  start(i, settings = DEFAULT_SETTINGS, practice = false, restoring = false, ghost = null) {
    const holes = course().holes, h = holes[i];
    if (!h) return;
    this.on = { course: h.course, settings: settingsFor(h.course, settings), ghost, recording: {}, recordingComplete: !restoring, practice, played: [], card: [], hole: i, strokes: 0, phase: 'address', power: 0, t: 0,
      ball: { x: h.tee[0], y: 0, z: h.tee[1], vx: 0, vy: 0, vz: 0 }, from: { x: h.tee[0], z: h.tee[1] }, aim: 0, club: 0, wait: 0 };
    this.swingHeld = !!this.cm.keys.up;
    this.beginHole(i, true, restoring);
    this.group.visible = true;
    this.camHook = this.camHook || ((dt, pos, look) => this.camera(dt, pos, look));
    this.cameraSystem.override = this.camHook;
    log(`[golf] teed off at ${h.course === 'hh' ? 'Huron Hills' : h.course}, hole ${h.ref} (par ${h.par}, ${Math.round(lineLength(h.line) * YD)} yd)`);
    this.onChange?.();
  }

  quit(words) {
    if (!this.on) return;
    const p = this.cm.entities.person;
    if (p.golf) {
      p.golf = null;
      // a step back from the ball, facing down the hole
      const a = this.on.aim;
      p.heading = Math.atan2(Math.cos(a) * 1, Math.sin(a));
      if (p.rig) p.rig.placed = false;
    }
    const practice = this.on.practice;
    this.on = null;
    golfTurfFocus.value.w = 0;
    this.impacts.clear();
    this.fastButton.hidden = true;
    if (!practice) this.keep();
    this.dialog.close();
    this.group.visible = false;
    this.line.classList.remove('show');
    if (this.cameraSystem.override === this.camHook) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    if (words) this.notice(words, 3);
    log('[golf] stopped playing');
    this.onChange?.();
  }

  hole() { return course().holes[this.on.hole]; }
  holeNumber() {
    const h = this.hole();
    return h.ref || this.on.played.length + 1;
  }

  beginHole(i, first, restoring = false) {
    const o = this.on, h = course().holes[i];
    this.impacts.clear();
    this.fastButton.hidden = true;
    o.hole = i;
    o.ghostShot = null;
    this.ghostBall.visible = this.ghostTrail.visible = false;
    o.strokes = 0;
    o.swings = 0;
    o.ball.x = h.tee[0]; o.ball.z = h.tee[1];
    o.ball.y = turf(h.tee[0], h.tee[1]) + BALL_R;
    o.ball.vx = o.ball.vy = o.ball.vz = 0;
    this.address();
    // the round's last hole says so, so its end comes as no surprise
    const left = roundHoles(h.course, o.settings.holeSet).some((k) => k !== i && !o.played.includes(k));
    this.notice(`Hole ${this.holeNumber()} · Par ${h.par} · ${Math.round(lineLength(h.line) * YD)} yards${left || first ? '' : ' · last hole'}`, first ? 3 : 2.6);
    if (!restoring) this.keep();
  }

  // the round as it stands, kept for the next time the app opens (cleared when it ends)
  keep() {
    if (this.on?.practice) return;
    const snapshot = this.snapshot();
    if (!save('golfRound', snapshot) && snapshot) {
      save('golfRound', { ...snapshot, recording: {}, recordingComplete: false });
    }
  }
  // the round saved when the app was last closed, taken up again with the player back at its ball (a round that was
  // stopped, or left by teleporting or getting into something, was cleared then, so one still saved was in play)
  resume() {
    if (this.on) return;
    const s = load('golfRound');
    if (!s || this.cm.activeMode !== 'person' || !Number.isFinite(s.ball?.x) || !Number.isFinite(s.ball?.z)) return;
    // taken there as a teleport is (its last steps and its fall reset), then stood at the ball
    this.cm.teleportActiveTo(s.ball.x, s.ball.z, this.cm.entities.person.heading);
    this.restore(s);
    if (!this.on) return;
    this.notice(`Round goes on · Hole ${this.holeNumber()}${this.on.card.length ? ` · ${this.total()}` : ''}`, 3);
    log(`[golf] took up the saved round: hole ${this.holeNumber()}, ${this.on.card.length} played`);
  }

  // the ball at rest: the player steps up to it with the club for the distance and lie, aimed down the hole
  address() {
    const o = this.on, h = this.hole(), b = o.ball;
    o.phase = 'address';
    o.planted = null;
    o.power = 0;
    o.shotAim = undefined;
    o.t = 0;
    o.from.x = b.x; o.from.z = b.z;
    const toPin = Math.hypot(h.pin[0] - b.x, h.pin[1] - b.z);
    const lie = o.strokes === 0 || (b.x === h.tee[0] && b.z === h.tee[1]) ? 'tee' : surfaceAt(b.x, b.z); // (teed again after a penalty too)
    o.lie = lie;
    o.canPutt = lie === 'green' || (lie !== 'tee' && lie !== 'bunker' && nearGreen(b.x, b.z));
    o.trajectory = o.spin = 'Normal';
    o.dist = Math.max(0.05, toPin);
    o.club = o.canPutt ? PUTTER : this.clubFor(o.dist);
    o.putt = !!CLUBS[o.club].putt;
    o.phi = 0;
    o.aim = this.aimFor(Math.min(o.dist, this.shot().total));
    this.clubSelect.replaceChildren(...CLUBS.flatMap((club, k) =>
      this.clubAllowed(k) ? [new Option(club.name, k)] : []));
    this.clubSelect.value = o.club;
    this.trajectory.value = this.spin.value = 'Normal';
    this.place();
    this.words.textContent = '';
    this.line.classList.add('show');
    this.say();
  }

  // straight at the pin when it's within reach, else at the hole's line where this club comes down (a dogleg's corner)
  aimFor(carry) {
    const o = this.on, h = this.hole(), b = o.ball, L = h.line;
    if (Math.hypot(h.pin[0] - b.x, h.pin[1] - b.z) <= carry * 1.1 || L.length <= 4) return Math.atan2(h.pin[1] - b.z, h.pin[0] - b.x);
    // the first point along the line that far from the ball
    for (let i = 2; i < L.length; i += 2) {
      const ax = L[i - 2], az = L[i - 1], bx = L[i], bz = L[i + 1];
      for (let t = 0; t <= 1; t += 0.05) {
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (Math.hypot(x - b.x, z - b.z) >= carry) {
          // only points past the ball along the hole
          if ((x - b.x) * (h.pin[0] - b.x) + (z - b.z) * (h.pin[1] - b.z) > 0) return Math.atan2(z - b.z, x - b.x);
        }
      }
    }
    return Math.atan2(h.pin[1] - b.z, h.pin[0] - b.x);
  }

  clubAllowed(k) {
    const club = CLUBS[k], o = this.on;
    return !!club && (!club.tee || o.lie === 'tee') && (!club.putt || o.canPutt);
  }

  carryFactor(k) {
    const lie = this.on.lie;
    if (lie === 'rough') return 0.85;
    if (lie === 'bunker') return k === SAND ? 0.85 : 0.7;
    return 1;
  }

  clubFor(distance) {
    for (let k = CHIP; k >= 0; k--) {
      if (this.clubAllowed(k) && this.shot(1, this.on.aim || 0, k).total >= distance) return k;
    }
    return this.on.lie === 'tee' ? 0 : 1;
  }

  selectClub(k) {
    const o = this.on;
    if (o.phase !== 'address' || !this.clubAllowed(k)) return;
    o.club = k;
    o.putt = !!CLUBS[k].putt;
    this.clubSelect.value = k;
    o.planted = null;
    this.place();
    this.say();
  }

  rollResistance(lie) {
    return SURFACE[lie].roll * (lie === 'green' ? 10 / GREEN_SPEED[this.on.settings.green] : 1);
  }

  shot(power = 1, aim = this.on.aim, k = this.on.club) {
    const o = this.on, club = CLUBS[k], b = o.ball;
    if (club.putt) {
      const resistance = this.rollResistance(o.lie);
      const speed = Math.sqrt(2 * SURFACE[o.lie].roll * club.carry * power);
      return { carry: 0, total: power ? speed ** 2 / (2 * resistance) : 0, speed };
    }
    const carry = club.carry * this.carryFactor(k) * power;
    const angle = club.launch * ANGLE[o.trajectory] * Math.PI / 180;
    const spin = club.spin * SPIN[o.spin] * Math.PI / 30;
    const x = b.x + Math.cos(aim) * carry, z = b.z + Math.sin(aim) * carry;
    const run = club.run * power / SPIN[o.spin];
    return { carry, total: carry + run * SURFACE[surfaceAt(x, z)].run, angle, spin, run, x, z };
  }

  say() {
    const o = this.on, h = this.hole();
    const addressing = ['address', 'power', 'accuracy'].includes(o.phase);
    const locked = ['accuracy', 'down', 'flight', 'rest'].includes(o.phase);
    const full = this.shot();
    const shot = locked ? this.shot(o.power, o.shotAim ?? o.aim) : full;
    const distance = Math.hypot(h.pin[0] - o.ball.x, h.pin[1] - o.ball.z);
    const units = o.putt ? 'ft' : 'yd', scale = o.putt ? 3.281 : YD;
    const format = (d) => `${o.putt ? (d * scale).toFixed(1) : Math.round(d * scale)} ${units}`;
    const penalty = o.putt ? 0 : Math.round((1 - this.carryFactor(o.club)) * 100);
    const reach = distance > full.total;
    this.words.textContent = `Hole ${this.holeNumber()} · Par ${h.par} · Stroke ${o.strokes + (addressing || o.phase === 'down' ? 1 : 0)} · ${format(distance)} to pin · ${CLUBS[o.club].name} · ${o.lie}${penalty ? ` (−${penalty}% carry)` : ''} · ${o.putt ? `Est. roll ${format(shot.total)}` : `${o.trajectory} trajectory · ${o.spin} spin · Est. carry ${format(shot.carry)} · Est. total ${format(shot.total)}`}${reach && addressing ? ' · Pin beyond club reach' : ''}`;
    this.controls.hidden = !addressing;
    this.read.hidden = !o.putt || o.phase !== 'address';
    this.trajectory.parentElement.hidden = this.spin.parentElement.hidden = o.putt;
    for (const control of this.controls.querySelectorAll('select, [data-aim]')) control.disabled = o.phase !== 'address';
    this.meter.hidden = !addressing;
    this.meter.querySelector('.golf-suggested').style.left = `${clamp(distance / (full.total || 1), 0, 1) * 100}%`;
    this.meter.querySelector('.golf-suggested').hidden = reach;
    this.swingButton.textContent = { address: 'Start swing', power: 'Lock power', accuracy: 'Set accuracy' }[o.phase] || 'Swing';
    this.paintMeter();
    this.updatePreview();
  }

  paintMeter() {
    const o = this.on;
    const accuracy = o.phase === 'accuracy';
    const zone = this.meter.querySelector('.golf-zone');
    zone.hidden = !accuracy;
    const width = o.zone || 0;
    zone.style.left = `${(0.2 - width) * 100}%`;
    zone.style.width = `${width * 200}%`;
    this.meter.classList.toggle('accuracy', accuracy);
    this.meter.querySelector('i').style.left = `${(accuracy ? o.cursor : o.phase === 'power' ? Math.min(1, o.cursor) : 0) * 100}%`;
  }

  activateSwing() {
    const o = this.on;
    if (!o || this.dialog.open) return;
    if (o.phase === 'address') {
      o.phase = 'power';
      o.cursor = 0;
    } else if (o.phase === 'power') {
      o.power = clamp(o.cursor, 0.002, 1);
      if (o.settings.swing === 'Three-click') {
        o.phase = 'accuracy';
        o.cursor = 1;
        o.zone = (o.putt ? 0.1 : 0.035 + 0.05 * (1 - Math.min(1, this.shot(o.power).carry / 205))) * DIFFICULTY[o.settings.difficulty][1];
      } else this.commitSwing(0);
    } else if (o.phase === 'accuracy') {
      const offset = o.cursor - 0.2;
      this.commitSwing(Math.sign(offset) * Math.max(0, Math.abs(offset) - o.zone) * 0.55);
    } else return;
    this.say();
  }

  commitSwing(error) {
    const o = this.on;
    o.shotAim = o.aim + error;
    o.phase = 'down';
    o.t = 0;
    o.top = o.phi || (o.putt ? 0.2 : 1);
  }

  // the player beside the ball, the club's head behind it; how far the club is drawn back says the pose
  swingFrame(phi) {
    const club = CLUBS[this.on.club], putt = !!club.putt;
    // the plane the hands and club swing in, in the player's own space: +Z toward the ball, +X down the hole
    const ay = putt ? -0.9 : -0.83, az = putt ? 0.43 : 0.56, al = Math.hypot(ay, az);
    const A = [0, ay / al, az / al], arm = 0.6, len = putt ? 0.86 : 1.0;
    const S = [0, putt ? 1.36 : 1.38, 0.2];
    const psi = putt ? phi : phi > 0 ? Math.min(phi * 1.45, phi + 1.25) : phi * 1.3;
    const hands = [-Math.sin(phi) * arm + S[0], S[1] + Math.cos(phi) * arm * A[1], S[2] + Math.cos(phi) * arm * A[2]];
    const dir = [-Math.sin(psi), Math.cos(psi) * A[1], Math.cos(psi) * A[2]];
    // the follow-through carries the hands up and round past the front shoulder
    if (phi < 0) { hands[1] += Math.min(0.5, -phi * 0.25); hands[2] -= Math.min(0.25, -phi * 0.1); }
    return { hands, dir, len, head: [hands[0] + dir[0] * len, hands[1] + dir[1] * len, hands[2] + dir[2] * len] };
  }

  // stands the player where the club's head meets the ball, facing it, and poses them
  place() {
    const o = this.on, p = this.cm.entities.person, b = o.ball;
    const h = Math.atan2(-Math.sin(o.aim), Math.cos(o.aim)); // their left down the aim
    const sn = Math.sin(h), cs = Math.cos(h);
    const rest = this.swingFrame(0).head;
    // local (x, z) → world: x along their left (cos h, -sin h), z ahead (sin h, cos h)
    // where they stand is set once as they line up; aiming after that only turns them on the spot
    if (!o.planted) {
      const fx = b.x - (rest[0] * cs + rest[2] * sn), fz = b.z - (-rest[0] * sn + rest[2] * cs);
      // on the grass as it's drawn, where the ball is, not sunk into it as people walking are
      o.planted = { x: fx, z: fz, y: Math.max(this.cm.getGroundHeight(fx, fz, 'person'), turf(fx, fz) - 0.02) };
    }
    const fx = o.planted.x, fz = o.planted.z, fy = o.planted.y;
    p.position.set(fx, fy, fz);
    p.heading = h;
    p.speed = p.verticalVel = 0;
    o.at = { x: fx, z: fz, h };
    this.pose(o.phi || 0);
  }

  pose(phi) {
    const o = this.on, p = this.cm.entities.person, f = this.swingFrame(phi);
    const g = p.golf || (p.golf = { pose: { hip: [0, 0.95, -0.06], shoulder: [0, 1.45, 0.16], hand: [0.02, 0.9, 0.5], foot: [0.24, 0.07, 0.02], standing: true, hands: [[0, 0, 0], [0, 0, 0]] } });
    const pz = g.pose;
    pz.foot[0] = CLUBS[o.club].putt ? 0.17 : 0.25;
    // both hands on the grip, the lead one above the other
    pz.hands[0][0] = f.hands[0]; pz.hands[0][1] = f.hands[1]; pz.hands[0][2] = f.hands[2];
    pz.hands[1][0] = f.hands[0] + f.dir[0] * 0.09; pz.hands[1][1] = f.hands[1] + f.dir[1] * 0.09; pz.hands[1][2] = f.hands[2] + f.dir[2] * 0.09;
    // the club, from the hands, into the world
    const h = p.heading, sn = Math.sin(h), cs = Math.cos(h);
    const wx = (l) => p.position.x + l[0] * cs + l[2] * sn, wz = (l) => p.position.z - l[0] * sn + l[2] * cs;
    this.club.position.set(wx(f.hands), p.position.y + f.hands[1], wz(f.hands));
    _v.set(f.dir[0] * cs + f.dir[2] * sn, f.dir[1], -f.dir[0] * sn + f.dir[2] * cs).normalize();
    _q.setFromUnitVectors(_up, _v);
    this.club.quaternion.copy(_q);
    // the shaft reaches down to the head; the head turned square to the line of play
    this.shaft.scale.y = f.len;
    this.head.position.set(0, f.len, 0);
    this.head.quaternion.setFromAxisAngle(_up, 0);
    this.club.scale.setScalar(1);
    this.club.updateMatrixWorld(true);
  }

  // the hole shown over the view wherever it is, trees or hills in the way: a marker on the pin with how far it is
  tagPin() {
    if (!this.on) return;
    const o = this.on, h = this.hole(), cam = this.cameraSystem.camera, el = this.cameraSystem.domElement;
    let t = this.pinTag;
    if (!t) {
      t = this.pinTag = document.createElement('div');
      t.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:5;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;font:700 15px system-ui,-apple-system,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8),0 0 8px rgba(0,0,0,.5);white-space:nowrap';
      t.innerHTML = '<span></span><svg width="18" height="12" viewBox="0 0 18 12" style="margin-top:2px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.7))"><path d="M1 1h16L9 11z" fill="#fff"/></svg>';
      document.body.appendChild(t);
    }
    const px = h.pin[0], pz = h.pin[1];
    _v.set(px, turf(px, pz) + 2.6, pz).project(cam);
    const shown = o.phase !== 'holed' && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && el;
    if (!shown) { t.style.display = 'none'; return; }
    const r = this.view();
    t.style.display = 'flex';
    t.style.left = `${r.left + (_v.x + 1) / 2 * r.width}px`;
    t.style.top = `${r.top + (1 - _v.y) / 2 * r.height}px`;
    const yd = Math.round(Math.hypot(px - o.ball.x, pz - o.ball.z) * YD), words = yd < 1 ? 'Hole' : `${yd} yd`;
    if (t.firstChild.textContent !== words) t.firstChild.textContent = words;
  }

  // player one's view on the screen: the whole canvas, or its left half in split screen
  view() {
    const r = this.cameraSystem.domElement.getBoundingClientRect();
    return document.body.classList.contains('split') ? { left: r.left, top: r.top, width: r.width / 2, height: r.height } : r;
  }

  update(dt) {
    if (this.teeMarksV !== TEE_MARKS_V) {
      this.teeMarks?.removeFromParent();
      this.teeMarks?.traverse((x) => { x.geometry?.dispose(); x.material?.map?.dispose(); x.material?.dispose?.(); });
      this.buildTeeMarks();
    }
    const o = this.on;
    if (!o) { if (this.pinTag) this.pinTag.style.display = 'none'; return; }
    const cm = this.cm, p = cm.entities.person, k = cm.keys;
    // another way of getting about, a teleport or a fall ends the round
    if (cm.activeMode !== 'person' || p.fallen || p.onBus || p.chute) return this.quit();
    // a teleport ends the round; a nudge (a car going by, a bump from something near the tee) only puts them back
    if (o.at) {
      const off = Math.hypot(p.position.x - o.at.x, p.position.z - o.at.z);
      if (off > 6) return this.quit();
      if (off > 0.05 && o.planted) { p.position.set(o.planted.x, o.planted.y, o.planted.z); p.heading = o.at.h; p.speed = p.verticalVel = 0; }
    }
    this.impacts.update(dt);
    const b = o.ball, club = CLUBS[o.club];
    const wasSwing = this.swingHeld;
    this.swingHeld = !!k.up;
    if (this.dialog.open) {
      if (this.dialog.querySelector('[data-yardage]') && this.bookPreview !== this.landingPreview()) this.drawBook();
      return;
    }
    if (this.swingHeld && !wasSwing && !this.line.contains(document.activeElement)) this.activateSwing();
    if (o.phase === 'address') {
      const turn = (Number(k.left) || 0) - (Number(k.right) || 0);
      if (turn) {
        o.aim -= turn * dt * (o.putt ? 0.3 : 0.6);
        this.place();
        this.say();
      }
    } else if (o.phase === 'power' || o.phase === 'accuracy') {
      const powerPass = o.phase === 'power';
      o.cursor += dt * (powerPass ? 0.8 : -0.95) * DIFFICULTY[o.settings.difficulty][0];
      if (o.cursor > 1.08 || o.cursor < 0) {
        o.phase = 'address';
        o.power = o.phi = 0;
        this.pose(0);
        this.say();
      } else {
        o.cursor = Math.min(o.cursor, 1.08);
        const top = o.putt ? 0.4 : 1.85;
        o.phi = top * Math.min(1, powerPass ? o.cursor : o.power);
        this.pose(o.phi);
        this.paintMeter();
      }
    } else if (o.phase === 'down') {
      o.t += dt;
      const T = club.putt ? 0.32 : 0.2, u = Math.min(1, o.t / T);
      o.phi = o.top * (1 - u * u);
      this.pose(o.phi);
      if (u >= 1) this.strike();
    } else if (o.phase === 'flight' || o.phase === 'rest' || o.phase === 'holed') {
      // the follow-through, held
      if (o.phi > -(club.putt ? o.top : 2.1)) { o.phi -= dt * (club.putt ? 1.6 : 11); this.pose(o.phi); }
      if (o.phase === 'flight') this.fly(dt);
      else if ((o.wait -= dt) <= 0) { this.next(); if (this.on !== o) return; }
    }
    // the golf words under player one's view: the middle of its half in split screen, not on the divider
    const mid = document.body.classList.contains('split') ? '25%' : '';
    if (this.line.style.left !== mid) this.line.style.left = mid;
    // the ball, kept a few pixels across however far the camera is
    this.ball.position.set(b.x, b.y, b.z);
    const cd = this.cameraSystem.camera.position.distanceTo(this.ball.position);
    // the ball as it's seen: a lit white golf ball sitting on the grass, its true size up close and only a little
    // bigger far off so it can still be followed
    if (!this.ballSeen || !this.ballSeen.v2) {
      if (this.ballSeen) { this.ballSeen.face.removeFromParent(); this.ballSeen.rim?.removeFromParent(); }
      const face = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.45, emissive: 0x5a5a5a, flatShading: true }), 1);
      face.frustumCulled = false;
      this.ballSeen = { face, v2: true };
      this.group.add(face);
    }
    const br = BALL_R * Math.max(1, Math.min(3, cd / 15)), mm = new THREE.Matrix4();
    mm.makeScale(br, br, br).setPosition(b.x, b.y - BALL_R + br, b.z);
    this.ballSeen.face.setMatrixAt(0, mm); this.ballSeen.face.instanceMatrix.needsUpdate = true;
    this.ballSeen.face.visible = o.phase !== 'holed';
    this.ball.visible = false;
    golfTurfFocus.value.set(b.x, b.z, 0, 1);
    this.updatePreview();
    this.tagPin();
    if (this.trail) { this.trail.removeFromParent(); this.trail.geometry.dispose(); this.trail = null; }
  }

  strike() {
    const o = this.on, club = CLUBS[o.club], p = o.power;
    o.strokes++;
    o.swings++;
    o.phase = 'flight';
    o.fast = false;
    o.flightBudget = 0;
    o.groundContact = false;
    const { x, z } = this.cm.golfWind || ZERO_WIND;
    o.flightWind = { x, z };
    o.treeSeed = (Math.imul(Math.round(o.ball.x * 1000), 31)
      ^ Math.round(o.ball.z * 1000) ^ Math.round(o.shotAim * 1e6) ^ o.swings) || 1;
    this.fastButton.hidden = false;
    this.fastButton.disabled = false;
    this.fastButton.textContent = 'Fast-forward shot';
    if ((o.lie === 'fairway' || o.lie === 'rough') && o.club >= 2 && !club.putt) {
      this.impacts.add(o.ball.x + 0.16 * Math.cos(o.shotAim), o.ball.z + 0.16 * Math.sin(o.shotAim), o.lie, o.shotAim);
    }
    const shot = this.launch(o, p, o.shotAim);
    this.previewGroup.visible = false;
    this.startRecording();
    if (this.sounds.v !== 2) this.sounds = { v: 2, club: strikeSound(false), putt: strikeSound(true), cup: this.sounds.cup };
    if (this.soundOn()) sound.play(club.putt ? this.sounds.putt : this.sounds.club, { volume: club.putt ? 0.35 + 0.4 * p : 0.55 + 0.4 * p, pitch: 0.95 + random() * 0.1 });
    if (!club.putt) rumble(0, 0.25 + 0.4 * p, 0.5 * p, 0.12);
    log(`[golf] stroke ${o.strokes} with the ${club.name}, ${Math.round(shot.total * YD)} yd estimated, from ${o.lie}`);
    this.say();
  }

  launch(o, power, aim) {
    const b = o.ball, club = CLUBS[o.club];
    o.carryPoint = null;
    o.rolled = 0;
    o.landed = false;
    const shot = this.shot(power, aim);
    const cx = Math.cos(aim), cz = Math.sin(aim);
    if (club.putt) {
      b.vx = cx * shot.speed; b.vz = cz * shot.speed; b.vy = 0;
      b.spin = 0;
      o.rolling = true;
    } else {
      const dh = turf(shot.x, shot.z) + BALL_R - b.y;
      const v = launchSpeed(shot.carry, shot.angle, shot.spin, Math.min(dh, shot.carry * Math.tan(shot.angle) * 0.5));
      b.vx = cx * Math.cos(shot.angle) * v; b.vz = cz * Math.cos(shot.angle) * v;
      b.vy = Math.sin(shot.angle) * v;
      b.spin = shot.spin;
      b.y += 0.01;
      o.rolling = false;
    }
    o.treeHit = false;
    o.treeQuery = null;
    o.shotRun = shot.run;
    o.hangTime = 0;
    return shot;
  }

  fastForward() {
    if (this.on?.phase !== 'flight' || this.on.fast) return;
    this.on.fast = true;
    this.fastButton.disabled = true;
    this.fastButton.textContent = 'Fast-forwarding…';
  }

  controllerY() {
    if (this.on?.phase === 'flight') this.fastForward();
    else if (this.on?.phase === 'address') this.yardageBook();
  }

  fly(dt) {
    const o = this.on;
    o.flightBudget = Math.min(MAX_SHOT_STEPS * SHOT_STEP, o.flightBudget + dt * (o.fast ? 8 : 1));
    for (let step = 0; step < MAX_SHOT_STEPS && o.flightBudget >= SHOT_STEP && o.phase === 'flight'; step++) {
      o.flightBudget -= SHOT_STEP;
      const outcome = this.advanceBall(o, SHOT_STEP);
      this.recordPosition();
      if (!outcome) continue;
      this.fastButton.hidden = true;
      o.fast = false;
      if (outcome === 'water') this.penalty('In the water');
      else if (outcome === 'holed') this.holed();
      else this.stopped();
    }
    this.updateGhost(o.hangTime);
  }

  // the ball through the air, bouncing and rolling, in small steps
  advanceBall(o, dt, preview = false) {
    const b = o.ball, h = this.hole();
    const steps = Math.ceil(dt / SHOT_STEP);
    const step = dt / steps;
    o.hangTime += dt;
    // the wind (outdoors.js, the airport's, a little less down at a ball's height) and the trees it might meet
    const wind = preview ? this.cm.golfWind || ZERO_WIND : o.flightWind;
    if (!preview && (!o.treeQuery || Math.hypot(b.x - o.treeQuery.x, b.z - o.treeQuery.z) > 4)) {
      o.treeQuery = { x: b.x, z: b.z, trees: this.treesNear(b.x, b.z, 29) };
    }
    const trees = preview ? [] : o.treeQuery.trees;
    for (let s = 0; s < steps; s++) {
      if (!o.rolling) {
        const a = airAccel(b.vx, b.vy, b.vz, b.spin || 0, wind.x, wind.z);
        b.vx += a.x * step; b.vy += a.y * step; b.vz += a.z * step;
        b.spin = (b.spin || 0) * (1 - step / SPIN_DECAY);
        b.x += b.vx * step; b.y += b.vy * step; b.z += b.vz * step;
        if (trees.length) this.throughTrees(b, trees, step);
        const g = turf(b.x, b.z) + BALL_R;
        if (b.y > g) continue;
        b.y = g;
        if (!o.landed) o.carryPoint = [b.x, b.y, b.z];
        if (inWater(b.x, b.z)) return 'water';
        const lie = surfaceAt(b.x, b.z), surf = SURFACE[lie];
        if (!preview && !o.groundContact) {
          o.groundContact = true;
          if (lie !== 'bunker' && b.vy <= -2.5) this.impacts.add(b.x, b.z, lie);
        }
        // straight in the cup on the fly, or close enough to drop off the bounce
        if (Math.hypot(b.x - h.pin[0], b.z - h.pin[1]) < CUP_R + 0.03 && Math.hypot(b.vx, b.vz) < 9) return 'holed';
        // backspin takes some of the hop out of a landing (a wedge sits down where a driver bounds on)
        b.vy = -b.vy * surf.bounce * (o.landed ? 1 : 1 - Math.min(0.5, (b.spin || 0) / 2000));
        // (a ball dropping out of a tree, its run long gone, only bounces and stops)
        if (o.treeHit) { b.vx *= 0.5; b.vz *= 0.5; }
        if (!o.landed) {
          // the first landing takes most of the speed off, as a real ball's spin and the drag it has slowed by do: what's
          // left carries it the club's run for this surface (less for a shorter swing), the hop and the roll together
          o.landed = true;
          const run = o.shotRun * surf.run;
          let hop = 0, a = this.rollResistance(lie);
          for (let up = b.vy; up >= 1.2; up *= surf.bounce) hop += 2 * up / 9.8; // the time in the air, every hop
          const v = run > 0 ? a * (Math.sqrt(hop * hop + 2 * run / a) - hop) : 0, sp = Math.hypot(b.vx, b.vz) || 1;
          b.vx *= v / sp; b.vz *= v / sp;
        }
        if (b.vy < 1.2) { b.vy = 0; o.rolling = true; }
      } else {
        const sp = Math.hypot(b.vx, b.vz);
        const resistance = this.rollResistance(surfaceAt(b.x, b.z));
        // down the slope (a rolling ball takes 5/7 of it), and slowed by the grass
        const [gx, gz] = slope(b.x, b.z);
        b.vx -= 7 * gx * step; b.vz -= 7 * gz * step;
        const slow = resistance * step;
        const sp2 = Math.hypot(b.vx, b.vz);
        if (sp2 <= slow) { b.vx = b.vz = 0; } else { b.vx *= 1 - slow / sp2; b.vz *= 1 - slow / sp2; }
        b.x += b.vx * step; b.z += b.vz * step;
        b.y = turf(b.x, b.z) + BALL_R;
        if (trees.length) this.throughTrees(b, trees, step);
        o.rolled += sp * step;
        const toCup = Math.hypot(b.x - h.pin[0], b.z - h.pin[1]);
        // in: over the cup slowly enough to drop (a real one lips out above about 1.3 m/s, less off-centre)
        if (toCup < CUP_R && sp < 1.4 * Math.sqrt(1 - (toCup / CUP_R) ** 2 * 0.6)) return 'holed';
        if (inWater(b.x, b.z)) return 'water';
        // at rest: still, and not on a slope steep enough to move it
        // (still where the grass holds it against the slope: on a green up to about 8%, the fairway about 13%)
        if (Math.hypot(b.vx, b.vz) < 0.04 && Math.hypot(gx, gz) * 7 < resistance) return 'rest';
        if (o.hangTime > 25) return 'rest';
      }
    }
  }

  // the trees within r of (x, z): { x, z, g (the ground at its foot), trunk, h }
  treesNear(x, z, r) {
    const out = this._trees || (this._trees = []);
    out.length = 0;
    for (const c of this.cm.nearColliders?.(x, z, r) || []) {
      const k = c.knock;
      if (!k || k.kind !== 'tree' || k.down || (k.x - x) ** 2 + (k.z - z) ** 2 > r * r) continue;
      const h = k.height || 8;
      out.push({ x: k.x, z: k.z, g: groundHeight(k.x, k.z), trunk: k.trunk || 0.2, h });
    }
    return out;
  }
  // A ball among the trees: off a trunk it glances away, and in a crown each metre it goes through has a chance of
  // clipping a branch, which takes most of its speed and turns it, mostly down; the leaves slow it a little as it goes
  throughTrees(b, trees, step) {
    const o = this.on;
    const sample = () => {
      let seed = o.treeSeed;
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      o.treeSeed = seed;
      return (seed >>> 0) / 4294967296;
    };
    for (const t of trees) {
      const dx = b.x - t.x, dz = b.z - t.z, d = Math.hypot(dx, dz), up = b.y - t.g;
      if (up < 0 || up > t.h) continue;
      const tr = t.trunk * (up < 0.5 ? 1.4 : 1) + BALL_R;
      if (up < t.h * TRUNK_TOP && d < tr) {
        const nx = dx / (d || 1), nz = dz / (d || 1), into = b.vx * nx + b.vz * nz;
        b.x = t.x + nx * tr; b.z = t.z + nz * tr;
        if (into < 0) {
          // back off the bark at about half the speed it hit with, sliding on along it a little slower
          const tx = b.vx - into * nx, tz = b.vz - into * nz;
          b.vx = tx * 0.75 - into * 0.45 * nx; b.vz = tz * 0.75 - into * 0.45 * nz;
          this.treeKnock(Math.abs(into), b);
        }
        continue;
      }
      if (o.rolling) continue;
      const rx = Math.max(1.6, t.h * CROWN_RX), ry = t.h * CROWN_RY, cy = t.h * CROWN_Y;
      const e = (d / rx) ** 2 + ((up - cy) / ry) ** 2;
      if (e > 1) continue;
      const sp = Math.hypot(b.vx, b.vy, b.vz);
      // the leaves and twigs
      const keep = 1 - Math.min(0.5, 0.6 * step);
      b.vx *= keep; b.vy *= keep; b.vz *= keep;
      // a branch, more likely deeper in
      if (sample() < sp * step * 0.3 * (1.3 - e)) {
        const k = 0.2 + sample() * 0.35, a = sample() * Math.PI * 2, spread = sp * k * 0.8;
        b.vx = b.vx * k * 0.5 + Math.cos(a) * spread * 0.6;
        b.vz = b.vz * k * 0.5 + Math.sin(a) * spread * 0.6;
        b.vy = Math.min(b.vy * k * 0.3, 0) - sample() * spread * 0.4;
        b.spin = (b.spin || 0) * 0.3;
        this.treeKnock(sp * 0.4, b);
      }
    }
  }
  // the ball's knock on wood: its run on landing is gone, and a tock
  treeKnock(speed, b) {
    const o = this.on;
    if (!o.treeHit) log(`[golf] into a tree at ${Math.round(speed * 2.237)} mph`);
    o.treeHit = true;
    o.landed = true;
    if (speed > 2 && this.soundOn()) sound.play(this.sounds.putt, { volume: Math.min(0.5, 0.15 + speed * 0.02), pitch: 1.5 + random() * 0.4 });
  }

  stopped() {
    const o = this.on, b = o.ball, h = this.hole();
    b.vx = b.vy = b.vz = 0;
    // out of bounds: well off the hole, and not on any of the course's greens or fairways
    const off = distToLine(h.line, b.x, b.z);
    const lie = surfaceAt(b.x, b.z);
    if (off > 85 && (lie === 'rough' || off > 160)) return this.penalty('Out of bounds');
    this.finishRecording(lie);
    o.phase = 'rest';
    o.wait = 1.4;
    const yd = Math.round(Math.hypot(h.pin[0] - b.x, h.pin[1] - b.z) * YD);
    log(`[golf] at rest on ${lie}, ${yd} yd from the pin`);
    // a hole that's got away: picked up at five over par, counted as one more, and on to the next
    if (o.legacy && o.strokes >= h.par + 5) this.pickUp();
    else this.keep();
  }

  pickUp() {
    const o = this.on, h = this.hole();
    o.pickedUp = true;
    o.strokes++;
    o.phase = 'holed';
    o.wait = 2.6;
    // (its number before it's counted played: off Huron Hills the number is how many are played)
    const n = this.holeNumber();
    o.card.push({ ref: n, par: h.par, strokes: o.strokes });
    o.played.push(o.hole);
    this.keep();
    this.notice(`Picked up · ${o.strokes}`, 2.4);
    log(`[golf] picked up on ${n} at ${o.strokes} (par ${h.par})`);
    this.controls.hidden = this.meter.hidden = true;
    this.words.textContent = `Hole ${n} · ${o.strokes} · ${this.total()}${this.ghostScore()}`;
  }

  penalty(words) {
    const o = this.on, b = o.ball;
    this.finishRecording(words);
    o.strokes++;
    b.x = o.from.x; b.z = o.from.z;
    b.y = turf(b.x, b.z) + BALL_R;
    b.vx = b.vy = b.vz = 0;
    o.phase = 'rest';
    o.wait = 1.6;
    o.again = true;
    this.notice(`${words} · one stroke penalty`, 2.4);
    this.keep();
    log(`[golf] ${words.toLowerCase()}: a stroke and the shot again`);
  }

  holed() {
    const o = this.on, h = this.hole(), b = o.ball;
    this.finishRecording('Holed');
    b.x = h.pin[0]; b.z = h.pin[1]; b.y = turf(b.x, b.z) - 0.05;
    b.vx = b.vy = b.vz = 0;
    o.phase = 'holed';
    o.wait = 3.2;
    const diff = o.strokes - h.par;
    const words = o.strokes === 1 ? 'Hole in one!' : RESULT[diff] || `${o.strokes} strokes`;
    const n = this.holeNumber();
    o.card.push({ ref: n, par: h.par, strokes: o.strokes });
    o.played.push(o.hole);
    this.keep();
    this.notice(words, 2.8);
    if (this.soundOn()) sound.play(this.sounds.cup, { volume: 0.8 });
    rumble(0, 0.2, 0.35, 0.15);
    log(`[golf] holed out on ${n} in ${o.strokes} (par ${h.par}): ${words}`);
    this.controls.hidden = this.meter.hidden = true;
    this.words.textContent = `Hole ${n} · ${o.strokes} · ${this.total()}${this.ghostScore()}`;
  }

  total() {
    const card = this.on.card;
    const s = card.reduce((t, c) => t + c.strokes, 0), d = s - card.reduce((t, c) => t + c.par, 0);
    return `${s} for ${card.length} ${card.length === 1 ? 'hole' : 'holes'} (${d === 0 ? 'even' : d > 0 ? `+${d}` : d})`;
  }

  // after a shot: up to the ball; after holing out: on to the next tee, or the round's done
  next() {
    const o = this.on;
    if (o.phase === 'rest') { o.again = false; o.phi = 0; this.address(); return; }
    if (o.practice) {
      o.phase = 'results';
      this.showDialog(`Hole ${this.holeNumber()} · ${this.total()}`, '<button type="button">Replay hole</button><button type="button">Exit practice</button>');
      const [replay, exit] = this.dialog.querySelectorAll('button');
      replay.onclick = () => {
        this.dialog.close();
        o.card = [];
        o.played = [];
        this.beginHole(o.hole, true);
      };
      exit.onclick = () => this.quit();
      this.dialog.oncancel = (event) => {
        event.preventDefault();
        exit.onclick();
      };
      return;
    }
    const h = this.hole();
    const same = roundHoles(h.course, o.settings.holeSet);
    const at = same.indexOf(o.hole) + 1;
    const n = [...same.slice(at), ...same.slice(0, at)].find((i) => !o.played.includes(i));
    if (n === undefined) {
      save('golfRound', null);
      let best = '';
      if (!o.pickedUp && o.card.length === same.length && same.every((i) => o.played.includes(i))) {
        const s = o.card.reduce((t, c) => t + c.strokes, 0), all = load('golfDivisionBest') || {}, key = division(h.course, o.settings), was = bestFor(h.course, o.settings, all);
        if (!Number.isFinite(was) || s < was) { all[key] = s; save('golfDivisionBest', all); if (Number.isFinite(was)) best = ' · a new best'; }
        else best = ` · best ${was}`;
        if (o.recordingComplete && (s < was || !Number.isFinite(was) || (s === was && !this.replayFor(h.course, o.settings)))) {
          save(`golfReplay:${key}`, { score: s, card: o.card, shots: o.recording });
        }
      }
      return this.quit(`Round over · ${this.total()}${best}`);
    }
    o.phi = 0;
    this.beginHole(n, false);
  }

  // the camera: behind the ball down the line while the player lines up, then after the ball as it flies and rolls
  camera(dt, pos, look) {
    const o = this.on;
    if (!o) return false;
    const b = o.ball, club = CLUBS[o.club];
    if (o.phase === 'address' || o.phase === 'power' || o.phase === 'accuracy' || o.phase === 'down' || (o.phase === 'rest' && o.again)) {
      const d = o.dist, aim = o.aim;
      const cx = Math.cos(aim), cz = Math.sin(aim), back = club.putt ? 4 + Math.min(d, 15) * 0.15 : 9, side = 0;
      const px = b.x - cx * back - cz * side, pz = b.z - cz * back + cx * side;
      pos.set(px, Math.max(turf(px, pz), b.y) + (club.putt ? 2.2 + Math.min(d, 15) * 0.12 : 4.5), pz);
      const ahead = club.putt ? Math.min(d * 0.5, 4) : 6, lx = b.x + cx * ahead, lz = b.z + cz * ahead;
      look.set(lx, Math.max(turf(lx, lz), b.y) + 0.4, lz);
      return 4;
    }
    // following: behind the ball the way it's going, higher the farther it is from where it was hit
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.5) { o.camDir = Math.atan2(b.vz, b.vx); }
    const d = o.camDir ?? o.aim, cx = Math.cos(d), cz = Math.sin(d);
    const back = club.putt ? 3.5 : 11, px = b.x - cx * back, pz = b.z - cz * back;
    pos.set(px, Math.max(turf(px, pz) + (club.putt ? 1.6 : 3.2), b.y + (club.putt ? 1.2 : 2)), pz);
    look.set(b.x + cx * 2, b.y, b.z + cz * 2);
    return o.phase === 'flight' ? (club.putt ? 3 : 2.4) * (o.fast ? 4 : 1) : 1.6;
  }

  snapshot() {
    const o = this.on;
    if (!o) return null;
    // the holes by course and number, not by place in the list, which a change to the course data can reorder
    const holes = course().holes, h = holes[o.hole];
    return { course: h.course, ref: h.ref, playedRefs: o.played.map((i) => holes[i]?.ref), card: o.card,
      ball: o.phase === 'flight' ? { x: o.from.x, z: o.from.z } : { x: o.ball.x, z: o.ball.z },
      aim: o.aim, again: o.again, club: o.club, trajectory: o.trajectory, spin: o.spin, settings: o.settings,
      swings: o.swings - (o.phase === 'flight' ? 1 : 0),
      strokes: o.strokes - (o.phase === 'flight' ? 1 : 0), practice: o.practice, legacy: o.legacy,
      recording: o.recording, recordingComplete: o.recordingComplete, ghostScore: o.ghost?.score,
      pickedUp: o.pickedUp, completedHole: o.phase === 'holed' || o.phase === 'results' };
  }
  restore(s) {
    if (!s) return;
    const holes = course().holes;
    const at = (ref) => holes.findIndex((h) => h.course === s.course && h.ref === ref);
    const i = s.course !== undefined ? at(s.ref) : s.hole;
    if (!Number.isFinite(i) || !holes[i]) return;
    const replay = s.ghostScore === undefined ? null : this.replayFor(holes[i].course, settingsFor(holes[i].course, s.settings));
    this.start(i, s.settings, !!s.practice, true, replay?.score === s.ghostScore ? replay : null);
    const o = this.on;
    o.recording = s.recording || {};
    o.recordingComplete = !!s.recordingComplete;
    o.strokes = s.strokes | 0;
    o.swings = s.swings ?? o.recording[this.holeNumber()]?.length ?? 0;
    o.legacy = s.legacy ?? !s.settings;
    // Old scorecards did not distinguish pickups from hole-outs.
    o.pickedUp = s.pickedUp ?? (!s.settings && Array.isArray(s.card) && s.card.some((entry) => entry.strokes >= entry.par + 6));
    o.card = Array.isArray(s.card) ? s.card : [];
    o.played = Array.isArray(s.playedRefs) ? s.playedRefs.map(at).filter((k) => k >= 0) : Array.isArray(s.played) ? s.played : [];
    if (Number.isFinite(s.ball?.x) && Number.isFinite(s.ball?.z)) { o.ball.x = s.ball.x; o.ball.z = s.ball.z; o.ball.y = turf(s.ball.x, s.ball.z) + BALL_R; }
    o.again = !!s.again;
    this.address();
    if (this.clubAllowed(s.club)) this.selectClub(s.club);
    if (Object.hasOwn(ANGLE, s.trajectory)) o.trajectory = this.trajectory.value = s.trajectory;
    if (Object.hasOwn(SPIN, s.spin)) o.spin = this.spin.value = s.spin;
    if (Number.isFinite(s.aim)) o.aim = s.aim;
    o.planted = null;
    this.place();
    this.say();
    if (s.completedHole) {
      o.phase = 'holed';
      o.wait = 0;
      this.controls.hidden = this.meter.hidden = true;
      this.previewGroup.visible = false;
      this.words.textContent = `Hole ${this.holeNumber()} · ${o.strokes} · ${this.total()}${this.ghostScore()}`;
    }
    this.keep();
  }
}

hot(import.meta).accept();
