// Kerrytown Night Run: a one-lap time trial round the Kerrytown block in the player's own maize sports car. Started from
// the Teleport menu's Events (or the map's search, "Night Run"): the car is put on the grid on E Kingsley St, held there
// through 3, 2, 1, and let go at GO; four gates in order (N Fifth by Kerrytown, N Fifth by the Farmers Market, Catherine
// St, N Fourth Ave) and back over the line on Kingsley. The time stays up with the best; Y (the pad's down) runs it
// again from the grid, F (the pad's X) ends it with the player still in the car. The rules are night-run-course.js's;
// this draws the gates, holds the car, keeps the clock on screen, sets the minimap's route to the next gate and plays
// the sounds. Made in main.js as GolfPlay is; a run isn't saved with the game (a reload ends it), the best lap is
// (`nightRunBest`, with its track for the ghost a later slice draws).
import * as THREE from 'three/webgpu';
import { hot, log, sound, save, load } from '../lamp-game.js';
import { COURSE, createRun, stepRun, keptBest, bestAfter, formatTime } from './night-run-course.js';
import { groundHeight as groundAt } from './terrain.js';

// the car the run is driven in: the player's own (controllers.js OWN_CAR)
export const RUN_CAR = { kind: 'sports', hex: 0xffcb05, style: 0, nos: true };
const isRunCar = (look) => look?.kind === RUN_CAR.kind && look?.hex === RUN_CAR.hex;

const AMBER = 0xffb21e, DIM = 0x8d9aab, WHITE = 0xf4f4f4;
const POST_H = 4.4; // m: a gate's posts and the bar across their tops, over a box truck's roof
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

