# Design-gap resolution text changes

This is an authorized design revision after round 3, not a new Goldfish round. Exact before/after replacements are recorded below.

## Edit 1

Before:

> The elapsed-clock adapter must never decrease and must account for device suspension in every supported host. Verify the chosen source's suspension behavior in the required browser baseline and any supported optional Lamp preview; do not assume a monotonic API supplies that guarantee. A host without a verified elapsed source remains unavailable for timed quests until the adapter is qualified or the design is amended. Retain clock-health baselines through hot edits, and fail an unfinished attempt with `clock_changed` if a source resets or timing becomes unreliable; visibility alone is not a failure. Now projection uses dated epoch instants in America/Detroit and splits the projected window at timezone-offset transitions, checking both sides of any skipped/repeated local-hour boundary. Expected timezone transitions are handled by projection. An unexpected wall-clock discontinuity inconsistent with the elapsed source ends the attempt with `clock_changed` before another purchase; the adapter must document its measurement tolerance and qualify it in host tests. Normal expiry still uses the elapsed deadline.

After:

> Use a browser elapsed adapter backed by both Date.now() and performance.now(), retaining their origins, a high-water offset, and the original performance.timeOrigin through hot edits. The pure calculation is specified under shop-hours below. It advances through background tabs and device sleep even on browsers whose performance clock pauses during sleep. A forward wall-clock adjustment consumes time, like suspension; a backward discrepancy over 2,000 ms or a performance-clock reset fails the attempt with clock_changed. Smaller backward corrections never extend its deadline. This local single-player system does not try to distinguish device sleep from a forward system-clock change. Runtime measurements verify the chosen algorithm during implementation; choosing a source/tolerance is no longer deferred. Now projection still uses dated America/Detroit instants and checks both sides of timezone transitions.

## Edit 2

Before:

> one monotonic elapsed-time deadline

After:

> one nondecreasing elapsed-time deadline

## Edit 3

Before:

> a separate monotonic elapsed clock

After:

> a separate nondecreasing elapsed adapter

## Edit 4

Before:

> A separate monotonic elapsed clock

After:

> A separate nondecreasing elapsed adapter

## Edit 5

Before:

> person-cylinder dimensions, and stationary-step allowance.

After:

> person-cylinder dimensions, 0.30 m standing tolerance, 0.90 m reach height, and 0.05 m reach margin.

## Edit 6

Before:

> Each catalog entry identifies the venue, category, broad area, opening identity, and purchase point at its rendered entrance. Resolve the actual storefront bay and door side, not only the original map point or sign center. Validate the source catalogs and entrances against the rendered city before release. Missing or inaccessible entrances are implementation defects to fix, not intended difficulty.

After:

> Each catalog entry identifies the venue, category, broad area, opening identity, and purchase point at its rendered entrance. Resolve the actual storefront bay and door side, not only the sign centre. The deterministic checked-in source rules produce 38 cafe groups and 23 bar groups, including one TeaHaus group for signs 274 and 275; no alias/group overrides are required for this source revision. Keep every group in the catalog. Binding every group to a usable rendered entrance, and checking the resulting positions in full/streaming play, are implementation acceptance work. Missing or inaccessible entrances are defects to fix before release, not unspecified design decisions or intended difficulty.

## Edit 7

Before:

> at a compatible height, with the venue currently open.

After:

> at the exterior walking level, with the venue currently open.

## Edit 8

Before:

> - **Use astronomical sunrise/sunset for quest periods.** Rejected in favor of the user-approved fixed 06:00–18:00 daytime and 18:00–06:00 nighttime in the game clock.

After:

> - **Use astronomical sunrise/sunset for quest periods.** Rejected in favor of the user-approved fixed 06:00–18:00 daytime and 18:00–06:00 nighttime in the game clock.
>
> - **Prove a continuously walkable cylinder corridor before allowing a doorstep purchase.** Rejected for this version: buying is a local reach action and does not move the player. Validate standing level and both endpoint occupancies, then test a short unobstructed reach segment. Ordinary movement still handles curbs, steps, and walking; no continuous support topology or navigation platform is introduced.
> - **Choose the elapsed source only after a host audit.** Replaced with a specified dual-clock algorithm, a 2,000 ms backward-discrepancy policy, and concrete suspension/reset tests. Browser acceptance testing checks that implementation; it does not supply a missing design decision.
> - **Require rendered gameplay test results before the design can receive final review.** Rejected as a phase error. The design specifies algorithms, owners, failure policies, source fixtures, and acceptance tests; implementation must produce the gameplay results before release.

## Edit 9

Before:

> The provisional implementation scope is the twenty files below, subject to the pre-implementation feasibility audit: five new game modules, nine existing game/page integration files, three focused test files, and three README changes. No implementation code has been written by this design session. Changes outside this list require a design amendment. The design and EGM ledgers remain process artifacts maintained by their workflows.

After:

> The implementation scope is the twenty-one files below: five new game modules, nine existing game/page integration files, three focused test files, one new test-module loader, and three README changes. The loader is an explicit scope amendment so Node can exercise production ES modules without changing the application's package format. No feature code is written by this design pass. Changes outside this list require a design amendment; design/verification ledgers are process artifacts.

## Edit 10

Before:

> The authoritative audit process artifact is `docs/audits/coffee-shop-quest.md`, separate from design discussion and reviewer reports. It records source coverage/grouping, physical counts, entrance/support/spawn evidence, host/device/tier qualification, methods and observed results, defects/correction owners, and scope amendments. Entries distinguish outstanding, observed, approved, and failed evidence. The game never loads this Markdown. Approved executable catalog/grouping/entrance/source-compatibility fixtures belong in scoped drink-quests.js with independent assertions in drink-quests.test.mjs; host qualification parameters and availability gates belong in main.js, pure clock calculations in shop-hours.js with quest-system tests, and persistence contracts in quest-profile tests. The audit identifies the code/fixture revision consuming each approved result; required results are also summarized in this design before readiness. A placeholder audit entry is not approval or evidence.

