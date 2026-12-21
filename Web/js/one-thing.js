// One thing at a time. The features each start and stop themselves, from a menu, a key or a spot in town, and none of
// them knows of the others: a race, a delivery shift and a rider aboard could all be on at once. This looks at which
// are on, a few times a second, and when one starts while another was already on, the one before it is stopped.
//
// A session: { id, name, active(): is it on, stop(): end it as its own way out does, with?: ids that may run beside it }
export class OneThing {
  constructor(sessions, { stopped = () => {}, started = () => {}, every = 0.2 } = {}) {
    this.sessions = sessions;
    this.stopped = stopped; // (session stopped, the one it made way for)
    this.started = started; // (the session that just began)
    this.every = every;
    this.wait = 0;
    this.on = new Set();
  }

  get current() { return this.sessions.find((s) => this.on.has(s.id)) || null; }

  update(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = this.every;
    this.look();
  }

  look() {
    const now = this.sessions.filter((s) => s.active());
    // (the one that started since the last look has the floor; of two at the very same look, the later in the list)
    const fresh = now.filter((s) => !this.on.has(s.id)).at(-1);
    if (fresh) {
      for (const s of now) {
        if (s === fresh || fresh.with?.includes(s.id) || s.with?.includes(fresh.id)) continue;
        s.stop();
        this.stopped(s, fresh);
      }
      this.started(fresh);
    }
    // (read again: stopping one can end or start others)
    this.on = new Set(this.sessions.filter((s) => s.active()).map((s) => s.id));
  }
}
