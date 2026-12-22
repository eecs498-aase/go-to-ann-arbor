// The enclosed walkways over streets on the medical campus. The city's survey has a building's outline and its roof's
// height and no more, so these three came out as solid blocks standing across the road: Glen Ave, which the North Campus
// race runs down (quest-race.js), Simpson Dr and E Hospital Dr. Each is drawn and collided with from `walkwayLift` up,
// and the street goes on under it. (Found by walking every street's centre line through the footprints. The only others
// are two of the hospital's own buildings over Washington Heights, which are no walkways.)
import { polygonContains } from './building-collision.js';

const CLEARANCE = 5.5;  // m over the street: a bus or the fire truck goes under
const TALLEST = 9;      // m: no walkway is taller than this, however high its roof
// a point on each, where the street's middle passes under it
export const WALKWAYS = [
  { street: 'Glen Ave', x: 1048, z: -407 },
  { street: 'Simpson Dr', x: 1462, z: -404 },
  { street: 'E Hospital Dr', x: 1641, z: -263 }
];

// How far over the ground the building `b` starts (m): 0 for one that stands on it
export function walkwayLift(b) {
  const over = WALKWAYS.some(({ x, z }) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ
    && b.polygons.some((p) => polygonContains(p, x, z)));
  return over ? Math.max(CLEARANCE, b.height - TALLEST) : 0;
}
