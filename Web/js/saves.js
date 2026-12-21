// What the game keeps in this browser. Each feature keeps its own under its own name, with Lamp's save() ('lamp.save.' and
// the name) or, a few of them, in localStorage directly; this knows all of them, so a new game can start from nothing.
// Other pages share the browser's storage for this address, so only names the game uses are touched.
const OURS = [/^lamp\.save\./, /^item-hunt\./, /^annArborCampusSkills/, /^go-to-ann-arbor\./];
// about this computer and how the player likes it, not about the game they've played
const KEPT = new Set(['annArborQuality', 'nyc-sound', 'lamp.save.sound-captions', 'lamp.save.slowWork']);

export const isProgress = (key) => !KEPT.has(key) && OURS.some((o) => o.test(key));

export function clearSaves(storage = globalThis.localStorage) {
  let gone = 0;
  try {
    for (const key of Object.keys(storage)) if (isProgress(key)) { storage.removeItem(key); gone++; }
  } catch { /* (storage off: there was nothing kept) */ }
  return gone;
}
