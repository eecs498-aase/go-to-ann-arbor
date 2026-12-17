import test from 'node:test';
import assert from 'node:assert/strict';
import { createNpcInteractionRuntime } from './npc-interaction-runtime.js';
import {
  chooseDialogueScript,
  DEFAULT_DIALOGUE_SCRIPTS,
  getDialogueNode,
  resolveDialogueChoice,
  validateDialogueScripts
} from './npc-interactions.js';

function createFixture({ target = null, canTalk = true, beginResult = true, branching = false, scripts = DEFAULT_DIALOGUE_SCRIPTS } = {}) {
  const pedestrian = { x: 1, z: 0, placed: true, playerConversation: false, ...target };
  const player = { position: { x: 0, z: 0 } };
  const events = [];
  let talkAllowed = canTalk;
  let currentTarget = target ? { pedestrian, distance: 1, score: 1 } : null;
  const runtime = createNpcInteractionRuntime({
    getPedestrians: () => [pedestrian],
    getPlayer: () => player,
    canPlayerTalk: () => talkAllowed,
    findTalkTarget: () => currentTarget,
    chooseDialogueLine: (previous) => previous === 'Hello there.' ? 'Nice weather.' : 'Hello there.',
    ...(branching ? {
      dialogueScripts: scripts,
      chooseDialogueScript: (available, previous) => chooseDialogueScript(available, previous, () => 0),
      getDialogueNode,
      resolveDialogueChoice,
      validateDialogueScripts
    } : {}),
    beginPlayerConversation: (ped) => {
      events.push(['begin', ped]);
      if (beginResult) ped.playerConversation = true;
      return beginResult;
    },
    endPlayerConversation: (ped) => {
      events.push(['end', ped]);
      ped.playerConversation = false;
    },
    showDialogue: (notice, conversation) => events.push(['show', notice, conversation?.line]),
    hideDialogue: (notice) => events.push(['hide', notice])
  });

  return {
    runtime,
    pedestrian,
    player,
    events,
    setTalkAllowed(value) { talkAllowed = value; },
    setTarget(value) { currentTarget = value; }
  };
}

test('no talk target lets the existing get-in/out action run', () => {
  const { runtime, events } = createFixture();
  let legacyGetInCalls = 0;
  runtime.update();
  assert.equal(runtime.actionLabel, '');
  if (!runtime.handleAction()) legacyGetInCalls++;
  assert.equal(legacyGetInCalls, 1);
  assert.equal(events.length, 0);
});
test('a valid talk target starts one conversation and displays its dialogue', () => {
  const { runtime, pedestrian, events } = createFixture({ target: {} });
  runtime.update();
  assert.equal(runtime.actionLabel, 'Talk');
  assert.equal(runtime.handleAction(), true);
  assert.equal(runtime.actionLabel, 'Stop talking');
  assert.equal(runtime.activeConversation.pedestrian, pedestrian);
  assert.equal(runtime.activeConversation.line, 'Hello there.');
  assert.equal(pedestrian.playerConversation, true);
  assert.deepEqual(events.map(([kind]) => kind), ['begin', 'show']);
  assert.equal(events.at(-1)[2], runtime.activeConversation.line);
});

test('the shared action ends an active conversation and hides its matching dialogue', () => {
  const { runtime, pedestrian, events } = createFixture({ target: {} });
  runtime.update();
  runtime.handleAction();
  const notice = runtime.activeConversation.notice;
  assert.equal(runtime.handleAction(), true);
  assert.equal(runtime.activeConversation, null);
  assert.equal(pedestrian.playerConversation, false);
  assert.deepEqual(events.map(([kind]) => kind), ['begin', 'show', 'end', 'hide']);
  assert.equal(events.at(-1)[1], notice);
});

test('a rejected pedestrian start falls through to legacy get-in/out behavior', () => {
  const { runtime, events } = createFixture({ target: {}, beginResult: false });
  let legacyGetInCalls = 0;
  runtime.update();
  if (!runtime.handleAction()) legacyGetInCalls++;
  assert.equal(legacyGetInCalls, 1);
  assert.equal(runtime.activeConversation, null);
  assert.deepEqual(events.map(([kind]) => kind), ['begin']);
});

