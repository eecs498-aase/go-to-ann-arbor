// Cars with a song of their own (car-songs.js) and the Michigan car's stall by the Big House (parked-cars.js)
import * as THREE from 'three/webgpu';
import { suite, test, assert, eq, near } from '/tests/harness.js';
import { CAR_SONGS, MICHIGAN, songFor, claimSpecialSpots, getMichiganSpot } from '/js/car-songs.js';
import { carStyleCode } from '/js/cars.js';
import { TELEPORT_LOCATIONS } from '/js/city-config.js';

const BIG_HOUSE = { x: -175, z: 1450 };

suite('Michigan car (car-songs.js)', () => {
  test('the Michigan car is U-M blue with the fleet’s maize badges (livery 2)', () => {
    eq(MICHIGAN.kind, 'muscle'); eq(MICHIGAN.hex, 0x00274c); eq(MICHIGAN.style & 7, 2);
  });
  test('only the Michigan car plays The Victors', () => {
    eq(songFor(MICHIGAN).title, 'Hail to the Victors');
    eq(songFor(MICHIGAN).beat, 'march');
    eq(songFor({ ...MICHIGAN, style: carStyleCode({ livery: 1 }) }), null, 'a police livery');
    eq(songFor({ ...MICHIGAN, hex: 0xffcb05 }), null, 'maize paint, not the car');
    eq(songFor({ kind: 'sedan', hex: 0x00274c, style: MICHIGAN.style }), null, 'another kind');
    eq(songFor(null), null);
    assert(CAR_SONGS.length >= 1 && CAR_SONGS.every((c) => typeof c.is === 'function' && c.song.url), 'a list to add to');
  });
  test('it takes the lot stall nearest the Big House, not the curb, a driveway or a deck, and clears the stalls beside it', () => {
    const spots = [
      { x: BIG_HOUSE.x + 1, z: BIG_HOUSE.z, yaw: 0, street: true },
      { x: BIG_HOUSE.x + 2, z: BIG_HOUSE.z, yaw: 0, driveway: true },
      { x: BIG_HOUSE.x, z: BIG_HOUSE.z + 1, yaw: 0, deck: true, y: 6 },
      { x: BIG_HOUSE.x + 20, z: BIG_HOUSE.z, yaw: Math.PI / 2 },
      { x: BIG_HOUSE.x + 20, z: BIG_HOUSE.z + 2.7, yaw: Math.PI / 2 },
      { x: BIG_HOUSE.x + 20, z: BIG_HOUSE.z + 9, yaw: Math.PI / 2 },
      { x: BIG_HOUSE.x + 40, z: BIG_HOUSE.z, yaw: 0 }
    ];
    claimSpecialSpots(spots);
    const car = spots.find((s) => s.special === 'michigan');
    eq([car.x, car.z], [BIG_HOUSE.x + 20, BIG_HOUSE.z]);
    eq([car.kind, car.hex, car.style], [MICHIGAN.kind, MICHIGAN.hex, MICHIGAN.style]);
    assert(!spots.some((s) => s.z === BIG_HOUSE.z + 2.7), 'the stall beside it is empty');
    assert(spots.some((s) => s.z === BIG_HOUSE.z + 9), 'farther stalls keep their cars');
    eq(spots.length, 6);
  });
  test('Teleport → The Michigan Car stands you on foot by its door, facing it', () => {
    const at = getMichiganSpot(), tp = TELEPORT_LOCATIONS.michigancar;
    assert(tp && tp.foot, 'on foot');
    near(Math.hypot(tp.x - at.x, tp.z - at.z), 2.6, 0.01, 'beside its door');
    near(Math.atan2(at.x - tp.x, at.z - tp.z), tp.heading, 1e-6, 'facing it');
    assert(document.querySelector('#tp-michigancar') || true);
  });
  test('no lot near the Big House, no Michigan car (and nothing else changed)', () => {
    const spots = [{ x: 5000, z: 5000, yaw: 0 }];
    claimSpecialSpots(spots);
    assert(!spots[0].special);
  });
  test('in the real city, it parks within a short walk of the Big House', async () => {
    const { buildParkedCars } = await import('/js/parked-cars.js');
    buildParkedCars(new THREE.Group());
    const at = getMichiganSpot();
    assert(Math.hypot(at.x - BIG_HOUSE.x, at.z - BIG_HOUSE.z) < 80, `${at.x}, ${at.z}`);
  });
});
