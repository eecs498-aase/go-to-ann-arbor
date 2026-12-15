# Downtown time trial plan

## First playable version

Build one downtown loop, **Main Street Loop**, with a car category and a bicycle category. Both use the same route and checkpoint order. Each category has its own personal best. A run should take about one to three minutes once started, including ordinary downtown turns and traffic. Time spent finding the start or waiting through the countdown is outside the recorded result.

A **Time Trial** flag on Main Street between William and Liberty marks the start. Show the same flag on the full map and let players preview the route and set a waypoint to the start. A qualified player can stop in the marked starting area in a standard car or on a bicycle. Show the vehicle category and its best time, then let the player explicitly choose **Start time trial**. Walking or driving through the starting area leaves the activity idle.

### Proposed course

Use the existing street data for the route and test both categories in the game before fixing gate positions. The candidate is roughly one kilometer. It follows the mapped southbound direction on Fifth. Put gates on the intended road after major turns so they confirm the turn and avoid encouraging players to rush an intersection. The exact lane, start bay, crossing heights, gate spacing, and road widths need a walkthrough in the actual build. [city-geodata.js](../Web/js/city-geodata.js) · [road-network.js](../Web/js/road-network.js)

| Order | Street segment | Placement intent |
| --- | --- | --- |
| Start | South Main between William and Liberty | Stage in the middle of the northbound travel lane on South Main. |
| 1 | Main, north of Liberty | Carry the rider past Liberty toward Washington. |
| 2 | East Washington, after Fourth | Confirm the eastbound leg and cue the turn onto Fifth. |
| 3 | South Fifth, after the turn from Washington | Show the suggested route down Fifth past Liberty. |
| 4 | East William, west of Fifth | Confirm the right turn onto William. |
| 5 | Main, north of William | Confirm the turn back onto northbound Main. |
| Finish | Main near the start staging area | End the run at a distinct checkered line on the same northbound leg. |

Playtest the loop at an ordinary pace in both modes. If bicycle runs regularly exceed three minutes, shorten the course before release. Keep standard traffic and signals, and allow players to wait at a light. Choose a start and retry position clear of moving traffic and check that temporary street closures leave the course usable.

## Start, run, finish, and quit

1. **Start.** Require a stopped player in the marked area using an eligible vehicle and facing the first leg. The player selects **Start time trial** from a contextual action or nearby start panel. Explain briefly if they need to stop, face the start, or switch vehicles. The map preview can guide them there from anywhere.
2. **Countdown.** Show large **3, 2, 1, GO** cues. Hold the vehicle at rest in the starting area for the three-second countdown. Sample fresh input at GO so a held throttle or stick cannot move early. If a collision pushes the vehicle out of its start slot, cancel the countdown and let the player stage again. Record the start time at GO.
3. **Run.** Keep the elapsed time, vehicle category, and checkpoint count in a compact HUD. Draw a bright, numbered gate in the world for the next checkpoint. Show the same checkpoint on the full map and minimap, with a distinct finish flag for the last gate. A short sound and visual cue confirm each valid crossing. Use the authored course line to preview the next leg, so ordinary GPS routing cannot point across the course.
4. **Finish.** When the player touches the finish after every checkpoint, capture the finish timestamp and compare it against that category's saved best. Show **Your time**, **Best time**, and **New personal best** when applicable, with **Retry** and **Back to driving** or **Back to riding**. During the result screen, give its controls priority over gameplay. Retry closes the prior attempt, stages the same vehicle category at the start through the game's existing placement path, and begins a fresh countdown. If the staging area is blocked, let the player return to a clear start slot.
5. **Quit.** Provide a persistent **Quit trial** action during both countdown and the run. Make it available on keyboard, controller, and touch, and keep it available if the full map is open. An explicit quit ends immediately, keeps the player's current position, and restores ordinary controls and map guidance. Use a separate short message for an invalidated attempt so the player understands what happened.

## Fit with the current game

