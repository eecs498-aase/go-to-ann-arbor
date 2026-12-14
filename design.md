# AH-64D Apache Longbow — Design Document

> Status: **approved; P1, P2 and P5 built.** P1 (10 Dec 2026): gun, Hydra, explosions, minimal IHADSS. P2 (11 Dec): the FCR's scans, classes, priority list, mast-top line of sight, target symbols and a radar scope on the IHADSS, with its flight symbology. P5 (11 Dec): the AH-64D airframe in Helo Drab, its stores and wheels. P3 (guided missiles) is not built; P4 and P6 to come.
> Scope: replace the player's helicopter with an AH-64D Apache Longbow, carrying real-world weapons, the Longbow fire-control radar, flares, and explosion effects.

> **中文评审稿** · [P2、P3、P4 的界面、镜头与视听反馈](design-p2-p3-p4-zh.md) · 仅供交互评审，以非战斗场景验证，阶段进度不变。

---

## 1. Goals and non-goals

### Goals
- **Weapons and radar come first** (see the build order in section 9). In this release:
  - **Weapons that fire, guide and explode:**
    - M230 30 mm chain gun (1,200 rounds)
    - Hydra 70 rockets
    - AGM-114 Hellfire
    - AGM-179 JAGM (see Q1)
    - Spike NLOS
    - AIM-92 Stinger (wingtips)
  - **The Longbow fire-control radar (FCR):** target detection, classification, a priority list, line-of-sight checks, and target handoff to the weapons.
  - **Flares:** a countermeasure dispenser with visible flares and a limited count.
  - **Explosions:** every round, rocket and missile produces an explosion where it hits, with a fireball, flash, smoke, debris and sound.
- The player's helicopter becomes **instantly recognisable as an AH-64D Apache Longbow**: stepped tandem cockpit, stub wings with pylons, the mast-mounted Longbow radome, the TADS/PNVS nose turret, the M230 chin gun, wheeled landing gear and the scissor tail rotor.
- **Paint:** the **Cold War-era US Army standard scheme, FS 34031 "Helo Drab"**, a near-black dark olive in a single flat colour.
  - Note: the AH-64D only entered service in 1997, after the Cold War; the Apache in service during the Cold War was the AH-64A. Pairing the Longbow airframe with Cold War paint is a deliberate, accepted, ahistorical choice.

### Non-goals (this release)
- **No damage feedback.** Nothing hit is destroyed, set on fire, knocked down or thrown. A missile that hits a car explodes at the car; the car itself is unaffected. Deferred items are listed in section 6.2.
- Trees, poles and buildings are never affected. Hits on them produce an impact explosion only.
- No engine, fuel or avionics failure simulation, and no full clickable cockpit.
- The police helicopter and the helicopters parked at the airport keep their existing H145 model (see Q4).
- No online multiplayer; only the game's existing local split screen.

---

## 2. Existing code: where the changes land

