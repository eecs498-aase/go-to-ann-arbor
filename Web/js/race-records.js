// Street Races: what is kept between runs (feat-races/design.md §13): the best time per track and per car, the best first lap and
// the best later lap with the time at each gate of them (what the splits are set against), the medals, and the settings. All in the
// game's one local save under 'race' (the car and time picks live there too, race-play.js). Medals and bests count only for a
// track's own number of laps (a dev `raceLaps` run is not one).
import { save, load } from '../lamp-game.js';

const mem = () => load('race') || {};
const put = (m) => save('race', m);

// the medal a race time earns, '' for none
export function medalOf(track, ms) {
  const m = track.medals; if (!m || !m.gold) return '';
  const s = ms / 1000;
  return s <= m.gold ? 'gold' : s <= m.silver ? 'silver' : s <= m.bronze ? 'bronze' : '';
}
// the next medal to win for a time (or none yet): { name, ms }, or null once there is a gold
export function nextMedal(track, ms) {
  const m = track.medals; if (!m || !m.gold) return null;
  const got = ms == null ? '' : medalOf(track, ms);
  const name = got === 'gold' ? null : got === 'silver' ? 'gold' : got === 'bronze' ? 'silver' : 'bronze';
  return name ? { name, ms: m[name] * 1000 } : null;
}
export const bestFor = (trackId, car) => mem().bests?.[trackId]?.[car] || null;
// the best of the cars on a track: { ms, car }, or null
export function bestOverall(trackId) {
  let out = null;
  for (const [car, r] of Object.entries(mem().bests?.[trackId] || {})) if (r.race && (!out || r.race < out.ms)) out = { ms: r.race, car };
  return out;
}
// A finished run: `run.race` the total (ms), `run.laps` each lap's time, `run.splits` each lap's gate times (ms from the lap's start).
// Keeps what beat the record and answers { newBest, prev (the best before, or null), medal, bestLap (the index of the run's fastest lap) }
export function record(track, car, run) {
  const m = mem(), r = ((m.bests ||= {})[track.id] ||= {})[car] ||= {};
  const prev = r.race || null, newBest = !prev || run.race < prev;
  if (newBest) r.race = run.race;
  run.laps.forEach((t, i) => {
    if (i === 0) { if (!r.t1 || t < r.t1) { r.t1 = t; r.s1 = run.splits[0]; } }
    else if (!r.tN || t < r.tN) { r.tN = t; r.sN = run.splits[i]; }
  });
  r.lap = Math.min(r.t1 || Infinity, r.tN || Infinity);
  put(m);
  let bestLap = 0; run.laps.forEach((t, i) => { if (t < run.laps[bestLap]) bestLap = i; });
  return { newBest, prev, medal: medalOf(track, run.race), bestLap };
}
export const DEFAULT_SETTINGS = { shake: true, blur: true, lines: true, kmh: false };
export const getSettings = () => ({ ...DEFAULT_SETTINGS, ...(mem().settings || {}) });
export function setSetting(key, value) { const m = mem(); m.settings = { ...DEFAULT_SETTINGS, ...(m.settings || {}), [key]: value }; put(m); return m.settings; }
