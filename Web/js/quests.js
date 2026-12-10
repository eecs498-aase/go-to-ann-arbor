// Quests: goals that send the player across town and know when they are done (QUESTS.md). A quest is a list of
// stops, each a landmark's id from city-config.js with the radius within which it counts. A stop is reached on the
// ground: flying over it doesn't count. First version: one quest of one stop, started from the console with
// `quests.start('campus')`.
import { log } from '../lamp-game.js';
import { LANDMARKS } from './city-config.js';
import { groundHeight } from './terrain.js';

const QUESTS = {
  campus: { name: 'Campus Welcome', stops: [{ id: 'burton', radius: 40 }] }
};
const MAX_HEIGHT = 5; // metres over the ground

export class QuestSystem {
  constructor({ notice }) {
    this.notice = notice;
    this.active = null; // { id, stop }
  }

  // The stop being headed for, with its landmark's name and place
  target() {
    if (!this.active) return null;
    const stop = QUESTS[this.active.id].stops[this.active.stop];
    const place = LANDMARKS.find((l) => l.id === stop.id);
    return place ? { ...stop, name: place.short, x: place.x, z: place.z } : null;
  }

  start(id) {
    if (!QUESTS[id]) return false;
    this.active = { id, stop: 0 };
    const to = this.target();
    log(`[quest] started ${id}: ${to?.name} at ${to?.x.toFixed(0)}, ${to?.z.toFixed(0)}`);
    this.notice(`${QUESTS[id].name}: go to ${to?.name}`, 4);
    return true;
  }

  // `position`: the player's, or their vehicle's
  update(position) {
    const to = this.target();
    if (!to) return;
    if (Math.hypot(position.x - to.x, position.z - to.z) > to.radius) return;
    if (position.y - groundHeight(position.x, position.z) > MAX_HEIGHT) return;
    const quest = QUESTS[this.active.id];
    log(`[quest] reached ${to.name}`);
    if (++this.active.stop < quest.stops.length) {
      this.notice(`Reached ${to.name}. Next: ${this.target().name}`, 4);
    } else {
      this.active = null;
      this.notice(`Quest complete: ${quest.name}`, 5);
    }
  }

  snapshot() { return this.active && { ...this.active }; }
  restore(s) { if (s && QUESTS[s.id]?.stops[s.stop]) this.active = { ...s }; }
}
