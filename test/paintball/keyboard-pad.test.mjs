// The right-hand player's keys (Web/js/keyboard-pad.js): key table, and the pad it makes for each way of getting around
import { press, release, win, doc } from './setup.mjs';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { KeyboardPad, P2_KEYS, P2_CODES } = await import('../../Web/js/keyboard-pad.js');
const { BUTTON } = await import('./fakes/lamp-game.mjs');

let pad;
beforeEach(() => {
  // one pad at a time listens (an old one stays inactive, so it ignores everything)
  pad?.setActive(false);
  pad = new KeyboardPad();
  pad.setActive(true);
});
// one frame, as main.js reads it
const frame = (mode = 'person') => pad.read(mode);

test('the fake BUTTON bits match lamp-game.js', () => {
  const src = readFileSync(new URL('../../Web/lamp-game.js', import.meta.url), 'utf8');
  for (const [name, bit] of Object.entries(BUTTON)) assert.match(src, new RegExp(`\\b${name}: ${bit}\\b`), name);
});

test('P2 key table matches the plan', () => {
  assert.deepEqual(P2_KEYS, {
    forward: ['KeyP'], back: ['Semicolon'], left: ['KeyL'], right: ['Quote'], jump: ['Comma'], down: ['Period'],
    getInOut: ['Enter', 'NumpadEnter'], prev: ['BracketLeft'], next: ['BracketRight'], camera: ['KeyO'], fire: ['ShiftRight']
  });
  assert.equal(P2_CODES.size, 12);
});

test('P2 keys do not overlap the left player\'s paintball keys', () => {
  // the left player's table, read from controllers.js (paintBindings) plus main.js's own keys (E R F Q and backtick)
  const src = readFileSync(new URL('../../Web/js/controllers.js', import.meta.url), 'utf8');
  const body = src.match(/const paintBindings = (\{[\s\S]*?\});/)[1];
  const p1 = new Set([...Object.values(new Function(`return ${body}`)()).flat(), 'KeyE', 'KeyR', 'KeyF', 'KeyQ', 'Backquote']);
  for (const code of P2_CODES) assert.ok(!p1.has(code), `${code} is both players'`);
  for (const code of p1) assert.ok(!code.startsWith('Arrow') && code !== 'ShiftRight', `left player has ${code}`);
});

test('on foot: P / ; move, L / \' turn, comma jumps', () => {
  press('KeyP'); press('Quote');
  let p = frame();
  assert.equal(p.ly, 1); assert.equal(p.lx, 1); assert.equal(p.rt, 0); assert.equal(p.lt, 0);
  release('KeyP'); release('Quote'); press('Semicolon'); press('KeyL');
  p = frame();
  assert.equal(p.ly, -1); assert.equal(p.lx, -1);
  press('KeyL'); press('Quote');
  assert.equal(frame().lx, 0, 'both turn keys cancel');
  press('Comma');
  assert.ok(frame().down & BUTTON.A, 'comma is jump on foot');
});

test('on foot, Right Shift is not the pad\'s A (it shoots, in paintball.js)', () => {
  press('ShiftRight');
  assert.equal(frame('person').down & BUTTON.A, 0);
});

for (const mode of ['car', 'cyclist']) {
  test(`in a ${mode}: P is gas, ; is brake, Right Shift is the handbrake, comma does nothing`, () => {
    frame(mode);
    press('KeyP');
    let p = frame(mode);
    assert.equal(p.rt, 1); assert.equal(p.lt, 0); assert.equal(p.ly, 0, 'stick stays centred while driving');
    release('KeyP'); press('Semicolon');
    p = frame(mode);
    assert.equal(p.rt, 0); assert.equal(p.lt, 1);
    press('Comma');
    assert.equal(frame(mode).down & BUTTON.A, 0, 'comma is not the handbrake');
    press('ShiftRight');
    assert.ok(frame(mode).down & BUTTON.A, 'Right Shift is the handbrake');
  });
}

