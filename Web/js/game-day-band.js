import { log } from '../lamp-game.js';
import { making, finish, makeAhead } from './audio-synthesis.js';

// Game Day's marching band (game-day.js), heard as it marches from Revelli Hall to the Big House: a drumline's
// cadence (snares, tenors, the bass drums split across their pitches, cymbals on the downbeats) under brass playing a
// march, eight bars of 2/4 twice over at 132 beats a minute, made in code as Burton Tower's bells are (burton-bells.js),
// played until the band's recording of The Victors (below) is in. One event voice in the audio system's pool
// (audio-system.js emit 'band'), played a pass at a time and followed as the band moves.

const TAU = Math.PI * 2;
const RATE = 22050;
// [ref distance, range] (m) for audio-system.js: a band carries down a street
const BAND_REACH = { band: [45, 650] };
const BEAT = 60 / 132, BEATS = 32, LOOP = BEAT * BEATS;

function randomSource(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const hz = (semis) => 233.08 * 2 ** (semis / 12); // from B-flat 3

// the march: [semitones over B-flat 3, beats], 16 beats, then played again with the last bar changed
const TUNE = [
  [19, 1], [16, 0.5], [19, 0.5], [24, 1.5], [23, 0.5], [21, 1], [17, 0.5], [21, 0.5], [19, 2],
  [16, 0.5], [17, 0.5], [19, 0.5], [21, 0.5], [23, 1], [26, 1], [24, 0.5], [19, 0.5], [16, 0.5], [14, 0.5], [12, 1.5], [null, 0.5]
];
const TUNE_END = [[24, 0.5], [19, 0.5], [24, 1]];
// a chord's root a bar (over B-flat 3): I I IV I I V V I
const ROOTS = [0, 0, 5, 0, 0, 7, 7, 0];

// A brass note: a sawtooth's harmonics, brighter as it's blown harder (the upper ones come in with the attack), a
// little vibrato once it's held
function brass(out, t0, dur, f, level, random) {
  const start = Math.floor(t0 * RATE), n = Math.floor((dur + 0.08) * RATE);
  const phase = random() * TAU, harm = Math.min(10, Math.floor(5000 / f));
  for (let i = 0; i < n && start + i < out.length; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.025) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.08) : 1) * (0.85 + 0.15 * Math.exp(-t * 6));
    const bright = 0.55 + 0.3 * Math.exp(-t * 4);
    const w = TAU * f * (t + (t > 0.25 ? 0.0012 * Math.sin(TAU * 5.5 * t) : 0)) + phase;
    let v = 0;
    for (let k = 1; k <= harm; k++) v += Math.sin(w * k) / k * Math.pow(bright, k - 1);
    out[start + i] += v * env * level;
  }
}
// A drum: a pitch falling from `f0` to `f1`, with a burst of noise (`snap`) through a simple band
function drum(out, t0, f0, f1, decay, snap, level, random) {
  const start = Math.floor(t0 * RATE), n = Math.floor(decay * 5 * RATE);
  let ph = 0, lo = 0, bp = 0;
  for (let i = 0; i < n && start + i < out.length; i++) {
    const t = i / RATE, f = f1 + (f0 - f1) * Math.exp(-t * 30);
    ph += TAU * f / RATE;
    const noise = random() * 2 - 1;
    lo += (noise - lo) * 0.45; bp = noise - lo;
    out[start + i] += (Math.sin(ph) * Math.exp(-t / decay) + bp * snap * Math.exp(-t / (decay * 0.6))) * level;
  }
}
function cymbal(out, t0, level, random) {
  const start = Math.floor(t0 * RATE), n = Math.floor(1.6 * RATE);
  let a = 0, b = 0;
  for (let i = 0; i < n && start + i < out.length; i++) {
    const t = i / RATE, noise = random() * 2 - 1;
    a += (noise - a) * 0.6; b = noise - a; // what's left over the low end: a hiss
    out[start + i] += b * Math.exp(-t / 0.45) * level * (1 - Math.exp(-t * 400));
  }
}

