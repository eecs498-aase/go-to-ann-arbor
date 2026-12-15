// Branch Line in the game (design/branch-line.md): the objective line under the place name, and the glue between
// main.js and the story engine. main.js makes one with createBranchLine({ notice }), calls update(dt, cm) each
// frame and event('teleport') when the player teleports.
import { save, load } from '../../lamp-game.js';
import { loadAddressBook, findAddress } from '../city-map.js';
import { createStory } from './engine.js';
import { CELLIST } from './lines.js';

const SAVE_KEY = 'branch-line.cellist';

export function createBranchLine({ notice }) {
  // a hot reload (Lamp) makes a new one: take away the last run's line first
  document.getElementById('hud-objective')?.remove();
  const el = document.createElement('div');
  el.id = 'hud-objective';
  el.className = 'objective';
  el.hidden = true;
  document.querySelector('.hud-top-left')?.appendChild(el);

  const story = createStory({
    passenger: CELLIST,
    saved: load(SAVE_KEY),
    resolve: async (at) => findAddress(await loadAddressBook(), at.toLowerCase()),
    out: {
      objective: (text) => { el.hidden = !text; el.textContent = text || ''; },
      notice: (text, secs) => notice(text, secs),
      save: (progress) => save(SAVE_KEY, progress),
    },
  });
  story.start();

  return {
    update(dt, cm) {
      const ent = cm.getActiveEntity();
      if (!ent?.position) return;
      story.update(dt, { x: ent.position.x, z: ent.position.z, mode: cm.activeMode, speed: ent.speed ?? 0 });
    },
    event: (name) => story.event(name),
  };
}
