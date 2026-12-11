// Kerrytown Night Run: a one-lap time trial round the Kerrytown block in the player's own maize sports car. Started from
// the Teleport menu's Events (or the map's search, "Night Run"): the car is put on the grid on E Kingsley St, held there
// through 3, 2, 1, and let go at GO; four gates in order (N Fifth by Kerrytown, N Fifth by the Farmers Market, Catherine
// St, N Fourth Ave) and back over the line on Kingsley. The time stays up with the best; Y (the pad's down) runs it
// again from the grid, F (the pad's X) ends it with the player still in the car.
// The best clean lap is kept with its replay (`nightRunBest`, night-run-course.js parseBest), and every run after it
// races its ghost: a see-through cyan copy of the car driven from the replay's poses on the same countdown and clock
// (never solid, never in traffic, never steered), each gate's time set against its split there (AHEAD −0.42 in green,
// BEHIND +0.31 in red, and the chime a step higher or lower), and the gap to it under the clock all the way round.
// The rules are night-run-course.js's; this draws the gates and the ghost, holds the car, keeps the clock on screen,
// sets the minimap's route to the next gate and plays the sounds. Made in main.js as GolfPlay is; a run isn't saved
// with the game (a reload ends it).
import * as THREE from 'three/webgpu';
import { hot, log, sound, save, load, asset } from '../lamp-game.js';
import {
  COURSE, createRun, stepRun, parseBest, bestAfter, formatTime, ghostView, ghostNearFade, trackProgress, liveGap, splitGap,
  formatGap, onCourseRoad, nearCourse
} from './night-run-course.js';
import { groundHeight as groundAt } from './terrain.js';
import { BODY_SPECS, buildCarGeometry } from './cars.js';

// the car the run is driven in: the player's own (controllers.js OWN_CAR)
export const RUN_CAR = { kind: 'sports', hex: 0xffcb05, style: 0, nos: true };
const isRunCar = (look) => look?.kind === RUN_CAR.kind && look?.hex === RUN_CAR.hex;

const AMBER = 0xffb21e, DIM = 0x8d9aab, WHITE = 0xf4f4f4, GHOST = 0x5fe6ff;
const POST_H = 4.4; // m: a gate's posts and the bar across their tops, over a box truck's roof
const GHOST_OPACITY = 0.42; // the ghost at its most solid (ghostNearFade takes it away where it overlaps the player's car)
const SPLIT_FOR = 3; // s a gate's split stays up, large, before the live gap comes back
const GATES = [...COURSE.gates, COURSE.finish];
const N = COURSE.gates.length;
// why a run ended, as the notice says it
const ENDED = { 'left the car': 'Night Run ended', teleported: 'Night Run ended · teleported', 'drove off': 'Night Run closed' };
const VOID = { 'off the course': 'Off the course', wrecked: 'Wrecked', 'out of time': 'Out of time' };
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