test('in the helicopter: comma up, period down, Right Shift nothing', () => {
  frame('helicopter');
  press('Comma');
  let p = frame('helicopter');
  assert.equal(p.rt, 1); assert.equal(p.lt, 0); assert.equal(p.down & BUTTON.A, 0);
  release('Comma'); press('Period');
  p = frame('helicopter');
  assert.equal(p.rt, 0); assert.equal(p.lt, 1);
  press('ShiftRight');
  assert.equal(frame('helicopter').down & BUTTON.A, 0);
});

test('in a kayak: Right Shift does nothing', () => {
  frame('kayak');
  press('ShiftRight');
  assert.equal(frame('kayak').down & BUTTON.A, 0);
});

test('Return, [ ], O are get in/out, prev/next, camera; pressed and released last one frame', () => {
  press('Enter');
  let p = frame();
  assert.ok(p.down & BUTTON.X); assert.ok(p.pressed & BUTTON.X);
  p = frame();
  assert.ok(p.down & BUTTON.X); assert.equal(p.pressed & BUTTON.X, 0, 'pressed only on the first frame');
  release('Enter');
  p = frame();
  assert.equal(p.down & BUTTON.X, 0); assert.ok(p.released & BUTTON.X);
  assert.equal(frame().released & BUTTON.X, 0, 'released only on one frame');
  press('NumpadEnter'); assert.ok(frame().down & BUTTON.X);
  press('BracketLeft'); press('BracketRight'); press('KeyO');
  p = frame();
  assert.ok(p.down & BUTTON.LB); assert.ok(p.down & BUTTON.RB); assert.ok(p.down & BUTTON.Y);
});

test('Right Shift held while getting into a car is not the handbrake until pressed again', () => {
  press('ShiftRight');
  frame('person');
  assert.equal(frame('car').down & BUTTON.A, 0, 'held through the change');
  assert.equal(frame('car').down & BUTTON.A, 0, 'still held');
  release('ShiftRight'); frame('car');
  press('ShiftRight');
  assert.ok(frame('car').down & BUTTON.A, 'pressed again');
});

test('Right Shift held while getting out of a car and back in waits again', () => {
  frame('car');
  press('ShiftRight');
  assert.ok(frame('car').down & BUTTON.A);
  frame('person');
  assert.equal(frame('car').down & BUTTON.A, 0);
});

test('only the right player\'s keys are taken, and they are kept from the page', () => {
  const e = press('KeyP');
  assert.ok(e.defaultPrevented);
  const w = press('KeyW');
  assert.ok(!w.defaultPrevented);
  assert.ok(!pad.held.has('KeyW'));
});

test('made-up key events (the Xbox) are ignored', () => {
  press('KeyP', { isTrusted: false });
  assert.equal(frame().ly, 0);
});

test('Cmd lets everything go', () => {
  press('KeyP'); press('KeyL');
  press('KeyO', { metaKey: true });
  const p = frame();
  assert.equal(p.ly, 0); assert.equal(p.lx, 0); assert.equal(p.down, 0);
});

test('blur and hiding the tab let everything go', () => {
  press('KeyP'); win.dispatch('blur');
  assert.equal(frame().ly, 0);
  press('KeyP'); doc.dispatch('visibilitychange');
  assert.equal(frame().ly, 0);
});

test('typing in a field presses nothing, but letting go still counts', () => {
  press('KeyP', { target: { tagName: 'INPUT' } });
  assert.equal(frame().ly, 0);
  press('KeyP');
  release('KeyP', { target: { tagName: 'INPUT' } });
  assert.equal(frame().ly, 0);
});

test('off: keys are ignored and not kept from the page; turning on or off clears everything', () => {
  press('KeyP');
  pad.setActive(false);
  assert.equal(pad.held.size, 0);
  const e = press('KeyP');
  assert.ok(!e.defaultPrevented);
  assert.equal(pad.held.size, 0);
  pad.setActive(true);
  assert.equal(frame().ly, 0);
});
