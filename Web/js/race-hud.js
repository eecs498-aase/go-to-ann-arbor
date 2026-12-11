// Street Races: the DOM (feat-races/design.md §8). So far the "Enter race?" prompt (§4.2): the track, its laps and
// Yes / No. Keys (Enter, Esc) are listened for only while it is open; the panel is clickable, so touch works too. The
// text is written when it opens, not per frame. Styling is the plain placeholder in style.css (#race-prompt).
// centiseconds as mm:ss.cc
export const clock = (cs) => { const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100; return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}.${c < 10 ? '0' : ''}${c}`; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class RaceHud {
  constructor({ onYes, onNo, onRestart, onExit }) {
    this.onYes = onYes; this.onNo = onNo; this.onRestart = onRestart; this.onExit = onExit;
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
    // Esc during a race does nothing (the pause menu is step 14): it is kept from the game's own Esc handling
    this.leave = (e) => { if (e.code === 'Escape' && !this.finishOpen) { e.stopImmediatePropagation(); e.preventDefault(); } };
    // the finish menu (design §8.4): the race time biggest, each lap under it, Restart and Exit
    const f = this.finish = el('div'); f.id = 'race-finish';
    this.fTitle = el('div', 'race-title'); this.fTime = el('div', 'race-ftime'); this.fLaps = el('div', 'race-flaps');
    const frow = el('div', 'race-row');
    this.restartBtn = el('button', 'race-yes', 'RESTART  (Enter / R / A)'); this.restartBtn.type = 'button';
    this.exitBtn = el('button', 'race-no', 'EXIT  (Esc / B)'); this.exitBtn.type = 'button';
    frow.append(this.restartBtn, this.exitBtn);
    f.append(this.fTitle, this.fTime, this.fLaps, frow);
    document.body.appendChild(f);
    this.restartBtn.addEventListener('click', () => this.choose(true));
    this.exitBtn.addEventListener('click', () => this.choose(false));
    this.fKeys = (e) => {
      const restart = e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyR', exit = e.code === 'Escape';
      if (!restart && !exit) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (!e.repeat) this.choose(restart);
    };
    this.finishOpen = false;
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

  // the finish menu: the track, the race time, each lap
  showFinish(track, ms, laps) {
    if (this.finishOpen) return;
    this.finishOpen = true;
    this.fTitle.textContent = `FINISH  ·  ${track.name.toUpperCase()}`;
    this.fTime.textContent = clock(Math.floor(ms / 10));
    this.fLaps.replaceChildren(...laps.map((l, i) => el('div', null, `LAP ${i + 1}   ${clock(Math.floor(l / 10))}`)));
    this.finish.classList.add('show');
    window.addEventListener('keydown', this.fKeys, true);
  }

  hideFinish() {
    if (!this.finishOpen) return;
    this.finishOpen = false;
    this.finish.classList.remove('show');
    window.removeEventListener('keydown', this.fKeys, true);
  }

  // Restart (true) or Exit (false), from the keys, a click or the pad: the menu closes and RacePlay is told
  choose(restart) {
    if (!this.finishOpen) return;
    this.hideFinish();
    (restart ? this.onRestart : this.onExit)?.();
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
    this.hideFinish();
    this.setRacing(false);
    this.finish.remove();
    this.root.remove();
    this.black.remove();
    this.prompt.remove();
  }
}
