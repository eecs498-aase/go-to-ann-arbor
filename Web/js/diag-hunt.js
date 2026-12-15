import { createHuntScene } from './diag-hunt-scene.js';
import { HUNT_REVISION, HuntRun, huntItems, huntLayout, huntStart, huntBoothCue, readHuntBest } from './diag-hunt-rules.js';
import { formatTrialTime } from './time-trial-rules.js';

export function createDiagHunt({ controller, scene, camera, ground, map, busy, setInputLock, stage,
  notify, cue, saved, saveBest, addColliders, removeColliders, clock = () => performance.now(), random = Math.random }) {
  const visuals = createHuntScene(scene, ground);
  addColliders([visuals.collider]);
  const events = new AbortController();
  const ui = Object.fromEntries(['hud', 'prompt', 'locator', 'timer', 'count', 'tray', 'clue', 'hint', 'quit', 'dialog',
    'title', 'message', 'primary', 'secondary', 'map-action', 'map-status'].map((id) => [id, document.getElementById(`hunt-${id}`)]));
  const mark = window.matchMedia('(prefers-reduced-motion: reduce)');
  let best = readHuntBest(saved);
  let run = null;
  let layout = null;
  let placement = 0;
  let page = '';
  let message = '';
  const label = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };

  const active = () => run?.state === 'running';
  const locked = () => ui.dialog.open;
  const person = () => controller.entities.person;
  const walking = () => {
    const p = person();
    return controller.activeMode === 'person' && p.grounded && !p.swimming && !p.fallen
      && !p.chute && !p.riding && !p.onBus && !p.sitting && !p.swing && !p.golf && !p.fishing;
  };
  const distance = (target) => Math.hypot(person().position.x - target.x, person().position.z - target.z);
  const near = () => walking() && distance(huntStart) < 5
    && Math.abs(person().position.y - ground(huntStart.x, huntStart.z)) < 1.5;

  function clearView(x, y, z) {
    const p = person().position;
    const eye = p.y + 1.45;
    const steps = Math.ceil(Math.hypot(x - p.x, y - eye, z - p.z) / 0.4);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (controller.solidAt(p.x + (x - p.x) * t, eye + (y - eye) * t, p.z + (z - p.z) * t)) return false;
    }
    return true;
  }

  function nearbyItem() {
    if (!active() || !walking()) return null;
    const { position, heading } = person();
    const fx = Math.sin(heading), fz = Math.cos(heading);
    return run.layout.find((entry) => {
      if (run.found.has(entry.id) || Math.abs(position.y - entry.y) >= 1.25) return false;
      const dx = entry.x - position.x, dz = entry.z - position.z;
      const range = Math.hypot(dx, dz);
      return range <= 2 && (range < 0.75 || dx * fx + dz * fz >= 0)
        && clearView(entry.x, entry.y + 0.35, entry.z);
    });
  }

  function close() {
    if (!locked()) return;
    ui.dialog.close();
    setInputLock(false);
  }

  function show(kind, title, text, primary, secondary) {
    page = kind;
    ui.title.textContent = title;
    ui.message.textContent = text;
    ui.primary.textContent = primary;
    ui.secondary.textContent = secondary;
    if (!locked()) {
      ui.dialog.showModal();
      setInputLock(true);
    }
    ui.primary.focus();
  }

  function introduce() {
    if (active() || locked() || busy() || !near()) return false;
    show('intro', 'Jun · Lost & Found Club',
      'Our squirrel mascot hid five campus keepsakes and forgot where. You’ve got three minutes and thirty seconds. Look for a little glint, and ask for a hint if you’re stumped. Ready to outsmart a squirrel?',
      'Begin', 'Not now');
    return true;
  }

  function openRun(retry) {
    if (controller.activeMode !== 'person' || busy() || (!retry && !near())) return;
    const pools = huntItems.map((entry) => ({
      ...entry, candidates: entry.candidates.map((spot) => ({ ...spot, y: ground(spot.x, spot.z) }))
        .filter((spot) => Number.isFinite(spot.y) && !controller.solidAt(spot.x, spot.y + 0.35, spot.z)),
    }));
    const next = huntLayout(random, layout, pools);
    if (!next || (retry && !stage(huntStart))) {
      ui.message.textContent = next ? 'Jun: There’s someone in the start spot. Try again in a moment.' : 'Jun: The hiding spots aren’t ready. Try again in a moment.';
      return;
    }
    layout = next;
    placement = controller.placementRevision || 0;
    message = '';
    close();
    run = new HuntRun(layout, clock());
  }

  function results() {
    if (map.isFullMapOpen) map.toggleFullMap(false);
    const complete = run.state === 'complete';
    if (complete && run.elapsed > 0 && (best === null || run.elapsed < best)) {
      best = run.elapsed;
      saveBest(snapshot());
    }
    const line = complete
      ? `Jun: You outsmarted the squirrel! Your time ${formatTrialTime(run.elapsed)}.`
      : `Jun: You found ${run.found.size} of ${huntItems.length}! The squirrel is already planning another round.`;
    show('results', complete ? 'FOUND ALL FIVE' : 'Time’s up', `${line} Best time ${formatTrialTime(best ?? undefined)}.`, 'Retry', 'Done');
  }

  function interact() {
    if (locked() || busy()) return false;
    if (!active()) return introduce();
    const entry = nearbyItem();
    if (!entry) return false;
    if (run.collect(entry.id, clock())) {
      message = `Found ${entry.name}!`;
      cue(person().position);
    }
    if (!active()) results();
    return true;
  }

  function hint() {
    if (!active()) return false;
    run.update(clock());
    if (!active()) { results(); return true; }
    const entry = run.hint();
    if (entry) message = `${entry.name} · ${entry.hint}`;
    return true;
  }

  function quit(reason = 'Hunt quit.') {
    if (!active()) return false;
    run = null;
    notify(reason, 2.5);
    return true;
  }

  function invalidate(reason) {
    if (page === 'intro' && locked()) close();
    return quit(reason);
  }

  const slots = huntItems.map(({ name, icon, color }) => {
    const slot = document.createElement('li');
    slot.textContent = icon;
    slot.setAttribute('aria-label', name);
    slot.title = name;
    slot.style.setProperty('--item-color', color);
    ui.tray.append(slot);
    return slot;
  });
  function update(secondCamera) {
    const now = clock();
    if (active() && (controller.activeMode !== 'person' || placement !== (controller.placementRevision || 0))) {
      quit('Travel ended the hunt.');
    }
    if (active()) {
      run.update(now);
      if (!active()) results();
    }
    visuals.update(camera, controller.getActiveEntity().position, run, clearView, now, mark.matches, secondCamera);
    const searching = active();
    const entry = searching && !busy() ? nearbyItem() : null;
    const showStart = !searching && !locked() && !busy() && near();
    const entity = controller.getActiveEntity();
    const locator = !searching && !locked() && !busy() && !showStart
      && Math.abs(entity.position.y - ground(huntStart.x, huntStart.z)) < 8
      ? huntBoothCue(entity.position, entity.heading) : '';
    ui.locator.hidden = !locator;
    label(ui.locator, locator);
    ui.hud.hidden = !searching || map.isFullMapOpen;
    ui.prompt.hidden = !showStart && !entry;
    if (!ui.prompt.hidden) label(ui.prompt.firstElementChild, entry ? `Pick up ${entry.name}` : 'Scavenger Hunt · Talk to Jun');
    if (searching) {
      const seconds = Math.ceil(run.remaining(now) / 1000);
      label(ui.timer, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
      label(ui.count, `${run.found.size} / ${huntItems.length} found`);
      slots.forEach((slot, i) => slot.classList.toggle('found', run.found.has(huntItems[i].id)));
    }
    label(ui.clue, message);
    label(ui['map-status'], searching ? `${ui.timer.textContent} · ${ui.count.textContent}` : 'The Diag · Five hidden items');
    label(ui['map-action'], searching ? 'Quit hunt' : 'Find scavenger hunt');
  }

  for (const [element, action] of [
    [ui.primary, () => openRun(page === 'results')], [ui.secondary, close], [ui.prompt, interact],
    [ui.hint, hint], [ui.quit, () => quit()], [ui['map-action'], () => active() ? quit() : map.focusHunt(huntStart)],
  ]) element.addEventListener('click', action, { signal: events.signal });
  ui.dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); }, { signal: events.signal });
  window.addEventListener('keydown', (event) => {
    if (locked()) {
      event.stopImmediatePropagation();
      if (!event.isTrusted) event.preventDefault();
      else if (event.code === 'Escape') { event.preventDefault(); close(); }
      else if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat && [ui.primary, ui.secondary].includes(document.activeElement)) document.activeElement.click();
      }
      return;
    }
    if (!event.isTrusted || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if ((event.code === 'Escape' && quit()) || (!event.target.closest?.('input, textarea, [contenteditable]')
        && ((event.code === 'KeyU' && interact()) || (event.code === 'KeyJ' && hint())))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true, signal: events.signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) invalidate('Hunt ended when the game lost visibility.');
  }, { signal: events.signal });
  window.addEventListener('pagehide', () => invalidate('Hunt interrupted.'), { signal: events.signal });

  function snapshot() { return { revision: HUNT_REVISION, best }; }
  return {
    active, locked, interact, update, invalidate, snapshot,
    pad({ go, back, next, previous, huntHint }) {
      if (back && quit()) return true;
      if (huntHint && active()) { hint(); return true; }
      if (!locked()) return false;
      if (back) close();
      else if (next || previous) (document.activeElement === ui.primary ? ui.secondary : ui.primary).focus();
      else if (go && [ui.primary, ui.secondary].includes(document.activeElement)) document.activeElement.click();
      return true;
    },
    restore(value) {
      const time = readHuntBest(value);
      if (time !== null && (best === null || time < best)) {
        best = time;
        saveBest(snapshot());
      }
    },
    dispose() {
      close();
      events.abort();
      removeColliders([visuals.collider]);
      visuals.dispose();
      ui.locator.hidden = true;
      ui.tray.replaceChildren();
    },
  };
}
