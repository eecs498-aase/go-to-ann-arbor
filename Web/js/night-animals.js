// Feral animals at night, and a paintball gun. When the game shows night (lighting.js's look is 'midnight': the Night
// button, or "Now" after dark) and the player is on foot, Ann Arbor's night animals come out some tens of metres away
// and come at the player: raccoons, and once the gun is upgraded coyotes too. On foot at night the player carries a
// paintball gun: a click on the city (a click, not a drag, so the orbit camera still works) or the fire key shoots a
// paintball along the view, in an arc. Enough paint and an animal is chased off: it turns tail and runs, and is gone.
// By day none come out, and any still about run off. Each kind of animal is a row of ANIMALS, so another (a skunk, a
// goose) is one more row; each is built here from a few low-poly shapes and runs on four swinging legs.
import * as THREE from 'three/webgpu';
import { vertexColor, normalView, positionViewDirection, vec3 } from 'three/tsl';
import { groundHeight } from './terrain.js';
import { log, save, load } from '../lamp-game.js';
import { report } from './game-events.js';

// the animals, by level: hit points, speed (m/s), and their shape in metres (body length, height at the shoulder) and
// colours
const ANIMALS = [
  null,
  // (legH: leg length, legR: leg radius, bh: half the body's height, girth: half its width, head: the head's radius,
  // snout: muzzle length, ear: ear size, tail and tailR: the tail's length and radius)
  { level: 1, kind: 'raccoon', name: 'Raccoons', hp: 3, speed: 2.0, len: 0.55, shoulder: 0.28, girth: 0.1, bh: 0.075, legH: 0.11, legR: 0.024,
    head: 0.075, snout: 0.07, ear: 0.03, tail: 0.34, tailR: 0.042, tailUp: -1.25, coat: 0x8a8278, belly: 0xa69e92, dark: 0x111010,
    light: 0xe8e2d8, legC: 0x2a2724, mask: true, rings: true, hunch: true, gait: 7.5 },
  { level: 2, kind: 'coyote', name: 'Coyotes', hp: 9, speed: 2.8, len: 0.95, shoulder: 0.58, girth: 0.12, bh: 0.11, legH: 0.36, legR: 0.04, knee: 0.22,
    head: 0.075, snout: 0.15, ear: 0.075, tail: 0.38, tailR: 0.06, tailUp: -2.55, coat: 0xa87a48, belly: 0xe0c99c, dark: 0x2e241a,
    light: 0xe8dcc4, legC: 0x9a7246, neck: true, gait: 5.2 },
  // the rare one: a black bear, one a night once enough are chased off; a slow walk and a short charge when close
  // three times a real one's size in every dimension, so it towers over the player; its walk slowed to match its
  // stride
  { level: 3, kind: 'black bear', name: 'Black bear', hp: 30, speed: 1.3, charge: 4.2, bite: 2, len: 4.8, shoulder: 2.7, girth: 1.02, bh: 0.72,
    legH: 1.32, legR: 0.34, hips: 0.36, swing: 0.38, head: 0.6, snout: 0.39, ear: 0.195, tail: 0.24, tailR: 0.21, tailUp: -1.9, coat: 0x4a382b, belly: 0x4a382b,
    dark: 0x14100d, light: 0xd8b888, muzzle: 0xd8b888, chest: 0xa8865e, headC: 0x544032, legC: 0x4a382b, paws: true, rump: true,
    roundEars: true, gait: 1.1, scale: 3, boss: true }
];
const BOSS_AT = 15; // chased off in a night before the bear comes
// the paintball gun by tier: defeats to reach it, damage a ball, shots a second, its paint
const GUN = [
  { kills: 0, damage: 1, rate: 4, paint: 0xff2f9a },
  { kills: 5, damage: 3, rate: 7, paint: 0x24e0ff }
];

const BALL_SPEED = 38, GRAVITY = 9.8, BALL_R = 0.06, MAX_BALLS = 48, MAX_SPLATS = 60;
const SPAWN_NEAR = 30, SPAWN_FAR = 45, HEARTS = 3;
const _dir = new THREE.Vector3(), _ndc = new THREE.Vector2(), _ray = new THREE.Raycaster(), _m = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _col = new THREE.Color();

// Two materials for every animal and all their colours (a new material is a new shader to build, a stall the first
// time it's drawn): fur lit and flat shaded, the town's low-poly look, and eyes that shine unlit. Each colour is in
// the shape's own vertex colours, a copy of the shape for each colour.
const furMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
// (a little of their own colour given back, so a grey raccoon on a dark street at night still reads; not a glow)
// and a faint cool rim where the fur turns away from the view, so even the black bear's outline parts from the road
// (stronger on a dark coat: its brightness taken off it)
const _lum = vertexColor().dot(vec3(0.3, 0.55, 0.15));
furMat.emissiveNode = vertexColor().mul(0.22).add(vec3(0.5, 0.56, 0.68).mul(normalView.dot(positionViewDirection).abs().oneMinus().pow(2.5))
  .mul(_lum.oneMinus().mul(0.55).add(0.08)));
