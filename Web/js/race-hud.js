// Street Races: the DOM (feat-races/design.md §8). So far the "Enter race?" prompt (§4.2): the track, its laps and
// Yes / No. Keys (Enter, Esc) are listened for only while it is open; the panel is clickable, so touch works too. The
// text is written when it opens, not per frame. Styling is the plain placeholder in style.css (#race-prompt).
// centiseconds as mm:ss.cc
export const clock = (cs) => { const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100; return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}.${c < 10 ? '0' : ''}${c}`; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class RaceHud {
  constructor({ onYes, onNo, onRestart, onExit, onReset, onPick, onConfirm, onPause, onSetting }) {
    this.onPause = onPause; this.onSetting = onSetting; this.pauseOpen = false;
    this.onPick = onPick; this.onConfirm = onConfirm;
    this.onYes = onYes; this.onNo = onNo; this.onRestart = onRestart; this.onExit = onExit; this.onReset = onReset;
    this.open = false;
    const p = this.prompt = el('div'); p.id = 'race-prompt';
    this.title = el('div', 'race-title');
    this.pInfo = el('div', 'race-pinfo'); this.ask = el('div', 'race-ask', 'ENTER RACE?');
    const row = el('div', 'race-row');
    this.yes = el('button', 'race-yes', 'YES  (Enter / A)'); this.yes.type = 'button';
    this.no = el('button', 'race-no', 'NO  (Esc / B)'); this.no.type = 'button';
    row.append(this.yes, this.no);
    p.append(this.title, this.pInfo, this.ask, row);
    document.body.appendChild(p);
    // the race's own readout (design §8.2, the underground look of §8.1): lap and last lap top left; time, split and the guide
    // arrow top centre; best and medal top right; speedo, speed bar and nitrous bottom right. Each text is written only when it
    // changes, and the bars move by `transform` alone, so a frame of it lays nothing out
    const r = this.root = el('div'); r.id = 'race-hud';
    const panel = (cls, ...kids) => { const d = el('div', `rh-panel ${cls}`); d.append(...kids); return d; };
    this.lapEl = el('div', 'race-lap'); this.lastEl = el('div', 'race-last');
    this.timeEl = el('div', 'race-time'); this.splitEl = el('div', 'race-split');
    this.bestEl = el('div', 'race-best'); this.medalEl = el('div', 'race-medal');
    this.cpEl = el('div', 'race-cp');
    this.speedEl = el('div', 'race-speed'); const unit = this.unitEl = el('div', 'race-unit', 'MPH');
    const bar = (cls) => { const b = el('div', `race-seg ${cls}`); const f = el('i'); b.append(f); return [b, f]; };
    [this.spdBar, this.spdFill] = bar('spd'); [this.nosBar, this.nosFill] = bar('nos');
    const nosTag = this.nosTag = el('div', 'race-nostag', 'NOS');
    // the guide arrow (design §7.2): one SVG chevron turned to the next gate, the metres under it, a small turn marker for the
    // gate after, and a banner (WRONG WAY, MISSED CHECKPOINT, OFF ROUTE) under that. All pure DOM; each value written only on change
    const gd = this.guide = el('div', 'race-guide');
    gd.innerHTML = '<div class="race-turn"></div><svg class="race-chev" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><path d="M6 46 L32 12 L58 46 L45 46 L32 29 L19 46 Z" fill="currentColor" stroke="#000" stroke-opacity=".5" stroke-width="2" stroke-linejoin="round"/></svg>';
    this.chev = gd.querySelector('.race-chev'); this.turnEl = gd.querySelector('.race-turn');
    this.distEl = el('div', 'race-dist'); this.bannerEl = el('div', 'race-banner');
    gd.append(this.distEl, this.cpEl, this.bannerEl);
    const tc = el('div', 'rh-tc'); tc.append(panel('rh-time', this.timeEl, this.splitEl), gd);
    // the big banner in the middle: 3 · 2 · 1 · GO, LAP 2, FINAL LAP, FINISH (slam)
    this.slamEl = el('div', 'race-slam'); this.slamTxt = el('span'); this.slamEl.append(this.slamTxt);
    this.slamAnim = null;
    this.edge = el('div'); this.edge.id = 'race-edge';
    document.body.appendChild(this.edge);
    // Reset to the last checkpoint (R / hold Y) as a button too, for touch
    this.resetBtn = el('button', 'race-reset', 'RESET  (R)'); this.resetBtn.type = 'button';
    this.resetBtn.addEventListener('click', () => this.onReset?.());
    this.mini = el('canvas', 'race-mini'); this.miniWrap = el('div', 'race-minicard'); this.miniWrap.append(this.mini);
    r.append(this.miniWrap,
      panel('rh-tl', this.lapEl, this.lastEl), tc, panel('rh-tr', this.bestEl, this.medalEl),
      panel('rh-br', el('div', 'race-spdrow', ''), this.spdBar, el('div', 'race-nosrow', ''), this.nosBar), this.slamEl, this.resetBtn);
    const sr = r.querySelector('.race-spdrow'); sr.append(this.speedEl, unit);
    r.querySelector('.race-nosrow').append(nosTag);
    document.body.appendChild(r);
    // the speed vignette for the tiers with no post pass: a radial gradient whose opacity follows the speed
    this.vig = el('div'); this.vig.id = 'race-vig'; document.body.appendChild(this.vig); this.vigAt = 0;
    this.shown = { lap: '', last: '', time: '', split: '', best: '', medal: '', speed: '', cp: '', deg: 999, dist: '', col: '', turn: '', banner: '', guide: false, ex: -999, ey: -999, edge: false, spd: -1, nos: -1, nosOn: false };
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    // the black the screen fades through when a race is entered or left (the swaps happen behind it)
    this.black = el('div'); this.black.id = 'race-fade';
    document.body.appendChild(this.black);
    this.yes.addEventListener('click', () => this.answer(true));
    this.no.addEventListener('click', () => this.answer(false));
    // Esc during a race does nothing (the pause menu is step 14): it is kept from the game's own Esc handling
    this.leave = (e) => {
      if (this.finishOpen || this.selectOpen || this.pauseOpen) return; // (those menus take their own keys)
      if (e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) this.onPause?.('toggle'); }
      else if (e.code === 'KeyR') { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) this.onReset?.(); } // (not the radio)
    };
    // the pause menu (design §8.5): Resume, Restart, Exit; the keys are listened for only while it is open
    const pm = this.pause = el('div'); pm.id = 'race-pause';
    const prow = el('div', 'race-row');
    this.resumeBtn = el('button', 'race-yes', 'RESUME  (Esc / Enter / A)'); this.pRestartBtn = el('button', 'race-no', 'RESTART  (R / X)'); this.pExitBtn = el('button', 'race-no', 'EXIT  (Q / B)');
    for (const b of [this.resumeBtn, this.pRestartBtn, this.pExitBtn]) b.type = 'button';
    prow.append(this.resumeBtn, this.pRestartBtn, this.pExitBtn);
    // the settings (design §10, §13): each effect on or off, and the units; kept by race-records.js
    this.opts = {}; const orow = el('div', 'race-row race-opts');
    for (const [k, label] of [['shake', 'SHAKE'], ['blur', 'BLUR'], ['lines', 'SPEED LINES'], ['kmh', 'UNITS']]) {
      const b = el('button', 'race-opt', label); b.type = 'button'; b.dataset.key = k; this.opts[k] = b;
      b.addEventListener('click', () => this.onSetting?.(k)); orow.append(b);
    }
    pm.append(el('div', 'race-title', 'PAUSED'), prow, orow); document.body.appendChild(pm);
    this.resumeBtn.addEventListener('click', () => this.onPause?.('resume'));
    this.pRestartBtn.addEventListener('click', () => this.onPause?.('restart'));
    this.pExitBtn.addEventListener('click', () => this.onPause?.('exit'));
    this.pKeys = (e) => {
      const k = { Escape: 'resume', Enter: 'resume', NumpadEnter: 'resume', KeyR: 'restart', KeyQ: 'exit' }[e.code];
      if (!k) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (!e.repeat) this.onPause?.(k);
    };
    // a pause button on the screen, for touch
    this.pauseBtn = el('button', 'race-pausebtn', 'II'); this.pauseBtn.type = 'button'; this.pauseBtn.setAttribute('aria-label', 'Pause');
    this.pauseBtn.addEventListener('click', () => this.onPause?.('toggle'));
    this.root.appendChild(this.pauseBtn);
    // the finish menu (design §8.4): the race time biggest, each lap under it, Restart and Exit
    const f = this.finish = el('div'); f.id = 'race-finish';
    this.fTitle = el('div', 'race-title'); this.fTime = el('div', 'race-ftime'); this.fResult = el('div', 'race-fresult'); this.fLaps = el('div', 'race-flaps');
    const frow = el('div', 'race-row');
    this.restartBtn = el('button', 'race-yes', 'RESTART  (Enter / R / A)'); this.restartBtn.type = 'button';
    this.exitBtn = el('button', 'race-no', 'EXIT  (Esc / B)'); this.exitBtn.type = 'button';
    frow.append(this.restartBtn, this.exitBtn);
    f.append(this.fTitle, this.fTime, this.fResult, this.fLaps, frow);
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

  showPrompt(track, laps, info = '') {
    if (this.open) return;
    this.open = true;
    this.pInfo.textContent = info;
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
  showSelect(track, laps, km, cars, times, info = '') {
    if (this.selectOpen) return;
    this.selectOpen = true;
    this.sTitle.textContent = `${track.name.toUpperCase()}  ·  ${laps} ${laps === 1 ? 'LAP' : 'LAPS'}`;
    this.sInfo.textContent = `${km.toFixed(1)} KM A LAP${info ? `  ·  ${info}` : ''}`;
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
  // `info`: { result: 'NEW BEST · GOLD' text, star: the index of the fastest lap, or -1 }
  showFinish(track, ms, laps, info = {}) {
    if (this.finishOpen) return;
    this.finishOpen = true;
    this.fTitle.textContent = `FINISH  ·  ${track.name.toUpperCase()}`;
    this.fTime.textContent = clock(Math.floor(ms / 10));
    this.fResult.textContent = info.result || ''; this.fResult.dataset.medal = info.medal || '';
    this.fLaps.replaceChildren(...laps.map((l, i) => el('div', i === info.star ? 'race-star' : null, `LAP ${i + 1}   ${clock(Math.floor(l / 10))}${i === info.star ? '  ★' : ''}`)));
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

  // the settings buttons: on or off, and the units by name
  markSettings(set) {
    for (const [k, b] of Object.entries(this.opts)) {
      const label = { shake: 'SHAKE', blur: 'BLUR', lines: 'SPEED LINES' }[k];
      b.textContent = k === 'kmh' ? `UNITS: ${set.kmh ? 'KM/H' : 'MPH'}` : `${label}: ${set[k] ? 'ON' : 'OFF'}`;
      b.classList.toggle('off', k !== 'kmh' && !set[k]);
    }
  }
  showPause(on) {
    if (on === this.pauseOpen) return;
    this.pauseOpen = on; this.pause.classList.toggle('show', on);
    window.removeEventListener('keydown', this.pKeys, true);
    if (on) window.addEventListener('keydown', this.pKeys, true);
  }
  // the readout on or off
  showRace(on) {
    this.root.classList.toggle('show', on);
    if (!on) { const s = this.shown; s.lap = s.last = s.time = s.split = s.best = s.medal = s.speed = s.cp = s.dist = s.col = s.turn = s.banner = ''; s.deg = 999; s.spd = s.nos = -1; this.slamAnim?.cancel(); this.slamAnim = null; this.slamEl.classList.remove('show'); this.root.classList.remove('nos-on'); s.nosOn = false; this.showGuide(false); }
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
  setRace(lap, laps, ms, mph, cp, cps, kmh = false) {
    const s = this.shown, lapT = `LAP ${lap}/${laps}`;
    if (lapT !== s.lap) this.lapEl.textContent = s.lap = lapT;
    const cs = Math.floor(ms / 10), timeT = clock(cs);
    if (timeT !== s.time) this.timeEl.textContent = s.time = timeT;
    const spT = String(kmh ? Math.round(mph * 1.609) : mph);
    if (spT !== s.speed) this.speedEl.textContent = s.speed = spT;
    if (kmh !== s.kmh) { s.kmh = kmh; this.unitEl.textContent = kmh ? 'KM/H' : 'MPH'; }
    const cpT = `CHECKPOINT ${cp}/${cps}`;
    if (cpT !== s.cp) this.cpEl.textContent = s.cp = cpT;
    // the speed bar: 14 steps up to 160 mph, moved by transform
    const q = Math.min(28, Math.round(mph / 160 * 28));
    if (q !== s.spd) { s.spd = q; this.spdFill.style.transform = `scaleX(${(q / 28).toFixed(3)})`; }
  }
  // the nitrous bottle (0..1) and whether it is open
  setNos(left, on) {
    const s = this.shown, q = Math.round(left * 28);
    if (q !== s.nos) { s.nos = q; this.nosFill.style.transform = `scaleX(${(q / 28).toFixed(3)})`; }
    if (on !== s.nosOn) { s.nosOn = on; this.root.classList.toggle('nos-on', on); }
  }
  // the CSS speed vignette, 0..1 (opacity only)
  setVig(a) { if (Math.abs(a - this.vigAt) > 0.02 || (a === 0 && this.vigAt)) { this.vigAt = a; this.vig.style.opacity = a.toFixed(2); } }
  // a slice of nitrous earned: the bar flashes and the tag says why for a moment (opacity only)
  nosFlash(label) {
    this.nosBar.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 320 });
    this.nosTag.textContent = `NOS  +${label}`;
    clearTimeout(this.nosTagT); this.nosTagT = setTimeout(() => { this.nosTag.textContent = 'NOS'; }, 1100);
  }
  // the last lap's time (ms), or null for none yet
  setLast(ms) {
    const t = ms == null ? '' : `LAST ${clock(Math.floor(ms / 10))}`;
    if (t !== this.shown.last) this.lastEl.textContent = this.shown.last = t;
  }
  // the personal best (ms or null), and the medal to win next: its words ('NEXT SILVER 03:28.00', '' for none) and its name for the colour
  setBest(ms, label, medal = '') {
    const s = this.shown, t = `BEST ${ms == null ? '--:--.--' : clock(Math.floor(ms / 10))}`;
    if (t !== s.best) this.bestEl.textContent = s.best = t;
    if (label !== s.medal) { this.medalEl.textContent = s.medal = label; this.medalEl.dataset.medal = medal; }
  }
  // the split against the best at a checkpoint (ms, + slower / - faster), or null for none
  setSplit(ms) {
    const s = this.shown, t = ms == null ? '' : `${ms > 0 ? '+' : '-'}${(Math.abs(ms) / 1000).toFixed(2)}`;
    if (t !== s.split) { this.splitEl.textContent = s.split = t; this.splitEl.dataset.dir = ms == null ? '' : ms > 0 ? 'slow' : 'fast'; }
  }
  // a banner slams in from the side and fades (Web Animations: transform and opacity only, so no layout); `tone` is
  // cyan | maize | red | white. Under reduced motion it only fades
  slam(text, tone = 'white', secs = 1.2, pop = false) {
    const e = this.slamEl;
    this.slamAnim?.cancel();
    this.slamTxt.textContent = text; e.dataset.tone = tone; e.classList.add('show');
    const calm = this.reduced?.matches, ms = secs * 1000;
    const kf = calm ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
      : pop ? [{ opacity: 0, transform: 'scale(2.2)' }, { opacity: 1, transform: 'scale(1)', offset: 0.18 }, { opacity: 1, transform: 'scale(1)', offset: 0.7 }, { opacity: 0, transform: 'scale(0.9)' }]
        : [{ opacity: 0, transform: 'translateX(-70vw)' }, { opacity: 1, transform: 'translateX(0)', offset: 0.14 }, { opacity: 1, transform: 'translateX(2vw)', offset: 0.8 }, { opacity: 0, transform: 'translateX(14vw)' }];
    const a = this.slamAnim = e.animate(kf, { duration: ms, easing: 'ease-out', fill: 'both' });
    a.onfinish = () => { if (this.slamAnim === a) { e.classList.remove('show'); this.slamAnim = null; } };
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
    this.select.remove(); this.vig.remove(); this.showPause(false); this.pause.remove();
    this.setRacing(false);
    this.finish.remove();
    this.root.remove();
    this.edge.remove();
    this.black.remove();
    this.prompt.remove();
  }
}
