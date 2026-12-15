# Diag Scavenger Hunt

## Player experience

The player finds five hidden items on foot around the Diag and nearby Central Campus paths. Start with a **3:30 time limit** and aim for a two-to-four-minute first successful run.

### The Lost & Found Club

Set up a large student club booth in the main Diag plaza, just east of the bronze M. Give it a blue-and-maize striped awning, a painted squirrel holding a magnifying glass, and a little table with an upturned acorn tin and an empty tray marked **Found Things**. Hang a large **SCAVENGER HUNT** sign above the booth so players can recognize the activity from the path. Keep the plaza paths and Maya’s interaction area clear. Put readable signs on all four sides and show a nearby distance and direction cue from either Diag arrival. The full map shows a labeled **Lost & Found Club** start marker and a **Find scavenger hunt** action.

Jun, the student running the booth, waves when the player walks up. The empty tray has five outlined spaces so players can see the goal before accepting. During the hunt, the HUD mirrors those five spaces and fills each one with the matching item icon, its name, and a soft chime. After a successful run, Jun gives a short cheer on the results screen and stamps the result **FOUND ALL FIVE**. On a timeout, Jun offers a friendly line about the items found and a **Retry** button.

Approaching the sign offers **Talk** or **Start hunt**. Nothing starts automatically. Give the player this short scripted introduction.

> Welcome to the Lost & Found Club! Our squirrel mascot hid five campus keepsakes and forgot where. You’ve got three minutes and thirty seconds to find them. Look for a little glint when you get close, and ask for a hint if you’re stumped. Ready to outsmart a squirrel?

Show **Begin** and **Not now**. The clock starts when **Begin** closes the introduction and restores walking controls. During the hunt, show **time remaining**, **items found out of 5**, **Hint**, and **Quit**. The player can collect in any order. A pickup confirms which item was found and updates the count once. Find all five to finish immediately. Running out of time shows how many were found and offers another attempt.

The results show the run’s time or timeout count, the best completed time, **Retry**, and **Done**. Retry uses a fresh layout and starts from the same marked area for comparable results. An active hunt can be quit through the HUD, the full map, or the relevant controller shortcut. A quit keeps the player at their current location and leaves their best time intact.

Police pursuit has no effect on the hunt. A player being chased can start, collect items, request hints, finish, save a best time, and retry. If a chase starts during the introduction or the hunt, the dialogue and run continue normally, and the countdown follows its usual timing.

## Search area and hiding spots

Author a compact polygon around the central Diag paths, the exterior Hatcher approach, the open walk toward Ingalls Mall, and the nearby east and west paths. Start with an area about **120–160 meters across**, then tune its extent after walking it in the game. Keep the hunt on exterior pedestrian ground and use the surveyed paths and bronze M coordinates to anchor the placement pass. [city-config.js](../Web/js/city-config.js) · [diag-m.js](../Web/js/diag-m.js)

| Item | Candidate zone | Example hint |
| --- | --- | --- |
| Blue library bookmark | Exterior Hatcher approach | “Look near the library steps, where the path opens up.” |
| Maize enamel pin | Outer edge of the central Diag paving | “Check the edge of the plaza by the bronze M.” |
| Tiny clock postcard | Ingalls Mall-facing campus path | “Follow the path toward the tower.” |
| Folded campus sketch | East-side path and seating | “Look beside a place to pause along the east walk.” |
| Block-M pennant | West-side paths near a junction | “Follow the west walk to where two paths meet.” |

Give each item three or four hand-checked candidate spots. Select one per zone at the start and keep that selection for the entire attempt. Generate a new selection on Retry and exclude the immediately previous full layout when another valid layout exists. Check minimum spacing and reject layouts that produce awkward loops or hide multiple items in the same cluster. Every candidate must be reachable from a public ground-level path, with suitable terrain height and a clear approach. Avoid building interiors, roofs, traffic lanes, and places where parked vehicles or props can cover a pickup. Use a seed that tests can set so a problematic layout can be reproduced.

