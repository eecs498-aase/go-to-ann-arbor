// js/vibe.js — your vibe, your pick. Ann Arbor can be a long way from home, and music might be what brings it back:
// J (or the music button in the top bar) opens a picker of genres, each a live stream of real songs (radio.js
// STATIONS with a `vibe`), or a box to say what you want ("something that feels like Sunday at my tía's house").
// Served by vibe-server.py, the box asks Claude (Claude Haiku 5.5) to choose; from any other server it matches
// keywords. The pick is saved (save('vibe')): your car and your earbuds are tuned to it next time too.
//
// Chaos: as wanted stars climb (wanted.js) the music gets louder, and from three stars a beat in the vibe's style rides
// on top, faster with each star (chaos-beat.js). The Witch of the Diag suggests a vibe from your Future card
// (suggestFor, witch.js).

import { log, save, load } from '../lamp-game.js';
import { isTypingInField } from './city-config.js';
import { STATIONS } from './radio.js';
import { ChaosBeat, BEAT_STYLES } from './chaos-beat.js';

// each vibe: its stations (`call`s in radio.js; the first unless the words ask for another), the chase beat's style,
// and the words that point to it
const VIBES = [
  { id: 'mexican', name: 'Regional Mexican', about: 'Banda, norteño, corridos', icon: '🤠', beat: 'cumbia', calls: ['La Mejor'],
    words: ['mexican', 'mexicano', 'mexico', 'méxico', 'banda', 'norteño', 'norteno', 'corrido', 'ranchera', 'mariachi', 'grupera', 'sierreño', 'tejano', 'abuela', 'abuelita', 'rancho', 'peso pluma', 'vicente', 'jenni rivera', 'los tigres', 'fuerza regida', 'grupo frontera'] },
  { id: 'cumbia', name: 'Cumbia', about: 'Güiro, bass, baile', icon: '💃', beat: 'cumbia', calls: ['Cumbia Total'],
    words: ['cumbia', 'tía', 'tia', 'sunday', 'domingo', 'familia', 'selena', 'sonidero', 'baile', 'bailar', 'dance', 'fiesta', 'quince', 'quinceañera', 'party', 'wedding', 'boda'] },
  { id: 'latin', name: 'Latin / Spanish', about: 'Reggaeton, pop, bachata', icon: '🌴', beat: 'dembow', calls: ['El Zol'],
    words: ['spanish', 'español', 'espanol', 'latin', 'latino', 'latina', 'reggaeton', 'perreo', 'bad bunny', 'karol', 'bachata', 'salsa', 'shakira', 'dembow', 'puerto rico', 'j balvin', 'daddy yankee'] },
  { id: 'hiphop', name: 'Hip Hop & Rap', about: 'Boom-bap to G-funk', icon: '🎤', beat: 'boombap', calls: ['West Coast'],
    words: ['hip hop', 'hip-hop', 'hiphop', 'rap', 'trap', 'boom bap', 'g-funk', 'dre', 'snoop', 'kendrick', 'tupac', '2pac', 'biggie', 'bars', 'drill'] },
  { id: 'rnb', name: 'R&B', about: 'Slow and smooth', icon: '🌙', beat: 'rnb', calls: ['Classic R&B'],
    words: ['r&b', 'rnb', 'r and b', 'soul', 'slow', 'smooth', 'sza', 'usher', 'love', 'miss', 'missing', 'heart', 'sad', 'late night', 'alicia', 'mary j', 'aaliyah'] },
  { id: 'throwbacks', name: 'Throwbacks', about: '80s, 90s, 2000s', icon: '📼', beat: 'disco', calls: ['Heart 80s', 'Heart 90s'],
    words: ['80s', '90s', '2000s', 'eighties', 'nineties', 'madonna', 'destiny', 'beyonce', 'britney', 'throwback', 'retro', 'oldies', 'prince', 'whitney', 'backstreet', 'nsync', 'spice girls', 'tlc', 'cyndi'],
    second: ['90s', '2000s', 'nineties', 'destiny', 'beyonce', 'britney', 'backstreet', 'nsync', 'spice girls', 'tlc'] },
  { id: 'detroit', name: 'Detroit', about: 'Eminem, Motown, techno', icon: '🚗', beat: 'techno', calls: ['Exclusively Eminem', 'Radio Motown'],
    words: ['detroit', 'eminem', 'slim shady', 'shady', '8 mile', 'marshall mathers', 'd12', 'motown', 'supremes', 'temptations', 'stevie', 'aretha', 'marvin', 'smokey', 'techno', 'big sean', 'motor city', 'lose yourself'],
    second: ['motown', 'supremes', 'temptations', 'stevie', 'aretha', 'marvin', 'smokey', 'soul'] }
];
const VIBE_BY_ID = new Map(VIBES.map((v) => [v.id, v]));
const LINES = {
  mexican: ['Banda it is. Say hi to your tía.', 'Corridos on. Tell your abuela you’re eating well.', 'Norteño for the long drive home.'],
  cumbia: ['Cumbia it is. Say hi to your tía.', 'Güiro on. Somebody start the line.', 'Cumbia: Ann Arbor’s about to dance.'],
  latin: ['Reggaeton it is. Windows down.', 'Latin hits on. Dale.', 'Something to perrear to down State St.'],
  hiphop: ['Hip hop it is. Nod along.', 'Bars on. Drive like you’re in the video.', 'Boom-bap for the Diag.'],
  rnb: ['R&B it is. Text them back.', 'Slow and smooth. Somebody’s missing you too.', 'R&B for a late night on Main St.'],
  throwbacks: ['Throwbacks it is. Madonna would approve.', 'Rewinding the tape.', 'Throwbacks on. Hairspray not included.'],
  detroit: ['Detroit it is. Mom’s spaghetti.', 'Motor City on. You only get one shot.', 'Detroit: forty minutes east and all heart.']
};
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// the witch's pick from a reading's Future card (a TAROT card from tarot-deck.js)
function suggestFor(card) {
  if (!card) return null;
  const by = {
    M6: ['rnb', 'The Lovers: something slow, for two.'],
    M19: ['latin', 'The Sun: windows down, something bright.'],
    M13: ['detroit', 'Death: something that bangs. Detroit.'],
    M16: ['detroit', 'The Tower: something loud enough to knock it down. Detroit.'],
    M17: ['throwbacks', 'The Star: something you knew every word to.'],
    M18: ['throwbacks', 'The Moon: something from a dream you had in 1999.'],
    M22: ['detroit', 'The Wolverine: Michigan to the bone. Detroit.']
  }[card.id];
  const [id, why] = by || (card.major ? ['cumbia', `${card.name}: the whole town should dance. Cumbia.`]
    : { Cups: ['rnb', 'Cups: something that makes you miss someone.'], Wands: ['hiphop', 'Wands: fire. Something with bars.'],
      Swords: ['detroit', 'Swords: sharp words. Something Slim Shady sharp.'],
      Pentacles: ['mexican', 'Pentacles: earth and home. Something that sounds like your abuela’s kitchen.'] }[card.suit] || []);
  return id ? { id, name: VIBE_BY_ID.get(id).name, why } : null;
}

