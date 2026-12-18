# Round 4 applied text changes

Date: 2026-12-17. Applied after all three initial independent reports and the report-based recommendation phase. Exact old/new passages are preserved; the initial verdicts remain historical.

## Edit 1

Before:

> Build complete cafe/bar source groups from the loaded geography/sign list and shop-type data passed by main before applying the radius.

After:

> Build complete cafe/bar source groups from the loaded geography/sign list and shop-type data passed by main before applying the radius.
>
> Name normalization is exactly String(name).normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' '). Use JavaScript locale-independent lowercase, not locale-specific lowercasing or Unicode case folding. Preserve punctuation and accents; retain original display spelling separately. Exact fixtures: "  CAFÉ\tZola  " becomes "café zola"; "Cafe\u0301 Zola" becomes "café zola"; "ＣＡＦＥ" becomes "cafe"; "Conor O’Neill’s" becomes "conor o’neill’s". Thus café differs from cafe and straight versus curly apostrophes remain distinct. Nonstring display names are invalid raw source data; the String conversion only states the normalization operation completely.

## Edit 2

Before:

> Stable destination identity combines category, normalized name, and canonical x/z rounded by JavaScript `Math.round` to metres.

After:

> Quest IDs are coffee-run and bar-run. Destination identity is the exact JSON.stringify string of ["drink-destination",1,category,normalizedName,Math.round(canonicalX),Math.round(canonicalZ)]. JSON supplies escaping and versioning; Math.round negative zero serializes canonically as zero. For the current TeaHaus group the exact ID is ["drink-destination",1,"cafe","teahaus",107,-312].

## Edit 3

Before:

> Historical destination IDs must be well-formed archival IDs, not necessarily present in the current catalog.

After:

> Historical destination IDs must be well-formed archival IDs, not necessarily present in the current catalog.
>
> Archival destination validation parses exactly the six-element tuple ["drink-destination",1,category,normalizedName,roundedX,roundedZ], requires the literal tag/version, category cafe or bar, a nonempty string already equal to the specified normalization, and safe-integer coordinates. JSON.stringify of the parsed tuple must equal the original ID string, rejecting alternative whitespace/escaping/number encodings. Validate without current geography membership. Targets of coffee-run must be cafe IDs and targets of bar-run must be bar IDs. Unknown identity versions are invalid saved data.
>
> Run identity is the exact JSON.stringify string of ["drink-attempt",1,attemptCounter]. Its positive safe-integer counter must equal the profile counter. The initialized profile has counter zero and no attempt; after a committed Start the current/last attempt remains present and matches that counter. Only a successfully committed preparing write increments it. A failed initial preparing write preserves the prior counter and prior attempt exactly. Cold storage deletion starts a new local history under the already documented limitation; run IDs are not global account identifiers.

## Edit 4

Before:

> There is no route balancing or time extension.

After:

> There is no route balancing or time extension.
>
> Sort qualifying destinations by stable destination ID in locale-independent code-unit order. Select three using partial Fisher–Yates: at positions i = 0, 1, 2, consume one injected random sample r, choose j = i + Math.floor(r * (N - i)), swap entries i/j, and select entry i. Production random supplies 24-bit q / 16777216 with 0 <= q < 16777216; its small finite quantization bias for other pool sizes is accepted. Under an ideal uniform source the ordered triples are uniform; exact equal probabilities from finite source values are not promised. Reject nonfinite samples or values outside [0,1) as preparation_failed without further draws; use no random-sort comparator, route weights, or extra draws. Selection occurs once per attempt after readiness.

## Edit 5

Before:

> Only one attempt may prepare/run at once.

After:

> Only one attempt may prepare/run at once.
>
> Failure of the initial preparing write or activation write immediately ends in-memory preparation with preparation_failed, invalidates pending work, releases controls, and blocks money actions. Retry saving never resumes that preparation. If the initial write failed, no attempt/counter increment was committed: preserve the previous profile and queue no failed-attempt replacement. If preparing was committed but activation failed, construct the exact pending failure from that committed preparing record with zero targets/purchases and its committed counter; never copy rejected activation targets. Retry saving validates and successfully persists the previous profile or exact pending failure respectively. A later attempt requires a fresh explicit Start and a new draw; this does not revive or extend the failed run.

## Edit 6

Before:

> A failed write leaves the last committed money/progress unchanged and returns an actionable error.

After:

