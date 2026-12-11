// Street Races: the tracks (feat-races/design.md §5). World metres in city-config.js's frame (x east, z south), heading 0
// facing south (+z). Heights come from groundHeight() when a track is used, so the file holds none.
// `medals` are the seconds a whole race must beat for each medal: set from the lap length at an average 27 / 22 / 18 m/s, so
// they want playtesting. A track's checkpoints are [x, z, gate width] in order, the last being the finish (= the start line). Print one from the
// road graph with `node --no-warnings feat-races/check-routes.mjs --emit <id>` and check them all with the same script
// without arguments.
export const RACE_TRACKS = [
  { id: 'downtown', name: 'Downtown Loop', laps: 3,
    // the glowing circle in free roam: Liberty Plaza, beside E Liberty St, a block from the start (design §4.1)
    spot: { x: 330, z: 24, radius: 3 },
    // S Main St between E Washington and E Liberty, facing south
    start: { x: -22.3, z: 111.9, heading: -0.037 },
    // along the centre, [x0, z0, x1, z1, half width]: the parked cars within are taken away while racing
    hide: [[-10, -197, -25, 189, 3.8], [-25, 189, 78, 195, 3.8], [78, 195, 350, 205, 3.8], [350, 205, 354, 124, 3.8], [354, 124, 363, -146, 3.8], [363, -146, 365, -166, 3.8], [365, -166, 369, -181, 3.8], [369, -181, -10, -197, 3.8]],
    medals: { gold: 170, silver: 208, bronze: 254 },
    checkpoints: [ // counter-clockwise: S Main St, E William St, S Division St (one-way north), E Huron St, back down Main St
      [-25.2, 189.2, 20.5],
      [99.6, 195.4, 16.4],
      [224.6, 199.8, 16.4],
      [349.5, 204.6, 15.7],
      [355.0, 75.9, 15],
      [359.3, -52.9, 15.7],
      [368.5, -181.2, 15.7],
      [242.4, -186.5, 22.5],
      [116.2, -191.7, 22.5],
      [-9.9, -197.3, 19.1],
      [-15.2, -68.5, 20.5],
      [-20.4, 60.4, 20.5],
      [-22.3, 111.9, 20.5],
    ] },
  { id: 'bighouse', name: 'Big House Circuit', laps: 3,
    // the stadium's E Stadium Blvd, just west of the start (design §5.2); counter-clockwise round the stadium
    spot: { x: -120, z: 1712.5, radius: 3 },
    start: { x: -70.0, z: 1711.1, heading: 1.610 },
    // along the centre, [x0, z0, x1, z1, half width]: the parked cars within are taken away while racing
    hide: [[-152, 1715, -1, 1708, 3.8], [-1, 1708, 101, 1713, 3.8], [101, 1713, 162, 1724, 3.8], [162, 1724, 218, 1737, 3.8], [218, 1737, 265, 1750, 3.8], [265, 1750, 279, 1710, 3.8], [279, 1710, 285, 1700, 3.8], [285, 1700, 304, 1677, 3.8], [304, 1677, 312, 1663, 3.8], [312, 1663, 315, 1654, 3.8], [315, 1654, 316, 1643, 3.8], [316, 1643, 314, 1624, 3.8], [314, 1624, 248, 1472, 3.8], [248, 1472, 242, 1466, 3.8], [242, 1466, 237, 1465, 3.8], [237, 1465, 187, 1466, 3.8], [187, 1466, 175, 1464, 3.8], [175, 1464, 169, 1459, 3.8], [169, 1459, 167, 1452, 3.8], [167, 1452, 165, 1390, 3.8], [165, 1390, 162, 1379, 3.8], [162, 1379, 156, 1365, 3.8], [156, 1365, 148, 1351, 3.8], [148, 1351, 110, 1305, 3.8], [110, 1305, 96, 1294, 3.8], [96, 1294, 75, 1290, 3.8], [75, 1290, 73, 1135, 3.8], [73, 1135, -150, 1144, 3.8], [-150, 1144, -159, 1330, 3.8], [-159, 1330, -152, 1715, 3.8]],
    medals: { gold: 197, silver: 237, bronze: 296 },
    checkpoints: [ // [x, z, gate width], the last is the finish
      [58.7, 1711.0, 22.5],
      [163.2, 1724.1, 22.5],
      [265.4, 1750.1, 22.5],
      [316.2, 1643.8, 12.5],
      [274.0, 1532.2, 12.5],
      [196.0, 1466.1, 12.5],
      [158.4, 1369.5, 12.5],
      [75.2, 1290.2, 12.5],
      [72.8, 1135.2, 12.5],
      [-38.7, 1139.8, 16.9],
      [-150.3, 1144.1, 20.9],
      [-156.2, 1258.1, 20.9],
      [-158.2, 1372.2, 20.9],
      [-156.4, 1486.3, 20.9],
      [-153.5, 1600.5, 20.9],
      [-152.1, 1714.6, 29.3],
      [-70.0, 1711.1, 25.9],
    ] },
  { id: 'campus', name: 'Central Campus', laps: 2,
    // S University Ave by State St, the Union's corner (design §5.3); clockwise round central campus
    spot: { x: 700, z: 521.4, radius: 3 },
    start: { x: 626.9, z: 165.0, heading: 0.024 },
    // along the centre, [x0, z0, x1, z1, half width]: the parked cars within are taken away while racing
    hide: [[626, 119, 634, 523, 3.8], [634, 523, 634, 605, 3.8], [634, 605, 432, 606, 3.8], [432, 606, 423, 26, 3.8], [423, 26, 624, 34, 3.8], [624, 34, 617, -172, 3.8], [617, -172, 922, -182, 3.8], [922, -182, 932, 108, 3.8], [932, 108, 728, 111, 3.8], [728, 111, 715, 118, 3.8], [715, 118, 626, 119, 3.8]],
    medals: { gold: 184, silver: 224, bronze: 271 },
    checkpoints: [ // [x, z, gate width], the last is the finish
      [628.6, 240.8, 15.7],
      [631.0, 362.3, 15.7],
      [633.3, 483.8, 15.7],
      [634.4, 605.3, 19.8],
      [533.2, 606.6, 12.5],
      [432.0, 606.3, 12.5],
      [430.2, 490.3, 12.5],
      [428.4, 374.2, 12.5],
      [426.9, 258.2, 12.5],
      [425.2, 142.1, 12.5],
      [423.2, 26.1, 12.5],
      [523.6, 30.4, 18.3],
      [624.1, 33.9, 18.3],
      [621.1, -69.0, 19.8],
      [616.7, -171.8, 20.5],
      [718.5, -175.4, 19.1],
      [820.3, -179.2, 19.1],
      [922.1, -181.7, 12.5],
      [926.9, -37.0, 12.5],
      [932.2, 107.7, 12.5],
      [829.6, 109.4, 15.2],
      [727.0, 111.3, 15.2],
      [625.9, 119.3, 15],
      [626.9, 165.0, 19.8],
    ] },
];

