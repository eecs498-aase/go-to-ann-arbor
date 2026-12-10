# Firetruck Mode Implementation Plan

## Goal and delivery shape

Add a firetruck that is selected with `6`, is driven and exited like the
existing player car, and uses `Z` (or the gamepad left trigger) to project a
forward water stream. The stream should reach roughly 40 m on level ground,
visibly push cars and pedestrians, uproot trees, and recoil the truck.

An agent must clearly tell the user when a stage is done. Do not stop work
within a stage until its feature is implemented and its designed test cases
are passing; then stop at its review checkpoint for user feedback.

This plan deliberately divides work into small, one-shot stages. At each
**review checkpoint**, stop for user feedback before beginning the next stage;
calling `/clear` is safe because the checkpoint's acceptance criteria and the
next stage are recorded here. Each stage should be one small logical commit
(the repository requires every change to be committed).

The feature will be browser-first ES modules, with `main.js` as composition
root. No bundling, data-generation, or native-wrapper changes are expected.

## Proposed design contracts

Agree these seams before implementation so the water system remains testable
and does not become a new dependency inside every simulation module.

| Contract | Owner | Purpose |
| --- | --- | --- |
| `firetruck` special-vehicle kind | `special-vehicles.js`, `controllers.js` | Supplies label, dimensions, heavyweight car handling, model, nozzle transform, and sound state. |
| `createFiretruckWater(scene, targets)` | new `firetruck-water.js` | Owns stream rendering, 40 m sweep/intersection logic, bounded force application, and recoil returned to the controller. |
| water target adapters | `traffic.js`, `pedestrian-system.js`, `trees.js`, parked-object APIs | Expose narrowly scoped `applyWaterForce(...)` / hit callbacks instead of leaking internal simulation arrays. |
| frame wiring | `main.js` | Builds target adapters after their systems exist; updates the nozzle after vehicle movement; sends audio/rumble/UI events. |

Use the existing world convention: metres, `+z` forward in a vehicle's local
model frame, and `x/z` on the ground. Treat the nozzle as a world-space origin
and direction derived from the truck mesh every frame. The force system should
be capped by `dt`, target mass/class, and a short per-target cooldown so it is
stable at low frame rates and does not repeatedly launch one object every
frame.

## Stage 0 — Reconnaissance and tuning constants

**Scope:** Establish the implementation interfaces and constants, without
changing gameplay.

1. Inspect the current special-vehicle lifecycle: `SPECIALS`,
   `SPECIAL_HANDLING`, `createSpecialEntity`, `stepSpecial`, car restyling,
   `enterOrExit`, and saved vehicle state.
2. Inspect current object-motion entry points for traffic, parked cars,
   pedestrians, knockdowns/flying trees, and existing spray effects.
3. Write constants in the owning modules rather than scattering literals:
   nozzle local position/direction, 40 m maximum range, stream radius/profile,
   truck mass/acceleration/braking/turning, water impulse caps, recoil scale,
   and tree uproot threshold.
4. Decide, from actual APIs, whether every target can be handled with an
   adapter callback or whether a small read-only target registry is needed.

**Exit criteria:** Edit this plan before starting Stage 1 to preserve the
research for future agents. Replace or expand the proposed design contracts
above with the exact source functions/properties to edit, the selected force
interfaces, initial tuning values, target-registry decision, frame ordering,
and any constraints discovered in the current code. A short implementation
note in the Stage 1 PR/commit should point to that update. This stage may be
folded into Stage 1 if the interfaces are already unambiguous.

### Stage 0 research record (2026-12-10)

The special-car seam is unambiguous. Stage 1 will add `firetruck` entries to
`SPECIALS`, `SPECIAL_HANDLING`, `SPECIAL_REVERSE`, and `PAINTS` in
`Web/js/special-vehicles.js`; add its branch to `createSpecialEntity()`; and
retain its named `THREE.Group` nozzle mount in the returned entity as
`nozzleMount`. `ThirdPersonControllerManager.createCarEntity()` already routes
every `SPECIALS` kind through `createSpecialEntity()`, `restyleCar()` accepts
such a kind and preserves its world pose, and `updateCar()` calls
`stepSpecial()` after vehicle motion and wheel pose. `stripCar()` must also
clear `nozzleMount` and any firetruck-only action state. `enterOrExit()` treats
the active car normally, while `main.js` saves `carLook` and the car entity
with the general player state, so no special save format is needed.

`main.js` should make `6` call the same `restyleCar()`-based active-car path
used by the existing mode choices, rather than add a second persistent entity.
That preserves the established `F` exit/re-entry and save ownership model.
The displaced camera-number dispatch and labels are in `Web/index.html` and
the keyboard/HUD handling in `Web/js/main.js`; Stage 1 must update both in one
change.

