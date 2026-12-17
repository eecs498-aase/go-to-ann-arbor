import { isTypingInField } from './city-config.js';

const CHEATS = [
  { id: 'wanted', code: 'LAWYERUP', name: 'Clear wanted level',
    aliases: ['NOPOLICEPLEASE', 'LEAVEMEALONE', 'TURNDOWNTHEHEAT', 'ASNAEB', '2675550100'] },
  { id: 'sportsCar', code: 'COMET', name: 'Spawn sports car', aliases: ['2275550175'] },
  { id: 'superJump', code: 'HOPTOIT', name: 'Super jump', toggle: true, aliases: ['KANGAROO', 'LFGMHAL'] },
  { id: 'unlimitedNitrous', code: 'SPEEDFREAK', name: 'Unlimited nitrous', toggle: true, aliases: ['COXEFGU'] },
  { id: 'paintballChaos', code: 'FIGHTFIGHTFIGHT', name: 'Paintball chaos', toggle: true, aliases: ['STATEOFEMERGENCY'] }
];
const byCode = new Map(CHEATS.flatMap((cheat) => [cheat.code, ...cheat.aliases].map((code) => [code, cheat])));
const PAUSED = 'Cheats are paused during Paint the Town.';

export class CheatPanel {
  constructor({ canOpen, questActive, onVisibility, clearWanted, spawnSportsCar, clearSpawnedCar, applyModifiers, notice }) {
    Object.assign(this, { canOpen, questActive, onVisibility, clearWanted, spawnSportsCar, clearSpawnedCar, applyModifiers, notice });
    this.active = new Set();
    this.suspended = false;
    this.open = false;
    this.overlay = document.getElementById('cheat-overlay');
    this.trigger = document.getElementById('btn-cheats');
    this.field = document.getElementById('cheat-code');
    this.status = document.getElementById('cheat-status');
    this.closeButton = document.getElementById('cheat-close');
    const list = document.getElementById('cheat-list');
    const form = document.getElementById('cheat-form');
    this.listeners = new AbortController();
    const listen = (node, type, handler, capture = false) =>
      node.addEventListener(type, handler, { capture, signal: this.listeners.signal });

    this.choices = CHEATS.map((cheat) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.code = cheat.code;
      const name = document.createElement('span');
      name.textContent = cheat.name;
      const code = document.createElement('code');
      code.textContent = cheat.code;
      button.append(name, code);
      list.append(button);
      return button;
    });
    this.focusables = [this.field, form.querySelector('button'), ...this.choices, this.closeButton];
    this.padChoices = [...this.choices, this.closeButton];
    listen(this.trigger, 'click', () => this.show('toolbar'));
    listen(this.closeButton, 'click', () => this.close());
    listen(list, 'click', (event) => {
      const code = event.target.closest?.('button[data-code]')?.dataset.code;
      if (code) this.apply(code);
    });
    listen(form, 'submit', (event) => {
      event.preventDefault();
      if (this.apply(this.field.value)) this.field.value = '';
    });

    listen(this.overlay, 'pointerdown', (event) => { if (event.target === this.overlay) this.close(); });
    listen(this.overlay, 'keydown', (event) => this.key(event));
    // The Xbox may also emit untrusted key presses for controller buttons.
    listen(window, 'keydown', (event) => {
      if (this.open && !event.isTrusted) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else if (event.code === 'Backquote' && event.isTrusted && !event.repeat && !event.metaKey && !event.ctrlKey
          && !event.altKey && !isTypingInField(event) && !event.target?.isContentEditable && event.target?.tagName !== 'TEXTAREA') {
        if (this.open || this.show('keyboard')) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }
    }, true);
  }

  show(source) {
    if (this.open || !this.canOpen()) return false;
    this.open = true;
    this.returnFocus = source === 'toolbar' ? this.trigger : null;
    this.overlay.hidden = false;
    this.trigger.setAttribute('aria-expanded', 'true');
    this.status.textContent = '';
    this.sync();
    this.render();
    this.onVisibility(true);
    (source === 'keyboard' ? this.field : this.choices[0]).focus({ preventScroll: true });
    return true;
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.overlay.hidden = true;
    this.trigger.setAttribute('aria-expanded', 'false');
    document.activeElement?.blur();
    this.returnFocus?.focus({ preventScroll: true });
    this.returnFocus = null;
    this.onVisibility(false);
  }

  key(event) {
    event.stopPropagation();
    if (event.code === 'Escape' || event.code === 'Backquote') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.code !== 'Tab') return;
    event.preventDefault();
    this.stepFocus(this.focusables, event.shiftKey ? -1 : 1);
  }

  stepFocus(items, step) {
    const index = items.indexOf(document.activeElement);
    const next = (index + step + items.length) % items.length;
    items[index < 0 ? (step < 0 ? items.length - 1 : 0) : next].focus({ preventScroll: true });
  }

  onPad({ open, step, accept, back }) {
    if (!this.open) return open && this.show('pad');
    if (back) this.close();
    else if (step) this.stepFocus(this.padChoices, step);
    else if (accept) {
      const focused = document.activeElement;
      if (this.padChoices.includes(focused)) focused.click();
      else this.choices[0].focus({ preventScroll: true });
    }
    return true;
  }

  sync(force = false) {
    const suspended = this.questActive();
    if (!force && this.suspended === suspended) return;
    this.suspended = suspended;
    if (suspended) this.clearSpawnedCar();
    this.applyModifiers({
      superJump: !suspended && this.active.has('superJump'),
      unlimitedNitrous: !suspended && this.active.has('unlimitedNitrous'),
      paintballChaos: !suspended && this.active.has('paintballChaos')
    });
    if (this.open) {
      if (!suspended && this.status.textContent === PAUSED) this.status.textContent = '';
      this.render();
    }
  }

  render() {
    this.overlay.classList.toggle('cheats-suspended', this.suspended);
    if (this.suspended) this.status.textContent = PAUSED;
    for (const [i, button] of this.choices.entries()) {
      const cheat = CHEATS[i];
      button.setAttribute('aria-disabled', String(this.suspended));
      if (cheat.toggle) button.setAttribute('aria-pressed', String(this.active.has(cheat.id)));
    }
  }

  apply(text) {
    this.sync();
    if (this.suspended) {
      this.status.textContent = PAUSED;
      return false;
    }
    const cheat = byCode.get(text.toUpperCase().replace(/[\s-]/g, ''));
    if (!cheat) {
      this.status.textContent = text.trim() ? 'Unknown cheat code.' : 'Enter a cheat code.';
      return false;
    }
    let result;
    if (cheat.toggle) {
      if (this.active.has(cheat.id)) this.active.delete(cheat.id);
      else this.active.add(cheat.id);
      this.sync(true);
      const on = this.active.has(cheat.id);
      result = cheat.id === 'unlimitedNitrous' && on
        ? 'Unlimited nitrous on · Requires a nitrous bottle'
        : cheat.name + (on ? ' on' : ' off');
    } else if (cheat.id === 'wanted') {
      this.clearWanted();
      result = 'Wanted level cleared';
    } else if (this.spawnSportsCar()) {
      result = 'Sports car parked nearby';
    } else {
      this.status.textContent = 'No clear spot nearby. Try again on an open street or lot.';
      return false;
    }
    this.status.textContent = result;
    this.notice(result, 3);
    return true;
  }

  reset() {
    this.close();
    this.active.clear();
    this.field.value = '';
    this.clearSpawnedCar();
    this.sync(true);
  }

  dispose() {
    this.reset();
    this.listeners.abort();
    for (const button of this.choices) button.remove();
  }
}