const eyeMat = new THREE.MeshBasicNodeMaterial({ vertexColors: true });
const mat = (hex, glow = 0) => ({ hex, glow });
const geos = {
  ball: new THREE.SphereGeometry(1, 10, 7),
  cone: new THREE.ConeGeometry(1, 1, 6),
  leg: new THREE.CylinderGeometry(1, 0.8, 1, 6).translate(0, -0.5, 0)
};
const coloured = new Map();
function colouredGeo(geo, hex) {
  const k = `${geo.uuid}:${hex}`;
  if (!coloured.has(k)) {
    const c = geo.clone(), n = c.attributes.position.count, col = new Float32Array(n * 3);
    _col.setHex(hex);
    for (let i = 0; i < n; i++) _col.toArray(col, i * 3);
    c.setAttribute('color', new THREE.BufferAttribute(col, 3));
    coloured.set(k, c);
  }
  return coloured.get(k);
}
const mesh = (geo, m) => new THREE.Mesh(colouredGeo(geo, m.hex), m.glow ? eyeMat : furMat);

// The health bar over each animal: a dark backing and a fill that shrinks from the right, green, then yellow, then
// red as it drops. Unlit, so it reads at night; drawn after the bodies and never writing depth, the fill a hair in
// front of its backing. One shape and four materials for every bar.
const BAR_H = 0.07;
const barGeo = new THREE.PlaneGeometry(1, 1);
const fillGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0); // its left edge at 0, so scale.x is the share left
const barMat = (color, opacity) => new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity, depthWrite: false });
const BAR_BACK = barMat(0x0b0d12, 0.8);
const BAR_FILL = [barMat(0x3ad04a, 1), barMat(0xf2c81e, 1), barMat(0xf0402c, 1)]; // over half, over a quarter, under
function buildBar(a) {
  const w = a.len * 0.7, group = new THREE.Group();
  const back = new THREE.Mesh(barGeo, BAR_BACK), fill = new THREE.Mesh(fillGeo, BAR_FILL[0]);
  back.scale.set(w + 0.03, BAR_H + 0.03, 1);
  fill.scale.set(w, BAR_H, 1);
  fill.position.set(-w / 2, 0, 0.004);
  back.renderOrder = 10; fill.renderOrder = 11;
  group.add(back, fill);
  return { group, fill, w };
}

