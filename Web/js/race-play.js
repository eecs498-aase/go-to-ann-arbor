// Street Races (feat-races/design.md): a glowing circle in each of three areas; stepping into one asks to start a timed
// race in an NPC-free copy of the city. RacePlay follows golf-play.js's pattern: made with the scene, the controllers and
// the camera, asked for each frame (`update`), `active` while a race is on, `quit()` to end it. The state is 'idle' until
// a race begins (the steps after this one add the circle, the prompt and the race itself).
import * as THREE from 'three/webgpu';
import { RACE_TRACKS, gateFrames, crossesGate } from './race-tracks.js';
import { RaceFx } from './race-fx.js';
import { RaceHud } from './race-hud.js';
import { groundHeight } from './terrain.js';
import { CAR_HANDLING, raceNos } from './controllers.js';
import { RaceAudio } from './race-audio.js';
import { medalOf, nextMedal, bestFor, bestOverall, record, getSettings, setSetting } from './race-records.js';
import { clock } from './race-hud.js';
import { log, save, load, BUTTON } from '../lamp-game.js';

// the race car's paint: electric cyan, not the player's own maize (a race car left saved as theirs would be seen at once)
const RACE_PAINT = 0x19d9ff;
const FADE = 0.5; // s: to black and back, round the swaps

// the three race cars (design §6) and the times of day to race in ('current' leaves the free-roam time as it is)
const CARS = [{ kind: 'sports', name: 'Sports car', role: 'All-rounder' }, { kind: 'supercar', name: 'Supercar', role: 'Top speed' }, { kind: 'roadster', name: 'Roadster', role: 'Cornering' }];
const TIMES = [{ id: 'current', name: 'Current' }, { id: 'midday', name: 'Day' }, { id: 'golden', name: 'Golden hour' }, { id: 'twilight', name: 'Dusk' }, { id: 'midnight', name: 'Night' }];
// nitrous earned back, as shares of the bottle (design §9): a second of drifting, a near miss, a jump, a clean gate
const NOS_DRIFT = 0.12, NOS_NEAR = 0.06, NOS_AIR = 0.1, NOS_CLEAN = 0.1;
const PENALTY = 2000; // ms added by a reset to the last checkpoint (design §13)
const WRONG = 2.094, WRONG_FOR = 1.5; // rad (120°) and s: heading this far off the way to the next gate for this long is WRONG WAY
const OFF = 80, OFF_FOR = 5; // m from the track's line and s: then a reset is offered
const HOLD_Y = 0.6; // s the pad's Y is held for a reset
const v3 = new THREE.Vector3();
const wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
const SLOW = 10 / 2.237; // m/s: under 10 mph a player stopping in a circle is asked; one passing through isn't (design §4.1)

// Dev only (ignored without ?dev): ?dev&race=<track> starts the game at that race's circle, ?dev&raceLaps=<n> sets every
// track's laps, ?dev&raceAs=car|cyclist starts in that vehicle 6.5 m off instead of on foot, ?dev&raceDebug draws every gate and logs each crossing
const ASK = new URLSearchParams(location.search);
const DEV = ASK.has('dev');
export const RACE_DEV = {
  track: DEV ? ASK.get('race') : null,
  laps: DEV && Number.isInteger(+ASK.get('raceLaps')) && +ASK.get('raceLaps') > 0 ? +ASK.get('raceLaps') : 0,
  as: DEV && ['car', 'cyclist'].includes(ASK.get('raceAs')) ? ASK.get('raceAs') : 'person', // ?dev&raceAs=car: start in a car, 40 m off
  debug: DEV && ASK.has('raceDebug'),
  author: DEV && ASK.has('raceAuthor') // the track authoring keys (race-author.js)
};

