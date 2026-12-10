# Kerrytown Night Run — design

**Status (2026-12-10):** The owner approved this design, including the clockwise route and switching off the police
for road rules during a run. **Slice 1 is built and waiting for the owner's review.** It is uncommitted; see
**Browser drive** for what was driven in real Chrome. Slices 2 and 3 are not started.

A one-lap car time trial around the Kerrytown block. The player launches it, waits through a 3-2-1 countdown on the
grid, drives through ordered gates, sees a finish time and can retry at once. In the final slice they also race a
translucent ghost of their best clean lap. Coordinates are world metres (x east, z south, origin Main & Liberty).
Heading follows `controllers.js`: `atan2(dx, dz)`, so 0 is south, π/2 east, π north and −π/2 west.

## The course: a clockwise lap around Kerrytown and the Farmers Market

**Lap:** E Kingsley St east → right onto N Fifth Ave south → right onto Catherine St west → right onto N Fourth Ave
north → right onto Kingsley to the line. It is about 565 m, which takes 35–45 s.

**Why this lap.** I read the route from `GEO.roads` in `city-geodata.js`. Each row there is
`[name, width, dir, lanes, freeway, pts]`.
- **Every leg runs in a legal direction.** N Fifth is one-way southbound (`dir 1`, points running +z), and we drive it
  south. Kingsley east of Fourth, Catherine west of Fifth and Fourth are all two-way.
- **All four corners are right turns,** so the player never turns across oncoming traffic. Two corners have signals:
  Fifth & Kingsley (209,−575) and Fifth & Catherine (201,−393). The other two have stop signs: Fourth & Catherine
  (101,−397) and Fourth & Kingsley (108,−579).
- **The landmarks stay in view.** Kerrytown Market & Shops (175,−556) and the Farmers Market (149,−482) sit inside the
  lap the whole way round.
- **The surface varies.** Fourth's whole leg and Fifth's divided stretch are brick (`brick-streets-data.js`), and
  brick is slicker when wet.
- **The start and finish are the same line.** Retry and the ghost both begin on one grid.

**Routes I rejected:**
- A sprint along Detroit St. It is one-way NE, and its jog along Fifth (202,−473 → 210,−514) would run the wrong way
  up a one-way street.
- N Division St, which is one-way north and farther from the landmarks.
- N Main St, which is four lanes and busy.

**Gates.** Each gate is a line across the road, and a car counts only when it crosses forward. The finish requires
G1–G4 to be crossed first, in order.

| Gate | Centre (x, z) | Forward heading | Half-width | Where |
|---|---|---|---|---|
| Grid | 120, −576.1 | 1.532 (east) | — | Kingsley eastbound lane, 12 m past the Fourth stop line |
| G1 | 208.3, −550 | −0.029 (south) | 8.5 | N Fifth beside Kerrytown's Chime belfry |
| G2 | 202.5, −430 | −0.041 (south) | 8.5 | N Fifth by the market, south of the Detroit St junction and the divided stretch |
| G3 | 170, −394.4 | −1.615 (west) | 7 | Catherine St. This sits east of Detroit St's mouth (133,−396), so a cut down Detroit misses it |
| G4 | 104.6, −490 | 3.103 (north) | 7 | N Fourth by the market's west side |
| G0 finish | 130, −578.2 | 1.532 (east) | 7 | Kingsley |

Each heading follows its street's centre line in `GEO.roads`, and the tests check that. **G2 moved during Slice 1**
from (205.5, −462) to (202.5, −430). The old spot sat 11 m from the Detroit St junction (194.5, −473) and on the end
of Fifth's split, two overlapping carriageways. The new spot is a single 12.7 m roadway 37 m before the Catherine
corner, so the gate is one plain line across one street.

**Route line,** used to check that the car stays on course (closed):
`108,−579 209,−575 208,−541 206,−500 204,−455 201,−393 101,−397 108,−579`.

**Browser drive (2026-12-10, real Chrome 1440×810, WebGL2 on the laptop's RTX 5060 through WSL's D3D12 driver).**
A Playwright script found the live `NightRun` through DevTools' `queryObjects`; the game has no debug hook. It
launched from the real Teleport menu and drove with real key presses, steering toward points along the lane:
- **Countdown:** the car stayed on the grid at (120, −576.1), and holding W for 0.9 s moved it 0.000 m.
- **A full lap, cautiously at 5–11 m/s:** gates 1–4 were credited in order at 19.79, 31.19, 40.28 and 1:00.55, then
  the finish at 1:18.63 (a new best). Every corner and the divided Fifth stretch drove without leaving the 30 m
  limit.
