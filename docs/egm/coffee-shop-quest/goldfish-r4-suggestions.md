# Round 4 report-based suggestions

The existing C session received the three completed round-4 reports after its independent initial verdict. Its full recommendation response follows. This is report-based synthesis, not a fresh independent review.

1. **Preparation persistence failures — C1**
   Add under `quest-system.js` and reference from `quest-profile.js`:

   > Failure of either the initial preparing write or activation write immediately ends preparation with `preparation_failed`, invalidates pending work, releases controls, and blocks money actions. Retry saving never resumes that preparation. If the initial write failed, no attempt or counter increment was committed: retain the previous profile exactly and queue no failed-attempt replacement. If preparing was committed but activation failed, construct the pending failure from that committed preparing record, with zero targets/purchases and its committed counter. Never copy the rejected activation’s targets into this failure record. Retry saving validates and persists the previous profile or exact pending failure, respectively; another attempt requires a fresh explicit Start.

2. **Clock recovery and unavailable states — B1, B6, C2**
   Add under `shop-hours.js`, `main.js`, and `quest-ui.js`:

   > A clock fault ends an unfinished attempt with `clock_changed`. Its original origins/deadline remain associated with that terminal attempt and can never resume. After terminal control cleanup and successful reconciliation of any pending profile failure, a fresh explicit Start may establish new clock origins, performance.timeOrigin, zero bias, and initial samples before capturing the new preparation expiry. This also permits recovery from an idle clock discontinuity. Rebaselining never occurs during preparation, active play, hot reattachment, or Retry saving.
   >
   > Availability distinguishes clock capability/read failure from a detected discontinuity in the previous baseline. Missing APIs, exceptions, or nonfinite current samples disable Start with “Clock unavailable”; normal availability refresh and focus return retry the capability/read probe. Once current samples are usable, a previously detected discontinuity permits a fresh Start with the rebaseline above. Storage reconciliation remains a prerequisite. UI must explain these states independently of storage errors.

3. **Persistent identity contract — B3, B4, C3, C4**
   Replace the normalization/identity descriptions in `drink-quests.js` and extend profile validation:

   > Normalize names using exactly `String(name).normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')`. Use JavaScript’s locale-independent `toLowerCase`, preserving punctuation and accents. Examples: `"  CAFÉ\tZola  "` → `"café zola"`; `"Cafe\u0301 Zola"` → `"café zola"`; `"ＣＡＦＥ"` → `"cafe"`; `"Conor O’Neill’s"` → `"conor o’neill’s"`. `"café"` differs from `"cafe"`, and straight and curly apostrophes remain distinct.
   >
   > Quest IDs are `coffee-run` and `bar-run`. A destination ID is the string returned by `JSON.stringify(["drink-destination",1,category,normalizedName,Math.round(originalX),Math.round(originalZ)])`. This JSON tuple supplies delimiter escaping and versioning.
   >
   > Archival validation parses exactly that six-element tuple, requires the literal tag/version, category `cafe` or `bar`, a nonempty already-normalized name, and safe-integer coordinates; reserialization must equal the original ID string. It does not require current catalog membership. Attempt targets must match their quest’s category.
   >
   > A run ID is `JSON.stringify(["drink-attempt",1,attemptCounter])`. Its positive safe-integer counter must equal the profile counter. The initialized version-one profile has counter zero and no attempt; thereafter the current/last attempt remains present and matches the counter. Only a successfully committed preparing write increments it. Unknown identity versions or malformed/noncanonical encodings are invalid saved data.

4. **Purchase admission includes current opening — B2**
   Replace the final purchase-boundary wording consistently:

   > Finish geometry/state validation, replacement-record construction, and the expected-record storage comparison first. Then sample the elapsed/world adapters and synchronously require healthy clocks, elapsed time strictly before the deadline, and the selected venue open at that same sampled world instant using the current schedule and frozen representative opening identity. These final pure predicates and the immediate synchronous whole-record write form the admission boundary. No storage reread, geometry traversal, asynchronous yield, notification, or unrelated callback occurs between that sample and write. A venue closing during earlier validation is refused without spending. Successful admission/write remains committed if the write returns after closure or deadline.

5. **Rebuild/loading behavior and completed objectives — B5, B6, B9**
   Add beside the frozen-objective continuity rule:

   > Entrance identity and 0.01 m position continuity apply only to uncompleted objectives. Purchased objectives retain their committed IDs/progress and frozen display metadata; later movement, removal, or rebuilding of their entrances cannot fail the attempt.
   >
   > During a catalog/frontage rebuild, unresolved replacement geometry is loading until its required inputs/readiness complete. Retain an active attempt and its original advancing deadline, guidance metadata, and travel restrictions; refuse purchases while its unfinished entrances await revalidation. Walking, map/panel access, and Abandon remain available. Ready replacement data rebinds unchanged unfinished entrances; a confirmed missing, structurally invalid, identity-changed, or excessively moved unfinished entrance ends the attempt with `destination_unavailable`.
   >
   > For availability, pending terrain/frontage inputs are catalog loading; completed readiness with unusable required geometry is a catalog fault affecting the relevant category. A temporary local readiness loss refuses that interaction without spending or pausing time. Refresh these states on readiness completion, rebuilding, normal availability refresh, and focus return. Confirmed defects require corrected inputs and successful rebuilding; Retry saving addresses storage only.

6. **Spawn occupancy and hot restoration — C5, C6**
   Amend the deterministic start scan and main’s restoration wording:

   > Evaluate start candidates in the specified deterministic order with structural checks first. If no structurally valid point exists, fail `unsafe_spawn`. Otherwise choose the first structurally valid candidate currently clear of temporary bodies. If all structurally valid candidates are temporarily occupied, remain preparing with status “Start temporarily blocked” and rescan during subsequent preparation frames and readiness/focus-return checks. Preserve the existing preparation expiry; Abandon and `preparation_timeout` remain effective. Do not place the player until a live-clear candidate passes.
   >
   > Hot reattachment before `initial-placement-done` preserves the current transport mode/location and replaces readiness bindings without performing placement. Once initial placement has occurred, restoration preserves the retained foot state; subsequent readiness and the single permitted final placement follow the existing rules. Reattachment never repeats initial placement or restores an earlier transport snapshot over an already placed quest player.

7. **Moving traffic and random selection — B7, B8**
   Replace the traffic-height sentence under `controllers.js`:

   > Derive moving traffic’s current body base from finite `v.ay` when present; otherwise use the existing street-aware ride-height calculation. An airborne body lacking a reliable current height makes the affected local query unavailable rather than projecting occupancy onto the road. Use the specified conservative vertical extent from that current base. Preserve street/deck selection for grounded traffic.

   Add under destination selection:

   > Sort qualifying destinations by stable ID in locale-independent code-unit order. Select three with partial Fisher–Yates: for `i = 0,1,2`, consume one injected random sample `r`, choose `j = i + Math.floor(r * (N - i))`, swap entries `i/j`, and take entry `i`. The production source supplies 24-bit values `q / 16777216`, with `0 ≤ q < 16777216`; its finite quantization bias when the remaining count does not divide 16777216 is accepted. Invalid samples fail preparation without redrawing. Selection uses no route weighting or additional random draws.

Add focused fixtures covering these exact policies: both preparation-write failures; clock rebaseline without revival or reconciliation bypass; normalization and canonical archival/run IDs; closure during pre-admission work; multi-frame rebuilding and completed-target movement; dynamically occupied spawn clearance/timeout; hot edits before placement; airborne versus overpass traffic; and deterministic Fisher–Yates boundary samples.

No additional product choice is needed for these findings under the supplied policies.
