# Squirrel Mode: design for a complete rebuild

**Project:** Go To Ann Arbor · **Author:** Caleb Hyun with Codex · **Date:** December 15, 2026

**Status at this commit:** design approved for implementation by Caleb's request to rebuild squirrel mode while preserving its features. This is a design-first rebuild of an existing prototype. The earlier implementation and its sessions remain part of the history; this document does not claim to precede that prototype. Commit this document before writing the replacement runtime.

## One-page design

### Experience and scope

Play as a campus squirrel in the Diag: **steal lunch, escape a furious student, stash the food, and get visibly rounder**. The scale of the squirrel makes familiar sidewalks and trees feel like an obstacle course. Tree climbing, climbing onto people, and gliding are alternate routes through the same world. Retain mode 6, the original close chase view, all three missions, and every current movement and progression feature.

The minimum complete path is mode selection → run and jump → steal pizza → student chase → deliver pizza → saved reward. The finished rebuild also includes fries and bagel rounds, capture/retry, tree escape, circling and descending trunks, riding moving people and perching on their heads, shake-off, tree-leap gliding, camera transitions, and persistent snack growth.

### Controls and feedback

Use the existing keyboard/gamepad input abstraction: W/S or the left stick scurry or climb; A/D turn or circle a trunk; Shift or right-stick click sprints; Space/A jumps; drag/right stick orbits. Forward movement toward a nearby valid tree or person attaches automatically. Space detaches with a leap. Only deliberate tree leaps deploy a glide. Backward input brakes the glide and increases descent. The HUD provides current objective, target arrow and distance, pursuer distance, completion count, and meals eaten. World rings/signs, carried food, stash trophies, student complaints, chewing, and belly growth communicate outcomes.

### Architecture and state ownership

Keep the existing mode registration, rendering engine, input bindings, terrain/collision adapters, and wildlife/pedestrian assets. Replace the squirrel runtime with small modules: a dependency-free movement model; climbing/attachment logic; a player presentation adapter; a dependency-free mission state machine; and mission world/HUD presentation. The player adapter exposes the same public functions to `controllers.js` and `main.js`. Persistent data uses the existing `squirrelHeists` and `squirrelMeals` keys. Movement, climb targets, chase timers, and camera blending remain transient.

### State transitions and success

Movement is grounded, airborne, tree-attached, person-attached, or gliding. A tree leap enters gliding; a person leap enters ordinary airborne motion; landing ends either. Missions transition `seek → chase → celebrate → seek/complete`; capture inserts `retry`; a successful tree escape inserts `escaped` before delivery. Delivery increases completed lunches and meals exactly once. Three deliveries finish the sequence. Replay resets missions but retains meals; full game reset clears both. Mode switches restart the current unbanked round. Loading restores earned progress, never an unfinished chase or attachment.

### Verification and scope boundary

Implement and test the complete movement path before presentation and missions. Use Node's built-in test runner for deterministic movement, attachment, progression, and save-boundary checks; use a real browser for rendered mode entry, HUD, skinning, head attachment, takeoff camera continuity, glide framing, and the full three-round loop. Record results honestly. Keep the existing local mission locations and simple obstacle-aware student pursuit. No multiplayer, general inventory, imported character assets, or global pedestrian pathfinding.

---

## Detailed implementation plan

### 1. Preserve the current feature contract

The previous working tree is copied outside the repository before rebuilding, including uncommitted camera/leap changes. Do not reset unrelated files, rewrite old commits, delete session files, stage `.DS_Store` or `codex/`, or change other travel modes. Existing course/game infrastructure and shared assets are integration dependencies, not new squirrel runtime code. Compare behavior against this inventory:

| Area | Required behavior |
| --- | --- |
| Entry | Toolbar/menu and key 6 select Squirrel; entry selects close chase camera; return/reset clears transient motion. |
| Ground feel | Smooth acceleration/deceleration; forward/backward travel; sprint; steering; small collision radius; curb stepping; wall stopping. |
| Jump feel | Rising-edge jump; short press gives a short hop; holding does not repeatedly jump; 120 ms input buffer; 90 ms coyote time. |
| Idle | Gait follows speed; sitting after idle; head/tail motion; jumping and gliding poses. |
| Trees | Forward-facing proximity grab; bark taper; climb/descend/circle/hold; bounded trunk height; release if tree falls or disappears; reattachment cooldown. |
| People | Ambient pedestrians and mission student are climbable when valid; follow their movement; sit on animated head; jump off; forced release after four seconds or invalidation. |
| Glide | Tree leap only; carries forward without W; steer; sprint for speed; S brakes/descends; limited sink; landing folds limbs and ends flight. |
| Camera | Original close ground framing; gradual pullback/height/look-ahead in glide; preserve world orbit across takeoff; hold compensated orbit until landing. |
| Missions | Pizza, fries, bagel; pickup, carried snack, delayed pursuing student, capture, retry, tree escape, stash delivery, celebration, completion and replay. |
| Persistence | Completed lunch count and bounded meal count survive reload; unfinished action does not; full reset clears growth. |
| Feedback | Funny titles and student quotes; progress counts; objective and directional HUD; readable distance-scaled signs; stash trophies; smooth body growth and chewing. |
| Lifecycle | Mode visibility, paused mission timers, teleport anti-cheat during chase, collision-aware placement, and resource cleanup. |