Initial owning constants:

| Owner | Constants / initial values |
| --- | --- |
| `special-vehicles.js` | Firetruck collider half-size `[1.45, 5.2]` m; mass `15000` kg; speed `25` m/s; acceleration `1.8` m/s²; power-speed `7` m/s; brake `5.8` m/s²; grip `6.3`; cornering `5.8`; wheelbase `6.0` m; steer `4.6`; reverse `3` m/s. `FIRETRUCK_NOZZLE = { position: [0, 2.35, 4.95], direction: [0, -0.055, 1] }` is in the vehicle-local +z-forward frame. |
| new `firetruck-water.js` | `MAX_RANGE = 40` m, `STREAM_RADIUS = 0.55` m, `STREAM_SAMPLES = 20`, near/far visual radii `0.16/0.045` m, impact mist pool `96`, `MAX_DT = 1/20` s, per-target cooldown `0.18` s, car impulse cap `2.4` m/s, pedestrian impulse cap `7.5` m/s (including `3.2` m/s upward), tree uproot threshold `0.72` normalized stream exposure, and recoil acceleration `0.42` m/s² opposite the nozzle direction. |

The water module remains independent of simulation modules: it receives
`createFiretruckWater(scene, targets)`, where `targets.query(origin, direction,
range, radius)` returns lightweight candidate records and records expose only
an `applyWaterForce(hit)` callback. This is a small read-only target registry,
not a shared simulation array. It is necessary because there is no common
motion API: `traffic.js` owns traffic velocity in `cars` and its private
`shove()`/`writeTrafficVelocity()` path; `pedestrian-system.js` owns its
private ragdoll state in `peds` and `knockBy()`; and parked cars are exposed by
the controller's collider query as `collider.parked` and activated with
`parkedCars.wake(car)`.

Stage 3 will add these narrow adapters rather than let water mutate internals:

* `trafficSystem.applyWaterForce(vehicle, hit)` in `traffic.js`, using the
  existing velocity/road-constrained knock path (`v.vx`, `v.vz`, `shove()` and
  suspension reaction); its candidates come from the already public
  `trafficSystem.cars`.
* `pedestrianSystem.applyWaterForce(pedestrian, hit)` in
  `pedestrian-system.js`, sharing `knockBy()`/ragdoll recovery semantics; its
  candidates come from the existing public `trafficSystem.peds`.
* A `main.js` parked-car adapter which updates `collider.parked.vx/vz/w` with
  mass-scaled capped impulse and calls `parkedCars.wake()`. Candidates come
  from `controllerManager.nearColliders()` and are de-duplicated by car.
* A `main.js` tree adapter for `collider.knock.kind === 'tree'`, backed by a
  small `createKnockdowns().applyWaterForce(collider, hit)` addition in
  `knockdowns.js`. It will mark the existing collider down and use its existing
  `pose`, `onFall`, and `onLie` path, which already removes the upright tree
  from collision and creates the fallen-tree collider. Champion/fixed trees
  remain excluded by `obstacleBox()`.

The frame order is: controller movement (`controllerManager.update()`, whose
car update finishes `stepSpecial()`), then `firetruckWater.update()` using
`nozzleMount.getWorldPosition()` and `getWorldDirection()` after its matrix is
current, then parked-body stepping/collider refresh, then traffic and
pedestrian updates. Water force writes must happen before those target systems
step, and recoil must be applied once to the active car's velocity state after
controller movement, never once per hit. The water visual must hide/reset when
the active mode is not the firetruck, on `F` exit, and on feature recreation.

Relevant constraints discovered: terrain height is available through
`groundHeight()` in `terrain.js`; hydrant water is an existing bounded pooled
effect in `hydrant-spray.js` but is not suitable as a vehicle stream; tree
instances are streamed, so target discovery must use live colliders rather
than all tree sites; and neither traffic nor parked cars should be teleported.
All per-frame queries must be capped to the 40 m corridor and must use the
cooldown above to avoid repeated impulses at low frame rates.

## Stage 1 — Truck visual, HUD, and spawning

**User-compliance checkpoint 1:** The HUD shows a sixth Firetruck option;
pressing `6` spawns it and makes it the player vehicle. It need not fire water
or show a new control yet.

**Files:** `Web/index.html`, `Web/js/main.js`, `Web/js/special-vehicles.js`,
`Web/js/controllers.js`; update camera shortcut labels/handlers displaced by
the new `6` shortcut.

