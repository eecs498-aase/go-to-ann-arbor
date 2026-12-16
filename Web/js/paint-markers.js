// Paintball mode (paintball.js, main.js): what each player's map marks. On each player's own map they are blue and
// the other player red, so the two maps show the same two people in opposite colours. city-map.js draws them on each
// radar (the left player's own, and the right player's from split-screen.js); `players` is [left, right] as controller
// managers (controllers.js), or null when the mode is off.
export const PAINT_SELF = '#3d8bff';
export const PAINT_ENEMY = '#ff3b3b';

export function paintMarkers(viewer, players) {
  if (!players || !viewer || !players.includes(viewer)) return null;
  const other = players.find((cm) => cm && cm !== viewer);
  const at = (cm) => { const e = cm.getActiveEntity(); return { x: e.position.x, z: e.position.z, heading: e.heading }; };
  return { self: { ...at(viewer), color: PAINT_SELF }, enemy: other ? { ...at(other), color: PAINT_ENEMY } : null };
}

// How far a player's map shows: the radar's own scale (pixels per metre), or zoomed out to see much more of the city
// while that player's map is open (V for the left player, M for the right)
export const OPEN_MAP_SCALE = 0.07;
export function radarScale(base, open) {
  return open ? Math.min(base, OPEN_MAP_SCALE) : base;
}
