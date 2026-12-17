import { log } from '../lamp-game.js';

// Game Day's sound in the Big House (game-day.js): the crowd, and the stadium's PA announcer.
//
// The crowd is made in code: a few seconds of murmur (many voices: noise in the voice's band, its level wandering as
// people talk over one another), looped, under a brighter roar that swells when Michigan scores, at a big play, as
// the Hails go up (three shouts, on the cheer bar's beats) and while the visitors have the ball (the noise a home
// crowd makes on defense), and groans when the visitors score. It goes to the audio system's mix, not placed: in the
// stands it's all round. Quieter and muffled from outside the walls.
//
// The announcer is the browser's own speech (speechSynthesis): the welcome, every play as it's run on the field
// (game-day-field.js; those are made up), the real game's scores as they come (game-day-games.js), the half and the
// final. Only while there's sound (the toolbar's sound button).

const RATE = 22050;

function randomSource(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// `seconds` of crowd: noise through a voice-band filter (two one-pole stages), under a wandering level; `bright` the
// roar's edge (more of the upper band)
function crowdBuffer(ctx, seconds, seed, bright) {
  const n = Math.floor(seconds * RATE), buffer = ctx.createBuffer(2, n, RATE), random = randomSource(seed);
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let lo = 0, lo2 = 0, hi = 0, env = 0.6, target = 0.6, peak = 0;
    for (let i = 0; i < n; i++) {
      if (i % 600 === 0) target = 0.45 + random() * 0.55;
      env += (target - env) * 0.0008;
      const x = random() * 2 - 1;
      lo += (x - lo) * (bright ? 0.32 : 0.2);
      lo2 += (lo - lo2) * (bright ? 0.5 : 0.35);
      hi += (lo2 - hi) * 0.02; // what's under ~70 Hz, taken out
      out[i] = (lo2 - hi) * env;
      peak = Math.max(peak, Math.abs(out[i]));
    }
    // the ends faded into one another, so it loops without a click
    const f = Math.floor(RATE * 0.25);
    for (let i = 0; i < f; i++) { const k = i / f; out[n - f + i] = out[n - f + i] * (1 - k) + out[i] * k; }
    for (let i = 0; i < n; i++) out[i] /= peak || 1;
  }
  return buffer;
}

// A dance club's beat for Rick's (game-day.js): four on the floor at 124 a minute, an open hat on the off-beats, a
// bass line under it, eight bars looped
function clubBuffer(ctx) {
  const beat = 60 / 124, n = Math.floor(beat * 32 * RATE), buffer = ctx.createBuffer(1, n, RATE), out = buffer.getChannelData(0);
  const random = randomSource(124), BASS = [55, 55, 65.4, 49];
  for (let b = 0; b < 32; b++) {
    const t0 = Math.floor(b * beat * RATE);
    for (let i = 0; i < 0.35 * RATE && t0 + i < n; i++) { const t = i / RATE; out[t0 + i] += Math.sin(2 * Math.PI * (45 * t + 90 * (1 - Math.exp(-t * 28)) / 28)) * Math.exp(-t * 7) * 0.9; }
    const h0 = Math.floor((b + 0.5) * beat * RATE);
    let hp = 0;
    for (let i = 0; i < 0.09 * RATE && h0 + i < n; i++) { const x = random() * 2 - 1; hp = x - hp * 0.2; out[h0 + i] += (x - hp * 0.6) * Math.exp(-(i / RATE) * 40) * 0.18; }
    const f = BASS[Math.floor(b / 8) % 4];
    for (let i = 0; i < beat * 0.45 * RATE && h0 + i < n; i++) { const t = i / RATE; out[h0 + i] += Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.16 * Math.exp(-t * 5); }
  }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] /= peak || 1;
  return buffer;
}

export class StadiumSound {
  // `volume` the crowd's level (a bar's is quieter than the stands'); `club` Rick's beat under it
  constructor(getAudio, { volume = 1, club = false } = {}) {
    this.getAudio = getAudio;
    this.volume = volume; this.club = club;
    this.ctx = null;
    this.roar = 0;        // how much the roar's up: 0 to 1, eased toward `want`
    this.want = 0;
    this.roarFor = 0;     // s the roar's held up for
    this.groanFor = 0;
    this.hail = [];       // the Hails' shouts to come: times (s, the clock)
    this.speaking = 0;
    this.voice = null;
  }

  // the sound's nodes once there's a context
  start(audio) {
    const ctx = this.ctx = audio.context;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 9000;
    this.out.connect(this.muffle).connect(audio.mix);
    const loop = (buffer, level) => {
      const g = ctx.createGain(); g.gain.value = level; g.connect(this.out);
      const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(g); s.start(); return { g, s };
    };
    this.murmur = loop(crowdBuffer(ctx, 7, 11, false), 0.5);
    this.loud = loop(crowdBuffer(ctx, 5, 29, true), 0);
    // the Hails: the bright crowd through a vowel's band, in short bursts
    const hailFilter = ctx.createBiquadFilter(); hailFilter.type = 'bandpass'; hailFilter.frequency.value = 750; hailFilter.Q.value = 1.4;
    this.hailGain = ctx.createGain(); this.hailGain.gain.value = 0;
    const hs = ctx.createBufferSource(); hs.buffer = this.loud.s.buffer; hs.loop = true; hs.loopStart = 1.3;
    hs.connect(hailFilter).connect(this.hailGain).connect(this.out); hs.start();
    this.hailSource = hs;
    if (this.club) this.beat = loop(clubBuffer(ctx), 0.9);
    log('[game day] the crowd\'s sound is on');
  }