> A failed write leaves the last committed money/progress unchanged and returns an actionable error.
>
> For failed initial preparation/activation writes use the manager's fail-fast policy below, rather than retaining a resumable locked preparation. Counter advancement and pending failure shape follow the last committed record only.

## Edit 7

Before:

> The 2,000 ms threshold is the selected policy, not an unchosen measurement.

After:

> The 2,000 ms threshold is the selected policy, not an unchosen measurement.
>
> A clock fault terminates any unfinished attempt with clock_changed and retires that attempt's origins/deadline permanently. Once terminal control cleanup and any pending profile-failure reconciliation have completed, a fresh explicit Start creates fresh epoch/performance origins, performance.timeOrigin, zero bias, and initial samples before capturing its new preparation expiry. This also recovers an idle baseline discontinuity without reloading. Never rebaseline an unfinished attempt, during hot reattachment, or as part of Retry saving. Storage conflicts/pending failure still block Start; new clock origins cannot clear them. Idle availability probes check current API/read capability, not the already retired baseline, so an old rollback does not disable quests until wall time catches up.

## Edit 8

Before:

> Validate the attempt, objective, current opening status, proximity, and funds and prepare the complete replacement record before saving a purchase. Perform one final monotonic deadline check immediately before the synchronous whole-record write, with no asynchronous yield or other input handling between that check and the write. A purchase admitted strictly before the deadline succeeds if its save succeeds, even if the storage call returns after the deadline. Admission at or after the deadline fails without spending. Commit the new balance and objective together before acknowledging it. The third purchase saves its $5 deduction, terminal success, and $50 reward together, preventing duplicate charges/rewards from repeated input or interrupted writes. A failed write acknowledges nothing; do not compensate a successful write merely because it returned after expiry. No entry payment, separate quest wallet, reserved budget, or meter state is introduced.

After:

> Validate the attempt/objective, geometry, and funds, prepare the complete replacement record, and finish the expected-record storage reread/comparison first. Then sample the elapsed/world adapters once and require healthy clocks, elapsed strictly before the deadline, and the selected venue open at that same sampled world instant using the current schedule and frozen representative opening identity. These final pure predicates and the immediately following synchronous whole-record write form the admission boundary. No further storage read, geometry traversal, await, notification, or unrelated callback occurs between that sample and write. A closure during earlier synchronous validation/raw reading refuses payment without spending. Successful admission/write counts if the write returns after closure or deadline. A false/throw write acknowledges no purchase. The third purchase atomically saves its $5 deduction, success, and $50 reward, preventing repeat charges/rewards.

## Edit 9

Before:

> The admission check and write form one synchronous transaction, so timeout handling cannot interleave with it.

After:

> The final same-sample deadline/current-opening predicates and write form one synchronous transaction, so timeout handling cannot interleave. Admission uses the current schedule, not an opening sample from earlier validation.

## Edit 10

Before:

> Prepare and validate the replacement before the manager's final admission check, then execute the synchronous write immediately after that check without yielding or invoking unrelated callbacks.

After:

> Prepare/validate the replacement and finish the expected-record storage comparison before the manager's final same-sample deadline/current-opening admission check, then write immediately without yielding or invoking unrelated callbacks.

## Edit 11

Before:

> Check expiry before frame-driven input, on focus/visibility return, and inside every purchase operation. Display nonnegative ceiling seconds remaining. After purchase validation and replacement-record preparation, sample the monotonic clock immediately before its synchronous save. Admission at or past the deadline fails without spending; earlier admission wins only if that save succeeds, even when it returns after expiry. Process no expiry/input callback inside this transaction. A currently closed venue cannot accept payment. A changed/removed destination cannot silently reroll itself; report the defect and end without extra spending if it cannot be resolved.

After:

> Check expiry before frame-driven input, on focus/visibility return, and inside every purchase. Display nonnegative ceiling seconds remaining. After validation, replacement construction, and raw storage comparison, take the final elapsed/world sample, derive its world hour with the shared production clock helper, and synchronously evaluate clock health, deadline, and current opening against that sample. The next operation is the synchronous whole-record write. Admission at/past expiry or while closed refuses without spending; earlier open admission wins only if saving succeeds, including a return after closure/expiry. No input/expiry callbacks interleave. Only unfinished targets require current entrance resolution; a confirmed missing/changed unfinished destination ends the run without rerolling.

## Edit 12

Before:

> The final purchase admission check and synchronous profile save must run without a promise boundary or another input/expiry callback between them.

After:

> Finish the storage reread/comparison before the final elapsed/world admission sample. Its deadline/current-opening predicates and synchronous profile save run without a promise boundary, another read, or any input/expiry callback between them.

## Edit 13

Before:

> Each selected objective freezes its representative source/owned-bay identity, opening identity, doorway/standing point, search cell, and broad label for that attempt.

After:

> Each selected objective freezes its representative source/owned-bay identity, opening identity, doorway/standing point, search cell, and broad label for that attempt. Entrance continuity/current resolution applies only to unfinished objectives. Purchased objectives keep committed IDs/progress and frozen display metadata; later movement, removal, or rebuilding of their doors cannot fail the attempt.

## Edit 14

Before:

> A changed representative/opening identity or larger doorway/standing-point movement ends the run with destination_unavailable,

After:

> For an unfinished objective, a changed representative/opening identity or larger doorway/standing-point movement ends the run with destination_unavailable,

## Edit 15

Before:

> Active objectives follow the frozen representative/opening/position continuity rule above; an unresolvable or materially changed active destination ends the attempt without rerolling.

After:

> Unfinished active objectives follow the frozen continuity rule above; confirmed missing or materially changed replacement data ends the attempt without rerolling. Pending replacement data is loading, not a confirmed defect; completed objectives never need to resolve again.

## Edit 16

Before:

> Page-hide and terminal transitions also invalidate activation work.

After:

> Page-hide and terminal transitions also invalidate activation work.
>
> During hot catalog/frontage rebuilding, retain a playing attempt, its original advancing deadline, frozen objective display/search cells, and travel restrictions. Pending required replacement inputs/readiness are catalog_loading: keep walking, maps/panel and Abandon available, but disable purchases until the unfinished structural entrances are revalidated against the current generation. Hide local markers lacking current validation. Successful completed building/readiness work rebinds unchanged unfinished entrances; settled missing/structurally invalid/identity-changed/moved unfinished entrances cause destination_unavailable. A defect in an unrelated or already purchased venue disables future Starts for that category but does not fail this run. Nearby streamed presentation loss is local_loading for the affected purchase only, not a demand to attach every distant target mesh. Neither kind of loading pauses/resets the deadline or grants a grace period; preparation continues under its original 60-second limit.

## Edit 17

Before:

> Update availability without requiring a reload.

After:

> Update availability without requiring a reload.
>
> Include explicit environment states and recovery: clock_unavailable means missing APIs, read exceptions, or nonfinite current samples; display Clock unavailable and probe again on normal availability refresh/focus return. A retired baseline discontinuity is recoverable by fresh Start after cleanup/reconciliation, not a permanent capability fault. catalog_loading means required source/frontage work is pending and refreshes on completion/rebuild/focus; catalog_fault means settled invalid source/structural metadata and clears only after corrected inputs rebuild successfully. local_loading/local_fault mean pending/failed nearby presentation readiness, disable that purchase without spending or pausing, and retry the existing readiness operation on normal nearby refresh/focus return. A settled structural entrance defect uses catalog_fault/destination_unavailable, not an endless local retry. Storage recovery remains Retry saving only. No environment retry automatically starts a quest, refills money, changes targets, or changes time.

## Edit 18

Before:

> Choose the first valid point; no valid point is explicit unsafe_spawn failure.

After:

> First compute structural candidates ignoring temporary bodies in the prescribed order. No structurally valid point is unsafe_spawn failure. Otherwise choose the first structurally valid candidate currently clear of temporary bodies. If all are temporarily occupied, remain preparing with Start temporarily blocked, retain the existing expiry, and rescan at most once per 250 ms of elapsed time during preparation frames and on readiness/focus return. Take one fresh nearby obstacle snapshot per scan, then test the candidate grid against it; retain no cross-scan clearance proof. Abandon/timeout remain effective, and no placement occurs before a live-clear point is found.

## Edit 19

Before:

> Hot restoration retains person mode and the original selected time preset without rewinding Now;

After:

> Before initial-placement-done, hot restoration preserves the current transport mode/location and replaces readiness bindings without placing the player. After initial placement, it preserves retained person state and never restores an earlier transport snapshot or repeats initial placement. In either case it preserves the original selected time preset without rewinding Now;

## Edit 20

Before:

> and street-aware ride height using the same streetDeckTop/groundHeight branch as traffic.js.

After:

> and current body height. Use finite v.ay when present; otherwise a grounded body uses the existing streetDeckTop/groundHeight ride-height branch. A nonfinite supplied v.ay, or an airborne v.air body with no reliable v.ay, makes the affected query unavailable instead of projecting it onto the road.

