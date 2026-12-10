# Quests: design (Hackathon 3)

## Goal
Give the player goals that send them across town and know when they are done. The game has golf and fishing, but nothing that asks you to go anywhere.

## What the player sees
- A **Quests** button in the top toolbar (key **J**) opens a list: name, number of stops, and a check mark once finished.
- Picking one starts it. A small panel under the street signs shows `Campus Welcome · Stop 1 of 3 · Burton Tower · 790 ft`.
- The next stop is set as the GPS route on the minimap and full map.
- Reaching a stop shows a notice and moves to the next. The last one shows "Quest complete". A button on the panel quits.

## Quests
| Quest | Stops (landmark ids) |
|---|---|
| Campus Welcome | `diag` → `burton` → `union` |
| Game Day | `union` → `yost` → `stadium` |
| Down the River | `kerrytown` → `cascades` → `gallup` |

## Rules
- Any way of travelling counts: walk, car, bike, kayak or helicopter.
- A stop counts within its radius (default 40 m, wider for large buildings) **and** within 5 m of the ground, so flying over does not count.
- **No teleporting.** If the player moves more than 50 m in one frame (Teleport, the 1–5 travel keys, Reset), the quest is cancelled with a notice. Checking the jump itself covers every path without hooking each one.

## Where it hooks in
- **New `Web/js/quests.js`:** the quest data and a `QuestSystem` class, built the way `GolfPlay` is. It takes callbacks (`notice`, `setWaypoint`) and does not reach into other systems.
- **`main.js`:** create it beside `golf` and `fishing`; call `update(dt)` each frame with the player's position; set `mapSystem.waypoint`; add `snapshot`/`restore` for live reloads.
- **`index.html` and `css/style.css`:** the button, list and panel, hidden along with the rest of the HUD.
- Stop positions come from `LANDMARKS` in `city-config.js`.

## State
`{ active: { id, stop } | null, done: [ids] }`, saved with `save('quests')` and read with `load('quests')` from `lamp-game.js`, so progress survives a reload.

## Build order (test each step in the browser)
1. One quest with one stop: start it from the console, drive there, see the notice.
2. The panel, distance and GPS route.
3. Several stops, finishing, saving.
4. The toolbar list and all three quests.
5. The teleport and flying rules.

## Risks
- A landmark's point may be inside a building. Visit each stop and set its radius from where you can actually get.
- The map drops its route within 25 m of the end, and the player can clear it. The quest tracks distance itself and only sets the route when a stop begins.

## Not in this version
NPC dialogue, timers, rewards, controller menu support, and player 2 in split screen.
