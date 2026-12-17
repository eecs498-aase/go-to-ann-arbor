# NPC interactions implementation log

Design reference: [NPC-INTERACTIONS-DESIGN.md](./NPC-INTERACTIONS-DESIGN.md)

## 2026-12-10 — First implementation increment

### Completed

- Added `Web/js/npc-interactions.js` with two standalone helpers:
  - `findTalkTarget` selects a nearby eligible pedestrian, favors someone in front of the player, and returns the pedestrian, distance, and score. It skips inactive, seated, crossing, ragdolled, and already-conversing pedestrians. Equal scores keep the first pedestrian in the stable crowd list.
  - `chooseDialogueLine` picks a non-empty line from a supplied pool, avoids repeating the previous line when alternatives exist, and accepts an injected random function for deterministic tests.
- Added a small default pool of generic Ann Arbor dialogue lines.
- Added `Web/js/npc-interactions.test.mjs` with unit tests for invalid input, target distance and eligibility, facing preference, equal-distance tie-breaking, random line selection, and empty or single-line pools.

### Verification

Run from the repository root:

```sh
node --experimental-default-type=module --test Web/js/npc-interactions.test.mjs
```

Result: **8 tests passed, 0 failed.**

JavaScript syntax check:

```sh
sh Assets/Tools/check-js.sh Web/js/npc-interactions.js
```

Result: `checked`.

## 2026-12-10 — Pedestrian conversation API

### Completed

- Added `beginPlayerConversation(ped)` and `endPlayerConversation(ped)` to `pedestrian-system.js`, and exposed them through the existing `trafficSystem` returned by `traffic.js`.
- The API allows one conversation at a time, only with an active, grounded, walking pedestrian who is not crossing, seated, ragdolled, avoiding danger, or already talking to another pedestrian.
- While active, the pedestrian stops without changing route direction and faces the live on-foot player. Ending it resumes the route and delays another ambient pedestrian conversation briefly.
- The walking system releases the interaction if the player changes mode or teleports, the pedestrian is removed/reused, or danger interrupts them.
- `Web/js/npc-interactions.js` was not changed.
- Extracted the conversation state/facing calculations into `Web/js/pedestrian-conversation.js`, which is used directly by the walking system and can be unit-tested without loading Three.js or terrain modules.
- Added `Web/js/pedestrian-conversation.test.mjs` to cover eligibility, zero velocity during conversation, the player-facing heading supplied to `PersonRig.update`, and resuming without changing the pedestrian's route direction.
- Added `createPedestrianConversationApi`, the API controller instantiated by `pedestrian-system.js`, and `Web/js/pedestrian-system.test.mjs` to verify its begin/end behavior, single-active-pedestrian lock, and live player-mode check.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/pedestrian-system.js Web/js/traffic.js Web/js/pedestrian-conversation.js
node --experimental-default-type=module --test Web/js/npc-interactions.test.mjs Web/js/pedestrian-conversation.test.mjs Web/js/pedestrian-system.test.mjs
```

Result: syntax check passed; **16 tests passed, 0 failed**. Unit tests confirm the API state changes and heading value used by the render path; visual confirmation of the rendered turn still needs an in-game check.

## 2026-12-10 — Main input and target integration

### Completed

- `main.js` imports `findTalkTarget` and `chooseDialogueLine` from `npc-interactions.js` and refreshes the target after `trafficSystem.update(...)` each frame.
- The shared get-in/out action now starts a conversation with the selected nearby pedestrian, and the same action ends an active conversation. F, gamepad X, and touch therefore use the same behavior.
- If there is no valid talk target, the action falls through to the pre-existing get-in/out logic unchanged, preserving vehicle, bus, bench, swing, and activity interactions.
- A short randomly selected line is shown in an initially hidden, accessible dialogue panel in `Web/index.html`. The speaker and line are assigned with `textContent`.
- The panel uses the HUD glass surface, maize accent, responsive width, and bottom-centre placement above the controls. It focuses the non-modal dialog for screen-reader announcement and has a Close button.
- The existing interaction action and Escape close the panel; walking away releases the conversation through the runtime update. The button hint also explains the keyboard close action.
- `getInNow()` reports “Talk” or “Stop talking” while appropriate.
- Extracted the state and action-routing glue used by `main.js` into `Web/js/npc-interaction-runtime.js`, allowing the shared-action behavior to be tested without booting the DOM/WebGL game.
- Added `Web/js/npc-interaction-runtime.test.mjs` to cover starting/ending a conversation, letting the legacy action run without a target or when a pedestrian rejects the start, and releasing a conversation after leaving range or changing player state.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/main.js Web/js/npc-interaction-runtime.js Web/js/npc-interactions.js Web/js/pedestrian-system.js Web/js/traffic.js Web/js/pedestrian-conversation.js
node --experimental-default-type=module --test Web/js/npc-interaction-runtime.test.mjs Web/js/npc-interactions.test.mjs Web/js/pedestrian-conversation.test.mjs Web/js/pedestrian-system.test.mjs
```

