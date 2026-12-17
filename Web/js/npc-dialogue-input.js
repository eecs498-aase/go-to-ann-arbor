export const NPC_DIALOGUE_RESPONSE_KEYS = Object.freeze([
  Object.freeze({ code: 'KeyU', label: 'U' }),
  Object.freeze({ code: 'KeyI', label: 'I' }),
  Object.freeze({ code: 'KeyO', label: 'O' }),
  Object.freeze({ code: 'KeyP', label: 'P' })
]);

// Return a response action only while a choice is available and the dialogue is active.
export function getNpcDialogueKeyboardAction({ code, active, choiceCount = 0, focusedChoiceIndex = null } = {}) {
  if (!active) return null;
  const responseIndex = NPC_DIALOGUE_RESPONSE_KEYS.findIndex((key) => key.code === code);
  if (responseIndex >= 0) return responseIndex < choiceCount ? { type: 'select', index: responseIndex } : null;
  if ((code === 'Enter' || code === 'Space') && Number.isInteger(focusedChoiceIndex)
    && focusedChoiceIndex >= 0 && focusedChoiceIndex < choiceCount) {
    return { type: 'select', index: focusedChoiceIndex };
  }
  return null;
}

// Buttons remain in a stable vertical order; controller directions wrap around the available choices.
export function nextNpcDialogueChoiceIndex(currentIndex, choiceCount, step) {
  if (!Number.isInteger(choiceCount) || choiceCount <= 0) return -1;
  const current = Number.isInteger(currentIndex) ? currentIndex : 0;
  const direction = Number.isFinite(step) ? Math.trunc(step) : 0;
  return ((current + direction) % choiceCount + choiceCount) % choiceCount;
}

// During a conversation the D-pad and A become response controls. Callers use the flags to suppress the same
// buttons' regular siren/radio/zoom and jump actions until the conversation ends.
export function getNpcDialogueGamepadAction({ active, up, down, left, right, select } = {}) {
  if (!active) return null;
  const step = Number(Boolean(down || right)) - Number(Boolean(up || left));
  return {
    type: 'dialogue',
    step,
    select: Boolean(select),
    suppressDpadActions: true,
    suppressJump: true,
    suppressZoom: true
  };
}

export function isNpcDialogueButtonSpace(event) {
  return event?.code === 'Space' && Boolean(event.target?.closest?.('.npc-dialogue button'));
}
