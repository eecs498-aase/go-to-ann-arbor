# The Curse of the Block M

## Overview and Motivation

Stepping on the Diag’s bronze Block M curses the player before their final exam. Three riddles turn familiar campus landmarks into a short mystery and give players a reason to explore on foot.

## Player Experience

The panel opens with “Your exam ticket goes blank. Three lines appear in bronze ink. Follow them to get your luck back.” Correct arrivals restore Knowledge, Wisdom, and Courage in that order. Restored words stay visible through completion, and each arrival reveals the next clue or the ending. The answers below are for implementation.

| Clue | Answer |
| --- | --- |
| “I have four faces and no eyes. My bronze voices tell the hour. Stand where you can look up at me.” | Burton Memorial Tower |
| “I wear a row of columns. Inside, a whisper can reach the back row. Find the doors where the audience gathers.” | Hill Auditorium |
| “I wear a crown of stone above my red-brick walls. Students come from across campus to gather under my roof. Find my front steps on State Street.” | Michigan Union |

At 3/3, the panel reads “Your exam ticket is whole again. The curse is lifted. Good luck on your final!”

## Scope

- **MVP** · Automatic location activation, three ordered riddles and location checks, a clue and progress panel, completion text, and one-time transitions for the primary player.
- **Stretch** · Exam countdown, hints, collectible charms, sound and visual effects, and a quest-only restart.

## Technical Design

- **Map and triggers** · `Web/js/landmarks.js` builds the Block M through `buildDiagM()` and all three destinations through `buildCampusLandmarks()`, using footprints in `Web/js/city-geodata.js`. Export the inlay center from `Web/js/diag-m.js` and use its 2 m radius at (839.5, 300.5). Use `TELEPORT_LOCATIONS` in `Web/js/city-config.js` as scouting references in clue order: (866, −2), (736, 8), and (648, 470). Place 8 m zones on walkable approaches near the tower, auditorium doors, and Union steps after checking them in play. The Union viewpoint is across State Street. World x/z are east/south in meters and y is height.
- **State and loop** · Keep a small quest module with idle, active (clue index 0–2), and complete states. In `Web/js/main.js`, the Lamp runtime calls `frame()`. Sample the primary `controllerManager.entities.person` after `controllerManager.update()`, which runs `updatePerson()` in `Web/js/controllers.js`. Require active mode `person`, grounded and unmounted, with y close to `terrain.js`’s `groundHeight()`. Check only the current target and allow one transition per frame. Disjoint zones and terminal completion prevent repeats. Teleport can count if the player lands on foot inside the target. Keep progress for the running session and clear it on reload or `resetGame()`.
- **HUD** · Add a passive `aria-live="polite"` panel to `Web/index.html`, styled with the existing HUD classes in `Web/css/style.css`. Update text only on transitions, keep the completion message visible, and respect Clean View and the full map overlay.

## Implementation Plan

1. Walk-check the four zones and tune the outdoor centers.
2. Add the quest state and connect the post-movement check and game reset.
3. Add the panel and run the acceptance checks.

## Trigger validation

The quest uses the existing world coordinates in meters. The destination circles each have an 8 m radius.

| Trigger | Scouting point | Quest center (x, z) | Placement |
| --- | --- | --- | --- |
| Block M | (839.5, 300.5) | (839.5, 300.5) | Shares the bronze rim's 2 m radius and center. |
| Burton Memorial Tower | (866, −2) | (820, 20) | Open Ingalls Mall approach east of the tower. The scouting circle overlaps a surveyed building. |
| Hill Auditorium | (736, 8) | (769, 93) | Forecourt just south of the modeled lobby steps, facing North University Avenue. The scouting point is behind the lobby. |
| Michigan Union | (648, 470) | (614, 492.5) | Approach directly outside the State Street portal. The scouting point is across the street. |

The circles clear the surveyed building footprints and the hand-modeled campus building colliders. Live walk-through verification is pending.

## Testing and Acceptance Criteria

Serve `Web/` as described in `README.md`. Run `Assets/Tools/check-js.sh` on changed modules and inspect for `FAILED` lines. Use manual browser play for gameplay checks. The repository has a syntax checker but no automated gameplay suite.

- Walk onto the M to see clue one at 0/3. Fly over it or pass in a vehicle and confirm the quest stays idle.
- Visit a later landmark out of order. Then walk the intended route and confirm progress advances once per correct arrival. Linger, revisit the M and earlier stops, and verify the current clue stays put.
- Verify the last stop shows 3/3 and the ending once. Revisit the route and confirm completion stays fixed until game reset or reload.
- Check vehicle switching, walking, map and teleport, HUD toggling, and split screen. Verify that player two’s movement leaves quest progress unchanged.
