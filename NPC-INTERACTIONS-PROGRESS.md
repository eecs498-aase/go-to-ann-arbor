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

### Remaining work

These helpers are not connected to the running game yet. Next, wire target updates and the contextual action into `main.js`; then add the pedestrian pause/resume API, screen-positioned dialogue marker, and dialogue panel in `index.html`/`style.css`. After integration, verify the flow in-game and confirm talking does not break getting into nearby vehicles.
