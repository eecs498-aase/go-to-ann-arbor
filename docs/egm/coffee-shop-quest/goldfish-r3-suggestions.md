# Round 3 report-based suggestions

The following is the full response from the existing C session after all three independent reports were saved. This follow-up could read the three round-3 reports and received the user's new host-policy decisions. It was a suggestion synthesis, not independent validation of amendments. Rulings are in `goldfish-r3-dispositions.md`.

1. **Resolve host policy and retain the qualification gate** — B14; C1–4.

   Replace the undecided host-policy paragraphs with:

   > Ordinary browser support is required for release. Lamp preview support is optional. A supported Lamp preview uses one persistent wallet per project, shared by its plays, reloads, and instances. Separate projects require separate host storage contexts; retain the checked-in save key.
   >
   > Supported environments are the explicitly qualified host/device/tier combinations recorded in the audit ledger. Browser qualification is a release blocker. Unqualified optional hosts show a quest-unavailable explanation. These policy decisions do not establish storage semantics, suspension behavior, or a clock-discontinuity tolerance; actual measurements remain outstanding.

2. **Narrow the deletion guarantee and define single-page storage support** — B1–2.

   Add under durable progress:

   > Within a page that has acknowledged a profile, unexpected deletion remains a blocking fault. On a new page, an absent profile key is indistinguishable from first use; it initializes $1,000. Consequently, deleting storage and then reloading can reset the wallet. Preventing that reset across visits is outside this version.
   >
   > Financial guarantees apply to one open game page per storage context. Before every whole-record write, reread and validate storage and require equality with the last acknowledged record, or the specifically permitted pending-terminal replacement. Unexpected changes block money actions; storage events also trigger this check.
   >
   > This comparison is not an atomic compare-and-swap. Simultaneous pages can still race between comparison and write. Concurrent play is unsupported and can lose updates; this version provides no lock, lease, or cross-tab reconciliation.

   **Changed guarantee:** cold deletion cannot be detected, and overlapping pages do not receive unconditional no-rollback guarantees. Add cold-deletion and stale-page-write tests; explicitly document that their passing does not prove concurrent-write safety.

3. **Correct support ownership and preserve the geometry blocker** — B3–4; C7.

   Replace the `_personStanding` claim with:

   > `_personStanding` contains candidate roof colliders, not the authoritative surface carrying the player. The read-only adapter must reproduce the current person-floor selection from ground, roof candidates, and applicable support providers without invoking movement or mutating callbacks. It must establish the winning support and its provenance. Equal-height candidates require proven physical equivalence; ambiguous overlapping supports refuse purchase.
   >
   > Point-height callbacks and discrete collision contacts alone cannot certify continuous support or swept-cylinder clearance. Before implementation scope is finalized, audit every applicable provider for support boundaries or supporting geometry, stable ownership, height semantics, collision shape, readiness, and mutation/replacement signals. Record which existing APIs supply that evidence and which do not. Missing evidence remains a blocker; do not invent provider metadata or replace continuous checks with samples. Any necessary provider/terrain-owner changes require a scope amendment naming the actual files and contracts.

   This corrects the architecture claim without pretending the provider audit has already supplied an implementation.

4. **Specify revision domains and cache limits** — B5.

   Add under the production geometry adapter:

   > Main owns the binding generation and adapter revision vector. Separate domains cover catalog/frontage identity, permanent collision/support geometry, terrain-layer readiness/generation, and live obstacle state. Every consumed provider must expose an established invalidation signal or be revalidated without a cached witness. Provider replacement invalidates its prior evidence.
   >
   > Frontage rebuilding, collider addition/removal or shape changes, support/roof changes, and terrain-layer replacement invalidate the corresponding structural evidence. Dynamic occupancy is queried freshly for placement and purchase. Revisions do not replace those queries.
   >
   > The audit must identify actual mutation hooks and their owners. A certificate cannot rely on an unobserved mutation source. If the required hooks cannot be provided within scope, amend the scope before implementing certification.

5. **Make locked activation a retained lifecycle** — B6.

   Add under quest-system:

   > Retained session substates are `preparing_location`, `targets_chosen`, `activation_committed`, `certifying`, and `playing`, followed by terminal state. These are page-session details; the durable profile remains preparing or active as specified.
   >
   > Once drawn, targets remain retained through every subsequent preparation substate and never redraw during reattachment. After `activation_committed`, controls and purchases remain locked until certification succeeds. Reattachment replaces readiness/presentation work and certificates, retains the same targets and original preparation expiry, and repeats required validation. It does not perform another activation draw or restart a deadline.
   >
   > `playing` retains its original deadline. Retain whether the one permitted final placement has been used; hot edits do not grant additional replacement placements. New-page recovery fails every unfinished durable attempt, including activation awaiting unlock.

   Add actual hot-edit checks at each substate boundary.