### 2. Module boundaries

- **`Web/js/squirrel/motion.js`:** named tuning constants; initial transient state; input-edge handling; substepped ground/air/glide simulation; collision and ground queries through a passed-in world adapter. No Three.js or DOM imports. Keep entity field names compatible with existing camera/controller consumers.
- **`Web/js/squirrel/climbing.js`:** choose a nearby forward-facing attachment, update climb height/angle, follow moving people, calculate perches, detach, and synchronize after pedestrians move. Use injected vector/quaternion creation only for animated head transforms. Return pose data to presentation instead of importing rendering code.
- **`Web/js/squirrel/appearance.js`:** build the player-only model, bounded meal save/load, torso morph and limb offsets, smoothing, chewing, ground/climb/glide animation. Clone player geometry/material so wildlife is unaffected. Preserve normal-map workaround and disabled frustum culling for animated player bounds.
- **`Web/js/player-squirrel.js`:** public compatibility adapter exporting `createPlayerSquirrel`, `resetSquirrel`, `updatePlayerSquirrel`, `syncSquirrelClimb`, `feedSquirrel`, and `clearSquirrelMeals`. Coordinate the above modules without embedding all their rules.
- **`Web/js/squirrel/heists.js`:** mission definitions, validated saved completion count, explicit phase transitions and timers, and outcomes/events for steal/capture/escape/delivery/next round. No DOM or Three.js dependencies; no persistence or feeding side effects inside the pure transition layer.
- **`Web/js/squirrel/mission-view.js`:** procedural foods/signs/rings and mission panel, trophy/carried-food ownership, HUD rendering, and disposal of owned resources.
- **`Web/js/squirrel-missions.js`:** world-facing orchestrator. Choose collision-free home/food positions, move the pursuing student, evaluate distances/height/teleports, dispatch state-machine events, apply saves/feeding exactly once, and refresh the view.
- **`Web/js/cameras.js`:** retain general camera engine; rebuild squirrel takeoff handling as a small tested pure calculation plus the existing glide-framing hook. Do not rewrite camera behavior for other modes.
- **`tests/squirrel/`:** tests import pure runtime modules directly, with controlled world/rig adapters. They must assert gameplay outcomes and regressions, not source-text patterns.

### 3. Movement rules and tuning

Retain metres/seconds and the prototype's values: walk/run speed 3.2 m/s, sprint 6.2, collision radius 0.14 m, normal jump velocity 4.6 m/s, gravity 16 m/s², max curb step 0.24 m, acceleration 22 and deceleration 32 m/s². Clamp simulation to 100 ms per frame and subdivide to at most 1/120 second. Ignore nonpositive/nonfinite delta time. Resolve horizontal collision each substep and remove blocked speed. Update ground support before deciding whether a jump has landed; rising jumps must leave the ground rather than being mistaken for curb stepping.

Jump presses buffer for 0.12 s. Ground contact provides 0.09 s of coyote time. Consuming either clears both timers. Holding Space must not generate another press after landing. Early release cuts upward velocity for ordinary jumps, while a tree glide retains its launch arc.

A deliberate tree leap starts at 5.4 m/s and upward velocity 3.8 m/s, steering at 2 rad/s. Normal glide sink is capped at 1.4 m/s; boost targets 7.2 m/s and 2 m/s sink; backward targets 3 m/s and 3.2 m/s sink. Glide pose blends quickly; camera framing blends more slowly. Landing sets vertical velocity to zero and clears gliding.

### 4. Attachments and takeoff

Trees must be standing, taller than 1.5 m, near the squirrel, and in front of its heading. Initial attachment occurs near the base; trunk travel is capped at `min(6 m, 0.42 × tree height)`. Match flared/tapered bark using the existing tree radius convention. Climb speed is 2.6 m/s or 3.8 while sprinting; circling is 1.8 rad/s. Downward travel at the base releases the squirrel.

