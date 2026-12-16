# Paintball mode: test cases

Manual test cases for the two-player paintball mode (see [paintball-plan.md](paintball-plan.md) for keys and rules), plus the automated tests that cover the parts which run without a browser.

## Automated tests

The key mapping, the right player's pretend controller, firing, cooldown, auto-aim, hits, lives, respawn spots and rounds are tested with Node's built-in test runner. No install is needed (Node 22 or newer):

```sh
node --test test/paintball/*.test.mjs
```

| File | Covers |
|---|---|
| `test/paintball/keyboard-pad.test.mjs` | Right player's key table, no key shared with the left player, the pad in each way of getting around (on foot, car, bike, helicopter, kayak), Right Shift as handbrake and waiting for a re-press after getting in or out, pressed and released edges, Cmd, blur, tab hide, text fields, on and off. |
| `test/paintball/paintball.test.mjs` | Start state and hearts, spawn spot (one spot in campus, side by side 2 m apart, same facing, room checked for both, wall avoidance, fallback), everything drawn under `pb.root`, each Shift firing only its own gun every 0.3 s, no shots outside on-foot mode, Shift held through getting out, map pause, hits and lives, the 0.7 s respawn and 1.5 s protection, no double hit, win and new round, auto-aim up and down and its cone and range, walls and ground stop shots, no pass-through at the slowest frame rate, splat cap and fade, gun visibility, stop, dispose. |
| `test/paintball/controllers-source.test.mjs` | No method defined twice in the controller manager, and every `cm.*` call in paintball.js exists. |

They swap three.js, `lamp-game.js` and `city-config.js` for small fakes (`test/paintball/fakes/`), so rendering, real physics, collisions with real buildings and the split-screen view are only covered by the manual cases below.

## Manual test setup

1. Serve the `Web/` folder, for example `cd Web && python3 -m http.server 8000`, and open `http://localhost:8000` in Chrome on the Mac.
2. Wait for the city to finish loading. Start on foot (key 1) unless a case says otherwise.
3. Open the dev console to see `[paintball]` log lines.
4. Where a case says "both players", use two people or two hands. Repeat the key cases once with a second USB keyboard plugged in if you have one.

Record each case as Pass, Fail (with what happened) or Blocked.

## 1. Turning the mode on and off

