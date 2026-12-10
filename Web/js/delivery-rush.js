// Delivery Rush (DELIVERY-RUSH.md): stop your car at the pickup spot on Main Street to pick up an order.
import { log } from '../lamp-game.js';

// Main St between William and Liberty: where the Teleport menu's "Main Street" lands (city-config.js mainst)
export const PICKUP = { x: -19.2, z: 112 };
const PICKUP_RADIUS = 12; // metres
const STOPPED_SPEED = 0.5; // metres a second
const WAIT = 1; // seconds stopped there

export class DeliveryRush {
  constructor({ cm, notice }) {
    this.cm = cm;
    this.notice = notice;
    this.carrying = false; // an order is in the car
    this.waited = 0;
  }

  update(dt) {
    if (this.carrying) return;
    const car = this.cm.entities.car;
    const there = this.cm.activeMode === 'car'
      && Math.hypot(car.position.x - PICKUP.x, car.position.z - PICKUP.z) < PICKUP_RADIUS
      && Math.abs(car.speed) < STOPPED_SPEED;
    this.waited = there ? this.waited + dt : 0;
    if (this.waited < WAIT) return;
    this.carrying = true;
    this.notice('Order picked up', 3);
    log('[delivery] order picked up');
  }
}
