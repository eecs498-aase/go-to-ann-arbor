# Kerrytown Night Run — design

**Status (2026-12-10):** The owner approved this design, including the clockwise route and switching off the police
for road rules during a run. Nothing is built yet. The next step is Slice 1, starting with the drive checks under
**Needs a real browser drive**.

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
| Grid | 120, −576.3 | π/2 (east) | — | Kingsley eastbound lane, 12 m past the Fourth stop line |
| G1 | 208, −550 | 0 (south) | 8 | N Fifth beside Kerrytown's Chime belfry |
| G2 | 205.5, −462 | 0 (south) | 10 | N Fifth below the divided brick stretch, by the market |
| G3 | 170, −394.4 | −π/2 (west) | 7 | Catherine St. This sits east of Detroit St's mouth (133,−396), so a cut down Detroit misses it |
| G4 | 104.6, −490 | π (north) | 7 | N Fourth by the market's west side |
| G0 finish | 130, −578.2 | π/2 (east) | 7 | Kingsley |

**Route line,** used to check that the car stays on course:
`120,−578.5 209,−575 208,−541 206,−500 204,−455 201,−393 101,−397 108,−579 130,−578.2`.

**Needs a real browser drive** before the numbers are trusted:
1. **All four corners at speed.** Check curb radii, parked cars (`curb-parking.js`) and signal queues at Fifth &
   Kingsley.
2. **Fifth's divided brick stretch (z −541 to −455).** OSM has two southbound carriageways about 5 m apart. Is there
   a curbed island? G2 must span both carriageways.
3. **The grid at x 120.** Check that it is clear of the Fourth & Kingsley crosswalk (99,−579 and 108,−588), parked
   cars and traffic that may be standing there.
4. **G3 at x 170.** It must not sit on the Catherine crosswalk (192,−394).
5. **The 30 m course limit.** It must not void ordinary sidewalk or spin-out excursions. It must void the Detroit St
   cut (about 35 m out at its middle) and the Kerrytown lots.
6. **Gate visibility at 23:00,** under the streetlights.

## Player flow and controls

- **Launch.** The Teleport menu gets a new **Events** section in `index.html`, under the Golf section's pattern, with
  one row: *Kerrytown Night Run · N Fifth Ave · 1 lap*. Its click goes to `nightRun.launch()`, not
  `TELEPORT_LOCATIONS`.
  - If the player isn't in a car, it uses `selectMode('car')`.
  - Trains, buses, machines and split screen are refused with a notice.
  - It places the car itself, as `getInOrOut`'s semi branch does: `cm.stopCar`, then `position.set` with
    `getGroundHeight`, `heading`, `prevX/prevZ`, the mesh, and finally `cameraSystem.resetForTeleport()`. That keeps
    the grid exact. `teleportActiveTo` may move it.
- **Countdown: 3 s.** It shows 3, 2, 1, GO. The car is held at the grid pose every frame, but the player can rev.
- **Running.** The player drives freely. The next gate is shown three ways:
  - its posts and road band are bright amber and pulse, later gates are dim, and passed gates are hidden;
  - a screen tag over it, `Gate 2/4 · 86 m`, works like golf's `tagPin` and shows even through buildings;
  - `mapSystem.waypoint = {x, z, name}` puts the existing maize GPS line on the minimap.
- **Result.** The finish time appears with the best time and the difference. The car stays free.
- **Keys:**
  - **Y** retries in any phase.
  - **F** ends the run and leaves the player in the car. A second F gets out.
  - Hints come from `controlHints.nightrun`: Drive, Steer, Handbrake, `Y Retry`, `F End run`.

## Who owns what

**New `Web/js/night-run-course.js`.** This module is pure: no three.js and no DOM, so it can be tested in Node. It
holds:
- the `COURSE` data (grid, gates, route line) and `COURSE_V`;
- `crossGate(prev, cur, gate)`, which returns the fraction along the move where the line is crossed, or null;
- `offCourse(x, z)`, which measures distance from the route line;
- the run state machine, `stepRun(run, {t, dt, x, z, mode, car})`, with phases
  `idle → countdown → running → finished | void`;
- the ghost track: `record` and `ghostAt(track, t)`;
- `formatTime`.

**New `Web/js/night-run.js`, `class NightRun`.** It has the same shape as `GolfPlay`: a constructor taking
`{scene, cm, cameraSystem, notice, soundOn, onChange, place, toCar, traffic, mapSystem}`, `get active`, `launch()`,
`retry()`, `quit(words)`, `update(dt)`, `dispose()`, and `hot(import.meta).accept()`. It owns:
- **The countdown,** as `on.cd` counting down from 3 s.
- **The run clock,** `on.t`. It is the sum of the clamped `dt` that the car's physics steps with, so a slow frame
  doesn't cost the player time. Gate times are taken between frames: `t_prev + frac × dt`.
