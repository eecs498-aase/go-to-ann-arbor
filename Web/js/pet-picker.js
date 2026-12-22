import { report } from './game-events.js';

const SAVE_KEY = 'equippedPet';

function bindPetPicker(popover, { load, save, onEquip = () => {}, signal }) {
  const choices = [...popover.querySelectorAll('[data-pet]:enabled')];
  const status = popover.querySelector('[data-pet-status]');
  const unequip = popover.querySelector('[data-unequip-pet]');
  const saved = load(SAVE_KEY);
  let equipped = choices.find((button) => button.dataset.pet === saved) ?? null;
  let travel = null;
  let saveFailed = false;

  const indicators = document.querySelectorAll('[data-equipped-pet]');

  function render() {
    const name = equipped?.querySelector('.pop-name').textContent;
    for (const indicator of indicators) {
      indicator.hidden = !name;
      indicator.textContent = name ?? '';
      indicator.closest('button').setAttribute('aria-label', name ? `Pets, ${name} equipped` : 'Pets');
    }
    for (const button of choices) {
      const selected = button === equipped;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.querySelector('.pop-sub').hidden = !selected;
    }
    renderStatus();
  }

  function renderStatus() {
    const name = equipped?.querySelector('.pop-name').textContent;
    const message = saveFailed ? 'Could not save your pet choice'
      : !name ? 'No pet equipped'
      : travel === 'passenger' ? `${name} is in the passenger seat`
      : travel === 'waiting' ? `${name} will rejoin you on dry ground or in a passenger car`
      : travel === 'blocked' ? `${name} is waiting for a clear spot nearby`
      : travel === 'following' ? `${name} is following you`
      : 'Choose a pet';
    if (status.textContent !== message) status.textContent = message;
  }

  function select(button) {
    if (!save(SAVE_KEY, button?.dataset.pet ?? null)) {
      saveFailed = true;
      renderStatus();
      return;
    }
    equipped = button;
    saveFailed = false;
    travel = onEquip(button?.dataset.pet ?? null);
    if (button) report('pet', { pet: button.dataset.pet });
    render();
  }

  for (const button of choices) button.addEventListener('click', () => select(button), { signal });
  unequip.addEventListener('click', () => select(null), { signal });
  travel = onEquip(equipped?.dataset.pet ?? null);
  render();
  return (state) => {
    if (travel === state) return;
    travel = state;
    renderStatus();
  };
}

export { bindPetPicker };
