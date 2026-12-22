import { random } from '../lamp-game.js';
import { report } from './game-events.js';

const ROUND_LENGTHS = [3, 4, 5];
const FLASH_MS = 500;
const GAP_MS = 240;
const CONTINUE_LABELS = { 'round-passed': 'Next round', success: 'Play again', wrong: 'Play again' };

export function createCarillonChallenge(dialog, audio, onToggle) {
  const status = dialog.querySelector('#carillon-status');
  const continueButton = dialog.querySelector('#carillon-continue');
  const pads = Array.from(dialog.querySelectorAll('[data-note]'));
  const padsByNote = new Map(pads.map((pad) => [pad.dataset.note, pad]));
  const notes = [...padsByNote.keys()];
  let phase = 'closed';
  let pattern = [];
  let roundIndex = 0;
  let answerIndex = 0;
  let cueTimer;
  let litPad;

  function showPhase(next, message) {
    phase = next;
    dialog.dataset.phase = next;
    status.textContent = message;
    for (const pad of pads) pad.setAttribute('aria-disabled', String(next !== 'answer'));
    const label = CONTINUE_LABELS[next];
    continueButton.hidden = !label;
    continueButton.textContent = label ?? '';
    if (label) continueButton.focus({ preventScroll: true });
  }

  function clearFlash() {
    litPad?.classList.remove('carillon-lit');
    litPad = null;
  }

  function preview(index) {
    const length = ROUND_LENGTHS[roundIndex];
    if (index === length) {
      showPhase('answer', `Round ${roundIndex + 1} of ${ROUND_LENGTHS.length}. Repeat the ${length} notes.`);
      return;
    }
    const note = pattern[index];
    litPad = padsByNote.get(note);
    litPad.classList.add('carillon-lit');
    cueTimer = setTimeout(() => {
      clearFlash();
      cueTimer = setTimeout(() => preview(index + 1), GAP_MS);
    }, FLASH_MS);
    audio.playCarillonNote(note);
  }

  function startRound() {
    answerIndex = 0;
    showPhase('watch', `Round ${roundIndex + 1} of ${ROUND_LENGTHS.length}. Watch the bells.`);
    pads[0].focus({ preventScroll: true });
    preview(0);
  }

  function startRun() {
    pattern = Array.from({ length: ROUND_LENGTHS.at(-1) }, () => notes[Math.floor(random() * notes.length)]);
    roundIndex = 0;
    startRound();
  }

  function start() {
    if (dialog.open) return;
    dialog.showModal();
    onToggle(true);
    startRun();
  }

  function close() {
    if (!dialog.open) return;
    clearTimeout(cueTimer);
    clearFlash();
    audio.stopCarillonNote();
    pattern = [];
    showPhase('closed', '');
    dialog.close();
    onToggle(false);
  }

  for (const pad of pads) {
    pad.addEventListener('click', () => {
      if (phase !== 'answer') return;
      audio.playCarillonNote(pad.dataset.note);
      const expected = pattern[answerIndex];
      if (pad.dataset.note !== expected) {
        const rounds = roundIndex === 1 ? 'round' : 'rounds';
        showPhase('wrong', `Wrong note. Expected ${expected}. ${roundIndex} ${rounds} cleared.`);
        return;
      }
      answerIndex += 1;
      if (answerIndex !== ROUND_LENGTHS[roundIndex]) return;
      if (roundIndex + 1 === ROUND_LENGTHS.length) {
        showPhase('success', `Sequence matched. ${ROUND_LENGTHS.length} rounds cleared!`);
        report('carillon');
      } else {
        showPhase('round-passed', `Round ${roundIndex + 1} cleared.`);
      }
    });
  }

  continueButton.addEventListener('click', () => {
    if (phase === 'round-passed') {
      roundIndex += 1;
      startRound();
    } else if (phase === 'success' || phase === 'wrong') {
      startRun();
    }
  });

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
