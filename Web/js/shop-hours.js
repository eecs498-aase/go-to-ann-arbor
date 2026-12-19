// Pure schedule and clock calculations. Host reads belong to main's adapters.
export const HOURS = Object.freeze({
  unknown: [9, 21, 2], restaurant: [11, 22.5, 1.5], fast_food: [10, 25.5, 2.5], cafe: [6.5, 19.5, 2], bakery: [6.5, 19, 2],
  bar: [15, 26.2, 1], books: [10, 20.5, 1.5], apparel: [10, 20, 1.5], jewelry_gift: [10, 18.5, 1.5], grocery: [7, 23.5, 2.5],
  salon: [9, 19.5, 1.5], bank: [9, 17.2, 0.6], medical: [8, 19, 2.5], bike_sports: [10, 19.5, 1.5], dispensary: [9, 21.2, 1],
  gallery: [10.5, 18, 1.5], theatre: [12, 24.3, 1], retail: [10, 20, 2], service: [8.5, 18, 1.5]
});
export const PRESETS = Object.freeze({ midday: 12.5, golden: 18.75, twilight: 20.5, midnight: 0.25 });
export function categoryShare(category, hour) {
  if (!HOURS[category] || !Number.isFinite(hour)) return NaN;
  const [open, close, over] = HOURS[category];
  hour = ((hour % 24) + 24) % 24;
  let best = 0;
  for (const h of [hour, hour + 24]) best = Math.max(best, Math.min(1, (h - open) / over + 0.5, (close - h) / over + 0.5));
  return Math.max(0, best);
}
export function businessThreshold(biz) {
  return Number.isSafeInteger(biz) && biz >= 0 ? (biz * 0.6180339) % 1 : NaN;
}
export const isOpen = (category, biz, hour) => businessThreshold(biz) <= categoryShare(category, hour) - 0.001;
// Opening is inclusive; the closing endpoint is deliberately exclusive for window certification.
export function openInterval(category, biz) {
  const t = businessThreshold(biz) + 0.001, hours = HOURS[category];
  if (!hours || !Number.isFinite(t) || t > 1) return null;
  const [open, close, over] = hours;
  return { start: open + over * (t - 0.5), end: close - over * (t - 0.5) };
}
export function fullWindowOpen(category, biz, projection) {
  if (!projection?.reliable) return false;
  if (projection.kind === 'fixed') return isOpen(category, biz, projection.hour);
  const key = `${category}:${biz}`;
  const interval = projection.intervals?.has(key) ? projection.intervals.get(key) : openInterval(category, biz);
  if (!interval || projection.kind !== 'dated' || !projection.segments?.length) return false;
  return projection.segments.every(({ startHour, endHour }) => {
    if (!Number.isFinite(startHour + endHour) || endHour < startHour) return false;
    const shift = Math.floor((startHour - interval.start) / 24) * 24;
    return startHour >= interval.start + shift && endHour < interval.end + shift;
  });
}
export function worldHour(preset, epochMs, townTime, cache = {}) {
  if (!Number.isFinite(epochMs)) throw new Error('clock_unavailable');
  if (preset !== 'now') {
    if (!(preset in PRESETS)) throw new Error('clock_unavailable');
    return PRESETS[preset];
  }
  const minute = Math.floor(epochMs / 60000);
  if (cache.minute !== minute) { cache.minute = minute; cache.hour = townTime('now', epochMs).hour; }
  return cache.hour + ((epochMs % 60000 + 60000) % 60000) / 3600000;
}
function localMs(ms, townTime) {
  const t = townTime('now', ms);
  return Date.parse(t.date + 'T00:00:00Z') + worldHour('now', ms, townTime) * 3600000;
}
// Dated segments preserve discontinuities rather than interpolating through a DST change.
export function projectWorld(preset, epochMs, durationMs, townTime) {
  if (!Number.isFinite(epochMs + durationMs) || durationMs < 0) return { reliable: false };
  if (preset !== 'now') return { kind: 'fixed', reliable: preset in PRESETS, hour: PRESETS[preset] };
  const segments = [];
  const offset = (ms) => Math.round((localMs(ms, townTime) - ms) / 60000);
  let from = epochMs, end = epochMs + durationMs;
  // Sub-day chunks bound the offset comparison even for future definitions with very long runs.
  while (from < end || !segments.length) {
    const until = Math.min(end, from + 12 * 3600000);
    let boundary = until;
    if (offset(from) !== offset(until)) {
      let lo = Math.floor(from), hi = Math.ceil(until), old = offset(from);
      while (hi - lo > 1) { const mid = Math.floor((hi + lo) / 2); if (offset(mid) === old) lo = mid; else hi = mid; }
      boundary = hi;
    }
    const startHour = worldHour('now', from, townTime);
    // Include the old side's limiting value and the new side in separate segments.
    segments.push({ startEpochMs: from, endEpochMs: boundary, startHour, endHour: startHour + (boundary - from) / 3600000 });
    if (boundary === end) break;
    from = boundary;
  }
  return { kind: 'dated', reliable: true, segments };
}
export function createElapsedState({ epochMs, performanceMs, timeOrigin }) {
  if (![epochMs, performanceMs, timeOrigin].every(Number.isFinite)) throw new Error('clock_unavailable');
  return { epochOrigin: epochMs, performanceOrigin: performanceMs, timeOrigin, lastPerformance: performanceMs, bias: 0, elapsedMs: 0, fault: null };
}
export function sampleElapsed(state, { epochMs, performanceMs, timeOrigin }) {
  const w = epochMs - state.epochOrigin, p = performanceMs - state.performanceOrigin;
  if (state.fault || ![epochMs, performanceMs, timeOrigin].every(Number.isFinite) || timeOrigin !== state.timeOrigin ||
      performanceMs < state.lastPerformance || w - p < state.bias - 2000) {
    state.fault = 'clock_changed';
    return { healthy: false, reason: state.fault, elapsedMs: state.elapsedMs, epochMs };
  }
  state.bias = Math.max(state.bias, w - p, 0);
  state.elapsedMs = Math.max(state.elapsedMs, p + state.bias);
  state.lastPerformance = performanceMs;
  return { healthy: true, elapsedMs: state.elapsedMs, epochMs };
}
