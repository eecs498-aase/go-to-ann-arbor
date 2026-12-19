# Round 3 applied text changes

Date: 2026-12-17. Exact old/new replacements applied after the three independent reports and report-based suggestions. No post-amendment independent validation is claimed.

## Edit 1

Before:

> Only a genuinely absent profile initializes to $1,000.

After:

> Only a genuinely absent profile initializes to $1,000.
>
> Within a page that has acknowledged a profile, unexpected deletion is a blocking fault. On a new page an absent key cannot distinguish first use from deletion of a previous wallet; it initializes $1,000. Deleting browser storage and then reloading can therefore reset the wallet. Preventing that reset across visits is outside this local-only version. This limitation does not introduce a gameplay refill or refund.

## Edit 2

Before:

> A failed retry keeps money actions disabled and never resets the balance.

After:

> A failed retry keeps money actions disabled and never resets the balance.
>
> Financial guarantees apply to one open game page per storage context. Before every whole-record write, including initialization, recovery, Start, purchase, terminal failure, and Retry saving, reread/validate storage and require the expected last acknowledged record (or the specifically permitted pending failure replacement). Initial creation requires it still absent. A changed record blocks money actions; storage events also trigger validation. Perform this comparison before the final purchase admission sample, preserving the immediate sample-to-write boundary. This is not atomic compare-and-swap: simultaneous pages can still race and lose updates. Concurrent play remains unsupported; no lock, lease, or cross-tab reconciliation is added, and tests of stale-page refusal do not establish concurrent-write safety.

## Edit 3

Before:

> wallet corruption or unexpected deletion never grants fresh money

After:

> wallet corruption and deletion detected after same-page acknowledgement never grant fresh money; verify separately that cold reload after deletion initializes an absent key as documented

## Edit 4

Before:

> and a missing previously committed profile never initialize fresh money.

After:

> and a missing profile previously acknowledged by the same page never initialize fresh money. A new page after key deletion initializes $1,000 because absence is indistinguishable from first use.

## Edit 5

Before:

> Capture duration, objective count, minimum funds, prices/reward, category, availability period, and restriction policy in an immutable per-attempt rules snapshot at accepted Start.

After:

> Capture every quest-owned gameplay parameter in an immutable per-attempt snapshot at accepted Start: duration and preparation limit, objective count, minimum funds, prices/reward, category, availability period, restriction policy, start/eligibility anchor and radius, spawn bound/readiness tolerance, search-grid origin/cell size, marker and purchase radii, entrance offset, vertical/position tolerances, person-cylinder dimensions, and stationary-step allowance.

## Edit 6

Before:

> New-page recovery always fails unfinished records and does not need to resume their rules.

After:

> New-page recovery always fails unfinished records and does not need to resume their rules.
>
> Current world geometry, temporary occupancy, readiness, and opening schedules remain live environment inputs and are revalidated. Each selected objective freezes its representative source/owned-bay identity, opening identity, doorway/standing point, search cell, and broad label for that attempt. Rebuilding can rebind that same entrance to new objects/revisions, with at most 0.01 m positional drift. A changed representative/opening identity or larger doorway/standing-point movement ends the run with destination_unavailable, without rerolling or further spending. Subsequent attempts can use the rebuilt catalog. Presentation reuses the frozen objective metadata; revalidation checks current geometry instead of silently moving guidance.

## Edit 7

Before:

> Reattachment explicitly replaces readiness work for a still-preparing run, retaining its original preparation limit; it does not restart preparation or its timeout.

After:

> Reattachment replaces stale readiness/presentation/certification work in every pre-unlock substate described under quest-system, retaining selected targets, the original preparation limit, and whether the one permitted final placement has been used; it does not restart preparation, redraw targets, or grant another placement.

## Edit 8

Before:

> An in-place Lamp development edit retains the same manager, quest ID, targets, deadline, and purchases

After:

> An in-place Lamp development edit retains the same session data, quest ID, targets, deadline, and purchases

## Edit 9

Before:

> The design and EGM ledgers remain process artifacts maintained by their workflows.

After:

> The design and EGM ledgers remain process artifacts maintained by their workflows.
>
> The authoritative audit process artifact is `docs/audits/coffee-shop-quest.md`, separate from design discussion and reviewer reports. It records source coverage/grouping, physical counts, entrance/support/spawn evidence, host/device/tier qualification, methods and observed results, defects/correction owners, and scope amendments. Entries distinguish outstanding, observed, approved, and failed evidence. The game never loads this Markdown. Approved executable catalog/grouping/entrance/source-compatibility fixtures belong in scoped drink-quests.js with independent assertions in drink-quests.test.mjs; host qualification parameters and availability gates belong in main.js, pure clock calculations in shop-hours.js with quest-system tests, and persistence contracts in quest-profile tests. The audit identifies the code/fixture revision consuming each approved result; required results are also summarized in this design before readiness. A placeholder audit entry is not approval or evidence.

## Edit 10

Before:

> The proposed implementation scope is the twenty files below:

After:

> The provisional implementation scope is the twenty files below, subject to the pre-implementation feasibility audit:

## Edit 11

Before:

> Do not store a reserved quest budget, entry charge, caffeine, or drunkenness.

After:

> Do not store a reserved quest budget, entry charge, caffeine, or drunkenness.
>
> Version-one attempt shapes are explicit: preparing has zero targets/purchases and null terminal reason; active has three distinct targets, zero to two purchased IDs, and null reason; succeeded has three targets, all three purchased, and success reason; failed has either zero targets/purchases or three targets with zero to two purchases. Durable activation before unlock uses the three-target shape even though control never unlocked. The reason enumeration is success, timeout, abandoned, left, preparation_timeout, unsafe_spawn, preparation_failed, destination_unavailable, and clock_changed; only succeeded uses success. Historical destination IDs must be well-formed archival IDs, not necessarily present in the current catalog. Cold recovery can fail an unfinished saved attempt without resolving removed targets; current playable attempts additionally require current resolution. Invalid money/schema remains a blocking error independently of geography changes.

## Edit 12

Before:

> Persisted activation awaiting unlock is not purchasable.

After:

> Persisted activation awaiting unlock is not purchasable.
>
> Retained session substates are preparing_location, targets_chosen, activation_committed, certifying, playing, and terminal. They do not add durable profile phases. Before selection, reattachment can replace location readiness. Once selected, retain the same targets through all remaining substates: targets_chosen revalidates and completes the not-yet-committed activation; activation_committed/certifying retain durable active state with control/purchases locked and rebuild validation/certificates without another draw. All retain the original preparation expiry and final-placement-used flag. Only successful final certification enters playing and creates its deadline once. Reattachment in playing preserves that deadline. New-page recovery fails every unfinished durable attempt, including active awaiting unlock.

## Edit 13

Before:

> Run terminal control cleanup even if persistence or a presentation subscriber fails; preserve pending reconciliation independently of presentation teardown.

After:

> Run terminal control cleanup even if persistence or a presentation subscriber fails; preserve pending reconciliation independently of presentation teardown.
>
> An acknowledged success or already selected terminal transition never changes reason. When one check observes several failures, choose in order: clock_changed, preparation_timeout, timeout, left, abandoned, destination_unavailable, unsafe_spawn, preparation_failed. Latch that exact failure replacement for retries/rebinding; later events only repeat idempotent cleanup. A purchase admitted before expiry that commits success wins under the existing synchronous transaction rule; no terminal event interleaves its write.

## Edit 14

Before:

> Build complete cafe/bar source groups from the loaded geography/sign list and shop-type data passed by main before applying the radius.

After:

> Build complete cafe/bar source groups from the loaded geography/sign list and shop-type data passed by main before applying the radius.
>
> Before grouping, validate the raw geography/classification pair: complete packed sign rows, finite source coordinates, classification-array length equal to sign count, valid name/type indices, required cafe/bar category names, and compatibility with an approved ordered-source manifest. Main/shop-types expose the raw inputs/validation result rather than relying on setShopTypes unknown/retail fallback. Approved fixtures in this scoped module specify dataset compatibility identifiers and expected ordered source coverage, grouping overrides, physical counts, and entrance identities. Missing inputs mean loading; invalid or mismatched inputs disable the affected catalog with an inspection explanation. A source revision requires an explicit audit/fixture update. Static 39/23 assertions alone do not establish runtime completeness.

## Edit 15

Before:

> Rebuilding frontages must preserve the destination ID and refresh its resolved opening metadata; an unresolvable active destination ends the attempt without rerolling.

After:

> Rebuilding frontages preserves destination IDs and refreshes the catalog for future attempts. Active objectives follow the frozen representative/opening/position continuity rule above; an unresolvable or materially changed active destination ends the attempt without rerolling.

## Edit 16

Before:

> Refresh current frontages after rebuilding;

After:

> Rebind unchanged frozen active entrances after rebuilding and enforce the specified continuity limit;