  // Each frame: `where` 'seat' (in the stands), 'near' (outside the walls) or null (gone); `defense` the visitors
  // have the ball
  update(dt, where, defense) {
    const audio = this.getAudio();
    const on = !!(audio?.enabled && audio.context?.state === 'running' && !document.hidden);
    if (on && !this.ctx) this.start(audio);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.roarFor = Math.max(0, this.roarFor - dt); this.groanFor = Math.max(0, this.groanFor - dt);
    this.want = this.roarFor > 0 ? 1 : this.groanFor > 0 ? 0.35 : defense ? 0.4 : 0.12;
    this.roar += (this.want - this.roar) * Math.min(1, dt * (this.want > this.roar ? 3 : 0.8));
    const level = (!on || !where ? 0 : where === 'seat' ? 1.1 : 0.4) * this.volume;
    this.out.gain.setTargetAtTime(level, now, 0.4);
    this.muffle.frequency.setTargetAtTime(where === 'seat' ? 9000 : 900, now, 0.3);
    this.murmur.g.gain.setTargetAtTime(0.55 + this.roar * 0.3, now, 0.1);
    this.loud.g.gain.setTargetAtTime(this.roar * 2.2, now, 0.08);
    // the three shouts of a Hail, each a quick rise and fall
    while (this.hail.length && this.hail[0] <= now + 0.05) {
      const t = Math.max(now, this.hail.shift()), g = this.hailGain.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(2.4, t + 0.08); g.setTargetAtTime(0, t + 0.3, 0.12);
    }
    if (!on || !where) this.quiet();
  }

  // the crowd at a score, a big play, a groan
  cheer(seconds = 5) { this.roarFor = Math.max(this.roarFor, seconds); }
  groan(seconds = 3) { this.groanFor = Math.max(this.groanFor, seconds); }
  // a Hail's three shouts, `gap` s apart, from `delay` s on
  hails(delay, gap) { if (this.ctx) for (let i = 0; i < 3; i++) this.hail.push(this.ctx.currentTime + delay + i * gap); }

  // The announcer: `words`; `urgent` (a score, the half, the final) cuts off what's being said
  say(words, urgent = false) {
    const audio = this.getAudio(), synth = globalThis.speechSynthesis;
    if (!synth || !audio?.enabled || document.hidden || audio.context?.state !== 'running') return;
    if (synth.speaking || synth.pending) { if (!urgent) return; synth.cancel(); }
    const u = new SpeechSynthesisUtterance(words);
    u.voice = this.pickVoice(synth);
    u.lang = 'en-US';
    u.rate = 1; u.pitch = 1; u.volume = 1;
    synth.speak(u);
  }
  // The most human-sounding American voice there is: a natural one the player's installed (macOS's Premium and
  // Enhanced voices, Windows' Natural ones), then Chrome's own Google US English, then Samantha; never the novelty
  // voices (Fred, Zarvox, Bubbles and the rest), which are as robotic as they come
  pickVoice(synth) {
    if (this.voice) return this.voice;
    const all = synth.getVoices();
    if (!all.length) return null; // (Chrome lists them a moment after the page opens: asked again next time)
    const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Fred|Good News|Jester|Junior|Kathy|Organ|Superstar|Ralph|Trinoids|Whisper|Zarvox|Grandma|Grandpa|Rocko|Flo|Sandy|Shelley|Eddy|Reed)\b/i;
    const us = all.filter((v) => /^en[-_]US/i.test(v.lang) && !NOVELTY.test(v.name));
    const rank = (v) => (/Premium|Enhanced|Natural|Neural/i.test(v.name) ? 0 : /Google US English/i.test(v.name) ? 1 : /Samantha/i.test(v.name) ? 2 : 3);
    this.voice = us.sort((a, b) => rank(a) - rank(b))[0] || all.find((v) => /^en/i.test(v.lang)) || null;
    if (this.voice) log(`[game day] the announcer's voice: ${this.voice.name}`);
    return this.voice;
  }
  quiet() { globalThis.speechSynthesis?.cancel(); }

  dispose() {
    this.quiet();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, now, 0.2);
    const parts = [this.murmur.s, this.loud.s, this.hailSource, ...(this.beat ? [this.beat.s] : [])];
    setTimeout(() => { for (const s of parts) { try { s.stop(); } catch { /* stopped */ } s.disconnect(); } this.out.disconnect(); this.muffle.disconnect(); }, 1500);
    this.ctx = null;
  }
}
