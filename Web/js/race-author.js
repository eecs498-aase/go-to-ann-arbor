// Street Races: the track authoring tool (dev only: ?dev&raceAuthor, loaded by race-play.js on demand; players never load it).
// Drive the route in free roam: ] drops a checkpoint at the car, snapped to the nearest road's centre (the first one is the start
// line), [ takes the last one back, \ prints the RACE_TRACKS entry (to the console and the game log) to paste into race-tracks.js.
// The finish is the start line, added last. Gate widths are the road's plus 4 m, as check-routes.mjs --emit makes them.
import { GEO } from './city-geodata.js';
import { log } from '../lamp-game.js';

const RG = GEO.roadGraph, N = RG.nodes;

// the point on the road graph's centrelines nearest (x, z): { x, z, w } (w the road's width)
export function snapToRoad(x, z) {
  let best = null, bd = Infinity;
  for (const L of RG.links) {
    const a = L[0], b = L[1], pts = [N[a * 2], N[a * 2 + 1], ...(L[6] || []), N[b * 2], N[b * 2 + 1]];
    for (let k = 2; k < pts.length; k += 2) {
      const ax = pts[k - 2], az = pts[k - 1], ex = pts[k] - ax, ez = pts[k + 1] - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), px = ax + ex * t, pz = az + ez * t, d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz, w: L[3], d }; }
    }
  }
  return best;
}

export function startAuthor(cm) {
  const gates = []; // { x, z, w }, the first being the start line (with the car's heading)
  let start = null;
  const f1 = (n) => n.toFixed(1);
  const print = () => {
    if (!start) { log('[race author] nothing dropped yet'); return; }
    const lines = [`{ id: 'custom', name: 'Custom', laps: 3,`, `  spot: { x: ${f1(start.x - 20)}, z: ${f1(start.z)}, radius: 3 }, // (move it to the circle's place)`,
      `  start: { x: ${f1(start.x)}, z: ${f1(start.z)}, heading: ${start.heading.toFixed(3)} },`, `  hide: [], medals: { gold: 0, silver: 0, bronze: 0 },`, `  checkpoints: [`];
    for (const g of gates) lines.push(`    [${f1(g.x)}, ${f1(g.z)}, ${Math.round((g.w + 4) * 10) / 10}],`);
    lines.push(`    [${f1(start.x)}, ${f1(start.z)}, ${Math.round((start.w + 4) * 10) / 10}], // the finish: the start line`, `  ] },`);
    const text = lines.join('\n');
    console.log(text); log(`[race author] ${gates.length + 1} checkpoints:\n${text}`);
  };
  const keys = (e) => {
    if (e.code !== 'BracketRight' && e.code !== 'BracketLeft' && e.code !== 'Backslash') return;
    const ent = cm.getActiveEntity();
    if (e.code === 'Backslash') { print(); return; }
    if (e.code === 'BracketLeft') { gates.pop(); if (!gates.length) start = null; log(`[race author] ${gates.length} dropped`); return; }
    const s = snapToRoad(ent.position.x, ent.position.z);
    if (!s) return;
    if (!start) start = { x: s.x, z: s.z, w: s.w, heading: ent.heading };
    else gates.push({ x: s.x, z: s.z, w: s.w });
    log(`[race author] ${start && gates.length ? `gate ${gates.length}` : 'start'} at ${f1(s.x)}, ${f1(s.z)} (${f1(s.d)} m off the road centre, road ${f1(s.w)} m wide)`);
  };
  window.addEventListener('keydown', keys);
  return { stop: () => window.removeEventListener('keydown', keys), gates, print };
}
