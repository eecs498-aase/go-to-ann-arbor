// Street Races: the tracks (feat-races/design.md §5). World metres in city-config.js's frame (x east, z south), heading 0
// facing south (+z). Heights come from groundHeight() when a track is used, so the file holds none.
// A track's checkpoints are [x, z, gate width] in order, the last being the finish (= the start line). Print one from the
// road graph with `node --no-warnings feat-races/check-routes.mjs --emit <id>` and check them all with the same script
// without arguments.
export const RACE_TRACKS = [
  { id: 'downtown', name: 'Downtown Loop', laps: 3,
    // the glowing circle in free roam: Liberty Plaza, beside E Liberty St, a block from the start (design §4.1)
    spot: { x: 330, z: 24, radius: 3 },
    // S Main St between E Washington and E Liberty, facing south
    start: { x: -22.3, z: 111.9, heading: -0.037 },
    hide: [], medals: { gold: 0, silver: 0, bronze: 0 },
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
];

// --- gate geometry (pure: no browser, so check-routes-style tests can run it in node) -----------------------------------
// A track's gates: each one's centre, the way it is driven through (from the gate before it, the first from the start
// line) and half its width. The gate stands across that way.
export function gateFrames(track) {
  const n = track.checkpoints.length;
  const g = { n, x: new Float32Array(n), z: new Float32Array(n), fx: new Float32Array(n), fz: new Float32Array(n), half: new Float32Array(n), heading: new Float32Array(n) };
  let px = track.start.x, pz = track.start.z;
  for (let i = 0; i < n; i++) {
    const [x, z, w] = track.checkpoints[i];
    const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1;
    g.x[i] = x; g.z[i] = z; g.fx[i] = dx / d; g.fz[i] = dz / d; g.half[i] = w / 2; g.heading[i] = Math.atan2(dx, dz);
    px = x; pz = z;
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
