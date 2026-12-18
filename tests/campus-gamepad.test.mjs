import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { installBrowser } from '../native/host/shim/env.js';

const html = readFileSync(new URL('../Web/index.html', import.meta.url), 'utf8');
installBrowser({
  now: () => 0, ownClock: true, userAgent: 'Campus gamepad tests',
  createGL: () => null, readFile: () => null,
  log(level, message) { if (level === 'error') assert.fail(message); }
}, html);

const { BUTTON } = await import('../Web/lamp-game.js');
const { GamepadControls } = await import('../Web/js/gamepad-controls.js');

test('controller reaches activities, follows quiz focus, and recovers when actions disappear', () => {
  const firstToolbar = document.querySelector('#hud-toolbar .active');
  const tourStart = document.querySelector('[data-tour-start]');
  const talk = document.querySelector('[data-tour-talk]');
  const activity = document.querySelector('[data-tour-activity]');
  const choices = [...activity.querySelectorAll('button')];
  const bikeStart = document.querySelector('[data-bike-start]');
  const cancel = document.querySelector('[data-bike-cancel]');
  let activationCount = 0, mapOpen = false;
  const input = {};
  const pad = new GamepadControls({
    activeMode: 'person',
    clearGamepadInput() { for (const key of Object.keys(input)) delete input[key]; },
    setGamepadInput(key, value) { input[key] = value; }
  }, { applyGamepadInput() {} }, {
    onToggleMap() { mapOpen = !mapOpen; pad.setEnabled(!mapOpen); },
    onCloseMap() { mapOpen = false; pad.setEnabled(true); }
  });
  const frame = (down = 0) => {
    pad.supply({ down, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 });
    pad.update(0.016);
  };
  const tap = (button) => { frame(button); frame(); };
  frame();
  tap(BUTTON.VIEW);
  assert(document.activeElement === firstToolbar, "Focus should be on firstToolbar");
  tap(BUTTON.LEFT);
  assert(document.activeElement === bikeStart, "Focus should be on bikeStart");
  bikeStart.addEventListener('click', () => { bikeStart.hidden = true; cancel.hidden = false; });
  cancel.addEventListener('click', () => { cancel.hidden = true; bikeStart.hidden = false; });
  tap(BUTTON.A);
  assert(document.activeElement === cancel, "Focus should be on cancel");
  tap(BUTTON.A);
  assert(document.activeElement === bikeStart, "Focus should be on bikeStart");
  tap(BUTTON.LEFT);
  assert(document.activeElement === tourStart, "Focus should be on tourStart");
  tourStart.addEventListener('click', () => { talk.hidden = false; });
  talk.addEventListener('click', () => { talk.hidden = true; activity.hidden = false; choices[0].focus(); });
  choices[1].addEventListener('click', () => { activationCount++; activity.hidden = true; });
  tap(BUTTON.A);
  tap(BUTTON.RIGHT);
  assert(document.activeElement === talk, "Focus should be on talk");
  tap(BUTTON.A);
  assert(document.activeElement === choices[0], "Focus should be on choices[0]");
  tap(BUTTON.DOWN);
  assert(document.activeElement === choices[1], "Focus should be on choices[1]");
  activity.addEventListener('keydown', (event) => event.stopPropagation());
  const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  assert.equal(choices[1].dispatchEvent(enter), false, 'Lamp must leave activation to the pad');
  tap(BUTTON.A);
  assert.equal(activationCount, 1);
  assert(document.activeElement === tourStart, "Focus should be on tourStart");

  talk.hidden = false;
  tap(BUTTON.RIGHT);
  talk.hidden = true;
  frame();
  assert(document.activeElement === tourStart, "Focus should be on tourStart");
  tap(BUTTON.MENU);
  assert.equal(mapOpen, true);
  assert(!tourStart.classList.contains('pad-focus'));
  tap(BUTTON.B);
  assert.equal(mapOpen, false);
  frame(BUTTON.A);
  assert.equal(input.up, 1);
});
