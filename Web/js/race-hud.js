// Street Races: the DOM (feat-races/design.md §8). So far the "Enter race?" prompt (§4.2): the track, its laps and
// Yes / No. Keys (Enter, Esc) are listened for only while it is open; the panel is clickable, so touch works too. The
// text is written when it opens, not per frame. Styling is the plain placeholder in style.css (#race-prompt).
// centiseconds as mm:ss.cc
export const clock = (cs) => { const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100; return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}.${c < 10 ? '0' : ''}${c}`; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class RaceHud {
  constructor({ onYes, onNo, onLeave }) {
    this.onYes = onYes; this.onNo = onNo; this.onLeave = onLeave;
    this.open = false;
    const p = this.prompt = el('div'); p.id = 'race-prompt';
    this.title = el('div', 'race-title');
    this.ask = el('div', 'race-ask', 'ENTER RACE?');
    const row = el('div', 'race-row');
    this.yes = el('button', 'race-yes', 'YES  (Enter / A)'); this.yes.type = 'button';
    this.no = el('button', 'race-no', 'NO  (Esc / B)'); this.no.type = 'button';
    row.append(this.yes, this.no);
    p.append(this.title, this.ask, row);
    document.body.appendChild(p);
    // the race's own readout (design §8.2; plain text for now, the underground look is step 9): lap, time, speed, checkpoint.
    // Each text is written only when it changes
    const r = this.root = el('div'); r.id = 'race-hud';
    this.lapEl = el('div', 'race-lap'); this.timeEl = el('div', 'race-time'); this.speedEl = el('div', 'race-speed'); this.cpEl = el('div', 'race-cp');
    r.append(this.lapEl, this.timeEl, this.cpEl, this.speedEl);
    document.body.appendChild(r);
    this.shown = { lap: '', time: '', speed: '', cp: '' };
    // the black the screen fades through when a race is entered or left (the swaps happen behind it)
    this.black = el('div'); this.black.id = 'race-fade';
    document.body.appendChild(this.black);
    this.yes.addEventListener('click', () => this.answer(true));
    this.no.addEventListener('click', () => this.answer(false));
    this.leave = (e) => {
      if (e.code !== 'Escape') return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (!e.repeat) this.onLeave?.();
    };
    this.keys = (e) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Escape') return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (!e.repeat) this.answer(e.code !== 'Escape');
    };
  }

  showPrompt(track, laps) {
    if (this.open) return;
    this.open = true;
    this.title.textContent = `${track.name.toUpperCase()}  ·  ${laps} ${laps === 1 ? 'LAP' : 'LAPS'}`;
    this.prompt.classList.add('show');
    window.addEventListener('keydown', this.keys, true);
  }

  hidePrompt() {
    if (!this.open) return;
    this.open = false;
    this.prompt.classList.remove('show');
    window.removeEventListener('keydown', this.keys, true);
  }

  // a Yes or No from the keys, a click, or the pad: closes the prompt and tells RacePlay
  answer(yes) {
    if (!this.open) return;
    this.hidePrompt();
    (yes ? this.onYes : this.onNo)?.();
  }

  // the readout on or off
  showRace(on) { this.root.classList.toggle('show', on); if (!on) this.shown.lap = this.shown.time = this.shown.speed = this.shown.cp = ''; }

  // lap / laps, ms on the clock, mph and checkpoint / checkpoints; each text written only if it changed
  setRace(lap, laps, ms, mph, cp, cps) {
    const s = this.shown, lapT = `LAP ${lap}/${laps}`;
    if (lapT !== s.lap) this.lapEl.textContent = s.lap = lapT;
    const cs = Math.floor(ms / 10), timeT = clock(cs);
    if (timeT !== s.time) this.timeEl.textContent = s.time = timeT;
    const spT = `${mph} MPH`;
    if (spT !== s.speed) this.speedEl.textContent = s.speed = spT;
    const cpT = `CHECKPOINT ${cp}/${cps}`;
    if (cpT !== s.cp) this.cpEl.textContent = s.cp = cpT;
  }

  // to black (on = true) or back; `now` skips the fade
  fade(on, now = false) {
    this.black.classList.toggle('now', now);
    this.black.classList.toggle('on', on);
  }

  // the key that leaves a race, for now (the pause menu takes over, step 14): Esc, only while racing
  setRacing(on) {
    window.removeEventListener('keydown', this.leave, true);
    if (on) window.addEventListener('keydown', this.leave, true);
  }

  dispose() {
    this.hidePrompt();
    this.setRacing(false);
    this.root.remove();
    this.black.remove();
    this.prompt.remove();
  }
}
