// Delivery Rush (DELIVERY-RUSH.md): stop your car at the pickup spot on Main Street to pick up an order, then drive it
// to the drop-off the GPS route leads to before the countdown runs out. The time left is the score, and the best is saved.
import { log, random, save, load } from '../lamp-game.js';
import { TELEPORT_LOCATIONS } from './city-config.js';
import { findRoute } from './city-map.js';

// Main St between William and Liberty: where the Teleport menu's "Main Street" lands (city-config.js mainst)
export const PICKUP = { x: -19.2, z: 112 };
const PICKUP_RADIUS = 12; // metres
const STOPPED_SPEED = 0.5; // metres a second
const WAIT = 1; // seconds stopped there
const DROPOFF_RADIUS = 25; // metres, as near as the map's own route ends (city-map.js update)
const BASE_TIME = 20; // seconds for any order,
const METRES_PER_SECOND = 10; // plus one for every 10 m of its route
const POINTS_PER_SECOND = 10; // for each whole second left on delivery
// each where the Teleport menu lands for it
const DROPOFFS = [['Kerrytown', 'kerrytown'], ['Michigan Union', 'union'], ['Amtrak Station', 'amtrak'], ['Michigan Stadium', 'stadium']]
  .map(([name, id]) => ({ name, x: TELEPORT_LOCATIONS[id].x, z: TELEPORT_LOCATIONS[id].z }));

// how far it is along the streets, in metres
function routeLength(from, to) {
  const pts = findRoute(from.x, from.z, to.x, to.z);
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return length;
}

export class DeliveryRush {
  constructor({ cm, notice, setRoute, getRoute }) {
    this.cm = cm;
    this.notice = notice;
    this.setRoute = setRoute; // puts the GPS route on the maps
    this.getRoute = getRoute; // and says where the one on them goes
    this.route = null; // the order's own
    this.dropoff = null; // where the order in the car is going
    this.waited = 0;
    this.timeLeft = 0; // seconds to deliver it in
    this.ready = true; // for an order: not again until the car has left the pickup spot
    this.best = load('deliveryBest') || 0; // the highest score for one delivery
    // the countdown, under the toolbar (style.css .delivery-timer)
    this.timer = document.createElement('div');
    this.timer.className = 'delivery-timer';
    document.body.appendChild(this.timer);
  }

  update(dt) {
    const car = this.cm.entities.car;
    if (this.dropoff) {
      this.deliver(car);
      if (this.dropoff) this.countDown(dt);
      // cleared or replaced on the map, or taken off by it on arriving without the car: put back
      if (this.dropoff && this.getRoute() !== this.route) this.setRoute(this.route);
      return;
    }
    const atPickup = Math.hypot(car.position.x - PICKUP.x, car.position.z - PICKUP.z) < PICKUP_RADIUS;
    if (!atPickup) this.ready = true;
    const there = this.ready && atPickup && this.cm.activeMode === 'car' && Math.abs(car.speed) < STOPPED_SPEED;
    this.waited = there ? this.waited + dt : 0;
    if (this.waited < WAIT) return;
    this.pickUp();
  }

  pickUp() {
    this.waited = 0;
    this.dropoff = DROPOFFS[Math.floor(random() * DROPOFFS.length)];
    this.route = { ...this.dropoff };
    this.setRoute(this.route);
    this.ready = false;
    this.timeLeft = BASE_TIME + routeLength(this.cm.entities.car.position, this.dropoff) / METRES_PER_SECOND;
    this.showTime();
    this.timer.classList.add('show');
    this.notice(`Order picked up · Deliver to ${this.dropoff.name}${this.best ? ` · Best ${this.best}` : ''}`, 3);
    log(`[delivery] order picked up for ${this.dropoff.name}, ${Math.ceil(this.timeLeft)} s to deliver it`);
  }

  deliver(car) {
    if (this.cm.activeMode !== 'car') return;
    if (Math.hypot(car.position.x - this.dropoff.x, car.position.z - this.dropoff.z) >= DROPOFF_RADIUS) return;
    const score = Math.floor(this.timeLeft) * POINTS_PER_SECOND;
    const isBest = score > this.best;
    if (isBest) { this.best = score; save('deliveryBest', score); }
    this.notice(`Delivered! ${score} points · ${isBest ? 'New best' : `Best ${this.best}`}`, 4);
    log(`[delivery] delivered to ${this.dropoff.name} for ${score} points, best ${this.best}`);
    this.end();
  }

  countDown(dt) {
    this.timeLeft -= dt;
    if (this.timeLeft > 0) { this.showTime(); return; }
    this.notice("Time's up", 3);
    log(`[delivery] time ran out on the way to ${this.dropoff.name}`);
    this.end();
  }

  // minutes and seconds, red for the last 10
  showTime() {
    const s = Math.ceil(this.timeLeft);
    const text = `${this.dropoff.name} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (this.timer.textContent !== text) this.timer.textContent = text;
    this.timer.classList.toggle('low', s <= 10);
  }

  // a teleport or Reset game loses the order: true if there was one
  cancel() {
    if (!this.dropoff) return false;
    this.notice('Order cancelled', 3);
    log(`[delivery] order for ${this.dropoff.name} cancelled`);
    this.end();
    return true;
  }

  // the order is over, delivered or not
  end() {
    this.setRoute(null);
    this.dropoff = null;
    this.timer.classList.remove('show');
  }
}