// with no AI: the vibe whose words the text says most, and which of its stations
function matchWords(text) {
  const t = ` ${text.toLowerCase()} `;
  let best = null, bestN = 0;
  for (const v of VIBES) {
    const n = v.words.filter((w) => t.includes(w)).length;
    if (n > bestN) { best = v; bestN = n; }
  }
  if (!best) return null;
  const second = best.second?.some((w) => t.includes(w));
  const call = best.calls[second ? 1 : 0];
  const line = /\bt[ií]a\b/.test(t) ? `${best.name} it is. Say hi to your tía.`
    : call === 'Radio Motown' ? 'Motown it is. Detroit’s own, since 1959.'
      : call === 'Heart 90s' ? 'The 90s it is. Destiny’s Child is waiting.' : pick(LINES[best.id]);
  return { vibe: best.id, call, line };
}

class Vibe {
  // `radio` the CarRadio; `notice(text, secs)`; `wantedStars()`; `audio()` the audio system
  constructor({ radio, notice, wantedStars, audio }) {
    this.radio = radio; this.notice = notice;
    this.wantedStars = wantedStars || (() => 0);
    this.beat = new ChaosBeat(audio);
    this.state = { id: null, call: null, text: '', ...(load('vibe') || {}) };
    this.suggestion = null;
    this.asking = false;
    this.buildDom();
    // your vibe from last time, back on in the car and the earbuds
    if (this.state.call) { const i = this.stationOf(this.state.call); if (i >= 0) this.radio.setVibe(i); }
    this.onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape' && this.open) { e.preventDefault(); e.stopImmediatePropagation(); this.toggle(false); return; }
      if (e.code === 'KeyJ' && !isTypingInField(e)) { e.preventDefault(); e.stopImmediatePropagation(); this.toggle(); }
    };
    window.addEventListener('keydown', this.onKey, true);
  }

  stationOf(call) { return STATIONS.findIndex((s) => s.call === call); }
  get vibe() { return VIBE_BY_ID.get(this.state.id) || null; }

  buildDom() {
    document.querySelectorAll('.vibe-panel, #btn-vibe').forEach((el) => el.remove());
    // the music button, beside the sound button in the top bar
    const sound = document.getElementById('btn-sound');
    if (sound) {
      const b = this.button = document.createElement('button');
      b.id = 'btn-vibe'; b.type = 'button'; b.className = 'tool-btn icon-only';
      b.title = 'Your vibe [J]'; b.setAttribute('aria-label', 'Your vibe');
      b.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
      b.addEventListener('click', () => this.toggle());
      sound.before(b);
    }
    const p = this.panel = document.createElement('div');
    p.className = 'vibe-panel';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Your vibe');
    p.hidden = true;
    p.innerHTML = `
      <header><h2>♫ Your vibe</h2><button type="button" class="vibe-x" data-act="close" aria-label="Close">×</button></header>
      <form class="vibe-ask">
        <label for="vibe-text">Describe your vibe</label>
        <div class="vibe-row">
          <input id="vibe-text" type="text" maxlength="200" autocomplete="off" placeholder="something that feels like Sunday at my tía’s house">
          <button type="submit">Play it</button>
        </div>
      </form>
      <p class="vibe-reply" aria-live="polite"></p>
      <div class="vibe-witch" hidden></div>
      <div class="vibe-grid"></div>
      <p class="vibe-foot">Your pick plays in your car and your earbuds, and it’s here next time. Get wanted and the music gets loud.</p>`;
    document.body.appendChild(p);
    this.replyEl = p.querySelector('.vibe-reply');
    this.witchEl = p.querySelector('.vibe-witch');
    this.input = p.querySelector('#vibe-text');
    this.input.value = this.state.text || '';
    const grid = p.querySelector('.vibe-grid');
    for (const v of VIBES) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vibe-chip'; b.dataset.vibe = v.id;
      b.innerHTML = `<span class="vibe-icon" aria-hidden="true">${v.icon}</span><span class="vibe-name"></span><span class="vibe-about"></span>`;
      b.querySelector('.vibe-name').textContent = v.name;
      b.querySelector('.vibe-about').textContent = v.about;
      grid.append(b);
    }
    const home = document.createElement('button');
    home.type = 'button'; home.className = 'vibe-chip home'; home.dataset.vibe = '';
    home.innerHTML = '<span class="vibe-icon" aria-hidden="true">〽️</span><span class="vibe-name">Ann Arbor radio</span><span class="vibe-about">WCBN, WEMU and the rest</span>';
    grid.append(home);
    p.addEventListener('click', (e) => {
      const chip = e.target.closest('.vibe-chip');
      if (chip) { this.choose(chip.dataset.vibe || null); return; }
      if (e.target.closest('[data-act="close"]')) this.toggle(false);
      if (e.target.closest('[data-act="witch"]') && this.suggestion) this.choose(this.suggestion.id, this.suggestion.why);
    });
    p.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); this.ask(this.input.value); });
    this.draw();
  }

  toggle(on = !this.open) {
    this.open = on;
    this.panel.hidden = !on;
    this.button?.classList.toggle('is-open', on);
    if (on) { this.draw(); setTimeout(() => this.input.focus({ preventScroll: true }), 30); }
    else this.input.blur();
  }

  draw() {
    this.panel.querySelectorAll('.vibe-chip').forEach((b) => b.classList.toggle('active', (b.dataset.vibe || null) === this.state.id));
    if (this.suggestion) {
      this.witchEl.hidden = false;
      this.witchEl.innerHTML = '<span class="vibe-witch-who">☾ The witch suggests</span> <span class="vibe-witch-why"></span> <button type="button" data-act="witch">Take it</button>';
      this.witchEl.querySelector('.vibe-witch-why').textContent = `${this.suggestion.why} (${this.suggestion.name})`;
    } else this.witchEl.hidden = true;
  }

  // a genre picked (null: back to Ann Arbor's own stations)
  choose(id, line = null, call = null, beat = null) {
    const v = VIBE_BY_ID.get(id);
    if (!v) {
      this.state = { id: null, call: null, text: this.state.text };
      this.radio.setVibe(0);
      this.say('Ann Arbor radio. WCBN, 88.3.');
    } else {
      const c = call && v.calls.includes(call) ? call : v.calls[0];
      this.state = { id: v.id, call: c, beat: BEAT_STYLES[beat] ? beat : null, text: this.state.text };
      const i = this.stationOf(c);
      if (i >= 0) this.radio.setVibe(i);
      this.say(line || pick(LINES[v.id]));
      if (this.suggestion?.id === v.id) this.suggestion = null;
    }
    save('vibe', this.state);
    log(`[vibe] ${this.state.id || 'Ann Arbor radio'}${this.state.call ? ` (${this.state.call})` : ''}`);
    this.draw();
  }

  say(text) {
    this.replyEl.textContent = text;
    if (!this.open) this.notice(text, 3);
  }

  // the text box: Claude by way of vibe-server.py, or the words it says
  async ask(text) {
    text = (text || '').trim().slice(0, 200);
    if (!text || this.asking) return;
    this.state.text = text;
    this.asking = true;
    this.replyEl.textContent = 'Listening…';
    let got = null;
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch('api/vibe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: ctl.signal });
      clearTimeout(timer);
      if (r.ok) {
        const j = await r.json();
        const v = VIBE_BY_ID.get(j.vibe);
        if (v) got = { vibe: v.id, beat: j.beat, call: j.pick === 'second' ? v.calls[1] : v.calls[0], line: typeof j.line === 'string' && j.line.trim() ? j.line.trim().slice(0, 140) : pick(LINES[v.id]) };
      }
    } catch { /* no vibe server here: the words decide */ }
    if (got) log(`[vibe] Claude picked ${got.vibe} for “${text}”`);
    else got = matchWords(text);
    this.asking = false;
    if (!got) { this.replyEl.textContent = 'Hmm, couldn’t place that one. Pick one below, or say a genre or an artist.'; return; }
    this.choose(got.vibe, got.line, got.call, got.beat);
  }

  // the Witch of the Diag's pick for you, from your reading's Future card
  suggest(card) {
    this.suggestion = suggestFor(card);
    this.draw();
    return this.suggestion;
  }
  takeSuggestion() { if (this.suggestion) this.choose(this.suggestion.id, this.suggestion.why); }

  // each frame: the chase turns it up
  update(dt) {
    const stars = this.wantedStars();
    this.radio.setBoost?.(Math.min(1, stars / 5));
    // (in a car with a song of its own, its beat: the Michigan car's drumline)
    this.beat.update(dt, stars, this.radio.song?.beat || this.state.beat || this.vibe?.beat || 'boombap');
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey, true);
    this.beat.dispose();
    this.panel.remove();
    this.button?.remove();
  }
}

export { Vibe, VIBES, suggestFor, matchWords };
