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
