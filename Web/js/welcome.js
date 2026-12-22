// The first visit's card: what this is, in three lines, and the way to the first thing to do. The game is held still
// behind it. It took over from a tour of the toolbar's buttons, which said where things were but not what to do.
export function showWelcome({ total, freeze, done }) {
  const back = document.getElementById('welcome');
  back.querySelector('[data-total]').textContent = total;
  const lead = back.querySelector('[data-welcome="lead"]'), free = back.querySelector('[data-welcome="free"]');
  const listening = new AbortController(), on = { signal: listening.signal };
  const close = (led) => {
    listening.abort();
    back.hidden = true;
    freeze(false);
    done(led);
  };
  lead.addEventListener('click', () => close(true), on);
  free.addEventListener('click', () => close(false), on);
  // (Escape is Just drive around; the other keys are the card's while it's up, so Space presses its button and no more)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') close(false);
    if (e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
  }, { ...on, capture: true });
  back.hidden = false;
  freeze(true);
  lead.focus({ preventScroll: true });
}
