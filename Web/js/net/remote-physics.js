// Other players are solid (design.md §5.4): this player's car, bike, kayak or self bumps off theirs with the same
// contact solver traffic uses (vehicle-physics.js), and is heard and felt the same way.
//
// Each game moves only its own player, so a bump here moves only this player: the other player's game sees this
// player's car hit theirs and bounces them the same way. Each pair is solved twice, once on each side, and both
// sides agree. The other player is held to their line here, as traffic holds a police car coming at the player
// (traffic.js collideWithPlayer, `homing`), since a shove here would only be undone by their next frame.

import { vehicleContact, resolveVehicleContact, sweptVehicleContact } from '../vehicle-physics.js';

// what's solid against what: on the ground, and on the water (no mid-air collisions, no trains)
const GROUND = new Set(['person', 'golf', 'fishing', 'swing', 'car', 'cyclist']);
const WATER = new Set(['kayak', 'motorboat']);
const SIZE = { // half width, half length (m), mass (kg): as traffic.js sizes the player (sensePlayer)
  person: [0.32, 0.32, 80], cyclist: [0.35, 0.85, 95], car: [0.86, 2.18, 1600],
  kayak: [0.35, 2.1, 110], motorboat: [0.95, 2.6, 900]
};
const sizeOf = (mode) => SIZE[mode === 'golf' || mode === 'fishing' || mode === 'swing' ? 'person' : mode] || SIZE.person;
const STRUCK = 3.5; // m/s: a car this fast into someone on foot or on a bike knocks them down (traffic.js)
const CYCLIST_STRUCK = 6;

const a = {}, b = {}, hit = {};

export function createRemotePhysics({ controllerManager: cm, players }) {
  let prevX = null, prevZ = null;

  function sameWorld(mine, theirs) {
    return (GROUND.has(mine) && GROUND.has(theirs)) || (WATER.has(mine) && WATER.has(theirs));
  }

  // after this frame's own physics (controllers.js update) and the others' smoothed positions (remote-players.js)
  function step(dt) {
    const mode = cm.activeMode, pe = cm.getActiveEntity?.();
    if (!pe?.position || pe.fallen || pe.train) { prevX = prevZ = null; return; }
    const px = prevX ?? pe.position.x, pz = prevZ ?? pe.position.z;
    for (const p of players.values()) {
      const s = p.body;
      if (!s || p.leftAt !== null || !sameWorld(mode, s.mode)) continue;
      if (Math.abs(pe.position.y - s.y) > 2.5) continue; // over or under them (a bridge, a roof)
      const [bw, bl, bm] = sizeOf(s.mode);
      const isCar = pe.type === 'car';
      a.halfW = isCar ? pe.boxW ?? 0.86 : sizeOf(mode)[0];
      a.halfL = isCar ? pe.boxL ?? 2.18 : sizeOf(mode)[1];
      const reach = a.halfW + a.halfL + bw + bl + 1;
      if (Math.abs(pe.position.x - s.x) > reach + Math.abs(s.x - s.prevX) + Math.abs(pe.position.x - px)) continue;
      if (Math.abs(pe.position.z - s.z) > reach + Math.abs(s.z - s.prevZ) + Math.abs(pe.position.z - pz)) continue;

      const heading = pe.heading || 0;
      a.x = pe.position.x; a.z = pe.position.z; a.prevX = px; a.prevZ = pz;
      a.sin = Math.sin(heading); a.cos = Math.cos(heading);
      a.mass = pe.mass ?? (isCar ? (pe.bike ? pe.drive?.mass || 300 : 1700) : sizeOf(mode)[2]);
      a.vx = a.sin * (pe.speed || 0) + (pe.vx || 0);
      a.vz = a.cos * (pe.speed || 0) + (pe.vz || 0);
      a.angularVel = isCar ? pe.angularVel || 0 : 0;

      b.x = s.x; b.z = s.z; b.prevX = s.prevX; b.prevZ = s.prevZ;
      b.sin = Math.sin(s.yaw); b.cos = Math.cos(s.yaw);
      b.halfW = bw; b.halfL = bl; b.mass = bm;
      // (their velocity from how they moved: the frame's speed has no sign, and they may be reversing)
      b.vx = s.vx; b.vz = s.vz; b.angularVel = 0;

      if (!sweptVehicleContact(a, b, hit) && !vehicleContact(a, b, hit)) continue;
      const theirComing = b.vx * hit.nx + b.vz * hit.nz;
      const speed = resolveVehicleContact(a, b, hit);
      // out of them, all the way: they hold their line
      pe.position.x = hit.ax + hit.nx * hit.depth;
      pe.position.z = hit.az + hit.nz * hit.depth;
      if (pe.mesh) { pe.mesh.position.x = pe.position.x; pe.mesh.position.z = pe.position.z; }
      if (speed <= 0) continue;
      pe.speed = a.vx * a.sin + a.vz * a.cos;
      if (isCar) {
        pe.vx = a.vx - a.sin * pe.speed;
        pe.vz = a.vz - a.cos * pe.speed;
        pe.angularVel = a.angularVel;
        const kick = Math.min(12, hit.impulse / a.mass);
        pe.pitchVel = (pe.pitchVel || 0) + (hit.nx * a.sin + hit.nz * a.cos) * kick * 0.16;
        pe.rollVel = (pe.rollVel || 0) - (hit.nx * a.cos - hit.nz * a.sin) * kick * 0.2;
        pe.heaveVel = (pe.heaveVel || 0) + Math.min(0.7, kick * 0.06);
      }
      // heard as a crash into a car (audio-system.js), at the point of contact
      if (pe.type !== 'person') {
        p.collisionBody ??= { type: s.mode === 'cyclist' ? 'cyclist' : 'car', x: 0, z: 0, yaw: 0, yawOffset: 0, _gy: 0 };
        Object.assign(p.collisionBody, { x: s.x, z: s.z, yaw: s.yaw, _gy: s.y });
        cm.reportCollision?.(pe, p.collisionBody, 'vehicle', hit.x, s.y + 0.58, hit.z, hit.nx, 0, hit.nz, speed);
      }
      // on foot or on a bike, and their car came at this player fast: knocked down, as traffic does it (main.js)
      if (s.mode === 'car' && theirComing > 3 && !pe.fallen) {
        if (mode === 'cyclist' && speed > CYCLIST_STRUCK) cm.throwRider?.(speed, hit.nx * speed, hit.nz * speed);
        else if (pe.type === 'person' && speed > STRUCK) cm.knockDown?.(hit.nx * speed * 1.1, 1.5 + speed * 0.2, hit.nz * speed * 1.1, 0, 0.6);
      }
    }
    prevX = pe.position.x; prevZ = pe.position.z;
  }

  return { step };
}