## Edit 17

Before:

> Resolve the support actually carrying the grounded player, including the controller's _personStanding state, and require a compatible supported exterior walking connection to the entrance.

After:

> Resolve the support actually carrying the grounded player and require a compatible supported exterior walking connection to the entrance. The controller's _personStanding set contains candidate roof colliders, not an authoritative winning support. Recompute the current person-floor selection from ground, freshly verified roof candidates, and applicable support providers using read-only equivalents of current walking precedence. Record the winning height and provider provenance; stale candidates cannot establish support. Equal-height candidates need proven physical equivalence, otherwise ambiguous overlaps refuse purchase.

## Edit 18

Before:

> Finite point samples cannot certify clearance between samples; use support boundaries and conservative continuous collision tests.

After:

> Finite point samples cannot certify clearance between samples; use support boundaries and conservative continuous collision tests.
>
> The referenced point-height callbacks and discrete contacts do not yet provide that continuous geometry contract. The audit must identify, for every applicable provider, its actual support boundaries/supporting geometry, stable ownership, height semantics, collision shape, readiness, and mutation/replacement signals, and cite the supplying API or missing owner change. Do not manufacture metadata or infer continuous support from point samples. Missing provider evidence remains an architecture/readiness blocker. Amend scope with the actual owner files and contracts if terrain/provider exports outside the twenty paths are required.

## Edit 19

Before:

> Compare production queries against actual person collision sources, including slopes and steps.

After:

> Compare production queries against actual person collision sources, including slopes and steps.
>
> Main owns an adapter revision vector alongside binding generation, with distinct catalog/frontage, permanent collision/support, terrain-layer generation/readiness, and live-obstacle domains. Consumed providers must have established invalidation signals or be freshly revalidated without a cached witness; replacement invalidates old evidence. Frontage rebuilds, collider add/remove/shape changes, support/roof changes, and layer replacement invalidate their structural domains. Dynamic occupancy is queried freshly for placement and purchase; a revision never substitutes for that query. The audit must name actual mutation hooks/owners, including collider-index invalidation, before certificates may rely on them. Unobserved mutation sources cannot be certified; unavailable hooks require a scope amendment. These are required new contracts, not claims about existing exports.

## Edit 20

Before:

> so quest availability and the rendered businesses agree.

After:

> so quest availability and rendered businesses share the schedule, with the bounded visual precision difference specified below.

## Edit 21

Before:

> confirm the representative door's visible state agrees with CPU checks.

After:

> qualify the representative door's visible state against CPU checks under the precision bound below.

## Edit 22

Before:

> so visible state and CPU checks agree.

After:

> so they use the same sampled business hour, subject to the visual precision bound below.

## Edit 23

Before:

> The first version's hours are simulated game schedules, not individually scraped real-world opening hours.

After:

> The first version's hours are simulated game schedules, not individually scraped real-world opening hours.
>
> JavaScript schedule/threshold calculations authoritatively determine gameplay eligibility. Existing shader float arithmetic need not be bit-identical. Under advancing Now, the permitted arithmetic-only difference between CPU and visual opening transitions is at most 250 ms of world time; fixed presets must agree at their actual preset hours. Frame stalls, hidden-tab rendering, and loading delays are separate from arithmetic precision. Qualification must check the bound across all named-business numbers and applicable schedules on supported render hosts. This is an acceptance criterion, not an observed GPU result. Exceeding it requires a rendering-contract or file-scope amendment; do not claim exact CPU/GPU equality.

## Edit 24

Before:

> **Outstanding evidence and decisions:** No physical catalog counts/grouping overrides, authoritative entrance ledger, bounded spawn coordinates/heading/support proof, qualified elapsed source/tolerance, or browser/Lamp storage qualification results have been established. Raw 39/23 sign counts and the address triple remain source facts only. Implementation owns collection of observed results and correction ownership; the product owner must resolve the host-policy choices below before readiness can be declared.

After:

> **Outstanding evidence:** No physical catalog counts/grouping overrides, authoritative entrance ledger, bounded spawn coordinates/heading/support proof, qualified elapsed source/tolerance, or browser/Lamp storage qualification results have been established. Raw 39/23 sign counts and the address triple remain source facts only. Implementation owns collection of actual results, missing provider contracts, and correction ownership in the named audit artifact. The product host-policy decisions below are resolved; they do not qualify a host.

## Edit 25

Before:

> Browser visits, reloads, and tabs within the same game storage context share the wallet; concurrent-tab reconciliation remains unsupported. Different projects/installations require separate host storage contexts; do not change the checked-in key to manufacture isolation. Lamp preview policy remains undecided: whether each new preview play gets an isolated wallet or shares a project-persistent wallet, and which reloads/instances share that context. The minimum release host set also remains undecided: qualified browser alone or both browser and Lamp preview. Each supported host must qualify both full and streaming tiers where offered. Until those choices and host measurements are recorded, do not claim either interpretation is satisfied. Unsupported hosts must show a quest-unavailable reason.

After:

> **Confirmed host policy (2026-12-17):** ordinary browser support is required for release; Lamp preview is optional. A supported Lamp preview has one persistent wallet per project, shared by its plays, reloads, and instances. Browser visits/reloads/tabs in the same storage context also address one wallet, subject to the one-open-page limitation above. Different projects/installations require separate host storage contexts; retain the checked-in save key. A preview host that only offers per-play storage remains unsupported until a scope amendment supplies the required project context.
>
> The minimum qualification baseline is one recorded desktop Chromium/WebGL 2 environment on both full and streaming tiers; record exact browser/OS/device/render-backend versions and input coverage in the audit, without claiming untested versions. Other browsers, mobile devices, and Lamp preview are supported for quests only when their host/device/tier combinations are explicitly qualified there. Every claimed combination must establish storage semantics, source/schedule/geometry coverage, suspension behavior, and a measured clock-discontinuity tolerance. Required browser qualification is a release blocker: release cannot satisfy this policy with every browser marked unavailable. Unqualified optional hosts show a quest-unavailable explanation. These policies are not qualification results.

## Edit 26

Before:

> Verify the chosen source's suspension behavior in browser and Lamp preview;

After:

> Verify the chosen source's suspension behavior in the required browser baseline and any supported optional Lamp preview;

## Edit 27

Before:

> Verify backend/key agreement and false/throw-no-mutation semantics in both ordinary browser and Lamp preview sessions.

After:

> Verify backend/key agreement and false/throw-no-mutation semantics in the required ordinary browser baseline and any claimed optional Lamp preview sessions, including project persistence across preview plays/reloads/instances.

## Edit 28

Before:

> construct pending failure from committed progress only.

After:

> construct pending failure from committed progress only.
>
> Test cold reload after deleted storage versus same-page missing-key refusal, pre-write mismatch refusal for Start/purchase/recovery, storage-event invalidation, and archival target IDs after geography removal. Cover all permitted phase/target/purchase/reason shapes, especially failed preparation before and after activation persistence. Document that the comparison/write race across concurrent pages remains unsupported, not proven safe by these tests.

## Edit 29

Before:

> with no duplicate pointerdown request.

After:

> with no duplicate pointerdown request.
>
> Exercise hot edits at every retained substate boundary, including after activation persistence and during certification; retain chosen targets, frozen constants, one-placement-used state, and original expiry/deadline. Test simultaneous terminal observations against fixed precedence and verify later page-hide/clock/timeout events cannot replace a pending failure. Change definition geometry/guidance constants and confirm existing attempts keep their captured values.

## Edit 30

Before:

> actual production query coverage for every person collision provider.

After:

> actual production query coverage for every person collision provider.
>
> Cover candidate roof sets whose maximum differs from ground/other support, equal-height ambiguous supports, stale roof candidates, provider replacement and each revision domain, and a still-valid rebuilt entrance that changes representative/opening identity or moves more than 0.01 m. Validate incomplete/mismatched raw geography/classification inputs before fallback/grouping. Check arithmetic transition tolerance separately from actual supported-backend visual qualification; neither float32 fixtures nor point-height samples establish production geometry/render correctness.

## Edit 31

Before:

> Preparing attempts can have no targets yet; active and terminal attempts activated for play have exactly three targets.

After:

> Durable preparing records have zero targets; durable activation and terminal records from an activated attempt have exactly three. A failed preparation before activation has zero targets.

## Edit 32

Before:

> Preparing records may have an empty target list;

After:

> Preparing records have an empty target list;

## Edit 33

Before:

> an unexpectedly missing previously committed profile,

After:

> a profile unexpectedly missing after acknowledgement by this page,

## Edit 34

Before:

> never initialize an unexpectedly missing previously committed wallet

After:

> never initialize a wallet unexpectedly missing after acknowledgement by this page

## Edit 35

Before:

> with at most 0.01 m positional drift.

After:

> with at most 0.01 m Euclidean drift in world x/y/z for each doorway and standing point.