After:

> The implementation verification artifact is `docs/audits/coffee-shop-quest.md`, outside discussion/reviewer history. It records the observed catalog/entrance/spawn results, host/device/tier test matrix, methods, defects/owners, and consuming fixture/configuration revisions. It is never loaded by the game. The source manifest and deterministic groups below are design inputs; their source-derived inventory is recorded there now. Rendered observations and host tests are acceptance results to collect during implementation, and their absence alone does not block final design review.

## Edit 11

Before:

> Before implementation scope is finalized, audit the complete intended catalogs and start, in browser full and streaming tiers, and verify persistence/clock host contracts. Record each source group, normalized name, stable destination ID, canonical source coordinates, representative sign/bay, opening identity, rendered door and standing point, expected catalog counts, spawn evidence, and unresolved defect with its owning file. No running-game catalog/spawn or host qualification is claimed by this document. Missing evidence remains an implementation-readiness blocker. Where a correction requires an excluded builder/data/runtime file, amend this design's file list and correction plan before coding that change. An in-scope implementation must not silently reduce the catalog or declare an unverified spawn usable.

After:

> Implementation begins from the explicit catalog, start, local geometry, clock, persistence, and ownership contracts below. It then populates the verification ledger while implementing those contracts. A failed entrance, unavailable optional preview adapter, or failed browser test is handled by the specified runtime policy and corrected before release. Do not replace an intended venue with a smaller convenient catalog. No missing provider-boundary audit is required: the first version uses fresh local occupancy/reach queries, not continuous support tracing.

## Edit 12

Before:

> twenty-file implementation scope

After:

> twenty-one-file implementation scope

## Edit 13

Before:

> the twenty paths

After:

> the twenty-one paths

## Edit 14

Before:

> | Source catalog baseline | `Web/js/city-geodata.js`, `GEO.signs.list`, joined by sign index to `Web/data/shop-types.json`: 39 cafe signs and 23 bar signs within the inclusive 2,000 m radius of (598, 106), before grouping, opening, or frontage resolution. Grouped physical counts and complete source coverage must be audited and recorded as implementation fixtures; these raw counts are not physical-venue counts. |

After:

> | Source catalog baseline | 761 sign rows/classifications total; 78 cafe/bar sources globally. The specified all-pairs grouping-before-radius rule produces 38 in-radius cafe groups and 23 bar groups from 39/23 raw signs. TeaHaus signs 274/275 form one group; no current alias/group overrides. These are deterministic source groups, not proof of rendered doorway accessibility. |
> | Dataset compatibility | SHA-256 of UTF-8 JSON.stringify([GEO.signs.names, GEO.signs.list, rawTypes.types, rawTypes.list]) is `d0d0e6e384580669d8f268c2a713aaeecfeb28b7aee1275fb1270011aa24e55d`. Runtime compatibility uses the exact 78-entry relevant-source manifest below, so no crypto API or duplicate geography fetch is required. |

## Edit 15

Before:

> Keep production world-hour calculation, dated timezone segmentation, fixed-preset projection, and pure clock-health comparison functions in this module. Main injects epoch/elapsed samples, the read-only townTime helper, and qualified host parameters; it owns host access and renderer synchronization, not a second calculation. Focused tests import these production functions. Supplied schedule-segment fixtures separately test schedule logic; they do not qualify device-suspension behavior.

After:

> Keep production world-hour calculation, dated timezone segmentation, fixed-preset projection, and the pure elapsed/health calculation here. Main supplies host samples, the read-only townTime helper, and retained state. At adapter creation capture epoch origin E0, performance origin P0, and performance.timeOrigin; start a zero high-water bias. At each sample let W = epochNow - E0 and P = performanceNow - P0. Before updating bias, fail clock_changed if samples are nonfinite, performance.timeOrigin changed, performanceNow decreased, or W - P is more than 2,000 ms below the previous bias. Then retain bias = max(previousBias, W - P, 0), and elapsed = max(previousElapsed, P + bias). Deadlines use this elapsed value. The bias incorporates time missed by a suspended performance clock and prevents later small wall-clock corrections from returning time to the player. Forward jumps consume elapsed time; no anti-tamper or sleep-versus-forward-adjustment distinction is promised. The 2,000 ms threshold is the selected policy, not an unchosen measurement. Tests import this actual production calculation, including independent Date/performance advancement and reset scenarios. Browser/device sleep checks remain implementation acceptance tests. [MDN documents the clock-adjustment and sleep differences](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now).

## Edit 16

Before:

> Before grouping, validate the raw geography/classification pair: complete packed sign rows, finite source coordinates, classification-array length equal to sign count, valid name/type indices, required cafe/bar category names, and compatibility with an approved ordered-source manifest. Main/shop-types expose the raw inputs/validation result rather than relying on setShopTypes unknown/retail fallback. Approved fixtures in this scoped module specify dataset compatibility identifiers and expected ordered source coverage, grouping overrides, physical counts, and entrance identities. Missing inputs mean loading; invalid or mismatched inputs disable the affected catalog with an inspection explanation. A source revision requires an explicit audit/fixture update. Static 39/23 assertions alone do not establish runtime completeness. Retain display spelling separately. Matching/ID normalization is exactly Unicode NFKC normalization, locale-independent JavaScript lowercase, trim, and replacement of every whitespace run with one ASCII space. Preserve punctuation and accents after NFKC; do not silently strip them to merge names. Any required name aliases need explicit audited resolution.

After:

