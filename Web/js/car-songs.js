// js/car-songs.js — cars with a song of their own. Get into one and its radio plays that song and nothing else, on
// repeat (radio.js `song`), louder as the police close in, with a beat of its own style riding over it from three stars
// (chaos-beat.js). Each entry: which car it is (`is(look)`, a car's look as the controllers keep it) and its song.
//
// The first: the Michigan car, a U-M blue muscle coupe with the university fleet's maize badges on its doors (cars.js
// livery 2), parked in the lot stall nearest the Big House (claimSpecialSpots, called by parked-cars.js as it lays out
// the stalls). It plays "The Victors" (Louis Elbel, 1898), the Michigan fight song, in a 1914 recording (Victor 17672-A,
// public domain, from Wikimedia Commons), with a marching band's drumline over it in a chase. Teleport → The Michigan
// Car puts the player on foot beside it.

import { log } from '../lamp-game.js';
import { carStyleCode } from './cars.js';
import { TELEPORT_LOCATIONS } from './city-config.js';

const MICHIGAN = { kind: 'muscle', hex: 0x00274c, style: carStyleCode({ livery: 2, metallic: 1, trim: 1, wheel: 2, plate: 1 }) };
// the Big House: Teleport → Michigan Stadium's arrival, on its west side by S Main St (city-config.js)
const BIG_HOUSE = { x: -175, z: 1450 };

const SONGS = {
  victors: { id: 'victors', title: 'Hail to the Victors', short: 'Victors', about: 'The Michigan car plays nothing else', url: 'assets/audio/the-victors-1914.m4a', beat: 'march' }
};

const CAR_SONGS = [
  { id: 'michigan', name: 'The Michigan Car', is: (look) => look?.kind === MICHIGAN.kind && look.hex === MICHIGAN.hex && ((look.style ?? 0) & 7) === 2, song: SONGS.victors }
];

// the song the car with this look plays, or null for the radio as usual
function songFor(look) {
  return look ? CAR_SONGS.find((c) => c.is(look))?.song ?? null : null;
}

// where the Michigan car was parked this play ({ x, z, yaw }), once the stalls are laid out
let michiganSpot = null;

// Called with every parked spot before the cars are made: the stall nearest the Big House (in a lot, not at the curb,
// on a driveway or up in a parking structure) becomes the Michigan car's
function claimSpecialSpots(spots) {
  let best = null, bestD = 600 * 600;
  for (const s of spots) {
    if (s.kind || s.deck || (s.y || 0) > 0.5 || s.street || s.driveway || s.rig || s.charge) continue;
    const d = (s.x - BIG_HOUSE.x) ** 2 + (s.z - BIG_HOUSE.z) ** 2;
    if (d < bestD) { bestD = d; best = s; }
  }
  if (!best) { log('[michigan car] no lot stall near the Big House'); return; }
  Object.assign(best, { kind: MICHIGAN.kind, hex: MICHIGAN.hex, style: MICHIGAN.style, special: 'michigan' });
  // the stalls either side left empty, a showroom's space round it, so Teleport's spot beside its door is clear
  for (let i = spots.length - 1; i >= 0; i--) {
    const o = spots[i];
    if (o !== best && Math.hypot(o.x - best.x, o.z - best.z) < 4.2) spots.splice(i, 1);
  }
  michiganSpot = { x: best.x, z: best.z, yaw: best.yaw || 0 };
  // Teleport → The Michigan Car: on foot beside its door, facing it
  const sx = best.x + Math.cos(michiganSpot.yaw) * 2.6, sz = best.z - Math.sin(michiganSpot.yaw) * 2.6;
  TELEPORT_LOCATIONS.michigancar = { x: sx, z: sz, heading: Math.atan2(best.x - sx, best.z - sz), lookUp: 0, foot: true };
  log(`[michigan car] parked at (${best.x.toFixed(1)}, ${best.z.toFixed(1)}), ${Math.round(Math.sqrt(bestD))} m from the Big House`);
}

const getMichiganSpot = () => michiganSpot;

export { CAR_SONGS, MICHIGAN, songFor, claimSpecialSpots, getMichiganSpot };