export class NightRun {
  // `place(x, z, heading)`: the game's own teleport for the run's car (main.js teleportTo, not taken as one leaving
  // the run); `traffic`: its setEventRun, so the run's driving isn't put on the police's record, and its closeCourse;
  // `parked`: parked-cars.js, whose keepClear takes the cars along the lap away while a run is on
  // `roadWork`: road-work.js, whose suspend puts a work zone on the lap away while a run is on
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange, place, traffic, parked, roadWork, mapSystem }) {
    Object.assign(this, { scene, cm, cameraSystem, notice, soundOn, onChange, place, traffic, parked, roadWork, mapSystem });
    this.on = null; // the run in play (begin)
    this.clock = 0; // s, for the next gate's pulse and the split's time up
    this.laidAt = -Infinity; // the clock when the gates were last set on the ground
    this.sessionBest = null; // the best kept here too, for when the browser's storage won't keep it
    // the course record: a lap shipped with the game (data/night-run-ghost.json, the same replay a save writes), raced
    // by anyone with no best of their own; read once, in the background, and left out if it isn't one of this layout's
    this.record = null;
    asset('data/night-run-ghost.json').then((bytes) => {
      if (!bytes) return;
      try { this.record = parseBest(JSON.parse(new TextDecoder().decode(bytes))); } catch { this.record = null; }
      if (!this.record?.track) { this.record = null; log('[nightrun] data/night-run-ghost.json is no replay of this lap: no course record'); return; }
      log(`[nightrun] course record ${formatTime(this.record.t)} to chase, ${this.record.track.length / 4} poses`);
    });
    this.ghostView = {}; // (ghostView's answer, reused each frame)
    this.sounds = {
      count: sound.tone({ wave: 'square', from: 660, hold: 0.08, release: 0.06, volume: 0.5, name: 'night run 3 2 1' }),
      go: sound.tone({ wave: 'square', from: 1320, hold: 0.26, release: 0.2, volume: 0.55, name: 'night run go' }),
      gate: notes([[880, 0, 0.14], [1320, 0.07, 0.3]], 'night run gate'),
      finish: notes([[660, 0, 0.3], [880, 0.11, 0.3], [1320, 0.22, 0.6]], 'night run finish'),
      best: notes([[660, 0, 0.25], [880, 0.1, 0.25], [1320, 0.2, 0.3], [1760, 0.32, 0.7]], 'night run new best'),
      void: sound.tone({ wave: 'saw', from: 220, to: 110, hold: 0.25, release: 0.15, volume: 0.45, name: 'night run void' })
    };
    this.build();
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
      postNext: solid(AMBER), postLater: solid(DIM), postFinish: solid(WHITE),
      bandNext: band(AMBER, 0.6), bandLater: band(DIM, 0.22), bandFinish: band(0xffffff, 0.85, this.checker),
      // the ghost: one see-through cyan, drawn after what's solid and never hiding it
      ghost: new THREE.MeshBasicNodeMaterial({ color: GHOST, transparent: true, opacity: GHOST_OPACITY, depthWrite: false })
    };
    this.postGeo = new THREE.BoxGeometry(0.4, POST_H, 0.4).translate(0, POST_H / 2, 0);
    // the bar across the posts' tops, 1 m long to be stretched across the road: a gate reads as one arch from afar
    this.barGeo = new THREE.BoxGeometry(1, 0.35, 0.35).translate(0, POST_H - 0.175, 0);
    this.bandGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.gates = GATES.map((gate, i) => {
      const finish = i === N;
      const left = new THREE.Mesh(this.postGeo, finish ? this.mats.postFinish : this.mats.postLater);
      const right = new THREE.Mesh(this.postGeo, left.material);
      const bar = new THREE.Mesh(this.barGeo, left.material);
      const road = new THREE.Mesh(this.bandGeo, finish ? this.mats.bandFinish : this.mats.bandLater);
      road.renderOrder = 2;
      for (const m of [left, right, bar, road]) { m.castShadow = m.receiveShadow = false; m.matrixAutoUpdate = false; g.add(m); }
      return { gate, finish, left, right, bar, road, state: '' };
    });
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

    // the clock, the gap and the gate to go for, top centre; the next gate's tag over it in the view
    const hud = this.hud = document.createElement('div');
    hud.className = 'nightrun-hud';
    hud.innerHTML = '<div class="nightrun-title"></div><div class="nightrun-clock"></div><div class="nightrun-gap"><b></b><span></span></div><div class="nightrun-info"></div>';
    document.body.appendChild(hud);
    [this.elTitle, this.elClock, this.elGap, this.elInfo] = hud.children;
    const tag = this.tag = document.createElement('div');
    tag.className = 'nightrun-tag';
    tag.innerHTML = '<span></span><svg width="18" height="12" viewBox="0 0 18 12"><path d="M1 1h16L9 11z" fill="currentColor"/></svg>';
    document.body.appendChild(tag);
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
    return [m.postNext, m.postLater, m.postFinish].map((mat) => new THREE.Mesh(this.postGeo.clone(), mat))
      .concat([m.postNext, m.postLater, m.postFinish].map((mat) => new THREE.Mesh(this.barGeo.clone(), mat)))
      .concat([m.bandNext, m.bandLater, m.bandFinish].map((mat) => new THREE.Mesh(this.bandGeo.clone(), mat)))
      .concat([new THREE.Mesh(this.ghostGeo(RUN_CAR.kind).clone(), m.ghost)]);
  }

  get active() { return !!this.on; }
  get phase() { return this.on?.run.phase ?? 'idle'; }

  // The best lap: as stored, if storage has one of this layout's that reads back whole; else the one kept this session
  // (storage off, full or cleared since); null if neither
  readBest() {
    let stored = null;
    try { stored = parseBest(load('nightRunBest')); } catch { stored = null; }
    const mine = this.sessionBest;
    if (stored && mine) return mine.t < stored.t ? mine : stored;
    return stored || mine;
  }
  keepBest(record) {
    this.sessionBest = parseBest(record);
    if (!save('nightRunBest', record)) log('[nightrun] the browser would not keep the best lap: kept for this session only');
  }

  // From the Teleport menu (main.js has the player in the sports car by now): to the grid and counting down
  launch() { this.begin('launch'); }
  // Y: from the grid again, whatever the run was doing
  retry() {
    if (!this.on) return false;
    this.begin('retry');
    return true;
  }

  begin(why) {
    const cm = this.cm, G = COURSE.grid;
    this.place(G.x, G.z, G.heading);
    const car = cm.entities.car;
    // held where the teleport put it (clear of anything parked on the grid, controllers.js findTeleportPosition)
    const pin = { x: car.position.x, y: car.position.y, z: car.position.z, h: car.heading };
    // the player's own best, and the lap the ghost drives: their own, or with none of their own (or one with no replay)
    // the course record
    const own = this.readBest();
    const best = own?.track ? own : this.record ?? own;
    this.on = { run: createRun(), pin, own, best, record: !!best && best === this.record, was: null, newBest: false, goFor: 0, shown: '', gapShown: '',
      // the ghost's own clock (the race clock, and on past the player's finish until its own), and how far round the
      // lap the ghost was at each of its samples, for the live gap
      gt: 0, prog: best?.track ? trackProgress(best.track) : null, split: null, finishGap: null };
    if (best?.track) this.ghost.geometry = this.ghostGeo(best.car?.kind);
    this.layOut();
    this.laidAt = this.clock;
    this.group.visible = true;
    this.hud.classList.add('show');
    this.traffic?.setEventRun?.(true);
    this.shutCourse();
    this.route();
    log(`[nightrun] ${why}: on the grid at ${pin.x.toFixed(1)}, ${pin.z.toFixed(1)}${own ? `, best ${formatTime(own.t)}` : ', no best yet'}${best?.track ? `, chasing ${this.on.record ? 'the course record' : 'its ghost'} (${formatTime(best.t)}, ${best.track.length / 4} poses)` : ', no ghost'}`);
    this.onChange?.();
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

  // The closed course: the lap's streets shut to traffic and the cars on them taken off, the cars parked along its curbs
  // taken away; again at each retry (anything that wandered back in goes), opened again as it was when the run ends
  shutCourse() {
    const t = this.traffic?.closeCourse?.(onCourseRoad);
    const p = this.parked?.keepClear?.(nearCourse) ?? 0;
    const w = this.roadWork?.suspend?.(nearCourse) ?? 0;
    this.courseShut = true;
    log(`[nightrun] course closed: ${t ? `${t.closed} stretches of ${t.streets.join(', ')} shut, ${t.cleared} cars taken off them` : 'no traffic to shut'}, ${p} parked cars cleared, ${w} pieces of road work put away`);
  }
  openCourse() {
    if (!this.courseShut) return;
    this.courseShut = false;
    this.traffic?.openCourse?.();
    const p = this.parked?.keepClear?.(null) ?? 0;
    this.roadWork?.suspend?.(null);
    log(`[nightrun] course opened: traffic back, ${p} parked cars back, road work back`);
  }

  quit(words) {
    if (!this.on) return;
    const reason = this.on.run.reason;
    this.on = null;
    this.traffic?.setEventRun?.(false);
    this.openCourse();
    this.group.visible = false;
    this.ghost.visible = false;
    this.hud.classList.remove('show');
    this.tag.style.display = 'none';
    if (this.mapSystem?.waypoint?.nightRun) this.mapSystem.waypoint = null;
    if (words) this.notice(words, 3);
    this.laidAt = -Infinity;
    log(`[nightrun] ended${reason ? ` (${reason})` : ''}`);
    this.onChange?.();
  }

  // After the controllers' step (main.js frame): the run's rules on where the car is now
  update(dt) {
    this.clock += dt;
    const o = this.on;
    if (!o) return;
    const cm = this.cm, car = cm.entities.car;
    const inCar = cm.activeMode === 'car' && !car.train && !cm.entities.person.onBus && isRunCar(cm.carLook);
    if (o.run.phase === 'countdown' && inCar) this.hold(car, o.pin);
    const events = stepRun(o.run, { dt, x: car.position.x, y: car.position.y, z: car.position.z, heading: car.heading,
      inCar, wrecked: !!car.tumble });
    for (const e of events) {
      this.happen(e);
      if (!this.on) return;
    }
    o.goFor = Math.max(0, o.goFor - dt);
    // the ghost's clock: held at 0 through the countdown, the race clock while racing, and on by itself once the
    // player is over the line, so a ghost still out on the lap finishes it
    const phase = o.run.phase;
    o.gt = phase === 'countdown' ? 0 : phase === 'running' ? o.run.t : phase === 'finished' ? o.gt + dt : o.gt;
    this.draw();
  }

  // the car on the grid, still, through the countdown (revving the engine is theirs)
  hold(car, pin) {
    car.position.set(pin.x, pin.y, pin.z);
    car.heading = pin.h;
    this.cm.stopCar(car);
    car.mesh.position.copy(car.position);
    car.mesh.rotation.y = pin.h;
  }

  happen(e) {
    const o = this.on, run = o.run;
    const play = (s, volume = 0.8, pitch = 1) => { if (this.soundOn()) sound.play(this.sounds[s], { volume, pitch }); };
    switch (e.type) {
      case 'count': play('count'); break;
      case 'go': play('go'); o.goFor = 0.7; log('[nightrun] go'); break;
      case 'gate': {
        // the split against the best's, the chime a step up ahead of it and down behind
        const d = o.best ? splitGap(o.best, e.i, e.t) : null;
        if (d !== null) o.split = { d, until: this.clock + SPLIT_FOR, label: `Gate ${e.i + 1}` };
        play('gate', 0.7, d === null ? 1 : d < 0 ? 1.12 : 0.89);
        log(`[nightrun] gate ${e.i + 1} (${GATES[e.i].name}) at ${formatTime(e.t)}${d !== null ? ` · ${formatGap(d)} on the best` : ''}`);
        this.route();
        break;
      }
      case 'early':
        this.notice(`Gate ${e.gate + 1} first · ${GATES[e.gate].name}`, 2.2);
        log(`[nightrun] over the line early: gate ${e.gate + 1} still to go`);
        break;
      case 'finish': {
        // against the ghost raced (the finish chip); kept if faster than the player's own best (the course record is
        // only ever chased, never replaced: a lap of theirs, any lap, becomes their own best when they have none)
        const was = o.own;
        o.finishGap = o.best ? splitGap(o.best, N, e.t) : null;
        o.beatRecord = o.record && e.t < o.best.t;
        // (a finished lap only gets here clean; slower than the best, the best and its ghost stay as they were)
        const better = !was || e.t < was.t;
        const record = better ? bestAfter(null, run, { kind: this.cm.carLook.kind, hex: this.cm.carLook.hex }) : null;
        if (record) { this.keepBest(record); o.newBest = true; o.was = was; }
        play(o.newBest ? 'best' : 'finish');
        log(`[nightrun] finish ${formatTime(e.t)} (gates ${run.splits.map(formatTime).join(' ')})${o.newBest ? ` · new best${was ? `, was ${formatTime(was.t)}` : ''}, ghost ${run.track.length / 4} poses` : ` · best ${formatTime(was.t)} kept`}${o.finishGap !== null ? ` · ${formatGap(o.finishGap)} on ${o.record ? 'the course record' : 'the ghost'}${o.beatRecord ? ', beaten' : ''}` : ''}`);
        this.route();
        break;
      }
      case 'void':
        play('void', 0.6);
        log(`[nightrun] void: ${e.reason} at ${formatTime(run.t)}${o.best ? `, best ${formatTime(o.best.t)} kept` : ''}`);
        this.route();
        break;
      case 'quit': this.quit(ENDED[e.reason] || 'Night Run ended'); break;
      case 'close': this.quit(ENDED['drove off']); break;
    }
  }

  // the minimap's GPS line to the gate to go for (city-map.js waypoint), none once the lap is over
  route() {
    const o = this.on, map = this.mapSystem;
    if (!map) return;
    if (!o || o.run.phase === 'finished' || o.run.phase === 'void') { if (map.waypoint?.nightRun) map.waypoint = null; return; }
    const g = GATES[o.run.next];
    map.waypoint = { x: g.x, z: g.z, name: `Night Run · ${g.name}`, nightRun: true };
  }

  draw() {
    const o = this.on, run = o.run, racing = run.phase === 'countdown' || run.phase === 'running';
    // the gates: the next one amber and pulsing, those after it dim, those passed gone; the finish always checkered
    const pulse = 0.45 + 0.25 * Math.sin(this.clock * 6);
    this.mats.bandNext.opacity = pulse;
    if (this.clock - this.laidAt > 1) { this.layOut(); this.laidAt = this.clock; }
    for (let i = 0; i < this.gates.length; i++) {
      const it = this.gates[i];
      const state = !racing ? (it.finish ? 'later' : 'gone') : i < run.next ? 'gone' : i === run.next ? 'next' : 'later';
      if (state === it.state) continue;
      it.state = state;
      it.left.visible = it.right.visible = it.bar.visible = it.road.visible = state !== 'gone';
      const post = state === 'next' ? this.mats.postNext : it.finish ? this.mats.postFinish : this.mats.postLater;
      it.left.material = it.right.material = it.bar.material = post;
      it.road.material = it.finish ? this.mats.bandFinish : state === 'next' ? this.mats.bandNext : this.mats.bandLater;
    }
    this.drawGhost();
    this.drawTag(racing ? GATES[run.next] : null, run.next === N);
    this.drawHud();
  }

  // the ghost where the best lap's car was at this moment of it, see-through; not drawn where it overlaps the player's
  // car (two bodies in one place read as neither), coming in as they part
  drawGhost() {
    const o = this.on, gh = this.ghost;
    const view = o.run.phase === 'void' ? null : ghostView(o.best, o.gt, this.ghostView);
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
    _v.set(g.x, this.cm.getGroundHeight(g.x, g.z, 'car') + POST_H + 1, g.z).project(cam);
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
    const o = this.on, run = o.run, best = o.best ? `${o.record ? 'Record' : 'Best'} ${formatTime(o.best.t)}` : '';
    let title = COURSE.name, clock, info, kind = run.phase;
    if (run.phase === 'countdown') {
      clock = String(Math.max(1, Math.ceil(run.cd - 1e-9)));
      info = !o.best ? 'Get ready · Finish a clean lap to set a ghost' : !o.best.track ? `Get ready · ${best}`
        : o.record ? `Get ready · Chase the course record, ${formatTime(o.best.t)}` : `Get ready · Chase your ${formatTime(o.best.t)}`;
    } else if (run.phase === 'running') {
      clock = o.goFor > 0 ? 'GO' : formatTime(run.t);
      info = [run.next < N ? `Gate ${run.next + 1} of ${N} · ${GATES[run.next].name}` : 'To the finish', best].filter(Boolean).join(' · ');
    } else if (run.phase === 'finished') {
      title = o.newBest ? 'New best' : 'Finish';
      clock = formatTime(run.time);
      info = o.record ? (o.beatRecord ? `Course record ${formatTime(o.best.t)} beaten · your ghost now` : `Course record ${formatTime(o.best.t)} stands · Y to race your ghost`)
        : o.newBest ? (o.was ? `Was ${formatTime(o.was.t)} · the ghost is this lap now` : 'Your first lap on the board · race it with Y')
        : `${best} stands · Y to chase it again`;
    } else {
      title = 'Void';
      clock = VOID[run.reason] || 'Void';
      info = [best, 'Retry from the grid'].filter(Boolean).join(' · ');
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
    this.hud.remove();
    this.tag.remove();
  }
}

hot(import.meta).accept();
