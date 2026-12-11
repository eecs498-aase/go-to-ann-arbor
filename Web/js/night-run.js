// Kerrytown Night Run: a closed-course street race from the Kerrytown market at night, in the player's own maize sports
// car. Two courses from the same grid on E Kingsley St (night-run-course.js): the event, KERRYTOWN NIGHT RUN (2.1 km,
// Market → Downtown → the Main Line straight → the Depot → the Fourth Ward climb), and the original block, KERRYTOWN
// SPRINT. Started from the Teleport menu's Events (or the map's search).
// A first start on a course flies over it from high above first (the reveal: the lap glowing on the streets, its
// sections named; any key skips it), then the car is on the grid and the night comes down; 3, 2, 1 on the gantry's
// start lights, GO. Gates in order, each a lit arch with its name; the sections called as the car comes into them;
// back over the line on Kingsley. While it runs the course is closed (traffic.js, parked-cars.js, road-work.js) and
// dressed (night-run-props.js). The finish card has the time, the medal, every gate against the best; Y (the pad's
// down) runs it again at once, F (the pad's X) ends it in the car and puts the street back as it was.
// The best clean lap is kept with its replay (course.key) and raced as a see-through cyan ghost on the same clock,
// every gate's split popping up AHEAD/BEHIND, the live gap between; with none of one's own, the course record shipped
// with the game (course.recordFile). The rules are night-run-course.js's; this draws, holds, times and sounds.
// Made in main.js as GolfPlay is; a run isn't saved with the game (a reload ends it).
import * as THREE from 'three/webgpu';
import { hot, log, sound, save, load, asset } from '../lamp-game.js';
import {
  NIGHT_RUN, COURSES, createRun, stepRun, parseBest, bestAfter, formatTime, ghostView, ghostNearFade, trackProgress,
  liveGap, splitGap, formatGap, courseTests, lapPoint, medalFor, sectionAt
} from './night-run-course.js';
import { groundHeight as groundAt } from './terrain.js';
import { BODY_SPECS, buildCarGeometry } from './cars.js';
import { RaceDressing } from './night-run-props.js';

// the car the run is driven in: the player's own (controllers.js OWN_CAR)
export const RUN_CAR = { kind: 'sports', hex: 0xffcb05, style: 0, nos: true };
const isRunCar = (look) => look?.kind === RUN_CAR.kind && look?.hex === RUN_CAR.hex;

const AMBER = 0xffb21e, DIM = 0x8d9aab, WHITE = 0xf4f4f4, GHOST = 0x5fe6ff;
const POST_H = 4.4; // m: a gate's posts and the bar across their tops, over a box truck's roof
const GHOST_OPACITY = 0.42; // the ghost at its most solid (ghostNearFade takes it away where it overlaps the player's car)
const SPLIT_FOR = 3; // s a gate's split stays up, large, before the live gap comes back
const REVEAL = 4.6; // s of the reveal: over the course, then down to the grid
const RUSH_FROM = 32, RUSH_FULL = 62; // m/s: the speed rush's edges come in from here, whole by there
// why a run ended, as the notice says it
const ENDED = { 'left the car': 'Night Run ended', teleported: 'Night Run ended · teleported', 'drove off': 'Night Run closed' };
const VOID = { 'off the course': 'Off the course', wrecked: 'Wrecked', 'out of time': 'Out of time' };
const MEDAL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const _v = new THREE.Vector3();

// a few sine notes, each with a soft second partial, dying away: the gate's chime and the finish's chord
function notes(list, name) {
  const R = 48000, len = Math.max(...list.map(([, at, d]) => at + d)) + 0.05, out = new Float32Array(Math.round(R * len));
  for (const [hz, at, d] of list) {
    const from = Math.round(at * R), n = Math.round(d * R);
    for (let i = 0; i < n && from + i < out.length; i++) {
      const t = i / R, env = Math.min(1, t / 0.004) * Math.exp(-t * 5 / d);
      out[from + i] += (Math.sin(2 * Math.PI * hz * t) + 0.25 * Math.sin(4 * Math.PI * hz * t)) * env * 0.32;
    }
  }
  return sound.samples(out, R, name);
}
// a hollow plastic knock: a barrier sent flying
function knock() {
  const R = 48000, n = Math.round(R * 0.22), out = new Float32Array(n);
  let s = 0x2468ace, lo = 0;
  for (let i = 0; i < n; i++) {
    const t = i / R; s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    lo += (((s >>> 0) / 4294967296) * 2 - 1 - lo) * 0.18;
    out[i] = (lo * 1.6 + Math.sin(2 * Math.PI * 190 * t) * 0.6) * Math.exp(-t * 26) * 0.6;
  }
  return sound.samples(out, R, 'night run barrier');
}

// a checkerboard for the finish line's band, two rows across the road
function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 16, j * 16, 16, 16); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

// ahead, behind or level, as the gap's colour and word say it
const side = (d) => (d < -0.005 ? 'ahead' : d > 0.005 ? 'behind' : 'level');
const smooth = (x) => x * x * (3 - 2 * x);