- **Retry after the finish, and after a void:** back on the grid in countdown, with the best shown.
- **Straight on past Fifth along Kingsley:** void, "Off the course", at x 245.
- **F:** the run ended and the player stayed in the car. Gates, HUD, tag and route were gone and the car's hints were
  back.
- **The Teleport menu's Kerrytown mid-run:** "Night Run ended · teleported", with the same cleanup.
- **One relaunch landed 4 m from the grid** (122.2, −572.8), because something was parked or standing on it. The
  countdown held the car there and the lap still counts.
- **The stored best was about 21.6 KB:** 787 poses for a 79 s lap.

**Still needs a human drive:**
1. Corners at racing speed (25–40 mph) and the signal queue at Fifth & Kingsley.
2. Whether the 30 m limit is too tight after a real spin-out.
3. A controller's d-pad down for Retry.
4. Gate readability at night (Slice 3 switches to night).

## Player flow and controls

- **Launch.** The Teleport menu has a new **Events** section at the top, with one row: *Kerrytown Night Run · Time
  trial · 4 gates · sports car*. Its click goes to `launchNightRun()` in main.js. `TELEPORT_LOCATIONS.nightrun` (set
  in main.js from `COURSE.grid`) only makes the map's search find it. A search result clicks the same button.
  - The run is always in the player's own maize sports car (`RUN_CAR`, which is `controllers.js` `OWN_CAR`). If the
    player isn't in a car, `travelBy('car')` puts them in it. If the car has another look, `restyleCar` swaps it, as
    Reset does.
  - Split screen, a bus, and anything with its own way of being left (a train, a work machine, a special vehicle, a
    semi, a trailer, a car on a tow lift) are refused with a notice.
  - The car goes onto the grid through the game's real teleport, `teleportTo`, with `runPlacing` set so the run
    doesn't count it as a teleport out. `teleportActiveTo` finds a clear spot if something is parked on the grid, and
    the countdown holds the car wherever it landed.
- **Countdown: 3 s.** It shows 3, 2, 1, GO. The car is held at the grid pose every frame, but the player can rev.
- **Running.** The player drives freely. The next gate is shown three ways:
  - its posts and road band are bright amber and pulse, later gates are dim, and passed gates are hidden;
  - a screen tag over it, `Gate 2/4 · 86 m`, works like golf's `tagPin` and shows even through buildings;
  - `mapSystem.waypoint = {x, z, name}` puts the existing maize GPS line on the minimap.