- **Run state.** Add a small activity module with a single active attempt and the states idle, countdown, running, results, and ended. Keep course geometry, gates, and start slots in authored course data. Use one timing and validation path for both vehicle categories. The quest checkpoint code already demonstrates positions, travel modes, and a progress HUD, but the time trial needs its own strict course validator and lifecycle. [quests.js](../Web/js/quests.js) · [main.js](../Web/js/main.js)
- **Frame timing.** Sample the primary player's vehicle position around its movement update and validate the resulting segment once movement and collision resolution are complete. Use a monotonic clock for countdown, elapsed time, and finish. The physics step in `main.js` is capped at 50 ms, so summing it would undercount time on a slow frame. Interpolate a valid finish crossing between consecutive samples where practical. [main.js](../Web/js/main.js)
- **Map.** Add an activity overlay to the existing coordinate and rendering system. Before the run, selecting its flag shows the preview. During the run, the trial overlay takes priority over quest and manual GPS guidance while preserving those selections for later. The full map stays readable with the clock running. Disable any map action that can relocate the player during a run. The game's ordinary map click currently teleports, so this needs an explicit trial guard and a clear **Quit trial** action. [city-map.js](../Web/js/city-map.js)
- **Inputs.** Use the same eligibility and start action for keyboard, controller, and touch. Audit existing bindings before choosing shortcuts. Keep **F / controller X** assigned to the existing enter and exit behavior. If the player uses it to leave the competition vehicle, end the attempt and let the ordinary exit proceed. Draw the start and quit affordances in the relevant input style. Give the primary player ownership of the trial in split-screen. The second player's inputs and view keep working. [gamepad-controls.js](../Web/js/gamepad-controls.js) · [touch-controls.js](../Web/js/touch-controls.js) · [main.js](../Web/js/main.js)
- **Records.** Store only finalized valid results. Reuse the versioned storage helpers and key records by course ID, course revision, and vehicle category. Save the smaller elapsed time using unrounded milliseconds and round only for display. Carry best times through the existing Lamp snapshot path. Leave live attempts out of both browser saves and Lamp snapshots so reopening the game cannot resume a run. Validate stored values and let the activity run for the session if browser storage is unavailable. [lamp-game.js](../Web/lamp-game.js) · [main.js](../Web/js/main.js)

## Keep recorded runs fair

The game can enforce fair runs through its normal controls. Personal bests live on the player's device, where a player with developer tools can edit the client or its storage. A tamper-resistant shared leaderboard would need a separate trusted verification design. This version records local personal bests.

- **Fix the category for the attempt.** Capture the starting player, vehicle identity, and category. Define a reproducible stock setup for the car category and use the standard bicycle for the bike category. Validate vehicle configuration at start and throughout the run. A player cannot submit a run after switching, dismounting, respawning, or changing the vehicle setup.
- **Validate checkpoint contact.** Check the vehicle’s movement segment against the next checkpoint’s footprint and height. Contact from either direction counts. Players can choose any route between checkpoints, and the clock continues through detours. A gate visited out of order or passed at a different elevation awards no credit. The route and start changes use revision 2, with separate personal bests.
- **Guard relocation and resets.** Audit the map's teleport action, destination shortcuts, travel modes, controller placement functions, reset, and Lamp restore. Route official starts and retries through one staging action outside the live attempt. Block teleport actions while the attempt is live, and invalidate a run if any other position reset or discontinuity reaches the validator. Validate suspicious movement against the vehicle's possible movement and the actual time since the previous sample. A long frame must count toward elapsed time.
- **Handle interruptions.** End the attempt if the tab is hidden, the game reloads, or the player changes renderer quality through a reload. Give the player a readable reason when they return. Police pursuit remains part of normal driving and does not block the start, interrupt the run, or block Retry. Full map use, camera changes, and stopped traffic keep the monotonic timer running. Prevent the trial from starting in an activity that already owns movement controls. [traffic.js](../Web/js/traffic.js) · [main.js](../Web/js/main.js)
- **Commit once.** Accept a new personal best only at the valid finish transition. Duplicate input, duplicate frame events, quitting, and incomplete runs leave the prior record intact.

## Implementation sequence and verification

| Step | Deliverable | Review check |
| --- | --- | --- |
| 1 | Walk and ride the proposed loop, then author the start, gates, and finish | A car and bicycle can use the same legal route in roughly one to three minutes. Test both the approach and return staging. |
| 2 | Implement the countdown, timer, and course validator | A full attempt starts only on request. Checkpoint contact counts in order at low and high frame rates. |
| 3 | Add world gates, map preview and guidance, finish screen, retry, and quit | The next gate is easy to find in each view. Test all three input methods and make sure quit works in every live state. |
| 4 | Wire records and audit interruptions | Verify separate records, reload behavior, invalid-run handling, and ordinary game features through the same entry points players use. |

## Acceptance tests

When implementation starts, automate the rules with an injected monotonic clock, small synthetic courses, and consecutive vehicle position samples. Use browser integration tests for controls, map behavior, and saving. Run the real downtown loop manually in both categories to check placement, visibility, and pacing. The cases below define expected behavior for the feature under development.