| Existing module | What it does today | How this design uses it |
|---|---|---|
| [helicopter.js](Web/js/helicopter.js) | The H145's lofted fuselage, rotors and TSL material (Survival Flight livery) | Left unchanged. The Apache goes in a new file that reuses its helpers (`createRotorDisc`, `roundedRect`) |
| [controllers.js](Web/js/controllers.js) `createHelicopterEntity` (L1746) | Assembles the player's helicopter | Assembles the Apache instead |
| controllers.js `updateHelicopter` (L5510) | Flight model (arcade: a scalar speed along the heading) | New performance numbers; handling improvements are optional |
| controllers.js `HELI_SKIDS`, `HELI_REST` (L142) | Skid contact points, used to land on the ground and on roofs | Become the three wheel contact points |
| controllers.js `helicopterFloor` (L5481) | Ground, roof and parking-deck height under the aircraft | Unchanged; only the contact points change |
| [police-heli.js](Web/js/police-heli.js) | Police helicopter, launched at four wanted stars or more | An **air target** for the radar and the Stinger (it is not damaged) |
| [planes.js](Web/js/planes.js) | Real flights (OpenSky) and made-up flights (`sim: true`) | Only **made-up flights** can be locked (see Q2) |
| [traffic.js](Web/js/traffic.js), [parked-cars.js](Web/js/parked-cars.js) | Moving and parked vehicles | **Ground targets** for the radar and the weapons (not damaged) |
| [post-processing.js](Web/js/post-processing.js) | Exposure, AO, bloom, grading | Grey-scale and noise pass for the later thermal view |
| [nos-flame.js](Web/js/nos-flame.js), [skid-effects.js](Web/js/skid-effects.js), [wall-debris.js](Web/js/wall-debris.js), [water-splash.js](Web/js/water-splash.js) | Flame, smoke, debris and spray effects | References and building blocks for explosions, flares and smoke trails |
| [animals.js](Web/js/animals.js), [river-birds.js](Web/js/river-birds.js), [deer.js](Web/js/deer.js) | Animal AI | Projectiles ignore animals (the game's existing rule: animals are never hit) |
| [cameras.js](Web/js/cameras.js) | Chase, action, first-person views; mouse drag orbits, wheel zooms | New Spike missile-camera view; later a TADS view |

### New files

| File | Contents |
|---|---|
| `Web/js/apache.js` | The **hardpoint table** (section 4.1), stores, loadouts, the gun's and rockets' figures, the radome's position and the FCR's figures |
| `Web/js/apache-model.js` | Apache fuselage, rotors, pylons and external stores geometry, and the Helo Drab material (P5) |
| `Web/js/apache-weapons.js` | Weapons, loadouts, ammunition counts, ballistics, guidance, impact detection |
| `Web/js/apache-radar.js` | FCR scanning, target classification, priority list, line-of-sight, laser rangefinder/designator |
| `Web/js/apache-hud.js` | IHADSS symbology and later the MPD pages (an HTML canvas overlay) |
| `Web/js/explosions.js` | Explosions, smoke trails, debris, flashes; flares |
| `Web/js/thermal.js` | Thermal rendering for the later TADS view |

Principle: **the large core files only get hook points; the logic lives in the new files**, which keeps conflicts with upstream small.

---

## 3. Airframe model

### 3.1 Reference dimensions (AH-64D; compiled from public sources from memory, to be checked against references before modelling)

| Item | Value |
|---|---|
| Overall length (rotors turning) | ~17.7 m |
| Fuselage length | ~15.1 m |
| Main rotor diameter | ~14.6 m, 4 blades |
| Tail rotor diameter | ~2.8 m, 4 blades in a scissor arrangement (two pairs crossed at ~55°) |
| Height to rotor hub | ~3.9 m |
| Height to top of Longbow radome | ~4.9 m |
| Stub wing span | ~5.2 m |
| Fuselage width (no wings) | ~1 m at the cockpit, wider at the engine nacelles |

The current H145 has a ~11 m main rotor and a ~2.3 m-wide cabin. The Apache is longer and narrower, so collision and camera numbers change with it (section 3.4).

### 3.2 Recognition checklist

1. **Stepped tandem cockpit:** the co-pilot/gunner (CPG) low in front, the pilot higher behind, flat-plate framed canopy.
2. **TADS/PNVS nose:** the TADS turret on the chin with a cylindrical sensor "ear" on each side; the small PNVS turret above it.
3. **M230 chain gun** in its turret under the cockpit, barrel forward.
4. **Engine nacelles** on both sides below the main rotor, with exhausts (the later "black hole" IR-suppressing type).
5. **Stub wings** with two pylons each and a rail station at each tip.
6. **Longbow radome:** the flattened "mushroom" on top of the rotor mast. **The single most important identifier.**
7. **Tail:** slender tail boom, the scissor tail rotor on the canted tail pylon, the low all-moving stabilator.
8. **Wheeled landing gear:** two main wheels on struts and a tail wheel. No skids.
9. **Flare dispensers** on the tail boom (section 4.6).
10. Details: boarding handholds, antennae, navigation lights (reusing the existing navigation light code).

### 3.3 Approach
- Like the rest of the game, **all geometry is generated in code**. No external model files, so no model licensing questions.
- Fuselage: a cross-section table lofted with `LoftGeometry`, the same method as `buildHelicopterBodyGeometry`, with new sections.
- Nacelles, wings, pylons, tail, radome, TADS: lofted or built from primitives, then merged with `mergeGeometries` to keep draw calls low.
- Each vertex carries a `partId` attribute (fuselage, glass, nacelle, rotor, gear, store…) that the material colours by.
- **Paint material:** FS 34031 Helo Drab, flat and rough, with faint panel lines, wear and exhaust staining. Flat-plate canopy glass. Markings limited to "U.S. ARMY" lettering and a small low-visibility national insignia; **no specific unit badges**.
- Spinning rotors keep using `createRotorDisc`'s blurred disc.

### 3.4 Parameters that change with the model

| Parameter | Location | Why |
|---|---|---|
| `HELI_SKIDS`, `HELI_REST` | controllers.js L142 | Two main wheels and a tail wheel instead of skids |
| Body cylinder `body.helicopter` | controllers.js L873 | Longer airframe |
| Exit positions (2.4 m side, 7.5 m end) | controllers.js L2226 | Longer airframe |
| `resolveHorizontalCollision` radius 4.5 | controllers.js L5560 | Larger main rotor |
| `chaseDistance`, `chaseHeight` | `createHelicopterEntity` | The camera has to frame the whole aircraft |
| Main and tail rotor pivot positions | `createHelicopterEntity` | New geometry |

### 3.5 Flight performance (from public sources, to be checked)

| Item | Real (approx.) | In game |
|---|---|---|
| Max level speed | ~290 km/h (~80 m/s) | `maxHorizSpeed` 74.6 → ~80 |
| Never-exceed speed | ~365 km/h | Briefly exceeded in a dive |
| Rate of climb | ~12.7 m/s | Low-altitude climb rate near this |
| Service ceiling | ~6,400 m | Keep the game's `HELI_CEILING` of 1,500 m; plenty over the city |

Handling improvements (momentum and sideslip, lateral strafing, attitude-driven acceleration) are **not required** for this release.

---

## 4. Weapons, loadouts and flares

### 4.1 Hardpoints
- **Two pylons per stub wing**, four in all (two inboard, two outboard).
- **One rail station at each wingtip**, for the AIM-92 Stinger (ATAS launcher).
- The gun is fixed in the chin turret and uses no pylon.
- The hardpoints live in a **hardpoint table** in `apache.js` (position, orientation, allowed stores). The weapons code reads launch points from this table, so weapons and radar can be built and tested **before the Apache model is finished**: on the existing H145 with placeholder hardpoint positions, then on the Apache by updating the table.

### 4.2 Weapon specifications (from public sources from memory; to be checked)

| Weapon | Launcher / carriage | Guidance | Range in game | Speed | Typical targets |
|---|---|---|---|---|---|
| **M230 chain gun** | Chin turret, 1,200 rounds of 30×113 mm | Unguided; the turret follows the helmet (camera) line of sight | ~1.5 km effective, ~4 km max | ~805 m/s muzzle, ~625 rds/min | Vehicles, people, helicopters |
| **Hydra 70** | M261 19-tube pod (M151 HE warhead) | Unguided; fire control computes the ballistic aim point | ~5 km | ~700 m/s | Area targets, groups of vehicles |
| **AGM-114K Hellfire** | M299 launcher, 4 per launcher | Semi-active laser (SAL); needs laser designation until impact | 0.5–8 km | ~Mach 1.3 | Vehicles |
| **AGM-114L Longbow Hellfire** | M299, 4 per launcher | Millimetre-wave radar, fire-and-forget, handed its target by the FCR | 0.5–8 km | ~Mach 1.3 | Vehicles, helicopters |
| **AGM-179 JAGM** | M299, 4 per launcher | Dual-mode: laser plus millimetre-wave, switchable | ~8 km (helicopter-launched) | ~Mach 1.3 | Vehicles, including moving ones |
| **Spike NLOS** | Dedicated launcher (missiles per launcher to be checked) | Electro-optical/IR imaging with a datalink, **man-in-the-loop**: the gunner watches the missile's picture and can correct course or switch targets in flight | 25 km+ (covers the whole city) | Subsonic | Vehicles, including beyond line of sight |
| **AIM-92 Stinger (ATAS)** | Wingtip launcher, 2 per side (to be checked) | Passive infrared homing; fire-and-forget after seeker lock | ~5–8 km | ~Mach 2 | Helicopters, aircraft |

The city is only about 7 × 6 km, so range is rarely the limit; **line of sight** (section 5.4) and the guidance differences are what matter.

### 4.3 Preset loadouts

The first release offers fixed presets, chosen before take-off or on a helipad. Exact pylon positions follow reference photos.

| Name | Inboard pylons | Outboard pylons | Wingtips | Notes |
|---|---|---|---|---|
| Heavy anti-armour | 2× M299 (8 Hellfire) | 2× M299 (8 Hellfire) | 2× ATAS (4 Stinger) | 16 Hellfire, K and L mixed |
| Escort | 2× M261 (38 Hydra) | 2× M299 (8 Hellfire) | 2× ATAS (4 Stinger) | The most common mixed loadout |
| JAGM | 2× M261 (38 Hydra) | 2× M299 (8 JAGM) | 2× ATAS (4 Stinger) | Newer missile |
| Stand-off | 2× M299 (8 Hellfire) | 2× Spike NLOS launchers | 2× ATAS (4 Stinger) | Long-range strike |

A per-pylon custom loadout menu comes later.

### 4.4 How each weapon works in game
- **Gun:** the turret follows the IHADSS line of sight (the camera direction) within its limits (azimuth about ±110°, elevation about +11° to −60°; to be checked). Hold to fire, with selectable burst lengths of 10/20/50/100 rounds. Every round has a tracer and ballistic drop. Each impact makes a small explosion.
- **Hydra:** fire control uses the laser or radar range to compute the ballistic solution and shows a **rocket steering cursor** on the HUD. The pilot lines the nose up with the cursor and fires singles, pairs or ripples. Rockets have dispersion.
- **Hellfire K (laser):** the gunner designates the target with the TADS laser, on a code that matches the missile's. The laser must **stay on the target the whole flight**; if it drops, the missile loses guidance and goes ballistic. Lock-on after launch (LOAL) allows firing from behind cover.
- **Hellfire L and JAGM:** a target found by the FCR is handed directly to the missile; after launch the aircraft can immediately duck back into cover ("fire and forget"). JAGM can also switch to laser mode for moving targets.
- **Spike NLOS:** after launch the view switches to the **missile camera** (EO or IR picture), and the player steers the missile with the stick until impact. This is the weapon's signature gameplay.
- **Stinger:** point at an air target and wait for the seeker to lock (a lock box on the HUD and a lock tone), then fire. Targets are the police helicopter and the made-up flights. The seeker can be **decoyed by flares** (section 4.6).
- **Impact:** every round, rocket and missile ends in an explosion where it meets the ground, a building, a tree or pole, a vehicle, a helicopter or an aircraft (section 6). Projectiles pass through animals.

### 4.5 Impact detection
- Each projectile is tested every frame along its path segment against:
  - the ground (`groundHeight` sampled along the segment) and water,
  - nearby building colliders,
  - target bounding spheres or boxes (traffic and parked vehicles, people, the police helicopter, made-up flights).
- At high speed a projectile can travel tens of metres per frame, so the test is a swept segment, not a point.
- Guided missiles self-destruct (an air burst explosion) after their maximum flight time.

### 4.6 Flares
- **Dispensers:** the AH-64D's M130 countermeasure dispensers on the tail boom (exact position to be checked against photos).
- **Count:** limited number of flares (e.g. 30; to be checked), shown on the HUD and the WPN page.
- **Release:** one key press fires a programmed salvo (e.g. 2 flares, alternating sides), or a single flare.
- **Visual:** a burning, very bright magnesium flare with a white-hot core, a short-lived point light (capped in number), and a thick white smoke trail arcing downwards under gravity and drag. At night the flares light up the ground and the aircraft.
- **Sound:** a sharp pop on release and a hiss while burning.
- **Gameplay:** every flare registers as an **infrared decoy**. IR seekers (the Stinger now, and any future hostile IR missile) check decoys in their field of view and may switch to one. No hostile missiles exist yet (see Q3), so the decoy hook is built now and used when threats are added.

---

## 5. Radar, sensors and information systems

### 5.1 AN/APG-78 fire-control radar (FCR): the Longbow radome — **built first**
- **Ground targeting mode (GTM):** scans a 90° sector ahead and detects ground vehicles, distinguishing moving from stationary targets.
- **Air targeting mode (ATM):** 360° scan, detects helicopters and aircraft.
- **Terrain profile mode (TPM):** shows terrain height and obstacles ahead for low flying. Second priority.
- **Classification:** each target gets a class symbol (wheeled vehicle, tracked vehicle, air defence unit, helicopter, fixed wing). In the city, that is mostly wheeled vehicles, police cars, the police helicopter and aircraft.
- **Priority list:** up to 16 targets ranked by threat. The first becomes the next target to engage; the player can step through the list.
- **Scan cadence:** a scan takes a few seconds and target positions update once per scan, not continuously, as a real scanning radar does.
- **Handoff:** the selected target is handed to the Hellfire L, JAGM (radar mode) or, for air targets, the Stinger seeker cue.

### 5.2 TADS (Target Acquisition and Designation Sight) — after the radar
- **FLIR thermal:** white-hot and black-hot.
- **DTV:** a magnified daylight television picture.
- **Fields of view:** wide, medium, narrow and zoom, stepped with the mouse wheel.
- **Laser rangefinder/designator (LRF/D):** ranges targets for fire control and designates for laser-guided missiles. The laser rangefinder and designator are **built with the weapons**, because the Hellfire K and Hydra need them; the TADS picture itself comes later.
- **Laser spot tracker (LST):** optional; searches for laser spots from other sources.
- **Display:** full screen (the gunner's view) or picture-in-picture in a HUD corner.

### 5.3 PNVS and night flying — later
- The pilot's thermal picture for night and bad weather; in game, the flying view can switch to thermal at night.

### 5.4 Line of sight and "mast masking" — **built with the radar**
- The Longbow's signature tactic: hide behind buildings or hills with only the mast-mounted radome exposed, scan, then rise briefly to fire.
- Implementation: the radar and TADS test line of sight to each target, and only targets not blocked by terrain or buildings are detected.
  - Terrain: sample `groundHeight` along the line of sight.
  - Buildings: test against nearby colliders. For performance, only some targets are tested each frame, in rotation.
  - The radar's viewpoint is **the top of the mast** (about 1 m above the cockpit), so "airframe hidden, radome sees" really happens.

### 5.5 IHADSS helmet display — the minimum built with the weapons
Monochrome green symbology over the picture, kept sparse:
- Heading tape, airspeed, radar altitude, barometric altitude, vertical speed
- Engine torque (%)
- Velocity vector (where the aircraft is actually moving)
- Horizon line and pitch ladder
- Line-of-sight reticle (the gun follows it)
- Selected weapon, rounds remaining, the missile launch constraint box (solid when the target is in range and within the launch envelope), flares remaining
- Target symbols and priority numbers
- Warning text (low altitude, radar illumination, laser illumination)

### 5.6 MPD multi-function displays — later
Called up with a key, on one side of the screen or full screen:
- **TSD (tactical situation display):** a top-down map of the aircraft, the radar scan sector, all detected targets, priorities and the route. Reuses the game's minimap and map code ([city-map.js](Web/js/city-map.js)).
- **WPN (weapons page):** a top view of the aircraft with every pylon's stores, counts, the selected weapon and guidance mode, and the laser code.
- **FCR page:** the raw radar picture (the sector scan).

### 5.7 ASE (aircraft survivability equipment) — later
- Radar warning receiver, laser warning receiver, missile approach warning.
- Flares are already in this release (section 4.6).
- No hostile units shoot at the player yet, so the warnings would never trigger (see Q3).

### 5.8 Datalink — optional, later
- The game already has local two-controller split screen. Option: when player 2 also flies an Apache, the two aircraft **share radar targets**, as a real Longbow team does (one aircraft radiates, the others receive).
- A further option: player 2 sits in the **front seat as the gunner**, operating the TADS and weapons while player 1 flies, which matches the real Apache crew split.

---

## 6. Explosions (this release) and damage (deferred)

### 6.1 Explosions — this release
- **Sizes by munition:** a small burst for 30 mm rounds, a medium one for Hydra rockets, a large one for Hellfire, JAGM and Spike, and an air burst for the Stinger.
- **Visuals:** a fireball (layered emissive billboards), a flash (point lights capped in number), a dark smoke column, flying debris and a scorch decal on the ground. Rockets and missiles leave **smoke trails** in flight.
- **Surface-dependent impacts:** dust on ground, spray on water (reusing `water-splash.js`), sparks and debris on buildings.
- **Sound:** gun fire, rocket and missile launches, near and distant explosions (distant ones delayed by distance at ~343 m/s), the lock tone. All synthesized in the game's existing way; no recorded audio files.
- **Nothing hit reacts.** Vehicles, people, the police helicopter and aircraft are unaffected; the explosion just happens at them.

### 6.2 Deferred (not in this release)
- Vehicles damaged, set on fire, exploding, thrown, and left as burning wrecks.
- People knocked down by blasts (ragdoll).
- The police helicopter and aircraft catching fire, spinning down and crashing.
- Animals fleeing from gunfire and explosions.
- Firing and destruction counted by the wanted system ([wanted.js](Web/js/wanted.js)).

---

## 7. Controls

> Key bindings must be checked against the existing ones. Keys already taken: WASD, Q, E, C, X, Space, B, F, G, H, L, M, N, R, T, V, 0–9. Mouse drag orbits the camera; the wheel zooms.

### Keyboard and mouse (draft)

| Key | Action |
|---|---|
| Tab | Cycle weapons: gun → Hydra → Hellfire → JAGM → Spike → Stinger |
| K, or left mouse click | Fire (hold for the gun). A click has to be told apart from a camera-orbit drag |
| Z | Next priority target |
| U | Radar mode: GTM → ATM → off |
| P | Laser designation on or off |
| J | Release flares |
| I | TADS view: picture-in-picture → full screen → off (later) |
| O | Thermal: white-hot → black-hot → daylight (later) |
| Y | MPD page: TSD → WPN → FCR → off (later) |
| Mouse wheel (in TADS view) | Field of view (later) |

### Gamepad (draft; to be checked against [gamepad-controls.js](Web/js/gamepad-controls.js)'s helicopter mode, from L299)
- Hold a shoulder button to enter a "weapons layer" that remaps the triggers, d-pad and face buttons, so weapons don't clash with flying. The exact mapping is decided once the first version works.

### Touch
- No weapon controls in the first release; flying only.

---

## 8. Performance

The game sorts devices into tiers ([device-tier.js](Web/js/device-tier.js): full, light, slow, phone, xbox).

| Item | full / light | phone / xbox |
|---|---|---|
| Apache model | Full detail | Simplified: small parts dropped, fewer draw calls |
| Live projectiles | ~200 | ~60 |
| Explosion and flare point lights | Up to 4 | 0; emissive billboards only |
| Smoke trails | Full length | Shortened |
| Thermal view (later) | Full screen or picture-in-picture | Picture-in-picture only, lower resolution |
| Radar line-of-sight tests | ~16 targets per frame | ~4 targets per frame |

- Projectiles and explosion effects use instanced meshes, one draw call per kind.
- **Thermal approach (later):** no second full scene render. Heat sources (engines, vehicles, people, exhausts, flares) get "heat spot" billboards visible only on the TADS camera's layer, followed by a grey-scale, contrast, noise and inversion pass. Cheap, and no changes to thousands of materials.
- New shaders are compiled ahead through the game's staggered compile mechanism (see `carsToPrepare` and main.js `compileLater`), so the first shot doesn't stutter.

---

## 9. Build order and estimates

Assumes Claude writes most of the code and the team reviews in-game, compares screenshots and tunes.

| Phase | Contents | Estimate | Done when |
|---|---|---|---|
| **P1** | Weapons core: hardpoint table, loadout presets (data only), M230 gun and Hydra with ballistics, swept impact detection, explosions and smoke trails, minimal IHADSS (reticle, weapon, ammo), laser rangefinder | 1.5 days | The gun and rockets fire and explode where they hit, on the existing helicopter |
| **P2** | FCR radar: GTM and ATM scans, classification, priority list, mast-top line-of-sight checks, target symbols on the HUD, target stepping | 1 day | Targets are found, ranked and selected; hidden ones are not detected |
| **P3** | Guided missiles: Hellfire K (laser designation) and L (radar handoff), JAGM, Spike NLOS missile camera, Stinger seeker lock | 1.5 days | Each guides as in 4.4 and explodes on impact |
| **P4** | Flares: dispensers, salvo release, visuals, lights, sound, IR decoy hook | 0.5 day | Flares pop, burn and fall; the Stinger seeker can be decoyed |
| **P5** | Apache model: airframe, rotors, radome, TADS, gear, Helo Drab paint; stores on the pylons; the hardpoint table moved to the real positions; collision and camera numbers; flight performance | 1.5–2 days | Instantly recognisable as a Longbow; lands on ground and roofs; stores visible |
| **P6** | TADS view with thermal, MPD pages (TSD, WPN) | 1 day | White-hot and black-hot switchable; targets visible at night |
| **P7 (optional)** | Damage feedback (6.2), ASE warnings, datalink, player 2 as gunner, handling improvements, custom loadouts | 0.5–1.5 days each | — |

**Total for P1–P6: about 7–8 days.**

### Schedule (deadline 17 December 2026)

| Date | Target |
|---|---|
| Thu 10 Dec | **P1** playable: gun, Hydra, explosions, minimal HUD on the existing helicopter |
| Fri 11 – Sat 12 Dec | P2 radar; P3 guided missiles started |
| Sun 13 Dec | P3 finished; P4 flares |
| Mon 14 – Tue 15 Dec | P5 Apache model and paint |
| Wed 16 Dec | P6 TADS / thermal if time allows; otherwise polish and bug fixing |
| Thu 17 Dec | Freeze: demo run-through, session collection (`collect-sessions.py`), pull request |

If the schedule slips, P6 is dropped first; P1–P5 is the must-have set.

---

## 10. Testing
- Run locally: `cd Web && python3 -m http.server`, then open it in a browser.
- After each phase, fly it in game and check against sections 4–6 (weapons, radar, explosions) or compare screenshots with reference photos (model).
- Check the JavaScript with `Assets/Tools/check-js.sh`.
- Performance: test on the full and phone tiers, watching frame time and draw calls (the log's `[frame]` lines and the `triangle-report.js` report).
- Regressions: the police helicopter, the parked airport helicopters, split screen, and save/restore (the helicopter's state in the snapshot) must still work.

---

## 11. Open questions

| # | Question | Default |
|---|---|---|
| ~~Q1~~ | ~~Does "AGM" mean AGM-179 JAGM or AGM-65 Maverick?~~ | **Decided: AGM-179 JAGM** |
| **Q2** | May the radar and Stinger lock **real flights** (live OpenSky data with real callsigns)? | **No.** Only the game's made-up flights (`sim: true`). Firing at real flights doesn't belong in a course demo |
| **Q3** | Add **hostile units that shoot back** (e.g. air defence or enemy helicopters), so the ASE warnings and flares have a real use? | Not in this release; flares work as visuals plus the decoy hook |
| **Q4** | Replace only the **player's helicopter** with the Apache, keeping the police and airport helicopters as H145s? | Yes |
| **Q5** | Build weapons and radar on the **existing helicopter first**, with the Apache model after (section 9)? | Yes, via the hardpoint table |
| ~~Q6~~ | ~~What is the hackathon deadline?~~ | **Decided: 17 December 2026**, with a first playable build (P1) on 10 December. See the schedule in section 9 |
| **Q7** | The split-screen **two-seat crew** (player 2 as gunner, section 5.8): wanted? | Optional, P7 |