- **Result.** The finish time appears with the best time and the difference. The car stays free.
- **Keys:**
  - **Y** (the pad's d-pad down) retries in any phase. Pad Y already cycles the camera. `keyboard: false` in
    `game()` means keyboard keys never reach Lamp's pad, so the R key can't trigger it.
  - **F** (pad X) ends the run and leaves the player in the car. A second F gets out.
  - Hints come from `controlHints.nightrun`: Drive, Steer, Handbrake, `Y Retry`, `F End run`.

## Who owns what

**New `Web/js/night-run-course.js`.** This module is pure: no three.js and no DOM, so it can be tested in Node. It
holds:
- the `COURSE` data (grid, gates, finish, route line) and `COURSE_V`;
- `crossGate(gate, ax, az, bx, bz)`, which returns the fraction of the move at which it crosses the line forwards
  between the posts, or null;
- `distToLine(line, x, z)`, which measures distance from the route line;
- the run state machine: `createRun()` and `stepRun(run, {dt, x, y, z, heading, inCar, wrecked})`. Its phases are
  `countdown → running → finished | void`, and `quit` is reachable from any of them. Each step returns events:
  `count`, `go`, `gate`, `early`, `finish`, `void`, `quit` and `close`;
- the 10 Hz track it records for the ghost, plus `keptBest` and `bestAfter`;
- `formatTime`.

**New `Web/js/night-run.js`, `class NightRun`.** It has the same shape as `GolfPlay`: a constructor taking
`{scene, cm, cameraSystem, notice, soundOn, onChange, place, traffic, mapSystem}`, `get active`, `launch()`,
`retry()`, `quit(words)`, `update(dt)`, `toPrepare()` (its shaders, for `compileLater`), `dispose()`, and
`hot(import.meta).accept()`. It owns:
- **The countdown,** as `on.cd` counting down from 3 s.
- **The run clock,** `on.t`. It is the sum of the clamped `dt` that the car's physics steps with, so a slow frame
  doesn't cost the player time. Gate times are taken between frames: `t_prev + frac × dt`.
- **Gate progress,** `on.next` and `on.splits`.
- **Validity, the result and the saved best,** stored with `save('nightRunBest', {v: COURSE_V, t, splits, car:
  {kind, hex}, ghost})`.
- **What's drawn:** the gate posts and road bands (unlit materials, no shadows, no colliders), the `.nightrun-hud`
  clock at top centre, the `.nightrun-tag` over the next gate, and the sounds (`sound.tone` for the beeps and buzz,
  `sound.samples` for the chimes). The ghost mesh is Slice 2.

**`main.js` wiring,** with golf and fishing as the template:
1. Import and construct it beside `golf` and `fishing` (around line 1238).
2. Call `nightRun.update(dt)` right **after** `controllerManager.update(...)` in `frame`. This differs from golf:
   gate tests need this frame's pose, and the countdown hold resets the pose and the mesh after the step.
3. Add `controlHints.nightrun` after the golf and fishing hint lists.
4. In `renderControlHints`, add: `if (mode === 'car' && nightRun.active) mode = 'nightrun'`.
5. Make the first line of `getInOrOut`: `if (was === 'car' && nightRun.active) { nightRun.quit('Night Run ended'); return; }`.
6. Call `nightRun.quit()` in `resetGame`. This is the game's real reset signal.
7. In `teleportTo`, end the run (`Night Run ended · teleported`) unless `runPlacing` is set. This is the game's real
   teleport signal, used by the map, the menu and the search. The 25 m jump rule catches any other path.
8. Add the Events branch to the teleport button handler, the KeyY case, and the gamepad's `onRetry`
   (`gamepad-controls.js` d-pad down, `edge(13)`).
9. Add `compileLater([nightRun.toPrepare()])` beside the cars' warm-up, and `nightRun.dispose()` to `dispose()`.

A run in progress is **not** kept in `snapshot()`: a reload or live change ends it. The best time persists through
`save`.

**Police (`traffic.js`).** There is one flag, `trafficSystem.setEventRun(on)`. While it's set, `watchDriving`
returns early, the same way it does for `player.police`, and the speed trap's radar ignores the player. That covers
speeding, red lights, wrong way, keeping right and the sidewalk. Crashes and knocking someone down still go through
`offence()`. A correction found while building: in the current code those road-rule offences are `stars: 'never'`
(`wanted.js`). They go on the record but never send a cruiser by themselves, so the flag keeps race driving off the
record that a later citation would list. It doesn't stop a chase.

**Sound: the simplest option this repo supports.** Golf's pattern: sounds made in code with `lamp-game.js`'s
`sound.tone` and `sound.samples`, played with `sound.play(buf, {volume})` only when `soundOn()` (which is
`audioSystem.enabled`, so they follow the sound button). The sounds are a countdown beep, GO, a gate chime, a finish
chord and a low "void" buzz. Nothing changes in `audio-*.js`.

## Ordered gates, invalid runs, retry and exit

- **Gates.** Only the expected gate is tested, against the segment from the last pose to this one, so a fast car
  can't pass a gate between frames. After crediting it, the rest of the same segment is tested against the next gate.
  Crossing a gate backwards, or crossing any other gate, does nothing. The finish is G0 after G4.
- **Early finish.** The first forward pass over G0, straight off the grid, is the launch and is ignored. Any later
  pass with gates still to go shows `Gate N first · <name>` and changes nothing.
- **Clock.** `run.t` is the only race clock. It starts at 0 at GO and only grows, by the same clamped `dt` the car's
  physics stepped (and at most 0.25 s for any step). A gate's time is taken between frames: `t_prev + frac × dt`.
- **Void.** A void run stays open with the result showing `Void · <reason>`, a buzz, and Y to retry. Its reasons are:
  - more than 30 m from the route line, which ends it at once (Off the course);
  - `car.tumble` set (Wrecked);
  - 180 s without finishing (Out of time).
- **Quit.** These end the event with a notice and clean up:
  - leaving the car, or a change of `carLook` (on foot, the mode keys, another vehicle);
  - the game's teleport (`teleportTo`), or a jump of more than 25 m in one step from any other cause;
  - Reset;
  - F;
  - once the lap is over (finished or void), driving more than 60 m from the route line closes it.
- **Clean run.** A finished run that was never void. Only a clean run can set the best time or the ghost.
- **Retry (Y).** Puts the car back on the grid, clears the gates and splits, and restarts the countdown. The run's own
  placement updates the last-position record, so it doesn't count as a teleport.
- **Exit cleanup.** Hides the gates and the ghost, removes the HUD and the tag, clears the waypoint, calls
  `setEventRun(false)`, and calls `onChange()`.

## Slices

**Slice 1 — a complete playable time trial.** Everything above except the ghost drawing and the presentation. Each
run already records a 10 Hz track (x, y, z, heading; about 22 KB of JSON for a 79 s lap), and a clean new best
saves it.
That way Slice 2 has no data to migrate.
- *Tests* run with `node --test Assets/Tests/night-run.test.mjs` (Node 24 won't expand a bare directory). The file
  imports `night-run-course.js` and `city-geodata.js`; both load in Node.
  - Every gate lies within 3 m of a `GEO.roads` segment of its street, and G1 and G2 run with Fifth's one-way `dir`.
  - `crossGate`: a forward crossing returns the right fraction; a backward one, or one past a post, returns null.
  - Out of order: crossing G3 before G2 doesn't advance.
  - A synthetic lap along the route line at 15 m/s, with dt = 1/60, finishes at length/15 ± one frame, with rising
    splits.
  - The Detroit St cut is void with the reason "off".
  - A 26 m teleport step quits.
  - A change of mode quits.
  - 180 s ends in void (timeout).
  - The countdown keeps `t = 0` and pins the car.
  - Retry resets the state.
  - `formatTime(43217) === '43.21'`.
- *Chrome:* run `cd Web && python3 -m http.server 8000`, open `localhost:8000` and keep DevTools open.
  1. Teleport → Events → Night Run: the car is on the grid facing east, the gates show, and you hear 3-2-1-GO. Holding
     W doesn't creep.
  2. Drive a lap: a chime at each gate, the tag and minimap line move on, and the result shows the time. The console
     shows `[nightrun] finish …`.
  3. Y puts you back on the grid.
  4. Overshoot Fifth on Kingsley: void.
  5. Take the Detroit St cut: void.
  6. Do 50 mph past a cruiser: no stop.
  7. F ends the run and you stay in the car.
  8. Reload: the best time is kept.
  9. Note anything that differs from the checklist under **Needs a real browser drive**.

**Slice 2 — personal-best ghost replay.** At GO a translucent copy of the best run's car starts moving:
`buildCarGeometry(BODY_SPECS[kind])` with one `MeshBasicNodeMaterial` (pale cyan, opacity 0.35, `depthWrite: false`,
no shadow, no collider), placed by `ghostAt(track, on.t)`. It stops at its finish time and fades out. Each gate
flashes the split against the best (`−0.18` / `+0.42`) in the HUD line. Build the ghost material while the run is
being built so the countdown doesn't stall compiling a shader (main.js `compileLater`).
- *Tests:*
  - `ghostAt` interpolates position, and heading across ±π.
  - A faster clean run replaces the best and its ghost; a slower or void run doesn't.
  - A different `COURSE_V` throws the stored best away.
  - A 180 s track serializes to under 50 KB and survives a JSON round trip.
  - The split deltas are correct.
- *Chrome:*
  1. Drive a clean lap, then Y: the ghost leaves at GO and follows the line you drove.
  2. Each gate shows a split delta.
  3. Beat it: the ghost is replaced (`[nightrun] new best … ghost N samples`).
  4. Run slower, or void a run: the ghost is unchanged.
  5. In DevTools → Application, check the size of `lamp.save.nightRunBest`.
  6. Open the console and look for no long frame at launch.

**Slice 3 — focused event presentation.**
- **Night.** `launch` calls the `selectTime('midnight', 2)` callback (23:00, with the thinner traffic of that hour).
  `quit` puts back the time that was set before.
- **Start and finish gantry** over Kingsley: posts, a lit crossbar with a canvas board reading "Kerrytown Night Run"
  (golf's tee board technique), and a checkered band on the road.
- **Gate arches:** amber for the next gate, a green flash when it's passed.
- **A camera sweep during the countdown,** from above the market down to the chase view by GO (`cameraSystem.override`
  as golf does, released at GO).
- **Large centred countdown numerals and a finish card** (`.nightrun-card`) showing the time, the best, the
  difference and "New best".
- **The course on both maps:** a `LANDMARKS` sign at the grid. Choosing it from the map launches the run, as
  `toFishingSpot` does.
- *Tests:*
  - `launch` then `quit` restores the earlier time (with stub callbacks).
  - The countdown schedule is 3/2/1/GO at t = 0, 1, 2, 3.
  - The same synthetic lap gives the same times with the presentation on and off, so the presentation never touches
    timing.
- *Chrome:*
  1. Launch at Midday: it goes to night over about 2 s, the camera sweeps, and the numerals and gantry show.
  2. The finish card appears.
  3. F brings Midday back.
  4. Choose the map sign: the run launches.
  5. `[frame]` times are close to those of a normal drive downtown.

## Open items for whoever picks this up
- **Touch has no retry button.** The touch get-out button still ends the run (it calls `getInOrOut`), but its label
  stays "Get out".
- **A real controller hasn't been tried.** The d-pad's down → `onRetry` path is wired but untested.
- **Any car counts.** The best time records the car kind and the ghost shows it. Separate boards per car are left out.
- **Add a "Kerrytown Night Run" section to `APP.md`,** and a clause to its Flow line, once Slice 1 lands.
