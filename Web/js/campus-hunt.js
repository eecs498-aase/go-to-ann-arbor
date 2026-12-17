import { HuntState } from './campus-hunt-state.js';

export class CampusHunt {
  constructor(cm, map) {
    this.cm = cm; this.map = map; this.state = new HuntState();
    this.el = Object.fromEntries(['status', 'clue', 'hints', 'stamps', 'start', 'hint', 'marker', 'collect', 'restart', 'proximity', 'badge'].map(key => [key, document.getElementById(`hunt-${key}`)]));
    this.el.start.addEventListener('click', () => { this.state.start(); this.render(); });
    this.el.restart.addEventListener('click', () => { this.clearMarker(); this.state.start(); this.render(); });
    this.el.hint.addEventListener('click', () => { this.state.revealHint(); this.render(); });
    this.el.marker.addEventListener('click', () => {
      const stop = this.state.stop;
      if (!stop || this.state.hintLevel < 3) return;
      this.marker = { x: stop.x, z: stop.z, name: stop.name };
      this.map.waypoint = this.marker;
      document.getElementById('campus-hunt-panel').hidePopover();
      this.map.toggleFullMap(true);
    });
    this.el.collect.addEventListener('click', () => {
      if (this.state.collect(this.cm.getActiveEntity().position, this.cm.activeMode)) {
        this.clearMarker(); this.render();
      }
    });
    this.render();
  }
  clearMarker() {
    if (this.map.waypoint === this.marker) this.map.waypoint = null;
    this.marker = null;
  }
  render() {
    const s = this.state, stop = s.stop;
    this.el.status.textContent = s.completed ? 'Hunt complete! You collected all five stamps and earned the Ann Arbor Explorer badge.' : s.active ? `Stop ${s.index + 1} of ${s.stops.length}` : 'Discover Michigan traditions at five stops across campus and downtown. Explore by any mode, then collect each stamp on foot.';
    this.el.clue.textContent = stop?.clue ?? '';
    this.el.hints.replaceChildren(...(stop?.hints.slice(0, s.hintLevel) ?? []).map(hint => {
      const li = document.createElement('li'); li.textContent = hint; return li;
    }));
    this.el.stamps.textContent = s.active ? `Stamps: ${s.stops.slice(0, s.index).map(stop => stop.name).join(' · ') || 'None yet'}` : '';
    this.el.badge.hidden = !s.completed;
    this.el.start.hidden = s.active;
    this.el.restart.hidden = !s.active;
    this.el.hint.hidden = !stop;
    this.el.hint.disabled = !stop || s.hintLevel === stop.hints.length;
    this.el.marker.hidden = !stop || s.hintLevel < 3;
    this.el.collect.hidden = !stop;
    this.update();
  }
  update() {
    const ready = this.state.canCollect(this.cm.getActiveEntity().position, this.cm.activeMode);
    this.el.collect.disabled = !ready;
    const message = !this.state.stop ? '' : ready ? 'You found it! Collect your stamp.' : 'Approach the destination on foot to collect its stamp.';
    if (this.el.proximity.textContent !== message) this.el.proximity.textContent = message;
  }
}
