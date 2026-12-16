# Street Races — Design

A street-racing mode for Go To Ann Arbor in the style of underground racing games: three timed circuit races on
real Ann Arbor streets, a choice of three cars, nitrous, visible checkpoints, a guide arrow, a race-only HUD with a
minimap, and effects that make speed feel fast. It must stay cheap: no new models, textures, or audio files, and no
measurable frame-time cost outside a race.

Status: draft for review · Owner: forestq24 · Companion: `feat-races/spec.md` (implementation spec, to follow)

---

## 1. Goals and non-goals

**Goals**
- Three replayable timed circuits that show off three parts of town: Downtown, the Big House / athletic campus, and
  Central Campus.
- Driving should feel fast and a little dangerous, even though the cars are the same ones used in free roam.
- A HUD that is clearly *its own mode*, styled after underground racing games, using CSS only.
- Built from systems that already exist. The new code is mostly glue plus one small data file.
- Runs on every device tier (`device-tier.js`: full, light, slow, phone, xbox) with effects scaled down on weaker ones.

**Non-goals (v1)**
- AI opponent racers (see §13, stretch).
- Online leaderboards or multiplayer races.
- New car models, tuning or garage customization.
- Changing the free-roam city. Races run in a separate NPC-free race environment (§4.5), and free roam comes back as it was.

---

## 2. Scope from the original request

Each requirement, mapped to the section that covers it.

| # | Requirement | Covered in |
|---|-------------|------------|
| R1 | Need for Speed–style races inside the existing GTA-style sim | §3, §4 |
| R2 | Race 1: Downtown Ann Arbor | §5.1 |
| R3 | Race 2: Big House and athletic campus | §5.2 |
| R4 | Race 3: Central Campus | §5.3 |
| R5 | 2–3 laps each | §5 |
| R6 | Pick between 3 cars | §6 |
| R7 | Timed races | §4.3, §8.2 |
| R8 | Visible checkpoints showing where to go next | §7.1 |
| R9 | UI arrow pointing to the next checkpoint | §7.2 |
| R10 | Normal menu unavailable during a race, with a dedicated race UI | §8 |
| R11 | Race UI shows speed, time and next-checkpoint direction | §8.2 |
| R12 | Minimap for the racer (if possible) | §8.3 |
| R13 | Nitro boost | §9 |
| R14 | Speed effects: light screen shake, some blur, etc. | §10 |
| R15 | Stylish, underground-racing-inspired UI | §8.1 |
| R16 | Well optimized | §12 |
| R17 | Few new assets | §12.2 |
| R18 | A glowing circle at a spot in each of the 3 areas starts that race | §4.1 |
| R19 | Stepping into the circle pops up an **"Enter race?"** prompt | §4.2 |
| R20 | The race runs in its own race environment, with **no NPCs loaded** | §4.5, §11.2 |
| R21 | At the finish, a menu shows the race time with **Restart** or **Exit** to the normal game | §8.4 |
| R22 | Cars: **supercar, sports car, roadster** (existing game cars) | §6 |
| R23 | Police and NPCs off during races | §4.5, §11.2 |
| R24 | The player picks the time of day for the race | §4.2, §4.5 |
| R25 | The race car temporarily replaces the player's own car | §4.4, §6 |
| R26 | Routes checked against the game's road data | §5, `check-routes.mjs` |

---

## 3. What already exists (reuse map)

| Need | Existing system | How races use it |
|------|-----------------|------------------|
| Driving physics | `controllers.js` `updateCar`, `CAR_HANDLING` | Unchanged. Race cars are ordinary player cars. |
| Car models and paint | `cars.js` (paint is a uniform per kind per player, `slot`) | The three race cars are existing kinds with a race paint. |
| Nitrous | `controllers.js` `NOS` / `nosOf`, `nos-flame.js` flames and pops | Reused, with race tuning (§9). |
| Speed FOV and hit shake | `cameras.js` `CameraSystem.feel` (FOV +10° from about 18–67 mph, `jolt`, reduced-motion check) | Extended with a race profile (§10). |
| Bloom, grade, blur | `post-processing.js` (`bloom`, `boxBlur` already imported) | Adds one gated radial-blur/vignette term (§10). |
| Minimap and GPS route | `city-map.js` `CityMapSystem`, `routeGraph()`, maize `route` colour | Race overlay drawn on the same minimap canvas (§8.3). |
| Speed gauge | `.gauge` in `index.html` / `style.css`, `buildDial` in `main.js` | Hidden in a race and replaced by the race speedo. |
| Self-contained mode | `golf-play.js` `GolfPlay` (entry hint, `controlHints.golf`, camera `override`, `quit()`) | `RacePlay` follows the same lifecycle. |
| Notices and hints | `showNotice`, `controlHints` in `main.js` | Countdown, lap and finish banners, plus race key hints. |
| Police and NPCs | `traffic.js`, the pedestrian, bus and animal systems | Suspended during a race (§4.5). |
| Controls | `gamepad-controls.js`, `touch-controls.js` | New bindings only for restart, reset and quit (§11.1). |
| Audio | `audio-system.js` synthesized sounds, `radio.js` | Synth beeps for the countdown and checkpoints, and the radio keeps playing. |

---

## 4. Mode lifecycle and flow

