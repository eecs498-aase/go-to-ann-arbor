// Launch along the visible view while preserving the camera's world-space orbit.
export function squirrelTakeoff(currentHeading, outwardHeading, orbitYaw, followsPlayer, viewHeading) {
  const heading = followsPlayer && Number.isFinite(viewHeading) ? viewHeading : outwardHeading;
  if (!Number.isFinite(heading)) return { heading: currentHeading, orbitYaw, hold: false };
  const turn = Math.atan2(Math.sin(currentHeading - heading), Math.cos(currentHeading - heading));
  return { heading, orbitYaw: followsPlayer ? orbitYaw + turn : orbitYaw, hold: followsPlayer };
}