// --- gate geometry (pure: no browser, so check-routes-style tests can run it in node) -----------------------------------
// A track's gates: each one's centre, the way it is driven through and half its width. The gate stands across that way,
// which at a corner is halfway between the way in (from the gate before, the first from the start line) and the way out
// (to the gate after): a diagonal across the junction, which a car cutting the corner crosses as surely as one swinging
// wide. `ix`, `iz` is the way in alone.
export function gateFrames(track) {
  const n = track.checkpoints.length;
  const g = { n, x: new Float32Array(n), z: new Float32Array(n), fx: new Float32Array(n), fz: new Float32Array(n), ix: new Float32Array(n), iz: new Float32Array(n), half: new Float32Array(n), heading: new Float32Array(n) };
  let px = track.start.x, pz = track.start.z;
  for (let i = 0; i < n; i++) {
    const [x, z, w] = track.checkpoints[i];
    const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1;
    g.x[i] = x; g.z[i] = z; g.ix[i] = dx / d; g.iz[i] = dz / d; g.half[i] = w / 2;
    px = x; pz = z;
  }
  for (let i = 0; i < n; i++) {
    // (the finish has no way out of its own: it is the way in, as the start line's is)
    let fx = g.ix[i], fz = g.iz[i];
    if (i + 1 < n) { fx += g.ix[i + 1]; fz += g.iz[i + 1]; }
    const d = Math.hypot(fx, fz);
    if (d < 0.2) { fx = g.ix[i]; fz = g.iz[i]; } else { fx /= d; fz /= d; }
    g.fx[i] = fx; g.fz[i] = fz; g.heading[i] = Math.atan2(fx, fz);
  }
  return g;
}

// Did the car, moving from (x0, z0) to (x1, z1) in one frame, go through gate i the right way and between its pylons?
// The segment is tested against the gate's line, so a fast car that is on one side one frame and the other the next still
// counts. Returns how far along the step it crossed (0 to 1), or -1.
export function crossesGate(g, i, x0, z0, x1, z1) {
  const s0 = (x0 - g.x[i]) * g.fx[i] + (z0 - g.z[i]) * g.fz[i];
  const s1 = (x1 - g.x[i]) * g.fx[i] + (z1 - g.z[i]) * g.fz[i];
  if (!(s0 < 0 && s1 >= 0)) return -1;
  const t = s0 / (s0 - s1);
  const lateral = (x0 + (x1 - x0) * t - g.x[i]) * g.fz[i] - (z0 + (z1 - z0) * t - g.z[i]) * g.fx[i];
  return Math.abs(lateral) <= g.half[i] ? t : -1;
}