export class NightRun {
  // `place(x, z, heading)`: the game's own teleport for the run's car (main.js teleportTo, not taken as one leaving
  // the run); `traffic`: its setEventRun (the run's driving off the police's record) and closeCourse; `parked`:
  // parked-cars.js (keepClear); `roadWork`: road-work.js (suspend); `setTime(id, seconds)` / `timeNow()`: the sky's
  // preset (main.js selectTime), night for the race and back after
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange, place, traffic, parked, roadWork, mapSystem, setTime, timeNow }) {
    Object.assign(this, { scene, cm, cameraSystem, notice, soundOn, onChange, place, traffic, parked, roadWork, mapSystem, setTime, timeNow });
    this.on = null; // the run in play (begin)
    this.course = NIGHT_RUN;
    this.clock = 0; // s, for the pulses and the split's time up
    this.laidAt = -Infinity; // the clock when the gates were last set on the ground
    this.sessionBest = {}; // the best on each course kept here too, for when the browser's storage won't keep it
    this.revealed = new Set(); // the courses flown over already this session (a retry or a second start goes straight to the grid)
    this.ghostView = {}; // (ghostView's answer, reused each frame)
    // each course's record: a lap shipped with the game, raced by anyone with no best of their own on it
    this.records = {};
    for (const c of Object.values(COURSES)) this.loadRecord(c);
    this.sounds = {
      count: sound.tone({ wave: 'square', from: 660, hold: 0.08, release: 0.06, volume: 0.5, name: 'night run 3 2 1' }),
      go: sound.tone({ wave: 'square', from: 1320, hold: 0.26, release: 0.2, volume: 0.55, name: 'night run go' }),
      gate: notes([[880, 0, 0.14], [1320, 0.07, 0.3]], 'night run gate'),
      section: notes([[440, 0, 0.2], [660, 0.08, 0.35]], 'night run section'),
      finish: notes([[660, 0, 0.3], [880, 0.11, 0.3], [1320, 0.22, 0.6]], 'night run finish'),
      best: notes([[660, 0, 0.25], [880, 0.1, 0.25], [1320, 0.2, 0.3], [1760, 0.32, 0.7]], 'night run new best'),
      whoosh: sound.tone({ wave: 'noise', from: 400, to: 1200, attack: 0.4, hold: 0.3, release: 0.9, volume: 0.25, name: 'night run reveal' }),
      knock: knock(),
      void: sound.tone({ wave: 'saw', from: 220, to: 110, hold: 0.25, release: 0.15, volume: 0.45, name: 'night run void' })
    };
    this.build();
    this.dressing = new RaceDressing({ scene, cm });
    this.dressing.onHit = (it, speed) => { if (this.soundOn() && speed > 3) sound.play(this.sounds.knock, { volume: Math.min(0.8, 0.25 + speed * 0.015), pitch: 0.85 + Math.random() * 0.3 }); };
  }

  loadRecord(course) {
    asset(course.recordFile).then((bytes) => {
      if (!bytes) return;
      let rec = null;
      try { rec = parseBest(JSON.parse(new TextDecoder().decode(bytes)), course); } catch { rec = null; }
      if (!rec?.track) { log(`[nightrun] ${course.recordFile} is no replay of ${course.name}: no course record there`); return; }
      this.records[course.id] = rec;
      log(`[nightrun] ${course.name}'s course record ${formatTime(rec.t)} to chase, ${rec.track.length / 4} poses`);
    });
  }

  build() {
    const g = this.group = new THREE.Group();
    g.name = 'NightRun';
    g.visible = false;
    // unlit, so they read the same at night as by day; the bands see-through, laid on the road
    const solid = (color) => new THREE.MeshBasicNodeMaterial({ color });
    const band = (color, opacity, map = null) => {
      const m = new THREE.MeshBasicNodeMaterial({ color, map, transparent: true, opacity, depthWrite: false });
      m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4;
      return m;
    };
    this.checker = checkerTexture();
    this.mats = {
      postNext: solid(AMBER), postLater: solid(DIM), postFinish: solid(WHITE), postFlash: solid(0xffffff),
      bandNext: band(AMBER, 0.6), bandLater: band(DIM, 0.22), bandFinish: band(0xffffff, 0.85, this.checker),
      // the ghost: one see-through cyan, drawn after what's solid and never hiding it
      ghost: new THREE.MeshBasicNodeMaterial({ color: GHOST, transparent: true, opacity: GHOST_OPACITY, depthWrite: false })
    };
    this.postGeo = new THREE.BoxGeometry(0.4, POST_H, 0.4).translate(0, POST_H / 2, 0);
    // the bar across the posts' tops, 1 m long to be stretched across the road: a gate reads as one arch from afar
    this.barGeo = new THREE.BoxGeometry(1, 0.35, 0.35).translate(0, POST_H - 0.175, 0);
    this.bandGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.gates = [];
    // the ghost car: one mesh, its body the kind the best lap was driven in (cars.js, as the player's own is lofted),
    // made once for each kind and kept; nothing else knows of it (no collider, not traffic's, not the controllers')
    this.ghostGeos = new Map();
    this.ghost = new THREE.Mesh(this.ghostGeo(RUN_CAR.kind), this.mats.ghost);
    this.ghost.name = 'NightRunGhost';
    this.ghost.castShadow = this.ghost.receiveShadow = false;
    this.ghost.matrixAutoUpdate = false;
    this.ghost.renderOrder = 3;
    this.ghost.visible = false;
    g.add(this.ghost);
    this.scene.add(g);

    // the clock, the gap and the gate to go for, top centre; the section called; the finish card; the next gate's tag;
    // the reveal's section names; the speed rush at the screen's edges
    const el = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; document.body.appendChild(d); return d; };
    this.hud = el('nightrun-hud', '<div class="nightrun-title"></div><div class="nightrun-clock"></div><div class="nightrun-gap"><b></b><span></span></div><div class="nightrun-info"></div>');
    [this.elTitle, this.elClock, this.elGap, this.elInfo] = this.hud.children;
    this.banner = el('nightrun-banner', '<small></small><b></b>');
    this.card = el('nightrun-card');
    this.tag = el('nightrun-tag', '<span></span><svg width="18" height="12" viewBox="0 0 18 12"><path d="M1 1h16L9 11z" fill="currentColor"/></svg>');
    this.rush = el('nightrun-rush');
    this.labels = [];
  }

  // the gates of a course: posts, the bar and the band for each, the finish's checkered (made again for each course)
  buildGates(course) {
    for (const it of this.gates) for (const m of [it.left, it.right, it.bar, it.road]) m.removeFromParent();
    this.gates = [...course.gates, course.finish].map((gate, i) => {
      const finish = i === course.gates.length;
      const left = new THREE.Mesh(this.postGeo, finish ? this.mats.postFinish : this.mats.postLater);
      const right = new THREE.Mesh(this.postGeo, left.material);
      const bar = new THREE.Mesh(this.barGeo, left.material);
      const road = new THREE.Mesh(this.bandGeo, finish ? this.mats.bandFinish : this.mats.bandLater);
      road.renderOrder = 2;
      for (const m of [left, right, bar, road]) { m.castShadow = m.receiveShadow = false; m.matrixAutoUpdate = false; this.group.add(m); }
      // (the finish is the gantry's: no posts of its own)
      if (finish) left.visible = right.visible = bar.visible = false;
      return { gate, finish, left, right, bar, road, state: '', flash: 0 };
    });
  }

  // a body for the ghost (the player's own kind if the best was driven in one this game no longer has)
  ghostGeo(kind) {
    if (!BODY_SPECS[kind]) kind = RUN_CAR.kind;
    let geo = this.ghostGeos.get(kind);
    if (!geo) { geo = buildCarGeometry(BODY_SPECS[kind], false); this.ghostGeos.set(kind, geo); }
    return geo;
  }

  // one of each of the run's shaders, made only to compile a few seconds into play (main.js compileLater, detached)
  toPrepare() {
    const m = this.mats;
    return [m.postNext, m.postLater, m.postFinish, m.postFlash].map((mat) => new THREE.Mesh(this.postGeo.clone(), mat))
      .concat([m.bandNext, m.bandLater, m.bandFinish].map((mat) => new THREE.Mesh(this.bandGeo.clone(), mat)))
      .concat([new THREE.Mesh(this.ghostGeo(RUN_CAR.kind).clone(), m.ghost)], this.dressing.toPrepare());
  }

  get active() { return !!this.on; }
  get phase() { return this.on ? (this.on.reveal > 0 ? 'reveal' : this.on.run.phase) : 'idle'; }

  // The best lap on a course: as stored, if storage has one of its that reads back whole; else the one kept this
  // session (storage off, full or cleared since); null if neither
  readBest(course) {
    let stored = null;
    try { stored = parseBest(load(course.key), course); } catch { stored = null; }
    const mine = this.sessionBest[course.id];
    if (stored && mine) return mine.t < stored.t ? mine : stored;
    return stored || mine || null;
  }
  keepBest(course, record) {
    this.sessionBest[course.id] = parseBest(record, course);
    if (!save(course.key, record)) log('[nightrun] the browser would not keep the best lap: kept for this session only');
  }

  // From the Teleport menu (main.js has the player in the sports car by now): `id` 'full' or 'sprint'
  launch(id = 'full') {
    const course = COURSES[id] || NIGHT_RUN;
    const changed = course !== this.course || !this.on;
    this.course = course;
    this.begin('launch', changed);
  }
  // Y: from the grid again, whatever the run was doing
  retry() {
    if (!this.on) return false;
    this.begin('retry', false);
    return true;
  }
  // a key in the reveal: straight to the grid
  skipReveal() { if (this.on?.reveal > 0.9) { this.on.reveal = 0.9; return true; } return false; }

  begin(why, fresh) {
    const cm = this.cm, course = this.course, G = course.grid;
    // (started again in the middle of a reveal: what it had out goes first)
    this.hideLabels();
    if (this.cameraSystem.override === this.cameraHook) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    this.banner.classList.remove('show');
    // the course cleared first, so nothing parked on the grid pushes the car off it as it's put there
    this.traffic?.setEventRun?.(true);
    const shut = this.shutCourse(course);
    this.place(G.x, G.z, G.heading);
    const car = cm.entities.car;
    // (a first placing can land a few metres off, clear of where the car itself stood: once more puts it on the grid)
    if (Math.hypot(car.position.x - G.x, car.position.z - G.z) > 1) this.place(G.x, G.z, G.heading);
    // held where the teleport put it (clear of anything parked on the grid, controllers.js findTeleportPosition)
    const pin = { x: car.position.x, y: car.position.y, z: car.position.z, h: car.heading };
    // the player's own best, and the lap the ghost drives: their own, or with none of their own (or one with no
    // replay) the course record
    const own = this.readBest(course);
    const record = this.records[course.id] ?? null;
    const best = own?.track ? own : record ?? own;
    const reveal = !this.revealed.has(course.id) ? REVEAL : 0;
    this.revealed.add(course.id);
    this.on = { run: createRun(course), course, pin, own, best, record: !!best && best === record, was: null, newBest: false,
      goFor: 0, shown: '', gapShown: '', gt: 0, prog: best?.track ? trackProgress(best.track, course) : null, split: null,
      finishGap: null, reveal, routeAt: -1, bannerFor: 0 };
    if (best?.track) this.ghost.geometry = this.ghostGeo(best.car?.kind);
    if (fresh || !this.gates.length) this.buildGates(course);
    this.layOut();
    this.laidAt = this.clock;
    this.group.visible = true;
    this.hud.classList.add('show');
    this.card.classList.remove('show');
    if (fresh || !this.dressing.built) this.dressing.build(course, shut?.barricades || [], course.gates);
    this.dressing.reset();
    this.dressing.show(true);
    if (this.mapSystem) this.mapSystem.course = course.lap;
    // the night comes down for the race (and the sky goes back as it was after)
    const now = this.timeNow?.();
    if (now && now !== 'midnight') { this.timeBefore ??= now; this.setTime?.('midnight', reveal ? 3 : 1.2); }
    if (reveal) {
      this.cameraHook ??= (dt, pos, look) => this.revealCamera(dt, pos, look);
      this.cameraSystem.override = this.cameraHook;
      this.showLabels(course);
      if (this.soundOn()) sound.play(this.sounds.whoosh, { volume: 0.6 });
    }
    this.route();
    log(`[nightrun] ${why}: ${course.name} on the grid at ${pin.x.toFixed(1)}, ${pin.z.toFixed(1)}${own ? `, best ${formatTime(own.t)}` : ', no best yet'}${best?.track ? `, chasing ${this.on.record ? 'the course record' : 'its ghost'} (${formatTime(best.t)}, ${best.track.length / 4} poses)` : ', no ghost'}${reveal ? ', the reveal first' : ''}`);
    this.onChange?.();
  }

  // The closed course for `course`: its streets and the cross streets' ends shut to traffic and the cars on them taken
  // off, the cars parked along its curbs taken away, road work on it put away; again at each retry (anything that
  // wandered back in goes), opened again as it was when the run ends
  shutCourse(course) {
    const tests = courseTests(course);
    const t = this.traffic?.closeCourse?.(tests.road);
    const p = this.parked?.keepClear?.(tests.near) ?? 0;
    const w = this.roadWork?.suspend?.(tests.near) ?? 0;
    this.courseShut = true;
    log(`[nightrun] course closed: ${t ? `${t.closed} stretches of ${t.streets.join(', ')} and ${t.approaches} cross-street ends shut, ${t.cleared} cars and buses taken off` : 'no traffic to shut'}, ${p} parked cars cleared, ${w} pieces of road work put away`);
    return t;
  }
  openCourse() {
    if (!this.courseShut) return;
    this.courseShut = false;
    this.traffic?.openCourse?.();
    // the parked cars back, but not right in front of a car still rolling: those near it wait until it's well away
    const at = this.cm.entities.car.position, x0 = at.x, z0 = at.z;
    const p = this.parked?.keepClear?.((x, z) => Math.hypot(x - x0, z - z0) < 35) ?? 0;
    this.parkedLater = { x: x0, z: z0 };
    this.roadWork?.suspend?.(null);
    log(`[nightrun] course opened: traffic back, ${p} parked cars back (those near the car once it's away), road work back`);
  }

  // the gates on the ground as it is here, read at each start and again every second of a run (the ground's height
  // under each, taken at the road's own height there)
  layOut() {
    const cm = this.cm;
    for (const it of this.gates) {
      const { x, z, heading, half } = it.gate;
      const road = cm.getGroundHeight(x, z, 'car', groundAt(x, z));
      // across the road: the heading's right hand (rotation.y = heading turns +z to the way the lap goes)
      const sx = Math.cos(heading), sz = -Math.sin(heading);
      const feet = [];
      for (const [post, s] of [[it.left, -1], [it.right, 1]]) {
        const px = x + sx * half * s, pz = z + sz * half * s, y = cm.getGroundHeight(px, pz, 'car', road);
        feet.push(y);
        post.position.set(px, y, pz);
        post.rotation.y = heading;
        post.updateMatrix();
      }
      it.bar.position.set(x, Math.max(...feet), z);
      it.bar.rotation.y = heading;
      it.bar.scale.set(half * 2, 1, 1);
      it.bar.updateMatrix();
      it.road.position.set(x, road + 0.12, z);
      it.road.rotation.y = heading;
      it.road.scale.set(half * 2, 1, it.finish ? 2.4 : 1.6);
      it.road.updateMatrix();
    }
    // (the scene's world matrices are made once at the start and then only for what moves, main.js
    // matrixWorldAutoUpdate: the gates' own, each time they're laid out, or they'd be drawn at the origin)
    this.group.updateMatrixWorld(true);
  }

  quit(words) {
    if (!this.on) return;
    const reason = this.on.run.reason;
    this.on = null;
    this.traffic?.setEventRun?.(false);
    this.openCourse();
    this.dressing.show(false);
    this.group.visible = false;
    this.ghost.visible = false;
    this.hud.classList.remove('show');
    this.card.classList.remove('show');
    this.banner.classList.remove('show');
    this.rush.style.opacity = '0';
    this.tag.style.display = 'none';
    this.hideLabels();
    if (this.cameraSystem.override === this.cameraHook) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    if (this.mapSystem) { this.mapSystem.course = null; if (this.mapSystem.waypoint?.nightRun) this.mapSystem.waypoint = null; }
    if (this.timeBefore) { this.setTime?.(this.timeBefore, 2); this.timeBefore = null; }
    if (words) this.notice(words, 3);
    this.laidAt = -Infinity;
    log(`[nightrun] ended${reason ? ` (${reason})` : ''}`);
    this.onChange?.();
  }

  // After the controllers' step (main.js frame): the run's rules on where the car is now
  update(dt) {
    this.clock += dt;
    const o = this.on;
    // the last parked cars back once the car is well away from where the race ended (or another one starts)
    if (this.parkedLater && (o || Math.hypot(this.cm.entities.car.position.x - this.parkedLater.x, this.cm.entities.car.position.z - this.parkedLater.z) > 60)) {
      if (!o) this.parked?.keepClear?.(null);
      this.parkedLater = null;
    }
    if (!o) return;
    const cm = this.cm, car = cm.entities.car, course = o.course;
    const inCar = cm.activeMode === 'car' && !car.train && !cm.entities.person.onBus && isRunCar(cm.carLook);
    // the reveal: the car held on the grid while the camera's away; the rules wait for it
    if (o.reveal > 0) {
      if (!inCar) { this.quit(ENDED['left the car']); return; }
      this.hold(car, o.pin);
      o.reveal -= dt;
      if (o.reveal <= 0) {
        o.reveal = 0;
        this.hideLabels();
        if (this.cameraSystem.override === this.cameraHook) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
      }
      this.drawLabels();
      this.draw(dt);
      return;
    }
    if (o.run.phase === 'countdown' && inCar) this.hold(car, o.pin);
    const events = stepRun(o.run, { dt, x: car.position.x, y: car.position.y, z: car.position.z, heading: car.heading,
      inCar, wrecked: !!car.tumble }, course);
    for (const e of events) {
      this.happen(e);
      if (!this.on) return;
    }
    // the race's soft things in the car's way: they fly, it loses some speed to each
    if (inCar && o.run.phase !== 'countdown') car.speed *= this.dressing.strike(car);
    o.goFor = Math.max(0, o.goFor - dt);
    o.bannerFor = Math.max(0, o.bannerFor - dt);
    if (!o.bannerFor) this.banner.classList.remove('show');
    // the ghost's clock: held at 0 through the countdown, the race clock while racing, and on by itself once the
    // player is over the line, so a ghost still out on the lap finishes it
    const phase = o.run.phase;
    o.gt = phase === 'countdown' ? 0 : phase === 'running' ? o.run.t : phase === 'finished' ? o.gt + dt : o.gt;
    this.dressing.setStartLights(phase === 'countdown' ? o.run.count : o.goFor > 0 ? 'go' : 0);
    // the speed rush: the screen's edges streak once the car is really going
    const sp = Math.abs(car.speed || 0), nos = car.nos?.on > 0;
    this.rush.style.opacity = String(phase === 'running' ? Math.min(1, Math.max(0, (sp - RUSH_FROM) / (RUSH_FULL - RUSH_FROM))) * (nos ? 1 : 0.75) : 0);
    this.rush.classList.toggle('nos', !!nos);
    if (phase === 'running' && (o.routeAt < 0 || this.clock - o.routeAt > 0.5)) this.route();
    this.draw(dt);
  }

  // the car on the grid, still, through the countdown (revving the engine is theirs)
  hold(car, pin) {
    car.position.set(pin.x, pin.y, pin.z);
    car.heading = pin.h;
    this.cm.stopCar(car);
    car.mesh.position.copy(car.position);
    car.mesh.rotation.y = pin.h;
  }

  // The reveal's camera: high over the middle of the course, turning slowly, the lap glowing on the streets; then
  // down in one long swoop to behind the car on the grid
  revealCamera(dt, pos, look) {
    const o = this.on;
    if (!o || o.reveal <= 0) return false;
    const c = o.course, t = REVEAL - o.reveal;
    if (!c.centre) {
      let cx = 0, cz = 0, n = 0, span = 0;
      for (let i = 0; i < c.lap.length; i += 2) { cx += c.lap[i]; cz += c.lap[i + 1]; n++; }
      cx /= n; cz /= n;
      for (let i = 0; i < c.lap.length; i += 2) span = Math.max(span, Math.hypot(c.lap[i] - cx, c.lap[i + 1] - cz));
      c.centre = { x: cx, z: cz, span: span + 80 };
    }
    const { x: cx, z: cz, span } = c.centre, gy0 = groundAt(cx, cz);
    const a = 0.9 + t * 0.1, high = Math.min(330, Math.max(160, span * 0.75));
    const hx = cx + Math.sin(a) * span * 0.45, hz = cz + Math.cos(a) * span * 0.45, hy = gy0 + high;
    const car = this.cm.entities.car.position, h = o.pin.h, fx = Math.sin(h), fz = Math.cos(h);
    const gx = car.x - fx * 9, gz = car.z - fz * 9, gy = car.y + 3.2;
    const k = smooth(Math.max(0, Math.min(1, (t - 2.4) / (REVEAL - 2.4 - 0.15))));
    pos.set(hx + (gx - hx) * k, hy + (gy - hy) * k, hz + (gz - hz) * k);
    look.set(cx + (car.x + fx * 6 - cx) * k, gy0 + (car.y + 1 - gy0) * k, cz + (car.z + fz * 6 - cz) * k);
    this.dressing.setRibbon(1 - smooth(Math.max(0, Math.min(1, (t - 2.6) / 1.6))));
    return t < 0.05 ? 1000 : 9;
  }
  // the sections' names over the course in the reveal
  showLabels(course) {
    this.hideLabels();
    const secs = course.sections || [];
    secs.forEach((s, i) => {
      const end = i + 1 < secs.length ? secs[i + 1].at : course.lapLength;
      const p = lapPoint((s.at + end) / 2, course);
      const d = document.createElement('div');
      d.className = 'nightrun-label';
      d.innerHTML = `${s.icon ? `<img alt="" src="assets/night-run/icon-${s.icon}.png" onerror="this.remove()">` : ''}<small>${i + 1}</small>${s.name}`;
      document.body.appendChild(d);
      this.labels.push({ el: d, x: p.x, z: p.z });
    });
  }
  drawLabels() {
    const cam = this.cameraSystem.camera, r = this.cameraSystem.domElement?.getBoundingClientRect(), o = this.on;
    const fade = o ? Math.max(0, Math.min(1, (o.reveal - 1.2) / 0.6)) : 0;
    for (const l of this.labels) {
      _v.set(l.x, groundAt(l.x, l.z) + 6, l.z).project(cam);
      const ok = r && _v.z < 1 && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1;
      l.el.style.display = ok ? 'flex' : 'none';
      if (!ok) continue;
      l.el.style.left = `${r.left + (_v.x + 1) / 2 * r.width}px`;
      l.el.style.top = `${r.top + (1 - _v.y) / 2 * r.height}px`;
      l.el.style.opacity = String(fade);
    }
  }
  hideLabels() { for (const l of this.labels) l.el.remove(); this.labels = []; this.dressing?.setRibbon(0); }

  happen(e) {
    const o = this.on, run = o.run, course = o.course;
    const play = (s, volume = 0.8, pitch = 1) => { if (this.soundOn()) sound.play(this.sounds[s], { volume, pitch }); };
    const gate = (i) => (i < course.gates.length ? course.gates[i] : course.finish);
    switch (e.type) {
      case 'count': play('count'); break;
      case 'go': play('go'); o.goFor = 1.2; log('[nightrun] go'); break;
      case 'gate': {
        // the split against the best's, the chime a step up ahead of it and down behind
        const d = o.best ? splitGap(o.best, e.i, e.t) : null;
        if (d !== null) o.split = { d, until: this.clock + SPLIT_FOR, label: `Gate ${e.i + 1}` };
        play('gate', 0.7, d === null ? 1 : d < 0 ? 1.12 : 0.89);
        const it = this.gates[e.i];
        if (it) { it.flash = 0.35; const g = it.gate; this.dressing.burst(g.x, groundAt(g.x, g.z) + POST_H, g.z, 14, 0xffd08a, 6); }
        log(`[nightrun] gate ${e.i + 1} (${gate(e.i).name}) at ${formatTime(e.t)}${d !== null ? ` · ${formatGap(d)} on the best` : ''}`);
        this.route();
        break;
      }
      case 'section':
        play('section', 0.55);
        this.showBanner(`Section ${e.i + 1}`, e.name, course.sections[e.i]?.icon);
        log(`[nightrun] section ${e.i + 1}: ${e.name} at ${formatTime(run.t)}`);
        break;
      case 'early':
        this.notice(`Gate ${e.gate + 1} first · ${gate(e.gate).name}`, 2.2);
        log(`[nightrun] over the line early: gate ${e.gate + 1} still to go`);
        break;
      case 'finish': {
        // against the ghost raced (the finish chip); kept if faster than the player's own best (the course record is
        // only ever chased, never replaced: a lap of theirs, any lap, becomes their own best when they have none)
        const was = o.own;
        o.finishGap = o.best ? splitGap(o.best, course.gates.length, e.t) : null;
        o.beatRecord = o.record && e.t < o.best.t;
        // (a finished lap only gets here clean; slower than the best, the best and its ghost stay as they were)
        const better = !was || e.t < was.t;
        const record = better ? bestAfter(null, run, { kind: this.cm.carLook.kind, hex: this.cm.carLook.hex }, course) : null;
        if (record) { this.keepBest(course, record); o.newBest = true; o.was = was; }
        o.medal = medalFor(course, e.t);
        play(o.newBest ? 'best' : 'finish');
        this.dressing.celebrate(o.newBest);
        this.showCard();
        log(`[nightrun] finish ${formatTime(e.t)} on ${course.name} (gates ${run.splits.map(formatTime).join(' ')})${o.medal ? ` · ${o.medal}` : ''}${o.newBest ? ` · new best${was ? `, was ${formatTime(was.t)}` : ''}, ghost ${run.track.length / 4} poses` : ` · best ${formatTime(was.t)} kept`}${o.finishGap !== null ? ` · ${formatGap(o.finishGap)} on ${o.record ? 'the course record' : 'the ghost'}${o.beatRecord ? ', beaten' : ''}` : ''}`);
        this.route();
        break;
      }
      case 'void':
        play('void', 0.6);
        log(`[nightrun] void: ${e.reason} at ${formatTime(run.t)}${o.own ? `, best ${formatTime(o.own.t)} kept` : ''}`);
        this.route();
        break;
      case 'quit': this.quit(ENDED[e.reason] || 'Night Run ended'); break;
      case 'close': this.quit(ENDED['drove off']); break;
    }
  }

  showBanner(small, big, icon) {
    this.banner.querySelector('small').textContent = small;
    this.banner.querySelector('b').textContent = big;
    // the section's pictogram (made offline: assets/night-run/icon-*.png), if it's there
    let img = this.banner.querySelector('img');
    if (icon) {
      if (!img) { img = document.createElement('img'); img.alt = ''; img.onerror = () => { img.style.display = 'none'; }; this.banner.prepend(img); }
      img.style.display = '';
      img.src = `assets/night-run/icon-${icon}.png`;
    } else if (img) img.style.display = 'none';
    this.banner.classList.remove('show'); void this.banner.offsetWidth; this.banner.classList.add('show');
    this.on.bannerFor = 2.4;
  }

  // The finish card: the time, the medal, the lap against the best and each gate against it, and the keys
  showCard() {
    const o = this.on, run = o.run, course = o.course, ref = o.best;
    const row = (name, t, i) => {
      const d = ref ? splitGap(ref, i, t) : null;
      return `<li><span>${name}</span><b>${formatTime(t)}</b>${d === null ? '<i></i>' : `<i class="${side(d)}">${formatGap(d)}</i>`}</li>`;
    };
    const medal = o.medal ? `<div class="medal ${o.medal}">${MEDAL[o.medal]}</div>` : `<div class="medal none">Bronze at ${formatTime(course.medals.bronze)}</div>`;
    const next = o.medal === 'gold' || !o.medal ? '' : `<p>${o.medal === 'bronze' ? 'Silver' : 'Gold'} at ${formatTime(o.medal === 'bronze' ? course.medals.silver : course.medals.gold)}</p>`;
    const head = o.newBest ? (o.was ? 'New best' : 'First lap on the board') : 'Finish';
    const against = ref ? `against ${o.record ? 'the course record' : 'your best'} ${formatTime(ref.t)}` : 'your ghost is set: race it with Y';
    this.card.innerHTML = `<div class="nr-card-top"><small>${course.name}</small><h2>${head}</h2><div class="nr-time">${formatTime(run.time)}</div>${medal}${next}<p class="nr-against">${against}</p></div>
      <ol>${course.gates.map((g, i) => row(g.name, run.splits[i], i)).join('')}${row('Finish', run.time, course.gates.length)}</ol>
      <div class="nr-keys"><span><kbd>Y</kbd> Race again</span><span><kbd>F</kbd> Exit</span></div>`;
    this.card.classList.add('show');
  }

  // the minimap's GPS line to the gate to go for, along the lap itself (city-map.js waypoint `path`), none once over
  route() {
    const o = this.on, map = this.mapSystem;
    if (!map) return;
    if (!o || o.run.phase === 'finished' || o.run.phase === 'void') { if (map.waypoint?.nightRun) map.waypoint = null; return; }
    o.routeAt = this.clock;
    const course = o.course, n = o.run.next, g = n < course.gates.length ? course.gates[n] : course.finish;
    const gs = n < course.gates.length ? Math.max(o.run.s + 1, gateAt(course, n)) : course.lapLength;
    const car = this.cm.entities.car.position, path = [{ x: car.x, z: car.z }];
    for (let s = o.run.s + 10; s < gs; s += 15) { const p = lapPoint(s, course); path.push({ x: p.x, z: p.z }); }
    path.push({ x: g.x, z: g.z });
    map.waypoint = { x: g.x, z: g.z, name: `Night Run · ${g.name}`, nightRun: true, path };
  }

  draw(dt) {
    const o = this.on, run = o.run, racing = o.reveal > 0 || run.phase === 'countdown' || run.phase === 'running';
    // the gates: the next one amber and pulsing, those after it dim, those passed gone; the finish always checkered;
    // a gate just passed flashes white
    this.mats.bandNext.opacity = 0.45 + 0.25 * Math.sin(this.clock * 6);
    if (this.clock - this.laidAt > 1) { this.layOut(); this.laidAt = this.clock; }
    for (let i = 0; i < this.gates.length; i++) {
      const it = this.gates[i];
      if (it.flash > 0) {
        it.flash -= dt;
        const on = it.flash > 0;
        for (const m of [it.left, it.right, it.bar]) m.material = on ? this.mats.postFlash : this.mats.postLater;
        it.left.visible = it.right.visible = it.bar.visible = on && !it.finish;
        if (!on) it.state = '';
        continue;
      }
      const state = !racing ? (it.finish ? 'later' : 'gone') : i < run.next ? 'gone' : i === run.next ? 'next' : 'later';
      if (state === it.state) continue;
      it.state = state;
      it.left.visible = it.right.visible = it.bar.visible = state !== 'gone' && !it.finish;
      it.road.visible = state !== 'gone';
      const post = state === 'next' ? this.mats.postNext : it.finish ? this.mats.postFinish : this.mats.postLater;
      it.left.material = it.right.material = it.bar.material = post;
      it.road.material = it.finish ? this.mats.bandFinish : state === 'next' ? this.mats.bandNext : this.mats.bandLater;
      if (this.dressing.gateBoards?.[i]) this.dressing.gateBoards[i].visible = state !== 'gone';
    }
    this.dressing.update(dt, this.cameraSystem.camera);
    this.drawGhost();
    const course = o.course;
    this.drawTag(racing && o.reveal <= 0 ? (run.next < course.gates.length ? course.gates[run.next] : course.finish) : null, run.next === course.gates.length);
    this.drawHud();
  }

  // the ghost where the best lap's car was at this moment of it, see-through; not drawn where it overlaps the player's
  // car (two bodies in one place read as neither), coming in as they part
  drawGhost() {
    const o = this.on, gh = this.ghost;
    const view = o.run.phase === 'void' || o.reveal > 0 ? null : ghostView(o.best, o.gt, this.ghostView);
    const car = this.cm.entities.car.position;
    const opacity = view?.show ? GHOST_OPACITY * view.opacity * ghostNearFade(Math.hypot(view.x - car.x, view.z - car.z)) : 0;
    if (opacity < 0.01) { gh.visible = false; return; }
    this.mats.ghost.opacity = opacity;
    gh.position.set(view.x, view.y, view.z);
    gh.rotation.y = view.h;
    gh.updateMatrix();
    gh.updateMatrixWorld(true);
    gh.visible = true;
  }

  // the next gate marked over the view wherever it is, buildings in the way or not, with how far (as golf's pin)
  drawTag(g, finish) {
    const t = this.tag, cam = this.cameraSystem.camera, el = this.cameraSystem.domElement;
    if (!g || !el) { t.style.display = 'none'; return; }
    _v.set(g.x, this.cm.getGroundHeight(g.x, g.z, 'car') + POST_H + 2.2, g.z).project(cam);
    if (!(_v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1)) { t.style.display = 'none'; return; }
    const r = el.getBoundingClientRect(), car = this.cm.entities.car.position;
    t.style.display = 'flex';
    t.style.left = `${r.left + (_v.x + 1) / 2 * r.width}px`;
    t.style.top = `${r.top + (1 - _v.y) / 2 * r.height}px`;
    const words = `${finish ? 'Finish' : `Gate ${this.on.run.next + 1}`} · ${Math.round(Math.hypot(g.x - car.x, g.z - car.z))} m`;
    if (t.firstChild.textContent !== words) t.firstChild.textContent = words;
  }

  // Against the ghost, under the clock: for a few seconds after each gate its split, large (AHEAD −0.42 / BEHIND
  // +0.31); between gates the live gap, smaller, to the tenth; at the finish the lap against the best
  drawGap() {
    const o = this.on, run = o.run;
    let d = null, word = '', size = 'live';
    if (run.phase === 'finished' && o.finishGap !== null) { d = o.finishGap; size = 'split'; }
    else if (run.phase === 'running' && o.split && this.clock < o.split.until) { d = o.split.d; size = 'split'; word = o.split.label; }
    else if (run.phase === 'running') d = liveGap(run, o.prog);
    const kind = d === null ? 'none' : side(d);
    const words = d === null ? '' : size === 'split' ? `${kind === 'ahead' ? 'Ahead' : kind === 'behind' ? 'Behind' : 'Level'}${word ? ` · ${word}` : ''}` : 'Ghost';
    const num = d === null ? '' : formatGap(d, size === 'split' ? 2 : 1);
    const key = `${kind}|${size}|${words}|${num}`;
    if (key === o.gapShown) return;
    // a new split pops in
    const pop = size === 'split' && !o.gapShown.includes('|split|');
    o.gapShown = key;
    const el = this.elGap;
    el.dataset.side = kind;
    el.dataset.size = size;
    el.firstChild.textContent = num;
    el.lastChild.textContent = words;
    if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  }

  drawHud() {
    this.drawGap();
    const o = this.on, run = o.run, course = o.course, best = o.best ? `${o.record ? 'Record' : 'Best'} ${formatTime(o.best.t)}` : '';
    let title = course.name, clock, info, kind = o.reveal > 0 ? 'reveal' : run.phase;
    if (o.reveal > 0) {
      clock = `${(course.lapLength / 1000).toFixed(1)} km`;
      info = `${course.sections.map((s) => s.name).join(' · ')}  —  any key to skip`;
    } else if (run.phase === 'countdown') {
      clock = String(Math.max(1, Math.ceil(run.cd - 1e-9)));
      info = !o.best ? 'Get ready · Finish a clean lap to set a ghost' : !o.best.track ? `Get ready · ${best}`
        : o.record ? `Get ready · Chase the course record, ${formatTime(o.best.t)}` : `Get ready · Chase your ${formatTime(o.best.t)}`;
    } else if (run.phase === 'running') {
      clock = o.goFor > 0.5 ? 'GO' : formatTime(run.t);
      const sec = course.sections[sectionAt(course, run.s)]?.name, gate = course.gates[run.next]?.name;
      info = [gate ? `Gate ${run.next + 1}/${course.gates.length} · ${gate}` : 'To the finish', sec !== gate && sec, best].filter(Boolean).join(' · ');
    } else if (run.phase === 'finished') {
      title = o.newBest ? 'New best' : 'Finish';
      clock = formatTime(run.time);
      info = o.record ? (o.beatRecord ? `Course record ${formatTime(o.best.t)} beaten` : `Course record ${formatTime(o.best.t)} stands`)
        : o.newBest ? (o.was ? `Was ${formatTime(o.was.t)}` : 'Your first lap on the board') : `${best} stands`;
    } else {
      title = 'Void';
      clock = VOID[run.reason] || 'Void';
      info = [best, 'Y to race again from the grid'].filter(Boolean).join(' · ');
      kind = 'void';
    }
    const key = `${kind}|${title}|${clock}|${info}`;
    if (key === o.shown) return;
    o.shown = key;
    this.hud.dataset.phase = kind;
    this.elTitle.textContent = title;
    this.elClock.textContent = clock;
    this.elInfo.textContent = info;
  }

  dispose() {
    this.quit(null);
    this.group.removeFromParent();
    this.postGeo.dispose();
    this.barGeo.dispose();
    this.bandGeo.dispose();
    for (const geo of this.ghostGeos.values()) geo.dispose();
    this.ghostGeos.clear();
    for (const m of Object.values(this.mats)) m.dispose();
    this.checker.dispose();
    this.dressing.dispose();
    for (const el of [this.hud, this.banner, this.card, this.tag, this.rush]) el.remove();
  }
}

// how far along the lap a gate stands (m), for the minimap's line to it
function gateAt(course, i) {
  const g = course.gates[i];
  course.gateAt ??= [];
  if (course.gateAt[i] !== undefined) return course.gateAt[i];
  let best = 0, bd = Infinity;
  for (let s = 0; s <= course.lapLength; s += 5) { const p = lapPoint(s, course); const d = Math.hypot(p.x - g.x, p.z - g.z); if (d < bd) { bd = d; best = s; } }
  course.gateAt[i] = best;
  return best;
}

hot(import.meta).accept();
