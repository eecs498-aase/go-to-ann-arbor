# Kerrytown Night Run — design

**Status (2026-12-10):** The owner approved this design, including the clockwise route and switching off the police
for road rules during a run. Slice 1 is in draft PR #28; the gate-drawing fix after it is uncommitted. **Slice 2 (the
ghost) is built and waiting for the owner's review,** uncommitted. Slice 3 is not started.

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
- **Gates seen up close** (after the world-matrix fix): gate 2 is a clear amber arch across N Fifth from 40 m.
  Gate 1 sits just round the right turn from Kingsley, so it's out of view until the turn; the tag and the minimap
  line point to it before then.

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
- **What's drawn:** each gate is an arch: two 4.4 m posts, a bar across their tops and a band on the road. They use
  unlit materials, with no shadows and no colliders. They're laid out again every second while racing, and their world
  matrices are updated by hand. `main.js` turns off `scene.matrixWorldAutoUpdate` after the start, so without that
  they were drawn at the origin; one browser run found this when gate 2 was invisible. Also drawn: the `.nightrun-hud`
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

**Slice 2 — personal-best ghost replay (built).** On every run after a clean best, the player races a ghost of it.
- **Replay format.** `save('nightRunBest')` holds `{v: COURSE_V, f: REPLAY_F, dt: 0.1, t, splits, car, track, at}`.
  `track` is `[x, y, z, heading]` flat, in cm and mrad, sampled at exactly 0, 0.1, 0.2 s … of the race clock up to the
  finish. Each sample is interpolated between the two frames either side of it (`record`), so the samples don't
  inherit the frames' own uneven timing. At 10 Hz the samples are 1.8 m apart at 40 mph, which is plenty for linear
  interpolation (about 5 cm of error on a 90° street corner). A 79 s lap is about 22 KB, and recording stops at
  `MAX_SAMPLES` (180 s, under 64 KB).
- **Reading it back** (`parseBest`). Anything from storage is checked whole:
  - **Missing, unparseable, another layout's `v`, or a bad time or bad splits:** no best.
  - **Good time and splits, but the track is wrong** (another `f` or `dt`, a length that isn't a multiple of 4, too
    long, not finite, or not matching the time): the time still stands, with no ghost.
  - **Storage that won't save:** the best is kept for the session (`sessionBest`) and the log says so.
- **Playback** (`ghostAt`, `ghostView`). Recorded transforms, interpolated between samples, with heading taking the
  short way across ±π. Before the first sample the ghost holds the first; after the last it holds the last. It sits
  on the grid through the countdown and runs on the same race clock from GO. After the player finishes it keeps going
  on its own clock until its own finish, then fades over 1 s. It's hidden on a void and on exit.
- **Rendering.** One reused mesh: the best car's lofted body (`cars.js` `buildCarGeometry`, cached per kind), in one
  unlit see-through cyan material (0.42 opacity, no depth write, no shadows). It drops to 0.16 when it overlaps the
  player's car. It has no collider and isn't in traffic or the controllers. Its world matrix is updated by hand each
  frame, because `main.js` turns off `scene.matrixWorldAutoUpdate`. Its shader is in `toPrepare`.
- **Splits.** At each gate, `splitGap` compares your time with the best lap's split there (the finish against its
  time). For 3 s it shows large under the clock: `−0.42 AHEAD · GATE 2` in green or `+0.31 BEHIND` in red, popping in.
  The gate chime is a step higher when ahead and lower when behind. Between gates the same chip shows the **live gap**
  to the tenth. `progressAt` measures how far round the lap the car is (along an open copy of the lap, so the start
  and finish ends of Kingsley stay apart). `trackProgress` and `timeAtProgress` find when the ghost was that far
  round, and the difference is the live gap. At the finish the chip shows the lap against the previous best, and a
  new best plays a fourth, higher note.
- **Best replacement.** A clean finish faster than the best replaces it and its ghost. A slower, incomplete, void or
  quit run leaves both as they were.
- *Tests:* `node --test Assets/Tests/night-run-ghost.test.mjs` (14 checks):
  - samples land on the cadence despite ragged frames;
  - the first and last samples;
  - interpolation, and the ±π wrap;
  - one sample, or none;
  - the ghost's fade;
  - progress at the shared start and finish street;
  - the live gap: level on an identical lap, and growing ahead on a faster one;
  - split math and formatting;
  - replacement rules;
  - corrupt, outdated and partial storage;
  - the size bound.
- *Chrome:* see **Browser drive (Slice 2)** below.

**Browser drive (Slice 2, 2026-12-10, the same real Chrome on the RTX 5060).** Three races in one session:
- **Storage holding a corrupt `nightRunBest`:** read as "no best yet". The HUD said "Finish a clean lap to set a
  ghost", and the bad record was overwritten after race 1.
- **Race 1, at real speed:** 18–19 m/s (40–42 mph) on the straights, braking to about 9.5 m/s (21 mph) for the
  corners. A clean **52.85**, saved as a 529-pose, 14.5 KB replay (`f 1`, `dt 0.1`).
