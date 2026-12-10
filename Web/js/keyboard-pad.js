// Paintball mode (main.js, backtick): the right-hand player plays from the keyboard's right side, read here as a
// controller of their own, in the shape Lamp's runtime gives a pad (lamp-game.js: sticks with up positive, triggers 0
// to 1, buttons as BUTTON bits in down, pressed and released), so split-screen.js drives them as it does a second
// controller. A browser can't tell two keyboards apart, so the two players are told apart by their keys alone: a
// second keyboard plugged into the Mac works the same as one shared.
//   L / '      turn left / right          P / ;   forward / back (gas and brake in a car or on a bike)
//   , (comma)  jump; helicopter up        . (period)  helicopter down
//   Right Shift  the handbrake (the bike's brake) in a car or on a bike; on foot it shoots (paintball.js)
//   Return     get in or out              [ / ]   the previous / next way of getting around
//   O          their camera               (Right Shift shoots: paintball.js)
import { BUTTON } from '../lamp-game.js';
import { isTypingInField } from './city-config.js';

export const P2_KEYS = {
  forward: ['KeyP'], back: ['Semicolon'], left: ['KeyL'], right: ['Quote'],
  jump: ['Comma'], down: ['Period'], getInOut: ['Enter', 'NumpadEnter'],
  prev: ['BracketLeft'], next: ['BracketRight'], camera: ['KeyO'], fire: ['ShiftRight']
};
// every key the right-hand player owns, so the first player's shortcuts (main.js) leave them alone in this mode
export const P2_CODES = new Set(Object.values(P2_KEYS).flat());

export class KeyboardPad {
  constructor() {
    this.held = new Set();
    this.active = false;
    this.before = 0;
    this.mode = null;
    this.shiftWaits = false; // Right Shift held through getting in or out: nothing until it's let go
    const onKey = (e, down) => {
      // only the keyboard's own keys (the Xbox sends a controller's as made-up ones: see controllers.js)
      if (!this.active || !e.isTrusted || !P2_CODES.has(e.code)) return;
      // Cmd held: on a Mac no keyup comes for a key let go meanwhile, so everything is let go with it
      if (e.metaKey) { this.held.clear(); return; }
      if (down && isTypingInField(e)) return;
      // (Return would also press whatever toolbar button has the focus)
      e.preventDefault();
      if (down) this.held.add(e.code);
      else this.held.delete(e.code);
      if (!down && e.code === 'ShiftRight') this.shiftWaits = false;
    };
    // (capture: before the page's own shortcuts see them)
    window.addEventListener('keydown', (e) => onKey(e, true), true);
    window.addEventListener('keyup', (e) => onKey(e, false), true);
    window.addEventListener('blur', () => this.held.clear());
    document.addEventListener('visibilitychange', () => this.held.clear());
  }

  setActive(on) {
    this.active = Boolean(on);
    this.held.clear();
    this.before = 0;
    this.shiftWaits = false;
  }

  any(name) {
    return P2_KEYS[name].some((c) => this.held.has(c));
  }

  // This frame's pad for the right-hand player, who is in `mode` (the keys mean gas and brake in a car or on a bike, as
  // the triggers do, and the stick elsewhere)
  read(mode) {
    const fwd = this.any('forward') ? 1 : 0, back = this.any('back') ? 1 : 0;
    const turn = (this.any('right') ? 1 : 0) - (this.any('left') ? 1 : 0);
    const driving = mode === 'car' || mode === 'cyclist';
    const heli = mode === 'helicopter';
    if (mode !== this.mode) { this.mode = mode; if (this.held.has('ShiftRight')) this.shiftWaits = true; }
    const pad = { connected: true, lx: turn, ly: driving ? 0 : fwd - back, rx: 0, ry: 0, lt: 0, rt: 0, down: 0 };
    if (driving) { pad.rt = fwd; pad.lt = back; }
    if (heli) { pad.rt = this.any('jump') ? 1 : 0; pad.lt = this.any('down') ? 1 : 0; }
    else if (driving ? this.held.has('ShiftRight') && !this.shiftWaits : this.any('jump')) pad.down |= BUTTON.A;
    if (this.any('getInOut')) pad.down |= BUTTON.X;
    if (this.any('prev')) pad.down |= BUTTON.LB;
    if (this.any('next')) pad.down |= BUTTON.RB;
    if (this.any('camera')) pad.down |= BUTTON.Y;
    pad.pressed = pad.down & ~this.before;
    pad.released = this.before & ~pad.down;
    this.before = pad.down;
    return pad;
  }
}