test('leaving talk range or becoming unable to talk ends the pedestrian pause', () => {
  const { runtime, pedestrian, player, events, setTalkAllowed } = createFixture({ target: {} });
  runtime.update();
  runtime.handleAction();
  player.position.x = 6;
  runtime.update();
  assert.equal(runtime.activeConversation, null);
  assert.equal(pedestrian.playerConversation, false);
  assert.deepEqual(events.map(([kind]) => kind), ['begin', 'show', 'end', 'hide']);

  const next = createFixture({ target: {} });
  next.runtime.update();
  next.runtime.handleAction();
  next.setTalkAllowed(false);
  next.runtime.update();
  assert.equal(next.runtime.activeConversation, null);
  assert.equal(next.pedestrian.playerConversation, false);
});

test('branching runtime carries script and node state through NPC replies until an end choice', () => {
  const { runtime, pedestrian, events } = createFixture({ target: {}, branching: true });
  runtime.update();
  assert.equal(runtime.handleAction(), true);
  assert.equal(runtime.activeConversation.scriptId, 'campus-walk');
  assert.equal(runtime.activeConversation.nodeId, 'greeting');
  assert.equal(runtime.activeConversation.line, 'Nice day for a walk.');
  assert.equal(pedestrian.playerConversation, true);

  const destination = runtime.selectResponse(0);
  assert.equal(destination.type, 'node');
  assert.equal(destination.nodeId, 'destination');
  assert.equal(runtime.activeConversation.line, 'I’m headed toward the Diag.');
  assert.equal(pedestrian.playerConversation, true);

  const campus = runtime.selectResponse(1);
  assert.equal(campus.nodeId, 'campus');
  assert.equal(runtime.activeConversation.line, 'There’s always something happening downtown.');
  assert.equal(pedestrian.playerConversation, true);

  assert.deepEqual(runtime.selectResponse(0), { type: 'end' });
  assert.equal(runtime.activeConversation, null);
  assert.equal(pedestrian.playerConversation, false);
  assert.deepEqual(events.map(([kind]) => kind), ['begin', 'show', 'show', 'show', 'end', 'hide']);
  assert.equal(events.at(-1)[1], 'Pedestrian: There’s always something happening downtown.');
});

test('invalid responses and terminal nodes leave the current branch unchanged', () => {
  const { runtime, pedestrian } = createFixture({ target: {}, branching: true });
  runtime.update();
  runtime.handleAction();
  const originalSession = runtime.activeConversation;
  assert.equal(runtime.selectResponse(-1), null);
  assert.equal(runtime.selectResponse(3), null);
  assert.equal(runtime.activeConversation, originalSession);

  runtime.selectResponse(1); // routes
  runtime.selectResponse(1); // final NPC line about trail bikes
  assert.equal(runtime.activeConversation.nodeId, 'bike-reminder');
  assert.equal(runtime.activeConversation.node.end, true);
  assert.equal(runtime.selectResponse(0), null);
  assert.equal(runtime.activeConversation.nodeId, 'bike-reminder');
  assert.equal(pedestrian.playerConversation, true);
  runtime.endConversation();
  assert.equal(pedestrian.playerConversation, false);
});

test('branching runtime avoids repeating the previous script across encounters', () => {
  const { runtime } = createFixture({ target: {}, branching: true });
  runtime.update();
  runtime.handleAction();
  assert.equal(runtime.activeConversation.scriptId, 'campus-walk');
  runtime.selectResponse(2);
  runtime.update();
  runtime.handleAction();
  assert.equal(runtime.activeConversation.scriptId, 'coffee-stop');
});

test('invalid branching script data cannot start a conversation', () => {
  const invalidScripts = [{ id: 'broken', start: 'missing', nodes: {} }];
  const { runtime, events } = createFixture({ target: {}, branching: true, scripts: invalidScripts });
  runtime.update();
  assert.equal(runtime.handleAction(), false);
  assert.equal(runtime.activeConversation, null);
  assert.deepEqual(events, []);
});
