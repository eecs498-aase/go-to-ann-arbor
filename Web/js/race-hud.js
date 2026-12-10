// Street Races: the DOM (feat-races/design.md §8). So far the "Enter race?" prompt (§4.2): the track, its laps and
// Yes / No. Keys (Enter, Esc) are listened for only while it is open; the panel is clickable, so touch works too. The
// text is written when it opens, not per frame. Styling is the plain placeholder in style.css (#race-prompt).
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
    this.black.remove();
    this.prompt.remove();
  }
}
