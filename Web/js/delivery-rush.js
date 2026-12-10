// Delivery Rush (DELIVERY-RUSH.md): stop your car at the pickup spot on Main Street to pick up an order, then drive it
// to the drop-off the GPS route leads to.
import { log, random } from '../lamp-game.js';
import { TELEPORT_LOCATIONS } from './city-config.js';

// Main St between William and Liberty: where the Teleport menu's "Main Street" lands (city-config.js mainst)
export const PICKUP = { x: -19.2, z: 112 };
const PICKUP_RADIUS = 12; // metres
const STOPPED_SPEED = 0.5; // metres a second
const WAIT = 1; // seconds stopped there
const DROPOFF_RADIUS = 25; // metres, as near as the map's own route ends (city-map.js update)
// each where the Teleport menu lands for it
const DROPOFFS = [['Kerrytown', 'kerrytown'], ['Michigan Union', 'union'], ['Amtrak Station', 'amtrak'], ['Michigan Stadium', 'stadium']]
  .map(([name, id]) => ({ name, x: TELEPORT_LOCATIONS[id].x, z: TELEPORT_LOCATIONS[id].z }));

export class DeliveryRush {
  constructor({ cm, notice, setRoute }) {
    this.cm = cm;
    this.notice = notice;
    this.setRoute = setRoute; // puts the GPS route on the maps
    this.dropoff = null; // where the order in the car is going
    this.waited = 0;
  }

  update(dt) {
    const car = this.cm.entities.car;
    if (this.dropoff) { this.deliver(car); return; }
    const there = this.cm.activeMode === 'car'
      && Math.hypot(car.position.x - PICKUP.x, car.position.z - PICKUP.z) < PICKUP_RADIUS
      && Math.abs(car.speed) < STOPPED_SPEED;
    this.waited = there ? this.waited + dt : 0;
    if (this.waited < WAIT) return;
    this.pickUp();
  }

  pickUp() {
    this.waited = 0;
    this.dropoff = DROPOFFS[Math.floor(random() * DROPOFFS.length)];
    this.setRoute({ ...this.dropoff });
    this.notice(`Order picked up · Deliver to ${this.dropoff.name}`, 3);
    log(`[delivery] order picked up for ${this.dropoff.name}`);
  }

  deliver(car) {
    if (this.cm.activeMode !== 'car') return;
    if (Math.hypot(car.position.x - this.dropoff.x, car.position.z - this.dropoff.z) >= DROPOFF_RADIUS) return;
    this.notice(`Delivered to ${this.dropoff.name}`, 3);
    log(`[delivery] delivered to ${this.dropoff.name}`);
    this.setRoute(null);
    this.dropoff = null;
  }
}
