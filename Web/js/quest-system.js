import { startRecord, activateRecord, unlockRecord, purchaseRecord, failureRecord } from './quest-profile.js';
import { DEFINITIONS, inPeriod, drawTargets, entranceContinuous } from './drink-quests.js';
import { fullWindowOpen, isOpen } from './shop-hours.js';

export const SESSION_PHASES = Object.freeze(['preparing_location', 'targets_chosen', 'activation_committed', 'certifying', 'playing', 'terminal']);
export const FAILURE_ORDER = Object.freeze(['clock_changed', 'preparation_timeout', 'timeout', 'left', 'abandoned', 'destination_unavailable', 'unsafe_spawn', 'preparation_failed']);
const clone = (value) => JSON.parse(JSON.stringify(value));
const freeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
// A certificate's dated interval must contain only eligible unlock instants.
// Elapsed health permits small wall-clock corrections, so epoch membership is
// checked separately from the preparation expiry at the final sample.
function periodWindowEnd(period, projection, fromEpochMs, untilEpochMs) {
  if (!projection?.reliable) return null;
  if (projection.kind === 'fixed') return inPeriod(period,projection.hour) ? untilEpochMs : null;
  if (projection.kind !== 'dated' || !projection.segments?.length) return null;
  for (const segment of projection.segments) {
    if (!Number.isFinite(segment.startEpochMs + segment.startHour + segment.endHour)) return null;
    const hour=((segment.startHour%24)+24)%24;
    if (!inPeriod(period,hour)) return Math.max(fromEpochMs,segment.startEpochMs);
    const boundary=segment.startHour+(period==='day'?18-hour:hour<6?6-hour:30-hour);
    if (segment.endHour>=boundary) return Math.min(untilEpochMs,segment.startEpochMs+(boundary-segment.startHour)*3600000);
  }
  return untilEpochMs;
}
// Only this plain container survives edits; closures/adapters/subscribers never do.
export function createQuestManager({ profile, clock, random, environment, definitions = DEFINITIONS, log = () => {}, notice = () => {} }, session = {}) {
  session.bindingGeneration = (session.bindingGeneration || 0) + 1;
  let generation = session.bindingGeneration;
  const listeners = new Set();
  const live = () => generation === session.bindingGeneration;
  const restricted = () => !!session.runId && session.phase !== 'terminal';
  const preparing = () => restricted() && session.phase !== 'playing';
  const emit = () => { for (const f of listeners) { try { f(state()); } catch (e) { log('quest subscriber fault', String(e)); } } };
  const event = (type, details) => { try { log(`quest ${type}`, details); } catch { /* logging cannot interrupt cleanup */ } };
  function state() { return { ...session, profile: profile.record, storageFault: profile.fault, restricted: restricted(), preparing: preparing() }; }
  function sample() {
    try { const s = clock.sample(); return Number.isFinite(s.elapsedMs + s.epochMs + s.hour) ? s : { healthy: false, reason: 'clock_changed' }; }
    catch { return { healthy: false, reason: 'clock_changed' }; }
  }
  function cleanup() {
    generation = ++session.bindingGeneration;
    try { environment.cleanup?.(); } catch (e) { event('cleanup fault', String(e)); }
  }
  function finish(reasons, { catalogLoading = session.catalogLoading } = {}) {
    if (!restricted()) return { ok: false, reason: session.reason || 'no_attempt' };
    const reason = FAILURE_ORDER.find((r) => reasons.includes(r)) || 'preparation_failed';
    session.phase = 'terminal'; session.reason = reason;
    const a = profile.record?.attempt;
    const unlocked = a?.deadlineEpochMs !== null && session.unlocked;
    const penalty = unlocked && (reason === 'left' || (reason === 'abandoned' && !catalogLoading)) ? session.rules.abandonPenaltyCents : 0;
    if (a?.runId === session.runId && ['preparing', 'active'].includes(a.phase)) {
      session.pendingFailure = failureRecord(profile.record, reason, penalty);
      const saved = profile.commit(session.pendingFailure);
      if (saved.ok) session.pendingFailure = null;
      else event('storage fault', saved.reason);
    }
    cleanup(); event('terminal', { runId: session.runId, reason, penaltyCents: penalty });
    try { notice(reason, { penaltyCents: penalty }); } catch { /* independent of persistence */ }
    emit(); return { ok: true, reason };
  }
  function check(extra = []) {
    if (!restricted()) return false;
    const s = sample(), reasons = [...extra];
    if (!s.healthy) reasons.push('clock_changed');
    if (preparing() && s.elapsedMs >= session.preparationExpiry) reasons.push('preparation_timeout');
    if (session.phase === 'playing' && s.elapsedMs >= session.deadline) reasons.push('timeout');
    if (reasons.length) { finish(reasons); return false; }
    return s;
  }
  function availability(questId) {
    const def = definitions.find((d) => d.id === questId);
    const refusal = (reason) => ({ available: false, reason });
    if (!def) return refusal('unknown_quest');
    if (restricted()) return refusal('another_attempt');
    if (profile.fault || !profile.record || session.pendingFailure) return refusal(profile.fault || 'storage_fault');
    let s;
    try { s = clock.probe ? clock.probe() : clock.sample(); } catch { return refusal('clock_unavailable'); }
    if (!Number.isFinite(s.hour + s.epochMs)) return refusal('clock_unavailable');
    if (!inPeriod(def.period, s.hour)) return { ...refusal('wrong_period'), hour: s.hour, preset: s.preset };
    if (profile.record.balanceCents < def.minimumCents) return refusal('insufficient_money');
    if (!Number.isSafeInteger(profile.record.balanceCents + def.rewardCents - 3 * def.priceCents) || !Number.isSafeInteger(profile.record.attemptCounter + 1)) return refusal('profile_limit');
    const activity = environment.activity?.(); if (activity) return refusal(activity);
    const catalog = environment.catalog(def.category);
    if (catalog.status !== 'ready') return refusal(catalog.status);
    const projection = clock.project(s, def.preparationMs + def.minimumSeconds * 1000);
    const count = catalog.entries.filter((e) => fullWindowOpen(e.category, e.biz, projection)).length;
    if (count < 3) return { ...refusal('too_few_venues'), preset: s.preset };
    return { available: true, warning: profile.record.balanceCents < 3000 ? 'A failed run can leave insufficient funds to retry.' : null, count };
  }
  function start(questId) {
    if (!live()) return { ok: false, reason: 'stale_binding' };
    const available = availability(questId);
    if (!available.available) { event('refused', available.reason); return { ok: false, reason: available.reason }; }
    try { clock.reset?.(); } catch { event('clock fault','clock_unavailable'); return {ok:false,reason:'clock_unavailable'}; }
    const s = sample(); if (!s.healthy) return { ok: false, reason: 'clock_unavailable' };
    const rules = freeze(clone(definitions.find((d) => d.id === questId)));
    const replacement = startRecord(profile.record, questId, s.preset);
    const saved = profile.commit(replacement);
    if (!saved.ok) { event('storage fault', saved.reason); emit(); return saved; }
    Object.assign(session, { runId: replacement.attempt.runId, questId, phase: 'preparing_location', rules, startPreset: s.preset,
      preparationExpiry: s.elapsedMs + rules.preparationMs, deadline: null, unlocked: false, targets: null, durationSeconds: null,
      chosenSpawn: null, initialPlacementDone: false, finalPlacementUsed: false, reason: null, pendingFailure: null, catalogLoading: false });
    event('start', session.runId); emit();
    void prepare();
    return { ok: true, runId: session.runId };
  }
  async function prepare() {
    const runId = session.runId, binding = session.bindingGeneration;
    const current = () => live() && binding === session.bindingGeneration && runId === session.runId && preparing();
    try {
      if (!current() || !check()) return;
      const spawn = await environment.prepareLocation(session, { runId, bindingGeneration: binding, current });
      if (!current() || !check()) return;
      if (!spawn?.ok) { finish([spawn?.reason || 'unsafe_spawn']); return; }
      session.chosenSpawn = clone(spawn.position);
      await environment.renderLocked?.(session, current);
      if (!current() || !check()) return;
      if (!session.targets) {
        const s = sample(), catalog = environment.catalog(session.rules.category);
        if (!inPeriod(session.rules.period, s.hour) || catalog.status !== 'ready') { finish(['preparation_failed']); return; }
        const selectionRules = { ...session.rules, preparationMs: Math.max(0, session.preparationExpiry - s.elapsedMs) };
        const drawn = drawTargets(catalog.entries, session.chosenSpawn, random, (ms) => clock.project(s, ms), selectionRules);
        if (!drawn.ok) { session.message = drawn.message; finish([drawn.reason]); return; }
        session.targets = clone(drawn.targets); session.durationSeconds = drawn.durationSeconds; session.phase = 'targets_chosen';
      }
      if (session.phase === 'targets_chosen') {
        if (!environment.validatePlacement(session)) { finish(['unsafe_spawn']); return; }
        const saved = profile.commit(activateRecord(profile.record, session.targets.map((t) => t.id)));
        if (!saved.ok) { finish(['preparation_failed']); return; }
        session.phase = 'activation_committed'; event('activation', session.runId);
      }
      session.phase = 'certifying';
      // Expensive work, geometry and all raw storage reads finish while controls remain locked.
      const certified = await environment.certify(session, current);
      if (!current() || !check()) return;
      const s = sample(), catalog = environment.catalog(session.rules.category), catalogGeneration = catalog.generation;
      if (!certified?.ok || !environment.validatePlacement(session) || catalog.status !== 'ready' || !continuity(catalog)) { finish(['unsafe_spawn']); return; }
      const remaining = Math.max(0, session.preparationExpiry - s.elapsedMs) + session.durationSeconds * 1000;
      if (!session.targets.every((e) => fullWindowOpen(e.category, e.biz, clock.project(s, remaining)))) { finish(['preparation_failed']); return; }
      const periodProjection=clock.project(s,Math.max(0,session.preparationExpiry-s.elapsedMs));
      const untilEpochMs=periodWindowEnd(session.rules.period,periodProjection,s.epochMs,s.epochMs+Math.max(0,session.preparationExpiry-s.elapsedMs));
      if(untilEpochMs===null){finish(['preparation_failed']);return;}
      const certificate = { binding, catalogGeneration, runId, from: s.elapsedMs, until: session.preparationExpiry,
        dated:periodProjection.kind==='dated',fromEpochMs:s.epochMs,untilEpochMs };
      const prepared = profile.prepare(unlockRecord(profile.record, 0));
      if (!prepared.ok) { finish(['preparation_failed']); return; }
      const unlock = sample();
      // Final pure predicates then the unlock write; its synchronous duration consumes play time.
      if (!unlock.healthy || unlock.elapsedMs >= certificate.until || unlock.elapsedMs < certificate.from ||
          (certificate.dated && (unlock.epochMs<certificate.fromEpochMs || unlock.epochMs>=certificate.untilEpochMs)) ||
          !inPeriod(session.rules.period, unlock.hour) || binding !== session.bindingGeneration || runId !== session.runId ||
          environment.catalogGeneration(session.rules.category) !== certificate.catalogGeneration) {
        finish([!unlock.healthy ? 'clock_changed' : unlock.elapsedMs >= certificate.until ? 'preparation_timeout' : 'preparation_failed']); return;
      }
      prepared.record.attempt.deadlineEpochMs = Math.floor(unlock.epochMs + session.durationSeconds * 1000);
      const saved = profile.persist(prepared);
      if (!saved.ok) { finish(['preparation_failed']); return; }
      const afterWrite = sample();
      if (!afterWrite.healthy || afterWrite.elapsedMs >= session.preparationExpiry) { finish([!afterWrite.healthy ? 'clock_changed' : 'preparation_timeout']); return; }
      session.deadline = unlock.elapsedMs + session.durationSeconds * 1000;
      session.unlocked = true; session.phase = 'playing';
      event('unlock', { runId, durationSeconds: session.durationSeconds }); emit();
    } catch (e) { if (current()) { event('preparation fault', String(e)); finish(['preparation_failed']); } }
  }
  function continuity(catalog) {
    const purchased = profile.record?.attempt?.purchased || [];
    return session.targets.every((frozen) => {
      if (purchased.includes(frozen.id)) return true;
      const matches = catalog.entries?.filter((e) => e.id === frozen.id);
      return matches?.length === 1 && entranceContinuous(frozen, matches[0], session.rules.continuityTolerance);
    });
  }
  function tick() {
    if (!live() || !restricted()) return;
    if (!check()) return;
    if (session.phase === 'playing') {
      const catalog = environment.catalog(session.rules.category);
      session.catalogLoading = catalog.status === 'catalog_loading';
      // Catalog-wide faults block future draws. A retained run depends only on
      // its unfinished entrances, which can remain valid despite another fault.
      if (!session.catalogLoading && !continuity(catalog)) finish(['destination_unavailable']);
    }
  }
  function purchase(destinationId) {
    if (!live() || session.phase !== 'playing' || !check()) return { ok: false, reason: 'not_playing' };
    if (profile.fault) return { ok: false, reason: profile.fault };
    const target = session.targets.find((t) => t.id === destinationId), a = profile.record.attempt;
    if (!target || a.purchased.includes(destinationId)) return { ok: false, reason: 'unselected_or_completed' };
    const catalog = environment.catalog(session.rules.category);
    if (catalog.status === 'catalog_loading') return { ok: false, reason: catalog.status };
    if (!continuity(catalog)) { finish(['destination_unavailable']); return { ok: false, reason: 'destination_unavailable' }; }
    const geometry = environment.validatePurchase(target, session.rules);
    if (!geometry.ok) { event('refused', geometry.reason); return geometry; }
    const replacement = purchaseRecord(profile.record, destinationId, session.rules);
    const prepared = profile.prepare(replacement);
    if (!prepared.ok) { event('storage fault', prepared.reason); emit(); return prepared; }
    const s = sample();
    if (!s.healthy || s.elapsedMs >= session.deadline) { finish([!s.healthy ? 'clock_changed' : 'timeout']); return { ok: false, reason: session.reason }; }
    if (!isOpen(target.category, target.biz, s.hour)) return { ok: false, reason: 'Venue closed' };
    // Nothing may reread storage, traverse geometry, notify, or yield before this write.
    const saved = profile.persist(prepared);
    if (!saved.ok) { event('storage fault', saved.reason); emit(); return saved; }
    event('purchase', { runId: session.runId, destinationId });
    if (replacement.attempt.phase === 'succeeded') {
      session.phase = 'terminal'; session.reason = 'success'; cleanup(); event('terminal', 'success');
    }
    try { notice(session.reason === 'success' ? 'success' : 'purchase', { destinationId }); } catch { /* money already committed */ }
    environment.savePosition?.(); emit(); return { ok: true, success: session.reason === 'success' };
  }
  function recover() {
    const a = profile.record?.attempt;
    if (!a || !['preparing','active'].includes(a.phase)) return { ok: true };
    let now;try { now=clock.probe(); } catch { now={epochMs:NaN}; }
    Object.assign(session, { runId: a.runId, questId: a.questId, phase: 'preparing_location', rules: freeze(clone(definitions.find((d) => d.id === a.questId))),
      unlocked: a.deadlineEpochMs !== null, pendingFailure: null });
    const reason = !Number.isFinite(now.epochMs) ? 'clock_changed' : a.deadlineEpochMs !== null && now.epochMs >= a.deadlineEpochMs ? 'timeout' : 'left';
    const result = finish([reason]);
    session.recoveryNotice = 'Your last run ended when the page closed.' + (profile.record?.attempt?.penaltyCents === 500 || session.pendingFailure?.attempt.penaltyCents === 500 ? ' $5 was charged for leaving.' : '');
    return result;
  }
  function retrySaving() {
    tick();
    const result = profile.retry(session.pendingFailure);
    if (result.ok) session.pendingFailure = null;
    event('retry saving', result.ok ? 'saved' : result.reason); emit(); return result;
  }
  return { session, state, availability, start, prepare, tick, purchase, recover, retrySaving,
    abandon: () => check(['abandoned']), pageHide: () => check(['left']),
    may: (action) => !restricted() || !session.rules.restrictions.includes(action),
    subscribe(fn) { listeners.add(fn); try { fn(state()); } catch (e) { event('subscriber fault',String(e)); } return () => listeners.delete(fn); },
    reattach() { if (preparing()) void prepare(); else tick(); },
    invalidate() { session.bindingGeneration++; listeners.clear(); },
    remainingSeconds() { const s = sample(); return Math.max(0, Math.ceil(((preparing() ? session.preparationExpiry : session.deadline) - s.elapsedMs) / 1000)) || 0; }
  };
}
