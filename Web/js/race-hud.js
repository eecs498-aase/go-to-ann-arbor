// Street Races: the DOM (feat-races/design.md §8). So far the "Enter race?" prompt (§4.2): the track, its laps and
// Yes / No. Keys (Enter, Esc) are listened for only while it is open; the panel is clickable, so touch works too. The
// text is written when it opens, not per frame. Styling is the plain placeholder in style.css (#race-prompt).
// centiseconds as mm:ss.cc
export const clock = (cs) => { const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100; return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}.${c < 10 ? '0' : ''}${c}`; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class RaceHud {
  constructor({ onYes, onNo, onRestart, onExit, onReset, onPick, onConfirm }) {
    this.onPick = onPick; this.onConfirm = onConfirm;
    this.onYes = onYes; this.onNo = onNo; this.onRestart = onRestart; this.onExit = onExit; this.onReset = onReset;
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
    // the guide arrow (design §7.2): one SVG chevron turned to the next gate, the metres under it, a small turn marker for the
    // gate after, and a banner (WRONG WAY, MISSED CHECKPOINT, OFF ROUTE) under that. All pure DOM; each value written only on change
    const gd = this.guide = el('div', 'race-guide');
    gd.innerHTML = '<div class="race-turn"></div><svg class="race-chev" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><path d="M6 46 L32 12 L58 46 L45 46 L32 29 L19 46 Z" fill="currentColor" stroke="#000" stroke-opacity=".5" stroke-width="2" stroke-linejoin="round"/></svg>';
    this.chev = gd.querySelector('.race-chev'); this.turnEl = gd.querySelector('.race-turn');
    this.distEl = el('div', 'race-dist'); this.bannerEl = el('div', 'race-banner');
    gd.append(this.distEl, this.bannerEl);
    // where the next gate is when it is off the screen: a marker on the screen's edge
    this.edge = el('div'); this.edge.id = 'race-edge';
    document.body.appendChild(this.edge);
    // Reset to the last checkpoint (R / hold Y) as a button too, for touch
    this.resetBtn = el('button', 'race-reset', 'RESET  (R)'); this.resetBtn.type = 'button';
    this.resetBtn.addEventListener('click', () => this.onReset?.());
    r.append(this.lapEl, this.timeEl, this.cpEl, gd, this.speedEl, this.resetBtn);
    document.body.appendChild(r);
    this.shown = { lap: '', time: '', speed: '', cp: '', deg: 999, dist: '', col: '', turn: '', banner: '', guide: false, ex: -999, ey: -999, edge: false };
    // the black the screen fades through when a race is entered or left (the swaps happen behind it)
    this.black = el('div'); this.black.id = 'race-fade';
    document.body.appendChild(this.black);
    this.yes.addEventListener('click', () => this.answer(true));
    this.no.addEventListener('click', () => this.answer(false));
    // Esc during a race does nothing (the pause menu is step 14): it is kept from the game's own Esc handling
    this.leave = (e) => {
      if (this.finishOpen || this.selectOpen) return; // (those menus take their own keys)
      if (e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); }
      else if (e.code === 'KeyR') { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) this.onReset?.(); } // (not the radio)
    };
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
    // car select (design §4.2): the track, three car cards with their bars, the time of day, Start and Back
    const sl = this.select = el('div'); sl.id = 'race-select';
    this.sTitle = el('div', 'race-title'); this.sInfo = el('div', 'race-sinfo');
    this.cardRow = el('div', 'race-cards'); this.timeRow = el('div', 'race-times');
    const srow = el('div', 'race-row');
    this.startBtn = el('button', 'race-yes', 'START  (Enter / A)'); this.startBtn.type = 'button';
    this.backBtn = el('button', 'race-no', 'BACK  (Esc / B)'); this.backBtn.type = 'button';
    srow.append(this.startBtn, this.backBtn);
    this.sHint = el('div', 'race-shint', '◀ ▶  car      ▲ ▼  time of day');
    sl.append(this.sTitle, this.sInfo, this.cardRow, this.timeRow, this.sHint, srow);
    document.body.appendChild(sl);
    this.startBtn.addEventListener('click', () => this.onConfirm?.(true));
    this.backBtn.addEventListener('click', () => this.onConfirm?.(false));
    this.selectOpen = false; this.cards = []; this.timeBtns = [];
    this.sKeys = (e) => {
      const c = e.code;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Enter', 'NumpadEnter', 'Escape'].includes(c)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.repeat) return;
      if (c === 'Enter' || c === 'NumpadEnter') this.onConfirm?.(true);
      else if (c === 'Escape') this.onConfirm?.(false);
      else this.onPick?.(c === 'ArrowLeft' || c === 'KeyA' ? 'car-' : c === 'ArrowRight' || c === 'KeyD' ? 'car+' : c === 'ArrowUp' || c === 'KeyW' ? 'time-' : 'time+');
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

  // car select: `cars` [{ name, role, bars: [speed, grip, accel] 0..1 }], `times` [name]; the chosen ones marked
  showSelect(track, laps, km, cars, times) {
    if (this.selectOpen) return;
    this.selectOpen = true;
    this.sTitle.textContent = `${track.name.toUpperCase()}  ·  ${laps} ${laps === 1 ? 'LAP' : 'LAPS'}`;
    this.sInfo.textContent = `${km.toFixed(1)} KM A LAP`;
    this.cards = cars.map((c, i) => {
      const b = el('button', 'race-card'); b.type = 'button';
      b.append(el('div', 'race-cname', c.name.toUpperCase()), el('div', 'race-crole', c.role));
      ['SPEED', 'GRIP', 'ACCEL'].forEach((n, k) => { const r = el('div', 'race-bar'); const f = el('i'); f.style.width = `${Math.round(c.bars[k] * 100)}%`; r.append(el('span', null, n), f); b.append(r); });
      b.addEventListener('click', () => this.onPick?.(`car${i}`));
      return b;
    });
    this.cardRow.replaceChildren(...this.cards);
    this.timeBtns = times.map((t, i) => { const b = el('button', 'race-time-btn', t.toUpperCase()); b.type = 'button'; b.addEventListener('click', () => this.onPick?.(`time${i}`)); return b; });
    this.timeRow.replaceChildren(...this.timeBtns);
    this.select.classList.add('show');
    window.addEventListener('keydown', this.sKeys, true);
  }
  markSelect(car, time) {
    this.cards.forEach((c, i) => c.classList.toggle('sel', i === car));
    this.timeBtns.forEach((b, i) => b.classList.toggle('sel', i === time));
  }
  hideSelect() {
    if (!this.selectOpen) return;
    this.selectOpen = false;
    this.select.classList.remove('show');
    window.removeEventListener('keydown', this.sKeys, true);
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
  showRace(on) {
    this.root.classList.toggle('show', on);
    if (!on) { const s = this.shown; s.lap = s.time = s.speed = s.cp = s.dist = s.col = s.turn = s.banner = ''; s.deg = 999; this.showGuide(false); }
  }

  // the guide arrow: on while racing. `deg` is the turn from straight ahead to the next gate (+ left), `m` the metres to it,
  // `col` a CSS colour, `turn` -1 / 0 / 1 for the bend after (left, none, right) and `banner` the banner text ('' for none)
  showGuide(on) {
    const s = this.shown;
    if (on === s.guide) return;
    s.guide = on; this.guide.classList.toggle('show', on);
    if (!on) this.edgeAt(0, 0, false);
  }
  setGuide(deg, m, col, turn, banner) {
    const s = this.shown;
    if (Math.abs(deg - s.deg) > 1) { s.deg = deg; this.chev.style.transform = `rotate(${(-deg).toFixed(0)}deg)`; }
    const dT = `${m} M`; if (dT !== s.dist) this.distEl.textContent = s.dist = dT;
    if (col !== s.col) this.guide.style.color = s.col = col;
    const tT = turn < 0 ? '◀' : turn > 0 ? '▶' : ''; if (tT !== s.turn) this.turnEl.textContent = s.turn = tT;
    if (banner !== s.banner) { this.bannerEl.textContent = s.banner = banner; this.bannerEl.classList.toggle('show', !!banner); }
  }
  // the off-screen marker at a point on the screen's edge (pixels), or hidden
  edgeAt(x, y, on) {
    const s = this.shown;
    if (on !== s.edge) { s.edge = on; this.edge.classList.toggle('show', on); }
    if (on && (Math.abs(x - s.ex) > 2 || Math.abs(y - s.ey) > 2)) { s.ex = x; s.ey = y; this.edge.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`; }
  }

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
    this.hideSelect();
    this.select.remove();
    this.setRacing(false);
    this.finish.remove();
    this.root.remove();
    this.edge.remove();
    this.black.remove();
    this.prompt.remove();
  }
}
