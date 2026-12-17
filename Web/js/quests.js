import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { locals, quests } from './quest-content.js';
import { waterLevel } from './terrain.js';

const INTERACTION_DISTANCE = 3;
const MARKER_DISTANCE = 30;
const CHARACTER_DISTANCE = 150;
const DIAG_DISCOVERY_DISTANCE = 70;

function questStage(progress) {
  if (!progress) return 'available';
  if (progress.completed) return 'completed';
  return progress.currentStepId ? 'objective' : 'turn-in';
}

function createQuests({ scene, controller, camera, canvas, inputBusy, pursuitActive = () => false,
  onDialogue, onProgress, notify, inputKind = () => 'keyboard', setTouchAction = () => {} }) {
  const progress = new Map();
  const record = (quest) => progress.get(quest.id);
  const stage = (quest) => questStage(record(quest));
  const ground = (_, x, z) => controller.getGroundHeight(x, z, 'person');
  const markerLayer = document.getElementById('quest-world-markers');
  markerLayer.replaceChildren();

  function makeMarker(text) {
    const marker = document.createElement('div');
    marker.className = 'quest-world-marker';
    marker.textContent = text;
    marker.hidden = true;
    markerLayer.append(marker);
    return marker;
  }

  const stepMarkers = quests.map(() => makeMarker('◆'));
  const characters = [
    ...quests.map((quest) => ({ ...quest.giver, quest })),
    ...locals,
  ].map((character) => {
    const marker = makeMarker('●●●');
    marker.dataset.name = character.name;
    return { ...character, marker, rig: new PersonRig(character.look) };
  });
  const crowd = new PersonCrowd(characters.length, { farDistance: Infinity, castShadow: false });
  crowd.meshes.forEach((mesh) => scene.add(mesh));

  const dialogue = document.getElementById('quest-dialogue');
  const title = document.getElementById('quest-dialogue-title');
  const line = document.getElementById('quest-dialogue-line');
  const actions = document.getElementById('quest-dialogue-actions');
  const prompt = document.getElementById('quest-prompt');
  const projected = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let speaker = null;

  function objective(quest) {
    const id = record(quest)?.currentStepId;
    return quest.steps.find((step) => step.id === id);
  }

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
    const objectives = quests.map(objective).filter((step) => step && !step.mode);
    for (const target of [...characters, ...objectives]) {
      const dx = target.x - p.x, dz = target.z - p.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= range) continue;
      if (requireFacing && dx * Math.sin(person.heading) + dz * Math.cos(person.heading) < distance * 0.4) continue;
      const y = ground(null, target.x, target.z);
      if (Math.abs(y - p.y) > 1.25 || !clearView(eye, target.x, y + (target.rig ? 1.45 : target.height ?? 0.3), target.z)) continue;
      closest = target;
      range = distance;
    }
    return closest;
  }

  function close() {
    if (!dialogue.open) return;
    dialogue.close();
    speaker = null;
    onDialogue(false);
  }

  function activeInteraction(target) {
    return !inputBusy() && !pursuitActive() && nearbyTarget(!dialogue.open) === target;
  }

  function saveProgress(quest, next) {
    progress.set(quest.id, next);
    onProgress?.();
  }

  function accept(character) {
    const quest = character.quest;
    if (stage(quest) !== 'available' || !activeInteraction(character)) return;
    const step = quest.steps[0];
    saveProgress(quest, { currentStepId: step.id, completedStepIds: [], completed: false });
    notify(`${quest.title} · ${step.next}`, 4);
  }

  function inspect(step) {
    const quest = quests.find((entry) => objective(entry) === step);
    if (!quest || !activeInteraction(step)) return;
    advance(quest, step);
  }

  function advance(quest, step) {
    const previous = record(quest);
    const next = quest.steps[previous.completedStepIds.length + 1];
    saveProgress(quest, { ...previous, currentStepId: next?.id ?? null, completedStepIds: [...previous.completedStepIds, step.id] });
    notify(next ? next.next : `Return to ${quest.giver.name}`, 4);
  }

  function passCheckpoint() {
    const mode = controller.activeMode;
    if (mode === 'person' || inputBusy() || pursuitActive()) return;
    const entity = controller.getActiveEntity();
    if ((mode === 'car' && (entity.train || entity.bike)) || (mode === 'kayak' && entity.boat === 'motorboat')) return;
    const speed = mode === 'kayak' ? entity.groundSpeed : Math.abs(entity.speed);
    if (!(speed >= 0.65)) return;
    const p = entity.position;
    for (const quest of quests) {
      const step = objective(quest);
      if (!step || step.mode !== mode || Math.hypot(step.x - p.x, step.z - p.z) > step.radius) continue;
      const surface = mode === 'kayak' ? waterLevel(step.x, step.z) : ground(null, step.x, step.z);
      if (surface == null || Math.abs(surface - p.y) > 3) continue;
      advance(quest, step);
      return;
    }
  }

  function finish(character, choice) {
    const quest = character.quest;
    if (stage(quest) !== 'turn-in' || !activeInteraction(character)) return;
    const reward = choice?.reward || quest.reward;
    saveProgress(quest, { ...record(quest), completed: true, rewardId: reward.id, ...(choice && { choiceId: choice.id }) });
    notify(`${quest.title} complete · ${reward.name} earned`, 5);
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

  function talk(character) {
    speaker = character;
    const quest = character.quest;
    title.textContent = quest ? `${character.name} · ${quest.title}` : character.name;
    dialogue.showModal();
    onDialogue(true);
    const goodbye = ['See you later', close];
    if (!quest) {
      say(character.greeting, [[character.topic, () => say(character.reply, [goodbye])], goodbye]);
      return;
    }
    switch (stage(quest)) {
      case 'available':
        say(quest.offer, [['I’ll help', () => { accept(character); close(); }], goodbye]);
        break;
      case 'objective': {
        const step = objective(quest);
        say(step.next + '.', [['Can you give me a hint?', () => say(step.hint, [goodbye])], goodbye]);
        break;
      }
      case 'turn-in': {
        const choices = quest.choices
          ? quest.choices.map((choice) => [choice.label, () => { finish(character, choice); close(); }])
          : [[quest.reward.name.endsWith('postcard') ? 'Take postcard' : 'Claim reward', () => { finish(character); close(); }]];
        say(quest.turnIn, [...choices, goodbye]);
        break;
      }
      default:
        say(quest.thanks, [goodbye]);
    }
  }

  function interact() {
    if (dialogue.open || inputBusy()) return false;
    const target = nearbyTarget();
    if (!target) return false;
    if (pursuitActive()) return true;
    if (target.rig) talk(target);
    else inspect(target);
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
    if (Math.hypot(camera.position.x - target.x, camera.position.z - target.z) > MARKER_DISTANCE) return;
    const surface = target.mode === 'kayak' ? waterLevel(target.x, target.z) : ground(null, target.x, target.z);
    if (surface == null) return;
    const y = surface + height;
    projected.set(target.x, y, target.z);
    if (projected.distanceToSquared(camera.position) > MARKER_DISTANCE ** 2) return;
    projected.project(camera);
    if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1
        || !clearView(camera.position, target.x, y, target.z)) return;
    marker.style.left = `${rect.left + (projected.x + 1) * width / 2}px`;
    marker.style.top = `${rect.top + (1 - projected.y) * rect.height / 2}px`;
    marker.hidden = false;
  }

  function discoveryPrompt() {
    const p = controller.getActiveEntity().position;
    for (const character of characters) {
      const distance = Math.hypot(character.x - p.x, character.z - p.z);
      if (distance < INTERACTION_DISTANCE && Math.abs(p.y - ground(null, character.x, character.z)) < 2) {
        if (controller.activeMode !== 'person') return `Get out to talk to ${character.name}`;
        if (nearbyTarget(false) === character) return `Face ${character.name} to talk`;
      }
      if (character.id === 'maya' && stage(character.quest) === 'available' && character.marker.hidden
          && distance >= INTERACTION_DISTANCE && distance < DIAG_DISCOVERY_DISTANCE
          && Math.abs(p.y - ground(null, character.x, character.z)) < 5) {
        const direction = p.z > character.z ? 'toward Burton Tower' : 'toward the bronze M';
        return `Find ${character.name} · ${Math.round(distance)} m ${direction}`;
      }
    }
    return '';
  }

  function update(dt, secondCamera) {
    passCheckpoint();
    crowd.begin();
    for (const character of characters) {
      const { x, z, rig } = character;
      const closeTo = (view) => Math.hypot(view.position.x - x, view.position.z - z) < CHARACTER_DISTANCE;
      if (closeTo(camera) || (secondCamera && closeTo(secondCamera))) {
        rig.update(dt, x, z, character.heading + Math.sin(rig.time * 0.65) * 0.14, ground);
        crowd.add(rig);
      }
      character.marker.hidden = true;
    }
    crowd.end();

    const busy = inputBusy();
    const pursued = pursuitActive();
    if (dialogue.open && (busy || pursued || nearbyTarget(false) !== speaker)) close();
    const controls = inputKind();
    for (const marker of stepMarkers) marker.hidden = true;
    prompt.hidden = true;
    if (busy || dialogue.open || (controls !== 'touch' && document.body.classList.contains('hud-minimized'))) {
      setTouchAction('');
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const width = secondCamera ? rect.width / 2 : rect.width;
    camera.updateMatrixWorld();
    for (const character of characters) {
      const marker = character.marker;
      const phase = character.quest ? stage(character.quest) : 'chat';
      if (marker.dataset.stage !== phase) {
        marker.dataset.stage = phase;
        marker.textContent = phase === 'available' ? '!' : phase === 'turn-in' ? '✓' : '●●●';
      }
      place(marker, character, 2.15, rect, width);
    }
    quests.forEach((quest, index) => {
      const step = objective(quest);
      if (step) {
        const marker = stepMarkers[index];
        if (marker.dataset.name !== (step.mode ? step.name : '')) marker.dataset.name = step.mode ? step.name : '';
        place(marker, step, step.mode ? 2 : (step.height ?? 0.3) + 0.8, rect, width);
      }
    });

    const target = nearbyTarget();
    const action = target ? target.rig ? 'Talk' : target.action || 'Inspect' : '';
    let text;
    if (target) {
      if (pursued) text = `Lose the police to ${action.toLowerCase()}`;
      else if (target.rig) text = `Talk to ${target.name}`;
      else text = `${action}${action === 'Look around' ? ' at' : ''} ${target.name}`;
    } else text = discoveryPrompt();
    setTouchAction(!pursued && action ? text : '', action);
    if (!text) return;
    if (prompt.lastElementChild.textContent !== text) prompt.lastElementChild.textContent = text;
    const key = prompt.firstElementChild;
    const label = controls === 'controller' ? 'D-pad ←' : 'U';
    if (key.textContent !== label) key.textContent = label;
    key.hidden = !action || pursued || controls === 'touch';
    prompt.style.left = `${rect.left + width / 2}px`;
    prompt.hidden = false;
  }

  function entries() {
    return quests.map((quest) => {
      const saved = record(quest);
      const phase = stage(quest);
      const step = objective(quest);
      const choice = quest.choices?.find((item) => item.id === saved?.choiceId);
      const reward = phase === 'completed' ? (choice?.reward || quest.reward).name : null;
      return {
        id: quest.id, title: quest.title, description: quest.description, phase,
        next: reward ? `${reward} earned` : step?.next || (phase === 'available' ? quest.available : `Return to ${quest.giver.name}`),
        destination: phase === 'completed' ? null : step || quest.giver,
        completedSteps: quest.steps.filter((item) => saved?.completedStepIds.includes(item.id)).map((item) => item.done),
        hint: step?.hint, footpath: quest.footpath, choice: choice?.label, reward,
      };
    });
  }

  function restore(saved) {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false;
    const restored = new Map();
    let invalid = false;
    for (const quest of quests) {
      if (!Object.hasOwn(saved, quest.id)) continue;
      const value = validateProgress(quest, saved[quest.id]);
      if (value) restored.set(quest.id, value);
      else invalid = true;
    }
    if (invalid && !restored.size) return false;
    progress.clear();
    for (const [id, value] of restored) progress.set(id, value);
    return true;
  }

  function validateProgress(quest, value) {
    if (!value || typeof value.completed !== 'boolean' || !Array.isArray(value.completedStepIds)) return null;
    const stepIds = quest.steps.map((step) => step.id);
    const done = value.completedStepIds;
    if (done.length > stepIds.length || !done.every((id, index) => id === stepIds[index])) return null;
    const next = stepIds[done.length] ?? null;
    if (value.currentStepId !== next || (value.completed && next)) return null;
    const choice = quest.choices?.find((item) => item.id === value.choiceId);
    const reward = value.completed ? (quest.choices ? choice?.reward : quest.reward) : null;
    if (value.completed && !reward) return null;
    if (value.rewardId !== reward?.id || value.choiceId !== (value.completed ? choice?.id : undefined)) return null;
    return { currentStepId: next, completedStepIds: [...done], completed: value.completed,
      ...(reward && { rewardId: reward.id }), ...(choice && { choiceId: choice.id }) };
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
      markerLayer.replaceChildren();
      prompt.hidden = true;
      for (const mesh of crowd.meshes) {
        mesh.removeFromParent();
        mesh.material.dispose();
      }
    },
  };
}

export { createQuests };