> Before grouping, validate complete seven-value sign rows, finite coordinates, name/type indices, required cafe/bar category names, and classification-array length equal to sign count. For this source revision require 761 rows. Derive an ordered relevant-source manifest, in ascending sign index, of [signIndex, category, displayName, originalX, originalZ] for every cafe/bar source globally. It must equal the exact 78-entry design inventory in docs/audits/coffee-shop-quest.md; embed that inventory as a constant in this scoped module and assert it independently in tests. This catches missing, extra, mismatched, or reclassified relevant venues before grouping, without relying on setShopTypes unknown/retail fallback. Missing inputs mean loading; a mismatched manifest disables the catalogs until an explicit data/fixture update. The recorded SHA-256 is an audit reference, not a requirement to fetch or hash source text in the browser.

## Edit 17

Before:

> Any necessary grouping/alias overrides belong in this scoped module, keyed by original source identity and covered by fixtures.

After:

> The override table is empty for the checked source revision. A future necessary grouping/alias override belongs in this scoped module, keyed by original source identity and covered by fixtures.

## Edit 18

Before:

> Verify TeaHaus consolidation and distinct nearby branches against the audit rather than assuming the distance rule proves either.

After:

> Assert TeaHaus sources 274/275 consolidate; the two Curious Coffee branches and all three differently located Sweetwaters entries remain separate. These source-level grouping decisions are fixed for this revision; rendered inspection verifies their chosen frontages during implementation.

## Edit 19

Before:

> Remote structural resolution on streaming tiers uses current persistent frontage ownership/floor records, permanent collision records, terrain queries, and audited support metadata; distant presentation meshes need not remain attached. It certifies structural accessibility, not current temporary occupancy. Missing distant meshes prove neither accessibility nor defect. Pending required inputs report loading; a confirmed structural failure after preparation blocks the category. Before showing a local purchase action, require nearby geometry/support readiness and current revisions/dynamic-obstacle validation. Pending local readiness refuses purchase without spending or rerolling; confirmed structural loss ends an affected active attempt. The audit must establish that persistent inputs suffice or identify a scope amendment.

After:

> Remote catalog resolution uses retained shopBays ownership/building-floor/polygon records, current controller collider records, and terrain point queries; these source records do not require distant presentation meshes to stay attached. terrain.js exposes readiness separately from point height, so an uninitialized grid cannot masquerade as valid height zero. Pending input means loading; confirmed missing own frontage or no valid exterior standing point is a catalog defect. Nearby purchases additionally require attached local geometry/readiness and fresh dynamic occupancy. These are local point/segment checks; no remote walking-surface topology or clearance witness is cached.

## Edit 20

Before:

> Compute exterior doorway points from injected frontage metadata. Match the shader's 1.12 m door: center 0.8 m from the left bay edge for a left-side door, otherwise 0.8 m from the right edge. Verify these dimensions against the read-only shader reference. Transform by the bay's direction/outward normal and place the exterior interaction point exactly 0.6 m outward from the facade at the door center. Keep the rendered door-base position, derived from the bay/building's actual rendered floor metadata, separate from the reachable exterior standing point resolved by the production geometry adapter. Do not substitute generic terrain height for the rendered door base. The audit verifies the relation between floor, steps/slope, door, and exterior standing surface, including whether the 0.6 m point is clear. Failure blocks the catalog rather than silently changing that offset. Resolve grouped duplicate signs to the same representative entrance. Derive fixed search cells from resolved entrances so each shown cell contains its venue; use A/B/C labels and broad areas to distinguish branches or shared cells without revealing coordinates/distances.

After:

> Compute the rendered door centre from the actual owned bay: 1.12 m door width, centre 0.8 m from the selected edge, using bay direction/outward normal and bayDoorLeft. Preserve its rendered base height separately from exterior ground. Resolve the exterior standing point along the same outward normal by trying offsets 0.6, 0.8, 1.0, 1.2, and 1.4 m, in that order. Choose the first point on exterior ground with a clear 0.48 m radius/1.9 m height person body, outside the owning footprint and within 1.5 m vertically of the rendered door base. Structural resolution ignores temporary bodies; live placement/purchases include them. This bounded offset search is an explicit refinement of the old exact-0.6 m rule and never changes the representative door or drops a venue. If no candidate is structurally valid, report its catalog defect. At purchase require horizontal distance at most 2.5 m from both the standing point and actual door centre, so an offset cannot extend interaction range. Guidance uses the resolved standing point and frozen entrance identity.

## Edit 21

Before:

> Buying requires a selected uncompleted target, current opening status, a grounded foot player not riding/on a bus/sitting/on a swing/fallen/ragdolled/using a chute, horizontal range at most 2.5 m to its exterior standing point, vertical difference at most 1.5 m to that point, and the exterior side of the facade. Resolve the support actually carrying the grounded player and require a compatible supported exterior walking connection to the entrance. The controller's _personStanding set contains candidate roof colliders, not an authoritative winning support. Recompute the current person-floor selection from ground, freshly verified roof candidates, and applicable support providers using read-only equivalents of current walking precedence. Record the winning height and provider provenance; stale candidates cannot establish support. Equal-height candidates need proven physical equivalence, otherwise ambiguous overlaps refuse purchase. A support descriptor identifies provider, stable owning feature, support kind, floor/deck level, and geometry revision. Resolve the entrance against its audited exterior support; do not select a different overlapping surface by height alone. Geometry revision changes invalidate cached witnesses; ownership does not depend on JavaScript object identity. A nearby roof, overhead deck, or another floor cannot qualify solely by satisfying the vertical tolerance. Require the player's collision cylinder outside the owning footprint and clear passage to the exterior interaction point. If several targets qualify, choose nearest then stable-ID order. Use Buy coffee or Buy drink labels according to the active definition.
>
> The pure module receives a production adapter assembled in main from the scoped controller queries. Its contract is `resolveStandingSurface(x, z, referenceY)` returning a surface key, floor/support descriptor, and world height or an explicit failure; `outsideOwningFootprint(position, radius, footprint)` accounting for boundaries and holes; and `clearExteriorSegment(from, to, radius, height, owningFootprint)` returning clear/blocked/unresolved. All positions use world x/y/z in metres; polygon x/z conversion follows the collision reference. Use the ordinary walking collision body's 0.48 m radius and 1.9 m height. Sweep that cylinder from player support position to the exterior standing point against every solid collider used by ordinary walking, including the owning building and other solid obstacles. Contact with the selected supporting surface and permitted traversable steps is allowed; side, overhead, owning-building, and other obstacle contact is blocked, with the endpoint 0.6 m outside the facade. Ignore the actor itself, not intervening obstacles; neither a centerline ray nor endpoint occupancy substitutes for the cylinder sweep. Treat unresolved geometry or support identity as refusal without spending. Verify adapter behavior with real production collision geometry as well as pure injected fixtures.
>
> Compatibility requires a supported walking connection along the straight horizontal segment to the entrance. Equal support keys alone are insufficient; different adjacent sidewalk/pavement pieces may qualify. Trace supporting height along that segment and sweep the upright cylinder along that supported trajectory. Continuous slopes follow their support height. Steps qualify only under ordinary person walking rules without jumping, using the stationary 0.6 m step allowance without a speed bonus and pure equivalents of the walking predicates. Unsupported gaps, disconnected floors, ambiguous overlapping supports, or unavailable geometry return unresolved/refusal. This is a local approach check, not route finding. Finite point samples cannot certify clearance between samples; use support boundaries and conservative continuous collision tests.
>
> The referenced point-height callbacks and discrete contacts do not yet provide that continuous geometry contract. The audit must identify, for every applicable provider, its actual support boundaries/supporting geometry, stable ownership, height semantics, collision shape, readiness, and mutation/replacement signals, and cite the supplying API or missing owner change. Do not manufacture metadata or infer continuous support from point samples. Missing provider evidence remains an architecture/readiness blocker. Amend scope with the actual owner files and contracts if terrain/provider exports outside the twenty-one paths are required.

After:

> Buying requires a selected uncompleted target, current opening status, person mode, grounded true, no jumping/jump preparation, swimming, riding, bus, sitting, swing, fall, ragdoll, or chute state, horizontal range at most 2.5 m to both the standing point and door centre, vertical difference at most 1.5 m to the standing point, and the exterior facade side. If several targets qualify, choose nearest standing point then stable-ID order. Use Buy coffee or Buy drink labels according to the definition.
>
> The controller exposes a read-only local adapter with three operations: exteriorGroundAt(x, z, referenceY), personSpaceClear(position), and reachClear(from, to). exteriorGroundAt returns ready plus exterior terrain/sidewalk height, using the same bridge-height selection and 0.22 m sidewalk lift as the exterior base in getGroundHeight. It deliberately excludes building roofs, parking decks, vehicles, docks, playgrounds, and other raised activity supports. This base calculation is factored within the already scoped controllers/terrain files. The actual player feet must be within 0.30 m of that height, matching existing walking smoothing; reject a freshly evaluated roof/raised-support winner at the feet. _personStanding supplies candidates only and never proves support. This endpoint rule rejects roofs/other floors without requiring a topology model for every activity surface. If an ambiguous raised surface cannot be distinguished, refuse the local action without spending.
>
> personSpaceClear uses current ordinary person dimensions, 0.48 m radius and 1.9 m height, with the existing pure buildingContact/polygon predicates at the player and standing point. Require both outside the owning footprint, including boundary/hole rules. Evaluate current static/current colliders directly, ignoring the player and fallen non-solid bodies, without invoking movement or collision callbacks. A supporting face at/below the feet is permitted under the existing vertical interval rule. Dynamic bodies use read-only snapshots of the current parked bodies, own car/trailer, loose boats, trains, and nearby moving traffic supplied by main; shape extraction uses the existing collision dimensions and vertical bounds, without shoving or claiming bodies.
>
> reachClear tests the short segment from player exterior-ground height plus 0.90 m to standing-point height plus 0.90 m, with a 0.05 m horizontal margin. For a polygon prism, clip the segment's parameter interval to the collider's vertical bounds, then reject positive polygonSegmentFraction or an edge/boundary distance within the margin, including collinear/tangent contact. For AABBs/OBBs, transform to local axes, expand horizontal bounds by the margin, and use slab intersection over that vertical interval. Apply the same tests to dynamic body footprints. These finite shape tests use known geometry; they do not infer an unobstructed segment from sampled endpoints. A wall or intervening vehicle blocks reach; a curb below reach height does not. Buying never moves the player, and does not certify that the segment is a walkable corridor across every step or small gap.
>
> All placement and purchase queries read current nearby records synchronously and cache no clearance/support proofs. Scan current collider records with an AABB broad phase instead of depending on the controller's long-lived _colliderCells cache. Before final unlock, finish readiness/local-space checks and schedule-window preparation, then sample the clocks and unlock with no intervening mutation, await, or subscriber callback. Binding generation and shop/terrain generation still reject stale asynchronous preparation callbacks; no global provider revision vector is needed for a fresh synchronous local query. Unavailable local readiness refuses purchase; a temporary occupant does not invalidate a structurally valid catalog. Production fixtures cover walls, wrong floors, curbs/slopes, holes, endpoint occupancy, temporary bodies, and unblocked success.

## Edit 22

Before:

> Resolve a safe sidewalk spawn outside 318 S State using the rendered facade, walking-surface metadata, and collision-aware placement limited to 20 m horizontally from the address anchor. The address point is not proof of a valid spawn or a rendered business sign. Require the intended sidewalk surface, a grounded unobstructed person cylinder outside the building, and face along the sidewalk; reset motion and use a follow camera. Return explicit success with actual coordinates/surface or failure. Do not accept the ordinary teleport search's distant fallback or retained old position. Recheck actual placement, including physical state and collider readiness, after streaming and again before unlock. Record verified spawn coordinates and collision/ground checks in the implementation ledger; unresolved spawn safety blocks release and fails preparation without spending. Do not substitute the Main Street/South University 7-Eleven signs or edit generated geography solely to add a sign.

After:

> Resolve the start deterministically from address anchor (598, 106). Main supplies the nearest S State St road polyline and width through the existing road records. Find its closest segment to the anchor, breaking equal distances by endpoint coordinates. Search a 0.5 m x/z grid centred on the anchor within the inclusive 20 m disk, sorted by squared anchor distance, then z, then x. Require the same signed side of that road segment as the anchor (choose the west side if the anchor is exactly on its centreline), with projected distance from the centreline between road half-width plus 0.48 m and road half-width plus the 4.6 m sidewalk band minus 0.48 m. Require isPointOnSidewalk, exterior-ground readiness, no water/incapacitation, and a clear person body outside every building using the local adapter above. Choose the first valid point; no valid point is explicit unsafe_spawn failure. Face along the segment toward decreasing world z, reset motion, and use the follow camera. This provides an implementable sidewalk start without guessing a currently unverified fixed y/heading. Recheck actual placement after streaming and before unlock, permitting the one retained final placement. Record the resulting coordinates and view during implementation acceptance. No distant ordinary-teleport fallback, old location, alternate 7-Eleven, or generated-data edit is permitted.

## Edit 23

Before:

> Add the scoped read-only production geometry queries needed by drink-quests' adapter: standing surface/support identity, outside-owning-footprint clearance, and person-cylinder segment clearance. Reuse the referenced collision/footprint primitives after verifying their coordinate and height conventions; endpoint clearSpot alone is insufficient. Report unresolved query data explicitly. Add quest-specific bounded sidewalk placement with an explicit failure result, and a final physical-readiness query that checks actual placement, support, mode, and incapacitation flags. These queries do not grant ordinary teleport permission or require a new navigation platform.

After:

> Add the scoped read-only exterior-ground, person-space, and reach-segment queries specified above, reusing collisionBody, buildingContact, roofHeightAt, polygon footprint primitives, and current terrain data. Factor the exterior-base calculation from getGroundHeight so query heights match ordinary walking; numerical point queries suffice for this local action. Expose fresh roof/raised-support checks without mutating personRoof or treating _personStanding as a winning support. Dedicated bounded sidewalk placement returns explicit actual coordinates/ground or failure and checks mode/incapacitation after readiness. No continuous support boundaries, walking-cylinder trajectory, global provider identities, or navigation system are required.

## Edit 24

Before:

> Build the read-only queries from current person collision sources: static/current colliders and buildingContact, movable parked-body colliders, loose boats from looseBoats, the player's own car/trailer, and visible train-car solids checked by trainStrike. Main supplies any additional current person-obstacle providers used outside the controller; the audit verifies complete coverage. Apply current person-mode exclusions for fallen/non-solid objects and legitimate supporting surfaces, preserving vertical bounds and polygon/OBB conventions. Do not apply car/helicopter exemptions. Purchase validation must not invoke movement resolution, meetBoats, meetOwnCar, trainStrike, collision callbacks, ownership operations, or mutating step handlers. Extract pure shape/predicate calculations in this scoped file; unresolved provider geometry refuses purchase. Compare production queries against actual person collision sources, including slopes and steps.

After:

> Extract only the pure shape calculations needed for the local endpoint/reach checks from current colliders/buildingContact, parked bodies, looseBoats, own car/trailer, and train solids. Main supplies nearby moving-traffic shapes from its current car/bus records. Preserve vertical bounds and polygon/OBB conventions, and ignore fallen non-solid objects. Never call meetBoats, meetOwnCar, trainStrike, movement resolution, stepOn, ownership operations, or onHit callbacks during purchase validation. Fresh scans avoid requiring mutation hooks in every provider; actual local geometry fixtures verify the extraction during implementation.

## Edit 25

Before:

> Main owns an adapter revision vector alongside binding generation, with distinct catalog/frontage, permanent collision/support, terrain-layer generation/readiness, and live-obstacle domains. Consumed providers must have established invalidation signals or be freshly revalidated without a cached witness; replacement invalidates old evidence. Frontage rebuilds, collider add/remove/shape changes, support/roof changes, and layer replacement invalidate their structural domains. Dynamic occupancy is queried freshly for placement and purchase; a revision never substitutes for that query. The audit must name actual mutation hooks/owners, including collider-index invalidation, before certificates may rely on them. Unobserved mutation sources cannot be certified; unavailable hooks require a scope amendment. These are required new contracts, not claims about existing exports.

After:

> Use the existing/new scoped lifecycle owners for asynchronous work only: main increments binding generation on disposal/rebind; shop-types increments a frontage generation on bay reset/rebuild; terrain readiness captures the actual layer/generation. Acceptance after an await checks those tokens before touching the scene or run. Local geometry is then read again synchronously, so cached geometry revisions cannot authorize a payment.

## Edit 26

Before:

> Use the production pure clock functions in shop-hours.js for the calculations below; do not duplicate their math in main. For Now, sample epoch milliseconds once per operation, take `townTime('now', ms).hour`, and add the fractional minute from that same sample (`((ms % 60000 + 60000) % 60000) / 3600000`) to obtain subminute precision. Project using dated epoch instants `ms + elapsedMilliseconds` in America/Detroit, preserving chronological day/interval ordering across midnight and splitting at timezone-offset changes. Pass ordered continuous local-hour segments and both sides of offset transitions to the pure schedule helper, so a repeated or skipped hour cannot hide a closure. Fixed presets project a constant `townTime(preset, ms).hour`. Use the adapter's same sampled hour for quest periods, opening checks, and `setShopHour`, including immediately before selection/purchase and on clock updates, so they use the same sampled business hour, subject to the visual precision bound below. Choose and qualify an elapsed source that includes device suspension; preserve its origin and clock-health baselines in retained state. Unsupported/unverified elapsed behavior disables timed quests with a reason, and unreliable timing during an unfinished attempt terminates it with `clock_changed`. Clock-discontinuity tolerance and host qualification results belong in the implementation ledger and adapter tests. Deadline checks use only the qualified elapsed clock; epoch samples support world projection and clock-health detection, never a replacement countdown.

After:

> Use shop-hours.js for all production clock math. For Now, sample epoch milliseconds once, take townTime('now', ms).hour, and add the same sample's fractional minute; project dated instants ms + duration in America/Detroit, splitting at timezone-offset transitions. Fixed presets retain townTime's existing hours and project a constant hour. Supply this same sampled hour to quest periods, opening checks, and setShopHour, subject to the visual arithmetic tolerance. For elapsed deadlines inject Date.now(), performance.now(), and performance.timeOrigin into the specified high-water-bias calculation; retain all origins/bias/last samples through rebind. Do not sum frame deltas or use the world preset as the deadline. Nonfinite/reset/backward-discrepancy failures end unfinished attempts with clock_changed; positive wall jumps consume time. Capability/read faults are actionable runtime refusals. Host/OS measurements verify this implementation before release rather than choosing the algorithm later.

## Edit 27

Before:

> recording binding/state/geometry revisions and the interval

After:

> recording binding/state/catalog generation and the interval

## Edit 28

Before:

> unchanged revisions/state,

After:

> unchanged binding/state/catalog generation,

## Edit 29

Before:

> revisions/state, and the certified full-window interval

After:

> binding/state/catalog generation and the certified full-window interval

## Edit 30

Before:

> ### `tests/quest-profile.test.mjs` (new)

After:

> ### `tests/quest-module-loader.mjs` (new)
>
> **What changes:** Add a small Node-only loader using vm.SourceTextModule to read the actual production pure ES modules and link their relative pure imports, caching by absolute file URL. The three test files use this helper and inject host adapters; no copied clock/geometry implementation or browser main import substitutes for production functions. Restrict loading to the new pure quest modules and explicitly supplied read-only helpers. This avoids a root/application package-format change or dependence on the unsupported --experimental-default-type option.
>
> **Why:** The existing browser .js modules need a consistent ES-module test path without changing the rest of the repository.
>
> ### `tests/quest-profile.test.mjs` (new)

## Edit 31

Before:

> node --experimental-default-type=module --test tests/quest-profile.test.mjs tests/quest-system.test.mjs tests/drink-quests.test.mjs

After:

> node --experimental-vm-modules --test tests/quest-profile.test.mjs tests/quest-system.test.mjs tests/drink-quests.test.mjs

## Edit 32

Before:

> Directly syntax-check every new/changed JavaScript module;

After:

> Syntax-check each new/changed JavaScript module with node --input-type=module --check reading that file on stdin;

## Edit 33

Before:

> Keep rendered door-base and standing-point heights distinct in sloped/stepped frontage fixtures. Test support-surface identity independently of the 1.5 m tolerance: nearby roof/deck/other-floor positions refuse purchase. Verify owning-footprint boundaries/holes, cylinder clearance along a segment with clear endpoints but an intervening wall, wrong-side approaches, and unresolved support/collision queries. Exercise the production geometry adapter on actual collision fixtures in browser integration, including unobstructed success; injected booleans alone do not prove it works. Test explicit bounded spawn success/failure within 20 m, rejection of an ordinary teleport's distant fallback/old position, and final readiness after displacement/incapacitation.

After:

> Keep rendered door-base and exterior-ground heights distinct in sloped frontage fixtures. Test actual 0.48/1.9 m endpoint body clearance, 0.30 m standing tolerance, actual-door and standing-point 2.5 m ranges, and bounded outward offset selection. Roof/other-floor and raised-support positions refuse payment even within the 1.5 m door tolerance. Test reach segments with clear endpoints but an intervening wall, polygon holes/boundaries/tangent contact, OBB transforms, vertical clipping, low curbs, wrong-side approaches, and unavailable local readiness. Exercise the actual production pure shape calculations and running-game adapter wiring, not injected booleans alone. Test the deterministic 0.5 m bounded State Street sidewalk scan, stable tie order/heading, no-valid-point failure, and recheck after displacement/incapacitation.

## Edit 34

Before:

> Add fixtures for adjacent compatible support pieces, equal keys with disconnected supports, overlapping floors, continuous slopes, permitted stationary steps, excessive steps, unsupported gaps, support contact versus side/overhead collision, temporary occupancy versus permanent structural defects, and remote unloaded meshes versus pending local geometry. Check geometry-revision invalidation and actual production query coverage for every person collision provider.

After:

> Add fixtures for ground/sidewalk joins, ordinary curbs/slopes, roof candidates versus exterior ground, overlapping raised surfaces, supporting contact versus side/overhead endpoint collision, temporary occupancy versus structural defects, and remote records without attached meshes versus pending local geometry. Confirm fresh local scans observe replaced/moved collider records without relying on _colliderCells or a global revision witness.

## Edit 35

Before:

> Cover candidate roof sets whose maximum differs from ground/other support, equal-height ambiguous supports, stale roof candidates, provider replacement and each revision domain, and a still-valid rebuilt entrance that changes representative/opening identity or moves more than 0.01 m. Validate incomplete/mismatched raw geography/classification inputs before fallback/grouping. Check arithmetic transition tolerance separately from actual supported-backend visual qualification; neither float32 fixtures nor point-height samples establish production geometry/render correctness.