// An animal of row `a`, built once: a level body on four legs hung from hip and shoulder pivots (feet on the ground
// at rest), a head with its muzzle, ears and eyes that shine as real ones do in headlights, and a tail. A raccoon is
// long, low and hunched, with a black mask and a ringed tail; a coyote long-legged, with a narrow muzzle, big upright
// ears and a low bushy dark-tipped tail; the bear heavy, its rump over its shoulders, on thick legs with paws.
function buildAnimal(a) {
  const g = new THREE.Group(), L = a.len, R = a.girth, bh = a.bh, hd = a.head;
  const bodyY = a.legH + bh * 0.7;
  const part = (geo, m, sx, sy, sz, x, y, z, parent = g) => {
    const o = mesh(geo, m);
    o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true;
    parent.add(o); return o;
  };
  const coat = mat(a.coat);
  part(geos.ball, coat, R, bh, L * 0.5, 0, bodyY, 0);
  part(geos.ball, mat(a.belly), R * 0.85, bh * 0.7, L * 0.4, 0, bodyY - bh * 0.35, 0.02);
  if (a.hunch) part(geos.ball, coat, R * 0.9, bh * 0.9, L * 0.3, 0, bodyY + bh * 0.35, -L * 0.08); // the hunched back
  if (a.rump) part(geos.ball, coat, R * 0.72, bh * 0.62, L * 0.24, 0, bodyY + bh * 0.48, L * 0.16); // the shoulder hump
  // the head, at the front: on a raised neck on a coyote
  const head = new THREE.Group();
  const headY = bodyY + (a.neck ? bh * 1.5 : a.rump ? bh * 0.25 : bh * 0.2), headZ = L * 0.5 + hd * (a.neck ? 0.5 : 0.55);
  head.position.set(0, headY, headZ);
  g.add(head);
  if (a.neck) { const n = part(geos.ball, coat, R * 0.6, bh * 1.1, R * 0.7, 0, bodyY + bh * 0.8, L * 0.42); n.rotation.x = 0.5; }
  part(geos.ball, a.headC ? mat(a.headC) : coat, hd * (a.rump ? 1.1 : 1), hd * 0.9, hd, 0, 0, 0, head);
  if (a.chest) part(geos.ball, mat(a.chest), R * 0.55, bh * 0.55, L * 0.12, 0, bodyY - bh * 0.05, L * 0.4); // a paler chest
  // the muzzle, a cone pointing forward (pale on a raccoon, tan on the bear)
  const mz = a.muzzle || (a.mask ? a.light : a.coat), mr = a.neck ? hd * 0.42 : hd * 0.55;
  const snout = part(geos.cone, mat(mz), mr, a.snout, mr, 0, -hd * 0.25, hd * 0.75 + a.snout * 0.45, head);
  snout.rotation.x = Math.PI / 2;
  part(geos.ball, mat(a.dark), mr * 0.45, mr * 0.4, mr * 0.4, 0, -hd * 0.25, hd * 0.75 + a.snout * 0.95, head); // nose
  if (a.mask) {
    part(geos.ball, mat(a.dark), hd * 1.06, hd * 0.34, hd * 0.75, 0, hd * 0.12, hd * 0.38, head); // the black band over the eyes
    part(geos.ball, mat(a.light), hd * 0.8, hd * 0.24, hd * 0.6, 0, hd * 0.5, hd * 0.4, head); // the pale brow
  }
  for (const side of [1, -1]) {
    part(geos.ball, mat(0xfff2a0, 2.5), hd * 0.17, hd * 0.17, hd * 0.12, side * hd * 0.4, hd * 0.15, hd * 0.9, head); // eyeshine
    if (a.roundEars || a.mask) part(geos.ball, mat(a.mask ? a.coat : a.dark), a.ear, a.ear, a.ear * 0.55, side * hd * (a.roundEars ? 0.8 : 0.55), hd * 0.85, -hd * 0.1, head);
    else { const ear = part(geos.cone, coat, a.ear * 0.5, a.ear * 1.6, a.ear * 0.3, side * hd * 0.5, hd * 0.8 + a.ear * 0.6, -hd * 0.15, head); ear.rotation.z = -side * 0.15; }
  }
  // the legs: pivots at the hips and shoulders, so a walk is each leg swung about its top; paws on the bear
  const legs = [];
  for (const [fx, fz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(fx * R * 0.6, a.legH, fz * L * (a.hips || 0.32));
    g.add(pivot);
    // thigh and shin, bent at the knee on a coyote (forward at the back, back at the front), the foot still under
    // the hip and the leg's whole height still `legH`
    const k = a.knee ? (fz > 0 ? a.knee : -a.knee) : 0, h = a.legH / 2 / Math.cos(k), legM = mat(a.legC);
    const thigh = new THREE.Group();
    thigh.rotation.x = k;
    pivot.add(thigh);
    part(geos.leg, legM, a.legR, h + 0.01, a.legR, 0, 0, 0, thigh);
    const shin = new THREE.Group();
    shin.position.y = -h; shin.rotation.x = -2 * k;
    thigh.add(shin);
    part(geos.leg, legM, a.legR * 0.8, h, a.legR * 0.8, 0, 0, 0, shin);
    if (a.paws) part(geos.ball, mat(a.dark), a.legR * 1.1, a.legR * 0.45, a.legR * 1.35, 0, -h + a.legR * 0.45, a.legR * 0.35, shin);
    legs.push(pivot);
  }
  // the tail, out behind: thick and ringed on a raccoon, bushy and dark-tipped hanging low on a coyote, a stub on a bear
  const tail = new THREE.Group();
  tail.position.set(0, bodyY + bh * 0.3, -L * 0.48);
  tail.rotation.x = a.tailUp;
  g.add(tail);
  const n = a.rings ? 7 : a.paws ? 1 : 3;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, dark = a.rings ? i % 2 === 1 : n > 1 && i === n - 1;
    const r = a.tailR * (a.rings ? 1 - t * 0.25 : 0.8 + Math.sin(t * Math.PI) * 0.35);
    part(geos.ball, mat(dark ? a.dark : a.rings ? a.light : a.coat), r, a.tail / n * 0.62, r, 0, a.tail * t, 0, tail);
  }
  // the top of the head and ears, where the health bar floats over it
  const top = Math.max(headY + hd * 0.9 + a.ear * 1.6, bodyY + bh * 1.3);
  return { group: g, legs, head, tail, top, bar: buildBar(a) };
}

export class NightAnimals {
  constructor({ scene, cm, cameraSystem, canvas, notice, isNight, setTime, busy, onChange, cue }) {
    this.cue = cue;
    this.scene = scene;
    this.cm = cm;
    this.cameraSystem = cameraSystem;
    this.canvas = canvas;
    this.notice = notice;
    this.isNight = isNight;
    this.setTime = setTime;
    this.busy = busy || (() => false);
    this.onChange = onChange;
    this.cap = 12; // (desktop only for now: one cap for every device)
    // every body built up front, before any is shown: as many of each kind as can be out at once (the bear one)
    this.pool = ANIMALS.map((a) => (a ? Array.from({ length: a.boss ? 1 : this.cap }, () => buildAnimal(a)) : null));
    this.list = []; // the animals about: { a (its row), x, z, yaw, hp, body, phase, fleeing, gone }
    this.balls = [];
    this.score = 0;
    this.tier = 1;
    this.spawnIn = 2;
    this.cooldown = 0;
    this.night = false;
    this.mapDots = 0;
    this.hearts = HEARTS;
    this.safe = 0; // a moment after a bite before the next can land
    this.over = false;
    this.best = Number(load('nightAnimalsBest')) || 0;
    this.bossDone = false; // the bear comes once a night
    this.build();
    this.listen();
    this.debugHandle();
  }

