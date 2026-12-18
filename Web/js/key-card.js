// The keys card: what each key does, for the way the player is travelling now, on the left of the screen. In the
// Apache it adds the weapons' and the radar's keys, each with what it's set to now (the weapon chosen, the burst, the
// radar's mode). / (or a click on its title) folds it to its title and opens it again, remembered between visits. It
// stands aside for a controller or a touch screen (style.css), whose buttons the hint bar and the touch controls name,
// and for the clean view [H] (it's in the HUD). While it's open the hint bar along the bottom (main.js), which names some
// of the same keys, stands aside (body.key-card-open, style.css).
//
// main.js makes it (createKeyCard) and calls update() each frame with what it shows; the card is rebuilt only when that
// changes.

const STORE = 'keyCardOpen';

// a key's code as its cap reads
const CAPS = {
  Space: 'Space', Tab: 'Tab', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Slash: '/', ShiftLeft: 'Shift',
  Enter: 'Enter', Semicolon: ';', Escape: 'Esc'
};
const cap = (code) => CAPS[code] ?? code.replace(/^Key/, '').replace(/^Digit/, '');

// [keys, what they do]: a key's code, or any other text for a cap of its own ('Drag', 'Click')
const MODES = {
  person: [[['KeyW', 'KeyS'], 'Walk'], [['KeyA', 'KeyD'], 'Turn'], [['Space'], 'Jump'], [['KeyR'], 'Music']],
  car: [[['KeyW', 'KeyS'], 'Gas · Brake'], [['KeyA', 'KeyD'], 'Steer'], [['Space'], 'Handbrake'], [['KeyB'], 'Horn'],
    [['KeyL'], 'Siren'], [['KeyR'], 'Radio'], [['KeyX'], 'Look back']],
  train: [[['KeyW'], 'Throttle'], [['KeyS'], 'Brake · Back up'], [['Space'], 'Emergency brake'], [['KeyB'], 'Horn'],
    [['KeyX'], 'Look back']],
  cyclist: [[['KeyW', 'KeyS'], 'Pedal · Brake'], [['KeyA', 'KeyD'], 'Steer'], [['Space'], 'Brake'], [['KeyB'], 'Bell'],
    [['KeyX'], 'Look back']],
  helicopter: [[['KeyW', 'KeyS'], 'Nose down · up'], [['KeyA', 'KeyD'], 'Turn'], [['Space', 'KeyE'], 'Climb'],
    [['KeyQ', 'KeyC'], 'Descend']],
  plane: [[['KeyW', 'KeyS'], 'Throttle'], [['KeyA', 'KeyD'], 'Turn'], [['Space', 'KeyE'], 'Pull up'],
    [['KeyQ', 'KeyC'], 'Nose down']],
  kayak: [[['KeyW', 'KeyS'], 'Paddle'], [['KeyA', 'KeyD'], 'Turn']],
  motorboat: [[['KeyW', 'KeyS'], 'Throttle'], [['KeyA', 'KeyD'], 'Steer']],
  golf: [[['KeyA', 'KeyD'], 'Aim'], [['Space'], 'Hold, let go: swing']],
  fishing: [[['KeyA', 'KeyD'], 'Aim'], [['Space'], 'Cast · Reel'], [['KeyW', 'KeyS'], 'Bait']],
  swing: [[['KeyW', 'KeyS'], 'Pump']]
};
const TITLES = {
  person: 'On foot', car: 'Driving', train: 'Train', cyclist: 'Bike', helicopter: 'Flying', plane: 'Airplane',
  kayak: 'Paddling', motorboat: 'Motorboat', golf: 'Golf', fishing: 'Fishing', swing: 'Swing'
};

const RADAR_MODES = { gtm: 'GTM ground', atm: 'ATM air', off: 'Off' };

