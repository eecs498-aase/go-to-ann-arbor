# Round 5 applied text changes

Date: 2026-12-17. Applied by Claude Code after all three initial round-5 reports returned. Exact old/new passages are preserved; each edit names the finding(s) it answers. The initial verdicts remain historical.

## Edit 1 (B1/B37)

Before:

> A single player starts outside the 7-Eleven by ONDO on South State Street and buys

After:

> A single player starts on the South State Street sidewalk outside 318 S State St, the real-world site of the 7-Eleven by ONDO, and buys

## Edit 2 (B1)

Before:

> The address record does not prove a safe spawn or a rendered 7-Eleven/ONDO sign.

After:

> The address record does not prove a safe spawn or a rendered 7-Eleven/ONDO sign; the game data has no 7-Eleven sign near the anchor, so player-facing text names the start "318 S State St".

## Edit 3 (B37)

Before:

> Both use the agreed State Street start,

After:

> Both use the State Street start,

## Edit 4 (A1/B8)

Before:

> Do not force midday or switch the player's chosen time preset to make a quest available.

After:

> Do not force midday or switch the player's chosen time preset to make a quest available. Under the business-hour presets (midday 12.5, golden 18.75, twilight 20.5, midnight 0.25) only Midday is daytime, so Golden Hour, Twilight, and Night offer only Bar Run. Coffee Run's wrong-period reason shows the business hour quests use and says to choose Midday or Now. Existing preset button labels, such as Night's 23:00, are unchanged.

## Edit 5 (B22)

Before:

> Choose only venues that are open for the entire upcoming four-minute attempt. After location readiness, project each venue's existing opening schedule across that window,

After:

> Choose only venues that are open for the entire upcoming four-minute attempt. The unlock instant is unknown at selection, so the selection window runs from the selection sample to the preparation expiry plus 240 seconds, covering every possible unlock; certification then checks the actual window. After location readiness, project each venue's existing opening schedule across that selection window,

## Edit 6 (A2/B16/B24)

Before:

> Fewer than three qualifying venues makes the quest unavailable with an explanation; do not substitute closed venues, widen the radius, or change the time.

After:

> Fewer than three qualifying venues makes the quest unavailable with an explanation; do not substitute closed venues, widen the radius, or change the time. With the existing schedules this is predictable: from about 02:20 until 06:00 fewer than three in-radius bars stay open, so neither quest is offered then, while at least 12 cafés are open from 06:00. Acceptance confirms the final counts from representative entrances. Because selection covers every possible unlock, a selected venue can close during a run only if its schedule inputs change (for example a development edit); the run continues and that objective may become unbuyable, without rerolling.

## Edit 7 (B2/B1)

Before:

> The checked-in address anchor is approximately world (598, 106);

After:

> The checked-in address anchor is approximately world (598, 106), inside the west-side building about 27.65 m from the S State St centreline. `addresses.json` stores only [x, z, number], so it records the number 318 at that point; the street comes from the nearest road record.

## Edit 8 (B37)

Before:

> The agreed student-walkable boundary is a 2 km horizontal radius from the 7-Eleven start,

After:

> The student-walkable boundary is a 2 km horizontal radius from the start address anchor,

## Edit 9 (B13/C4)

Before:

> Show all three names at activation and permit any visit order. The map and minimap show automatic fixed 200 m search squares anchored to the world grid; a square contains its venue but is not centered on it.

After:

> Show all three names, A/B/C rows, and search squares at control unlock, not at durable activation, so preparation time cannot be used for route planning; permit any visit order. The map and minimap show automatic fixed 200 m search squares anchored to the world origin: a target's cell is (Math.floor(x / 200), Math.floor(z / 200)) of its resolved standing point, and the A/B/C label is drawn at the cell centre, with several labels in one cell shown together in A/B/C order. A square contains its venue but is not centered on it.

## Edit 10 (B34/C5/B20)

Before:

> Within about 25 m, show a local doorway marker for an uncompleted selected venue.

After:

> Within 25 m horizontal distance of its resolved standing point, show a local doorway marker on the representative door of an uncompleted selected venue. Other doors of the same business (borrowed adjacent bays or non-representative duplicate signs) never show the marker or a Buy prompt, even when they render that business's look.

## Edit 11 (B34)

Before:

> Buying requires the player on foot within about 2.5 m of the correct exterior entrance,

After:

> Buying requires the player on foot within 2.5 m of the correct exterior entrance,

## Edit 12 (C8/C9/B17)

Before:

> Concurrent play remains unsupported; no lock, lease, or cross-tab reconciliation is added, and tests of stale-page refusal do not establish concurrent-write safety.