After:

> Cover stale/candidate roof sets, current raised supports, fresh collider-array replacement, and rebuilt entrance identity/position continuity. Validate the exact 78-entry relevant-source manifest, 761 total rows, 38/23 in-radius groups, TeaHaus consolidation, and separate Curious/Sweetwaters branches. Test arithmetic transition tolerance separately from actual supported-backend checks. No test claims continuous walking-corridor proof, which is outside this interaction contract.

## Edit 36

Before:

> the exact 0.6 m exterior offset

After:

> the ordered 0.6–1.4 m exterior offsets

## Edit 37

Before:

> expected audited physical counts/source coverage for each category

After:

> the fixed 38 cafe/23 bar source-group counts and complete source coverage for each category

## Edit 38

Before:

> Complete the pre-implementation catalog/spawn and host-contract audit before finalizing the file scope. Record expected physical counts and full source coverage, every grouping/alias override and identity collision, representative doorway/opening metadata, standing surfaces, bounded spawn and failure evidence, and owners/correction plans for defects. Browser and Lamp preview must each prove raw-read/save backend agreement, namespace/session isolation, false/throw semantics, and elapsed-source suspension behavior or remain explicitly unsupported for quests. Any required out-of-scope correction needs a design amendment before implementation. These checks are outstanding until their actual results are recorded; describing them here does not qualify a host or validate a catalog.

After:

> Implement the specified source fixtures and local adapters, then collect catalog/spawn/host results as acceptance work before release. Assert the 761-row/78-relevant-source manifest and the 38 cafe/23 bar source groups, representative entrances, bounded start result, and runtime/refusal behavior. Browser storage and the selected dual-clock adapter receive fault/suspension tests; optional preview support additionally verifies the persistent project context. Record defects and corrections in the verification ledger. Missing runtime observations do not mean an unanswered design question; failed acceptance checks still block release.

## Edit 39

Before:

> **Outstanding evidence:** No physical catalog counts/grouping overrides, authoritative entrance ledger, bounded spawn coordinates/heading/support proof, qualified elapsed source/tolerance, or browser/Lamp storage qualification results have been established. Raw 39/23 sign counts and the address triple remain source facts only. Implementation owns collection of actual results, missing provider contracts, and correction ownership in the named audit artifact. The product host-policy decisions below are resolved; they do not qualify a host.

After:

> **Design decisions settled; implementation evidence pending:** catalog identity/grouping/manifest, start search, local geometry algorithms, clock source/2,000 ms health policy, host support, storage semantics, and failure behavior are specified. Actual rendered entrance/spawn coordinates, gameplay test results, and browser/optional-preview measurements will be produced during implementation. They remain honestly unmeasured, and are tracked as acceptance tasks rather than pre-design audit blockers.

## Edit 40

Before:

> The minimum qualification baseline is one recorded desktop Chromium/WebGL 2 environment on both full and streaming tiers; record exact browser/OS/device/render-backend versions and input coverage in the audit, without claiming untested versions. Other browsers, mobile devices, and Lamp preview are supported for quests only when their host/device/tier combinations are explicitly qualified there. Every claimed combination must establish storage semantics, source/schedule/geometry coverage, suspension behavior, and a measured clock-discontinuity tolerance. Required browser qualification is a release blocker: release cannot satisfy this policy with every browser marked unavailable. Unqualified optional hosts show a quest-unavailable explanation. These policies are not qualification results.

After:

> The required release test baseline is one recorded desktop Chromium/WebGL 2 environment on full and streaming tiers; record exact browser/OS/device/backend/input details when running it. Other browser/mobile/preview environments are optional release claims. Availability is determined by the supplied adapter and actual API/readiness/save results, not by whether this Markdown contains a measurement or by a hard-coded browser-version allowlist. The ordinary browser adapter uses standard host-provided localStorage, Date.now(), and performance APIs. A wrapped/preview adapter must explicitly meet the same read/write/clock contract and persistent project-context policy or report unavailable; optional preview integration is not required to finish the browser version. No automatic preview detection through __lampLive is assumed, since the checked-in runtime exposes it in ordinary browser play too.

## Edit 41

Before:

> Validate the 0.6 m exterior point and full walking-cylinder clearance at every intended entrance.

After:

> Validate the bounded exterior standing-point choice, clear endpoint person spaces, and local reach segment at every intended entrance.

## Edit 42

Before:

> Verify production geometry segment clearance

After:

> Verify production local reach and endpoint clearance

## Edit 43

Before:

> with the qualified clock adapter.

After:

> with the specified dual-clock adapter.

## Edit 44

Before:

> continuous opening eligibility, money transactions, or travel/time enforcement remains unresolved.

After:

> opening-window eligibility, money transactions, or travel/time enforcement fails its acceptance checks.

## Edit 45

Before:

> This design-only session does not claim to have created or run these tests.

After:

> This design-only session does not claim to have created or run these tests.
>
> Final design review checks whether behavior, algorithms, source inputs, owners, and acceptance criteria are complete. It does not require successful gameplay tests for code that is not implemented yet. Implementation completion/release requires the focused tests and applicable running-game checks below. The human review gate remains separate and unchanged; no documentation edit marks it passed or declares a fresh Goldfish verdict.

## Edit 46

Before:

> Reading these files does not add them to the twenty-one-file implementation scope.

After:

> Reading these files does not add them to the twenty-one-file implementation scope.
>
> The chosen browser storage contract follows the standard single-key synchronous API; unavailable storage throws before the map update, while cross-window read/modify/write has no locking guarantee. [HTML Web Storage defines the relevant operations](https://html.spec.whatwg.org/multipage/webstorage.html#the-storage-interface). Keep the already specified one-open-page limit and pre-write comparison; do not infer multi-tab atomicity.

## Edit 47

Before:

> permanent clearance at the required 0.6 m exterior point.

After:

> permanent clearance at a standing point chosen by the bounded 0.6–1.4 m outward search below.

## Edit 48

Before:

> samples qualified elapsed/world clocks

After:

> samples the specified elapsed/world adapters

## Edit 49

Before:

> qualified clock/host adapters

After:

> the specified dual-clock/browser-storage adapters

## Edit 50

Before:

> unsupported persistence/clock hosts as unavailable until qualified.

After:

> runtime persistence/clock refusals and the optional preview contract.

## Edit 51

Before:

> The actual player feet must be within 0.30 m of that height, matching existing walking smoothing; reject a freshly evaluated roof/raised-support winner at the feet.

After:

> For the player-side query use the entrance standing point height as referenceY, so an overhead deck cannot select its own different floor. Require actual feet within 0.30 m of this exterior height, matching walking smoothing. Independently recompute the current person-floor height as max(getGroundHeight at actual feet, fresh eligible roofHeightAt candidates); if that height differs from the entrance-level exterior height by more than 0.30 m, refuse. Evaluate roof candidates with the same containment/height filters as personRoof, without mutating its set. Unknown point inputs refuse rather than invoking a missing support-identity service.

## Edit 52

Before:

> every intended eligible cafe/bar physical entrance on full and streaming tiers.

After:

> all 38 cafe and 23 bar source-group entrances on full and streaming tiers.

## Edit 53

Before:

> The controller exposes a read-only local adapter with three operations:

After:

> Main assembles a read-only local adapter with three operations:

## Edit 54

Before:

> reachClear tests the short segment

After:

> drink-quests.js exports the pure reach-shape predicate, importing the read-only polygon primitives from building-collision.js. Main implements reachClear over fresh controller/traffic collision snapshots with that predicate, so controllers does not import quest definitions. reachClear tests the short segment

## Edit 55

Before:

> Add the scoped read-only exterior-ground, person-space, and reach-segment queries specified above,

After:

> Add the scoped read-only exterior-ground, person-space, and local-obstacle-snapshot queries specified above; main applies the pure reach-shape predicate exported by drink-quests.js. These reuse

## Edit 56

Before:

> These reuse reusing collisionBody

After:

> These reuse collisionBody

## Edit 57

Before:

> This catches missing, extra, mismatched, or reclassified relevant venues before grouping,

After:

> The current group-membership table is authoritative for this source revision; runtime frontage ownership selects the representative entrance and cannot silently regroup its members. This catches missing, extra, mismatched, or reclassified relevant venues before grouping,

## Edit 58

Before:

> All retain the original preparation expiry and final-placement-used flag.

After:

> All retain the original preparation expiry, initial-placement-done flag, chosen spawn, and final-placement-used flag. Reattachment cannot repeat initial placement or grant another final placement.

## Edit 59

Before:

> within 0.5 m horizontally of the audited spawn.

After:

> within 0.5 m horizontally of the chosen bounded spawn.

## Edit 60

Before:

> using the audited complete groups/counts and deterministic representative frontages.

After:

> using the pinned source manifest/group memberships and deterministic representative frontages.

## Edit 61

Before:

> and uses bounded dedicated foot placement. Await terrain readiness, update nearby house streaming through its existing hook, colliders, and culling, and render the ready start with controls locked. Restore audited placement once if needed,

After:

> and requests terrain readiness for the anchor/20 m search area. Update nearby house streaming through its existing location hook, current collider records, and culling; after checking run/binding identity and preparation expiry, run the bounded spawn search and dedicated initial foot placement once. Retain the chosen spawn and initial-placement-done flag. Render the ready start with controls locked. Restore that same placement once if needed,

## Edit 62

Before:

> Restrict loading to the new pure quest modules and explicitly supplied read-only helpers.

After:

> Restrict loading to quest-profile.js, quest-system.js, shop-hours.js, drink-quests.js, and the explicitly referenced read-only building-collision.js and town-clock.js; browser-heavy controllers/main/UI are verified through their running-game integration checks.

## Edit 63

Before:

> Cleanup removes guidance, restores ordinary travel/time-control access, and leaves the player at their current position.

After:

> Cleanup removes guidance, restores ordinary travel/time-control access, and leaves the player at their current position. A preparation ending before initial foot placement preserves the current transport mode; cleanup never teleports merely to complete failure handling.

## Edit 64

Before:

> | `Web/js/buildings.js` and `Web/js/houses.js` | Facade rebuilds, ground records, streamed geometry/collider readiness, and owners of any audited entrance defect. |

After:

> | `Web/js/buildings.js` and `Web/js/houses.js` | Facade rebuilds, persistent ground/collision records, and streamed presentation readiness. |
> | `Web/js/traffic.js` (read-only cars/buses, rideHeight, readTrafficBody) | Current traffic records expose x/z, yaw, half/halfWidth, edge street, and active/claimed state; main derives a conservative local obstruction snapshot without calling traffic movement/contact handlers. |

## Edit 65

Before:

> Main supplies nearby moving-traffic shapes from its current car/bus records.

After:

> Main supplies active, unclaimed moving-traffic snapshots from trafficSystem.cars/buses: x/z, yaw plus yawOffset, half/halfWidth, and street-aware ride height using the same streetDeckTop/groundHeight branch as traffic.js. The quest query uses a conservative vertical interval from ride height minus 0.30 m to plus 3 m for cars or 4 m for buses. This is an explicit local-obstruction policy; exact vehicle mesh geometry is not required.

## Edit 66

Before:

> shop-types increments a frontage generation on bay reset/rebuild;

After:

> shop-types increments a frontage generation in beginShopBays and exposes it with its frontage accessor;
