// Street Races: the sounds (feat-races/design.md §10), all worked out in code with lamp-game.js's `sound`: no audio files.
// Countdown beeps and a higher GO, a tick at each gate, a chord for a lap and a sting at the finish, a thump as the nitrous opens
// and a wind that rises with speed. Nothing plays unless `on()` says the sound button is on.
import { sound, random } from '../lamp-game.js';

const R = 48000;
const sines = (n, partials) => { // [[start s, hz, decay, gain]]
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / R; let v = 0;
    for (const [at, hz, k, a] of partials) if (t >= at) v += Math.sin(2 * Math.PI * hz * (t - at)) * Math.exp(-(t - at) * k) * a * Math.min(1, (t - at) * 400);
    out[i] = Math.tanh(v);
  }
  return out;
};

export class RaceAudio {
  constructor(on) {
    this.on = on;
    this.beep = sound.tone({ wave: 'square', from: 660, hold: 0.12, release: 0.1, volume: 0.45, name: 'race beep' });
    this.go = sound.tone({ wave: 'square', from: 1320, hold: 0.4, release: 0.25, volume: 0.5, name: 'race go' });
    this.tick = sound.tone({ wave: 'triangle', from: 1900, to: 2500, attack: 0.002, hold: 0.025, release: 0.05, volume: 0.45, name: 'race tick' });
    // a lap: a bright major chord; the finish: it climbs and rings out
    this.lap = sound.samples(sines(R * 0.9, [[0, 523, 5, 0.4], [0.03, 659, 5, 0.35], [0.06, 784, 5, 0.35], [0.06, 1047, 7, 0.2]]), R, 'race lap');
    this.sting = sound.samples(sines(R * 1.9, [[0, 523, 4, 0.4], [0.14, 659, 4, 0.4], [0.28, 784, 4, 0.4], [0.42, 1047, 2.4, 0.45], [0.42, 1319, 2.4, 0.25], [0.42, 523, 2.4, 0.3]]), R, 'race finish');
    // the nitrous: a low thump (a sine falling from 130 to 38 Hz) over a short hiss
    { const n = Math.round(R * 0.5), o = new Float32Array(n); let ph = 0, s = 0x9e3779b9;
      for (let i = 0; i < n; i++) { const t = i / R; ph += (38 + 92 * Math.exp(-t * 14)) / R; s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
        const noise = ((s >>> 0) / 4294967296) * 2 - 1; o[i] = Math.tanh(Math.sin(ph * 2 * Math.PI) * Math.exp(-t * 7) * 1.6 + noise * Math.exp(-t * 12) * 0.35) * 0.9; }
      this.thump = sound.samples(o, R, 'race nos'); }
    // the wind: one second of band-passed noise whose ends are blended, so it loops without a click
    { const n = R, o = new Float32Array(n), raw = new Float32Array(n + 4800); let s = 0x1234567, lo = 0, bp = 0;
      for (let i = 0; i < raw.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const x = ((s >>> 0) / 4294967296) * 2 - 1; lo += (x - lo) * 0.18; bp += (lo - bp) * 0.02; raw[i] = (lo - bp) * 3; }
      for (let i = 0; i < n; i++) { const e = n - 4800; o[i] = i < e ? raw[i] : raw[i] * ((n - i) / 4800) + raw[i - e] * (1 - (n - i) / 4800); }
      this.windBuf = sound.samples(o, R, 'race wind'); }
    this.wind = null; this.nosWas = false;
  }
  play(s, volume = 1, pitch = 1) { if (this.on()) sound.play(s, { volume, pitch }); }
  // each frame of a race: the wind follows speed (0..1, from about 40 mph) and is put away when the sound is off or the car is slow
  frame(speed01, nosWanted) {
    const want = this.on() && speed01 > 0.02;
    if (want && !this.wind) this.wind = sound.play(this.windBuf, { volume: 0, loop: true, pitch: 0.8 });
    if (this.wind) {
      if (!want) { sound.stop(this.wind); this.wind = null; }
      else sound.set(this.wind, { volume: 0.05 + 0.4 * speed01 * speed01, pitch: 0.7 + 0.9 * speed01 + (nosWanted ? 0.15 : 0) });
    }
    if (nosWanted && !this.nosWas) this.play(this.thump, 0.9, 0.95 + random() * 0.1);
    this.nosWas = nosWanted;
  }
  silence() { sound.stop(this.wind); this.wind = null; this.nosWas = false; }
}