After:

> Concurrent play remains unsupported; no lock, lease, or cross-tab reconciliation is added, and tests of stale-page refusal do not establish concurrent-write safety. Opening a second copy of the game runs new-page recovery and fails the first copy's unfinished attempt. The first copy detects the change through the storage event or its next pre-write comparison, refuses money actions, and shows "Your quest save changed in another tab or window. Close the other copies, then reload." An external change during preparation or play does not end the run by itself: the deadline keeps running and purchases are refused. Retry saving cannot accept the foreign record, so the attempt ends by its deadline, Abandon, or leaving, and its failure stays pending until a reload recovers.

## Edit 13 (B37)

Before:

> This transaction boundary supersedes the earlier requirement that the storage call itself finish before the deadline.

After:

> The storage call itself need not finish before the deadline.

## Edit 14 (B19)

Before:

> A genuine reload always follows failure recovery and the game's ordinary world-time startup behavior.

After:

> A genuine reload always follows failure recovery and the game's ordinary world-time startup behavior. This includes Lamp's own fallback reload when an edit cannot run in place or a swap fails: the attempt fails as a new visit. That development-only loss is accepted. The runtime's busy() hook, which delays edits, is not used, so a running quest never holds back an edit.

## Edit 15 (B18)

Before:

> or joining split screen. Guard actions before side effects,

After:

> joining split screen; or changing the quality setting, whose existing handler reloads the page. Guard actions before side effects,

## Edit 16 (B37)

Before:

> The agreed 2 km radius covers

After:

> The 2 km radius covers

## Edit 17 (B37)

Before:

> give the agreed amount of assistance.

After:

> give the intended amount of assistance.

## Edit 18 (B37)

Before:

> Rejected by the billing clarification. Start checks the persistent balance,

After:

> Rejected: Start only checks the persistent balance,

## Edit 19 (B37)

Before:

> The original cafe-only approach was superseded by the user's explicit first-version change. Offer Coffee Run

After:

> Rejected: offer Coffee Run

## Edit 20 (B37)

Before:

> Explicitly rejected by the user's latest clarification. Select only

After:

> Rejected. Select only

## Edit 21 (B37)

Before:

> in favor of the user-approved fixed 06:00–18:00

After:

> in favor of the chosen fixed 06:00–18:00

## Edit 22 (A7)

Before:

> It is never loaded by the game.

After:

> It is never loaded by the game. Commit it with the implementation; the manifest constant embedded in drink-quests.js is the runtime copy.

## Edit 23 (C7/C8)

Before:

> Do not store a reserved quest budget, entry charge, caffeine, or drunkenness.

After:

> Do not store a reserved quest budget, entry charge, caffeine, or drunkenness.
>
> The stored JSON shape is exact, with keys in this order and no others: `{"version":1,"balanceCents":<int>,"attemptCounter":<int>,"attempt":null | {"questId":"coffee-run"|"bar-run","runId":<run identity string>,"phase":"preparing"|"active"|"succeeded"|"failed","targets":[<destination ID>...],"purchased":[<destination ID>...],"startPreset":"now"|"midday"|"golden"|"twilight"|"midnight","reason":null|<reason>}}`. `attempt` is the single current-or-last attempt; `purchased` keeps commit order; `startPreset` uses the existing data-time preset IDs. Build every record in this key order so JSON.stringify output is canonical. The expected-record comparison is exact string equality between the raw stored text and JSON.stringify of the last acknowledged (or specifically permitted pending) record. A record rewritten with different formatting or key order is a conflict.

## Edit 24 (B44)

Before:

> Historical destination IDs must be well-formed archival IDs, not necessarily present in the current catalog.

After:

> Historical destination IDs must be well-formed archival IDs, not necessarily present in the current catalog. A later profile version must read version 1 and migrate forward with one successful write. Older code meeting a newer version reports unsupported saved data and blocks money actions without overwriting it; there is no downgrade path.

## Edit 25 (B43/B45/B46)

Before:

> A purchase admitted before expiry that commits success wins under the existing synchronous transaction rule; no terminal event interleaves its write.

After:

> A purchase admitted before expiry that commits success wins under the existing synchronous transaction rule; no terminal event interleaves its write.
>
> Log each Start, activation, unlock, purchase, terminal result, refusal reason, and storage/clock fault through the runtime's existing log(). Purchases and results also show through main's existing showNotice; this version adds no new audio or rumble. Changing the device clock before Start can choose the quest period; that is accepted for this local single-player game.

## Edit 26 (C1/B7)

Before:

> Exceeding it requires a rendering-contract or file-scope amendment; do not claim exact CPU/GPU equality.