- **Gate progress,** `on.next` and `on.splits`.
- **Validity, the result and the saved best,** stored with `save('nightRunBest', {v: COURSE_V, t, splits, car:
  {kind, hex}, ghost})`.
- **What's drawn:** the gate meshes, the ghost mesh, the `.nightrun-line` HUD (styled like `.golf-line`), the gate
  tag, and the sounds.

**`main.js` wiring,** with golf and fishing as the template:
1. Import and construct it beside `golf` and `fishing` (around line 1238).
2. Call `nightRun.update(dt)` right **after** `controllerManager.update(...)` in `frame`. This differs from golf:
   gate tests need this frame's pose, and the countdown hold resets the pose and the mesh after the step.
3. Add `controlHints.nightrun` after the golf and fishing hint lists.
4. In `renderControlHints`, add: `if (mode === 'car' && nightRun.active) mode = 'nightrun'`.
5. Make the first line of `getInOrOut`: `if (was === 'car' && nightRun.active) { nightRun.quit('Run ended'); return; }`.
6. Call `nightRun.quit()` in `resetGame`.
7. Add the Events branch to the teleport button handler.
8. Add `nightRun.dispose()` to `dispose()`.

A run in progress is **not** kept in `snapshot()`: a reload or live change ends it. The best time persists through
`save`.

**Police (`traffic.js`).** I'm adding one flag, `trafficSystem.setEventRun(on)`. While it's set, `watchDriving`
returns early, the same way it does for `player.police`. That covers speeding, red lights, wrong way, keeping right
and the sidewalk. Crashes and knocking someone down still go through `offence()`.

**Sound: the simplest option this repo supports.** Golf's pattern: sample buffers made in code with
`sound.samples(Float32Array, 48000, name)` from `lamp-game.js`, played with `sound.play(buf, {volume})` only when
`soundOn()` (which is `audioSystem.enabled`). The sounds are a countdown beep, GO, a gate chime, a finish chord and a
low "void" buzz. Nothing changes in `audio-*.js`.

## Ordered gates, invalid runs, retry and exit

- **Gates.** Only `COURSE.gates[on.next]` is tested. Crossing it backwards, or crossing any other gate, does nothing.
  The finish is G0 after G4. The first pass over G0, straight off the grid, is ignored because G1–G4 aren't done yet.
- **Void.** A void run stays open with the result showing `Void · <reason>`, a buzz, and Y to retry. Its reasons are:
  - more than 30 m from the route line, which ends it at once (Off the course);
  - `car.tumble` set (Wrecked);
  - 180 s without finishing (Out of time).
- **Quit.** These end the event with a notice and clean up:
  - leaving the car, or a change of `carLook`;
  - a jump of more than 25 m in one frame (teleport or map);
  - Reset;
  - F.
- **Clean run.** A finished run that was never void. Only a clean run can set the best time or the ghost.
- **Retry (Y).** Puts the car back on the grid, clears the gates and splits, and restarts the countdown. The run's own
  placement updates the last-position record, so it doesn't count as a teleport.
- **Exit cleanup.** Hides the gates and the ghost, removes the HUD and the tag, clears the waypoint, calls
  `setEventRun(false)`, and calls `onChange()`.

## Slices

**Slice 1 — a complete playable time trial.** Everything above except the ghost drawing and the presentation. Each
run already records a 10 Hz track (x, y, z, heading; about 12 KB of JSON per lap), and a clean new best saves it.
That way Slice 2 has no data to migrate.
- *Tests* run with `node --test Assets/Tests/`, in a new `Assets/Tests/night-run.test.mjs`. That file imports
  `night-run-course.js` and `city-geodata.js`; both load in Node.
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
- **The gamepad retry button.** Lamp maps keyboard R to pad Y (`lamp-game.js` `KEYS`), and R is the radio. Make sure
  a pad's Y retries and the R key doesn't, or pick another pad button.
- **Touch has no retry button.** The get-out button reads `End run` through `touchControls.setGetOutWords`.
- **`traffic.js` line 4147 also reads `speedLimitAt`.** Probably the speed traps; confirm that `setEventRun` covers
  it.
- **Any car counts.** The best time records the car kind and the ghost shows it. Separate boards per car are left out.
- **Add a "Kerrytown Night Run" section to `APP.md`,** and a clause to its Flow line, once Slice 1 lands.