6. **Freeze gameplay constants and entrance continuity** — B7, B12.

   Extend the snapshot paragraph:

   > Capture all quest-owned gameplay constants: the existing rule list plus eligibility anchor/radius, search-grid origin/cell size, marker and purchase radii, entrance offset, interaction tolerances, person-cylinder dimensions, and stationary-step allowance. Definition edits affect subsequent attempts only. Current geometry, occupancy, readiness, and opening schedules remain live environment inputs and are revalidated.

   Add the minimal entrance policy:

   > Each selected target freezes its representative source/owned-bay identity, opening identity, resolved doorway/standing point, search cell, and broad label for that attempt. Rebuilding may rebind the same entrance to current objects and revisions; it cannot select another grouped member or materially relocate the objective. Permit at most 0.01 m numerical position drift. A changed representative, opening identity, or larger doorway/standing-point movement ends the attempt with `destination_unavailable`, without rerolling or additional spending. Subsequent attempts may use the rebuilt catalog.

   This deliberately tightens active-objective continuity instead of introducing relocation behavior.

7. **Separate authoritative opening rules from rendering precision** — B8.

   Replace exact CPU/render equality claims with:

   > JavaScript schedule and threshold calculations define gameplay eligibility. Existing shader arithmetic may differ around opening transitions. For advancing Now, permit at most 250 ms of visual transition disagreement; fixed presets must agree at their actual preset hours. Qualification must verify this bound across all business numbers and applicable schedules on supported render hosts. The bound is an acceptance criterion, not an observed result.
   >
   > If existing shader arithmetic exceeds that bound, amend the rendering contract or file scope before release. Do not claim bit-identical CPU/GPU opening calculations.

8. **Validate source completeness before catalog construction** — B9; C5.

   Add under drink-quests/main:

   > Validate the loaded geography/classification pair before grouping: complete sign rows, finite coordinates, classification-array lengths matching sign count, valid indices, required category names, and compatibility with the approved source manifest. Do not accept upstream unknown/retail fallback as proof that the intended cafe/bar pool is complete.
   >
   > Approved executable fixtures contain expected source coverage, dataset compatibility identifiers, grouping/alias overrides, physical counts, and entrance identities. Missing inputs report loading; invalid or incompatible inputs disable the affected quest catalog with an inspection explanation. Data changes require an explicit fixture/audit update rather than silently reducing the pool.

9. **Make saved shapes and terminal precedence explicit** — B10–11.

   Add this schema contract:

   > Preparing records have zero targets and purchases. Active records have three distinct targets and zero to two purchased IDs. Succeeded records have three targets, all three purchased, and success reason. Failed records have either zero targets and purchases, or three targets with zero to two purchases; durable activation before unlock belongs to the latter shape. Terminal reasons must belong to the version-one reason enumeration.
   >
   > Historical destination IDs are validated as well-formed archival IDs, not required to exist in the current catalog. Current attempts additionally require current destination resolution.

   Add deterministic terminal selection:

   > An acknowledged success or previously selected terminal transition never changes reason. When one check observes several failures, choose in order: `clock_changed`, preparation timeout, active timeout, leaving, abandonment, destination unavailable, then other preparation failure. Preserve that exact failure replacement through retry and rebinding. Later events perform idempotent cleanup and cannot replace it.

10. **Name the evidence artifact and keep executable authority in scoped files** — B13–14; C3–8.

   Add:

   > The authoritative process artifact is `docs/egm/coffee-shop-quest/implementation-audit.md`. Record host policy and qualification matrices, measurement methods/results, complete catalog/source coverage, grouping decisions, entrance/support evidence, bounded spawn coordinates/heading, defect ownership, scope amendments, and integration outcomes there. Entries distinguish outstanding, observed, approved, and failed results.
   >
   > The ledger is not loaded by the game. Approved catalog/grouping/entrance fixtures belong in `Web/js/drink-quests.js`, with independent coverage assertions in `tests/drink-quests.test.mjs`. Approved host qualification parameters and availability gates belong in `Web/js/main.js`; pure clock calculations belong in `Web/js/shop-hours.js`, exercised by `tests/quest-system.test.mjs`. Persistence reconciliation contracts are exercised in `tests/quest-profile.test.mjs`. These remain within the proposed code/test scope.
   >
   > The twenty-file list is provisional until the pre-implementation audit establishes feasibility. Actual catalog counts, entrance/spawn evidence, elapsed-source/tolerance measurements, storage qualification, and missing-provider contracts remain outstanding. Required browser support means release cannot complete with every browser environment marked unavailable.