### 4.1 Entering a race: the glowing circle
- **One race spot in each of the three areas:** Downtown, the Big House / athletic campus, and Central Campus. Each
  spot is a fixed place in free roam (stored as `spot` in `race-tracks.js`, §5.4) near that track's start line, on a
  street the race doesn't use, so a waiting player is never in the way:

  | Track | Circle spot | Approx. position (x, z) | Why there |
  |-------|-------------|-------------------------|-----------|
  | Downtown Loop | E Liberty St beside Liberty Plaza, just west of Division St | (330, 24) | Liberty isn't on the Downtown Loop, and it is one block from the start on S Main St |
  | Big House Circuit | The stadium lot off S Main St, between E Hoover Ave and E Stadium Blvd | ~(−120, 1450) | Next to the Big House, beside the start on Stadium Blvd |
  | Central Campus | S University Ave just east of S State St, outside the Michigan Union | (680, 523) | S University isn't on the Campus loop, and the start on State St is around the corner |

  The positions are approximate. They are finalized with the authoring tool (§12.3), which also makes sure each
  circle sits on drivable ground.
- **The glowing circle.** A ring painted flat on the ground, about 6 m across, in neon cyan with a soft pulse and
  a faint column of light rising from it so it can be seen from a block away. It is built the way golf's aiming ring
  is (`golf-play.js`): one ring mesh laid on the ground with an additive material and a fade attribute, and no
  textures. **One shared mesh is moved to whichever spot is nearest**, so the three circles cost one draw call, and
  only while the player is within about 300 m of a spot.
- **Driving or walking into the circle** (within its radius, below about 10 mph so the player doesn't trigger it by
  accident when passing through) opens the prompt in §4.2.
- **Finding the spots:** each circle also shows as an icon on the minimap and the full map. A **Races** group in
  Teleport lists the three races. Picking one puts the player **just outside that race's circle**, facing it, and
  in the vehicle they were in. The player then drives or walks in to get the "Enter race?" prompt, the same as
  arriving any other way. This makes the races easy to find without driving around looking for them.

### 4.2 "Enter race?" prompt and car select
- **Prompt:** a small race-styled panel (§8.1) in the middle of the screen, over the live game:
  ```
  ┌──────────────────────────────────┐
  │  DOWNTOWN LOOP  ·  3 LAPS         │
  │  BEST 03:41.20                    │
  │                                  │
  │        ENTER RACE?               │
  │   [ YES (Enter / A) ]  [ NO (Esc / B) ] │
  └──────────────────────────────────┘
  ```
  **No** (or driving out of the circle) closes it, and the player carries on in free roam. The prompt doesn't open
  again until the player has left the circle and come back.
- **Yes** fades the screen to black, loads the race environment (§4.5), and opens car select there.
- **Car select:** a full-screen overlay with the track name, lap count, length, personal best and medal targets, and
  a strip of three car cards (§6). The camera orbits the chosen car on the start line, reusing the camera `override`
  that golf uses.
- **Time of day:** under the cars is a row of time choices: **Day · Golden hour · Dusk · Night**, plus **Current**
  (the free-roam time, the default). Changing it updates the scene behind the overlay straight away, using the
  existing lighting presets and post-processing looks (`lighting.js`, the `LOOKS` table in `post-processing.js`:
  `golden`, `midday`, …). Night is where the neon gates and nitrous flames look their best. The choice is
  remembered per track. Confirm goes to the grid. Back goes back to the "Enter race?" step: it exits the race environment
  and returns the player to the circle.

### 4.3 Race states
```
FREE_ROAM ──(in circle)──▶ PROMPT ──No──▶ FREE_ROAM
                             │ Yes
                             ▼
                    LOADING (fade, race environment §4.5)
                             ▼
                    CAR_SELECT ──Back──▶ UNLOADING ▶ FREE_ROAM
                             ▼
                    GRID (3-2-1 countdown, input locked, revving allowed)
                             ▼
                    RACING (timer running) ──Pause──▶ PAUSED (Resume / Restart / Exit)
                             ▼
                    FINISHED (finish menu §8.4)
                       ├─ Restart ──▶ GRID (environment stays loaded)
                       └─ Exit ─────▶ UNLOADING (fade) ▶ FREE_ROAM at the circle
```
- **Countdown:** 3 seconds with a beep each second and a higher one on GO. Throttle held at GO gives a small launch
  bonus (stretch).
- **Timer** starts at GO and stops when the last lap's final checkpoint is crossed.
- **Exit** (from the finish menu or the pause menu) returns the player to the **race circle they entered from**, in the
  vehicle they had before (on foot, their own car, or a taken car), so the race car is never left behind as the
  player's car.

### 4.4 Leaving free-roam state cleanly
On entering: save the player's vehicle (it is hidden and replaced by the race car, §6), position, heading, time of
day, camera preset and HUD state. On exiting: restore all of
them, placing the player just outside the circle so the prompt doesn't open again straight away. Anything already
running (golf round, fishing line, map open) is ended first, as `main.js` does for golf.

### 4.5 The race environment
When the player says Yes, the game swaps to a separate **race environment**: the same streets and buildings, with
everything that lives in them switched off.

**Kept (already loaded, so it costs nothing to keep):** terrain, roads and road paint, buildings, trees, street
furniture, landmarks, lighting, sky and weather.

