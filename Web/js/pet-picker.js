const SAVE_KEY = 'equippedPet';

function bindPetPicker(popover, { load, save }) {
  const choices = [...popover.querySelectorAll('[data-pet]:enabled')];
  const status = popover.querySelector('[data-pet-status]');
  const unequip = popover.querySelector('[data-unequip-pet]');
  const saved = load(SAVE_KEY);
  let equipped = choices.find((button) => button.dataset.pet === saved) ?? null;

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
    status.textContent = equipped ? 'Choose a pet' : 'No pet equipped';
  }

  function select(button) {
    if (!save(SAVE_KEY, button?.dataset.pet ?? null)) {
      status.textContent = 'Could not save your pet choice';
      return;
    }
    equipped = button;
    render();
  }

  for (const button of choices) button.addEventListener('click', () => select(button));
  unequip.addEventListener('click', () => select(null));
  render();
}

export { bindPetPicker };