export class RacePlay {
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange, busy, bridge }) {
    this.scene = scene; this.cm = cm; this.cameraSystem = cameraSystem;
    this.notice = notice; this.soundOn = soundOn; this.onChange = onChange;
    this.tracks = RACE_TRACKS;
    this.bridge = bridge; // main.js's side of entering and leaving (the NPC systems, the places, the camera, split screen)
    this.busy = busy; // true while something else has the screen (the full map)
    this.state = 'idle';
    this.fx = new RaceFx(scene, this.tracks);
    if (RACE_DEV.author) import('./race-author.js').then((m) => { this.author = m.startAuthor(cm); }); // (dev only)
    this.hud = new RaceHud({ onYes: () => this.answered(true), onNo: () => this.answered(false), onRestart: () => this.restart(), onExit: () => this.exit(), onReset: () => this.reset(), onPick: (w) => this.pick(w), onConfirm: (go) => (go ? this.confirm() : this.exit()), onPause: (k) => this.pauseAct(k), onSetting: (k) => this.toggleSetting(k) });
    this.set = getSettings(); this.rec = null; this.curSplits = []; this.runSplits = []; this.splitUntil = 0; this.finishInfo = {};
    this.paused = false; this.pauseAt = 0;
    this.carIdx = 0; this.timeIdx = 0; this.savedTime = null; this.timeSet = false; this.orbit = 0; this.camHook = null;
    this.cameraSystem = cameraSystem;
    this.saved = null; // free roam as it was when the race began (enter, leave)
    this.frozen = null; // the game's snapshot() from then: what a close mid-race saves, so the race car is never kept as theirs
    this.track = null; // the race on
    // the race itself: gates, the car's last place, which gate is next, the lap, the clock (nothing here is allocated per frame)
    this.g = null; this.next = 0; this.lap = 1; this.t0 = 0; this.tEnd = 0; this.lapStart = 0; this.lapTimes = []; this.hudAt = 0;
    this.px = 0; this.pz = 0; this.hasPrev = false; this.count = 0; this.shownCount = -1;
    this.audio = new RaceAudio(() => this.soundOn());
    this.fxS = 0; this.fxN = 0; this.fxSent = [0, 0]; this.reduced = matchMedia('(prefers-reduced-motion: reduce)'); this.post = false;
    this.hitsAt = 0; this.hitsSeen = 0; this.driftGain = 0; this.airT = 0; this.nearT = 0; this.nearCool = 0;
    // the guide: the arrow's eased angle, how long the car has headed the wrong way / been off the line, the missed gate, the banner
    this.arrow = 0; this.wrongT = 0; this.offT = 0; this.offChk = 0; this.missedT = 0; this.holdY = 0; this.resetAt = 0;
    this.t = 0; // s since the state began
    this.asked = null; // the track the prompt is open for
    this.dismissed = false; // the prompt was answered in this circle: not asked again until the player has left it
  }

  get active() { return this.state !== 'idle'; }

  trackById(id) { return this.tracks.find((t) => t.id === id) || null; }

  // how many laps a track has (?dev&raceLaps overrides every track's)
  lapsOf(track) { return RACE_DEV.laps || track.laps; }

  // the track whose circle holds the point, if any
  spotNear(x, z) {
    for (const t of this.tracks) {
      const dx = x - t.spot.x, dz = z - t.spot.z;
      if (dx * dx + dz * dz <= t.spot.radius * t.spot.radius) return t;
    }
    return null;
  }

  // each frame: the circle by where the player is, and the prompt when they are stopped in it. A squared distance to each
  // spot, nothing allocated. `pad` is player one's gamepad (A = Yes, B = No while the prompt is open)
  update(dt, pad) {
    const cm = this.cm, ent = cm.getActiveEntity(), pos = ent.position;
    if (this.state !== 'idle') { this.fx.hide(); this.inRace(dt, pad); return; }
    this.fx.update(pos.x, pos.z);
    const mode = cm.activeMode, p = cm.entities.person;
    // on foot, in a car or on a bike, on the ground (not on a bus, in the air, down or in the middle of a golf swing)
    const car = cm.entities.car;
    const ok = (mode === 'person' ? !p.onBus && !p.fallen && !p.chute && !p.sitting && !p.golf && !p.swing : mode === 'cyclist' || (mode === 'car' && !car.train && !car.machine && !car.special && !car.rig && !car.towing)) && !this.busy?.();
    const spot = ok ? this.spotNear(pos.x, pos.z) : null;
    if (!spot) {
      this.dismissed = false; this.seen = null;
      if (this.asked) { this.hud.hidePrompt(); this.asked = null; }
      return;
    }
    if (this.asked) {
      if (pad && pad.pressed & (BUTTON.A | BUTTON.B)) this.hud.answer(!!(pad.pressed & BUTTON.A));
      return;
    }
    if (RACE_DEV.debug && spot !== this.seen) log(`[race] in ${spot.id}'s circle at ${Math.round(Math.abs(ent.speed) * 2.237)} mph as ${mode}`);
    this.seen = spot;
    if (this.dismissed || Math.abs(ent.speed) >= SLOW) return;
    this.asked = spot;
    this.hud.showPrompt(spot, this.lapsOf(spot), this.recordLine(spot));
  }

  answered(yes) {
    const track = this.asked;
    this.asked = null;
    this.dismissed = true; // (a Yes too: nothing here starts a race yet)
    if (yes && track) this.enter(track.id);
  }

  // Yes at a circle: fade out, swap to the race environment, fade in on the grid (setup)
  enter(id) {
    const track = this.trackById(id);
    if (!track || this.state !== 'idle') return;
    log(`[race] enter ${id}`);
    this.track = track;
    this.state = 'entering';
    this.t = 0;
    this.hud.fade(true);
    this.onChange?.();
  }

  // Exit: fade out, put free roam back, fade in at the circle
  exit() {
    if (this.state !== 'select' && this.state !== 'grid' && this.state !== 'racing' && this.state !== 'finished') return;
    log(`[race] exit ${this.track?.id}`);
    this.paused = false; this.hud.showPause(false);
    this.hud.hideFinish();
    this.hud.hideSelect(); this.orbitOff();
    this.state = 'leaving';
    this.t = 0;
    this.hud.fade(true);
  }

  // the race's per-frame (everything but the circle and the prompt)
  inRace(dt, pad) {
    this.t += dt;
    if (this.state === 'entering') {
      if (this.t >= FADE + 0.05) { this.setup(); this.state = 'select'; this.t = 0; this.hud.fade(false); this.openSelect(); this.onChange?.(); }
    } else if (this.state === 'leaving') {
      if (this.t >= FADE + 0.05) { this.restore(); this.state = 'ending'; this.t = 0; this.hud.fade(false); }
    } else if (this.state === 'ending') {
      if (this.t >= FADE) { this.state = 'idle'; this.t = 0; this.track = null; this.frozen = null; this.onChange?.(); }
    } else {
      if (this.state === 'select') { if (pad) this.selectPad(pad); return; }
      // paused (design §8.5): the clock, the countdown and the car are held; the pad's A resumes, X restarts, B leaves
      if (this.paused) {
        const p = pad ? pad.pressed : 0;
        if (p & (BUTTON.A | BUTTON.MENU)) this.pause(false); else if (p & BUTTON.X) this.pauseAct('restart'); else if (p & BUTTON.B) this.pauseAct('exit');
        this.readout(false);
        return;
      }
      if ((this.state === 'racing' || this.state === 'grid') && pad && pad.pressed & BUTTON.MENU) { this.pause(true); return; }
      if (this.state === 'grid') this.countdown(dt);
      else if (this.state === 'racing') { this.drive(dt); this.guide(dt, pad); }
      this.speedFx(dt);
      this.hud.showGuide(this.state === 'racing');
      this.readout(false);
      // the finish menu opens a moment after the line (design §8.4); A restarts it, B leaves
      if (this.state === 'finished') {
        if (!this.hud.finishOpen && this.t >= 1.5) this.hud.showFinish(this.track, this.tEnd - this.t0, this.lapTimes, this.finishInfo);
        else if (this.hud.finishOpen && pad && pad.pressed & (BUTTON.A | BUTTON.B)) this.hud.choose(!!(pad.pressed & BUTTON.A));
      }
    }
  }

  // what the prompt and the car select say of the records: the best time (and its car) and the medal times, those won ticked
  recordLine(track) {
    const b = bestOverall(track.id), m = track.medals, f = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
    let out = b ? `BEST ${clock(Math.floor(b.ms / 10))} (${(CARS.find((c) => c.kind === b.car)?.name || b.car).toUpperCase()})` : 'NO TIME YET';
    if (m?.gold) out += `   ${['gold', 'silver', 'bronze'].map((k) => `${k.toUpperCase()} ${f(m[k])}${b && b.ms / 1000 <= m[k] ? ' ✓' : ''}`).join('  ')}`;
    return out;
  }
  // the top right of the race HUD: this car's best, and the medal to win next
  showBest() {
    const tr = this.track, ms = this.rec?.race ?? null, nm = this.lapsOf(tr) === tr.laps ? nextMedal(tr, ms) : null;
    const label = !tr.medals?.gold || this.lapsOf(tr) !== tr.laps ? '' : nm ? `${nm.name.toUpperCase()} ${clock(Math.floor(nm.ms / 10))}` : 'GOLD ✓';
    this.hud.setBest(ms, label, nm ? nm.name : label ? 'gold' : '');
  }
  // a finished race: kept against this car's record (only for the track's own number of laps); what the finish menu says of it
  keepRun(total) {
    const tr = this.track, laps = this.lapTimes;
    let star = 0; laps.forEach((t, i) => { if (t < laps[star]) star = i; });
    if (this.lapsOf(tr) !== tr.laps) return { star, result: 'TEST RUN · NOT KEPT' };
    const kind = CARS[this.carIdx].kind;
    const r = record(tr, kind, { race: total, laps: laps.slice(), splits: this.runSplits });
    this.rec = bestFor(tr.id, kind);
    const result = (r.newBest ? 'NEW BEST' : `BEST ${clock(Math.floor(r.prev / 10))}`) + (r.medal ? `  ·  ${r.medal.toUpperCase()}` : '');
    log(`[race] ${result}`);
    return { star: r.bestLap, result, medal: r.medal };
  }
  toggleSetting(k) { this.set[k] = !this.set[k]; setSetting(k, this.set[k]); this.applySettings(); }
  applySettings() { this.cameraSystem.raceShake = this.set.shake; this.hud.markSettings(this.set); }

  // Pause: Esc, the pad's Menu or the button on the screen. The car is held where it is and the clock, countdown and effects stop; on
  // Resume the time spent paused is taken off the race and the lap, so it counts for nothing
  pause(on) {
    if (on === this.paused) return;
    if (on && this.state !== 'racing' && this.state !== 'grid') return;
    this.paused = on;
    if (on) {
      this.pauseAt = performance.now(); this.cm.raceHold = true;
      this.audio.silence(); this.speedFxOff();
    } else {
      const d = performance.now() - this.pauseAt;
      this.t0 += d; this.lapStart += d; this.hasPrev = false;
      if (this.state === 'racing') this.cm.raceHold = false;
    }
    this.hud.showPause(on);
  }
  pauseAct(k) {
    if (k === 'toggle') this.pause(!this.paused);
    else if (!this.paused) return;
    else if (k === 'resume') this.pause(false);
    else if (k === 'restart') this.restart();
    else if (k === 'exit') this.exit();
  }

  // 3, 2, 1, GO with the car held on the line (controllers.js raceHold); the clock starts at GO
  countdown(dt) {
    this.count -= dt;
    const n = Math.ceil(this.count);
    if (n !== this.shownCount && n > 0) { this.shownCount = n; this.hud.slam(String(n), 'cyan', 0.9, true); this.audio.play(this.audio.beep, 0.7); }
    if (this.count <= 0) {
      this.cm.raceHold = false;
      this.state = 'racing';
      this.t0 = this.lapStart = performance.now();
      this.next = 0; this.lap = 1; this.lapTimes.length = 0; this.curSplits = []; this.runSplits = []; this.hud.setLast(null); this.hasPrev = false;
      { const n = this.cm.entities.car.nos; if (n) n.left = 1; } this.hitsAt = this.hitsSeen = this.cm.raceHits || 0; this.driftGain = 0; this.airT = 0;
      this.arrow = 0; this.wrongT = 0; this.offT = 0; this.missedT = 0; this.holdY = 0;
      this.fx.showGates(0, 1 < this.g.n ? 1 : -1, RACE_DEV.debug);
      this.hud.slam('GO!', 'maize', 1, true); this.audio.play(this.audio.go, 0.8);
      log(`[race] GO: ${this.track.name}, ${this.lapsOf(this.track)} laps, ${this.g.n} gates a lap`);
    }
  }

  // racing: the car's step this frame against the next gate (the segment test: a fast car that is before it one frame and
  // past it the next still counts). The gates are passed in order: crossing a later one counts for nothing. A lap ends at
  // the finish gate, the last of the list; the last lap's ends the race
  // Earning nitrous back (design §9): the bottle is 5 s and never refills, so driving well is how to have more of it. A slice is a
  // share of the bottle: drifting (the slide the tyres make, car.skid) a little each second, a near miss with a wall or post at speed,
  // a jump of 0.4 s or more on landing, and a clean gate. `award` caps it at a full bottle and flashes the bar
  award(frac, label) {
    const nos = this.cm.entities.car.nos;
    if (!nos || nos.left >= 1) return;
    nos.left = Math.min(1, nos.left + frac);
    if (RACE_DEV.debug) log(`[race] nos +${frac.toFixed(2)} ${label} -> ${nos.left.toFixed(2)}`);
    this.hud.nosFlash(label);
  }
  earn(dt) {
    const car = this.cm.entities.car;
    if (!car.nos) return;
    // drifting
    if (car.skid > 0.35 && Math.abs(car.speed) > 10 && !car.airborne) {
      this.driftGain += dt * NOS_DRIFT;
      if (this.driftGain >= 0.04) { this.award(this.driftGain, 'DRIFT'); this.driftGain = 0; }
      else if (car.nos.left < 1) car.nos.left = Math.min(1, car.nos.left + dt * NOS_DRIFT);
    }
    // airtime, paid on the landing
    if (car.airborne) this.airT += dt;
    else { if (this.airT >= 0.4) this.award(NOS_AIR, 'AIR'); this.airT = 0; }
    // a near miss, ten times a second: a wall, post or building close alongside at speed, and nothing hit just now
    this.nearT -= dt; this.nearCool -= dt;
    if (this.nearT > 0) return;
    this.nearT = 0.1;
    const speed = Math.abs(car.speed);
    if (speed < 16 || this.nearCool > 0 || (this.cm.raceHits || 0) !== this.hitsSeen) { this.hitsSeen = this.cm.raceHits || 0; return; }
    const x = car.position.x, z = car.position.z, fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    for (const c of this.cm.nearColliders(x, z, 4)) {
      if (c.maxY < car.position.y + 0.3 || c.minY > car.position.y + 1.5) continue;
      const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ), d = Math.hypot(dx, dz);
      if (d < 1.1 || d > 2.4 || Math.abs((dx * fx + dz * fz) / d) > 0.6) continue; // (close, but alongside: not one dead ahead)
      this.nearCool = 1.2; this.award(NOS_NEAR, 'NEAR MISS'); break;
    }
  }

  // The speed effects (design §10), each frame of a race: from about 40 mph (18 m/s) up to the car's top, the blur, vignette and
  // desaturation of the post pass grow; the nitrous adds the fringe, the streaks and the glow. The tiers without the pass get a CSS
  // vignette (race-hud.js). A player who asks for reduced motion gets none of it
  speedFx(dt) {
    const car = this.cm.entities.car;
    const calm = this.reduced.matches;
    const tS = calm || !this.set.blur || this.state === 'select' ? 0 : Math.max(0, Math.min(1, (Math.abs(car.speed) - 18) / 32));
    const tN = calm ? 0 : car.nos?.on || 0;
    const k = 1 - Math.exp(-dt * 4);
    this.fxS += (tS - this.fxS) * k; this.fxN = tN;
    // (the wind follows the speed even for a player who asks for reduced motion: it is sound, not motion)
    this.audio.frame(this.state === 'select' ? 0 : Math.max(0, Math.min(1, (Math.abs(car.speed) - 18) / 32)), !!car.nos?.wanted);
    const s = this.fxS < 0.005 ? 0 : this.fxS, n = this.fxN < 0.01 ? 0 : this.fxN;
    if (this.post) {
      if (Math.abs(s - this.fxSent[0]) > 0.004 || Math.abs(n - this.fxSent[1]) > 0.01 || (s === 0 && this.fxSent[0] !== 0) || (n === 0 && this.fxSent[1] !== 0)) { this.fxSent[0] = s; this.fxSent[1] = n; this.bridge.fx(s, n); }
      this.fx.updateLines(this.cameraSystem.camera, this.set.lines ? n : 0, dt);
    } else this.hud.setVig(Math.min(1, s + n * 0.4));
  }
  speedFxOff() {
    this.fxS = 0; this.fxN = 0; this.fxSent[0] = this.fxSent[1] = 0;
    this.bridge.fx(0, 0); this.fx.updateLines(this.cameraSystem.camera, 0, 0); this.hud.setVig(0);
  }

  drive(dt) {
    this.earn(dt);
    const car = this.cm.entities.car, x = car.position.x, z = car.position.z, g = this.g, i = this.next;
    if (this.hasPrev) {
      const t = crossesGate(g, i, this.px, this.pz, x, z);
      if (t >= 0) this.passed(i, performance.now() - (1 - t) * dt * 1000);
      else for (let j = i + 1; j < g.n && j <= i + 2; j++) {
        // a later gate crossed first: the lap doesn't count it, the arrow keeps on the one missed (design §13)
        if (crossesGate(g, j, this.px, this.pz, x, z) >= 0) { if (this.missedT <= 0) this.hud.slam('MISSED CHECKPOINT', 'red', 1.6); this.missedT = 3; break; }
      }
    }
    this.px = x; this.pz = z; this.hasPrev = true;
  }

  passed(i, at) {
    const g = this.g, laps = this.lapsOf(this.track);
    if (RACE_DEV.debug) log(`[race] gate ${i + 1}/${g.n} lap ${this.lap}/${laps} at ${((at - this.t0) / 1000).toFixed(2)} s`);
    this.missedT = 0;
    // the split: this lap's time at this gate against the best first lap (or the best later one) for this car
    const lapT = at - this.lapStart;
    this.curSplits[i] = lapT;
    const ref = this.rec && (this.lap === 1 ? this.rec.s1 : this.rec.sN)?.[i];
    if (ref != null) { this.hud.setSplit(lapT - ref); this.splitUntil = performance.now() + 3000; }
    // a clean gate: nothing hit since the last one
    if ((this.cm.raceHits || 0) === this.hitsAt) this.award(NOS_CLEAN, 'CLEAN GATE'); this.hitsAt = this.cm.raceHits || 0;
    if (i < g.n - 1) this.audio.play(this.audio.tick, 0.8);
    if (i < g.n - 1) { this.next = i + 1; this.fx.showGates(this.next, this.next + 1 < g.n ? this.next + 1 : this.lap < laps ? 0 : -1, RACE_DEV.debug); return; }
    // the finish gate: the lap is done
    this.lapTimes.push(at - this.lapStart); this.hud.setLast(at - this.lapStart);
    this.lapStart = at;
    this.runSplits.push(this.curSplits); this.curSplits = [];
    if (this.lap >= laps) {
      this.tEnd = at;
      this.finishInfo = this.keepRun(at - this.t0);
      this.state = 'finished'; this.t = 0;
      this.fx.showGates(-1, -1, RACE_DEV.debug);
      log(`[race] FINISH ${((at - this.t0) / 1000).toFixed(2)} s, laps ${this.lapTimes.map((l) => (l / 1000).toFixed(2)).join(' ')}`);
      this.hud.slam('FINISH', 'maize', 2.6); this.audio.play(this.audio.sting, 0.9);
      return;
    }
    this.lap++; this.next = 0;
    this.fx.showGates(0, g.n > 1 ? 1 : -1, RACE_DEV.debug);
    this.audio.play(this.audio.lap, 0.8);
    this.hud.slam(this.lap >= laps ? 'FINAL LAP' : `LAP ${this.lap}`, this.lap >= laps ? 'red' : 'cyan', 1.5);
  }

  // racing, each frame: the arrow to the next gate, WRONG WAY, the off-screen marker, the reset from the pad (hold Y)
  guide(dt, pad) {
    const car = this.cm.entities.car, g = this.g, i = this.next, px = car.position.x, pz = car.position.z;
    const dx = g.x[i] - px, dz = g.z[i] - pz, m = Math.hypot(dx, dz);
    // the turn from straight ahead to the gate (+ left), eased (kept near the car's own heading when on top of the gate)
    const rel = m < 1 ? this.arrow : wrap(Math.atan2(dx, dz) - car.heading);
    this.arrow = wrap(this.arrow + wrap(rel - this.arrow) * (1 - Math.exp(-14 * dt)));
    const a = Math.abs(rel);
    this.wrongT = a > WRONG ? this.wrongT + dt : 0;
    if (this.missedT > 0) this.missedT -= dt;
    // off the track's line (the gates, from the start): checked four times a second
    this.offChk += dt;
    if (this.offChk >= 0.25) {
      this.offChk = 0;
      this.offT = this.offLine(px, pz) > OFF ? this.offT + 0.25 : 0;
    }
    const banner = this.missedT > 0 ? 'MISSED CHECKPOINT' : this.offT > OFF_FOR ? 'OFF ROUTE · PRESS R' : this.wrongT > WRONG_FOR ? 'WRONG WAY' : '';
    // white to maize to red as the gate gets further off ahead (the wording says it too: colour is never the only signal)
    const k = Math.min(1, a / WRONG), col = k < 0.35 ? '#ffffff' : k < 0.7 ? '#ffcb05' : '#ff4a3d';
    // the bend after this gate: its direction against the next gate's (right when the cross product is positive)
    let turn = 0;
    if (i + 1 < g.n) {
      const cr = g.ix[i] * g.iz[i + 1] - g.iz[i] * g.ix[i + 1], dt2 = g.ix[i] * g.ix[i + 1] + g.iz[i] * g.iz[i + 1];
      if (Math.abs(Math.atan2(cr, dt2)) > 0.5) turn = cr > 0 ? 1 : -1;
    }
    this.hud.setGuide(this.arrow * 57.2958, Math.round(m), col, turn, banner);
    // the marker on the screen's edge when the gate is out of sight
    const cam = this.cameraSystem.camera;
    v3.set(g.x[i], car.position.y + 2, g.z[i]).applyMatrix4(cam.matrixWorldInverse);
    const behind = v3.z >= 0;
    v3.applyMatrix4(cam.projectionMatrix);
    let nx = behind ? -v3.x : v3.x, ny = behind ? -v3.y : v3.y;
    if (!behind && Math.abs(nx) < 0.92 && Math.abs(ny) < 0.85) this.hud.edgeAt(0, 0, false);
    else {
      const s = Math.max(Math.abs(nx) / 0.92, Math.abs(ny) / 0.85) || 1;
      this.hud.edgeAt((nx / s * 0.5 + 0.5) * innerWidth, (0.5 - ny / s * 0.5) * innerHeight, true);
    }
    // hold Y for a reset
    if (pad && pad.down & BUTTON.Y) { this.holdY += dt; if (this.holdY >= HOLD_Y) { this.holdY = -1e9; this.reset(); } } else this.holdY = 0;
  }

  // the distance from a point to the track's line: the start, then each gate (the chords between them)
  offLine(px, pz) {
    const g = this.g, st = this.track.start;
    let ax = st.x, az = st.z, best = Infinity;
    for (let k = 0; k < g.n; k++) {
      const bx = g.x[k], bz = g.z[k], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / l2));
      const d = Math.hypot(ax + ex * t - px, az + ez * t - pz);
      if (d < best) best = d;
      ax = bx; az = bz;
    }
    return best;
  }

  // Reset to the last checkpoint (R / hold Y / the button): the car on the gate it last passed (the start line before the
  // first), facing the way the track goes, at rest, and 2 s on the time. Wherever it is: wedged, on its roof, off the map
  reset() {
    if (this.state !== 'racing') return;
    const now = performance.now();
    if (now - this.resetAt < 600) return;
    this.resetAt = now;
    const g = this.g, car = this.cm.entities.car;
    const k = this.next > 0 ? this.next - 1 : this.lap > 1 ? g.n - 1 : -1;
    const s = this.track.start, x = k < 0 ? s.x : g.x[k], z = k < 0 ? s.z : g.z[k], h = k < 0 ? s.heading : g.heading[k];
    log(`[race] reset to ${k < 0 ? 'the start' : `gate ${k + 1}`}`);
    this.bridge.teleport(x, z, h);
    car.speed = 0; car.vx = car.vz = 0;
    this.t0 -= PENALTY; this.lapStart -= PENALTY; // (2 s on the lap and on the race)
    this.hasPrev = false; this.arrow = 0; this.wrongT = 0; this.offT = 0; this.missedT = 0;
    this.hud.slam('RESET  +2 s', 'red', 1.2);
  }

  // the readout, at most 30 times a second (and only the texts that changed are written: race-hud.js)
  readout(force) {
    const now = performance.now();
    if (!force && now - this.hudAt < 33) return;
    this.hudAt = now;
    const ms = this.state === 'racing' ? (this.paused ? this.pauseAt : now) - this.t0 : this.state === 'finished' ? this.tEnd - this.t0 : 0;
    const car = this.cm.entities.car, finished = this.state === 'finished';
    this.hud.setRace(finished ? this.lapsOf(this.track) : this.lap, this.lapsOf(this.track), ms, Math.round(Math.abs(car.speed) * 2.237),
      finished ? this.g.n : this.next, this.g.n, this.set.kmh);
    if (this.splitUntil && now > this.splitUntil) { this.splitUntil = 0; this.hud.setSplit(null); }
    this.hud.setNos(car.nos ? car.nos.left : 0, !!(car.nos && car.nos.on > 0.5));
  }

  // Restart: the car back on the line at rest with a full bottle, the gates and the clock reset, and 3-2-1 again. The race
  // environment stays as it is: no fade, no NPCs back
  restart() {
    if (this.state !== 'finished' && !this.paused) return;
    this.paused = false; this.hud.showPause(false);
    const car = this.cm.entities.car, s = this.track.start;
    log(`[race] restart ${this.track.id}`);
    this.hud.hideFinish();
    this.bridge.teleport(s.x, s.z, s.heading);
    car.speed = 0;
    if (car.nos) car.nos.left = 1;
    this.cm.raceHold = true;
    this.next = 0; this.lap = 1; this.lapTimes.length = 0; this.curSplits = []; this.runSplits = []; this.hud.setLast(null); this.hasPrev = false; this.tEnd = this.t0;
    this.rec = bestFor(this.track.id, CARS[this.carIdx].kind); this.showBest(); this.hud.setSplit(null);
    this.fx.showGates(-1, -1, RACE_DEV.debug);
    this.state = 'grid'; this.t = 0;
    this.count = 3; this.shownCount = -1;
    this.readout(true);
  }

  // Free roam saved, the NPC systems suspended, the player put in the race car on the start line
  setup() {
    const cm = this.cm, b = this.bridge, track = this.track, car = cm.entities.car;
    b.saveNow(); // (what the game kept last is now as they are: a close from here on keeps it, not the race)
    this.frozen = b.snapshot();
    const places = {}, flags = {};
    for (const [mode, e] of Object.entries(cm.entities)) {
      places[mode] = { x: e.position.x, y: e.position.y, z: e.position.z, heading: e.heading };
      flags[mode] = !!e.leftEmpty;
    }
    this.saved = { mode: cm.activeMode, look: { ...cm.carLook }, places, flags, riding: cm.entities.person.riding ?? null,
      camera: b.cameraId(), split: b.split(), carNos: car.nos ? { ...car.nos } : null };
    b.npcs(true);
    raceNos(true);
    this.post = b.fxPost(); this.cameraSystem.raceFeel = true;
    b.parkedClear(track.hide); // (the parked cars on the line)
    b.split(false);
    document.body.classList.add('racing');
    // (the car they are in, or the one they left: the sports car, race paint, on the line, whatever it was)
    if (cm.activeMode !== 'car') b.selectMode('car');
    b.teleport(track.start.x, track.start.z, track.start.heading);
    car.speed = 0;
    this.hud.setRacing(true);
    // the gates, the car held on the line, and 3-2-1
    this.g = gateFrames(track);
    this.fx.buildGates(this.g, this.g.n - 1);
    // the minimap: the track line (the start, every gate, back to the finish = start line), turned with the car
    const pts = [{ x: track.start.x, z: track.start.z }]; for (let i = 0; i < this.g.n; i++) pts.push({ x: this.g.x[i], z: this.g.z[i] });
    this.dropRadar = b.radar(this.hud.mini, { pts, gx: this.g.x, gz: this.g.z, finish: track.start, next: () => (this.state === 'racing' || this.state === 'grid' ? this.next : -1) });
    this.fx.showGates(-1, -1, RACE_DEV.debug);
    cm.raceHold = true;
    this.savedTime = b.timeId(); this.timeSet = false;
    // (the car and time they chose here last, per track)
    const mem = load('race')?.picks?.[track.id];
    this.carIdx = Math.max(0, CARS.findIndex((c) => c.kind === mem?.car)); this.timeIdx = Math.max(0, TIMES.findIndex((t) => t.id === mem?.time));
    this.restyle();
    this.applyTime();
  }

  // the car on the line is the chosen one, in race paint, where the last one stood
  restyle() {
    const car = this.cm.entities.car;
    this.cm.restyleCar({ kind: CARS[this.carIdx].kind, hex: RACE_PAINT, style: 0, nos: true });
    car.leftEmpty = false; car.speed = 0;
  }
  applyTime() {
    const t = TIMES[this.timeIdx];
    if (t.id === 'current') { if (this.timeSet) { this.bridge.setTime(this.savedTime, 0.6); this.timeSet = false; } return; }
    this.bridge.setTime(t.id, 0.6); this.timeSet = true;
  }

  // car select: three cards (bars from CAR_HANDLING, each against the best of the three) and the times, over the car on the
  // line, which the camera slowly circles
  openSelect() {
    const best = (k) => Math.max(...CARS.map((c) => CAR_HANDLING[c.kind][k]));
    const cars = CARS.map((c) => ({ name: c.name, role: c.role, bars: ['speed', 'grip', 'acceleration'].map((k) => CAR_HANDLING[c.kind][k] / best(k)) }));
    const g = this.g, tr = this.track; let km = 0, px = tr.start.x, pz = tr.start.z;
    for (let i = 0; i < g.n; i++) { km += Math.hypot(g.x[i] - px, g.z[i] - pz); px = g.x[i]; pz = g.z[i]; }
    this.hud.showSelect(tr, this.lapsOf(tr), km / 1000, cars, TIMES.map((t) => t.name), this.recordLine(tr));
    this.hud.markSelect(this.carIdx, this.timeIdx);
    this.orbit = this.cm.entities.car.heading + 2.4;
    this.camHook = this.camHook || ((dt, pos, look) => {
      if (this.state !== 'select') return false;
      const c = this.cm.entities.car.position;
      this.orbit += dt * 0.35;
      pos.set(c.x + Math.sin(this.orbit) * 6.5, c.y + 2.6, c.z + Math.cos(this.orbit) * 6.5);
      look.set(c.x, c.y - 0.9, c.z); // (a little below the car, so it stands above the panel)
      return 4;
    });
    this.cameraSystem.override = this.camHook;
  }
  orbitOff() {
    if (this.camHook && this.cameraSystem.override === this.camHook) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
  }
  // a card or a time chosen: 'car-' 'car+' 'time-' 'time+' (keys) or 'car<i>' 'time<i>' (clicks)
  pick(w) {
    if (this.state !== 'select') return;
    const wrapN = (i, n) => (i + n) % n;
    let car = this.carIdx, time = this.timeIdx;
    if (w === 'car-') car = wrapN(car - 1, CARS.length); else if (w === 'car+') car = wrapN(car + 1, CARS.length);
    else if (w === 'time-') time = wrapN(time - 1, TIMES.length); else if (w === 'time+') time = wrapN(time + 1, TIMES.length);
    else if (w.startsWith('car')) car = +w.slice(3); else if (w.startsWith('time')) time = +w.slice(4);
    if (car !== this.carIdx) { this.carIdx = car; this.restyle(); }
    if (time !== this.timeIdx) { this.timeIdx = time; this.applyTime(); }
    this.hud.markSelect(this.carIdx, this.timeIdx);
  }
  selectPad(pad) {
    const p = pad.pressed;
    if (p & BUTTON.LEFT) this.pick('car-'); else if (p & BUTTON.RIGHT) this.pick('car+');
    else if (p & BUTTON.UP) this.pick('time-'); else if (p & BUTTON.DOWN) this.pick('time+');
    else if (p & BUTTON.A) this.confirm(); else if (p & BUTTON.B) this.exit();
  }
  // Start: the choices kept for this track, the camera back behind the car, the grid
  confirm() {
    if (this.state !== 'select') return;
    const mem = load('race') || {};
    (mem.picks ||= {})[this.track.id] = { car: CARS[this.carIdx].kind, time: TIMES[this.timeIdx].id };
    save('race', mem);
    this.hud.hideSelect(); this.orbitOff();
    this.rec = bestFor(this.track.id, CARS[this.carIdx].kind); this.showBest(); this.applySettings();
    this.bridge.cameraReset('chase');
    this.state = 'grid'; this.t = 0;
    this.count = 3; this.shownCount = -1;
    this.hud.showRace(true);
    this.readout(true);
  }

  // Free roam back as it was: NPCs, their own car (or the one they took), their own place beside the circle
  restore() {
    const cm = this.cm, b = this.bridge, s = this.saved, track = this.track;
    if (!s) return;
    this.saved = null;
    document.body.classList.remove('racing');
    this.hud.hideSelect();
    this.paused = false; this.hud.showPause(false);
    this.hud.setRacing(false);
    this.hud.showRace(false);
    this.hud.hideFinish();
    this.fx.clearGates();
    this.dropRadar?.(); this.dropRadar = null;
    cm.raceHold = false;
    b.npcs(false);
    raceNos(false);
    this.cameraSystem.raceFeel = false; this.speedFxOff(); this.audio.silence();
    b.parkedClear(null);
    this.orbitOff();
    if (this.timeSet) { b.setTime(this.savedTime, 0); this.timeSet = false; }
    // the car they had (a taken one or their own) in place of the race car, wherever it stood
    if (cm.activeMode !== 'car') b.selectMode('car');
    cm.restyleCar(s.look);
    // just outside the circle, facing away from it, on the side they came from (west along Liberty if that's far)
    let dx = s.places[s.mode].x - track.spot.x, dz = s.places[s.mode].z - track.spot.z;
    const d = Math.hypot(dx, dz);
    if (d > 60 || d < 0.5) { dx = -1; dz = 0; } else { dx /= d; dz /= d; }
    const out = { x: track.spot.x + dx * 11, z: track.spot.z + dz * 11, heading: Math.atan2(dx, dz) };
    out.y = groundHeight(out.x, out.z);
    if (s.mode !== 'car') b.restorePlace('car', s.places.car); // (the car stands where they left it)
    b.restorePlace(s.mode, s.mode === 'car' ? out : out);
    for (const [mode, e] of Object.entries(cm.entities)) e.leftEmpty = s.flags[mode];
    cm.entities.person.riding = s.riding;
    b.split(s.split);
    cm.getActiveEntity().speed = 0;
    b.cameraReset(s.camera);
    this.dismissed = true; // (not asked again until they have left and come back)
    this.asked = null;
  }

  // ended at once, with no fade (a reset of the game, or the page going): free roam put back
  quit() {
    if (this.state === 'idle') return;
    if (this.saved) this.restore();
    this.hud.fade(false, true);
    this.state = 'idle';
    this.track = null; this.frozen = null;
    this.onChange?.();
  }

  dispose() { this.quit(); this.hud.dispose(); this.fx.dispose(); }
}
