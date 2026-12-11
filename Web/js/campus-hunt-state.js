// Coordinates correspond to the modeled Diag M and the Union's State Street viewpoint.
export const DRAFT_STOPS = [
  {
    name: 'Block M on the Diag', x: 843, z: 300.5,
    clue: 'They say one step here before your first blue book can put your grade in jeopardy.',
    hints: ['This superstition involves your first blue book exam.', 'Search the Central Campus Diag.', 'Find the bronze Block M in the paving. Stand beside it to collect your stamp.'],
  },
  {
    name: 'Michigan Union', x: 648, z: 470,
    clue: 'Find the campus gathering place where a future president challenged students to serve the world.',
    hints: ['John F. Kennedy spoke here in 1960 about serving abroad.', 'Look along State Street, southwest of the Diag.', 'Visit the Michigan Union. Collect your stamp from the State Street side.'],
  },
];

export class HuntState {
  constructor(stops = DRAFT_STOPS) { this.stops = stops; this.restart(); }
  restart() { this.active = false; this.index = 0; this.hintLevel = 0; }
  start() { this.restart(); this.active = true; }
  get completed() { return this.active && this.index === this.stops.length; }
  get stop() { return this.active ? this.stops[this.index] : null; }
  revealHint() {
    if (this.stop) this.hintLevel = Math.min(this.stop.hints.length, this.hintLevel + 1);
  }
  canCollect(position, mode) {
    return !!this.stop && mode === 'person' && Math.hypot(position.x - this.stop.x, position.z - this.stop.z) <= 8;
  }
  collect(position, mode) {
    if (!this.canCollect(position, mode)) return false;
    this.index++; this.hintLevel = 0;
    return true;
  }
}
