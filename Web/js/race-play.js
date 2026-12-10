// Street Races (feat-races/design.md): a glowing circle in each of three areas; stepping into one asks to start a timed
// race in an NPC-free copy of the city. RacePlay follows golf-play.js's pattern: made with the scene, the controllers and
// the camera, asked for each frame (`update`), `active` while a race is on, `quit()` to end it. The state is 'idle' until
// a race begins (the steps after this one add the circle, the prompt and the race itself).
import { RACE_TRACKS } from './race-tracks.js';
import { RaceFx } from './race-fx.js';
import { RaceHud } from './race-hud.js';
import { groundHeight } from './terrain.js';
import { log, BUTTON } from '../lamp-game.js';

// the race car's paint: electric cyan, not the player's own maize (a race car left saved as theirs would be seen at once)
const RACE_PAINT = 0x19d9ff;
const FADE = 0.5; // s: to black and back, round the swaps

const SLOW = 10 / 2.237; // m/s: under 10 mph a player stopping in a circle is asked; one passing through isn't (design §4.1)

// Dev only (ignored without ?dev): ?dev&race=<track> starts the game at that race's circle, ?dev&raceLaps=<n> sets every
// track's laps, ?dev&raceAs=car|cyclist starts in that vehicle 6.5 m off instead of on foot, ?dev&raceDebug draws every gate and logs each crossing
const ASK = new URLSearchParams(location.search);
const DEV = ASK.has('dev');
export const RACE_DEV = {
  track: DEV ? ASK.get('race') : null,
  laps: DEV && Number.isInteger(+ASK.get('raceLaps')) && +ASK.get('raceLaps') > 0 ? +ASK.get('raceLaps') : 0,
  as: DEV && ['car', 'cyclist'].includes(ASK.get('raceAs')) ? ASK.get('raceAs') : 'person', // ?dev&raceAs=car: start in a car, 40 m off
  debug: DEV && ASK.has('raceDebug')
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
    this.hud = new RaceHud({ onYes: () => this.answered(true), onNo: () => this.answered(false), onLeave: () => this.exit() });
    this.saved = null; // free roam as it was when the race began (enter, leave)
    this.frozen = null; // the game's snapshot() from then: what a close mid-race saves, so the race car is never kept as theirs
    this.track = null; // the race on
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
    this.hud.showPrompt(spot, this.lapsOf(spot));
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
    if (this.state !== 'grid' && this.state !== 'racing' && this.state !== 'finished') return;
    log(`[race] exit ${this.track?.id}`);
    this.state = 'leaving';
    this.t = 0;
    this.hud.fade(true);
  }

  // the race's per-frame (everything but the circle and the prompt)
  inRace(dt, pad) {
    this.t += dt;
    if (this.state === 'entering') {
      if (this.t >= FADE + 0.05) { this.setup(); this.state = 'grid'; this.t = 0; this.hud.fade(false); this.onChange?.(); }
    } else if (this.state === 'leaving') {
      if (this.t >= FADE + 0.05) { this.restore(); this.state = 'ending'; this.t = 0; this.hud.fade(false); }
    } else if (this.state === 'ending') {
      if (this.t >= FADE) { this.state = 'idle'; this.t = 0; this.track = null; this.frozen = null; this.onChange?.(); }
    } else if (pad && pad.pressed & BUTTON.B) this.exit(); // (temporary: the pause menu replaces it, step 14)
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
    b.split(false);
    document.body.classList.add('racing');
    // (the car they are in, or the one they left: the sports car, race paint, on the line, whatever it was)
    if (cm.activeMode !== 'car') b.selectMode('car');
    cm.restyleCar({ kind: 'sports', hex: RACE_PAINT, style: 0, nos: true });
    car.leftEmpty = false;
    b.teleport(track.start.x, track.start.z, track.start.heading);
    car.speed = 0;
    this.hud.setRacing(true);
  }

  // Free roam back as it was: NPCs, their own car (or the one they took), their own place beside the circle
  restore() {
    const cm = this.cm, b = this.bridge, s = this.saved, track = this.track;
    if (!s) return;
    this.saved = null;
    document.body.classList.remove('racing');
    this.hud.setRacing(false);
    b.npcs(false);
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
