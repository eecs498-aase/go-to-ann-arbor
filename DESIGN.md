# Ann Arbor landmark walk

## Gameplay

Choose **Start landmark walk** on the HUD or full map (M). Each walk visits Burton Memorial Tower’s east side, the Diag campus walk, and the Liberty Street entrance to Graffiti Alley in a shuffled order. Replay picks a different order and starts away from the previous finish. GPS routes to the first landmark and advances at each check-in. A personal waypoint takes priority. Travel any way you like. Each stop checks in automatically when you are on foot within 25 m of its viewpoint. Arriving by teleport counts once on foot.

The walk is opt-in. Players can take detours, switch modes, or use other activities at any time. A HUD line shows the next objective. Each check-in shows a banner with the landmark name and count, headed **Objective complete** or, at the last stop, **Mission complete · 3/3**. The quest line then hides. Player one can replay the walk during the session.

**Clue Hunt** is a second option on the HUD and full map. It uses the same shuffled stops. Arriving on foot reveals a clue about an object modeled at that landmark. The player finds it and selects **Check clue**. **Hint** zooms the map to the answer. A successful check advances the GPS to the next landmark and the third solve completes the hunt.

## Technical approach and affected files

The game runs directly from `Web/` as static ES modules. `Web/js/main.js` connects controllers, the map, and activities such as golf to the Three.js update loop. The tour fits that architecture with one proximity check per active update.

| File | Proposed responsibility |
| --- | --- |
| `Web/js/quests.js` (new) | Shuffle the three stops at the start of each walk (`burton`, `diag`, `graffiti`) and track the current index. Given the player’s x/z position, on-foot status and current target, advance once when horizontal distance is ≤25 m. Return the check-in or completion event for the UI. |
| `Web/js/main.js` | Look up stop names in `LANDMARKS` and arrival coordinates in `TELEPORT_LOCATIONS`, both in `city-config.js`. After `controllerManager.update`, read `getActiveEntity().position` from player one. Count Walk mode (`activeMode === 'person'`) when the person is off the bus (`!person.onBus`). Bind map buttons, update the HUD on progress changes, and announce check-ins with `showNotice`. |
| `Web/index.html`, `Web/css/style.css` | Add a start/replay button and an active-tour **Route to next stop** button to the full map. Style the progress line with the existing HUD panels. |

**Navigation and feasibility.** On start, replay, an intermediate check-in with no personal waypoint, or **Route to next stop**, copy the current viewpoint into `mapSystem.waypoint` as `{ x, z, name }`. The existing `city-map.js` draws the route on both maps and clears it near arrival. When the radar is hidden, starting the walk opens the full map. Track the objective separately so a driver can follow the route, park, and check in on foot after the route disappears.

## Acceptance criteria and testing

- Exercise the quest logic with fixed positions. At 26 m the count holds. At 25 m on foot it advances once. Lingering, visiting a later stop early, passing in a vehicle (including as a bus passenger), and arrivals by player two leave the count unchanged. Check player ownership in split screen.
- Serve `Web/` locally and play the route. Verify the objective and count after each arrival, including a bike-to-walk check-in and a teleport. Follow both automatic route changes without pressing the route button. Confirm one completion notice and a replay starting at 0/3 with a different order.
- Before starting, walk through the first stop and verify that the progress line stays hidden and no check-in fires. Set a personal waypoint and start the walk. Verify that the first route appears automatically, inspect it on both maps, replace it with a personal waypoint, and finish on foot. Confirm that check-ins preserve the personal waypoint and map search and teleport still work.
- Run `sh Assets/Tools/check-js.sh Web/js/quests.js Web/js/main.js` and check the output for syntax failures.
- In Clue Hunt, try checking at the entrance, on a bike, and beside the answer on foot. Only the last check should advance. Verify the hint marker stays visible nearby, all three solves and replay work, and Landmark Walk still checks in automatically.

## Expanded scope · December 11

The original Landmark Walk design was committed in `75d25dc`. The first draft PR added Clue Hunt in `801cdaa`. This addendum records the activities and onboarding added after that draft.

| Addition | Implementation | Acceptance check |
| --- | --- | --- |
| Postcard Challenge | Match an in-game photograph of Graffiti Alley. `postcard.js` crops the rendered view and compares camera position and orientation with the reference. A match saves the player’s photo through Lamp storage. | Reject a shot from a vehicle. Follow movement and aim hints on foot, compare both photos, and reopen after reload to see the saved match. |
| Parachute Darts | Start above Pioneer High’s track. `parachute-darts.js` uses the field coordinates from `football-fields.js` and the chute and landing physics from `controllers.js`. Safe landings score at 4, 12 and 24 m from center. | Verify all three rings, a miss, and a hard landing. Retry from the same drop, retain the closest safe landing on reload, and exit midair to resume normal parachuting. |
| First-visit feature guide | After the first rendered frame, `feature-guide.js` anchors a HUD bubble to each of the four activities. Players can advance, skip, play immediately, or reopen the guide. | Check the four targets at desktop and phone widths, keyboard navigation, direct activity launch, and remembered dismissal. |

The additions share the existing HUD in `Web/index.html` and `Web/css/style.css`. `main.js` connects the activities to player one, the camera and the render loop. Airborne parachutists and bus passengers are ineligible for on-foot objectives. Quest progress lasts for the session. Postcards, best landings and guide dismissal are stored on the device.