Give each candidate its own hint, tied to a visible nearby landmark. **Hint** reveals one short clue for an unfound item. Repeat requests cycle through the remaining items, and the timer keeps running. Keep the collectible prop visible at close range. Within **12 meters**, show a warm gold star about **0.9 meters above the ground**, with a dark outline for contrast against bright pavement. Let it gently grow and brighten over a **1.4-second cycle**. Use a steady gold star with reduced motion enabled. Check visibility at the star’s height so solid geometry hides it. At roughly **2 meters**, show **Pick up [item]** when the player is grounded and close enough.

The full map shows a shaded, labeled search boundary and the start pin. The minimap can show the boundary where it fits. The map never draws item pins or reveals candidates on hover. Keep elapsed search time running with the map open and give the map its own visible **Quit hunt** action. Opening the map during an attempt should provide a read-only view of the hunt area so the map’s normal click-to-teleport action cannot skip the walk.

## Fit with the current game

- **Pickup and introduction.** The quest system already checks grounded on-foot mode, distance, facing, and obstruction for interactions. Use those checks for pickups and reuse the quest dialogue’s focus and choice behavior for the scripted introduction. Keep pursuit state out of hunt eligibility and dialogue handling. Give the hunt its own count and lifecycle, since it has a timer and accepts items in any order. [quests.js](../Web/js/quests.js) · [main.js](../Web/js/main.js)
- **Timing, results, and records.** The time trial already has explicit start, a monotonic timer, Retry, Quit, and a results dialog. Follow that lifecycle for the hunt. Save the fastest unrounded completion time for the current hunt revision. Display partial progress on timeout. Keep current layouts and active runs in memory, so a reload cannot resume or submit an interrupted attempt. [time-trial.js](../Web/js/time-trial.js) · [time-trial-rules.js](../Web/js/time-trial-rules.js) · [lamp-game.js](../Web/lamp-game.js)
- **Map and HUD.** Add an activity overlay to the existing full map and minimap draw paths. Give it only the public boundary and start position. Keep the private item coordinates in the hunt runtime. Restore the previous map guidance when the hunt ends. [city-map.js](../Web/js/city-map.js)
- **Input and lifecycle.** Route start, pickup, hint, and quit through keyboard, controller, and touch actions. Allow one timed activity at a time, and give active hunt pickups priority over overlapping quest actions. Keep player two’s controls available in split-screen and credit pickups only to the primary player. Starting and collecting require being on foot. Switching to a vehicle, teleporting through another game entry point, or resetting ends the attempt before it can save a result. [main.js](../Web/js/main.js) · [gamepad-controls.js](../Web/js/gamepad-controls.js) · [touch-controls.js](../Web/js/touch-controls.js)

## Implementation sequence and acceptance checks

| Step | Deliverable | Acceptance checks |
| --- | --- | --- |
| 1 | Walk the area and author the start, search boundary, and candidate spots | Approach from the normal Diag arrivals. Confirm the sign is visible, every candidate is reachable on foot, and Maya remains easy to reach. |
| 2 | Build the randomized hunt state, pickup rules, and countdown | Test seeded layout selection, a different Retry layout, exact item count, collection in any order, duplicate pickup, final pickup at the deadline, timeout, and quitting without saving a result. Use an injected clock for timing tests. |
| 3 | Add the introduction, search feedback, HUD, and map | Verify the timer starts on **Begin** and stays visible. Test sparkle at close range and through an obstruction, pickup prompts, hint cycling, a map with no item coordinates, and quitting from the map with all supported inputs. |
| 4 | Add best-time persistence, Retry, and gameplay checks | Verify slower runs and partial runs preserve the best. Test starting during pursuit, a pursuit beginning during the introduction or countdown, and completing and retrying while pursued. Check that the timer, hints, pickups, and best-time saving behave normally. Test reload, blocked relocation, both timed activities, and split-screen. Walk several randomized layouts as a new player and tune any spot that makes the two-to-four-minute target unrealistic. |
