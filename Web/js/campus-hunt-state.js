// Stamp points sit beside existing models; the Dude uses the surveyed building footprint.
export const HUNT_STOPS = [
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
  {
    name: 'Burton Memorial Tower', x: 811, z: 22,
    clue: 'I mark the hours above campus, but my voice comes from bells.',
    hints: ['Look for a clock tower with a carillon.', 'Search Ingalls Mall, north of the Diag.', 'Find Burton Memorial Tower. Collect your stamp beside its east wall.'],
  },
  {
    name: 'Duderstadt Center (the Dude)', x: 2698, z: -1228,
    clue: 'My nickname sounds like a person, but North Campus knows me as a place to create and study.',
    hints: ['Students call this center “the Dude.”', 'Travel to North Campus and look near the central campus buildings.', 'Find Duderstadt Center, labeled “UM Dunderstadt Center” in the game. Collect your stamp outside the south side of the main building.'],
  },
  {
    name: 'Michigan Theater', x: 541, z: 40,
    clue: 'Leave campus for a marquee where Ann Arbor’s stories light up the screen.',
    hints: ['This historic venue shows films and hosts performances.', 'Search East Liberty Street near State Street, west of campus.', 'Find Michigan Theater. Collect your stamp across Liberty Street from its marquee.'],
  },
];

export class HuntState {
  constructor(stops = HUNT_STOPS) { this.stops = stops; this.restart(); }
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