1. Add an accessible Firetruck button to both applicable vehicle-mode UIs,
   labelled `Firetruck` and `6`. Use the existing vehicle icon or add a small
   truck-specific SVG only if the icon set makes that straightforward.
2. Move chase/action/POV and other numeric camera shortcuts up by one while
   keeping `V` camera cycling intact. Update HUD markup, keyboard dispatcher,
   tooltip text, and any compact-popover key labels together.
3. Add `firetruck` to special-vehicle metadata and handling. Base it on the
   car physics path, with a large collision box and deliberately slow/heavy
   acceleration in every direction.
4. Create a procedural large red fire-engine body in `special-vehicles.js`:
   cab, pump/body compartments, wheels, visible forward nozzle, lights, and
   a named/local nozzle mount that later stages can query. Reuse existing
   materials/wheel helpers where possible.
5. Add a `spawnFiretruck()` path in `main.js`: replace/park the current player
   car safely at the player's current valid road position and heading, restyle
   the active car to the firetruck look, and enter car mode. Do not create a
   second permanent vehicle on repeated presses unless that is already how the
   current special-spawn path behaves.
6. Preserve normal `F` exit and re-entry: an exited spawned truck remains a
   normal interactable parked car and can be reclaimed through the established
   `enterOrExit`/collider lifecycle. Confirm it participates in existing save
   state exactly as the current player car does.

**Checkpoint script:** From a normal road, press `6`; inspect silhouette,
scale, red materials, nozzle direction, shadows, collision placement, camera,
and speed/turn feel. Press `F`, walk away and back, then re-enter it. Switch
away to another mode and back. Test a reload/save if the normal development
flow permits it.

**Automated checks:**

```sh
Assets/Tools/check-js.sh Web/js/main.js Web/js/controllers.js Web/js/special-vehicles.js
```

**Review questions:** Is the design recognizably the intended firetruck? Is
the spawn location/ownership behavior correct? Is the revised number-key map
acceptable before controls and effects are added?

## Stage 2 — Nozzle input, stream visual, and recoil

**Scope:** Make an activatable nozzle whose visual and recoil can be judged in
isolation, before it affects the world.

**Files:** new `Web/js/firetruck-water.js`, `Web/js/main.js`,
`Web/js/controllers.js`, `Web/js/gamepad-controls.js`,
`Web/js/touch-controls.js` as required, and `Web/index.html` only if a visible
touch control/control hint needs markup.

1. Add a firetruck-only action state driven by `KeyZ` and the left trigger;
   ensure it is ignored outside a firetruck, while typing, and while the map
   is open. Add keyboard/gamepad/touch control hints using the project's
   existing patterns.
2. Implement `firetruck-water.js` as a focused renderer/controller with no
   imports from traffic or pedestrians. It should render a nozzle-attached,
   forward stream and impact mist/splash, fade cleanly when released, and
   expose a deterministic `update(dt, nozzlePose, active)` result.
3. Use a ray/segment or sampled swept volume against the ground to terminate
   the visual at its first ground impact; calibrate it to land about 40 m ahead
   on level ground. Preserve a maximum range even when there is no ground hit.
4. Have the module calculate a recoil acceleration while active. Apply that
   acceleration through the car controller's velocity/physics state (not by
   teleporting position), scale it by truck mass and `dt`, and disable it when
   airborne/tumbling if existing vehicle rules require that.
5. Wire construction and per-frame update in `main.js` after controller
   movement, so nozzle pose is current. Dispose/hide its scene objects with
   the normal feature lifecycle if hot reload/live parts recreate systems.

**Exit criteria:** Holding `Z` produces a stable, correctly forward stream
with a ground hit near 40 m; it is visually attached to the nozzle while
driving/turning; the truck receives a perceptible but controllable backward
acceleration. No objects are moved yet.

**Automated checks:** syntax-check the changed modules. Add pure helper tests
only if a test runner is introduced by the project; otherwise keep geometry
math as exported, side-effect-free helpers and validate it with a small
browser debug assertion/checklist (level-ground range, no-ground cap, yawed
nozzle, `dt` clamping).

## Stage 3 — World forces and destructible trees

**User-compliance checkpoint 2:** The player can drive the truck, hold `Z`,
and experience the complete core mechanic: water reaches forward, recoils the
truck, moves traffic/parked physics objects, launches pedestrians/small
objects, and uproots/displaces trees.

**Files:** `Web/js/firetruck-water.js`, `Web/js/main.js`,
`Web/js/controllers.js`, `Web/js/traffic.js`, `Web/js/pedestrian-system.js`,
`Web/js/trees.js`, plus the existing parked-car/knockdown module(s) identified
in Stage 0.

