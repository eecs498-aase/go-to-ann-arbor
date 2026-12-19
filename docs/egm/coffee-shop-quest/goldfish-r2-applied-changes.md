# Round 2 applied text changes

Date: 2026-12-17. These are exact old/new replacements applied after the three independent reports; they are not a fresh validation verdict.

## Edit 1

Before:

> After the save succeeds, take a fresh clock sample and recheck the period, wallet, physical readiness, and all three selected venues through the four minutes beginning at control unlock. If this final check fails, terminate without spending or rerolling. Otherwise establish the deadline from that sample and unlock controls in the same synchronous operation.

After:

> After the save succeeds, complete the expensive period, wallet, physical-readiness, and full-window checks while controls remain locked. Prepare the validity certificate described under quest-system. The final synchronous transition samples the clocks, verifies that certificate and preparation expiry, and immediately enables control with a deadline 240 seconds after that sample. This sample defines logical control unlock. If validation fails, terminate without spending or rerolling.

## Edit 2

Before:

> Missing or inaccessible entrances are implementation defects to fix, not intended difficulty.

After:

> Missing or inaccessible entrances are implementation defects to fix, not intended difficulty.
>
> Structural validity covers owned frontage, fixed door geometry, supporting surface, and permanent clearance at the required 0.6 m exterior point. A movable vehicle, boat, train, or other temporary body occupying a structurally valid entrance is temporary occupancy, not a category-wide defect. Refuse that purchase with Entrance temporarily blocked until the current query clears; the timer continues, and targets do not reroll. Temporary obstruction of the start keeps control locked and remains subject to preparation cancellation and timeout.

## Edit 3

Before:

> Money uses integer cents. Only a genuinely absent profile initializes to $1,000.

After:

> Money uses integer cents; balance and attempt counter are nonnegative safe integers. Before Start, require both the next attempt counter and every possible captured-rule balance transition to remain safe integers. For these definitions, successful completion yields starting balance plus 3,500 cents. A profile-limit refusal preserves the valid saved record, funds, and ordinary exploration; it is distinct from a storage fault. Only a genuinely absent profile initializes to $1,000.

## Edit 4

Before:

> Use one modal owner at a time.

After:

> Use one modal owner at a time.
>
> Opening Quests first dismisses every native `:popover-open` interface and suppresses its pending/held activation. Do not restore those popovers on closing quests. Record the focus-restoration target after dismissal, using the current ordinary or map-contained quest opener; no popover action may execute after quest ownership begins.

## Edit 5

Before:

> Retain an exact pending terminal transition, keyed by run identity, until it is saved successfully.

After:

> Retain an exact pending failure-status replacement, keyed by run identity, until it is saved successfully. Pending failure persistence covers timeout, abandonment, leaving/recovery, preparation failure, destination failure, and clock failure only; never retain a rejected purchase replacement, including a rejected third purchase containing success/reward.

## Edit 6

Before:

> A transient rejected purchase is never queued for replay.

After:

> A transient rejected purchase is never queued for replay.
>
> If a third-purchase write fails, committed balance/progress stay unchanged and Retry saving cannot replay it. If the attempt subsequently expires or ends, construct its pending failure replacement from the last committed record. A successful third-purchase write is already complete terminal success; cleanup and separate position-save errors cannot queue another reward.

## Edit 7

Before:

> Keep elapsed origin, preparation expiry, rules, pending terminal transitions, and any active deadline in the retained manager; explicitly rebind environment adapters and invalidate old binding generations.

After:

> Keep elapsed origin, preparation expiry, rules, pending failure replacements, and any active deadline in the retained plain session container specified under main; recreate/rebind current manager implementations and environment adapters and invalidate old binding generations.

## Edit 8

Before:

> On successful save take a fresh world/elapsed sample, check the preparation limit, period/funds/catalog and physical readiness, and validate those same targets through four minutes from this new sample. Failure terminates without spending or rerolling. Success establishes `deadline = unlockElapsedMs + 240000` and unlocks controls synchronously.

After:

> On successful save complete expensive catalog, geometry, presentation, wallet, and schedule work while still locked. Prepare a validity certificate recording binding/state/geometry revisions and the interval of possible unlock instants for which the selected period and all three venues remain valid for a complete 240-second window. The final synchronous transition samples qualified elapsed/world clocks, checks clock health, preparation expiry, unchanged revisions/state, and membership in that interval, then immediately enables control and sets `deadline = unlockElapsedMs + 240000`. This final sample defines logical control unlock. No storage, rendering, geometry traversal, notification, or subscriber callback occurs between that sample and enabling control. A failed check terminates preparation without spending or rerolling. Frame/render delays after this transition consume playtime normally.

## Edit 9

Before:

> The first version's hours are simulated game schedules, not individually scraped real-world opening hours.

After:

> The first version's hours are simulated game schedules, not individually scraped real-world opening hours.
>
> Keep production world-hour calculation, dated timezone segmentation, fixed-preset projection, and pure clock-health comparison functions in this module. Main injects epoch/elapsed samples, the read-only townTime helper, and qualified host parameters; it owns host access and renderer synchronization, not a second calculation. Focused tests import these production functions. Supplied schedule-segment fixtures separately test schedule logic; they do not qualify device-suspension behavior.

## Edit 10

Before:

> Time-unavailable and fewer-than-three-open reasons are separate from catalog loading and confirmed frontage defects.

After:

> Time-unavailable and fewer-than-three-open reasons are separate from catalog loading and confirmed frontage defects.
>
> Remote structural resolution on streaming tiers uses current persistent frontage ownership/floor records, permanent collision records, terrain queries, and audited support metadata; distant presentation meshes need not remain attached. It certifies structural accessibility, not current temporary occupancy. Missing distant meshes prove neither accessibility nor defect. Pending required inputs report loading; a confirmed structural failure after preparation blocks the category. Before showing a local purchase action, require nearby geometry/support readiness and current revisions/dynamic-obstacle validation. Pending local readiness refuses purchase without spending or rerolling; confirmed structural loss ends an affected active attempt. The audit must establish that persistent inputs suffice or identify a scope amendment.

## Edit 11

Before:

> Resolve the player's supporting surface and require it to match the entrance's compatible continuous exterior walking surface/floor descriptor.

After:

> Resolve the support actually carrying the grounded player, including the controller's _personStanding state, and require a compatible supported exterior walking connection to the entrance. A support descriptor identifies provider, stable owning feature, support kind, floor/deck level, and geometry revision. Resolve the entrance against its audited exterior support; do not select a different overlapping surface by height alone. Geometry revision changes invalidate cached witnesses; ownership does not depend on JavaScript object identity.

## Edit 12

Before:

> Treat contact as blocked, with the endpoint 0.6 m outside the facade.

After:

> Contact with the selected supporting surface and permitted traversable steps is allowed; side, overhead, owning-building, and other obstacle contact is blocked, with the endpoint 0.6 m outside the facade.

## Edit 13

Before:

> Verify adapter behavior with real production collision geometry as well as pure injected fixtures.

After:

> Verify adapter behavior with real production collision geometry as well as pure injected fixtures.
>
> Compatibility requires a supported walking connection along the straight horizontal segment to the entrance. Equal support keys alone are insufficient; different adjacent sidewalk/pavement pieces may qualify. Trace supporting height along that segment and sweep the upright cylinder along that supported trajectory. Continuous slopes follow their support height. Steps qualify only under ordinary person walking rules without jumping, using the stationary 0.6 m step allowance without a speed bonus and pure equivalents of the walking predicates. Unsupported gaps, disconnected floors, ambiguous overlapping supports, or unavailable geometry return unresolved/refusal. This is a local approach check, not route finding. Finite point samples cannot certify clearance between samples; use support boundaries and conservative continuous collision tests.

## Edit 14

Before:

> These queries do not grant ordinary teleport permission or require a new navigation platform.

After:

