// What the game keeps in this browser. Each feature keeps its own under its own name, with Lamp's save() ('lamp.save.' and
// the name) or, a few of them, in localStorage directly; this knows all of them, so a new game can start from nothing.
// Other pages share the browser's storage for this address, so only names the game uses are touched.
const OURS = [/^lamp\.save\./, /^item-hunt\./, /^annArborCampusSkills/, /^go-to-ann-arbor\./];
// about this computer and how the player likes it, not about the game they've played
const KEPT = new Set(['annArborQuality', 'nyc-sound', 'lamp.save.sound-captions', 'lamp.save.slowWork']);

// What a save from before the bucket list already has in it, by the list's ids, for bucket-list.js credit. `load` is
// Lamp's: each feature's own record of what was done in it
export function doneBefore(load) {
  const quests = load('quests')?.status || {}, count = (v) => (Array.isArray(v) ? v.length : 0);
  return {
    errands: count(load('sideQuests')?.completed),
    coffee: Number(quests['comet-coffee'] === 'won'), diagfight: Number(quests['diag-fight'] === 'won'), northrace: Number(quests['north-campus-race'] === 'won'),
    tour: Number(load('tour')?.done === true), postcard: Number(!!load('postcard-graffiti-alley')), streetrace: Object.keys(load('streetRaceBests') || {}).length,
    fight: Number(!!load('fightBelt')), creatures: load('nightAnimalsBest') || 0, shrine: load('diagShrineProgress')?.bestCleared || 0,
    fieldgoal: Number(load('fieldGoalBest') > 0), fish: Object.keys(load('fishingBest') || {}).length, darts: Number(load('parachute-darts-best') <= 24 && load('parachute-darts-best') !== null),
    rides: load('rideStats')?.rides || 0, tarot: load('witch')?.readings || 0, squirrel: count(load('acornBuried')),
    pet: Number(!!load('equippedPet')), gear: Number(!!load('mdenOuterwear') || (load('storeOwned') || []).some((k) => /^(outfit|hat):/.test(k)))
  };
}

export const isProgress = (key) => !KEPT.has(key) && OURS.some((o) => o.test(key));

export function clearSaves(storage = globalThis.localStorage) {
  let gone = 0;
  try {
    for (const key of Object.keys(storage)) if (isProgress(key)) { storage.removeItem(key); gone++; }
  } catch { /* (storage off: there was nothing kept) */ }
  return gone;
}
