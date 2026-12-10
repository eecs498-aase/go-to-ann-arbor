// Street Races (feat-races/design.md): a glowing circle in each of three areas; stepping into one asks to start a timed
// race in an NPC-free copy of the city. RacePlay follows golf-play.js's pattern: made with the scene, the controllers and
// the camera, asked for each frame (`update`), `active` while a race is on, `quit()` to end it. The state is 'idle' until
// a race begins (the steps after this one add the circle, the prompt and the race itself).
import { RACE_TRACKS } from './race-tracks.js';
import { RaceFx } from './race-fx.js';
import { RaceHud } from './race-hud.js';
import { log, BUTTON } from '../lamp-game.js';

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
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange, busy }) {
    this.scene = scene; this.cm = cm; this.cameraSystem = cameraSystem;
    this.notice = notice; this.soundOn = soundOn; this.onChange = onChange;
    this.tracks = RACE_TRACKS;
    this.busy = busy; // true while something else has the screen (the full map)
    this.state = 'idle';
    this.fx = new RaceFx(scene, this.tracks);
    this.hud = new RaceHud({ onYes: () => this.answered(true), onNo: () => this.answered(false) });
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
    this.fx.update(pos.x, pos.z);
    if (this.state !== 'idle') return;
    const mode = cm.activeMode, p = cm.entities.person;
    // on foot, in a car or on a bike, on the ground (not on a bus, in the air, down or in the middle of a golf swing)
    const ok = (mode === 'person' ? !p.onBus && !p.fallen && !p.chute && !p.sitting && !p.golf : mode === 'car' || mode === 'cyclist') && !this.busy?.();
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

  // Yes at a circle (the race itself is the next steps')
  enter(id) { log(`[race] enter ${id}`); }

  quit() {
    if (this.state === 'idle') return;
    this.state = 'idle';
    this.onChange?.();
  }

  dispose() { this.quit(); this.hud.dispose(); this.fx.dispose(); }
}
