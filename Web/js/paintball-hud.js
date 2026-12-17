export function createPaintballHud(index, slots, colors, actions) {
  const root = document.createElement('div');
  root.className = 'paintball-hud';
  root.dataset.player = index + 1;
  const status = document.createElement('div');
  status.className = 'paintball-status';
  status.setAttribute('aria-live', 'polite');
  const crosshair = document.createElement('div');
  crosshair.className = 'paintball-reticle';
  crosshair.setAttribute('aria-hidden', 'true');
  const wheel = document.createElement('div');
  wheel.className = 'paintball-wheel';
  wheel.setAttribute('role', 'group');
  wheel.setAttribute('aria-label', 'Equipment wheel');
  const button = (parent, name, activate) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = name;
    el.addEventListener('click', activate);
    parent.append(el);
    return el;
  };
  const choices = slots.map((slot, i) => {
    const el = button(wheel, slot.name, () => actions.equip(i));
    el.className = 'paintball-choice';
    el.dataset.slot = i;
    return el;
  });
  const paint = button(wheel, '', actions.color);
  paint.className = 'paintball-color';
  const finish = button(wheel, 'Champion finish', actions.finish);
  finish.className = 'paintball-finish';
  finish.hidden = true;
  const touch = document.createElement('div');
  touch.className = 'paintball-touch';
  if (index === 0) {
    button(touch, 'Wheel', actions.wheel);
    button(touch, 'Aim', actions.aim);
    const fire = button(touch, 'Fire', () => {});
    fire.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fire.setPointerCapture?.(e.pointerId);
      actions.fire(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      fire.addEventListener(type, () => actions.fire(false));
    }
    fire.addEventListener('click', (e) => { if (!e.detail) actions.tap(); });
    button(touch, 'Dodge', actions.dodge).className = 'paintball-touch-dodge';
  }
  root.append(status, crosshair, wheel, touch);
  document.body.append(root);
  let lastStatus = '';
  let lastFists = false;
  let lastSelection = -1;
  let lastColor = -1;
  let lastFinish;
  return {
    update({ available, open, selected, color, aimed, aimHeld, equipped, fists, tagged, tags, feedback, engaged, finishUnlocked, championFinish }) {
      root.hidden = !available && !tagged;
      wheel.hidden = !open;
      status.hidden = open || (!equipped && !feedback && !tagged);
      crosshair.hidden = open || !aimed;
      touch.hidden = open || !available;
      touch.classList.toggle('equipped', !!equipped);
      touch.classList.toggle('aimed', !!aimHeld);
      touch.classList.toggle('fists', !!fists);
      if (index === 0 && lastFists !== !!fists) {
        lastFists = !!fists;
        touch.children[1].textContent = fists ? 'Heavy' : 'Aim';
        touch.children[2].textContent = fists ? 'Strike' : 'Fire';
      }
      crosshair.classList.toggle('hit', feedback === 'Tag!');
      const message = feedback || (tagged ? 'Tagged out · back in a moment'
        : equipped ? equipped.name + (engaged ? ' · ' + tags + '/3 tags' : '') : '');
      if (message !== lastStatus) { status.textContent = message; lastStatus = message; }
      if (open) {
        finish.hidden = !finishUnlocked;
        if (lastFinish !== championFinish) {
          lastFinish = championFinish;
          finish.setAttribute('aria-pressed', String(!!championFinish));
        }
        if (lastSelection !== selected) {
          lastSelection = selected;
          for (let i = 0; i < choices.length; i++) choices[i].setAttribute('aria-pressed', String(i === selected));
        }
        if (lastColor !== color) {
          lastColor = color;
          paint.textContent = colors[color].name;
          paint.style.setProperty('--paint-color', colors[color].css);
        }
      }
    },
    dispose() { root.remove(); }
  };
}