**Not loaded or updated during the race:**
- Traffic cars, parked-car pop-in, buses (TheRide, Blue Buses), trains, police and ambulances (`traffic.js`,
  `bus.js`, `theride.js`, `railways.js`).
- Pedestrians, crowds, cyclists, scooters and street life (`pedestrian-system.js`, `pedestrians.js`, `street-life.js`,
  `scooters.js`, `crowd-props.js`).
- Animals and birds (`animals.js`, `deer.js`, `city-birds.js`, `river-birds.js`).
- Planes and the helicopters' flights (`planes.js`, `police-heli.js`), and the live feeds that move them
  (`live-feeds.js`).
- Temporary road blocks: road-work barriers and live closures along the route are hidden.

**How:** each of these systems gets a `suspend()` / `resume()` pair (or uses one it already has) that hides its
meshes and skips its per-frame update. Suspending keeps what they already built in memory, so Exit puts the city back
instantly, as it was, without reloading anything. On the **phone tier**, where memory is tight, the NPC systems
instead free their pooled meshes on suspend and rebuild them on exit, behind the fade.

**Also during the race:**
- **Parked cars** stay (they are scenery), but any along the racing line are hidden so they don't block it.
- **Game clock** is set to the time of day picked in car select (§4.2) and held there for the race. On Exit, the
  free-roam time is put back as it was. The time can't be changed mid-race, which avoids recompiling shaders or
  rebuilding shadows during a race.
- **Radio** keeps playing.

**Loading:** a short fade to black (about 0.5 s), with the track name shown in race style. Suspending is quick,
so the fade mostly hides the car swap and the camera move.

This is a performance gain as well as a simplification: traffic and pedestrians are among the biggest CPU costs in
the game (`traffic.js` and the pedestrian files are some of the largest modules), so a race should run *faster* than
free roam on every tier.

---

## 5. Tracks

All three are circuits (start = finish). **Each route has been checked against the game's own road data**
(`GEO.roadGraph` in `Web/js/city-geodata.js`, built from OpenStreetMap by `Assets/Tools/build-annarbor.py`) using
`feat-races/check-routes.mjs`. Every leg was checked to be continuous along its named street, with every one-way street
driven the right way, and every loop closes. Run it again after any route change:
`node --no-warnings feat-races/check-routes.mjs`.

| Track | Laps | Lap length (road graph) | Race length | Character |
|-------|------|-------------------------|-------------|-----------|
| Downtown Loop | 3 | **1.53 km** | 4.6 km | Four hard 90° corners on the downtown grid, brick streets. The technical track. |
| Big House Circuit | 3 | **1.97 km** | 5.9 km | The 35 mph Stadium Blvd straight and the long Main St run. The nitrous track. |
| Central Campus | 2 | **2.58 km** | 5.2 km | Eight corners, long State St and Thompson St straights, and a tight north loop past Hill Auditorium. |

Coordinates below are world metres (x = east, z = south, origin at Main & Liberty), taken from the road graph's
junctions.

### 5.1 Downtown Loop (3 laps) — counter-clockwise
| Leg | Street | From → To | Length | Limit |
|-----|--------|-----------|--------|-------|
| 1 | S Main St (south) | W Huron St (−10, −197) → W William St (−25, 189) | 387 m | 25 |
| 2 | E William St (east) | S Main St → S Division St (350, 205) | 375 m | 25 |
| 3 | S Division St (north, **one-way northbound**) | E William St → E Huron St (369, −181) | 387 m | 25 |
| 4 | E Huron St (west) | S Division St → S Main St | 379 m | 30 |

- **Start/finish:** S Main St between E Washington and E Liberty, facing south, so the lap ends with Main St's
  restaurant strip.
- **Changed from the draft:** the draft went clockwise using Fifth Ave and Division. **Division is one-way
  northbound**, so the loop runs counter-clockwise. Fifth Ave is one-way southbound, so a clockwise loop through
  Huron → S Fifth → William → Main works too, but it is only 1.18 km. The Division loop is longer and passes more of
  downtown.
- **Sights:** the Main St strip, the brick streets (`brick-streets.js`), the edge of Liberty Plaza, the Huron St
  buildings.

### 5.2 Big House Circuit (3 laps) — counter-clockwise
| Leg | Street | From → To | Length | Limit |
|-----|--------|-----------|--------|-------|
| 1 | E Stadium Blvd (east) | S Main St (−152, 1715) → Kipke Dr (265, 1750) | 422 m | 35 |
| 2 | Kipke Dr (north-west) | E Stadium Blvd → Greene St / E Keech Ave (75, 1290) | 600 m | 25 |
| 3 | Greene St (north) | Kipke Dr → E Hoover Ave (73, 1135) | 155 m | 25 |
| 4 | E Hoover Ave (west) | Greene St → S Main St (−150, 1144) | 223 m | 25 |
| 5 | S Main St (south) | E Hoover Ave → E Stadium Blvd | 571 m | 30 |

- **Start/finish:** E Stadium Blvd just east of S Main St, facing east. It is the widest, fastest road on the
  track, which makes a good launch.
- **Passes:** Michigan Stadium (−26, 1530) on the left down Main St and along Stadium Blvd, and Crisler Center
  (140, 1626) beside Kipke Dr.