- **Retry:** the ghost was on the grid at (120, −576.1) through the countdown, and the HUD said "Chase your 52.85".
  It overlapped the player's car and looked patchy, so it's now hidden while overlapping (`ghostNearFade`).
  **A follow-up run checked the fix,** with a valid synthetic best planted in storage. It read back as "Chase your
  41.04" with a 411-pose ghost. The ghost was hidden on the grid. Standing still after GO, it pulled away and the live
  gap read +3.1 at 3.1 s and +8.1 at 8.1 s (the ghost at gate 1). Retry put it back on the grid, and F cleared it.
- **Race 2 (chase):** the live gap read **−1.0** in green 6 s in, with the ghost visible 10 m behind. Gate 1 popped
  **−3.93 AHEAD · GATE 1** in green. Then the autopilot hit parked cars and traffic on Fifth by Kerrytown, which also
  brought a cruiser. The autopilot has no recovery, so it sat stuck until **void, out of time**. The **best stayed
  52.85**.
- **Race 3 (a slower chase):** gate 1 **−3.95 AHEAD** (green); gate 2 **+0.82 BEHIND** (red, with the ghost visibly
  8 m ahead on Fifth); gate 3 +0.06; gate 4 +10.04. Finish 1:05.62, **+12.77 BEHIND**, "Best 52.85 stands": the slower
  lap kept the best and its ghost. The ghost faded out after its own finish.
- **F:** the HUD, gates, route and ghost were all gone.

**Owner's playtest (2026-12-11).** The owner played several laps by hand, set a best of **25.23** and noticed no
issues.

**Corners at real speed (races 1–3).** Every corner holds a 20–25 mph entry, and no lap left the 30 m limit. But
the course isn't clean at speed:
- **The Fifth & Kingsley signal queue** stopped race 1 and race 3 on the first corner (minimum 0 m/s), and the
  autopilot ran into the queue's back.
- **Parked cars on Fifth's divided brick stretch** (around z −500 to −540). Race 1 hit a parked SUV at 18 mph there,
  and race 2 crashed there.
- **A crash brings the police mid-lap.** Crashes still count by design; race 2 got three stars and a citation.
- **An existing game bug:** after the race 1 crash, one frame failed with `non-finite float` in
  `audio-system.js` `smooth` (some emitter's position became NaN). The game's frame guard skipped that frame and
  play went on. It isn't from the run's code.

**Closed course and the course record (owner's requests, 2026-12-11; pulled forward from Slice 3).**
- **Closed course.** While a run is on, the lap's streets are shut to traffic and the parked cars along them are
  taken away. Everything comes back exactly as it was when the run ends, by any path.
  - Traffic: `traffic.js` `closeCourse(onCourseRoad)` sets `closed` (and `eventClosed`) on each network edge that runs
    along the lap. Shutting reuses road work's mechanism: nobody turns into or spawns on a shut edge. Ordinary cars
    already on one are taken off at once (the player has just been teleported, so nobody sees them go). Buses keep
    their routes and a cruiser in a chase stays. `openCourse()` reopens exactly the edges it shut.
  - Parked cars: `parked-cars.js` `keepClear(nearCourse)` clears cars within 11 m of the lap's line, as `take()`
    does (gone, collider inert), including cars in cells that stream in during the run. `keepClear(null)` puts every
    one back.
  - It's re-applied on each retry and lifted in `quit()`.
  - Tests: `Assets/Tests/night-run-closure.test.mjs` checks, against `GEO.roadGraph`, that only the four lap streets
    are shut, each along its whole leg; that the cross streets stay open; and which curbs are cleared.
  - **Browser** (a 40 mph lap; compare race 1 in Slice 2's drive):
    - 52.85 with 6 collisions became 44.34 with 1;
    - 14 stretches shut and 13 parked cars cleared at launch, with 0 solid along the lap at every sample;
    - after F, 0 stretches shut and all 28 parked cars back (15 had streamed in during the lap).
  - **Road work on the lap is put away too.** The city's closures are read live from its ArcGIS feed at every start,
    so a work zone can land on the lap any day. On 2026-12-11 one did: N Fourth Ave from (101, −404) to (108, −572),
    nearly the whole Fourth leg. It had "ROAD CLOSED" barricade lines across both ends, a dig with drums, a machine
    and a dirt pile. A 40 mph lap went through six drums, tripped on a curb and voided as "Wrecked".
    `road-work.js` `suspend(nearCourse)` now puts away everything standing along the lap while a run is on:
    - cones, drums and barricades are hidden and not struck;
    - machines are hidden and not solid;
    - dirt piles are hidden and not ridden up;
    - the dig patch and plate are hidden.
    `suspend(null)` puts each piece back as it was, and the block stays shut to traffic throughout. Browser: 51 pieces
    put away at launch and restored on F.
- **Wrecked is fairer.** A run now voids only after the car has been tumbling (`car.tumble`) for 1.5 s
  (`WRECK_FOR`), a real roll or flip. A hop off a curb, which the tumble code also produces for 0.3 s, no longer
  voids.
- **The course record** (`data/night-run-ghost.json`, the owner's best lap, the same replay format, read through
  `parseBest`). Anyone with no best of their own races it: the HUD says "Chase the course record" and the info line
  says "Record". Their first clean lap becomes their own best and their own ghost from then on, and the finish says
  whether the record was beaten. The record itself is only shipped, never overwritten. A missing or invalid file just
  means no record, and the log says why. Browser: a synthetic stand-in served by request interception loaded as
  "course record 41.04", and a 44.34 lap finished "+3.31 · Course record 41.04 stands".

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
