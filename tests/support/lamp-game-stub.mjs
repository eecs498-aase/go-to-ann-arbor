// Stands in for Web/lamp-game.js in the unit tests (see hooks.mjs). Same behaviour as the runtime's log, save and
// load (a save is JSON text under its name, and a load parses it back), kept in memory, with ways for a test to look in.
export const store = new Map(); // name → the JSON text saved
export const saves = new Map(); // name → how many times it was saved
export const logs = [];

export function log(...parts) {
  logs.push(parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' '));
}
export function save(name, value) {
  store.set(name, JSON.stringify(value));
  saves.set(name, (saves.get(name) || 0) + 1);
  return true;
}
export function load(name) {
  const text = store.get(name);
  try { return text == null ? null : JSON.parse(text); } catch { return null; }
}

// a fresh start for each test
export function reset() {
  store.clear();
  saves.clear();
  logs.length = 0;
}