After:

> Exceeding it requires a rendering-contract or file-scope amendment; do not claim exact CPU/GPU equality. To stay inside this bound under Now, main calls setShopHour every frame with the same subminute world hour the quest uses; setShopHour only updates one share per category, so this is cheap. The existing 60-second selectTime('now') refresh still runs for lighting and the rest, but passes that same subminute hour to setShopHour so it never reverts storefronts to whole-minute precision. Fixed presets need no per-frame call.

## Edit 27 (C3/B4/B15)

Before:

> Remote catalog resolution uses retained shopBays ownership/building-floor/polygon records, current controller collider records, and terrain point queries; these source records do not require distant presentation meshes to stay attached. terrain.js exposes readiness separately from point height, so an uninitialized grid cannot masquerade as valid height zero.

After:

> Remote catalog resolution uses retained shopBays ownership/building-floor/polygon records, the persistent (non-streamed) building collider records, and terrain point queries; these source records do not require distant presentation meshes to stay attached. Colliders that exist only while streamed nearby, such as houses and yards, are not needed for remote resolution; the local purchase/placement queries check them near the player, where their absence is local_loading. terrain.js gains an exported terrainGridReady() that is true once the height grid has loaded (today groundHeight silently returns 0 before then). exteriorGroundAt reports ready only when terrainGridReady() is true and any required streamed tile is ready, so an uninitialized grid cannot masquerade as valid height zero.

## Edit 28 (C17/B35)

Before:

> Other grouped signs may have different rendered opening thresholds; they are not alternate purchase entrances.

After:

> Other grouped signs may have different rendered opening thresholds; they are not alternate purchase entrances. A non-representative member whose rendered open state differs from the representative is reported in the inspection output only. It is not a catalog defect; the marker, prompt, and opening rule follow the representative alone.

## Edit 29 (B33)

Before:

> Prefer evidence of the same physical business/entrance and building ownership over distance;

After:

> Prefer evidence of the same physical business/entrance and building ownership over distance (for this source revision the evidence is the audited group table in docs/audits/coffee-shop-quest.md; future evidence enters only as an audited override entry);

## Edit 30 (B32)

Before:

> The recorded SHA-256 is an audit reference, not a requirement to fetch or hash source text in the browser.

After:

> The recorded SHA-256 is an audit reference, not a requirement to fetch or hash source text in the browser. Its rawTypes is the parsed Web/data/shop-types.json object. The manifest is keyed by sign index, so adding or removing any sign anywhere, even an unrelated business, intentionally disables both catalogs with catalog_fault until the embedded manifest, audit inventory, group table, and 38/23 group counts are regenerated by the derivation above and re-reviewed. Whoever changes the generated geography owns that regeneration.

## Edit 31 (B37/B21)

Before:

> This bounded offset search is an explicit refinement of the old exact-0.6 m rule and never changes the representative door or drops a venue.

After:

> This bounded offset search replaces a single fixed 0.6 m offset and never changes the representative door or drops a venue. A structurally valid standing point also needs reachClear from it to a point 0.05 m outside the door centre along the outward normal, both 0.90 m above their own bases and ignoring the owning facade wall, so a post or wall between them rejects that offset.

## Edit 32 (C6/B25)

Before:

> vertical difference at most 1.5 m to the standing point, and the exterior facade side.

After:

> vertical difference at most 1.5 m to the standing point, and the exterior facade side, meaning (player x/z − door-centre x/z) · outward normal > 0. These combine with the local adapter's 0.30 m exterior-level checks below; all must pass, and the 0.30 m checks are the tighter ones in practice.

## Edit 33 (B26)

Before:

> without shoving or claiming bodies.

After:

> without shoving or claiming bodies. Only bodies with controller collision records or the listed dynamic snapshots count; NPC pedestrians, animals, decorative props, and anything else without a collision record are ignored. A permanent collider such as fixed street furniture in front of a door is structural: the bounded offset search tries the next offset, and if none passes the venue is a catalog defect.

## Edit 34 (C13/B5)

Before:

> Main supplies the nearest S State St road polyline and width through the existing road records.

After:

> Main supplies the nearest S State St road polyline and width through the existing GEO.roads records, whose second field is the full road width; half-width is that value / 2 (5.5 m for the nearest segment today).

## Edit 35 (C13/B5)

Before:

> road half-width plus the 4.6 m sidewalk band minus 0.48 m.

After:

> road half-width plus the sidewalk band minus 0.48 m, where the band is GEO.frame.sidewalk (4.6 m).

## Edit 36 (A3)

Before:

> Face along the segment toward decreasing world z,

After:

> Face along the segment toward decreasing world z (world z increases southward, so this faces north),

## Edit 37 (B3)

Before:

> Main supplies active, unclaimed moving-traffic snapshots from trafficSystem.cars/buses: x/z, yaw plus yawOffset, half/halfWidth, and current body height. Use finite v.ay when present; otherwise a grounded body uses the existing streetDeckTop/groundHeight ride-height branch. A nonfinite supplied v.ay, or an airborne v.air body with no reliable v.ay, makes the affected query unavailable instead of projecting it onto the road.

After:

> Main supplies active, unclaimed moving-traffic snapshots from the public trafficSystem.cars/buses arrays: x/z, yaw plus yawOffset, half-length as the larger finite value of v.half and v.halfL, half-width from v.halfWidth (1.0 m if absent), and current body height. rideHeight and readTrafficBody are private to createTrafficSystem and cannot be imported; main reimplements the same read-only height rule. v.ay null or undefined means grounded: use the streetDeckTop/groundHeight ride-height branch. A finite numeric v.ay is the body base. A numeric but nonfinite v.ay, or a v.air body whose v.ay is null, makes the affected query unavailable instead of projecting it onto the road.

## Edit 38 (A5)

Before:

> Preserve the first Lamp runtime import and obtain its random source for selection.

After:

> Keep main.js's existing import of ../lamp-game.js first, so the runtime installs before other modules read its clock or random numbers, and obtain its random source for selection.

## Edit 39 (C2)

Before:

> take townTime('now', ms).hour, and add the same sample's fractional minute;

After:

> take townTime('now', ms).hour, which already includes whole minutes, and add the same sample's seconds within the minute as hours, (((ms % 60000) + 60000) % 60000) / 3600000 (America/Detroit offsets are whole minutes, so this equals local seconds);

## Edit 40 (C10/B6)

Before:

> Host/OS measurements verify this implementation before release rather than choosing the algorithm later.

After:

> Host/OS measurements verify this implementation before release rather than choosing the algorithm later. lamp-game.js tells game code not to read the clock or localStorage itself; this feature deliberately does both, because load() cannot tell an absent wallet from an unreadable one and frame.dt stops in background tabs, so neither can enforce the deadline. Writes still go through save(). In Lamp's preview the runtime sets the clock before other code reads it, so preview elapsed time is whatever that host supplies; this is one reason preview stays an optional, separately qualified host.

## Edit 41 (C14)

Before:

> Route buttons and manual shortcuts through requestTimePreset,

After:

> Route the [data-time] buttons, reached by mouse, touch, or controller toolbar focus, through requestTimePreset (there is no keyboard time shortcut today; any later one must use the same path),

## Edit 42 (C14)

Before:

> manual time-button/shortcut requests,

After:

> manual [data-time] button requests,

## Edit 43 (C16)

Before:

> Refresh quest-card availability as world time advances.

After:

> Refresh quest-card availability at most once per second of elapsed time while the toolbar or panel is shown, and immediately on focus return, time preset change, catalog/frontage rebuild, and storage state change.

## Edit 44 (B18/B27/B28)

Before:

> Guard map onTeleport before it can call toFishingSpot.

After:

> Guard map onTeleport before it can call toFishingSpot. Refuse the quality buttons during preparation and active play, since their handler reloads the page, with a notice that quality can change after the quest. Outside a quest, resetGame and goToStart keep their current behavior and never touch the wallet. The teleportActiveTo guard applies to ordinary callers; existing internal callers map as follows: hot restorePlace/startFrom use the authorized restoration operation, split-screen callers cannot run because split screen is refused, and the vehicle-exit fallback runs only inside the quest placement authorization because vehicle entry is refused during play.

## Edit 45 (C15)

Before:

> Show each card's day/night hours, Start/Retry,

After:

> Show each card's day/night hours, Start/Retry (Retry is the same Start action relabelled after that card's previous attempt ended; it runs every Start check and makes a fresh draw),

## Edit 46 (C18)

Before:

> Own and remove these bindings and restore inert/modal attributes on teardown, including hot edits.

After:

> Own and remove these bindings and restore inert/modal attributes on teardown, including hot edits. Main creates the UI with createQuestUI(deps); deps supplies the manager's request/subscribe operations, the ordinary and map-contained opener elements, main's closePopovers, the map's suspend/restore input-and-modal-ownership operations, and the shared input-ownership setter. quest-ui returns { open, close, dispose } and imports no main internals.

## Edit 47 (B41)

Before:

> Announce important state transitions and save-retry outcomes without announcing each timer animation frame.

After:

> Announce important state transitions and save-retry outcomes without announcing each timer animation frame; announce remaining time at 60, 30, and 10 seconds and the result. The fixed limit is essential to this real-time challenge, so no extension control is offered.

## Edit 48 (C12/B30)

Before:

> Restrict loading to quest-profile.js, quest-system.js, shop-hours.js, drink-quests.js, and the explicitly referenced read-only building-collision.js and town-clock.js;

After:

> Restrict loading to quest-profile.js, quest-system.js, shop-hours.js, drink-quests.js, and the explicitly referenced read-only building-collision.js, town-clock.js, and data-only city-geodata.js; tests read the two JSON data files with fs and JSON.parse;

## Edit 49 (B31)

Before:

> Run the focused tests with Node's built-in runner and ES-module default:

After:

> Run the focused tests with Node 22 or later, using its built-in runner and ES-module default:

## Edit 50 (B29)

Before:

> **What changes:** Inject controllable elapsed/world clocks,

After:

> Node scope for all three test files: Node tests load only the loader-allowed modules. Any check in these sections that names the running game, actual hot module edits, DOM/popover/touch/assistive activation, controller View routing, or production terrain streaming is a running-game acceptance check recorded in the verification ledger, not a Node test.
>
> **What changes:** Inject controllable elapsed/world clocks,

## Edit 51 (C11)

Before:

> No automatic preview detection through __lampLive is assumed, since the checked-in runtime exposes it in ordinary browser play too.

After:

> No automatic preview detection through __lampLive is assumed, since the checked-in runtime exposes it in ordinary browser play too. Because nothing in scope can detect per-play preview storage, today's preview runs the ordinary adapter against whatever storage that host provides, so quests there may see a per-play wallet. That preview is unsupported and makes no release claim; it is not detected and disabled. A preview-specific adapter needs a scope amendment.

## Edit 52 (B37)

Before:

>  The separate peanuts drafts are not a prerequisite.

After:

> (deleted)

## Edit 53 (B14)

Before:

> The four-minute deadline begins at control unlock; a persisted active record awaiting unlock accepts no purchases and is recovered as failure if the page leaves.

After:

> The four-minute deadline begins at control unlock; a persisted active record awaiting unlock accepts no purchases and is recovered as failure if the page leaves. If acceptance on the required streaming tier shows that Starts from distant locations routinely exceed 60 seconds, raise this configured limit; preparation never counts against the 240-second run.

## Edit 54 (B10 user decision r5)

Before:

> within four minutes:

After:

> within a time limit of four minutes, extended for trios that are far apart:

## Edit 55 (B10 user decision r5)

Before:

> three purchases, four-minute limit,

After:

> three purchases, a time limit of at least four minutes that scales with the trio's route length,

## Edit 56 (B10 user decision r5)

Before:

> do not pause the four-minute countdown.

After:

> do not pause the countdown.

## Edit 57 (B10 user decision r5)

Before:

> Choose only venues that are open for the entire upcoming four-minute attempt. The unlock instant is unknown at selection, so the selection window runs from the selection sample to the preparation expiry plus 240 seconds, covering every possible unlock; certification then checks the actual window.

After:

> Choose only venues that are open for the entire upcoming attempt, whose time limit depends on the drawn trio (see destination selection). The unlock instant is unknown at selection, so a trio's selection window runs from the selection sample to the preparation expiry plus that trio's time limit, covering every possible unlock; certification then checks the actual window.

## Edit 58 (B10 user decision r5)

Before:

> immediately enables control with a deadline 240 seconds after that sample.

After:

> immediately enables control with a deadline one time limit after that sample.

## Edit 59 (B10 user decision r5)

Before:

> it can finish within its original four-minute limit

After:

> it can finish within its original time limit

## Edit 60 (B10 user decision r5)

Before:

> The four-minute deadline begins at control unlock;

After:

> The deadline begins at control unlock;

## Edit 61 (B10 user decision r5)

Before:

> preparation never counts against the 240-second run.

After:

> preparation never counts against the run's time limit.

## Edit 62 (B10 user decision r5)

Before:

> This is a geographic eligibility boundary, not a walking-time estimate or a guarantee that three stops fit the four-minute quest.

After:

> This is a geographic eligibility boundary, not a walking-time estimate; the scaled time limit below accounts for distance.

## Edit 63 (B10 user decision r5)

Before:

> There is no route balancing or time extension.

After:

> Draws are not route-balanced; instead each trio's time limit scales with its route length.

## Edit 64 (B10 user decision r5)

Before:

> Sort qualifying destinations by stable destination ID in locale-independent code-unit order. Select three using partial Fisher–Yates: at positions i = 0, 1, 2, consume one injected random sample r, choose j = i + Math.floor(r * (N - i)), swap entries i/j, and select entry i. Production random supplies 24-bit q / 16777216 with 0 <= q < 16777216; its small finite quantization bias for other pool sizes is accepted. Under an ideal uniform source the ordered triples are uniform; exact equal probabilities from finite source values are not promised. Reject nonfinite samples or values outside [0,1) as preparation_failed without further draws; use no random-sort comparator, route weights, or extra draws. Selection occurs once per attempt after readiness.

After:

> Each trio's time limit is D = max(240, 10 × ceil((1.3 × T / 6.0 + 60) / 10)) seconds, where T is the shortest horizontal straight-line tour in metres from the placed spawn through the three resolved standing points (the best of the six visiting orders). 6.0 m/s is about 75% of the on-foot top speed of 8.2 m/s, 1.3 allows for street detours, and 60 s covers finding three doors. Trios with T up to 830 m keep exactly 240 s; T = 1,500 m gives 390 s and T = 3,000 m gives 710 s. There is no upper cap. Capture D in the retained session at selection; it never changes afterward. Under the fixed four-minute rule, 37% of Coffee Run and 46% of Bar Run trios could not be finished even in straight lines at top speed.
>
> The pool is the in-radius destinations open from the selection sample through preparation expiry plus 240 s, sorted by stable destination ID in locale-independent code-unit order. Draw one ordered trio with partial Fisher–Yates on a fresh copy of the sorted pool: at positions i = 0, 1, 2, consume one injected random sample r, choose j = i + Math.floor(r * (N - i)), swap entries i/j, and select entry i. Compute that trio's D and accept it only if all three venues stay open from the selection sample through preparation expiry plus D. Otherwise draw again, up to 64 trios in total; if none is accepted, fail preparation_failed with "Too few venues stay open long enough". Each round is uniform over ordered trios, so under an ideal source the accepted trio is uniform over qualifying trios. Production random supplies 24-bit q / 16777216 with 0 <= q < 16777216; its small finite quantization bias is accepted. Reject nonfinite samples or values outside [0,1) as preparation_failed without further draws; use no random-sort comparator or route weights. Selection occurs once per attempt after readiness.

## Edit 65 (B10 user decision r5)

Before:

> duration and preparation limit, objective count, minimum funds, prices/reward,

After:

> time-limit rule and preparation limit, objective count, minimum funds, prices/reward/abandon penalty,

## Edit 66 (B10 user decision r5)

Before:

> - **Guarantee beatable routes or extend the timer for long draws.** Rejected because the user accepts difficult draws and failure. Opening eligibility does not introduce route balancing; retain the four-minute deadline.

After:

> - **Use a fixed four-minute limit for every draw.** Rejected: at the on-foot top speed, 37% of Coffee Run and 46% of Bar Run trios could not be finished even in straight lines (53% and 63% with street detours). The time limit scales with the trio's route length instead.
> - **Filter out long trios or shrink the radius.** Rejected in favor of scaling the timer, which keeps the whole 2 km pool and every draw possible.

## Edit 67 (B10 user decision r5)

Before:

> recheck the same targets against a fresh four-minute window,

After:

> recheck the same targets against a fresh window of the attempt's time limit,

## Edit 68 (B10 user decision r5)

Before:

> Select only venues that remain open for the full four-minute window,

After:

> Select only venues that remain open for the attempt's full window,

## Edit 69 (B10 user decision r5)

Before:

> Definitions supply ID/label, availability period, venue category, duration, objective count, prices/reward, and restriction policy.

After:

> Definitions supply ID/label, availability period, venue category, time-limit rule, objective count, prices/reward/abandon penalty, and restriction policy.

## Edit 70 (B10 user decision r5)

Before:

> remain valid for a complete 240-second window.

After:

> remain valid for the attempt's complete window of D seconds.

## Edit 71 (B10 user decision r5)

Before:

> `deadline = unlockElapsedMs + 240000`

After:

> `deadline = unlockElapsedMs + D * 1000`

## Edit 72 (B10 user decision r5)

Before:

> strictly later than the four-minute endpoint.

After:

> strictly later than the window's endpoint.

## Edit 73 (B10/B11 user decision r5)

Before:

> three targets, 240 seconds,

After:

> three targets, the scaled time-limit rule (240 s minimum, 6.0 m/s pace, 1.3 detour factor, 60 s door allowance), a 500-cent abandon penalty after unlock,

## Edit 74 (B10 user decision r5)

Before:

> The player receives a full four-minute attempt after start-area readiness,

After:

> The player receives the full time limit after start-area readiness,

## Edit 75 (B10 user decision r5)

