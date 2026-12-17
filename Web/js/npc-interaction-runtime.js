// Small runtime controller for the NPC interaction glue used by main.js. Game systems and UI stay injected so the
// target/action lifecycle can be unit-tested without booting the browser game.
export function createNpcInteractionRuntime({
  getPedestrians,
  getPlayer,
  canPlayerTalk,
  findTalkTarget,
  chooseDialogueLine,
  dialogueScripts = null,
  chooseDialogueScript,
  getDialogueNode,
  resolveDialogueChoice,
  validateDialogueScripts,
  beginPlayerConversation,
  endPlayerConversation,
  showDialogue,
  hideDialogue,
  maxConversationDistance = 4.5
}) {
  let talkTarget = null;
  let activeConversation = null;
  let previousLine = null;
  let previousScriptId = null;
  const branchingConfigured = dialogueScripts != null || chooseDialogueScript || getDialogueNode || resolveDialogueChoice;
  const branchingReady = branchingConfigured
    && Array.isArray(dialogueScripts)
    && typeof chooseDialogueScript === 'function'
    && typeof getDialogueNode === 'function'
    && typeof resolveDialogueChoice === 'function'
    && typeof validateDialogueScripts === 'function'
    && validateDialogueScripts(dialogueScripts).valid;

  function endConversation() {
    const session = activeConversation;
    if (!session) return false;
    activeConversation = null;
    endPlayerConversation(session.pedestrian);
    hideDialogue?.(session.notice);
    return true;
  }

  function beginConversation() {
    const pedestrian = talkTarget?.pedestrian;
    if (!pedestrian || !canPlayerTalk()) return false;
    let script = null, node = null, line;
    if (branchingConfigured) {
      if (!branchingReady) return false;
      script = chooseDialogueScript(dialogueScripts, previousScriptId);
      node = script && getDialogueNode(script);
      line = node?.npc;
      if (typeof line !== 'string' || !line.trim()) return false;
    } else {
      line = chooseDialogueLine(previousLine);
    }
    if (!line || !beginPlayerConversation(pedestrian)) return false;
    if (script) previousScriptId = script.id;
    else previousLine = line;
    activeConversation = {
      pedestrian,
      line,
      notice: `Pedestrian: ${line}`,
      ...(script ? { script, scriptId: script.id, nodeId: script.start, node, choices: node.choices } : {})
    };
    showDialogue?.(activeConversation.notice, activeConversation);
    return true;
  }

  function selectResponse(choiceIndex) {
    const session = activeConversation;
    if (!session?.script) return null;
    const transition = resolveDialogueChoice(session.script, session.nodeId, choiceIndex);
    if (!transition) return null;
    if (transition.type === 'end') {
      endConversation();
      return { type: 'end' };
    }
    if (transition.type !== 'node' || typeof transition.node?.npc !== 'string' || !transition.node.npc.trim()) return null;

    session.nodeId = transition.nodeId;
    session.node = transition.node;
    session.line = transition.node.npc;
    session.choices = transition.node.choices;
    session.notice = `Pedestrian: ${session.line}`;
    showDialogue?.(session.notice, session);
    return { type: 'node', nodeId: session.nodeId, node: session.node };
  }

  function update() {
    const player = getPlayer();
    if (activeConversation) {
      const target = activeConversation.pedestrian;
      const x = player?.position?.x ?? player?.x;
      const z = player?.position?.z ?? player?.z;
      const distance = Math.hypot(x - target.x, z - target.z);
      if (!canPlayerTalk() || !target.placed || !target.playerConversation || target.ragdoll
        || !Number.isFinite(distance) || distance > maxConversationDistance) endConversation();
    }
    talkTarget = canPlayerTalk() ? findTalkTarget(getPedestrians(), player) : null;
    return talkTarget;
  }

  // true means main.js should stop here; false lets its existing get-in/out handling continue unchanged.
  function handleAction() {
    if (activeConversation) return endConversation();
    if (talkTarget && beginConversation()) return true;
    return false;
  }

  return {
    get talkTarget() { return talkTarget; },
    get activeConversation() { return activeConversation; },
    get actionLabel() { return activeConversation ? 'Stop talking' : talkTarget ? 'Talk' : ''; },
    update,
    handleAction,
    selectResponse,
    endConversation
  };
}
