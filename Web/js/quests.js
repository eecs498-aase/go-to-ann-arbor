import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { diagWelcome } from './quest-content.js';

const INTERACTION_DISTANCE = 3;
const MARKER_DISTANCE = 30;
const DIAG_DISCOVERY_DISTANCE = 70;

function questStage(progress) {
  if (!progress) return 'available';
  if (progress.completed) return 'completed';
  return progress.currentStepId ? 'objective' : 'turn-in';
}

function advance(quest, progress, action) {
  const stage = questStage(progress);
  if (action === 'accept' && stage === 'available') {
    return { currentStepId: quest.step.id, completedStepIds: [], completed: false };
  }
  if (action === 'inspect' && stage === 'objective' && progress.currentStepId === quest.step.id) {
    return { ...progress, currentStepId: null, completedStepIds: [quest.step.id] };
  }
  if (action === 'complete' && stage === 'turn-in') {
    return { ...progress, completed: true, rewardId: quest.reward.id };
  }
  return progress;
}

function createDiagQuest({ scene, controller, camera, canvas, inputBusy, pursuitActive = () => false,
  onDialogue, onProgress, notify, inputKind = () => 'keyboard', setTouchAction = () => {} }) {
  const quest = diagWelcome;
  const { giver, step } = quest;
  const progress = new Map();
  const record = () => progress.get(quest.id);
  const stage = () => questStage(record());
  const crowd = new PersonCrowd(1, { farDistance: Infinity, castShadow: false });
  const rig = new PersonRig({ seed: 32, female: true, hair: 0.68 });
  const ground = (_, x, z) => controller.getGroundHeight(x, z, 'person');
  crowd.meshes.forEach((mesh) => scene.add(mesh));

  const dialogue = document.getElementById('quest-dialogue');
  const title = document.getElementById('quest-dialogue-title');
  const line = document.getElementById('quest-dialogue-line');
  const actions = document.getElementById('quest-dialogue-actions');
  const prompt = document.getElementById('quest-prompt');
  const giverMarker = document.getElementById('quest-giver-marker');
  giverMarker.dataset.name = giver.name;
  const stepMarker = document.getElementById('quest-step-marker');
  const projected = new THREE.Vector3();
  const eye = new THREE.Vector3();

  function clearView(from, x, y, z) {
    const dx = x - from.x, dy = y - from.y, dz = z - from.z;
    const samples = Math.ceil(Math.hypot(dx, dy, dz) / 0.4);
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      if (controller.solidAt(from.x + dx * t, from.y + dy * t, from.z + dz * t)) return false;
    }
    return true;
  }

  function nearbyTarget(requireFacing = true) {
    const person = controller.entities.person;
    if (controller.activeMode !== 'person' || !person.grounded || person.swimming || person.fallen
        || person.chute || person.riding || person.onBus || person.sitting || person.swing || person.golf || person.fishing) return null;

    const p = person.position;
    eye.set(p.x, p.y + 1.45, p.z);
    let closest = null;
    let range = INTERACTION_DISTANCE;
    for (const target of stage() === 'objective' ? [giver, step] : [giver]) {
      const dx = target.x - p.x, dz = target.z - p.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= range) continue;
      if (requireFacing && dx * Math.sin(person.heading) + dz * Math.cos(person.heading) < distance * 0.4) continue;
      const y = ground(null, target.x, target.z);
      if (Math.abs(y - p.y) > 1.25 || !clearView(eye, target.x, y + (target === giver ? 1.45 : 0.3), target.z)) continue;
      closest = target;
      range = distance;
    }
    return closest;
  }

  function close() {
    if (!dialogue.open) return;
    dialogue.close();
    onDialogue(false);
  }

  function commit(action, target) {
    if (inputBusy() || pursuitActive() || nearbyTarget(!dialogue.open) !== target) return false;
    const previous = record();
    const next = advance(quest, previous, action);
    if (next === previous) return false;
    progress.set(quest.id, next);
    onProgress?.();
    return true;
  }

  function say(text, choices) {
    line.textContent = text;
    actions.replaceChildren();
    for (const [label, select] of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        if (dialogue.open && actions.contains(button)) select();
      });
      actions.append(button);
    }
    actions.firstElementChild.focus();
  }

  function talk() {
    title.textContent = giver.name + ' · ' + quest.title;
    dialogue.showModal();
    onDialogue(true);
    const goodbye = ['See you later', close];
    switch (stage()) {
      case 'available':
        say(quest.offer, [['I’ll help', () => {
          if (commit('accept', giver)) notify('The Diag Welcome · Inspect the bronze M', 4);
          close();
        }], goodbye]);
        break;
      case 'objective':
        say(quest.reminder, [['Can you give me a hint?', () => say(quest.hint, [goodbye])], goodbye]);
        break;
      case 'turn-in':
        say(quest.turnIn, [['Take postcard', () => {
          if (commit('complete', giver)) notify('The Diag Welcome complete · Campus postcard earned', 5);
          close();
        }], goodbye]);
        break;
      default:
        say(quest.thanks, [goodbye]);
    }
  }

  function interact() {
    if (dialogue.open || inputBusy()) return false;
    const target = nearbyTarget();
    if (!target) return false;
    if (pursuitActive()) return true;
    if (target === giver) talk();
    else if (commit('inspect', step)) notify(quest.inspected, 4);
    return true;
  }

  function dialoguePad({ go, back, next, previous }) {
    if (!dialogue.open) return false;
    if (back || pursuitActive()) close();
    else if (next || previous) {
      const buttons = [...actions.children];
      const index = buttons.indexOf(document.activeElement);
      const choice = index < 0 ? 0 : (index + (next ? 1 : -1) + buttons.length) % buttons.length;
      buttons[choice]?.focus({ focusVisible: true });
    } else if (go && actions.contains(document.activeElement)) document.activeElement.click();
    return true;
  }

  function onKey(event) {
    if (dialogue.open) {
      event.stopImmediatePropagation();
      if (!event.isTrusted) {
        event.preventDefault();
      } else if (event.code === 'Escape') {
        event.preventDefault();
        close();
      } else if ((event.code === 'Enter' || event.code === 'Space') && actions.contains(document.activeElement)) {
        event.preventDefault();
        if (!event.repeat) document.activeElement.click();
      }
      return;
    }
    if (event.code !== 'KeyU' || !event.isTrusted || event.repeat || event.ctrlKey || event.altKey || event.metaKey
        || event.defaultPrevented || inputBusy() || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (!interact()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  const listeners = new AbortController();
  window.addEventListener('keydown', onKey, { capture: true, signal: listeners.signal });
  dialogue.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  }, { signal: listeners.signal });

  function place(marker, target, height, rect, width) {
    const y = ground(null, target.x, target.z) + height;
    projected.set(target.x, y, target.z);
    if (projected.distanceToSquared(camera.position) > MARKER_DISTANCE ** 2) return;
    projected.project(camera);
    if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1
        || !clearView(camera.position, target.x, y, target.z)) return;
    marker.style.left = `${rect.left + (projected.x + 1) * width / 2}px`;
    marker.style.top = `${rect.top + (1 - projected.y) * rect.height / 2}px`;
    marker.hidden = false;
  }

  function update(dt, split) {
    const t = rig.time;
    rig.update(dt, giver.x, giver.z, giver.heading + Math.sin(t * 0.65) * 0.14, ground);
    crowd.begin();
    crowd.add(rig);
    crowd.end();

    const busy = inputBusy();
    const pursued = pursuitActive();
    if (dialogue.open && (busy || pursued || nearbyTarget(false) !== giver)) close();
    const phase = stage();
    const controls = inputKind();
    if (giverMarker.dataset.stage !== phase) {
      giverMarker.dataset.stage = phase;
      giverMarker.textContent = phase === 'available' ? '!' : phase === 'turn-in' ? '✓' : '●●●';
    }
    giverMarker.hidden = stepMarker.hidden = prompt.hidden = true;
    if (busy || dialogue.open || (controls !== 'touch' && document.body.classList.contains('hud-minimized'))) {
      setTouchAction('');
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const width = split ? rect.width / 2 : rect.width;
    camera.updateMatrixWorld();
    place(giverMarker, giver, 2.15, rect, width);
    if (phase === 'objective') place(stepMarker, step, 1.1, rect, width);
    const target = nearbyTarget();
    let text = '';
    if (target) {
      if (pursued) text = target === giver ? 'Lose the police to talk' : 'Lose the police to inspect';
      else text = target === giver ? `Talk to ${giver.name}` : `Inspect ${step.name}`;
    } else if (phase === 'available' || controller.activeMode !== 'person') {
      const p = controller.getActiveEntity().position;
      const distance = Math.hypot(giver.x - p.x, giver.z - p.z);
      if (distance < DIAG_DISCOVERY_DISTANCE && Math.abs(p.y - ground(null, giver.x, giver.z)) < 5) {
        if (distance < INTERACTION_DISTANCE) {
          if (controller.activeMode !== 'person') text = `Get out to talk to ${giver.name}`;
          else if (nearbyTarget(false) === giver) text = `Face ${giver.name} to talk`;
        } else if (phase === 'available' && giverMarker.hidden) {
          const direction = p.z > giver.z ? 'toward Burton Tower' : 'toward the bronze M';
          text = `Find ${giver.name} · ${Math.round(distance)} m ${direction}`;
        }
      }
    }
    const action = target && !pursued ? (target === giver ? 'Talk' : 'Inspect') : '';
    setTouchAction(action ? text : '', action);
    if (!text) return;
    if (prompt.lastElementChild.textContent !== text) prompt.lastElementChild.textContent = text;
    const key = prompt.firstElementChild;
    const label = controls === 'controller' ? 'D-pad ←' : 'U';
    if (key.textContent !== label) key.textContent = label;
    key.hidden = !action || controls === 'touch';
    prompt.style.left = `${rect.left + width / 2}px`;
    prompt.hidden = false;
  }

  function entries() {
    const phase = stage();
    const next = {
      available: 'Talk to Maya at the Diag',
      objective: 'Inspect the bronze M',
      'turn-in': 'Return to Maya',
      completed: 'Campus postcard earned',
    }[phase];
    return [{
      id: quest.id, title: quest.title, description: quest.description, phase, next,
      destination: phase === 'completed' ? null : phase === 'objective' ? step : giver,
      inspected: record()?.completedStepIds.includes(step.id) || false,
      reward: record()?.rewardId === quest.reward.id ? quest.reward.name : null,
    }];
  }

  function restore(saved) {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false;
    const value = Object.hasOwn(saved, quest.id) ? saved[quest.id] : null;
    const restored = value === null ? null : validateProgress(value);
    if (value !== null && !restored) return false;
    if (restored) progress.set(quest.id, restored);
    else progress.delete(quest.id);
    return true;
  }

  function validateProgress(value) {
    if (!value || typeof value.completed !== 'boolean' || !Array.isArray(value.completedStepIds)) return null;
    const done = value.completedStepIds.length === 1 && value.completedStepIds[0] === step.id;
    if (value.currentStepId === step.id && !value.completed && !value.completedStepIds.length && value.rewardId === undefined) {
      return { currentStepId: step.id, completedStepIds: [], completed: false };
    }
    if (value.currentStepId !== null || !done) return null;
    if (value.completed ? value.rewardId !== quest.reward.id : value.rewardId !== undefined) return null;
    return { currentStepId: null, completedStepIds: [step.id], completed: value.completed,
      ...(value.completed ? { rewardId: quest.reward.id } : {}) };
  }

  return {
    entries,
    close,
    interact,
    dialoguePad,
    snapshot: () => Object.fromEntries(progress),
    restore,
    update,
    dispose() {
      close();
      listeners.abort();
      giverMarker.hidden = stepMarker.hidden = prompt.hidden = true;
      for (const mesh of crowd.meshes) {
        mesh.removeFromParent();
        mesh.material.dispose();
      }
    },
  };
}

export { createDiagQuest };
