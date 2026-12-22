// What the features tell the rest of the game. A feature that has something done in it (a race finished, a hoop made, a
// card read) says so with `report(id, result)`, the id an entry's in the bucket list (bucket-list.js); whoever cares
// listens with `onReport`. It's one way and holds nothing, so a feature needs to know nothing of the list, the money or
// the map, and a feature nobody listens for costs nothing.
const listeners = new Set();

export function report(id, result = {}) {
  for (const hear of [...listeners]) {
    // (a listener's mistake isn't the feature's: a race that was won stays won)
    try { hear(id, result); } catch (e) { console.error(`[report] ${id}:`, e); }
  }
}

// fn(id, result); answers how to stop listening
export function onReport(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
