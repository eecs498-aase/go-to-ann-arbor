import { QUEST_MARKERS } from './quest-markers.js';

function button(text, activate) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.addEventListener('click', activate);
  return element;
}

function paragraph(text) {
  const element = document.createElement('p');
  element.textContent = text;
  return element;
}

function journalEntries(entries, empty) {
  if (!entries.length) return [paragraph(empty)];
  return entries.map((entry) => {
    const record = document.createElement('article');
    const title = document.createElement('strong');
    title.textContent = entry.title;
    record.append(title, paragraph(entry.description));
    record.append(paragraph(entry.reward ? `Reward · ${entry.reward}` : entry.next));
    if (entry.choice) record.append(paragraph(`Favorite · ${entry.choice}`));
    return record;
  });
}

export function createQuestUI({ entries, map, onTrackingChange }) {
  const mapList = document.getElementById('map-quest-list');
  const mapDetails = document.getElementById('map-quest-details');
  const mapPanel = document.getElementById('map-quests');
  const legend = document.getElementById('quest-map-legend');
  const tracker = document.getElementById('quest-tracker');
  const trackerList = document.getElementById('quest-tracker-list');
  const trackerDetails = document.getElementById('quest-tracker-details');
  const sidebar = document.getElementById('quest-sidebar');
  const journalToggle = document.querySelector('#quest-journal-panel > summary');
  const journalActive = document.getElementById('quest-journal-active');
  const journalCompleted = document.getElementById('quest-journal-completed');
  let trackedId = null;
  let mapSelection = null;
  let trackerSelection = null;
  let guidance = false;
  let known = [];
  sidebar.onkeydown = (event) => {
    if (event.key === 'Tab') event.stopPropagation();
    if (!event.isTrusted && event.key === 'Enter') event.preventDefault();
  };

  legend.replaceChildren();
  for (const [kind, style] of Object.entries(QUEST_MARKERS)) {
    const item = document.createElement('li');
    const icon = document.createElement('span');
    icon.className = 'quest-legend-icon';
    icon.textContent = style.icon;
    icon.dataset.kind = kind;
    icon.style.setProperty('--quest-fill', style.fill);
    icon.style.setProperty('--quest-ink', style.ink);
    icon.setAttribute('aria-hidden', 'true');
    item.append(icon, style.label);
    legend.append(item);
  }

  function track(id, openMap) {
    trackedId = id;
    guidance = true;
    map.waypoint = null;
    mapSelection = id;
    render();
    if (openMap && !map.isFullMapOpen) map.toggleFullMap(true);
    if (openMap) map.focusQuestMarker(id);
    onTrackingChange?.();
  }

  function selectMap(id, center = false, focus = false) {
    if (!known.some((entry) => entry.id === id && entry.destination)) return;
    mapSelection = id;
    renderDetails(mapDetails, known.find((entry) => entry.id === id), true);
    if (center) map.focusQuestMarker(id);
    if (focus) mapDetails.querySelector('button')?.focus();
  }

  function renderDetails(root, entry, onMap) {
    root.hidden = !entry;
    root.replaceChildren();
    if (!entry) return;
    const title = document.createElement('strong');
    title.textContent = entry.title;
    root.append(title, paragraph(entry.description), paragraph(entry.next));
    for (const step of entry.completedSteps || []) root.append(paragraph(`✓ ${step}`));
    if (entry.hint) root.append(paragraph(entry.hint));
    if (entry.reward) root.append(paragraph(`Reward · ${entry.reward}`));
    if (entry.destination) {
      if (onMap) {
        const position = map.controllerManager.getActiveEntity().position;
        const distance = Math.round(Math.hypot(position.x - entry.destination.x, position.z - entry.destination.z));
        root.append(paragraph(`${distance.toLocaleString()} m from you`));
      }
      root.append(button(onMap ? (entry.phase === 'available' ? 'Set waypoint' : 'Track') : 'Track on map', () => {
        track(entry.id, !onMap);
        if (onMap) mapDetails.querySelector('button')?.focus();
      }));
    }
    if (!onMap) root.append(button('Close details', () => {
      trackerSelection = null;
      renderDetails(root, null, false);
      trackerList.querySelector('button')?.focus();
    }));
  }

  function render() {
    const active = known.filter((entry) => entry.phase === 'objective' || entry.phase === 'turn-in');
    const completed = known.filter((entry) => entry.phase === 'completed');
    const destinations = known.filter((entry) => entry.destination);
    const markers = destinations.map((entry) => ({
      id: entry.id, title: entry.title, kind: entry.phase, x: entry.destination.x, z: entry.destination.z,
      tracked: entry.id === trackedId, footpath: entry.footpath, mode: entry.destination.mode,
    }));
    map.setQuestMarkers(markers, guidance ? trackedId : null);
    mapPanel.hidden = !destinations.length;
    mapList.replaceChildren(...destinations.map((entry) => button(entry.title, () => selectMap(entry.id, true, true))));
    trackerList.replaceChildren(...active.map((entry) => {
      const row = button('', () => {
        trackerSelection = trackerSelection === entry.id ? null : entry.id;
        for (const other of trackerList.querySelectorAll('button')) {
          other.setAttribute('aria-expanded', String(other === row && Boolean(trackerSelection)));
        }
        renderDetails(trackerDetails, trackerSelection ? entry : null, false);
      });
      const title = document.createElement('strong');
      title.textContent = entry.title;
      const next = document.createElement('span');
      next.textContent = entry.next;
      row.append(title, next);
      row.classList.toggle('tracked', entry.id === trackedId);
      row.setAttribute('aria-expanded', String(trackerSelection === entry.id));
      return row;
    }));
    sidebar.hidden = !active.length && !completed.length;
    tracker.hidden = !active.length;
    journalActive.replaceChildren(...journalEntries(active, 'No active quests.'));
    journalCompleted.replaceChildren(...journalEntries(completed, 'No completed quests yet.'));
    renderDetails(mapDetails, destinations.find((entry) => entry.id === mapSelection), true);
    renderDetails(trackerDetails, active.find((entry) => entry.id === trackerSelection), false);
  }

  return {
    selectMap,
    clearRoute() {
      guidance = false;
      map.setQuestMarkers(map.questMarkers, null);
      onTrackingChange?.();
    },
    tracking: () => ({ id: trackedId, guidance }),
    restoreTracking(saved) {
      known = entries();
      const destination = known.find((entry) => entry.id === saved?.id && entry.destination);
      trackedId = destination?.id || known.find((entry) => entry.phase === 'objective' || entry.phase === 'turn-in')?.id || null;
      guidance = Boolean(trackedId) && (!destination || saved.guidance !== false);
      render();
    },
    openJournal() {
      if (sidebar.hidden || !journalToggle?.getClientRects().length) return false;
      journalToggle.parentElement.open = true;
      journalToggle.focus({ focusVisible: true });
      return true;
    },
    sidebarPad({ go, back, next, previous }) {
      if (map.isFullMapOpen || !sidebar.contains(document.activeElement)) return false;
      const items = [...sidebar.querySelectorAll('button, summary')].filter((item) => item.getClientRects().length);
      const index = items.indexOf(document.activeElement);
      if (index < 0) return false;
      if (back) items[index].blur();
      else if (next || previous) items[(index + (next ? 1 : -1) + items.length) % items.length].focus({ focusVisible: true });
      else if (go) items[index].click();
      return true;
    },
    update() {
      const previous = known;
      known = entries();
      const active = known.filter((entry) => entry.phase === 'objective' || entry.phase === 'turn-in');
      const accepted = active.find((entry) => previous.some((old) => old.id === entry.id && old.phase === 'available'));
      if (!known.some((entry) => entry.id === trackedId && entry.destination) || accepted?.id === trackedId) {
        trackedId = accepted?.id || active[0]?.id || null;
        guidance = Boolean(trackedId);
      }
      render();
    },
    mapPad({ go, questMenu, questNext, questPrevious, search, move, pan }) {
      if (!map.isFullMapOpen || mapPanel.hidden) return false;
      const controls = [...mapPanel.querySelectorAll('button, summary')].filter((element) => element.getClientRects().length);
      if (!controls.length) return false;
      const index = controls.indexOf(document.activeElement);
      if (questMenu && index >= 0) { controls[index].blur(); return true; }
      if (questMenu) { controls[0].focus(); return true; }
      if (index < 0) return false;
      if (search || Math.hypot(move.x, move.y) > 0.25 || Math.hypot(pan.x, pan.y) > 0.25) {
        controls[index].blur();
        return false;
      }
      if (questNext || questPrevious) {
        controls[(index + (questNext ? 1 : -1) + controls.length) % controls.length].focus();
      } else if (go) controls[index].click();
      return true;
    },
  };
}