1. Give the nozzle a broad-phase target query limited to the 40 m stream
   corridor, then exact segment/capsule tests. Process only visible/active
   simulation entities and cap per-frame target work.
2. Add adapters for traffic and parked movable cars that convert a water hit
   into their established velocity/impulse/suspension/tumble model. Respect
   masses: cars move visibly, but less than pedestrians and small props.
3. Add a pedestrian water-hit path that uses the existing fallen/knockdown
   state and supplies a forward/upward impulse. It must not corrupt route,
   rig, or recovery state; a pedestrian should eventually recover according
   to normal rules.
4. Extend the tree field with a targeted uproot operation. It must remove or
   hide the original instance, remove/update its matching collider and spatial
   lookup, and hand a trunk/canopy representation to the existing flying-tree
   or knockdown system. Ensure an already uprooted tree cannot be hit again.
5. Connect impacts to existing water-impact/spray facilities where useful.
   Bound all effect pools and ensure a held trigger cannot allocate
   unbounded particles or repeatedly trigger expensive work.
6. Apply equal-and-opposite nozzle recoil once per active frame, independent
   of how many targets are hit; obstacle hits may add impact spray but should
   not multiply recoil.
7. Add temporary diagnostic logging or a debug flag during development for
   hit class, force, and range; remove or gate noisy logging before completion.

**Checkpoint script:** In a dense traffic location and beside pedestrians and
trees, fire while stationary and while moving. Verify: cars slide/turn rather
than teleport; pedestrians visibly fly then recover; a tree becomes a single
moving fallen object and its old collision/instance is gone; pressing/releasing
`Z` is responsive; truck recoil remains stable on a long spray; leaving and
re-entering the truck does not leave an active nozzle effect behind.

**Regression checks:** drive normal and special cars, walk through the same
area after a tree is uprooted, run traffic for several minutes, and test an
empty stream/solid wall/terrain edge. In split screen, verify the nozzle only
acts for the owning controller and no target receives duplicate force.

**Automated checks:** syntax-check every changed module. If a lightweight
test file convention is introduced, cover pure functions for stream-capsule
intersection, range termination, impulse falloff, cooldown, recoil, and tree
state transitions. The current repository has no JavaScript unit-test runner,
so do not invent a package-based test stack solely for this feature without a
separate decision.

## Stage 4 — Polish, audio, wetness, and performance

**User-compliance checkpoint 3:** Extras are complete or explicitly accepted
as deferred: water/spray and truck sounds feel coherent, optional wetness is
visible where chosen, and performance remains acceptable.

**Files:** likely `Web/js/special-vehicles.js`, `Web/js/firetruck-water.js`,
`Web/js/main.js`, `Web/js/audio-synthesis.js` and/or `audio-sources.js`,
`Web/js/water-splash.js`; optional wetness may extend `skid-effects.js` or
the material system after confirming the least invasive rendering seam.

1. Add/reuse synthesized or project-native audio for engine/pump/nozzle,
   water impact, and optional horn/siren. Gate looping sounds by active state,
   distance, and global audio enablement; stop them on exit, mode change, and
   teardown.
2. Refine stream density, mist, impact decals/splash, nozzle mount, truck
   lights/details, and controller rumble. Maintain effect-pool caps.
3. Implement wetness only as a separate optional slice: short-lived,
   bounded decals or material modifiers on ground/eligible world objects,
   visually related to tire-track infrastructure. Do not mutate static
   instanced meshes globally or require every world asset to support wetness.
4. Profile at the target quality tiers with continuous firing in a busy area.
   Reduce sample count/effect density, use broad-phase queries, and avoid
   per-frame allocations until the feature meets the project's frame budget.
5. Update `DESIGN.md` only if accepted behavior differs from its contract, and
   add a concise user-facing control note to existing documentation/HUD if
   that is where comparable special-vehicle controls are documented.

**Exit criteria:** no orphaned audio/effects, no obvious frame-rate collapse
under sustained firing, normal vehicles/world systems still work, and the
optional wetness result is judged worthwhile by the user.

## Final validation and handoff

Run the syntax checker across all changed JavaScript files (or all `Web/js`
when practical), then perform the three checkpoint scripts again as a single
end-to-end regression. Verify number keys, `V` camera cycling, `F` exit/re-entry,
keyboard/gamepad/touch inputs, save/reload behavior, split screen if supported,
and audio-disabled mode.

Record initial tuning values and any known limitations in the final commit/PR
description so later feedback can adjust feel without rediscovering the force
model. Keep commits aligned with Stages 1–4; a user can critique or revert a
checkpoint without entangling the later mechanics.
