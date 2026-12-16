// Rebase an orbit without changing its world-space boom direction at takeoff.
export function squirrelTakeoff(currentHeading, outwardHeading, orbitYaw, followsPlayer) {
  if (!Number.isFinite(outwardHeading)) return { heading: currentHeading, orbitYaw, hold: false };
  const turn = Math.atan2(Math.sin(currentHeading - outwardHeading), Math.cos(currentHeading - outwardHeading));
  return { heading: outwardHeading, orbitYaw: followsPlayer ? orbitYaw + turn : orbitYaw, hold: followsPlayer };
}
