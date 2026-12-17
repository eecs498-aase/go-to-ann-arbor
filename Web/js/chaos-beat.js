// js/chaos-beat.js — the chase's own beat (vibe.js). With three wanted stars or more (wanted.js), a beat made on the
// game's Web Audio rides over whatever's playing, in the player's vibe's style: a cumbia's güiro and bass, reggaeton's
// dembow, a boom-bap kick and snare, a slow R&B groove, a throwback's disco, a Detroit techno four-on-the-floor, a
// marching band's drumline in the Michigan car (car-songs.js). Each
// star past three makes it faster and louder; lose the police and it fades back out. It plays through the game's mix,
// so muting the game mutes it.

// each style over sixteen steps: the steps each sound plays on, and the bass as [step, semitones over the root]
const STYLES = {
  cumbia: { bpm: 98, kick: [0, 8], snare: [], clap: [], hat: [], open: [], guiro: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15], bell: [2, 6, 10, 14], bass: [[0, 0], [4, 7], [8, 0], [12, 7]], root: 43 },
  dembow: { bpm: 96, kick: [0, 4, 8, 12], snare: [3, 6, 11, 14], clap: [], hat: [2, 6, 10, 14], open: [], guiro: [], bell: [], bass: [[0, 0], [8, 0], [11, 3]], root: 38 },
  boombap: { bpm: 90, kick: [0, 7, 10], snare: [4, 12], clap: [], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [14], guiro: [], bell: [], bass: [[0, 0], [7, 0], [10, 3]], root: 36 },
  rnb: { bpm: 76, kick: [0, 3, 10], snare: [4, 12], clap: [12], hat: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], open: [], guiro: [], bell: [], bass: [[0, 0], [6, 3], [10, 5]], root: 39 },
  disco: { bpm: 118, kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: [0, 4, 8, 12], open: [2, 6, 10, 14], guiro: [], bell: [], bass: [[0, 0], [2, 12], [4, 0], [6, 12], [8, 5], [10, 17], [12, 7], [14, 19]], root: 40 },
  // a marching band's drumline, for the Michigan car's "The Victors": bass drum on the beat, the snares' cadence with
  // their rolls into each bar, a crash at its top
  march: { bpm: 120, kick: [0, 4, 8, 12], snare: [0, 2, 3, 4, 6, 8, 10, 11, 12, 13, 14, 15], clap: [], hat: [], open: [0], guiro: [], bell: [], bass: [], root: 36 },
  techno: { bpm: 128, kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: [1, 3, 5, 7, 9, 11, 13, 15], open: [2, 6, 10, 14], guiro: [], bell: [], bass: [[2, 0], [6, 0], [10, 0], [14, 3]], root: 33 }
};
const AHEAD = 0.18; // seconds of notes scheduled ahead of the clock
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

class ChaosBeat {
  // `audio()` gives the game's audio system (its context and mix)
  constructor(audio) {
    this.audioOf = audio;
    this.ctx = null; this.out = null; this.noise = null;
    this.step = 0; this.next = 0; this.level = 0; this.style = 'boombap'; this.stars = 0;
  }

  setup(ctx, mix) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(mix);
    const n = ctx.sampleRate, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  // each frame: how many stars, and the vibe's style
  update(dt, stars, style) {
    const a = this.audioOf?.();
    if (!a?.context || !a.mix) return;
    if (this.ctx !== a.context) this.setup(a.context, a.mix);
    const ctx = this.ctx, now = ctx.currentTime;
    const on = a.enabled && stars >= 3 && ctx.state === 'running';
    const want = on ? Math.min(0.9, 0.45 + (stars - 3) * 0.15) : 0;
    if (want !== this.level) {
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setTargetAtTime(want, now, want > this.level ? 0.6 : 1.4);
      if (want > 0 && this.level === 0) { this.step = 0; this.next = now + 0.05; }
      this.level = want;
    }
    this.style = STYLES[style] ? style : 'boombap';
    this.stars = stars;
    // still sounding while it fades: scheduled on until it's quiet
    if (!on && this.out.gain.value < 0.01) return;
    const st = STYLES[this.style];
    const bpm = st.bpm + Math.max(0, stars - 3) * 8;
    const sixteenth = 60 / bpm / 4;
    if (this.next < now) this.next = now + 0.02;
    while (this.next < now + AHEAD) {
      this.play(st, this.step, this.next, sixteenth);
      this.step = (this.step + 1) % 16;
      this.next += sixteenth;
    }
  }

  play(st, s, t, len) {
    if (st.kick.includes(s)) this.kick(t);
    if (st.snare.includes(s)) this.snare(t);
    if (st.clap.includes(s)) this.clap(t);
    if (st.hat.includes(s)) this.hat(t, 0.045, s % 4 === 0 ? 0.32 : 0.2);
    if (st.open.includes(s)) this.hat(t, 0.22, 0.22);
    if (st.guiro.includes(s)) this.guiro(t, len, s % 4 === 0);
    if (st.bell.includes(s)) this.bell(t);
    for (const [at, semi] of st.bass) if (at === s) this.bass(t, midi(st.root + semi), len * 1.8);
  }

  env(t, peak, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(this.out);
    return g;
  }
  noiseThrough(t, filterType, freq, q, peak, decay) {
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    src.connect(f).connect(this.env(t, peak, decay));
    src.start(t, Math.random() * 0.5, decay + 0.05);
  }
  kick(t) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(this.env(t, 0.9, 0.38));
    o.start(t); o.stop(t + 0.4);
  }
  snare(t) {
    this.noiseThrough(t, 'highpass', 1400, 0.7, 0.45, 0.16);
    const o = this.ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = 190;
    o.connect(this.env(t, 0.25, 0.09));
    o.start(t); o.stop(t + 0.12);
  }
  clap(t) { for (let i = 0; i < 3; i++) this.noiseThrough(t + i * 0.011, 'bandpass', 1500, 1.2, 0.35, 0.09 + i * 0.03); }
  hat(t, decay, peak) { this.noiseThrough(t, 'highpass', 7500, 0.8, peak, decay); }
  // the güiro: a scrape of tiny ticks, longer on the beat
  guiro(t, len, long) {
    const n = long ? 7 : 4, span = Math.min(len * (long ? 1.6 : 0.8), 0.16);
    for (let i = 0; i < n; i++) this.noiseThrough(t + (i / n) * span, 'bandpass', 3800, 6, 0.22, 0.02);
  }
  bell(t) {
    for (const f of [540, 800]) {
      const o = this.ctx.createOscillator();
      o.type = 'square'; o.frequency.value = f;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 3;
      o.connect(bp).connect(this.env(t, 0.08, 0.12));
      o.start(t); o.stop(t + 0.15);
    }
  }
  bass(t, freq, len) {
    const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 4;
    o.connect(f).connect(this.env(t, 0.32, Math.max(0.12, len)));
    o.start(t); o.stop(t + len + 0.05);
  }

  dispose() { this.out?.disconnect(); }
}

export { ChaosBeat, STYLES as BEAT_STYLES };