People must be present, upright, unseated, and within 0.65 m. Their scale determines maximum height. The top position uses the rig's animated head transform and an upward offset, with a positional fallback. Follow both during the player update and after pedestrian updates to avoid one-frame lag. Release when the person vanishes, ragdolls, becomes seated, teleports over 5 m, or grip exceeds four seconds. Use a 0.7 s detach cooldown. Zero delta time must not divide by zero or advance grip.

The current prototype has two takeoff approaches in its history. The rebuild explicitly retains the latest uncommitted behavior: leave outward from the current side of the trunk, avoiding a teleport through its centre, and compensate camera orbit by the signed heading change. Preserve `heading + orbitYawOffset` across the leap. Keep that compensation through flight, release it on landing, and use it for action view as well as chase view. This is the acceptance rule for the current behavior; earlier view-directed-launch tests are not interchangeable with it.

### 5. Missions, persistence, and presentation

Retain the three definitions: **Grand Theft Pizza** (849, 225), **Fries Before Guys** (829, 240), and **The Everything Bagel** (869, 227). Find the stash beside the nearest standing tree within 65 m of (851, 242), resolve placement against solids, and show gold stash and cyan food markers.

Pickup requires horizontal distance under 0.75 m and vertical gap under 0.7 m. Attach food to the head bone. Give the player 1.2 s before pursuit; student speed starts at 4.4 m/s and rises by 0.15 each round. After 1.6 s, a student within 0.85 m horizontally and 1.1 m vertically catches the squirrel. Tree climbing at least 2 m high for 2.5 continuous seconds changes chase to escaped and sends the student home. The student waits outside the trunk rather than entering it. Person climbing is temporary comedy, not a tree-escape substitute.

A grounded, unattached squirrel within 1.55 m of the stash and 1.2 m vertically banks food from chase or escaped. Banking takes precedence over capture in the same update. Emit the reward once, save completion, feed the squirrel, show a trophy, and celebrate for 3.5 s. On capture, wait at least 1.5 s and for the student to return before retry. End after three deliveries and show replay. A jump in position over 40 m during a chase/escape counts as capture. Pause freezes mission transitions and timers, including completion of an expired retry.

Validate saved numbers as integers and clamp to supported ranges: completion 0–3, meals 0–99. Growth saturates at five meals but the meal counter continues to 99. Smooth the belly morph, preserve base limb offsets, and keep growth cosmetic so successful feeding does not alter collision or control feel. Replay does not shrink the squirrel. Full game reset does. Rebuilding visuals after reload must not award food again.

### 6. Implementation order and acceptance gates

1. **Design-only commit.** Confirm only this document is staged; record the commit hash before runtime changes.
2. **Movement and attachment replacement.** Write pure modules, presentation adapter, and deterministic tests. Check movement at 30/60/120 Hz, held/buffered/coyote jumps, collisions, curbs, attach/perch/follow/release, glide braking/landing, malformed input, and reset.
3. **Mission replacement.** Write explicit state machine and new world/view adapters. Test all phase paths, exact-once reward, capture-versus-bank priority, pauses, mode return, replay, save validation, and teleport capture.
4. **Camera and integration.** Retain mode/UI bindings and shared assets. Verify compensation mathematically and rendered transitions in chase/action views. Inspect all changed call sites and update only contracts requiring it.
5. **Browser acceptance.** Launch an isolated browser against the actual Web directory, observe errors, enter mode 6, complete all three heists, capture/retry, tree escape/glide/landing, person head ride, and growth persistence/reset. Save screenshots outside the repo. Record any unverified platform/input combinations.
6. **Implementation commit and report.** Stage only rebuild files, tests, and verification notes. Leave unrelated edits/session files alone. Do not push or mark the PR ready as part of this local rebuild unless asked.

## Plan log

- December 15: inventoried the prototype and backed up the current working tree outside the repository. Rebuild design written before replacement runtime work. Acceptance checks above are planned, not yet reported as passing.
- December 15, after design commit `5ff257d`: replaced player and mission runtime with the planned modules; retained existing mode plumbing and shared assets. Added 28 deterministic tests and a real-browser integration runner. Browser verification identified a takeoff look-target discontinuity; corrected it by using the compensated orbit for the look target as well as the boom. All planned automated checks passed. Full results and platform/input limitations are recorded in `SQUIRREL-VERIFICATION.md`.

## December 20 revision: keep takeoff aligned with the view

The earlier outward-launch rule preserved the orbit but could leave the squirrel facing opposite the camera. Follow-camera takeoffs now use the current camera's horizontal viewing direction as the launch heading. Rebase the orbit by the heading difference without snapping the camera; preserve that view through the glide. Clear the trunk along the launch ray so a forward leap cannot immediately hit the attachment. Overhead/non-follow views retain the outward fallback. Acceptance now requires both an unchanged camera direction and a squirrel heading aligned with the pre-jump view, including a manually orbited view.
