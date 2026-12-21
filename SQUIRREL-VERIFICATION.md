# Squirrel rebuild verification

Date: December 15, 2026. Design committed first as `5ff257d` (`Document squirrel rebuild design before reimplementation`). This is a new implementation of an earlier prototype; the prototype history is retained.

## What was rebuilt

The player and mission runtime were replaced after the design commit. Player coordination is now separated from movement simulation, tree/person attachment, and model/feeding presentation. Missions use an explicit rendering-independent transition function, a world adapter, and a separate visual/HUD controller. Camera takeoff compensation has its own pure calculation. The existing travel-mode plumbing, campus geometry, shared character rigs and poses, CSS, and procedural food/sign geometry are reused.

The feature inventory in `DESIGN.md` remains the acceptance contract: mode 6 and the original close chase framing; run/reverse/sprint/jump feel; tree climbing/circling/descending; moving-person climbing, head perching, timed shake-off and jumping off; tree-only glide with steering/boost/braking; student lunch theft/chase/escape/capture/retry; all three heists; stash trophies; HUD/directional signs; saved completion and cosmetic meal growth; replay and game reset.

## Verification performed

### Deterministic runtime suite

Command: `node --test tests/squirrel/runtime.test.mjs`

**Result: 28 tests passed, 0 failed**, using Node 26.4.0 on this Mac. No package installation required.

- Run/sprint/reverse/deceleration, wall stopping, curb stepping and drops, 30/60/120 Hz consistency, finite frame-time handling.
- Rising-edge jump, held-jump nonrepeat, early-release height, landing buffer and coyote time.
- Tree proximity/facing, climb/circle/hold/height cap, descent and invalid/fallen-tree release.
- Mission-student and ambient-person attachment, positional and animated-head perches, following movement, shake-off, seated/vanished/ragdoll/teleport invalidation.
- Outward tree takeoff, clearance/cooldown, tree-only glide, forward carry, steering, sink limits, brake/boost, landing and reset.
- Camera world-orbit invariance across wrapped headings and non-follow-view behavior.
- Validated saved progress, all three deliveries with exact-once rewards, capture grace/retry, delivery priority over capture, continuous tree escape, teleport capture, pause behavior and round restart.

### Real-browser integration suite

Command: `node tests/squirrel/browser-smoke.mjs` (also supports `SQUIRREL_REPO`, `SQUIRREL_TEST_OUTPUT`, and `CHROME_PATH` overrides).

**Result: complete pass, no runtime exceptions.** Ran against the actual repository Web directory in an isolated headless Chrome profile with Metal GPU rendering. The test server injects inspection handles into responses only; it does not add test globals to the shipped game. The test advances actual controller, camera and mission updates deterministically and renders the real scene.

Confirmed:

1. Squirrel mode entry and chase preset; food attachment to the head; capture and paused retry; retry restart.
2. Real ambient pedestrian head perch, zero measured head-attachment position error, following an updated animated rig, ordinary leap without gliding, and timed shake-off.
3. Tree climbing and 2.5-second escape; outward takeoff; glide and camera recovery on landing. At the tested orbit, takeoff world-orbit delta was 0, horizontal view-direction dot product was effectively 1, and camera displacement was about 0.46 m. Glide framing reached a blend of 0.984 and about 3.78 m horizontal distance.
4. Action-view takeoff continuity (world-orbit delta 0; camera displacement about 0.42 m).
5. Pizza, fries and bagel pickup/delivery; exactly three meals and three stash trophies; visible completion HUD; belly morph above 0.59 after three meals.
6. Reload retained all three meals, growth and completed missions; replay cleared missions while retaining meals; full reset cleared meals/growth/progress; walking hid the squirrel HUD.

Screenshots were saved outside the repository in the chat workspace under `rebuild-squirrel/screenshots/` and inspected for scene/HUD rendering. Screenshots and temporary browser profiles are not committed.

### Review and corrective findings

- Reviewed controller dispatch, mode entry, mission update/reset/disposal, and post-pedestrian attachment synchronization against the new public exports.
- Browser testing caught takeoff look-ahead snapping even though boom orbit compensation was correct. Both the squirrel camera position and look target now use the compensated orbit frame. Chase and action checks passed afterward.
- Movement support now checks vertical proximity to the ground as well as terrain-step differences, preventing a large terrain-height change from snapping a grounded squirrel down instantly.
- A paused expired retry no longer starts the next round. A person becoming seated now invalidates an existing attachment.
- The moving-person browser test explicitly updates the animated rig before checking attachment; assuming that changing a pedestrian's position immediately changes its animated head was an invalid test assumption.
- JavaScript syntax checks and `git diff --check` passed.

## Limits

The browser run uses direct setup/positioning and deterministic stepping to reach scenarios; it is not a manual playthrough of every route. No physical gamepad, touch device, mobile browser, Xbox/native build, or multiplayer configuration was exercised. These retain existing integration bindings but are not newly certified here. Student pursuit remains a local obstacle-aware heuristic, not general pathfinding. Growth remains cosmetic and saturates visually at five meals. Shared assets and unrelated game systems were retained rather than rebuilt.

## December 20 camera correction

Changed follow-view tree/person takeoff to launch along the camera's pre-jump horizontal direction instead of forcing an outward half-turn. Kept world orbit direction and removed forced camera snapping. Attachment clearance follows the launch ray, preventing an immediate trunk collision. Non-follow cameras keep the outward fallback.

Validation: all 29 deterministic tests passed. `SQUIRREL_CAMERA_ONLY=1 node tests/squirrel/browser-smoke.mjs` passed actual tree escape, view-directed takeoff, chase/action camera continuity, glide pullback and landing, with no runtime exceptions. The measured squirrel-heading/pre-jump-view dot product and camera-direction dot product were both effectively 1; world orbit delta was 0. This replaces the previous outward-facing acceptance rule. The initial full browser run stopped when a background pedestrian became invalid during its follow test, so the December 20 browser result is specifically the focused camera pass, not a new full-suite pass.