export class NightRun {
  // `place(x, z, heading)`: the game's own teleport for the run's car (main.js teleportTo, not taken as one leaving
  // the run); `traffic`: its setEventRun, so the run's driving isn't put on the police's record
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange, place, traffic, mapSystem }) {
    Object.assign(this, { scene, cm, cameraSystem, notice, soundOn, onChange, place, traffic, mapSystem });
    this.on = null; // the run in play: { run, pin, best, was, newBest, goFor, shown }
    this.clock = 0; // s, for the next gate's pulse
    this.laidAt = -Infinity; // the clock when the gates were last set on the ground
    this.sounds = {
      count: sound.tone({ wave: 'square', from: 660, hold: 0.08, release: 0.06, volume: 0.5, name: 'night run 3 2 1' }),
      go: sound.tone({ wave: 'square', from: 1320, hold: 0.26, release: 0.2, volume: 0.55, name: 'night run go' }),
      gate: notes([[880, 0, 0.14], [1320, 0.07, 0.3]], 'night run gate'),
      finish: notes([[660, 0, 0.3], [880, 0.11, 0.3], [1320, 0.22, 0.6]], 'night run finish'),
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
      bandNext: band(AMBER, 0.6), bandLater: band(DIM, 0.22), bandFinish: band(0xffffff, 0.85, this.checker)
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
    this.scene.add(g);

    // the clock and the gate to go for, top centre; the next gate's tag over it in the view
    const hud = this.hud = document.createElement('div');
    hud.className = 'nightrun-hud';
    hud.innerHTML = '<div class="nightrun-title"></div><div class="nightrun-clock"></div><div class="nightrun-info"></div>';
    document.body.appendChild(hud);
    [this.elTitle, this.elClock, this.elInfo] = hud.children;
    const tag = this.tag = document.createElement('div');
    tag.className = 'nightrun-tag';
    tag.innerHTML = '<span></span><svg width="18" height="12" viewBox="0 0 18 12"><path d="M1 1h16L9 11z" fill="currentColor"/></svg>';
    document.body.appendChild(tag);
  }

  // one of each of the run's shaders, made only to compile a few seconds into play (main.js compileLater, detached)
  toPrepare() {
    const m = this.mats;
    return [m.postNext, m.postLater, m.postFinish].map((mat) => new THREE.Mesh(this.postGeo.clone(), mat))
      .concat([m.postNext, m.postLater, m.postFinish].map((mat) => new THREE.Mesh(this.barGeo.clone(), mat)))
      .concat([m.bandNext, m.bandLater, m.bandFinish].map((mat) => new THREE.Mesh(this.bandGeo.clone(), mat)));
  }

  get active() { return !!this.on; }
  get phase() { return this.on?.run.phase ?? 'idle'; }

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
    this.on = { run: createRun(), pin, best: keptBest(load('nightRunBest')), was: null, newBest: false, goFor: 0, shown: '' };
    this.layOut();
    this.laidAt = this.clock;
    this.group.visible = true;
    this.hud.classList.add('show');
    this.traffic?.setEventRun?.(true);
    this.route();
    log(`[nightrun] ${why}: on the grid at ${pin.x.toFixed(1)}, ${pin.z.toFixed(1)}${this.on.best ? `, best ${formatTime(this.on.best.t)}` : ''}`);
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
  }

  quit(words) {
    if (!this.on) return;
    const reason = this.on.run.reason;
    this.on = null;
    this.traffic?.setEventRun?.(false);
    this.group.visible = false;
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
    const play = (s, volume = 0.8) => { if (this.soundOn()) sound.play(this.sounds[s], { volume }); };
    switch (e.type) {
      case 'count': play('count'); break;
      case 'go': play('go'); o.goFor = 0.7; log('[nightrun] go'); break;
      case 'gate':
        play('gate', 0.7);
        log(`[nightrun] gate ${e.i + 1} (${GATES[e.i].name}) at ${formatTime(e.t)}`);
        this.route();
        break;
      case 'early':
        this.notice(`Gate ${e.gate + 1} first · ${GATES[e.gate].name}`, 2.2);
        log(`[nightrun] over the line early: gate ${e.gate + 1} still to go`);
        break;
      case 'finish': {
        play('finish');
        const best = bestAfter(o.best, run, { kind: this.cm.carLook.kind, hex: this.cm.carLook.hex });
        const was = o.best;
        if (best) { save('nightRunBest', best); o.best = best; o.newBest = true; o.was = was; }
        log(`[nightrun] finish ${formatTime(e.t)} (gates ${run.splits.map(formatTime).join(' ')})${best ? ` · new best${was ? `, was ${formatTime(was.t)}` : ''}` : ` · best ${formatTime(o.best.t)}`}`);
        this.route();
        break;
      }
      case 'void':
        play('void', 0.6);
        log(`[nightrun] void: ${e.reason} at ${formatTime(run.t)}`);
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
    this.drawTag(racing ? GATES[run.next] : null, run.next === N);
    this.drawHud();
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

  drawHud() {
    const o = this.on, run = o.run, best = o.best ? `Best ${formatTime(o.best.t)}` : '';
    let title = COURSE.name, clock, info, kind = run.phase;
    if (run.phase === 'countdown') {
      clock = String(Math.max(1, Math.ceil(run.cd - 1e-9)));
      info = ['Get ready', best].filter(Boolean).join(' · ');
    } else if (run.phase === 'running') {
      clock = o.goFor > 0 ? 'GO' : formatTime(run.t);
      info = [run.next < N ? `Gate ${run.next + 1} of ${N} · ${GATES[run.next].name}` : 'To the finish', best].filter(Boolean).join(' · ');
    } else if (run.phase === 'finished') {
      title = o.newBest ? 'New best' : 'Finish';
      clock = formatTime(run.time);
      info = !o.newBest ? `${best} · +${formatTime(run.time - o.best.t)}`
        : o.was ? `Was ${formatTime(o.was.t)} · −${formatTime(o.was.t - run.time)}` : 'Your first lap on the board';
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
    for (const m of Object.values(this.mats)) m.dispose();
    this.checker.dispose();
    this.hud.remove();
    this.tag.remove();
  }
}

hot(import.meta).accept();
