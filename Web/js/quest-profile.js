// A single synchronous wallet record. No browser, scene, or current-geography dependency.
export const PROFILE_VERSION = 1;
export const QUEST_IDS = Object.freeze(['coffee-run', 'bar-run']);
export const PHASES = Object.freeze(['preparing', 'active', 'succeeded', 'failed']);
export const REASONS = Object.freeze(['success', 'timeout', 'abandoned', 'left', 'preparation_timeout', 'unsafe_spawn', 'preparation_failed', 'destination_unavailable', 'clock_changed']);
export const normalizeName = (name) => String(name).normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
const int = (v) => Number.isSafeInteger(v) && v >= 0;
const exactKeys = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));
const unique = (a) => Array.isArray(a) && new Set(a).size === a.length;
export function parseDestinationId(id) {
  try {
    const v = JSON.parse(id);
    if (typeof id !== 'string' || !Array.isArray(v) || v.length !== 6 || v[0] !== 'drink-destination' || v[1] !== 1 ||
        !['cafe', 'bar'].includes(v[2]) || typeof v[3] !== 'string' || !v[3] || normalizeName(v[3]) !== v[3] ||
        !Number.isSafeInteger(v[4]) || !Number.isSafeInteger(v[5]) || JSON.stringify(v) !== id) return null;
    return { category: v[2], normalizedName: v[3], x: v[4], z: v[5] };
  } catch { return null; }
}
export const runIdentity = (counter) => JSON.stringify(['drink-attempt', 1, counter]);
export function canonicalRecord(record) {
  const a = record.attempt;
  return { version: 1, balanceCents: record.balanceCents, attemptCounter: record.attemptCounter,
    attempt: a === null ? null : { questId: a.questId, runId: a.runId, phase: a.phase, targets: [...a.targets], purchased: [...a.purchased],
      startPreset: a.startPreset, deadlineEpochMs: a.deadlineEpochMs, reason: a.reason, penaltyCents: a.penaltyCents } };
}
export function validateRecord(record) {
  if (record && Number.isInteger(record.version) && record.version > 1) return { ok: false, reason: 'unsupported_version' };
  const bad = { ok: false, reason: 'invalid_record' };
  if (!exactKeys(record, ['version', 'balanceCents', 'attemptCounter', 'attempt']) || record.version !== 1 || !int(record.balanceCents) || !int(record.attemptCounter)) return bad;
  const a = record.attempt;
  if (a === null) return record.attemptCounter === 0 ? { ok: true, record: canonicalRecord(record) } : bad;
  if (!exactKeys(a, ['questId', 'runId', 'phase', 'targets', 'purchased', 'startPreset', 'deadlineEpochMs', 'reason', 'penaltyCents']) ||
      record.attemptCounter < 1 || !QUEST_IDS.includes(a.questId) || a.runId !== runIdentity(record.attemptCounter) || !PHASES.includes(a.phase) ||
      !['now', 'midday', 'golden', 'twilight', 'midnight'].includes(a.startPreset) || !unique(a.targets) || !unique(a.purchased) ||
      a.targets.some((id) => parseDestinationId(id)?.category !== (a.questId === 'coffee-run' ? 'cafe' : 'bar')) ||
      a.purchased.some((id) => !a.targets.includes(id)) || !(a.deadlineEpochMs === null || int(a.deadlineEpochMs)) || ![0, 500].includes(a.penaltyCents)) return bad;
  if (a.phase === 'preparing' && (a.targets.length || a.purchased.length || a.reason !== null || a.deadlineEpochMs !== null || a.penaltyCents)) return bad;
  if (a.phase === 'active' && (a.targets.length !== 3 || a.purchased.length > 2 || a.reason !== null || a.penaltyCents)) return bad;
  if (a.phase === 'succeeded' && (a.targets.length !== 3 || a.purchased.length !== 3 || a.reason !== 'success' || a.deadlineEpochMs === null || a.penaltyCents)) return bad;
  if (a.phase === 'failed' && (![0, 3].includes(a.targets.length) || a.purchased.length > 2 || !REASONS.includes(a.reason) || a.reason === 'success' ||
      (!a.targets.length && a.deadlineEpochMs !== null) || (a.penaltyCents && (a.deadlineEpochMs === null || !['left', 'abandoned'].includes(a.reason))))) return bad;
  return { ok: true, record: canonicalRecord(record) };
}
export function initialRecord() { return { version: 1, balanceCents: 100000, attemptCounter: 0, attempt: null }; }
export function startRecord(record, questId, startPreset) {
  if (!QUEST_IDS.includes(questId) || record.balanceCents < 1500 || !int(record.balanceCents + 3500) || !int(record.attemptCounter + 1) ||
      ['preparing', 'active'].includes(record.attempt?.phase)) throw new Error('profile_limit_or_unavailable');
  return canonicalRecord({ ...record, attemptCounter: record.attemptCounter + 1, attempt: {
    questId, runId: runIdentity(record.attemptCounter + 1), phase: 'preparing', targets: [], purchased: [], startPreset,
    deadlineEpochMs: null, reason: null, penaltyCents: 0 } });
}
export function activateRecord(record, targets) {
  if (record.attempt?.phase !== 'preparing') throw new Error('invalid_phase');
  return canonicalRecord({ ...record, attempt: { ...record.attempt, phase: 'active', targets } });
}
export function unlockRecord(record, deadlineEpochMs) {
  if (record.attempt?.phase !== 'active' || record.attempt.deadlineEpochMs !== null) throw new Error('invalid_phase');
  return canonicalRecord({ ...record, attempt: { ...record.attempt, deadlineEpochMs } });
}
export function purchaseRecord(record, destinationId, rules = { priceCents: 500, rewardCents: 5000 }) {
  const a = record.attempt;
  if (a?.phase !== 'active' || a.deadlineEpochMs === null || !a.targets.includes(destinationId) || a.purchased.includes(destinationId) || record.balanceCents < rules.priceCents) throw new Error('invalid_purchase');
  const purchased = [...a.purchased, destinationId], success = purchased.length === 3;
  return canonicalRecord({ ...record, balanceCents: record.balanceCents - rules.priceCents + (success ? rules.rewardCents : 0),
    attempt: { ...a, purchased, phase: success ? 'succeeded' : 'active', reason: success ? 'success' : null } });
}
export function failureRecord(record, reason, penaltyCents = 0) {
  if (!['preparing', 'active'].includes(record.attempt?.phase)) return canonicalRecord(record);
  return canonicalRecord({ ...record, balanceCents: record.balanceCents - penaltyCents,
    attempt: { ...record.attempt, phase: 'failed', reason, penaltyCents } });
}
export function createProfileStore({ readRaw, writeRecord }, state = {}) {
  const fail = (reason) => { state.fault = reason; return { ok: false, reason }; };
  function read() {
    let raw;
    try { raw = readRaw(); } catch { return fail('storage_read'); }
    if (raw === null) return { ok: true, raw, record: null };
    if (typeof raw !== 'string') return fail('unsupported_adapter');
    let parsed;
    try { parsed = JSON.parse(raw); } catch { return fail('malformed_json'); }
    const result = validateRecord(parsed);
    return result.ok ? { ...result, raw } : fail(result.reason);
  }
  function compare(allowed = []) {
    const r = read();
    if (!r.ok) return r;
    const expected = state.record ? JSON.stringify(state.record) : null;
    if (r.raw !== expected && !allowed.includes(r.raw)) return fail(r.raw === null && state.record ? 'unexpected_absence' : 'storage_conflict');
    return r;
  }
  // prepare completes all schema work and the raw comparison BEFORE a final admission sample.
  function prepare(replacement, { retry = false, allowed = [] } = {}) {
    if (state.fault && !retry) return { ok: false, reason: state.fault };
    const valid = validateRecord(replacement);
    if (!valid.ok) return fail(valid.reason);
    const r = compare(allowed);
    if (!r.ok) return r;
    return { ok: true, record: valid.record, expected: r.raw };
  }
  function persist(prepared) {
    if (!prepared.ok) return prepared;
    try { if (writeRecord(prepared.record) !== true) return fail('storage_write'); }
    catch { return fail('storage_write'); }
    state.record = prepared.record;
    state.fault = null;
    return { ok: true, record: state.record };
  }
  function initialize() {
    if (state.record) return { ok: true, record: state.record }; // hot reattachment never recovers a visit
    const r = read();
    if (!r.ok) return r;
    if (r.record) {
      state.record = r.record;
      if (JSON.stringify(r.record) !== r.raw) return fail('storage_conflict');
      state.fault = null;
      return { ok: true, record: state.record };
    }
    return persist(prepare(initialRecord(), { retry: true }));
  }
  function commit(record, options) { return persist(prepare(record, options)); }
  return { state, initialize, read, compare, prepare, persist, commit,
    retry(pending = null) {
      if (!state.record) return initialize();
      return commit(pending || state.record, { retry: true, allowed: pending ? [JSON.stringify(pending)] : [] });
    },
    get record() { return state.record; }, get fault() { return state.fault; } };
}