## Edit 21

Before:

> from ride height minus 0.30 m to plus 3 m for cars or 4 m for buses.

After:

> from that current base minus 0.30 m to plus 3 m for cars or 4 m for buses.

## Edit 22

Before:

> Exercise synchronous write success, false result, and thrown errors.

After:

> Exercise synchronous write success, false result, and thrown errors.
>
> Test failed initial preparing write versus failed activation after a committed preparing record: controls release immediately, counters/old attempts remain exact, rejected targets never enter pending failure, and Retry saving cannot resume preparation. Test canonical destination/run tuple parsing and reserialization, category/quest matching, unknown versions, malformed names/numbers/escaping, removed historical destinations, counter-zero/no-attempt initialization, and exact committed counter/run correspondence.

## Edit 23

Before:

> World presets may be frozen while elapsed deadlines still expire.

After:

> World presets may be frozen while elapsed deadlines still expire.
>
> Advance Now during synchronous geometry validation and raw storage reading so a currently open edited schedule closes before final admission: refuse with no write despite remaining quest time. Separately admit while open and let a successful save return after closing; acknowledge once without compensating writes. Test clock rollback/reset followed by cleanup, failed/retried terminal persistence, and a fresh explicit Start with new origins; it must never revive the previous run, bypass reconciliation, or rebase a live attempt.

## Edit 24

Before:

> Test category-local catalog faults, catalog loading, and a defect discovered at activation without silently dropping a venue.

After:

> Test category-local catalog faults, catalog loading, and a defect discovered at activation without silently dropping a venue.
>
> Exercise multi-frame active rebuilds: deadlines/restrictions persist, stale purchases and unvalidated markers refuse/hide, readiness success rebinds unchanged unfinished targets, and confirmed unfinished defects fail. Move/remove a completed target or an unrelated venue and preserve committed progress/current run. Cover clock capability faults versus retired-baseline discontinuity, loading versus settled category/local faults, and their automatic refresh/focus recovery triggers.

## Edit 25

Before:

> no-valid-point failure, and recheck after displacement/incapacitation.

After:

> no-valid-point failure, and recheck after displacement/incapacitation.
>
> Separately test no structural spawn candidate versus all valid candidates temporarily occupied, clearance on a later 250 ms scan, unchanged preparation expiry, timeout/Abandon, and hot reattachment before/after initial placement with the correct transport/foot state. Test grounded overpass traffic versus airborne v.ay and invalid height. Fisher–Yates fixtures pin zero/intermediate/near-one samples, exact three-draw consumption, no duplicates, sorted input independence, and invalid-sample failure.

## Edit 26

Before:

> An unresolved entrance in any intended in-radius venue blocks its category's whole quest, even when that venue is currently closed;

After:

> A confirmed structural entrance defect in any intended in-radius venue blocks new Starts for its category, even when that venue is currently closed;

## Edit 27

Before:

> any confirmed in-radius entrance defect blocks that category's quest, without disabling the other category.

After:

> any confirmed in-radius entrance defect blocks new Starts for that category, without disabling the other category.

## Edit 28

Before:

> any missing/inaccessible intended entrance blocks the affected category's entire quest until repaired.

After:

> any missing/inaccessible intended entrance blocks new Starts for the affected category until repaired.

## Edit 29

Before:

> a confirmed defect blocks its category even if the defective venue is closed.

After:

> a confirmed defect blocks new Starts for its category even if the defective venue is closed.

## Edit 30

Before:

> catalog fault, profile arithmetic limit, or storage fault.

After:

> catalog fault, profile arithmetic limit, clock capability/read fault, unsupported adapter, or storage fault.

## Edit 31

Before:

> No structurally valid point is unsafe_spawn failure.

After:

> After all required structural inputs are ready, no structurally valid point is unsafe_spawn failure; pending required inputs remain loading.

## Edit 32

Before:

> a single confirmed unresolved entrance disables its category's whole quest even while that venue is closed,

After:

> a single confirmed unresolved entrance blocks new Starts for its category even while that venue is closed (an already-playing attempt fails only if that entrance belongs to one of its unfinished objectives),

## Edit 33

Before:

> Add NFKC/case/whitespace/punctuation/accent normalization fixtures,

After:

> Add the exact normalization fixtures specified under drink-quests.js, including preserved punctuation/accents and café versus cafe distinctness,
