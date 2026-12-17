const PATTERN = ['G', 'F', 'F'];
const FLASH_MS = 500;
const GAP_MS = 240;

export function createCarillonChallenge(dialog, onToggle) {
  const status = dialog.querySelector('#carillon-status');
  const pads = Array.from(dialog.querySelectorAll('[data-note]'));
  const padsByNote = new Map(pads.map((pad) => [pad.dataset.note, pad]));
  let phase = 'closed';
  let answerIndex = 0;
  let cueTimer;
  let litPad;

  function showPhase(next, message) {
    phase = next;
    dialog.dataset.phase = next;
    status.textContent = message;
    for (const pad of pads) pad.setAttribute('aria-disabled', String(next !== 'answer'));
  }

  function clearFlash() {
    litPad?.classList.remove('carillon-lit');
    litPad = null;
  }

  function preview(index) {
    if (index === PATTERN.length) {
      showPhase('answer', 'Your turn. Repeat the three notes.');
      return;
    }
    litPad = padsByNote.get(PATTERN[index]);
    litPad.classList.add('carillon-lit');
    cueTimer = setTimeout(() => {
      clearFlash();
      cueTimer = setTimeout(() => preview(index + 1), GAP_MS);
    }, FLASH_MS);
  }

  function start() {
    if (dialog.open) return;
    answerIndex = 0;
    showPhase('watch', 'Watch the bells.');
    dialog.showModal();
    onToggle(true);
    preview(0);
  }

  function close() {
    if (!dialog.open) return;
    clearTimeout(cueTimer);
    clearFlash();
    answerIndex = 0;
    showPhase('closed', '');
    dialog.close();
    onToggle(false);
  }

  for (const pad of pads) {
    pad.addEventListener('click', () => {
      if (phase !== 'answer') return;
      const expected = PATTERN[answerIndex];
      if (pad.dataset.note !== expected) {
        showPhase('wrong', `Wrong note. Expected ${expected}. 0 rounds cleared.`);
        return;
      }
      answerIndex += 1;
      if (answerIndex === PATTERN.length) showPhase('success', 'Sequence matched. 1 round cleared!');
    });
  }

  dialog.querySelector('#carillon-close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  // Keep native Tab and button activation here. The runtime intercepts Tab at window and the HUD blurs clicked buttons.
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.repeat && (event.code === 'Enter' || event.code === 'Space')) event.preventDefault();
  });
  dialog.addEventListener('click', (event) => event.stopPropagation());

  return { get open() { return dialog.open; }, start, close };
}