  build() {
    const g = this.group = new THREE.Group();
    g.name = 'NightAnimals';
    g.visible = false;
    // the paintballs in the air
    this.ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL_R * 1.4, 10, 8), new THREE.MeshBasicNodeMaterial({ color: 0xffffff }), MAX_BALLS);
    this.ballMesh.count = 0;
    this.ballMesh.frustumCulled = false;
    this.ballMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ballMesh.setColorAt(0, _col.set(0xffffff));
    g.add(this.ballMesh);
    // paint left where balls land: flat splats on the ground, the oldest painted over first
    const splatGeo = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
    this.splats = new THREE.InstancedMesh(splatGeo, new THREE.MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, opacity: 0.9,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX_SPLATS);
    this.splats.count = 0;
    this.splats.frustumCulled = false;
    this.splats.setColorAt(0, _col.set(0xffffff));
    this.splatNext = 0;
    this.scene.add(this.splats);
    this.scene.add(g);
    // the count, in plain words under the place signs
    const line = this.line = document.createElement('div');
    line.className = 'animals-line';
    document.body.appendChild(line);
    // the crosshair while the gun is out: the HUD's own locate icon (index.html's sprite), in the middle of the view
    const aim = this.aim = document.createElement('div');
    aim.className = 'animals-aim';
    aim.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-locate"/></svg>';
    document.body.appendChild(aim);
    // the round over: the count, the best, and Restart
    const panel = this.panel = document.createElement('div');
    panel.className = 'animals-over panel';
    panel.innerHTML = '<div class="animals-over-title">Round over</div><div class="animals-over-score"></div><button type="button" class="animals-over-btn">Restart</button>';
    panel.querySelector('button').addEventListener('click', () => this.restart());
    document.body.appendChild(panel);
  }

  // A paintball of the game's marker (paintball.js) on its way from (ax, ay, az) to (bx, by, bz) this frame, painted
  // `hex`: whether it hits an animal about (the nearest along the step, within its body's size), and the hit if so.
  // The marker is the one paintball gun (student-features), so this game's own gun takes no clicks or keys.
  paintStep(ax, ay, az, bx, by, bz, hex) {
    if (!this.list.length) return false;
    const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz;
    if (L2 < 1e-9) return false;
    let best = null, bestS = Infinity;
    for (const an of this.list) {
      if (an.fleeing) continue;
      const a = an.a, cx = an.x, cy = an.gy + a.shoulder * 0.6, cz = an.z, r = Math.max(0.45, a.len * 0.6) * (an.size || 1);
      const s = Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy + (cz - az) * dz) / L2));
      const ex = ax + dx * s - cx, ey = ay + dy * s - cy, ez = az + dz * s - cz;
      if (ex * ex + ey * ey + ez * ez <= r * r && s < bestS) { best = an; bestS = s; }
    }
    if (!best) return false;
    const ball = { x: ax + dx * bestS, y: ay + dy * bestS, z: az + dz * bestS, paint: hex ?? this.gun.paint, damage: this.gun.damage };
    this.hit(best, ball);
    this.splatted(ball, best);
    return true;
  }

  // Where the marker aims when its line from the camera (o, along d) passes near an animal: the nearest one within a
  // few degrees (or its own size), led by where it will be when the ball gets there, as fire() below did
  aimAt(ox, oy, oz, dx, dy, dz) {
    let best = null, bestAng = Infinity;
    for (const an of this.list) {
      if (an.fleeing) continue;
      const a = an.a, cy = an.gy + a.shoulder * 0.6;
      const vx = an.x - ox, vy = cy - oy, vz = an.z - oz, L = Math.hypot(vx, vy, vz);
      if (L > 60 || L < 0.5) continue;
      const ang = Math.acos(Math.min(1, (vx * dx + vy * dy + vz * dz) / L));
      if (ang < Math.max(0.06, Math.atan(a.len * 0.6 / L)) && ang < bestAng) {
        const lead = an.speed * L / 90;
        best = { x: an.x + Math.sin(an.yaw) * lead, y: cy, z: an.z + Math.cos(an.yaw) * lead, dist: L };
        bestAng = ang;
      }
    }
    return best;
  }

  // a click that isn't a drag fires toward where it was; the fire key fires straight along the view
  // (student-features: off. The marker, paintball.js, is the gun: paintStep and aimAt above)
  listen() {
    if (!this.ownGun) return;
    const ac = this.listening = new AbortController(), opt = { signal: ac.signal };
    // (one pointer's press at a time: a second finger down, as in a pinch, is no click)
    let down = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      down = down || e.button !== 0 ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    }, opt);
    window.addEventListener('pointerup', (e) => {
      if (!down || e.button !== 0 || e.pointerId !== down.id) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), held = performance.now() - down.t;
      down = null;
      if (moved > 6 || held > 400 || !this.gunOut()) return;
      const r = this.canvas.getBoundingClientRect();
      _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      _ray.setFromCamera(_ndc, this.cameraSystem.camera);
      this.fire(_ray.ray.direction, 0.05);
    }, opt);
    window.addEventListener('pointercancel', () => { down = null; }, opt);
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyY' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (this.gunOut()) this.fire(this.cameraSystem.camera.getWorldDirection(_dir));
    }, opt);
  }

  // the ground as the player walks on it there (roads, curbs, decks: controllers.js), else the terrain's
  ground(x, z) { return this.cm.getGroundHeight ? this.cm.getGroundHeight(x, z, 'person') : groundHeight(x, z); }

  get gun() { return GUN[this.tier - 1]; }

  // the gun is out on foot at night, while not golfing or fishing
  gunOut() {
    return this.night && !this.over && this.cm.activeMode === 'person' && !this.busy() && !this.cm.entities.person.fallen;
  }

  // the player's place: on foot, or whatever they're in
  target() {
    const e = this.cm.entities[this.cm.activeMode];
    return (e && e.position) || this.cm.entities.person.position;
  }

  // a paintball from the player's chest to what the view's ray `dir` (from the camera) points at: the animal nearest
  // the ray within `assist` radians (or within its own size), or else the ground (60 m out at most), launched so its
  // arc comes down on that point. The fire key aims a little for the player (the camera's pitch is fixed: a raccoon
  // close by sits under the crosshair), a click on the city hardly at all.
  fire(dir, assist = 0.2) {
    if (this.cooldown > 0 || this.balls.length >= MAX_BALLS) return false;
    const o = this.cameraSystem.camera.position, p = this.cm.entities.person.position;
    let best = 35, tx = 0, ty = 0, tz = 0, found = false, bestAng = Infinity;
    for (const an of this.list) {
      if (an.fleeing) continue;
      const a = an.a, cy = an.gy + a.shoulder * 0.75;
      const vx = an.x - o.x, vy = cy - o.y, vz = an.z - o.z, L = Math.hypot(vx, vy, vz);
      if (L > 60 || L < 0.5) continue;
      const ang = Math.acos(Math.min(1, (vx * dir.x + vy * dir.y + vz * dir.z) / L));
      // (led by where it will be when the ball gets there)
      const lead = an.speed * L / BALL_SPEED * 0.8;
      if (ang < Math.max(assist, Math.atan(a.len * 0.6 / L)) && ang < bestAng) { bestAng = ang; tx = an.x + Math.sin(an.yaw) * lead; ty = cy; tz = an.z + Math.cos(an.yaw) * lead; found = true; }
    }
    if (!found) {
      // along the ray a metre at a time until it's under the ground
      for (let t = 1; t <= best; t += 1) {
        const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t;
        if (y <= this.ground(x, z)) { best = t; break; }
      }
      tx = o.x + dir.x * best; ty = o.y + dir.y * best; tz = o.z + dir.z * best;
    }
    return this.launch(p.x, p.y + 1.45, p.z, tx, ty, tz);
  }

  launch(sx, sy, sz, ax, ay, az) {
    this.cooldown = 1 / this.gun.rate;
    let dx = ax - sx, dy = ay - sy, dz = az - sz;
    const L = Math.hypot(dx, dy, dz) || 1, t = L / BALL_SPEED;
    dx /= L; dy /= L; dz /= L;
    this.balls.push({ x: sx + dx * 0.6, y: sy + dy * 0.6, z: sz + dz * 0.6, vx: dx * BALL_SPEED, vy: dy * BALL_SPEED + GRAVITY * t / 2,
      vz: dz * BALL_SPEED, life: 4, paint: this.gun.paint, damage: this.gun.damage });
    return true;
  }

  spawn(x, z, level = 1) {
    const a = ANIMALS[level] || ANIMALS[1];
    if (this.list.length >= this.cap && !a.boss) return null;
    const body = this.pool[a.level].pop() || buildAnimal(a);
    body.group.scale.setScalar(1);
    const an = { a, x, z, yaw: 0, hp: a.hp, phase: Math.random() * 6, wobble: Math.random() * 10, fleeing: 0, size: 1,
      speed: a.speed * (0.85 + Math.random() * 0.3), body };
    body.group.position.set(x, this.ground(x, z), z);
    an.gy = body.group.position.y;
    this.group.add(body.group);
    body.bar.group.visible = false;
    this.group.add(body.bar.group);
    this.list.push(an);
    if (this.verbose) log(`[night animals] a ${a.kind} came out at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    return an;
  }

  // somewhere 30 to 45 m from the player, behind the view where it can be
  spawnNear(dist, level = 1) {
    const p = this.target(), cam = this.cameraSystem.camera;
    cam.getWorldDirection(_dir);
    const back = Math.atan2(-_dir.x, -_dir.z) + (Math.random() - 0.5) * 2.2;
    const d = dist ?? SPAWN_NEAR + Math.random() * (SPAWN_FAR - SPAWN_NEAR);
    return this.spawn(p.x + Math.sin(back) * d, p.z + Math.cos(back) * d, level);
  }

  // the level of the next one out: raccoons, and once the gun is upgraded about half coyotes
  nextLevel() { return this.tier > 1 && Math.random() < 0.5 ? 2 : 1; }

  hit(an, ball) {
    an.hp -= ball.damage;
    if (an.hp <= 0 && !an.fleeing) {
      an.fleeing = 0.001;
      this.score++;
      this.tonight = (this.tonight || 0) + 1;
      report('creatures', { kind: an.a.kind });
      if (this.verbose) log(`[night animals] chased off a ${an.a.kind} (${this.score})`);
      if (an.a.boss) { this.endRound(true); return; }
      const next = GUN[this.tier];
      if (next && this.score >= next.kills) {
        this.tier++;
        this.notice?.('Paintball gun upgraded', 2.5);
        if (this.verbose) log(`[night animals] the paintball gun is now tier ${this.tier}`);
      }
    }
  }

  bite(an) {
    this.hearts = Math.max(0, this.hearts - (an.a.bite || 1));
    this.safe = 1.5;
    an.fleeing = 0.001;
    an.bit = true;
    if (this.verbose) log(`[night animals] a ${an.a.kind} bit the player (${this.hearts} hearts left)`);
    if (this.hearts <= 0) this.endRound(false);
    else this.notice?.(`A ${an.a.kind} bit you`, 1.4);
  }

  endRound(won) {
    this.over = true;
    if (this.score > this.best) { this.best = this.score; try { save('nightAnimalsBest', this.best); } catch { /* storage may be off */ } }
    this.panel.querySelector('.animals-over-title').textContent = won ? 'You won the night' : 'Round over';
    this.panel.querySelector('.animals-over-score').textContent = `Chased off ${this.score} \u00b7 Best ${this.best}`;
    this.panel.classList.add('show');
    if (this.verbose) log(`[night animals] round over: ${this.score} chased off, best ${this.best}`);
  }

  restart() {
    this.over = false;
    this.hearts = HEARTS;
    this.score = 0;
    this.tier = 1;
    this.safe = 1.5;
    this.spawnIn = 2;
    this.bossDone = false;
    this.tonight = 0;
    this.panel.classList.remove('show');
  }

  update(dt) {
    const night = !!this.isNight();
    if (night !== this.night) { this.night = night; if (night) { this.bossDone = false; this.tonight = 0; } this.onChange?.(); }
    // by day with nothing about and nothing in the air: nothing to do
    if (!night && !this.list.length && !this.balls.length) {
      if (this.group.visible) { this.group.visible = false; this.line.classList.remove('show'); this.aim.classList.remove('show'); }
      return;
    }
    this.group.visible = true;
    dt = Math.min(dt, 0.1);
    this.cooldown -= dt;
    const p = this.target(), onFoot = this.cm.activeMode === 'person';
    // a new one now and then at night, while there's room
    this.safe -= dt;
    if (night && onFoot && !this.busy() && !this.over) {
      this.spawnIn -= dt;
      if (!this.bossDone && this.tonight >= BOSS_AT && this.spawnNear(36, 3)) {
        this.bossDone = true;
        this.notice?.('A black bear has wandered into town', 3);
      }
      if (this.spawnIn <= 0 && this.list.length < this.wanted()) { this.spawnNear(undefined, this.nextLevel()); this.spawnIn = 2.5 + Math.random() * 2.5; }
    }
    this.moveBalls(dt);
    this.moveAnimals(dt, p, night);
    // (the scene's matrices aren't updated each frame for everything: main.js updates its moving parts, and these)
    this.group.updateMatrixWorld();
    this.line.classList.toggle('show', night || this.list.length > 0);
    this.aim.classList.toggle('show', !!this.ownGun && this.gunOut() && !this.over);
    const text = `Animals chased off ${this.score} \u00b7 Paint level ${this.tier} \u00b7 Hearts ${this.hearts} \u00b7 Tab: your marker`;
    if (text !== this.lineText) this.line.textContent = this.lineText = text; // (only when it changes)
  }

  // waves that grow slowly: one more allowed about for each 3 chased off, up to the cap
  wanted() { return Math.min(this.cap, 2 + Math.floor(this.score / 3)); }

  // the bar over `an`: facing the camera, about the same size on screen within 40 m (never smaller than its own size
  // close up), hidden past 60 m and once it runs off
  placeBar(an, cam) {
    const bar = an.body.bar, g = bar.group;
    const dx = an.x - cam.position.x, dz = an.z - cam.position.z, d = Math.hypot(dx, an.gy - cam.position.y, dz);
    g.visible = !an.fleeing && d < 60;
    if (!g.visible) return;
    g.position.set(an.x, an.gy + an.body.top + 0.12, an.z);
    g.quaternion.copy(cam.quaternion);
    g.scale.setScalar(Math.max(1, Math.min(d, 40) / 9));
    const k = Math.max(0, an.hp / an.a.hp);
    bar.fill.scale.x = Math.max(0.0001, bar.w * k);
    bar.fill.material = BAR_FILL[k > 0.5 ? 0 : k > 0.25 ? 1 : 2];
  }

  moveAnimals(dt, p, night) {
    const cam = this.cameraSystem.camera;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const an = this.list[i], a = an.a, b = an.body;
      const dx = p.x - an.x, dz = p.z - an.z, d = Math.hypot(dx, dz) || 1;
      let speed;
      // chased off, or caught out by day: turns tail and runs, and is gone
      if (an.fleeing || !night || this.over) {
        an.fleeing = (an.fleeing || 0) + dt;
        an.yaw = Math.atan2(-dx, -dz);
        speed = a.speed * 1.6;
        if (an.fleeing > 1.6) an.size = Math.max(0, an.size - dt * 2.5);
        if (an.size <= 0) { this.putAway(an); this.list.splice(i, 1); continue; }
      } else {
        an.wobble += dt;
        // a scurry: dashes and pauses, weaving a little
        const dash = 0.6 + 0.4 * Math.sin(an.wobble * 1.7) * Math.sin(an.wobble * 0.6 + 1);
        speed = d > 0.7 ? (a.charge && d < 8 ? a.charge : an.speed * Math.max(0.2, dash)) : 0;
        // close enough on foot: a bite, and it runs off
        if (d < a.len * 0.5 + 0.45 && this.cm.activeMode === 'person' && this.safe <= 0 && !this.busy()) this.bite(an);
        const want = Math.atan2(dx, dz) + Math.sin(an.wobble * 1.1) * 0.3;
        an.yaw = want;
      }
      // (a test's pose: running on the spot at `pose` radians from facing the camera)
      if (an.pose != null) { an.yaw = Math.atan2(cam.position.x - an.x, cam.position.z - an.z) + an.pose; speed = a.speed; }
      const step = an.pose != null ? 0 : speed * dt;
      an.x += Math.sin(an.yaw) * step;
      an.z += Math.cos(an.yaw) * step;
      an.phase += dt * a.gait * Math.min(1.4, speed / a.speed);
      const swing = Math.min(1, speed / a.speed) * (a.swing || 0.5), s = Math.sin(an.phase);
      b.legs[0].rotation.x = b.legs[3].rotation.x = s * swing;
      b.legs[1].rotation.x = b.legs[2].rotation.x = -s * swing;
      b.tail.rotation.y = Math.sin(an.phase * 0.5) * 0.25;
      an.gy = this.ground(an.x, an.z);
      b.group.position.set(an.x, an.gy + Math.abs(Math.cos(an.phase)) * 0.03 * swing, an.z);
      b.group.rotation.y = an.yaw;
      b.group.scale.setScalar(an.size);
      this.placeBar(an, cam);
    }
  }

  moveBalls(dt) {
    let n = 0;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      let gone = (b.life -= dt) <= 0;
      // in a few steps a frame, so a fast ball can't pass through an animal between frames
      const STEPS = 4, h = dt / STEPS;
      for (let s = 0; s < STEPS && !gone; s++) {
        b.vy -= GRAVITY * h;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        for (const an of this.list) {
          if (an.fleeing) continue;
          const a = an.a, base = an.gy;
          if (b.y < base || b.y > base + a.shoulder + a.head * 2) continue;
          // the body as a line from tail to head, and the ball near it
          const fx = Math.sin(an.yaw), fz = Math.cos(an.yaw), rx = b.x - an.x, rz = b.z - an.z;
          const along = Math.max(-a.len * 0.5, Math.min(a.len * 0.75, rx * fx + rz * fz));
          if (Math.hypot(rx - fx * along, rz - fz * along) < Math.max(a.girth, 0.2) + 0.1) { this.hit(an, b); this.splatted(b, an); gone = true; break; }
        }
        if (!gone && b.y < this.ground(b.x, b.z)) { this.splatted(b, null); gone = true; }
      }
      if (gone) { this.balls.splice(i, 1); continue; }
    }
    for (const b of this.balls) {
      this.ballMesh.setMatrixAt(n, _m.makeTranslation(b.x, b.y, b.z));
      this.ballMesh.setColorAt(n, _col.setHex(b.paint));
      n++;
    }
    this.ballMesh.count = n;
    this.ballMesh.instanceMatrix.needsUpdate = true;
    if (this.ballMesh.instanceColor) this.ballMesh.instanceColor.needsUpdate = true;
  }

  // a body gone back to the pool, its paint washed off
  putAway(an) {
    const b = an.body;
    b.group.removeFromParent();
    b.bar.group.removeFromParent();
    for (let i = b.group.children.length - 1; i >= 0; i--) if (b.group.children[i].userData.paint) b.group.remove(b.group.children[i]);
    this.pool[an.a.level].push(b);
  }

  // one of each shader this draws, in meshes of their own made only to compile ahead of the first night (main.js
  // compileLater, detached: it disposes their shapes after)
  *toPrepare() {
    const one = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.position.set(0, -1000, 0); o.updateMatrixWorld(); return o; };
    const g = geos.ball.clone();
    g.setAttribute('color', colouredGeo(geos.ball, 0xffffff).attributes.color.clone());
    yield one(g, furMat);
    const e = geos.ball.clone();
    e.setAttribute('color', colouredGeo(geos.ball, 0xffffff).attributes.color.clone());
    yield one(e, eyeMat);
    for (const m of [BAR_BACK, ...BAR_FILL]) { const o = new THREE.Mesh(barGeo.clone(), m); o.position.set(0, -1000, 0); o.updateMatrixWorld(); yield o; }
    for (const im of [this.ballMesh, this.splats]) {
      const o = new THREE.InstancedMesh(im.geometry.clone(), im.material, 1);
      o.setMatrixAt(0, _m.makeTranslation(0, -1000, 0));
      o.setColorAt(0, _col.set(0xffffff));
      o.updateMatrixWorld();
      yield o;
    }
  }

  // where a ball bursts: on an animal a blob of paint that stays on it, on the ground a splat
  splatted(b, an) {
    // (a ball that missed and came down far off leaves nothing: a splat that far reads as a speck floating in the view)
    const pp = this.cm.entities.person.position;
    if (!an && Math.hypot(b.x - pp.x, b.z - pp.z) > 32) return;
    // a soft thud where it bursts (the game's own collision sound, audio-system.js cue)
    this.cue?.('thud', b, an ? 0.35 : 0.18);
    if (an) {
      const body = an.body.group;
      if (body.children.length > 40) return;
      const blob = mesh(geos.ball, mat(b.paint));
      blob.userData.paint = true;
      body.worldToLocal(_v.set(b.x, b.y, b.z));
      // on the body's skin rather than in the air beside it
      const r = an.a.girth * 0.9, hy = Math.min(Math.max(_v.y, an.a.shoulder * 0.4), an.a.shoulder + 0.1);
      const sideL = Math.hypot(_v.x, 0) || 1;
      blob.position.set(Math.sign(_v.x || 1) * Math.min(sideL, r), hy, Math.max(-an.a.len * 0.5, Math.min(an.a.len * 0.5, _v.z)));
      blob.scale.set(0.07, 0.05, 0.08);
      body.add(blob);
      return;
    }
    const i = this.splatNext;
    this.splatNext = (i + 1) % MAX_SPLATS;
    const k = 0.22 + Math.random() * 0.2;
    _q.setFromAxisAngle(_up, Math.random() * Math.PI * 2);
    this.splats.setMatrixAt(i, _m.compose(_v.set(b.x, this.ground(b.x, b.z) + 0.04, b.z), _q, _s.set(k, 1, k * (0.7 + Math.random() * 0.5))));
    this.splats.setColorAt(i, _col.setHex(b.paint));
    this.splats.count = Math.max(this.splats.count, i + 1);
    this.splats.instanceMatrix.needsUpdate = true;
    this.splats.instanceColor.needsUpdate = true;
  }

  // the animals for the minimap (city-map.js draws a dot for each not running off): the list itself, not a copy
  dots() { return this.list; }

  debugHandle() {
    const self = this;
    const about = (lv) => self.list.filter((an) => !an.fleeing && (!lv || an.a.level === lv)).length;
    const handle = {
      get night() { return self.night; },
      get alive() { return about(); },
      get score() { return self.score; },
      get hearts() { return self.hearts; },
      get over() { return self.over; },
      restart() { self.restart(); },
      get tier() { return self.tier; },
      get level1() { return about(1); },
      get level2() { return about(2); },
      get level1Alive() { return about(1); },
      get level2Alive() { return about(2); },
      get bossAlive() { return about(3); },
      spawnBoss(d = 12) { self.bossDone = true; return self.spawnNear(d, 3) ? self.list.length - 1 : -1; },
      get minimapDots() { return self.mapDots; },
      get balls() { return self.balls.length; },
      // their own log lines, off unless asked for
      get verbose() { return !!self.verbose; },
      set verbose(on) { self.verbose = !!on; },
      // test helpers: every animal put away at once, and where one is on the screen (CSS pixels)
      clear() { for (const an of self.list) self.putAway(an); self.list.length = 0; },
      screenOf(i = 0) {
        const an = self.list.filter((x) => !x.fleeing)[i];
        if (!an) return null;
        const v = new THREE.Vector3(an.x, an.gy + an.a.shoulder * 0.6, an.z).project(self.cameraSystem.camera), r = self.canvas.getBoundingClientRect();
        return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
      },
      debug() {
        const c = self.cameraSystem.camera, p = self.cm.entities.person.position, d = c.getWorldDirection(new THREE.Vector3());
        return { player: [p.x, p.y, p.z], cam: [c.position.x, c.position.y, c.position.z], dir: [d.x, d.y, d.z], groupVisible: self.group.visible, children: self.group.children.length };
      },
      list() { return self.list.filter((an) => !an.fleeing).map((an) => ({ kind: an.a.kind, x: an.x, z: an.z, hp: an.hp, maxHp: an.a.hp, level: an.a.level, bar: an.body.bar.group.visible ? an.body.bar.fill.scale.x / an.body.bar.w : null })); },
      pose(i, angle) { const an = self.list.filter((x) => !x.fleeing)[i]; if (an) an.pose = angle; return !!an; },
      spawnNear(d, level = 1) { return self.spawnNear(d, level) ? self.list.length - 1 : -1; },
      spawnAt(x, z, level = 1) { return self.spawn(x, z, level) ? self.list.length - 1 : -1; },
      // in front of the view, `d` metres out and `side` to the right
      spawnAhead(d = 12, side = 0, level = 1) {
        const p = self.cm.entities.person.position, f = self.cameraSystem.camera.getWorldDirection(_dir);
        const L = Math.hypot(f.x, f.z) || 1, fx = f.x / L, fz = f.z / L;
        return self.spawn(p.x + fx * d - fz * side, p.z + fz * d + fx * side, level) ? self.list.length - 1 : -1;
      },
      // a paintball from the player straight at the i-th animal about (the nearest if left out)
      fireAt(i) {
        const alive = self.list.filter((an) => !an.fleeing);
        const p = self.cm.entities.person.position;
        const an = i == null ? alive.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] : alive[i];
        if (!an) return false;
        return self.launch(p.x, p.y + 1.45, p.z, an.x, self.ground(an.x, an.z) + an.a.shoulder * 0.8, an.z);
      },
      fire() { self.cooldown = 0; return self.gunOut() && self.fire(self.cameraSystem.camera.getWorldDirection(_dir)); },
      setNight(on) { self.setTime(on ? 'midnight' : 'midday'); }
    };
    window.__animals = window.__zombies = handle;
  }

  dispose() {
    this.listening?.abort();
    this.group.removeFromParent();
    this.splats.removeFromParent();
    // what this game made for itself: the paintballs' and the splats' shapes and materials (the animals' shared
    // shapes and two materials belong to the module and are kept for the next game)
    for (const im of [this.splats, this.ballMesh]) { im.geometry.dispose(); im.material.dispose(); im.dispose(); }
    this.line.remove();
    this.panel.remove();
    this.aim.remove();
    if (window.__animals) delete window.__animals;
    if (window.__zombies) delete window.__zombies;
  }
}