function* bandMaking(ctx) {
  const random = randomSource(1879);
  const buffer = ctx.createBuffer(1, Math.ceil((LOOP + 0.2) * RATE), RATE);
  const out = buffer.getChannelData(0);
  // the drumline: four 16ths a beat, the snares' accents on the backbeat, the basses walking down on the downbeats
  for (let b = 0; b < BEATS; b++) {
    const t = b * BEAT, bar = Math.floor(b / 2) % 8, last = bar === 7;
    for (let s = 0; s < 4; s++) {
      const accent = (b % 2 === 1 && s === 0) || (last && s % 2 === 0);
      if (last || s !== 3 || b % 4 === 1) drum(out, t + s * BEAT / 4 + random() * 0.006, 330, 210, 0.05, 1.3, accent ? 0.5 : 0.17, random);
    }
    if (b % 2 === 0) drum(out, t + random() * 0.006, [95, 82, 70, 60][(b / 2) % 4], 48, 0.22, 0.05, 0.75, random);
    if (b % 2 === 1) drum(out, t + BEAT * 0.75, 290 - (b % 4) * 30, 180, 0.12, 0.25, 0.32, random);
    yield;
  }
  for (const b of [0, 8, 16, 24]) cymbal(out, b * BEAT, 0.28, random);
  yield;
  // the brass: the tune twice, the chords on the off-beats, the low brass on each beat's root
  let at = 0;
  for (const [semi, beats] of [...TUNE, ...TUNE.slice(0, -2), ...TUNE_END]) {
    if (semi != null) { brass(out, at, beats * BEAT * 0.9, hz(semi), 0.16, random); brass(out, at + 0.004, beats * BEAT * 0.9, hz(semi - 12), 0.08, random); }
    at += beats * BEAT;
    yield;
  }
  for (let b = 0; b < BEATS; b++) {
    const root = ROOTS[Math.floor(b / 2) % 8];
    brass(out, b * BEAT, BEAT * 0.8, hz(root - 12), 0.2, random);
    for (const n of [root + 4, root + 7]) brass(out, b * BEAT + BEAT / 2, BEAT * 0.3, hz(n), 0.06, random);
    yield;
  }
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  const scale = peak > 0 ? 0.7 / peak : 0;
  for (let i = 0; i < out.length; i++) out[i] *= scale;
  return buffer;
}
const made = new WeakMap();
const job = (ctx) => { let j = made.get(ctx); if (!j) made.set(ctx, j = making(bandMaking(ctx))); return j; };

// "The Victors" as the University of Michigan Band played it on a Victor record in 1925 (public domain: Web/assets/
// audio/CREDITS.md), loaded once there's sound; the march above plays until it's in, or if it can't be had
const VICTORS_URL = new URL('../assets/audio/the-victors-1925.wav', import.meta.url);
const victors = new WeakMap();
function loadVictors(ctx) {
  if (victors.has(ctx)) return;
  victors.set(ctx, null);
  fetch(VICTORS_URL).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => { victors.set(ctx, buffer); log(`[band] The Victors (1925), ${buffer.duration.toFixed(0)} s`); })
    .catch((e) => log(`[band] no recording of The Victors (${e.message}): the march plays`));
}
// whether the recording's in (the band, still on the march, takes it up then: game-day.js)
function bandRecorded(ctx) { return !!victors.get(ctx); }
// made a little at a time once there's sound, before the band's first heard (game-day.js)
function warmBand(ctx) { makeAhead([job(ctx)]); loadVictors(ctx); }

// The Victors (or the march till it's in), from `offset` s for `duration` s (all of it by default); an event voice
// ({ endTime, dispose }) for the audio system's pool
function playBand(ctx, output, { volume = 1, offset = 0, duration } = {}) {
  const recording = victors.get(ctx);
  const buffer = recording ?? finish(job(ctx));
  const gain = ctx.createGain();
  gain.gain.value = (recording ? 2.2 : 2.6) * volume;
  gain.connect(output);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(gain);
  const start = ctx.currentTime + 0.05, from = recording ? Math.min(offset, buffer.duration - 1) : 0;
  const length = Math.min(buffer.duration - from, duration ?? Infinity);
  source.start(start, from, length);
  // (a part of it fades out over its last second)
  if (length < buffer.duration - from) { gain.gain.setValueAtTime(gain.gain.value, start + length - 1); gain.gain.linearRampToValueAtTime(0, start + length); }
  let disposed = false;
  const event = {
    endTime: start + length,
    dispose(immediate = false) {
      if (disposed) return;
      disposed = true;
      const now = ctx.currentTime, fade = !immediate && ctx.state === 'running' ? 0.4 : 0;
      event.endTime = Math.min(event.endTime, now + fade);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, Math.max(0.01, fade / 4));
      try { source.stop(now + fade); } catch { /* not started */ }
      source.onended = () => { source.disconnect(); gain.disconnect(); };
    }
  };
  source.onended = () => { if (!disposed) { disposed = true; source.disconnect(); gain.disconnect(); } };
  return event;
}

export { BAND_REACH, LOOP as BAND_LOOP, playBand, warmBand, bandRecorded };
