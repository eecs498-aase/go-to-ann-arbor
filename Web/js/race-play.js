// Street Races (feat-races/design.md): a glowing circle in each of three areas; stepping into one asks to start a timed
// race in an NPC-free copy of the city. RacePlay follows golf-play.js's pattern: made with the scene, the controllers and
// the camera, asked for each frame (`update`), `active` while a race is on, `quit()` to end it. The state is 'idle' until
// a race begins (the steps after this one add the circle, the prompt and the race itself).
import { RACE_TRACKS } from './race-tracks.js';

// Dev only (ignored without ?dev): ?dev&race=<track> starts the game at that race's circle, ?dev&raceLaps=<n> sets every
// track's laps, ?dev&raceDebug draws every gate and logs each crossing
const ASK = new URLSearchParams(location.search);
const DEV = ASK.has('dev');
export const RACE_DEV = {
  track: DEV ? ASK.get('race') : null,
  laps: DEV && Number.isInteger(+ASK.get('raceLaps')) && +ASK.get('raceLaps') > 0 ? +ASK.get('raceLaps') : 0,
  debug: DEV && ASK.has('raceDebug')
};

export class RacePlay {
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange }) {
    this.scene = scene; this.cm = cm; this.cameraSystem = cameraSystem;
    this.notice = notice; this.soundOn = soundOn; this.onChange = onChange;
    this.tracks = RACE_TRACKS;
    this.state = 'idle';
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

  update(dt) {}

  quit() {
    if (this.state === 'idle') return;
    this.state = 'idle';
    this.onChange?.();
  }

  dispose() { this.quit(); }
}