function sections({ mode, getOut, apache, camera }) {
  const out = [{ title: TITLES[mode] || 'Keys', rows: [...(MODES[mode] || [])] }];
  if (getOut) out[0].rows.push([['KeyF'], getOut]);
  // the Apache's weapons and radar (apache-weapons.js readout), with what each is set to
  if (apache) {
    if (apache.missiles?.spikeCam?.active) {
      out.push({ title: 'Spike NLOS cam', rows: [
        [['Drag'], 'Steer missile'],
        [['KeyW', 'KeyS', 'KeyA', 'KeyD'], 'Fine steer'],
        [['Click', 'KeyK'], 'Optical lock'],
        [['Semicolon'], 'Resume Auto'],
        [['Escape'], 'Back to Apache']
      ] });
    } else {
      const unit = apache.weapon === 'gun' ? 'rds' : apache.weapon === 'hydra' ? 'rkt' : '';
      const modeLabel = apache.weapon === 'gun' ? 'Burst' : apache.weapon === 'hydra' ? 'Salvo' : 'Mode';
      const modeVal = (apache.weapon === 'gun' || apache.weapon === 'hydra') ? `${apache.quantity} ${unit}`.trim() : (apache.submode || '');
      const laseVal = !apache.laser ? 'Off' : apache.laserTrack?.blocked ? 'Blocked' : apache.laserTrack?.tracking ? 'Track' : 'On';
      out.push({ title: 'Apache weapons', rows: [
        [['Tab'], 'Weapon', apache.name],
        [['KeyK', 'Click'], 'Fire'],
        [['R-Click', 'Enter'], 'Quick lock'],
        [['BracketLeft', 'BracketRight'], modeLabel, modeVal],
        [['KeyP'], 'Laser', laseVal],
        [['KeyJ'], 'Flares', String(apache.flares ?? 0)],
        [['Backslash'], 'Loadout (landed)', apache.loadout]
      ] });
      out.push({ title: 'Radar', rows: [
        [['KeyU'], 'Mode', RADAR_MODES[apache.radar?.mode] ?? 'Off'],
        [['KeyZ'], 'Next target']
      ] });
    }
  }
  out.push({ title: 'View', rows: [
    [['Drag'], apache ? 'Look · Aim' : 'Look around'],
    [['Digit6', 'Digit7', 'Digit8'], camera === 'pov' && apache ? 'Chase · Low · Cockpit' : 'Chase · Low · 1st person'],
    [['KeyV'], 'Next camera'],
    [['KeyH'], 'Hide HUD']
  ] });
  return out;
}

function createKeyCard(el) {
  if (!el) return { update() {}, toggle() {} };
  let open = true;
  try { open = localStorage.getItem(STORE) !== '0'; } catch { /* (storage off: open) */ }
  let shown = '';
  let last = null;

  const head = document.createElement('button');
  head.type = 'button';
  head.className = 'key-card-head';
  head.addEventListener('click', () => toggle());
  const body = document.createElement('div');
  body.className = 'key-card-body';
  el.replaceChildren(head, body);

  function toggle() {
    open = !open;
    try { localStorage.setItem(STORE, open ? '1' : '0'); } catch { /* (not kept) */ }
    shown = '';
    if (last) update(last);
  }

  // (a key's cap, or the mouse's: 'Drag', 'Click')
  function keycap(k) {
    const kbd = document.createElement('kbd');
    const mouse = k === 'Drag' || k === 'Click' || k === 'R-Click';
    kbd.textContent = mouse ? k : cap(k);
    if (mouse) kbd.className = 'key-card-mouse';
    return kbd;
  }

  // `what`: { mode, getOut (F's words, or ''), apache (apache-weapons.js readout while it's up, or null), camera }
  function update(what) {
    last = what;
    const list = sections(what);
    const key = (open ? '1' : '0') + JSON.stringify(list);
    if (key === shown) return;
    shown = key;
    el.classList.toggle('folded', !open);
    document.body.classList.toggle('key-card-open', open);
    head.replaceChildren(keycap('Slash'), Object.assign(document.createElement('span'), { textContent: 'Keys' }));
    head.setAttribute('aria-expanded', String(open));
    if (!open) { body.replaceChildren(); return; }
    body.replaceChildren(...list.map(({ title, rows }) => {
      const sec = document.createElement('section');
      const h = document.createElement('h3');
      h.textContent = title;
      sec.appendChild(h);
      for (const [keys, does, now] of rows) {
        const row = document.createElement('div');
        row.className = 'key-card-row';
        const caps = document.createElement('span');
        caps.className = 'key-card-keys';
        for (const k of keys) caps.appendChild(keycap(k));
        const words = document.createElement('span');
        words.className = 'key-card-does';
        words.textContent = does;
        row.append(caps, words);
        if (now) {
          const v = document.createElement('span');
          v.className = 'key-card-now';
          v.textContent = now;
          row.appendChild(v);
        }
        sec.appendChild(row);
      }
      return sec;
    }));
  }

  return { update, toggle };
}

export { createKeyCard };
