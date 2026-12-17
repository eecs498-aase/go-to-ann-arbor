// Pure interaction helpers. main.js will own input, camera projection and the dialogue UI; this module chooses
// which live pedestrian the player can talk to and which short line to show.

export const DEFAULT_DIALOGUE_LINES = Object.freeze([
  'Nice day for a walk.',
  'I’m headed toward the Diag.',
  'Have you been down to the river lately?',
  'There’s always something happening downtown.',
  'I love this time of year in Ann Arbor.',
  'Watch out for bikes on the trail!',
  'The river trail is a nice place to slow down.',
  'There are so many good places to grab a coffee.',
  'I always find a new route through downtown.',
  'The trees make this walk feel a little cooler.',
  'It’s nice to see people out enjoying the day.',
  'A little fresh air does wonders.',
  'The campus paths are lovely when they’re quiet.',
  'I could wander around town for hours.',
  'These neighborhoods have so much character.',
  'A walk is a good excuse to explore.',
  'There’s always another little park to find.',
  'Somewhere nearby smells like fresh coffee.'
]);

// Authored, short branching conversations for the next interaction increment. Runtime integration is separate; the
// current one-line dialogue flow continues to use DEFAULT_DIALOGUE_LINES until the branch UI is wired in.
export const DEFAULT_DIALOGUE_SCRIPTS = Object.freeze([
  {
    id: 'campus-walk',
    start: 'greeting',
    nodes: {
      greeting: {
        npc: 'Nice day for a walk.',
        choices: [
          { text: 'It is. Where are you headed?', next: 'destination' },
          { text: 'Any favorite places to walk?', next: 'routes' },
          { text: 'I should get going.', end: true }
        ]
      },
      destination: {
        npc: 'I’m headed toward the Diag.',
        choices: [
          { text: 'Enjoy the walk.', end: true },
          { text: 'The campus is lively around there.', next: 'campus' }
        ]
      },
      campus: {
        npc: 'There’s always something happening downtown.',
        choices: [{ text: 'See you around.', end: true }]
      },
      routes: {
        npc: 'The river trail is a nice place to slow down.',
        choices: [
          { text: 'I’ll check it out.', next: 'farewell' },
          { text: 'I’ll keep an eye out for bikes.', next: 'bike-reminder' }
        ]
      },
      'bike-reminder': {
        npc: 'Good idea—the trail can get busy.',
        choices: [],
        end: true
      },
      farewell: { npc: 'Enjoy the rest of your walk!', choices: [], end: true }
    }
  },
  {
    id: 'coffee-stop',
    start: 'greeting',
    nodes: {
      greeting: {
        npc: 'There are so many good places to grab a coffee.',
        choices: [
          { text: 'Any recommendations?', next: 'recommendation' },
          { text: 'A walk sounds better right now.', next: 'fresh-air' },
          { text: 'I should get going.', end: true }
        ]
      },
      recommendation: {
        npc: 'Somewhere downtown is a good place to start.',
        choices: [{ text: 'Thanks for the tip.', next: 'farewell' }]
      },
      'fresh-air': {
        npc: 'A little fresh air does wonders.',
        choices: [{ text: 'It sure does. See you around.', end: true }]
      },
      farewell: { npc: 'Enjoy your coffee hunt!', choices: [], end: true }
    }
  },
  {
    id: 'river-path',
    start: 'greeting',
    nodes: {
      greeting: {
        npc: 'Have you been down to the river lately?',
        choices: [
          { text: 'Not lately. Is it worth a visit?', next: 'river-tip' },
          { text: 'I like the trail on a quiet day.', next: 'trail-reply' },
          { text: 'I should get going.', end: true }
        ]
      },
      'river-tip': {
        npc: 'It’s a peaceful place to take a break from downtown.',
        choices: [{ text: 'I’ll have to visit soon.', end: true }]
      },
      'trail-reply': {
        npc: 'Me too. I love this time of year in Ann Arbor.',
        choices: [{ text: 'See you on the trail.', end: true }]
      }
    }
  }
]);

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