- **Changed from the draft:** **E Stadium Blvd and S State St don't meet in the road data**, because Stadium Blvd is
  a bridge over State St. So the draft's Stadium → State → Hoover loop isn't drivable. Kipke Dr links Stadium Blvd
  to Greene / Keech and closes the loop around the stadium instead. One Kipke Dr link has no speed limit in the data
  (a stadium service section). It is a normal two-lane road in the graph (8.5 m wide).
- **Not on the loop:** Yost Ice Arena (607, 1337) and Schembechler Hall on S State St. E Hoover Ave does reach
  S State St (572 m east of Greene St), but no way back from there to Stadium Blvd closes a loop without driving the
  same street twice. A point-to-point sprint could take that stretch (§13).

### 5.3 Central Campus (2 laps) — clockwise
| Leg | Street | From → To | Length | Limit |
|-----|--------|-----------|--------|-------|
| 1 | S State St (south) | N University Ave (626, 119) → E Madison St (634, 605) | 486 m | 25 |
| 2 | E Madison St (west) | S State St → Thompson St (432, 606) | 202 m | 25 |
| 3 | Thompson St (north) | E Madison St → E Liberty St (423, 26) | 580 m | 25 |
| 4 | E Liberty St (east) | Thompson St → S State St (624, 34) | 201 m | 25 |
| 5 | S State St (north) | E Liberty St → E Huron St (617, −172) | 206 m | 25 |
| 6 | E Huron St (east) | S State St → Fletcher St (922, −182) | 306 m | 30 |
| 7 | Fletcher St (south) | E Huron St → N University Ave (932, 108) | 290 m | 25 |
| 8 | N University Ave (west) | Fletcher St → S State St | 308 m | 25 |

- **Start/finish:** S State St just south of N University Ave, facing south, with the Diag on the left.
- **Passes:** the Diag's west edge and the Museum of Art (706, 451), the Michigan Union (562, 498) on State St, the
  Michigan Theater (525, −9) on Liberty, Rackham (835, −132) on Huron, and the Michigan League (891, 37) and Hill
  Auditorium (768, 56) on N University. Hatcher Library (840, 383) is visible across the Diag.
- **Changed from the draft:** **E University Ave beside the Diag isn't a road in the data** (it is closed to cars;
  the only "E University Ave" in the graph is far south, near Packard St), and S University Ave only runs from State
  St to Tappan Ave. So the draft's State → N University → E University → S University square can't be driven. This
  loop goes around the north and west of central campus instead. It doesn't use the Division St leg the Downtown
  Loop uses, so the two tracks share no streets.
- Because the lap is the longest, this track has 2 laps.

### Still to check in the game (not visible in the road data)
- **Closures:** `Web/data/city-closures.json` and live closures can block a leg on some days. Barriers along the
  line are hidden in the race (`hide`, §5.4), but this should be tried in the game.
- **Height and bridges:** Stadium Blvd's bridge over State St is next to leg 1 of the Big House Circuit. The gates
  must take their height from `groundHeight()` on the road surface, not from under the bridge.
- **Corners:** the road graph gives centrelines. Gate widths and corner lines should be set by driving them with the
  authoring tool (§12.3).

### 5.4 Track data format
One small file, `Web/js/race-tracks.js`, about 2–4 KB in total:
```js
export const RACE_TRACKS = [{
  id: 'downtown', name: 'Downtown Loop', laps: 3,
  spot: { x: 0, z: 0, radius: 3 },                     // the glowing circle in free roam (§4.1)
  start: { x: -19.2, z: 112, heading: Math.PI },        // world metres (city-config.js frame)
  hide: [[x, z, r], ...],                              // parked cars / barriers to hide along the line (§4.5)
  checkpoints: [[x, z, width], ...],                   // ~10–20 per lap, in order; the last one is the finish
  medals: { gold: 0, silver: 0, bronze: 0 },           // seconds, set from playtesting
  respawnHeading: [...],                               // heading at each checkpoint, for reset (§13)
}];
```
Heights come from `groundHeight()` at load time, so the file holds no y values and stays correct if the terrain changes.

---

## 6. Cars

**Decided:** the three cars are the **sports car, the supercar and the roadster**. All three are kinds the game
already has, so they reuse its models, materials and sounds. No new meshes.

