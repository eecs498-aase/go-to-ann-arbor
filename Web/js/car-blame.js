// When a car touches another: how it's pushed off one it's overlapping, and whose doing the damage is (controllers.js for
// the player's car and the parked ones, traffic.js, parked-cars.js, and main.js for what blows up).

const NUDGE = 2;           // m/s: the most a car is moved off at for being overlapped
const DRIVING = 2;         // m/s: a player's car slower than this was run into, and didn't do the running

// How much faster a car at speed `v` (m/s, along the way out) must go to slide off one it's overlapping by `depth` m.
// Never more than a nudge in all: a car put down right on top of a parked one (a saved place, a teleport) used to fling
// it down the row at 90 mph, and it blew up.
export function nudgeOff(v, depth, share = 1) {
  return Math.max(0, Math.min(NUDGE, depth * share * 20) - v);
}

// Whose doing a car's damage is: the player's (`mine`), if they drove into it or it was hurt by something that was. A
// car that goes up is only on the player's record, and on their bucket list, if it's theirs (main.js onBlast).
export function blame(d, mine) { if (d && mine) d.mine = true; return d; }
export const drove = (vx, vz) => Math.hypot(vx, vz) > DRIVING;