// Select a whole conversation once per encounter. Random is injectable for deterministic tests; a sole script may
// repeat because there is no alternative, matching chooseDialogueLine's behavior.
export function chooseDialogueScript(scripts = DEFAULT_DIALOGUE_SCRIPTS, previousScriptId = null, random = Math.random) {
  if (!Array.isArray(scripts)) return null;
  const usable = scripts.filter((script) => typeof script?.id === 'string' && script.id.trim()
    && getDialogueNode(script, script.start));
  if (!usable.length) return null;

  const alternatives = usable.length > 1 ? usable.filter((script) => script.id !== previousScriptId) : usable;
  const choices = alternatives.length ? alternatives : usable;
  const sample = Number(random());
  const bounded = Number.isFinite(sample) ? Math.max(0, Math.min(sample, 1 - Number.EPSILON)) : 0;
  return choices[Math.floor(bounded * choices.length)];
}

export function getDialogueNode(script, nodeId = script?.start) {
  if (!script?.nodes || typeof nodeId !== 'string' || !hasOwn(script.nodes, nodeId)) return null;
  const node = script.nodes[nodeId];
  return node && typeof node === 'object' && !Array.isArray(node) ? node : null;
}

// Choice indexes are zero-based here; the UI can map key 1/button 1 to index 0. Invalid choices are no-ops (null).
export function resolveDialogueChoice(script, nodeId, choiceIndex) {
  const node = getDialogueNode(script, nodeId);
  if (!node || !Array.isArray(node.choices) || !Number.isInteger(choiceIndex)
    || choiceIndex < 0 || choiceIndex >= node.choices.length) return null;

  const choice = node.choices[choiceIndex];
  if (choice?.end === true) return { type: 'end' };
  if (typeof choice?.next !== 'string') return null;
  const nextNode = getDialogueNode(script, choice.next);
  return nextNode ? { type: 'node', nodeId: choice.next, node: nextNode } : null;
}

// Returns all content/graph errors instead of throwing so tests and authoring tools can report them together.
export function validateDialogueScripts(scripts) {
  const errors = [];
  if (!Array.isArray(scripts) || scripts.length === 0) {
    return { valid: false, errors: ['Dialogue scripts must be a non-empty array.'] };
  }

  const ids = new Set();
  scripts.forEach((script, scriptIndex) => {
    if (!script || typeof script !== 'object' || Array.isArray(script)) {
      errors.push(`Script at index ${scriptIndex} must be an object.`);
      return;
    }
    const label = typeof script.id === 'string' && script.id.trim() ? script.id : `index ${scriptIndex}`;
    if (typeof script.id !== 'string' || !script.id.trim()) errors.push(`Script ${label} needs a non-empty id.`);
    else if (ids.has(script.id)) errors.push(`Duplicate dialogue script id: ${script.id}.`);
    else ids.add(script.id);

    const nodes = script.nodes;
    if (!nodes || typeof nodes !== 'object' || Array.isArray(nodes) || Object.keys(nodes).length === 0) {
      errors.push(`Script ${label} needs a non-empty nodes object.`);
      return;
    }
    if (typeof script.start !== 'string' || !hasOwn(nodes, script.start)) {
      errors.push(`Script ${label} has a missing start node: ${script.start}.`);
      return;
    }

    for (const [nodeId, node] of Object.entries(nodes)) {
      if (!node || typeof node !== 'object' || Array.isArray(node)) {
        errors.push(`Script ${label}, node ${nodeId} must be an object.`);
        continue;
      }
      if (typeof node.npc !== 'string' || !node.npc.trim()) errors.push(`Script ${label}, node ${nodeId} needs an NPC line.`);
      if (node.end !== undefined && node.end !== true) errors.push(`Script ${label}, node ${nodeId} has an invalid end marker.`);
      if (!Array.isArray(node.choices)) {
        errors.push(`Script ${label}, node ${nodeId} choices must be an array.`);
        continue;
      }
      if (node.choices.length > 4) errors.push(`Script ${label}, node ${nodeId} has more than four choices.`);
      if (node.end === true && node.choices.length > 0) errors.push(`Script ${label}, end node ${nodeId} cannot have choices.`);
      if (node.end !== true && node.choices.length === 0) errors.push(`Script ${label}, node ${nodeId} needs choices or an end marker.`);

      node.choices.forEach((choice, choiceIndex) => {
        const choiceLabel = `Script ${label}, node ${nodeId}, choice ${choiceIndex}`;
        if (!choice || typeof choice !== 'object' || Array.isArray(choice)) {
          errors.push(`${choiceLabel} must be an object.`);
          return;
        }
        if (typeof choice.text !== 'string' || !choice.text.trim()) errors.push(`${choiceLabel} needs response text.`);
        if (choice.end !== undefined && choice.end !== true) errors.push(`${choiceLabel} has an invalid end marker.`);
        const hasNext = typeof choice.next === 'string' && choice.next.trim().length > 0;
        const hasEnd = choice.end === true;
        if (hasNext === hasEnd) errors.push(`${choiceLabel} must have exactly one of next or end: true.`);
        if (choice.next !== undefined && !hasNext) errors.push(`${choiceLabel} has an invalid next node id.`);
        if (hasNext && !hasOwn(nodes, choice.next)) errors.push(`${choiceLabel} points to missing node ${choice.next}.`);
      });
    }

    const state = new Map();
    const reachable = new Set();
    let hasEnding = false;
    function visit(nodeId) {
      if (state.get(nodeId) === 1) {
        errors.push(`Script ${label} contains a cycle at node ${nodeId}.`);
        return;
      }
      if (state.get(nodeId) === 2) return;
      const node = nodes[nodeId];
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      state.set(nodeId, 1);
      reachable.add(nodeId);
      if (node.end === true && Array.isArray(node.choices) && node.choices.length === 0) hasEnding = true;
      for (const choice of Array.isArray(node.choices) ? node.choices : []) {
        if (choice?.end === true) hasEnding = true;
        else if (typeof choice?.next === 'string' && hasOwn(nodes, choice.next)) visit(choice.next);
      }
      state.set(nodeId, 2);
    }
    visit(script.start);
    if (!hasEnding) errors.push(`Script ${label} has no reachable ending.`);
    for (const nodeId of Object.keys(nodes)) {
      if (!reachable.has(nodeId)) errors.push(`Script ${label} has unreachable node ${nodeId}.`);
    }
  });

  return { valid: errors.length === 0, errors };
}

