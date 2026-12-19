# Increment 1 · Police jet dispatch

**Source of truth** — [Police jet pursuit design](../../DESIGN.md#incremental-implementation-and-verification), increment 1. Its [functional requirements](../../DESIGN.md#functional-requirements) define eligibility and jet counts. Its [testing coverage](../../DESIGN.md#testing-coverage) defines the boundary and transition cases below.

## Goal and scope

By the end of each traffic update, the game knows which police jet slots are active for the primary player. An eligible helicopter has one active slot at four stars, two at five, and zero otherwise. This increment delivers observable dispatch state. Increment 2 attaches meshes and steering to those slots. Increment 3 adds collision detection and respawn.

## Implementation tasks

| Task | Change | Verification |
| --- | --- | --- |
| 1. Determine flight eligibility | In [controllers.js](../../Web/js/controllers.js), read the primary player's active mode and craft after movement. Require helicopter mode, a craft other than a plane, and a position more than 0.8 m above the landing floor. Use the flight step's floor or query `helicopterFloor(h, h.position.y, false)`. Hovering counts regardless of speed. | T1, T2 |
| 2. Reconcile two stable slots | In the planned `Web/js/police-jets.js`, create two reusable slots, initially inactive. Activate slot 0 for an eligible player at four or five stars and slot 1 at five. Change a slot only when its desired state changes. Retiring slot 1 keeps slot 0 active. | T3 |
| 3. Wire the existing frame | In [main.js](../../Web/js/main.js), pass primary-player eligibility to the existing traffic update. In [traffic.js](../../Web/js/traffic.js), reconcile immediately after `pursuitTick(dt)` returns, using the current `wanted.stars`. This picks up a citation or escalation in the same frame. The ground-traffic sensor's `player.active` flag excludes helicopters. | T2, T4, T5 |
| 4. Clear dispatch state on reset | Have `resetPolice()` retire both slots. A later eligible frame can reuse them. Preserve the existing cruiser, police helicopter, and citation updates. | T4, T5 |

## Required tests

Use deterministic inputs for the eligibility and slot tests. For integration checks, step the real update path and inspect active slot IDs after the frame. Jets first become visible in increment 2.

| ID | Setup and action | Expected result |
| --- | --- | --- |
| T1 · Clearance | For terrain, water, and a rooftop, place a piloted helicopter 0.79, 0.80, then 0.81 m above its computed landing floor. Repeat at zero horizontal speed. | Eligibility is false, false, true for each surface and speed case. |
| T2 · Pilot and craft | At five stars, take off, land, take off again, then bail out while the empty helicopter is still airborne. Repeat the airborne check in the flyable police helicopter and in a plane. | Slot counts after each action are 2, 0, 2, 0. The piloted police helicopter qualifies. The plane produces zero slots despite sharing helicopter mode. |
| T3 · Stable identity | While eligible, supply stars 3 → 4 → 5 → 5 → 4 → 3. Record slot IDs and activation transitions at each step. | Active IDs are `[]`, `[0]`, `[0, 1]`, `[0, 1]`, `[0]`, `[]`. Holding five causes no activation. The downgrade retires only slot 1. |
| T4 · Frame order and reset | Begin a frame with active slots, then let `pursuitTick` clear the stars by citation. Separately, trigger a four-to-five escalation during that tick, then call `resetPolice()` twice. | The citation frame ends with zero slots. The escalation frame ends with two. Each reset leaves zero, and a fresh pursuit can activate the same slots. |
| T5 · Split-screen and regression | With the primary player at four stars, fly only the second player's helicopter, then swap which player flies. Exercise an existing ground chase and a police helicopter citation. | Slot counts follow the primary player (0, then 1). Existing dispatch and citation behavior still work. |

## Completion evidence

Record the test command or reproduction steps and the result for T1–T5 in the implementation summary. Include the observed slot-ID sequence for T3 and the end-of-frame counts for T4. Increment 1 is complete when all five cases pass through their specified paths and the changed modules pass the repository's [JavaScript syntax check](../../Assets/Tools/check-js.sh).
