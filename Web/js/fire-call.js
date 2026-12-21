// Fire calls: a parked car alight somewhere across town, and you in the fire truck. It puts together two students'
// features that never met: the engine and its water cannon (#19, mbrizzio) and what a crash does to a car (#80,
// VamanR06), whose burning cars nothing could put out. A call picks a car on a street a few blocks off and sets it
// burning on a long fuse; get there with the siren on and hold the water on it before it goes up.
// Any other car you find on fire can be put out the same way, call or no call, and pays the same.
import { log } from '../lamp-game.js';
import { MAX_RANGE, aimAtGround, segmentCapsuleHit } from './firetruck-water.js';
import { report } from './game-events.js';

const NEAR = 300, FAR = 850; // metres off a call is
const FUSE = 130; // seconds till it goes up
const REACH = 3.4; // how near the water's line must pass a burning car's middle

export class FireCall {
  // cm; parkedCars (ignite, alight, douse, around); groundHeight; notice; map (its waypoint); truck(): puts the player in
  // the engine; placeName(x, z)
  constructor({ cm, parkedCars, groundHeight, notice, map, truck, placeName }) {
    Object.assign(this, { cm, parkedCars, groundHeight, notice, map, truck, placeName });
    this.car = null;
    this.list = [];
  }

  get active() { return !!this.car; }
  get where() { return this.car ? { x: this.car.x, z: this.car.z, label: this.street } : null; }
  get left() { return this.car?.dmg ? Math.max(0, Math.ceil(this.car.dmg.fuse)) : 0; }

  start() {
    if (this.active) return;
    const p = this.cm.getActiveEntity().position;
    // (a car parked on a street, so there's a way to it)
    const cars = this.parkedCars.around(p.x, p.z, FAR, this.list).filter((c) => c.street && !c.deck && !c.dmg && Math.hypot(c.x - p.x, c.z - p.z) > NEAR);
    this.list = [];
    if (!cars.length) { this.notice('All quiet here. Try again nearer town', 3); return; }
    const c = cars[Math.floor(Math.random() * cars.length)];
    this.truck();
    this.parkedCars.ignite(c, FUSE);
    this.car = c;
    this.street = this.placeName(c.x, c.z);
    this.map.waypoint = { x: c.x, z: c.z, name: `Fire on ${this.street}`, fire: true };
    this.notice(`Car fire on ${this.street}. L for the siren, Z for the water`, 5);
    log(`[fire call] a ${c.kind} on ${this.street}, ${Math.round(Math.hypot(c.x - p.x, c.z - p.z))} m off`);
  }

  // over, by whatever way: the route let go, the fire left to burn if it hasn't been put out
  stop() {
    if (this.map.waypoint?.fire) this.map.waypoint = null;
    this.car = null;
  }

  // each frame; `water`: { origin, direction } of the cannon while it's on, else null
  update(dt, water) {
    if (water) {
      const along = aimAtGround(water.origin, water.direction);
      for (const c of this.parkedCars.alight()) {
        const at = { x: c.x, y: this.groundHeight(c.x, c.z) + 0.8, z: c.z, radius: REACH };
        if (segmentCapsuleHit(water.origin, along, MAX_RANGE + 2, at) < 0 || !this.parkedCars.douse(c, dt)) continue;
        const called = c === this.car;
        if (called) this.stop();
        this.notice(called ? 'Fire out. Nice work' : 'You put it out', 3);
        log(`[fire call] a ${c.kind} put out${called ? ', on the call' : ''}`);
        report('firecall', { called });
      }
    }
    const c = this.car;
    if (!c) return;
    if (c.gone || !c.dmg || c.dmg.blown || c.dmg.fuse < 0) {
      this.notice('Too late: it went up', 3);
      this.stop();
    }
  }
}