Before:

> grants exactly 240 seconds.

After:

> grants exactly the attempt's D seconds.

## Edit 76 (B10 user decision r5)

Before:

> Include a venue open now but closing in 239 seconds: it must not be selected.

After:

> Include a venue open now but closing in 239 seconds: it must not be selected. Test D at T = 0, 830, 831, 1,500, and 3,000 m (240, 240, 250, 390, 710 s), the best-of-six tour order, and a trio rejected because one venue closes inside its longer window while a later shorter trio is accepted; pin rejection-sampling draw consumption and the 64-round failure.

## Edit 77 (B10 user decision r5)

Before:

> permitted unbalanced draws.

After:

> permitted unbalanced draws with scaled time limits.

## Edit 78 (B10 user decision r5)

Before:

> a venue closing inside the next four minutes;

After:

> a venue closing inside the attempt's window;

## Edit 79 (B10 user decision r5)

Before:

> full 240 seconds from control unlock,

After:

> the full time limit D from control unlock,

## Edit 80 (B10 user decision r5)

Before:

> Once active, show its chosen name/type,

After:

> Once active, show its chosen name/type, the attempt's time limit,

## Edit 81 (B11 user decision r5)

Before:

> Success awards $50 once; failure awards nothing and keeps purchases spent.

After:

> Success awards $50 once; failure awards nothing and keeps purchases spent. Abandoning after control unlock also deducts a $5 abandon penalty in the same terminal write, so rerolling for an easy trio has a cost. Abandon before unlock is free, which means Start then Abandon can move a player to State Street at no cost; that is accepted. Leaving the page is not charged.

## Edit 82 (B11 user decision r5)

Before:

> For these definitions, successful completion yields starting balance plus 3,500 cents.

After:

> For these definitions, successful completion yields starting balance plus 3,500 cents. The costliest failure, two purchases then Abandon, removes 1,500 cents, so the 1,500-cent minimum always covers it.

## Edit 83 (B11 user decision r5)

Before:

> Repeated objective/final input cannot charge or reward again.

After:

> Repeated objective/final input cannot charge or reward again. An abandoned failure after unlock commits a 500-cent abandon penalty together with its terminal failure, and its exact pending failure replacement carries the same deduction; no other failure reason charges.

## Edit 84 (B11 user decision r5)

Before:

> Latch that exact failure replacement for retries/rebinding; later events only repeat idempotent cleanup.

After:

> Latch that exact failure replacement for retries/rebinding; later events only repeat idempotent cleanup. The abandon penalty applies only when abandoned is the latched reason and control had unlocked.

## Edit 85 (B11 user decision r5)

Before:

> Start and Abandon are explicit actions; opening a panel does neither.

After:

> Start and Abandon are explicit actions; opening a panel does neither. After unlock the Abandon control states that it costs $5; before unlock it says it is free.

## Edit 86 (B11 user decision r5)

Before:

> Test balances below $15, the $15/$25 warning boundaries, and the explicit insolvency example without a wallet refill.

After:

> Test balances below $15, the $15/$25 warning boundaries, and the explicit insolvency example without a wallet refill. Test the 500-cent abandon penalty after unlock, free Abandon before unlock, the penalty inside the pending failure across retries, no penalty when timeout wins precedence, and $15 to $0 after two purchases and Abandon.

## Edit 87 (B1 user decision r5)

Before:

> within 20 m horizontally of that anchor.

After:

> within 40 m horizontally of that anchor.

## Edit 88 (B1 user decision r5)

Before:

> Changing the 20 m bound requires a design amendment.

After:

> Changing the 40 m bound requires a design amendment. It was widened from 20 m because only a sidewalk strip about 1.7 m × 15 m lies within 20 m of the anchor.

## Edit 89 (B1 user decision r5)

Before:

> within the inclusive 20 m disk,

After:

> within the inclusive 40 m disk,

## Edit 90 (B1 user decision r5)

Before:

> for the anchor/20 m search area.

After:

> for the anchor/40 m search area.

## Edit 91 (B1 user decision r5)

Before:

> no intended sidewalk point is valid within 20 m,

After:

> no intended sidewalk point is valid within 40 m,

## Edit 92 (B9 user decision r5)

Before:

> Missing or inaccessible entrances are defects to fix before release, not unspecified design decisions or intended difficulty.

After:

> Missing or inaccessible entrances are defects to fix before release, not unspecified design decisions or intended difficulty. Builder exclusions are fixed by the scoped quest-frontage change to shop-types.js, buildings.js, and building-footprints.js below, not by dropping venues.

## Edit 93 (B9 user decision r5)

Before:

> The implementation scope is the twenty-one files below: five new game modules, nine existing game/page integration files,

After:

> The implementation scope is the twenty-three files below: five new game modules, eleven existing game/page integration files (including the builder files buildings.js and building-footprints.js),

## Edit 94 (B9 user decision r5)

Before:

> | `Web/js/building-collision.js` and `Web/js/building-footprints.js` |

After:

> | `Web/js/building-collision.js` (read-only) and `Web/js/building-footprints.js` (also changed below) |

## Edit 95 (B9 user decision r5)

Before:

> | `Web/js/buildings.js` and `Web/js/houses.js` |

After:

> | `Web/js/buildings.js` (also changed below) and `Web/js/houses.js` (read-only) |

## Edit 96 (B9 user decision r5)

Before:

> Reading these files does not add them to the twenty-one-file implementation scope.

After:

> Reading these files does not add them to the twenty-three-file implementation scope; buildings.js and building-footprints.js are in scope for their own change sections.

## Edit 97 (B9 user decision r5)

Before:

> Clock/runtime/generated-data, shader/interior, and other builder edits require an amendment if the audit shows they are necessary.

After:

> Clock/runtime/generated-data, shader/interior, houses.js, and builder edits beyond the scoped quest-frontage change require an amendment if the audit shows they are necessary.

## Edit 98 (B9 user decision r5)

Before:

> Recompute after facade rebuilding. The pure drink module computes doorway arithmetic; this module must not import quest definitions or change bay allocation, shaders, or furniture.

After:

> Recompute after facade rebuilding. The pure drink module computes doorway arithmetic; this module must not import quest definitions or change shaders or furniture.
>
> Quest frontage: accept a sign-index set through setQuestFrontSigns(indices). Main calls it with drink-quests.js's exported in-radius manifest sign indices (62 signs: 39 cafe, 23 bar) before buildings are built and before every rebuild. In shopWallRow, a quest-frontage sign: (1) is placed before other signs on the same wall, so a neighbor cannot take its bay; (2) may stand up to 1.5 m from the wall instead of 0.7 m, and face up to 45° off the wall normal instead of passing the 0.9 cosine test; (3) may use a bay as narrow as 1.6 m, the smallest that fits the 1.12 m door 0.24 m from its edge, instead of 2.4 m. The first qualifying wall in build order places it, which is deterministic. Reserve one bay-texture row for each quest-frontage sign not yet placed: ordinary walls stop allocating when nextRow plus unplaced quest signs reaches SHOP_BAY_ROWS. On a wall of a record marked quest-only (see buildings.js), place only quest-frontage signs. Every other business's bay allocation is unchanged. A quest sign still unplaced after building is logged and is a catalog defect found in acceptance.

## Edit 99 (B9 user decision r5)

Before:

> ### `Web/js/terrain.js` (changed)

After:

> ### `Web/js/buildings.js` (changed)
>
> **What changes:** Today a surveyed building gets sign frontage only if `!storefronts && kind !== 5 && kind !== 6 && (bucket < 5 || bucket > 7) && height >= 3.1`, which excludes University and city buildings, house-colored blocks, and low buildings. Keep that result. Where it is false, set `signFronts = 'quest'` (quest-only) when a quest-frontage sign from shop-types.js stands within 1.5 m of one of the record's exterior walls. Only quest-frontage signs get bays on quest-only records, so other businesses on those buildings render as today. No other building, facade, or streaming behavior changes. Venues on house records (houses.js) are outside this change and remain catalog defects if acceptance finds any.
>
> **Why:** Every in-radius quest venue needs an owned, purchasable door, and the existing eligibility rule excludes whole building classes.
>
> ### `Web/js/building-footprints.js` (changed)
>
> **What changes:** Treat `signFronts === 'quest'` like `true` when deciding which walls call shopWallRow. For quest-only records, also pass inner-ring (courtyard) walls that carry a quest-frontage sign to shopWallRow; ordinary records keep skipping inner rings. Party/lot-line walls stay excluded for every record, because a neighbor covers them; a quest sign found only on such a wall remains a reported catalog defect.
>
> **Why:** The footprint builder decides which walls can carry shop bays, so the quest-frontage rule must reach it.
>
> ### `Web/js/terrain.js` (changed)

## Edit 100 (B9 user decision r5)

Before:

> Test arithmetic transition tolerance separately from actual supported-backend checks.

After:

> Test arithmetic transition tolerance separately from actual supported-backend checks. Assert that the exported quest-frontage sign set equals the 62 in-radius manifest signs. In the running game, confirm every quest-frontage sign gets an owned bay and that bays of non-quest businesses are unchanged from before the builder change.
