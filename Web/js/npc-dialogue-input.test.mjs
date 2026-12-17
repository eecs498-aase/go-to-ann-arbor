import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getNpcDialogueGamepadAction,
  getNpcDialogueKeyboardAction,
  isNpcDialogueButtonSpace,
  nextNpcDialogueChoiceIndex,
  NPC_DIALOGUE_RESPONSE_KEYS
} from './npc-dialogue-input.js';

test('response bindings are unique and map U, I, O, P to the four choice indexes', () => {
  assert.deepEqual(NPC_DIALOGUE_RESPONSE_KEYS.map(({ code, label }) => [code, label]), [
    ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P']
  ]);
  assert.equal(new Set(NPC_DIALOGUE_RESPONSE_KEYS.map(({ code }) => code)).size, 4);
  NPC_DIALOGUE_RESPONSE_KEYS.forEach(({ code }, index) => {
    assert.deepEqual(getNpcDialogueKeyboardAction({ code, active: true, choiceCount: 4 }), { type: 'select', index });
  });
});

test('response keys are ignored outside a conversation and when that choice is unavailable', () => {
  assert.equal(getNpcDialogueKeyboardAction({ code: 'KeyU', active: false, choiceCount: 4 }), null);
  assert.equal(getNpcDialogueKeyboardAction({ code: 'KeyP', active: true, choiceCount: 3 }), null);
  const existingControls = [
    ...Array.from({ length: 10 }, (_, index) => `Digit${(index + 1) % 10}`),
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyE', 'KeyQ', 'KeyC', 'KeyX', 'KeyF', 'KeyV', 'KeyH', 'KeyN', 'KeyR', 'KeyB', 'KeyG', 'KeyL', 'Escape'
  ];
  for (const code of existingControls) {
    assert.equal(getNpcDialogueKeyboardAction({ code, active: true, choiceCount: 4 }), null, `${code} is not a response key`);
  }
});

test('Enter and Space activate only the focused available response button', () => {
  for (const code of ['Enter', 'Space']) {
    assert.deepEqual(getNpcDialogueKeyboardAction({
      code, active: true, choiceCount: 2, focusedChoiceIndex: 1
    }), { type: 'select', index: 1 });
    assert.equal(getNpcDialogueKeyboardAction({ code, active: true, choiceCount: 2 }), null);
    assert.equal(getNpcDialogueKeyboardAction({ code, active: false, choiceCount: 2, focusedChoiceIndex: 1 }), null);
  }
  assert.equal(getNpcDialogueKeyboardAction({ code: 'Enter', active: true, choiceCount: 2, focusedChoiceIndex: 2 }), null);
});

test('controller directions wrap the highlighted choice and A selects only during dialogue', () => {
  assert.equal(nextNpcDialogueChoiceIndex(0, 3, -1), 2);
  assert.equal(nextNpcDialogueChoiceIndex(2, 3, 1), 0);
  assert.equal(nextNpcDialogueChoiceIndex(1, 3, 0), 1);
  assert.equal(nextNpcDialogueChoiceIndex(0, 0, 1), -1);

  assert.deepEqual(getNpcDialogueGamepadAction({ active: true, up: true }), {
    type: 'dialogue', step: -1, select: false,
    suppressDpadActions: true, suppressJump: true, suppressZoom: true
  });
  assert.deepEqual(getNpcDialogueGamepadAction({ active: true, right: true, select: true }), {
    type: 'dialogue', step: 1, select: true,
    suppressDpadActions: true, suppressJump: true, suppressZoom: true
  });
  assert.equal(getNpcDialogueGamepadAction({ active: false, down: true, select: true }), null);
});

test('Space is excluded from movement only when a dialogue button has focus', () => {
  const focusedDialogueButton = { closest: (selector) => selector === '.npc-dialogue button' ? {} : null };
  const focusedGameButton = { closest: () => null };
  assert.equal(isNpcDialogueButtonSpace({ code: 'Space', target: focusedDialogueButton }), true);
  assert.equal(isNpcDialogueButtonSpace({ code: 'Enter', target: focusedDialogueButton }), false);
  assert.equal(isNpcDialogueButtonSpace({ code: 'Space', target: focusedGameButton }), false);
});