| Card | Kind (`cars.js`) | Role | Notes |
|------|------------------|------|-------|
| **Sports car** | `sports` (the model of the player's own maize car) | All-rounder | Familiar handling. The default pick. |
| **Supercar** | `supercar` | Straight-line speed | Rowdy exhaust pops (`POPS.supercar`), best on the Big House Circuit. |
| **Roadster** | `roadster` | Cornering | Light and quick to turn, best on the Downtown Loop. |

- All three are in `NOS_KINDS` and in `POPS`, so nitrous, flames and pops already work.
- **The race car temporarily replaces the player's own car.** On Yes, the player's current vehicle is saved and
  parked out of sight (or just hidden), and the chosen race car takes its place. On Exit, the race car is removed and
  the player's own vehicle comes back exactly as it was (§4.4). The race car is never saved as the player's car.
- The car card shows three stat bars (Speed / Grip / Accel) computed from `CAR_HANDLING` values, so they never go
  out of date.
- **Race livery:** each car gets one paint colour (`hex`) and no decals in v1. Possible later: a vinyl stripe as a
  second material slot.
- The cars are compiled in advance by the existing `carsToPrepare` / `compileLater`, so picking one doesn't stall to
  compile a shader.

---

## 7. Navigation

### 7.1 Checkpoints (in the world)
- A **gate made of two glowing pylons with a light band** across the road between them, sized by the checkpoint's
  `width`.
- **One instanced mesh** for every gate in the race, with additive, unlit `MeshBasicNodeMaterial` in the same style
  as `nos-flame.js`. The geometry is generated in code and uses no textures.
- Only the **next checkpoint** (bright, pulsing) and the **one after it** (dim) are visible. The rest are hidden by
  setting their instance scale to 0, which keeps it to one draw call.
- The **finish line** uses a different colour (chequered pattern in TSL) and, on the final lap, flares up.
- Passing: a segment test between the car's position last frame and this frame, against the gate line. This catches
  gates that a fast car crosses in one frame. When a gate is passed it flashes and fades out over about 0.3 s.

### 7.2 Guide arrow (HUD)
**Decided: a flat on-screen arrow**, part of the race HUD, on every device tier.
- **Where:** top-centre, under the race timer. It is a large chevron in the underground style (§8.1): a skewed
  neon outline with a glow.
- **How:** one inline SVG or CSS shape in `#race-hud`, turned with `transform: rotate()` by the bearing to the next
  checkpoint relative to the car's heading (0° = straight ahead). It is pure DOM, so it costs **no draw calls**, no
  geometry and no shader. The rotation is eased so it doesn't jitter, and it is updated at most 30 times a second,
  only when the angle changes by more than about 1°.
- **Distance:** the metres to the next checkpoint sit under the arrow (for example *180 m*).
- **Colour as a signal:** it fades from white to maize to red as the angle to the checkpoint grows, so it also
  signals *wrong way*. Above about 120° it flips to point back and the *WRONG WAY* banner shows (§13). The text
  says it too, so colour is never the only signal.
- **Two-step look-ahead:** for a checkpoint right after a corner, a small second chevron beside the arrow shows the
  turn after it (left or right).
- When the next checkpoint is off-screen, a small edge-of-screen marker also shows where it is.

### 7.3 Route line
The track's racing line is drawn in maize on the minimap (§8.3). The existing GPS route renderer is reused, fed the
track's checkpoint polyline instead of a routed path.

---

## 8. Race HUD

### 8.1 Visual language — "underground"
- **Palette:** near-black translucent panels (to match the game's existing dark HUD), with **neon accents**: an
  electric cyan for information, maize `#FFCB05` for the player and nitrous, and a hot magenta/red for warnings
  (wrong way, time lost). Michigan blue `#00274C` for panel backgrounds keeps it on-brand.
- **Type:** heavy, condensed, *italic/skewed* numerals. Use the existing **JetBrains Mono** (already loaded) with
  `font-style: italic`, `transform: skewX(-12deg)` and wide letter-spacing on labels. **Do not add a font file.**
- **Shapes:** parallelogram panels (`clip-path: polygon(...)`), thin neon outlines with `box-shadow` glow, and
  diagonal hatch accents (`repeating-linear-gradient`).
- **Motion:** panels slide in at race start. Lap, checkpoint and best-split banners slam in from the side and fade.
  The speedo glows harder as nitrous fires. All of this is turned off under `prefers-reduced-motion`.
- **CSS only.** Everything is DOM and CSS in `index.html` / `style.css`, under one `#race-hud` root that is hidden
  outside a race. It uses no images.
- **Phones (`flat-glass`):** no `backdrop-filter`, and solid panels, as `city-map.js` already does for the phone and
  slow tiers.

### 8.2 Layout
```
┌───────────────────────────────────────────────────────────────┐
│ LAP 2/3        ▸ TIME 01:12.48            POS ── / BEST 03:41.20│  top bar
│ LAST 01:10.03    SPLIT  -0.82 ▲ (green) / +1.10 ▼ (red)          │
│                                                               │
│                            ╱▲╲                                │  flat guide arrow (§7.2)
│                           180 m                               │  rotates toward next checkpoint
│                        CHECKPOINT 7/14                        │  centre, small
│                                                               │
│ ┌──────────┐                                        ┌────────┐│
│ │ MINIMAP  │                                        │  142   ││  speedo: big skewed digits
│ │ (rotates)│                                        │  MPH   ││  + segmented rev/speed bar
│ └──────────┘                                        │ ▰▰▰▰▱  ││  + NOS bar (maize, glows)
│                                                     └────────┘│
└───────────────────────────────────────────────────────────────┘
```
- **Top-left:** current lap / total, last lap time.
- **Top-centre:** total race time (mm:ss.cc), and the split against the personal best at each checkpoint, shown in
  green or red. Under them is the **guide arrow** with the distance to the next checkpoint (§7.2).
- **Top-right:** personal best and medal target.
- **Bottom-left:** race minimap (§8.3).
- **Bottom-right:** speedometer in mph (km/h if the game is set to metric), a segmented speed bar and the **nitrous
  bar**.
- **Centre:** next checkpoint number and distance, plus the big transient banners: *3 · 2 · 1 · GO*, *LAP 2*,
  *FINAL LAP*, *WRONG WAY*, *FINISH*.
- **Hidden while racing:** the place/street badge, the mode bar (Walk/Drive/…), Teleport/Map/time/sound buttons,
  the free-roam gauge and the free-roam minimap card. **The menu button opens the race pause menu instead.**

### 8.3 Minimap
- **Reuses `CityMapSystem`'s minimap canvas** in a race mode rather than adding a second map renderer. The base map
  tiles are already drawn and cached.
- Race overlay: track polyline (maize), next checkpoint (pulsing cyan dot), the rest (small dim dots), start/finish
  (chequered), player arrow.
- **Rotates with the car's heading** (track-up). This is better for racing than the free-roam north-up view.
  Zoom is fixed and tighter than in free roam.
- The overlay redraws at most at 30 Hz, and only the overlay layer is redrawn, not the tiles.

### 8.4 Finish menu
Crossing the line on the last lap slows the camera into a short orbit of the car (about 1.5 s) while a **FINISH**
banner slams in, then the finish menu greets the player:
```
┌────────────────────────────────────┐
│  FINISH  ·  DOWNTOWN LOOP           │
│                                    │
│        03:38.94                    │   ← race time, the biggest thing on screen
│        NEW BEST  ·  GOLD           │
│                                    │
│  LAP 1  01:14.20                    │
│  LAP 2  01:12.11  ★ best lap        │
│  LAP 3  01:12.63                    │
│                                    │
│   [ RESTART ]        [ EXIT ]       │
└────────────────────────────────────┘
```
- **The race time** is the focus. The lap times, medal and **NEW BEST** flash sit under it.
- **Only two choices:**
  - **Restart:** the same track and car, straight back to the 3-2-1 grid. The race environment stays loaded, so it
    is instant.
  - **Exit:** fades out, restores the normal game (§4.4–4.5) and puts the player back at the glowing circle.
- Keyboard: Enter / R restarts, Esc exits. Gamepad: A restarts, B exits. Touch: both are big buttons.
- Changing car means Exit and stepping back into the circle (§4.2). Keeping it to two buttons follows the request.

### 8.5 Pause menu
Resume · Restart · Exit (the same Exit as the finish menu: back to the normal game at the circle). The timer stops
while paused. With no NPCs in the race environment, nothing else needs pausing.

---

## 9. Nitrous in races

Reuse `controllers.js` `NOS` with a race override, applied on entering a race and restored on exit:

| Setting | Free roam (`NOS`) | Race |
|---------|-------------------|------|
| `pull` | 0.6 | 0.6 |
| `top` | 0.25 | 0.25 |
| `seconds` (full bottle) | 6 | 5 |
| `refill` (s to refill by itself) | 120 | **off** |
| Start of race | whatever is left | **full** |
| Earn back | gas-station canopy | **+drift / near-miss / airtime / clean checkpoint** (each adds a slice) |

- Earning nitrous back by driving well is the core *underground* loop and costs nothing to build: it only needs
  the existing slip angle from the skid effects (`skid-effects.js`) and airborne state. With no traffic in the race
  environment, the near-miss is measured against walls, poles and parked cars (scraping close at speed without
  hitting).
- The gas-station refill is turned off during a race.
- **Effects while firing:** the existing exhaust flame and pops, plus the race-only screen effects in §10, plus the
  HUD nitrous bar glowing.

---

## 10. Speed effects

The effects get stronger as speed goes from about 40 mph up to the car's top speed, and stronger again under nitrous.
**All of them** are skipped when `prefers-reduced-motion` is set (as `cameras.js` already does), and each has an
in-race toggle.

| Effect | How | Cost | Tiers |
|--------|-----|------|-------|
| **FOV kick** | `CameraSystem.feel` already widens up to +10°. In a race: +14°, and +6° more on nitrous with a quick ease-in. | none | all |
| **Camera shake** | Low-amplitude noise on the follow camera (a few mm, ≤0.3°) that grows with speed, plus a sharper burst on nitrous fire. Builds on the existing `_shake`/`jolt`. | none | all |
| **Radial blur** | One TSL term in `post-processing.js`: a few (4–6) taps along the vector from the screen centre, strength 0 below the speed threshold. **The pass is skipped entirely when strength is 0.** | 1 full-screen pass, only at speed | full, light |
| **Speed vignette** | Darkens and slightly desaturates the screen edges. Same pass as the radial blur, or a CSS radial gradient overlay on phones. | ~0 | all (CSS on phone) |
| **Chromatic fringe** | A small RGB split at the screen edges under nitrous only. Same pass. | ~0 | full |
| **Speed lines** | About 40 streaks in one `LineSegments` / instanced quad mesh attached to the camera, faded in under nitrous. | 1 draw | full, light |
| **Bloom boost** | Raise bloom strength a little while nitrous is on (existing uniform). | none | where bloom is on |
| **Audio** | A synth whoosh rising with speed, and a low thump when nitrous fires (`audio-synthesis.js`). | tiny | all |

Turned off for the xbox tier (it is CPU/draw-bound, see `APP.md`) and the slow tier: radial blur and speed lines. They
keep FOV, shake and the CSS vignette.

---

## 11. Interaction with the living city

### 11.1 Controls
| Action | Keyboard | Gamepad | Touch |
|--------|----------|---------|-------|
| Drive / steer | existing | existing | existing stick |
| Nitrous | Shift (existing) | R-stick click (existing) **+ also bind A or RB in races** | a new NOS button in the race HUD |
| Reset to last checkpoint | R | Y (hold) | button |
| Pause (restart, change car and quit are in its menu) | Esc | Menu | button |

Clicking the right stick to use nitrous is awkward at race speed, so a face button or bumper is also bound in races.
Hints use `controlHints.race`, the same way golf does.

### 11.2 Traffic, pedestrians, police
The race environment (§4.5) has **no NPCs**: no traffic, pedestrians, buses, trains or police. That removes a whole
group of problems: no police chase to turn off, no knock-downs, no traffic corridor to thin, and no bus blocking the
line on a restart. Free roam is untouched and comes back as it was on Exit.
- **Road closures (`city-closures.json`, road work):** checked when a track is authored. If a live closure blocks the
  route at runtime, its barriers are hidden for the race (`hide` in §5.4).
- **Obstacles that remain** are the static city: walls, poles, hydrants, benches and parked cars off the line.
  Hitting them still gives the existing hit shake and damage feel, but nobody is hurt.

### 11.3 Split screen
v1: races are single-player, and entering one turns split screen off (`split-screen.js`). It comes back on Exit if it
was on. Stretch: a 2-player race using the existing split view.

---

## 12. Performance and asset budget

### 12.1 Performance budget (per frame, while racing)
| Item | Budget |
|------|--------|
| Extra draw calls | **≤ 3** (checkpoint instancing 1, speed lines 1, start marker 1; the guide arrow is DOM, §7.2). Far more draws are *saved* by suspending NPCs (§4.5) |
| Free roam | **1 draw** for the glowing circle, only within about 300 m of a spot, plus a distance check against 3 points each frame |
| Enter / Exit | NPC systems suspended and resumed behind a fade of about 0.5 s, with no reloading (except on the phone tier, §4.5) |
| Extra full-screen passes | **≤ 1**, and only above the speed threshold. 0 on xbox, slow and phone |
| CPU per frame (race logic) | **< 0.2 ms**: one checkpoint segment test, timer, HUD text writes |
| DOM writes | Timer and speed text updated at most 30 Hz. **Change `textContent` only when the value changes.** Animate only `transform` / `opacity` (no layout thrash) |
| Minimap | Overlay redrawn ≤30 Hz. Base tiles left untouched |
| Allocations | None in the per-frame path. Vectors and arrays are made in advance |
| Outside a race | **Zero cost**: the race module is imported lazily (`import()`) the first time the player is near a start line or opens Races, so it adds nothing at startup |

### 12.2 Asset budget
| Asset type | New | Notes |
|------------|-----|-------|
| 3D models | **0** | existing car kinds; the circle and gates are built in code, and the arrow is SVG/CSS |
| Textures / images | **0** | TSL patterns (chequers, glow) and CSS gradients |
| Fonts | **0** | the existing JetBrains Mono, styled |
| Audio files | **0** | synthesized (`audio-synthesis.js`) |
| Data | **1 small JS file** (`race-tracks.js`, ~2–4 KB) | |
| Code | ~3 modules: `race-play.js` (state, timing, checkpoints), `race-hud.js` (DOM), `race-fx.js` (post term, speed lines) | plus small hooks in `main.js`, `cameras.js`, `post-processing.js`, `controllers.js`, `city-map.js`, `traffic.js` |

### 12.3 Track authoring tool (dev only)
A debug key (behind `?dev`) that records checkpoints at the car's position while you drive a lap, snaps them to the
nearest road graph centreline, and prints a `RACE_TRACKS` entry to the console. This is faster and more accurate than
writing coordinates by hand, and it ships nothing extra. Optional: a script in `Assets/Tools/` that checks a track
against `GEO.roadGraph` for one-way streets in the wrong direction and gaps.

### 12.4 Memory
No new buffers bigger than a few KB. Circle and gate geometry is shared across tracks. Everything is disposed on
quit if the phone tier is under memory pressure (phones are tight, see recent commits).

---

## 13. Features missing from the original request

Grouped by priority. Each needs a yes/no from the team.

### Must have (racing feels broken without these)
- **Reset to last checkpoint** (R / hold Y). In a dense city the player *will* get stuck on a bus or a building
  corner. Puts the car on the last checkpoint, facing the track direction, with speed 0, and adds a 2 s penalty.
- **Wrong-way detection.** A *WRONG WAY* banner when the car's heading is >120° away from the direction to the next
  checkpoint for over 1.5 s.
- **Missed-checkpoint handling.** Checkpoints must be passed in order. Skipping one leaves the arrow pointing at it
  and shows a *MISSED CHECKPOINT* banner. The lap doesn't count until it is passed.
- **Countdown / standing start** with input locked (§4.3).
- **Pause, restart, exit** (§8.5).
- **Lap times on the finish menu** (§8.4). The request asked for the race time; lap times cost nothing to add.
- **Personal bests saved** per track and car, in the same local save the game already uses (as `radio.js` does
  with its `'radio'` save).

### Should have (what makes it feel like a game)
- **Medal targets** (bronze / silver / gold times per track) so there is something to beat on the first play.
- **Split times** at each checkpoint compared with your best (the green/red delta).
- **Ghost car of your best lap.** Record position and heading at 10 Hz (≈ 2.4 KB/lap), and play it back as a
  translucent copy of the car (one extra draw, using the existing car mesh with a see-through material). This is the
  best feature for its cost in a solo racing game.
- **Nitrous earned by driving well** (drift, near-miss, airtime) (§9).
- **Race circles on the map and in Teleport** for discoverability (§4.1).
- **Change car / Next race** shortcuts on the finish menu. Left out of v1 to keep the menu to Restart and Exit, as
  asked.
- **Out-of-bounds / off-route reset**: if the car is more than about 80 m from the track's line for more than 5 s,
  offer to reset.
- **Settings:** toggles for speed effects (shake, blur, speed lines), mph or km/h, and ghost on/off.

### Could have (stretch)
- **AI opponents** (2–3 rivals) following the checkpoint polyline with rubber-banding. They would reuse traffic's
  steering, but it is a large feature, so plan it as v2. These would be the only cars in the race environment.
- **Traffic option:** an "Ann Arbor rush hour" setting that keeps traffic on in the race for chaos. This goes against
  the no-NPC default, so it would be opt-in.
- **Heat / cops mode** using the existing police chase (also opt-in, for the same reason).
- **Point-to-point sprint through the athletic campus** (Hoover → State St past Yost and Schembechler Hall), the part
  the Big House loop can't reach (§5.2).
- **Two-player split-screen races.**
- **Unlocks:** gold on all three tracks unlocks a fourth car or a reversed version of each track.
- **Point-to-point sprints** (for example campus to stadium) as a second race type.
- **Photo mode** / replay of the finish.
- **Launch control:** a perfect throttle at GO gives a small boost.

### Accessibility
- Reduced-motion turns off shake, blur and speed lines automatically (already the pattern in `cameras.js`).
- Banners use colour **and** text/icons, so warnings never rely on red/green alone.
- HUD scale follows the existing HUD sizing / window-shape rules (`APP.md` *Window shape*).

---

## 14. Code integration points

| File | Change |
|------|--------|
| `Web/js/race-play.js` (new) | `RacePlay` class: state machine, circle check (`spotNear`, like golf's `teeNear`), checkpoint test, timing, save, enter/exit of the race environment |
| `Web/js/race-hud.js` (new) | DOM for `#race-hud` (including the guide arrow), the "Enter race?" prompt, car select, finish menu and pause |
| `Web/js/race-fx.js` (new) | glowing circle and gate meshes, speed lines, uniforms for the post term |
| NPC systems (`traffic.js`, `pedestrian-system.js`, `bus.js`, `theride.js`, `railways.js`, `animals.js`, `planes.js`, …) | `suspend()` / `resume()`: hide and skip updates (§4.5) |
| `Web/js/race-tracks.js` (new) | `RACE_TRACKS` data |
| `Web/js/main.js` | create RacePlay (lazily), get-in hint, `controlHints.race`, HUD hide/show, menu redirect, end the race when another activity starts |
| `Web/js/cameras.js` | race profile for `feel` (FOV, shake), pre-race orbit via `override` |
| `Web/js/post-processing.js` | gated radial blur, vignette and fringe term |
| `Web/js/controllers.js` | race override of `NOS`, earn-back hooks, reset-to-checkpoint teleport |
| `Web/js/city-map.js` | minimap race mode (rotating, overlay layer), Races pins on the full map |
| `Web/js/parked-cars.js`, `road-work.js` | hide the parked cars and barriers listed in a track's `hide` |
| `Web/css/style.css`, `Web/index.html` | race HUD styles and markup |
| `APP.md` | a new **Races** section once it ships (as with *Golf*) |

---

## 15. Milestones

1. **M1 — Playable core:** one track (Downtown): glowing circle, "Enter race?" prompt, NPC-free race environment
   with clean enter and exit, own car, checkpoints and gates, timer, lap counting, simple HUD, reset, finish menu
   with Restart / Exit. *Proves the loop.*
2. **M2 — All content:** the other two circles and tracks, car select, saved bests, medals, circles on the map and
   in Teleport.
3. **M3 — Feel:** race nitrous tuning and earn-back, speed effects, camera profile, audio cues.
4. **M4 — Style and polish:** full underground HUD styling, rotating minimap, banners, wrong-way, pause menu,
   accessibility toggles.
5. **M5 — Should-haves:** ghost car, splits, phone-tier free-and-rebuild of NPCs.
6. **Perf pass on every tier** (phone, xbox, slow) at the end of M3 and M5.

---

## 16. Decisions

All the open questions are settled:
- Entry is the glowing circle plus the "Enter race?" prompt (§4.1–4.2).
- **Circle spots:** Liberty Plaza (Downtown), the stadium lot off S Main St (Big House), and S University Ave by the
  Michigan Union (Campus) (§4.1).
- **Teleport** takes the player to just outside the race's circle, not straight into the prompt (§4.1).
- Races have no NPCs and no police (§4.5).
- The finish menu offers only Restart / Exit (§8.4).
- The cars are the sports car, the supercar and the roadster (§6).
- The race car temporarily replaces the player's own car (§4.4, §6).
- The player picks the time of day (§4.2).
- **Guide arrow:** flat and on-screen, at the top-centre of the HUD, on every tier (§7.2).
- **Laps:** Downtown 3, Big House 3, Central Campus 2 (§5).
- **Yost Ice Arena and Schembechler Hall are left out for now.** The Big House Circuit passes the Big House and
  Crisler only. The athletic-campus sprint stays a stretch goal (§13).
- The routes are checked against the road data (§5, `check-routes.mjs`).

No open questions remain. Anything found in playtesting (gate widths, medal times, circle positions) is tuned with
the authoring tool (§12.3).