Result: JS syntax check passed, **21 tests passed, 0 failed**, and the HTML parser accepted `Web/index.html`. The runtime tests exercise the controller called by `main.js`, but do not boot the browser game or visually verify the panel; an in-game check is still needed.

## 2026-12-17 — Expanded ambient dialogue pool

### Completed

- Expanded `DEFAULT_DIALOGUE_LINES` from 6 to 18 short, generic Ann Arbor lines. The existing random selection and no-immediate-repeat behavior is unchanged.
- Added a test confirming the default pool has distinct, non-empty lines and that selecting with any current line as the previous line returns a different entry.
- Added a deterministic selection test that asserts each of the 12 new dialogue suggestions is still present and can be selected from the default pool.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/npc-interactions.js
node --experimental-default-type=module --test Web/js/npc-interactions.test.mjs
```

Result: syntax check passed; **10 tests passed, 0 failed**.

## 2026-12-17 — Branching dialogue schema and helpers

### Completed

- Added `DEFAULT_DIALOGUE_SCRIPTS` with three short authored conversations using the existing generic lines as openings and replies. Each node contains an NPC line and up to four response choices; choices lead to another node or end the conversation.
- Added pure helpers to select a script without repeating the previous script where alternatives exist, retrieve a node, resolve a choice, and validate script IDs, nodes, choices, references, reachability, endings, and cycles.
- Kept the current flat line pool and runtime flow unchanged; the new scripts are not yet connected to the dialogue panel.
- Added tests for selection, script/node lookup, branch/end/invalid choice resolution, valid default graphs, and invalid graph data.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/npc-interactions.js
node --experimental-default-type=module --test Web/js/npc-interactions.test.mjs
```

Result: syntax check passed; **15 tests passed, 0 failed**.

## 2026-12-17 — Runtime branch state and response handling

### Completed

- Extended `createNpcInteractionRuntime` with optional branching-script dependencies. When configured with validated script data, a conversation stores its selected script, current node, NPC line, and choices.
- Added `selectResponse(index)`: valid choices advance to the next node and display its NPC line; an end choice closes the conversation and releases the pedestrian. Invalid indexes leave the current node unchanged. A terminal NPC node remains open for the usual close action.
- The runtime remembers the previous script and avoids starting it again when another script is available.
- Kept `main.js` on the existing flat-line path for now; the branch state is not yet connected to response inputs or choice buttons.
- Added runtime tests for multi-node transitions, terminal nodes, invalid responses, script non-repeat, and rejecting invalid script data.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/npc-interaction-runtime.js Web/js/npc-interactions.js
node --experimental-default-type=module --test Web/js/npc-interaction-runtime.test.mjs Web/js/npc-interactions.test.mjs
```

Result: syntax check passed; **24 tests passed, 0 failed**.

## 2026-12-17 — Branching choices in the dialogue panel

### Completed

- Wired `DEFAULT_DIALOGUE_SCRIPTS` and the script helpers into `main.js`; new conversations now use the branching runtime.
- Added accessible response buttons to the dialogue panel. Choice text is assigned with `textContent`; buttons work with mouse and touch.
- Added response-only keyboard bindings U, I, O, and P, shown beside the available choices. They are handled only during an active conversation and do not overlap the game's movement keys, 1–5 travel modes, or existing global shortcuts.
- Added controller D-pad navigation and A-to-select while a conversation is active. X still uses the shared start/close action. The D-pad's normal siren, radio, and zoom actions are suppressed only during the conversation; movement on the left stick remains available so walking away still ends the exchange.
- Prevented Space on a focused response button from also triggering the player's jump/brake input; Enter and Space activate the focused response button.
- Preserved Escape, the panel Close button, walk-away cleanup, and the existing get-in/out fallback when no talk target exists.
- Extracted the response input mapping into `npc-dialogue-input.js` and added five focused tests for keyboard gating, available-choice limits, focused button activation, D-pad wraparound/A selection, and Space/jump separation.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/main.js Web/js/gamepad-controls.js Web/js/controllers.js Web/js/npc-dialogue-input.js
node --experimental-default-type=module --test Web/js/npc-dialogue-input.test.mjs Web/js/npc-interaction-runtime.test.mjs Web/js/npc-interactions.test.mjs Web/js/pedestrian-conversation.test.mjs Web/js/pedestrian-system.test.mjs
```

Result: syntax check passed; **37 tests passed, 0 failed**. `git diff --check` passed. The tests cover the input decisions and runtime branches, but the DOM button rendering and full in-game flow still need browser verification.

### Remaining work

Add the screen-positioned overhead dialogue marker and verify the complete branching flow in-game across keyboard, controller, and touch, including walk-away cleanup and get-in behavior with no talk target.
