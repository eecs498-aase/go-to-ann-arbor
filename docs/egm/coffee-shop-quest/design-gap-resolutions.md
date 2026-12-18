# Design-gap resolution after round 3

Date: 2026-12-17. The user explicitly requested resolution of the design gaps after questioning repeated rounds with pending issues. This is an authorized design revision, not round 4, feature implementation, or a new reviewer verdict.

The earlier round reports/dispositions remain historical records of the versions reviewed. This entry and the current design supersede their lists of unanswered design choices. Actual gameplay measurements remain implementation acceptance work; they have not been relabelled as passing results.

## Closed design questions

| Question from round 3 | Concrete resolution |
| --- | --- |
| C1: preview wallet lifetime | User decision retained: optional Lamp preview shares a persistent project wallet across plays/reloads/instances. An incompatible optional adapter is unavailable; it does not block the browser release. |
| C2: minimum supported host | User decision retained: ordinary browser required, Lamp preview optional. Required release test baseline is recorded desktop Chromium/WebGL 2, full and streaming tiers. Availability follows adapter/API/readiness/save results; measurements are release evidence rather than a runtime browser-version allowlist. |
| C3: elapsed source/tolerance | Chosen: performance time with a retained high-water offset from epoch time. Forward wall jumps/sleep consume time. A backward wall/performance discrepancy over 2,000 ms, nonfinite source, performance decrease, or changed performance.timeOrigin fails the unfinished attempt. A smaller backward correction cannot return time. Source, formula, tolerance, host inputs, retention and tests are explicit in shop-hours/main. |
| C4: storage contract | The ordinary browser uses the checked-in same-key raw localStorage/read and synchronous save mapping under standard Web Storage semantics. Invalid/read/write states, same-page loss, first absence, stale-page comparison, rejected purchase replay and failure reconciliation are specified. Optional wrappers must meet that adapter contract. Runtime fault tests verify implementation rather than choose its semantics. |
| C5: complete catalog/groups | Parsed actual checked-in data: 761 rows/classes, 78 relevant global sources, and deterministic in-radius groups of 38 cafes/23 bars. The exact ordered 78-entry manifest and 61 group memberships are now recorded in the verification artifact. TeaHaus 274/275 is one group; Curious Coffee 32/467 and Sweetwaters 182/295/424 remain separate. No current overrides are left undecided. |
| C6: spawn position/heading | Chosen algorithm: nearest S State St segment, 0.5 m candidate grid within 20 m, fixed distance/z/x order, anchor-side roadside sidewalk band, exterior ground and body clearance, northbound heading, explicit failure. Actual chosen coordinates/y/view are outputs to inspect during implementation; the design no longer requires guessing a fixed point before the placement code exists. |
| C7: support/collision feasibility | Removed the unnecessary continuous walking-cylinder/support-topology requirement. Purchases are local reach actions: entrance-level exterior ground, current grounded feet/floor within 0.30 m, clear 0.48 m/1.9 m endpoint bodies, and an unobstructed 0.90 m-high reach segment with 0.05 m margin. Existing point-height and polygon/AABB/OBB primitives support this contract; pure reach tests live in drink-quests and fresh data comes from scoped controller/terrain/main. No missing continuous provider API or owner-file audit blocks the architecture. |
| C8: evidence location | Retained `docs/audits/coffee-shop-quest.md`, now a source-inventory and implementation-verification artifact with explicit consumers. It is outside conversation/reviewer history and available to fresh reviewers. |

## Other critic gaps and consistency fixes

- B1–2: Preserve the honest local-deletion and single-open-page limits. Every normal write checks the expected stored record; this does not claim atomic multi-tab coordination.
- B3–5: Geometry decisions are now implementable local predicates, not a list of unprovided topology APIs. Fresh local scans avoid stale `_colliderCells` and cached clearance witnesses. Main binding generation, shop-types `beginShopBays` frontage generation, and captured terrain layer/generation guard asynchronous work; no global provider revision platform is required.
- B4: `_personStanding` remains candidate data only. The query uses the entrance-level reference height and recomputes relevant floor/roof heights without calling mutating roof/movement operations.
- B6: Retained pre-unlock substates remain explicit. Added initial-placement-done/chosen-spawn retention alongside the one-final-placement flag. Prepare the anchor area before searching/placing; hot rebind cannot place repeatedly or redraw selected targets.
- B7: Freeze actual quest-owned parameters, including the local standing/reach tolerances. Environment occupancy and opening data remain live inputs.
- B8: CPU eligibility and the selected visual arithmetic tolerance remain specified; actual renderer checks are acceptance work.
- B9: Runtime validation compares the exact approved relevant-source manifest before grouping/fallback. The recorded pair SHA-256 identifies source inputs; it is not a new browser crypto/fetch dependency.
- B10–11: Durable record shapes, historical IDs, terminal reason enumeration and failure precedence remain explicit; their tests belong to implementation.
- B12: Active objectives retain representative/opening identity and the 0.01 m continuity limit. To choose an initial exterior standing point, try same-frontage offsets 0.6/0.8/1.0/1.2/1.4 m in order. Both actual-door and standing-point range remain at most 2.5 m. This explicit technical refinement avoids treating an arbitrary exact offset as a reason to rebuild world geometry or drop a venue.
- B13–14: Source fixtures and algorithm ownership are fixed, and measured results have a named acceptance artifact. The modification list is **21 files**, adding only the explicitly enumerated `tests/quest-module-loader.mjs`. Its Node VM loader exercises real production ES modules without changing repository package format or using the rejected default-type command option.

## Phase correction

The prior process incorrectly demanded completed catalog/spawn/host gameplay audits before final design review, including results from modules not yet implemented. That requirement is superseded. Final design review asks whether behavior, algorithms, source inputs, owners, limits, and acceptance criteria are specified. Implementation/release asks whether the code and running game pass those criteria.

The source inventory and geometry API inspection were completed in this pass. Rendered door bindings, actual chosen spawn, device-sleep behavior, host persistence faults and integration checks remain **pending implementation**, with explicit expected results. They are neither unresolved product decisions nor fabricated evidence of success.

No agreed player-facing objective/economy/guidance rule changed: three cafe/tea or bar visits, four minutes after playable unlock, daytime/nighttime availability, open-through-window selection, State Street start, 2 km pool, $15 check, $5 per drink, $50 reward, persistent spending, single player, and no hint button remain intact.

## Handoff

Design gaps: **resolved for final independent review**. Final fresh review: **pending**. Human review gate: **pending**, unchanged. No round 4 or feature implementation was launched by this gap-resolution task.

`design-before-gap-resolution.md` preserves the pre-edit document, and `design-gap-resolution-changes.md` preserves exact before/after replacements. The final independent review should read the current design, its now-complete source inventory, and referenced source APIs rather than repeat requests for unimplemented gameplay results.

Verification completed: all 66 recorded text replacements replay exactly from the preserved document; the scope contains 21 unique paths; the 78-entry source manifest matches the parsed inventory and yields 38 cafe/23 bar groups. Markdown fences/whitespace and `git diff --check` pass. The Node VM-loader option and module syntax-check command were exercised successfully. No feature tests, rendered-game checks, new Goldfish round, or human sign-off are claimed. Current design SHA-256: `0897bece06403f26b4cb2c41330de5dd8c04eb2cd32870b5349fec86f08a47d4`.
