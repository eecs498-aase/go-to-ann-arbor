# Paintball mode: two players, one keyboard

Local split-screen paintball for two people on one Mac, with one shared keyboard or two keyboards. A browser cannot tell keyboards apart, so the players are told apart by their keys. Press backtick (`` ` ``) to turn the mode on or off. The normal game's keys don't change until the mode is on.

The game already had split screen for two game controllers (`split-screen.js`). This mode reuses it: the right player's keys are turned into a pretend controller (`keyboard-pad.js`) and passed in where a second controller's input would go.

## Keys

| Action | Left player | Right player |
|---|---|---|
| Turn / aim | A / D | L / ' |
| Move | W / S | P / ; |
| Shoot (on foot only) | Left Shift | Right Shift |
| Handbrake, bike brake (car or bike only) | Left Shift | Right Shift |
| Jump (on foot) / helicopter up | C | , |
| Helicopter down | V | . |
| Previous / next vehicle (brought beside you) | E / R | [ / ] |
| Get in / out | F | Return |
| Change camera (follow cameras only) | Q | O |
| Toggle paintball mode | ` | ` |

- Nitrous boost is off in this mode.
- While the mode is on, the left player's arrows, Space, R (radio), L (siren) and V (camera) don't do their normal jobs.
- In a car or on a bike, C and , do nothing. In the helicopter or a kayak, Shift does nothing.

## Rules

- Both players start on foot near the Diag, 40 to 80 m apart and facing each other, each holding a paintball gun. The gun is only shown on foot and doesn't block any other action.
- Shots fly the way the player faces at 62 m/s, with gravity. A small vertical auto-aim (within 0.45 rad and 140 m) nudges the shot up or down toward the other player. Shots stop at the ground and at anything solid, and leave a paint splat. Holding Shift fires every 0.3 s.
- Each player has 5 lives. A hit costs the victim 1 life. After 0.7 s, both players respawn on foot at new free spots in central campus, with 1.5 s of protection.
- When a player's last life is lost, the game shows "Player N wins!" and starts a new round with 5 lives each.

## Stages

- **A. Mode and keys:** backtick toggle, split screen, key split, vehicle cycling. *Done.*
- **B. Gun and shots:** gun model, firing, auto-aim, wall/ground stop, splats. *Done.*
- **C. Lives and rounds:** hearts on each half, respawn, win and new round. *Done.*
- **D. Polish (later):** on-screen key guide per half, a toolbar button, hit sounds, a hit flash.

## Files

| File | Change |
|---|---|
| `Web/js/keyboard-pad.js` (new) | Right player's keys turned into a pad, with mode-aware triggers, Shift as handbrake while driving, and Shift waiting for a re-press after a mode change. |
| `Web/js/paintball.js` (new) | Guns, shots, hit tests, splats, lives HUD, respawn spots, win and new round. |
| `Web/js/main.js` | `setPaintball` (backtick), `paintballKey` (left player's overrides), `paintTravel`, `paintRespawn`, frame hook. |
| `Web/js/controllers.js` | Left player's paintball key table (`paintballKeys`, Shift/C switch by mode), `solidAt`, `clearAt`. |
| `APP.md` | Documents the mode. |

`lamp-game.js` (generated), `split-screen.js`, golf, fishing, weather and traffic are untouched.

## Edge cases handled

- All input is cleared when the mode turns on or off.
- Held keys are released on window blur, tab hide and Cmd (a Mac sends no keyup while Cmd is held).
- Keys are ignored while a text field (map search) has focus.
- With the full map open, both players and shooting pause.
- Return can't press a focused toolbar button: focus is dropped on start and the right player's keys are swallowed.
- A Shift held while getting in or out does nothing until it is pressed again. Holding fire while entering a car doesn't lock the handbrake, and holding the handbrake while getting out doesn't start shooting.
- Respawn first takes the player out of a vehicle, bench or swing, and out of golf or fishing.
- Spawn spots are checked for walls within 1.5 m (up to 60 tries), falling back to the Diag.
- No double hits: hits are ignored until both players have respawned, plus 1.5 s.
- 4 sub-steps per frame, so fast shots can't pass through a player.
- With a real second controller plugged in, paintball mode still uses the keyboard for player 2. Two-controller split screen works as before outside the mode.
- The mode isn't saved in the snapshot, so it is off after a live code reload.
- Splats are capped at 40 and fade after 4 s.

## Known limits

- One shared keyboard may drop some key combinations (hardware rollover). Two keyboards avoid this.
- Rain and snow, traffic, sounds and the full map follow the left player, as in controller split screen.
- Golf and fishing are left-player only.
- Shots hit buildings by their collision boxes, which can be a little larger than the visible walls.

## Test checklist

1. Backtick on: split screen, both players on foot near the Diag facing each other, guns visible, 5 hearts each.
2. Each player's keys move only their own player, including while both hold keys at once.
3. For the left player, the arrows, Space, R, L and V do nothing.
4. E/R and [/] cycle vehicles next to the player. F and Return get in and out. Q and O change follow cameras.
5. On foot, C and , jump. In the helicopter, C/V and ,/. go up and down.
6. On foot, Left Shift and Right Shift fire only their own gun, every 0.3 s while held. Splats land on walls and the ground.
7. In a car or on a bike, Shift is the handbrake and doesn't shoot. Hold Shift and press F or Return: nothing fires or brakes until Shift is pressed again.
8. A hit costs 1 life and both players respawn. Five hits shows the winner and resets to 5 hearts.
9. Auto-aim hits a player standing a little higher or lower.
10. Opening the map pauses everything. After Cmd-Tab away and back, no key is stuck.
11. Backtick off: one view, and the normal keys (arrows, R radio, L siren, V camera, Shift boost) work again.
12. The frame rate stays playable.
