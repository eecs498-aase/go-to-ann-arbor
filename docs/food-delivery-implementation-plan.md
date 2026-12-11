# Food Delivery Implementation Plan

**Status:** Core implementation and code verification complete, including terrain-aligned spot rings and a shorter minimap-aware phone. All 37 automated tests pass, alongside syntax, HTML wiring, and whitespace checks. The user will perform browser playtesting; no browser execution is part of the agent's remaining scope.

## Current target

Deliveries run in timed rounds with a phone inbox. Each round starts with one offer and keeps issuing offers every 45 seconds until its time is up. There is no fixed offer cap. Players accept or decline offers, carry multiple meals, complete a minimum quota, and keep their rating at or above 2.0.

Round one requires two deliveries in four minutes. Every later round adds one required delivery and two minutes. Acceptance starts a two-minute pickup timer; pickup starts a fresh two-minute delivery timer. Rating starts at 3.0, rises 0.25 for completion, and falls 0.5 for expired accepted orders. Declines have no rating penalty.

## Implemented

1. **Phone offers:** Added `offered`, accept, decline, and cancelled states. Incoming offers have separate accept/decline controls; accepted orders have selectable routes. Addresses remain hidden until pickup. Start each round with one offer and continue issuing throughout its deadline.
2. **Rounds and quotas:** Added round number, quota, quota-based time limit, pass/fail states, next-round and retry controls. Meeting quota early does not stop offers. At the deadline, finalize unfinished commitments and evaluate rating and quota. Rating below 2.0 ends the round immediately.
3. **Rating:** Implemented confirmed 3.0/5 starting rating, +0.25 completion, −0.5 accepted-order failure, and 2.0 minimum. Carry rating across successful rounds; restore the round-start rating on retry. Preserve session delivery totals.
4. **Independent clocks and carrying:** Retained separate two-minute pickup/delivery clocks, multi-meal carrying, batch pickup at one restaurant, on-foot/range checks, and interaction with nearby accepted unselected orders. Offers cannot be picked up before acceptance.
5. **Phone HUD:** Added phone styling, rating and round timer, quota progress, offer decisions, live order clocks, selected stop, carried count, and recent outcomes. Stable controls preserve focus; phone activation keys are isolated from game input. Focus transfers to an accepted route, another offer, or End shift after decisions. Late offers show the remaining round time, and the idle phone avoids a Round 0 label. The phone has a shorter scrolling detail area and an overall height cap that reserves 12 pixels above the minimap. Resize observers handle layout changes without measuring layout on every frame.
6. **Routes and highlights:** Retained the storefront-ownership and world-coordinate highlight alignment that the user reported as good in limited testing. GPS and highlight target only accepted orders. Restore the saved waypoint when rounds finish or the shift ends. Ground rings use world-space interaction anchors and per-vertex terrain height, with depth testing enabled. Building highlighting is preserved.
7. **Performance work:** Added a cached spatial address index, a 10 Hz phone refresh with immediate event updates, changed-text-only DOM writes, no repeated idle snapshots, and small selected-target snapshots for highlights. These changes reduce delivery-related CPU work without altering city rendering quality.
8. **Lifecycle:** Update timers from active frame time while the map is open; handle deadlines chronologically; stop activity on reset; clean up phone handlers and highlight resources. Keep scores and shifts session-only.

## Completed code verification

`node --test tests/*.test.mjs`: **37 passed**.

Checks cover accept/decline gating, offers throughout the round, quota failure and next-round progression, exact rating threshold and retry restoration, deadline penalties, independent clocks, batch carrying, route preservation, immutable/private status, address index equivalence, phone focus/refresh cadence, late-offer text, quota failure/retry controls, terrain-aligned interaction rings, minimap clearance calculations, and existing highlight geometry and ownership.

Syntax checks passed for the activity, main integration, building matcher, and highlight modules. HTML checks verify that required phone fields match JavaScript, IDs are unique, and buttons are not nested. `git diff --check` passed.

Phone tests use a minimal DOM adapter; they are not a rendered-browser layout check. Geometry checks run against the repository's Three.js code without a GPU. No successful Chrome verification is claimed.

Address lookup benchmark on 38,984 records and 400 restaurant queries: full scans **119.1 ms**, indexed queries **14.8 ms**, index construction **4.9 ms**. Candidate counts matched. This is approximately **8× faster for address lookup**, not a measured overall FPS gain. See [performance notes](food-delivery-performance.md).

## User playtest checklist

1. Verify accept/decline with touch and keyboard, narrow-screen phone layout, scrolling, and timing while the map is open.
2. Play round one and later rounds at normal travel speeds. Check whether a 45-second offer interval, quota × 120-second round allowance, and the rating rules produce a fair challenge.
3. Check late acceptance: unfinished accepted commitments fail at the round deadline and deduct rating. Late offers display the remaining round time.
4. Verify pass/fail summaries, Next round, Retry round, focus handoff, and restoring the previous GPS route.
5. Confirm highlighted buildings and anchors across more restaurants and addresses. Retain the alignment already reported as good unless a concrete mismatch appears.
6. If smoother rendering needs further work, share the existing `[frame]` CPU/GPU timing, draw-call, and triangle-count logs from comparable routes and quality settings. Overall FPS improvements are not yet measured.

The agent will use code checks only, as requested. Further fixes should follow concrete playtest findings, with relevant tests and documentation updates.

## Files

- `Web/js/food-delivery.js`: offers, rounds, rating, clocks, spatial index, phone UI.
- `Web/js/food-delivery-buildings.js`: building footprints, shop ownership, matching.
- `Web/js/food-delivery-highlight.js`: world-coordinate overlays and cleanup.
- `Web/js/main.js`: controls, selected-target integration, game loop, reset, disposal.
- `Web/index.html`, `Web/css/style.css`: phone screen and controls.
- `tests/food-delivery*.test.mjs`, `tests/three-loader.mjs`: rules, data, phone adapter, geometry checks.
- `docs/food-delivery-design.md`: current rules and acceptance criteria.
- `docs/food-delivery-performance.md`: measured optimization results and profiling follow-up.

No new city dataset or online dependency is required. The user's latest instruction to keep offering until the round deadline supersedes the earlier proposed fixed per-round offer count.