> These queries do not grant ordinary teleport permission or require a new navigation platform.
>
> Build the read-only queries from current person collision sources: static/current colliders and buildingContact, movable parked-body colliders, loose boats from looseBoats, the player's own car/trailer, and visible train-car solids checked by trainStrike. Main supplies any additional current person-obstacle providers used outside the controller; the audit verifies complete coverage. Apply current person-mode exclusions for fallen/non-solid objects and legitimate supporting surfaces, preserving vertical bounds and polygon/OBB conventions. Do not apply car/helicopter exemptions. Purchase validation must not invoke movement resolution, meetBoats, meetOwnCar, trainStrike, collision callbacks, ownership operations, or mutating step handlers. Extract pure shape/predicate calculations in this scoped file; unresolved provider geometry refuses purchase. Compare production queries against actual person collision sources, including slopes and steps.

## Edit 15

Before:

> For Now, sample epoch milliseconds once per operation,

After:

> Use the production pure clock functions in shop-hours.js for the calculations below; do not duplicate their math in main. For Now, sample epoch milliseconds once per operation,

## Edit 16

Before:

> Retain the profile/manager once per page through hot(import.meta).keep.

After:

> Retain a stable plain session container with `hot(import.meta).keep('questSessionV1', () => ({}), { lasting: true })`, with a stable factory and no changing inputs/from dependencies. The container owns committed profile data, run state, immutable rules, deadlines, clock-health baselines, binding generation, and pending failure persistence. Recreate/rebind current module implementations and environment adapters to that data after every edit; do not retain obsolete implementation closures. Reattachment performs neither initialization nor startup recovery. Ordinary keep factory/dependency matching alone is insufficient; test actual Lamp edits to main, manager, profile, and definitions during preparation and active play.

## Edit 17

Before:

> After successful saving, take the final world/elapsed sample, recheck preparation expiry, period/funds/catalog/physical readiness and those selected venues for four minutes from this sample, set the matching deadline, and unlock synchronously.

After:

> After successful saving, complete expensive checks and build the manager's validity certificate while locked. Use its final sampled transition to verify clock health, preparation expiry, revisions/state, and the certified full-window interval, then immediately enable control with the matching deadline. Do not perform expensive checks or call presentation subscribers between that sample and control unlock.

## Edit 18

Before:

> retains the exact pending terminal replacement, and disables new money actions

After:

> retains the exact pending failure-status replacement, and disables new money actions

## Edit 19

Before:

> On panel open, save focus/interface state, suspend map input/modal ownership if necessary,

After:

> On panel open, first dismiss native popovers through main's closePopovers operation and suppress their pending/held activation, then save focus/interface state using the current quest opener, suspend map input/modal ownership if necessary,

## Edit 20

Before:

> UI callbacks request validated manager operations; they never edit balance or choose replacement venues.

After:

> UI callbacks request validated manager operations; they never edit balance or choose replacement venues.
>
> Bind the quest-owned contextual touch purchase button through semantic click only. Ordinary taps, keyboard activation, and assistive-technology activation all request the same validated purchase operation. Do not also purchase on pointerdown. Hide/disable it unless a selected open entrance qualifies and world input is owned; fresh-input rules still suppress held/repeated actions.

## Edit 21

Before:

> **What changes:** Reuse the existing fresh-pointer contextual get-in/out button for Buy coffee — $5 or Buy drink — $5, with a cup icon and accurate accessibility label. Hide/disable it while restricted when no selected open entrance qualifies. Route both labels into the same getInOrOut validation, with no second purchase path. Respect map/panel input suspension, preserve held movement/jump behavior, and restore normal labels/availability at cleanup.

After:

> **What changes:** Add a scoped suppression API to hide/disable the existing contextual transport action and prevent its pointerdown callback during preparation/active quests. Use the quest-owned semantic click-only purchase button bound by quest-ui/main instead, labelled Buy coffee — $5 or Buy drink — $5 with a cup icon. All keyboard/controller/touch purchase requests share the manager's validated operation. Respect map/panel input suspension, preserve held movement/jump behavior, and restore the ordinary transport control at cleanup. One tap must produce one purchase request; no parallel pointerdown purchase path remains.

## Edit 22

Before:

> Add a cup symbol to the existing SVG sprite.

After:

> Add a quest-owned contextual `<button type="button">` for touch purchasing with an accurate accessible label, and a cup symbol to the existing SVG sprite.

## Edit 23

Before:

> Browser/preview adapter agreement and false/throw-no-mutation semantics require host integration evidence in addition to injected profile tests.

After:

> Browser/preview adapter agreement and false/throw-no-mutation semantics require host integration evidence in addition to injected profile tests.
>
> Test safe-integer balance/counter exhaustion, including a valid balance whose possible completion reward overflows; refuse Start with a profile-limit reason and preserve the record. Test a failed third-purchase write followed by Retry saving, then expiry/failure reconciliation: never replay its rejected success/reward, and construct pending failure from committed progress only.

## Edit 24

Before:

> these can be tested with injected adapter fixtures and read-only clock helpers without importing the browser main module.

After:

> test the actual exported production clock calculations from shop-hours.js with injected samples/read-only townTime, separately from schedule segment fixtures, without importing browser main.

## Edit 25

Before:

> Host suspension qualification remains a required integration check.

After:

> Host suspension qualification remains a required integration check.
>
> Exercise actual hot module edits rather than only fake reattachment: verify lasting plain session data survives factory/dependency changes while current implementations replace old closures. Advance clocks during expensive activation checks and assert that the final certificate/sample transition both respects the 60-second limit and grants exactly 240 seconds. Test native-popover dismissal and click-only touch activation via tap, keyboard, and assistive activation, with no duplicate pointerdown request.

## Edit 26

Before:

> final readiness after displacement/incapacitation.

After:

> final readiness after displacement/incapacitation.
>
> Add fixtures for adjacent compatible support pieces, equal keys with disconnected supports, overlapping floors, continuous slopes, permitted stationary steps, excessive steps, unsupported gaps, support contact versus side/overhead collision, temporary occupancy versus permanent structural defects, and remote unloaded meshes versus pending local geometry. Check geometry-revision invalidation and actual production query coverage for every person collision provider.

## Edit 27

Before:

> These checks are outstanding until their actual results are recorded; describing them here does not qualify a host or validate a catalog.

After:

> These checks are outstanding until their actual results are recorded; describing them here does not qualify a host or validate a catalog.
>
> **Outstanding evidence and decisions:** No physical catalog counts/grouping overrides, authoritative entrance ledger, bounded spawn coordinates/heading/support proof, qualified elapsed source/tolerance, or browser/Lamp storage qualification results have been established. Raw 39/23 sign counts and the address triple remain source facts only. Implementation owns collection of observed results and correction ownership; the product owner must resolve the host-policy choices below before readiness can be declared.
>
> Browser visits, reloads, and tabs within the same game storage context share the wallet; concurrent-tab reconciliation remains unsupported. Different projects/installations require separate host storage contexts; do not change the checked-in key to manufacture isolation. Lamp preview policy remains undecided: whether each new preview play gets an isolated wallet or shares a project-persistent wallet, and which reloads/instances share that context. The minimum release host set also remains undecided: qualified browser alone or both browser and Lamp preview. Each supported host must qualify both full and streaming tiers where offered. Until those choices and host measurements are recorded, do not claim either interpretation is satisfied. Unsupported hosts must show a quest-unavailable reason.

## Edit 28

Before:

> A version-one record contains a safe-integer cent balance, monotonically increasing attempt counter,

After:

> A version-one record contains a nonnegative safe-integer cent balance, nonnegative safe-integer monotonically increasing attempt counter,

## Edit 29

Before:

> while preserving the hot manager, frozen rules, clock origin, and pending terminal transition;

After:

> while preserving the plain hot session data, frozen rules, clock origin, and pending failure-status replacement;

## Edit 30

Before:

> another attempt/activity, split screen, catalog loading, catalog fault, or storage fault.

After:

> another attempt/activity, split screen, catalog loading, catalog fault, profile arithmetic limit, or storage fault.

## Edit 31

Before:

> Style the discreet toolbar, wallet, two cards, active progress/timer,

After:

> Style the discreet toolbar, wallet, two cards, quest-owned contextual touch purchase button, active progress/timer,