| ID | Steps | Expected |
|---|---|---|
| TG-01 | Press backtick (`` ` ``). | Screen splits into left and right halves. Console logs `[paintball] on`. Notice "Paintball: Left Shift and Right Shift shoot on foot · 5 lives each". |
| TG-02 | After TG-01, look at both halves. | Both players are on foot at the same spot near the Diag, side by side about 2 m apart (P1 on the left), facing the same way. Each holds a gun (left maize, right blue). Each half shows "P1 ♥♥♥♥♥" or "P2 ♥♥♥♥♥" at the top. |
| TG-03 | Press backtick again. | One view again. Hearts gone, guns gone, any paint balls and splats gone. Notice "Paintball off". Console logs `[paintball] off`. |
| TG-04 | Turn on while driving a car (key 2 first, then backtick). | Mode turns on and both players start on foot near the Diag. The car is left behind. |
| TG-05 | Hold W, press backtick, release W. | The left player doesn't keep walking after the toggle (input is cleared). Repeat while turning off. |
| TG-06 | Click a toolbar button so it has focus, then press backtick, then press Return. | Return gets the right player in or out of something and does not press the toolbar button. |
| TG-07 | Type a backtick in the map search box. | The backtick goes into the box and the mode does not toggle. |
| TG-08 | Turn the mode on and off five times quickly. | No error in the console. No duplicate hearts or guns. Frame rate recovers. |
| TG-09 | With the full map open, press backtick. | Nothing happens (the map owns the keys). Close the map and press backtick: the mode turns on. |

## 2. Left player's keys

| ID | Steps | Expected |
|---|---|---|
| P1-01 | Hold W, then S. | Left player walks forward, then back. Right player doesn't move. |
| P1-02 | Hold A, then D. | Left player turns left, then right. |
| P1-03 | Press C on foot. | Left player jumps. |
| P1-04 | Press each of ↑ ↓ ← →, Space, R, L on foot. | Nothing happens: no movement, no radio, no siren, no camera change. |
| P1-05 | Press E several times, then R several times. | Cycles person → car → bike → helicopter → kayak (R forward, E back), each brought beside the player. |
| P1-06 | Next to a car, press F. Press F again. | Gets in, then out. |
| P1-07 | Press Q several times. | Cycles only the follow cameras (chase, low-angle action, first-person) on the left half. |
| P1-08 | Hold Left Shift while walking. | Fires, no speed boost. |
| P1-09 | In a car, hold W with Left Shift. | No nitrous boost (Left Shift is the handbrake here). |
| P1-10 | Hold Cmd and press W, release W, then release Cmd. | Player isn't left walking. |

## 3. Right player's keys

| ID | Steps | Expected |
|---|---|---|
| P2-01 | Hold P, then ;. | Right player walks forward, then back. Left player doesn't move. |
| P2-02 | Hold L, then '. | Right player turns left, then right. |
| P2-03 | Press , (comma) on foot. | Right player jumps. |
| P2-04 | Press [ several times, then ] several times. | Cycles the right player's vehicles, brought beside them. |
| P2-05 | Next to a car, press Return. Press Return again. Repeat with keypad Enter if you have one. | Gets in, then out. |
| P2-06 | Press O several times. | Changes the right half's camera only. |
| P2-07 | Hold Right Shift while walking. | Right player fires. Left player doesn't. |
| P2-08 | Press P, L, ;, ', O while the left player is in a car. | None of these trigger the normal game's shortcuts for the left player (no radio, no siren). |

## 4. Both players at once

| ID | Steps | Expected |
|---|---|---|
| BO-01 | Both hold forward and turn (W+A and P+L) for 5 seconds. | Each moves only their own player. Neither stops. |
| BO-02 | Both hold forward and Shift (W+Left Shift and P+Right Shift). | Both walk and fire. On a single keyboard, note any combination that drops keys (rollover limit, see the plan's known limits). |
| BO-03 | Left player drives, right player flies, at the same time. | Both control their own vehicle with no cross-talk. |
| BO-04 | Plug in a second keyboard. Left player uses keyboard 1, right player uses keyboard 2. | Same as BO-01 and BO-02 with no dropped keys. |

## 5. Vehicles and what Shift does

| ID | Steps | Expected |
|---|---|---|
| VH-01 | Left player in a car: W is gas, S is brake/reverse, A/D steer. | Drives normally. |
| VH-02 | Left player in a car at speed: hold Left Shift. | Handbrake: car slides or skids. No paint ball fired. |
| VH-03 | Left player on the bike: hold Left Shift. | Bike brake. No shot. |
| VH-04 | In a car or on the bike, press C. | Nothing happens. |
| VH-05 | Right player: repeat VH-01 to VH-04 with P / ; / L / ' / Right Shift / comma. | Same results. |
| VH-06 | Left player in the kayak: hold Left Shift. | Nothing happens. No shot. |
| VH-07 | Right player in the kayak: hold Right Shift. | Nothing happens. No shot. |
| VH-08 | Left player on foot holds Left Shift (firing), and while still holding it presses F next to a car. | Gets in. The handbrake is not on. Release Shift, press it again: handbrake works. |
| VH-09 | Left player in a car holds Left Shift (handbrake), and while still holding it presses F. | Gets out. No shot is fired. Release and press Shift again: fires. |
| VH-10 | Right player: repeat VH-08 and VH-09 with Right Shift and Return. | Same results. |
| VH-11 | Hold Shift and press E/R (or [ / ]) to switch vehicles. | Same wait-for-re-press behaviour as VH-08 and VH-09. |
| VH-12 | Left player switches to a vehicle that is far away (over 40 m). | It is brought beside the player, not left where it was. |

## 6. Helicopter

| ID | Steps | Expected |
|---|---|---|
| HE-01 | Left player in the helicopter: hold C, then X. | Climbs, then descends. |
| HE-02 | Left player in the helicopter: W/S/A/D. | Flies forward/back and turns. |
| HE-03 | Right player in the helicopter: hold comma, then period. | Climbs, then descends. |
| HE-04 | In the helicopter, hold Shift. | Nothing happens. No shot. |
| HE-05 | Get out of the helicopter in the air (F or Return). | Falls or parachutes as in the normal game. Can shoot once on foot. |
| HE-06 | Left player hovers 20 m up, about 50 m from the right player, and the right player fires while facing them. | Auto-aim sends the ball up and the helicopter is hit (P1 loses a life). |

## 7. Shooting and auto-aim

| ID | Steps | Expected |
|---|---|---|
| SH-01 | Tap Left Shift once on foot. | One maize ball leaves the left player's gun and flies straight ahead. |
| SH-02 | Hold Left Shift for 3 seconds. | About 10 balls (one every 0.3 s). |
| SH-03 | Fire at a building wall. | Ball stops at the wall. A maize splat appears there and fades after about 4 s. |
| SH-04 | Fire at a parked car. | Ball stops at the car with a splat. (This failed before the `shotStopsAt` fix: balls went through.) |
| SH-05 | Fire at a low wall or bench. | Ball stops there with a splat. (Same fix as SH-04.) |
| SH-06 | Fire toward open ground far away. | Ball arcs down and splats on the ground. |
| SH-07 | Players face each other about 40 m apart on flat ground (walk apart after spawning). Left player fires. | Ball hits the right player. |
| SH-08 | Right player stands on a raised spot (steps, a ramp, a parking deck) a few metres higher. Left player faces them and fires. | Ball rises and hits. |
| SH-09 | Repeat SH-08 with the shooter higher and the target lower. | Ball drops and hits. |
| SH-10 | Left player turns about 45 degrees away from the right player and fires. | No auto-aim. Ball flies flat and misses. |
| SH-11 | Players face each other more than 140 m apart, target raised. | No auto-aim. Ball flies flat. |
| SH-12 | A building is between the players. Left player faces the right player and fires. | Ball stops at the building. No hit. |
| SH-13 | Look at the guns from both halves while walking and turning. | Gun stays in the right hand and turns with the player. It disappears in any vehicle and comes back on foot. |
| SH-14 | Fire 50 times at a wall quickly. | No more than 40 splats at once. No frame drops. |

## 8. Lives and respawn

| ID | Steps | Expected |
|---|---|---|
| LV-01 | Left player hits the right player once. | Splat on the right player. Notice "Player 2 hit · 4 lives left". P2 hearts show ♥♥♥♥♡. |
| LV-02 | After LV-01, watch for about 1 second. | After about 0.7 s, both players are moved, on foot, together to one new spot near the Diag, side by side, facing the same way. |
| LV-03 | Right after a respawn, fire at the other player immediately. | Hits within the first 1.5 s do not cost a life (ball still splats). |
| LV-04 | Both players fire at each other at the same moment and both are hit. | Only one life is lost in total. |
| LV-05 | Hit a player who is in a car, on a bike or in the helicopter. | Life lost. Both respawn on foot. The vehicle is left behind. |
| LV-06 | Left player is playing golf or fishing when hit. | Golf or fishing ends and the player respawns on foot. |
| LV-07 | Left player sits on a bench or swing and is hit. | Stands up or leaves the swing and respawns. |
| LV-08 | Right player is ragdolled or knocked down and is hit. | Respawns standing. |
| LV-09 | After several respawns, check spawn spots. | Never inside a building or wall. Always in central campus. |
| LV-10 | Hit a player whose life count is 2. | Notice uses "1 life left" (singular). |

## 9. Winning and a new round

| ID | Steps | Expected |
|---|---|---|
| WN-01 | Left player hits the right player 5 times. | On the fifth hit: notice "Player 1 wins! New round". Both show 5 hearts again. Both respawn. |
| WN-02 | Right player wins a round. | Notice "Player 2 wins! New round". |
| WN-03 | After WN-01, keep playing. | A new hit costs a life as normal. |
| WN-04 | Turn the mode off and on in the middle of a round. | New game starts with 5 hearts each. |

## 10. Edge cases

| ID | Steps | Expected |
|---|---|---|
| ED-01 | Open the full map while both players hold keys. | Both players stop. No shots fire. Map uses the arrows and Space. Close the map: players respond to keys again. |
| ED-02 | Hold W and P, then Cmd-Tab away and back. | Nobody keeps walking. |
| ED-03 | Hold W and P, switch to another browser tab and back. | Nobody keeps walking. |
| ED-04 | Hold Right Shift, press Cmd, release Right Shift, release Cmd. | Right player stops firing. |
| ED-05 | Plug in an Xbox or other controller, then turn the mode on. | The right player still uses the keyboard. The controller does not move the right player. |
| ED-06 | With the mode off and two controllers plugged in, press View. | Normal two-controller split screen works as before. |
| ED-07 | Turn the mode on, save a code change to trigger a live reload. | After reload, the mode is off and the game is in one view. |
| ED-08 | Fire while the target is hit during the 0.7 s respawn delay. | No extra life lost. |
| ED-09 | Fire while the frame rate is low (open many tabs or use a slow machine). | Balls still hit a player standing in their path. |
| ED-10 | Shoot a player standing right next to you (under 1 m). | No error. (Auto-aim is skipped at this range.) |

## 11. Normal mode still works

Run these after turning the mode off, and once in a fresh page load where the mode was never on.

| ID | Steps | Expected |
|---|---|---|
| RG-01 | Arrow keys on foot and in a car. | Move and steer as normal. |
| RG-02 | Space and E on foot. Space and E in the helicopter. | Jump. Climb. |
| RG-03 | Q and C in the helicopter. | Descend. |
| RG-04 | Hold either Shift in a car. | Nitrous boost. |
| RG-05 | Press R. | Radio. |
| RG-06 | Press L in a police car. | Siren. |
| RG-07 | Press V several times. | Cycles all cameras, not only the follow cameras. |
| RG-08 | Press 1 to 5 and F. | Change mode and get in and out as before. |
| RG-09 | Look at the screen. | No hearts, no guns, no balls or splats. One view. |
| RG-10 | Follow cameras near buildings (chase camera next to a wall). | The camera still pulls in and doesn't go through walls. |
| RG-11 | Two controllers, View button. | Split screen with two controllers works as before. |
| RG-12 | Golf and fishing. | Work as before. |

## 12. Performance

| ID | Steps | Expected |
|---|---|---|
| PF-01 | Turn the mode on and play for 2 minutes with lots of firing. | Frame rate stays playable on the Mac. Note the frame rate before and during. |
| PF-02 | Turn the mode on and off 10 times, then check memory in Chrome's task manager. | Memory doesn't keep growing. |

## Bugs found while writing these tests

- **Shots went through parked cars and low walls (fixed on this branch).** `controllers.js` defined `solidAt` twice in the same class. The second one (the cameras' version, buildings only) replaced the paintball one, so shots only stopped at buildings. The paintball check is now named `shotStopsAt`. `controllers-source.test.mjs` fails if a method is defined twice again. Retest with SH-04, SH-05 and RG-10.

## Player maps

| ID | Steps | Expected |
|---|---|---|
| MP-01 | Turn paintball on and look at both mini maps. | Left half's map: a blue arrow in the middle (left player) and a red arrow for the right player. Right half's map: blue in the middle (right player), red for the left player. |
| MP-02 | Walk the players apart until each is off the other's mini map. | The red arrow stays on the edge of the map, pointing toward the other player, and moves as they move. |
| MP-03 | Right player gets in a car and drives. | The red arrow on the left player's map follows the car. |
| MP-04 | Press V. | The left player's map grows over most of the left half and zooms out. Both arrows are visible. The speedometer is not covered. The game keeps running. |
| MP-05 | Press V again. | The left map shrinks back to the mini map and zooms back in. |
| MP-06 | Press M, then M again. | The same for the right player's map in the right half. The full-screen map does not open. |
| MP-07 | Open both maps at once (V and M). | Both are open at the same time, each in its own half. |
| MP-08 | Left player in the helicopter: hold X. | The helicopter descends. V doesn't lower it. |
| MP-09 | Open a map, then press backtick. | Paintball turns off, the maps close and the mini map shows a white arrow again. |
| MP-10 | Outside paintball mode, press M and V. | M opens the full-screen map and V changes camera, as in the normal game. |
| MP-11 | In paintball mode, click a mini map. | The full-screen map opens and both players pause. Esc closes it. |