// Player uses the same x/z and heading convention as controllers.js: heading 0 faces toward +z.
// Facing pedestrians get a preference, but someone slightly behind the player can still be selected. Exact ties
// keep the first pedestrian in the stable crowd pool, so the marker does not jump between targets.
export function findTalkTarget(pedestrians, player, { maxDistance = 3, facingWeight = 0.45 } = {}) {
  if (!Array.isArray(pedestrians) || !player || !Number.isFinite(maxDistance) || maxDistance <= 0) return null;

  const x = Number.isFinite(player.x) ? player.x : player.position?.x;
  const z = Number.isFinite(player.z) ? player.z : player.position?.z;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;

  const heading = Number.isFinite(player.heading) ? player.heading : 0;
  const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
  let best = null;
  let bestScore = Infinity;

  for (const pedestrian of pedestrians) {
    if (!pedestrian?.placed || pedestrian.ragdoll || pedestrian.seat || pedestrian.node || pedestrian.conversation) continue;
    if (!Number.isFinite(pedestrian.x) || !Number.isFinite(pedestrian.z)) continue;

    const dx = pedestrian.x - x, dz = pedestrian.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance > maxDistance) continue;

    const facing = distance > 1e-6 ? (dx * forwardX + dz * forwardZ) / distance : 1;
    const score = (distance / maxDistance) * (1 - facingWeight * facing);
    if (score < bestScore) {
      best = { pedestrian, distance, score };
      bestScore = score;
    }
  }

  return best;
}

// Avoid repeating the immediately previous line where a pool has alternatives. Passing random makes this
// deterministic in tests and leaves the runtime free to use Math.random.
export function chooseDialogueLine(lines = DEFAULT_DIALOGUE_LINES, previousLine = null, random = Math.random) {
  if (!Array.isArray(lines)) return null;
  const usable = lines.filter((line) => typeof line === 'string' && line.trim());
  if (!usable.length) return null;

  const alternatives = usable.length > 1 ? usable.filter((line) => line !== previousLine) : usable;
  const choices = alternatives.length ? alternatives : usable;
  const sample = Number(random());
  const bounded = Number.isFinite(sample) ? Math.max(0, Math.min(sample, 1 - Number.EPSILON)) : 0;
  return choices[Math.floor(bounded * choices.length)];
}