| ID | Level | Action | Expected result |
| --- | --- | --- | --- |
| TT-01 | Browser | Approach the start on foot, then roll through in a car and ride through on a bike. Open the flag on the full map. | No attempt starts. The flag previews the course and can set a waypoint without moving the player. |
| TT-02 | Browser | Stop in the start area with an eligible vehicle and select **Start time trial**. Hold acceleration or the stick through the countdown. | The player sees **3, 2, 1, GO** once. The vehicle stays still until GO, the timer starts at zero, and a held input cannot trigger an early launch or another start. |
| TT-03 | Browser | Try to start facing the wrong way or in an ineligible vehicle. Then start and retry from a valid position while police are pursuing. | Ineligible starts show a reason. Police pursuit allows an otherwise valid start and retry. |
| TT-04 | Automated | Touch the expected gate from either direction, including fast enough to cross its footprint between samples. | Each valid crossing counts once. The validator uses the movement segment, so a frame can span the gate without missing it. |
| TT-05 | Automated | Cross a later gate or pass the expected gate from a different height. Then touch the expected gate. | The wrong crossings award no credit. The next valid crossing advances the expected gate once. |
| TT-06 | Automated | Take a parking lot or alley detour between two checkpoints. Stop at a signal and back up to reach the next gate. | The run stays active and the timer keeps running. Only contact with the expected gate advances the run. |
| TT-07 | Automated | Delay the frame after GO by 750 ms. Deliver two finish events for one valid crossing. | The elapsed time includes all 750 ms even if physics uses a shorter step. Only the first valid finish commits a result. |
| TT-08 | Browser | Open the map while running. Try the ordinary map teleport, then close the map. | The clock keeps running and both maps identify the correct next gate. The teleport cannot move the active vehicle. Progress and prior quest guidance are intact when the trial ends. |
| TT-09 | Browser | During a run, try a destination shortcut, exit, change vehicles, or reset. Test an unexpected position jump separately. | A prohibited relocation is blocked or ends the attempt before it can earn a best. Ordinary exit and reset behavior can proceed after the attempt is invalidated. |
| TT-10 | Browser | Quit during the countdown, halfway through the run, and with the map open. Repeat with keyboard, controller, and touch. | The attempt ends immediately at the current position and awards no best. Starting again begins with gate one and a new countdown. |
| TT-11 | Browser | Finish a car run, retry more slowly, then beat the original time. Finish a bicycle run afterward. | The finish screen shows run time, category best, and **Retry**. Only the faster car run changes the car best, and the bicycle run is recorded separately. |
| TT-12 | Browser | Reload or trigger a Lamp restore midway through a run. Restore again after a completed best. Test unavailable storage and malformed saved values. | An interrupted attempt cannot resume or earn a best. A valid completed best survives. The trial remains playable with session-only results when storage is unavailable, and malformed records are ignored. |
| TT-13 | Browser | Trigger pursuit during an attempt, then hide the tab. Return and start another run. | Pursuit leaves the timer and progress running. Hiding the tab ends the attempt without a record and shows the reason. |
| TT-14 | Manual | Drive and ride the complete loop from the normal start. Check the approach to each intersection, each world and map gate, and the retry staging area. | Each category takes roughly one to three minutes at ordinary downtown pace. Gates are readable before their turns, traffic can be handled normally, and retry stages the vehicle safely. |
| TT-15 | Browser / manual | Run or quit while a quest route is tracked. In split-screen, have player two move during player one's countdown and run. | Only player one's eligible vehicle advances the trial. Quest progress is unchanged, previous guidance returns after the trial, and player two retains control. |

## Implementation and verification

The course and validator live in [time-trial-rules.js](../Web/js/time-trial-rules.js). The player-facing activity lives in [time-trial.js](../Web/js/time-trial.js). The start uses the current vehicle category. The car category uses the stock sports car with nitrous disabled during the attempt. On keyboard, **O** starts and **Esc** quits. On controller, use **D-pad Left** to start and **B** to quit. Touch players can use the start and quit buttons, including the quit button on the full map.

Run the automated course and timing checks with `node --test tests/time-trial.test.mjs` using Node 22 or later. These tests cover contact from either direction, off-route detours, out-of-order checkpoints, elevation checks, position jumps, slow frames, cancellation, the authored course in both categories, and revision-scoped records. The browser smoke test exercised the start, countdown, full-map teleport guard, quit, results, and separate category saves using scripted vehicle samples. The real drive and ride with ordinary traffic remain the pacing check for the one-to-three-minute target. [time-trial.test.mjs](../tests/time-trial.test.mjs)
