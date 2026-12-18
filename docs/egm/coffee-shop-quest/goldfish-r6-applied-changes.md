# Round 6 applied text changes

Date: 2026-12-17. Applied by Claude Code after all three initial round-6 reports returned. Exact old/new passages are preserved; each edit names the finding(s) it answers, and "user decision r6" marks edits that apply the user's round-6 decisions (leaving penalty; exclude leftover venues; accept shop-window facades; no timer cap). The initial verdicts remain historical.

## Edit 1 (C1/B2/C4/C5/C6/B4/B5/B10)

Before:

> Quest frontage: accept a sign-index set through setQuestFrontSigns(indices). Main calls it with drink-quests.js's exported in-radius manifest sign indices (62 signs: 39 cafe, 23 bar) before buildings are built and before every rebuild. In shopWallRow, a quest-frontage sign: (1) is placed before other signs on the same wall, so a neighbor cannot take its bay; (2) may stand up to 1.5 m from the wall instead of 0.7 m, and face up to 45° off the wall normal instead of passing the 0.9 cosine test; (3) may use a bay as narrow as 1.6 m, the smallest that fits the 1.12 m door 0.24 m from its edge, instead of 2.4 m. The first qualifying wall in build order places it, which is deterministic. Reserve one bay-texture row for each quest-frontage sign not yet placed: ordinary walls stop allocating when nextRow plus unplaced quest signs reaches SHOP_BAY_ROWS. On a wall of a record marked quest-only (see buildings.js), place only quest-frontage signs. Every other business's bay allocation is unchanged. A quest sign still unplaced after building is logged and is a catalog defect found in acceptance.

After:

> Quest frontage: accept a sign-index set and wall assignments through setQuestFrontSigns(indices, assignments). Main calls it before buildings are built and before every rebuild, with drink-quests.js's exported in-radius manifest sign indices (62 signs: 39 cafe, 23 bar) and the assignments buildings.js computes. A quest sign without an assignment is left entirely to the existing logic. An assigned quest sign uses a relaxed test only on its assigned wall: |d − 0.18| ≤ 1.5 m with d ≥ 0 (outward side), 0 ≤ s ≤ W along the wall, and facing within 45° of the wall normal (cosine ≥ 0.707), where d and s are shopWallRow's existing offset and along-wall values. The 2.4 m minimum bay width is unchanged, because the shader draws no storefront in a narrower bay (tsl-materials.js, step(2.4, width)). On its assigned wall an assigned sign is placed before that wall's other signs, and is drawn like any placed sign: re-centred on its bay, 0.18 m off the wall, facing along the wall normal. Reserve one bay-texture row for each assigned sign not yet placed: ordinary walls stop allocating when nextRow plus unplaced assigned signs reaches SHOP_BAY_ROWS. On a quest-only record (see buildings.js), place only assigned quest signs. Non-quest businesses' bays change only on walls that carry an assigned quest sign; inspection lists those walls. A quest sign still unplaced after building has no valid door and is excluded from the draw and listed, under the catalog exclusion rule.

## Edit 2 (A2/A3/C2/C3/C6/B1/B3/B6/B7/B8 user decision r6)

Before:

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

After:

> ### `Web/js/buildings.js` (changed)
>
> **What changes:** Before createBuildingFootprints, compute quest-sign wall assignments over the surveyed records' outer-ring walls that are not party walls. For each quest-frontage sign: if a wall of a record that already gets shop or sign frontage passes the existing strict shopWallRow test (|d − 0.18| ≤ 0.7, facing cosine ≥ 0.9, inside the wall span, bay width ≥ 2.4 m), make no assignment. Otherwise choose the wall that passes the strict test, or failing that the relaxed test in shop-types.js, ordering by smallest |d − 0.18|, then larger facing cosine, then lower record index, then lower wall index; record {signIndex, recordIndex, wallIndex}. This picks the nearest suitable wall rather than the first in build order. The existing frontage rule `!storefronts && kind !== 5 && kind !== 6 && (bucket < 5 || bucket > 7) && height >= 3.1` (bucket is the surveyedBuckets index) keeps its result. Only a record with both storefronts and signFronts false that owns an assigned wall becomes `signFronts = 'quest'` (quest-only); storefront records are never marked quest-only, so other businesses on them keep their bays. building-footprints.js already treats any truthy signFronts as a shop-wall candidate on outer-ring walls, so it needs no change.
>
> A wall that receives a quest bay becomes a shop wall along its whole ground floor, because the shader chooses storefronts per wall. On University, city, and other non-shop buildings this visibly adds shop windows; that is accepted, and inspection lists every such wall. Main adds drink-quests.js to the buildings cache's source-file list so a manifest change rebuilds frontages. Not fixed here, and therefore excluded and listed: venues on house records (houses.js), signs whose only nearby walls are party walls or courtyard (inner-ring) walls, and doors later found blocked by building details such as scaffold sheds or by fixed street furniture. No other building, facade, or streaming behavior changes.
>
> **Why:** Every in-radius quest venue needs an owned, purchasable door where an exterior wall allows one, and the existing eligibility rule excludes whole building classes.

## Edit 3 (B9/C7 user decision r6)

Before:

> The implementation scope is the twenty-three files below: five new game modules, eleven existing game/page integration files (including the builder files buildings.js and building-footprints.js),

After:

> The implementation scope is the twenty-two files below: five new game modules, ten existing game/page integration files (including the builder file buildings.js),

## Edit 4 (A3/C3)

Before:

> | `Web/js/building-collision.js` (read-only) and `Web/js/building-footprints.js` (also changed below) |

After:

> | `Web/js/building-collision.js` and `Web/js/building-footprints.js` (both read-only) |

## Edit 5 (A3/C3)

Before:

> Reading these files does not add them to the twenty-three-file implementation scope; buildings.js and building-footprints.js are in scope for their own change sections.

After:

> Reading these files does not add them to the twenty-two-file implementation scope; buildings.js is in scope for its own change section.

## Edit 6 (B5/B9 user decision r6)

Before:

> Assert that the exported quest-frontage sign set equals the 62 in-radius manifest signs. In the running game, confirm every quest-frontage sign gets an owned bay and that bays of non-quest businesses are unchanged from before the builder change.

After:

> Assert that the exported quest-frontage sign set equals the 62 in-radius manifest signs, and test the assignment ordering with fixtures where the strict and relaxed tests pick different walls. In the running game, confirm every quest-frontage sign either gets an owned bay or is listed as excluded with its reason, that non-quest businesses' bays are unchanged except on the listed walls carrying an assigned quest sign, and record every non-shop wall that gained shop windows.

## Edit 7 (B9/C7 user decision r6)

Before:

> Keep every group in the catalog. Binding every group to a usable rendered entrance, and checking the resulting positions in full/streaming play, are implementation acceptance work. Missing or inaccessible entrances are defects to fix before release, not unspecified design decisions or intended difficulty. Builder exclusions are fixed by the scoped quest-frontage change to shop-types.js, buildings.js, and building-footprints.js below, not by dropping venues.

After:

> Keep every group in the catalog inventory. Binding every group to a usable rendered entrance, and checking the resulting positions in full/streaming play, are implementation acceptance work. The scoped quest-frontage change to shop-types.js and buildings.js gives builder-excluded venues an owned door where an exterior wall allows one. Catalog exclusion rule: a venue that still has no structurally valid door after that change (a house record, a sign only on a party or courtyard wall, a door blocked by building details or fixed street furniture, or an unplaced quest sign) is excluded from the draw, listed with its reason in the inspection output and the audit, and logged. It does not block its quest.

## Edit 8 (B9/C7 user decision r6)

Before:

> A confirmed structural entrance defect in any intended in-radius venue blocks new Starts for its category, even when that venue is currently closed; do not silently exclude that venue.

After:

> A venue with a settled structural entrance defect is excluded from the draw under the catalog exclusion rule, visibly and never silently, even when it is currently closed.

## Edit 9 (B9/C7 user decision r6)

Before:

> A defect in an unrelated or already purchased venue disables future Starts for that category but does not fail this run.

After:

> A defect in an unrelated or already purchased venue excludes that venue from future draws but does not fail this run. Abandon is free while the run is in catalog_loading, because the game, not the player, is blocking purchases.

## Edit 10 (B9/C7 user decision r6)

Before:

> - **Drop unresolved entrances and offer a smaller convenient catalog.** Rejected because it changes the agreed source pool. Loading and confirmed defects are distinct; a confirmed entrance defect blocks only the affected quest category until repaired.

After:

> - **Block a whole quest while any venue lacks a door.** Rejected: after the scoped builder fix, a venue that still has no valid door is excluded from the draw and listed in the inspection output and audit, so one unfixable venue cannot disable a quest. Venues with valid doors are never dropped.

## Edit 11 (B9/C7 user decision r6)

Before:

> Do not replace an intended venue with a smaller convenient catalog.

After:

> Never drop a venue that has a valid door; only venues without one are excluded, and visibly.

## Edit 12 (B9/C7 user decision r6)

Before:

> Report catalog loading separately; any confirmed in-radius entrance defect blocks new Starts for that category, without disabling the other category.

After:

> Report catalog loading separately. Venues with confirmed entrance defects are excluded and reported; manifest, identity, and ownership faults still disable the affected category without disabling the other.

## Edit 13 (B9/C7 user decision r6)

Before:

> after required geometry is ready, any missing/inaccessible intended entrance blocks new Starts for the affected category until repaired. Keep the other category independent. Do not shrink the pool to a few convenient venues.

After:

> after required geometry is ready, a venue whose intended entrance is missing or inaccessible is excluded from the draw and listed with its reason. Never drop a venue that has a valid door.

## Edit 14 (B9/C7 user decision r6)

Before:

> If no candidate is structurally valid, report its catalog defect.

After:

> If no candidate is structurally valid, exclude the venue and report why.

## Edit 15 (B9/B42 user decision r6)

Before:

> if none passes the venue is a catalog defect.

After:

> if none passes the venue is excluded and reported.

## Edit 16 (B9/C7 user decision r6)

Before:

> A confirmed catalog defect disables its category only and remains distinct from loading or scheduled closures.

After:

> A catalog fault (manifest mismatch, ID collision, or ownership conflict) disables its category only and remains distinct from loading or scheduled closures; venues excluded for entrance defects only shrink the pool.

## Edit 17 (B9/C7 user decision r6)

Before:

> catalog_fault means settled invalid source/structural metadata and clears only after corrected inputs rebuild successfully.

After:

> catalog_fault means settled invalid source metadata (manifest, identity, or ownership) and clears only after corrected inputs rebuild successfully.

## Edit 18 (B9/C7 user decision r6)

Before:

> A settled structural entrance defect uses catalog_fault/destination_unavailable, not an endless local retry.

After:

> A settled structural entrance defect excludes that venue from future draws, or ends a run with destination_unavailable when it is an unfinished target, rather than retrying locally forever.

## Edit 19 (B9/C7 user decision r6)

Before:

> a confirmed defect blocks new Starts for its category even if the defective venue is closed.

After:

> a venue with a confirmed entrance defect is excluded from the draw and listed, even if it is closed.

## Edit 20 (B9/C7 user decision r6)

Before:

> a single confirmed unresolved entrance blocks new Starts for its category even while that venue is closed (an already-playing attempt fails only if that entrance belongs to one of its unfinished objectives), and the other category remains independently available.

After:

> a venue with a confirmed unresolved entrance is excluded from draws and listed with its reason (an already-playing attempt fails only if that entrance belongs to one of its unfinished objectives), and the quest stays available while at least three venues remain.

## Edit 21 (B15 user decision r6)

Before:

> Leaving the page is not charged.

After:

> Leaving the page after unlock (closing, reloading, or navigating away) costs the same $5. The page-hide handler knows whether control unlocked and charges only then. Startup recovery after a page ended without that handler cannot see the in-memory unlock, so it charges whenever the saved attempt is in the active phase, which includes the few seconds between durable activation and unlock; a saved preparing attempt is free. Waiting out the timer costs nothing extra.

## Edit 22 (B20)

Before:

> "reason":null|<reason>}}`.

After:

> "reason":null|<reason>,"penaltyCents":0|500}}`. penaltyCents records the penalty a failed attempt charged: 500 only for an abandoned or left failure charged under the penalty rules, otherwise 0, so validation can check terminal state and Retry saving can replay the exact deduction.

## Edit 23 (B15/B20 user decision r6)

Before:

> An abandoned failure after unlock commits a 500-cent abandon penalty together with its terminal failure, and its exact pending failure replacement carries the same deduction; no other failure reason charges.

After:

> An abandoned failure after unlock, or a left failure charged under the leaving rule, commits a 500-cent deduction and penaltyCents 500 together with its terminal failure, and its exact pending failure replacement carries the same deduction; no other failure reason charges.

## Edit 24 (B15 user decision r6)

Before:

> The abandon penalty applies only when abandoned is the latched reason and control had unlocked.

After:

> The penalty applies only when the latched reason is abandoned after unlock (and not during catalog_loading), or left under the leaving rule.

## Edit 25 (B15/B19 user decision r6)

Before:

> and $15 to $0 after two purchases and Abandon.

After:

> and $15 to $0 after two purchases and Abandon. Test the leaving penalty: page-hide after unlock charges, page-hide before unlock does not, startup recovery charges a saved active attempt but not a saved preparing one, Abandon during catalog_loading is free, and penaltyCents always matches the balance change.

## Edit 26 (B19)

Before:

> Verify $1,000 to $995 after one purchase/failure

After:

> Verify $1,000 to $995 after one purchase then a timeout failure, $990 after one purchase then Abandon after unlock,

## Edit 27 (B14)

Before:

> Before Start with a balance from $15 inclusive to $25 exclusive,

After:

> Before Start with a balance from $15 inclusive to $30 exclusive (the costliest failure, two purchases plus a penalty, is $15),

## Edit 28 (B14)

Before:

> a nonblocking pre-Start warning for balances below $25

After:

> a nonblocking pre-Start warning for balances below $30

## Edit 29 (B14)

Before:

> the $15/$25 warning boundaries,

After:

> the $15/$30 warning boundaries,

## Edit 30 (B14)

Before:

> below-$25 warning

After:

> below-$30 warning

## Edit 31 (B16/B39)

Before:

> Show all three names, A/B/C rows, and search squares at control unlock,

After:

> Show all three names, A/B/C rows, search squares, and the attempt's time limit at control unlock (A, B, and C follow the draw order),

## Edit 32 (C13)

Before:

> T is the shortest horizontal straight-line tour in metres from the placed spawn through the three resolved standing points (the best of the six visiting orders).

After:

> T is the shortest open path (no return to the start), in horizontal straight-line metres, from the chosen spawn point (not the player's later position) through the three resolved standing points, the best of the six visiting orders.

## Edit 33 (B22)

Before:

> Under the fixed four-minute rule, 37% of Coffee Run and 46% of Bar Run trios could not be finished

After:

> Under the fixed four-minute rule, about 37% of Coffee Run and 46–47% of Bar Run trios (depending on the exact spawn point) could not be finished

## Edit 34 (B22)

Before:

> Rejected: at the on-foot top speed, 37% of Coffee Run and 46% of Bar Run trios

After:

> Rejected: at the on-foot top speed, about 37% of Coffee Run and 46–47% of Bar Run trios

## Edit 35 (B23)

Before:

> fewer than three full-window-open venues, insufficient money,

After:

> fewer than three venues open through the 240-second minimum window (a longer drawn trio can still fail preparation near closing time with "Too few venues stay open long enough"), insufficient money,

## Edit 36 (B24)

Before:

> from about 02:20 until 06:00 fewer than three in-radius bars stay open,

After:

> from about 02:10–02:25 (earlier for longer trios) until 06:00 fewer than three in-radius bars stay open long enough,

## Edit 37 (B25)

Before:

> says to choose Midday or Now.

After:

> says to choose Midday, or under Now to wait for 06:00 when it is night in Ann Arbor.

## Edit 38 (B26/C12/A5)

Before:

> The fixed limit is essential to this real-time challenge, so no extension control is offered.

After:

> The time limit is set at selection and is essential to this real-time challenge, so no extension control is offered. Before Start, cards describe it as "at least 4:00, longer for spread-out venues".

## Edit 39 (B21)

Before:

> Play both three-stop quests and failed attempts;

After:

> Play the five highest-D trios of each quest on foot; if any cannot be finished within its limit, adjust the configured pace, detour factor, or door allowance before release. Play both three-stop quests and failed attempts;

## Edit 40 (B43)

Before:

> Refresh quest-card availability at most once per second of elapsed time while the toolbar or panel is shown, and immediately on focus return, time preset change, catalog/frontage rebuild, and storage state change.

After:

> Refresh quest-card availability at most once per second of elapsed time while the toolbar or panel is shown, and immediately on focus return, time preset change, catalog/frontage rebuild, and storage state change. Compute each venue's open intervals for the current day and preset once and cache them until the date, preset, or catalog changes, so the 1 Hz refresh only compares times.

## Edit 41 (B11/C9/A8)

Before:

> Main supplies the nearest S State St road polyline and width through the existing GEO.roads records, whose second field is the full road width; half-width is that value / 2 (5.5 m for the nearest segment today). Find its closest segment to the anchor, breaking equal distances by endpoint coordinates.

After:

> Main supplies every GEO.roads record whose first field (the name) is exactly "S State St"; the second field is the full road width. For each candidate point use its own nearest S State St segment by clamped distance, with that segment's width / 2 as half-width (5.5 m for the segment nearest the anchor; neighboring segments are 15.8 m wide). Break equal distances by endpoint coordinates.

## Edit 42 (B11/C9)

Before:

> Require the same signed side of that road segment as the anchor (choose the west side if the anchor is exactly on its centreline), with projected distance from the centreline between

After:

> Require the anchor's side (west) of the candidate's nearest segment, with clamped distance from its centreline between

## Edit 43 (B12)

Before:

> Require isPointOnSidewalk, exterior-ground readiness,

After:

> Require isPointOnSidewalk (true anywhere on a curb island, so the band test above is the actual sidewalk evidence), exterior-ground readiness,

## Edit 44 (C10/B13)

Before:

> No distant ordinary-teleport fallback, old location, alternate 7-Eleven, or generated-data edit is permitted.

After:

> No distant ordinary-teleport fallback, old location, alternate 7-Eleven, or generated-data edit is permitted. drink-quests.js owns the pure parts (candidate order, band test, tie rules); main evaluates isPointOnSidewalk, ground readiness, and clearance through the local adapter; controllers performs the dedicated placement. Amer's Delicatessen and Chicago Reds face this sidewalk; if drawn, their markers and Buy prompts may be live at unlock, which is accepted.

## Edit 45 (B18)

Before:

> A movable vehicle, boat, train, or other temporary body occupying a structurally valid entrance is temporary occupancy, not a category-wide defect.

After:

> The player's own car/trailer, loose boats, trains, moving traffic, or another temporary body occupying a structurally valid entrance is temporary occupancy, not a defect. Parked cars that the game places at fixed spots count as structural for catalog resolution: the bounded offset search avoids them, and a venue with no standing point clear of them is excluded.

## Edit 46 (B30/B31)

Before:

> Main supplies active, unclaimed moving-traffic snapshots from the public trafficSystem.cars/buses arrays: x/z, yaw plus yawOffset, half-length as the larger finite value of v.half and v.halfL, half-width from v.halfWidth (1.0 m if absent),

After:

> Main supplies active, unclaimed moving-vehicle snapshots from every vehicle array the player's on-foot collision currently consults (trafficSystem.cars and buses, plus any highway, arterial, police, or other vehicle arrays it checks); vehicles the player can walk through are ignored. Each snapshot has x/z, yaw plus yawOffset, half-length v.halfL (2.18 m if absent, matching readTrafficBody), half-width v.halfWidth (1.0 m if absent),

## Edit 47 (B32)

Before:

> The city simulation and opening schedules continue normally.

After:

> The city simulation and opening schedules continue normally. Police wanted levels and pursuits run unchanged during a quest: a knockdown or ragdoll refuses purchases until the player is back on foot, the timer keeps running, and pursuits never move the player.

## Edit 48 (B33/B34)

Before:

> Assign broad area labels at each resolved entrance using existing geographic lookups, in this order: neighborhood name, historic district name, nearest named street within 160 m, then State Street area.

After:

> Assign broad area labels at each resolved entrance using existing geographic lookups: an area part (the neighborhood name, or if empty the historic district name, then State Street area) followed by the nearest named street within 160 m when one exists, for example "Downtown · near E Liberty St". Most current venues are in Downtown, so the street part is what distinguishes them, including same-name branches.

## Edit 49 (B33/B34)

Before:

> first a nonempty `neighborhoodAt(x, z)` name, then a nonempty `historicDistrictAt(x, z)` name, then the nearest nonempty named road from `nearestRoads(x, z, 160)`, then the literal State Street area.

After:

> the area part is the first nonempty of `neighborhoodAt(x, z)`, `historicDistrictAt(x, z)`, and the literal State Street area; the street part is the nearest nonempty named road from `nearestRoads(x, z, 160)`, omitted when none exists. Display "<area> · near <street>".

## Edit 50 (B35/C11)

Before:

> Compute the rendered door centre from the actual owned bay: 1.12 m door width, centre 0.8 m from the selected edge, using bay direction/outward normal and bayDoorLeft.

After:

> Compute the rendered door centre from the actual owned bay: 1.12 m door width, centre 0.8 m from the selected edge, using bay direction/outward normal and bayDoorLeft. "Left" is the bay's low end in the shader's along-wall coordinate. building-footprints.js runs that coordinate from wall point a to b unless its reverse flag is set ((|dz| ≥ |dx| ? dz : dx) < 0), in which case from b to a. When bayDoorLeft is true the door centre is 0.8 m from the bay's low end, otherwise 0.8 m from its high end. The frontage accessor returns the door centre in world coordinates by this rule, and a running-game fixture compares it with the rendered door on walls of both reverse states.

## Edit 51 (B27)

Before:

> In Lamp's preview the runtime sets the clock before other code reads it, so preview elapsed time is whatever that host supplies; this is one reason preview stays an optional, separately qualified host.

After:

> main.js's opening comment says Lamp's preview sets the clock and random numbers before anything reads them; lamp-game.js itself does not override Date or performance, so that is unverified here. Either way preview stays an optional, separately qualified host.

## Edit 52 (B28)

Before:

> so quests there may see a per-play wallet.

After:

> and main.js notes that the preview keeps save() to one play, so quests there see a fresh $1,000 wallet each play.

## Edit 53 (B29)

Before:

> main calls setShopHour every frame with the same subminute world hour the quest uses; setShopHour only updates one share per category, so this is cheap.

After:

> main calls setShopHour every frame with the same subminute world hour the quest uses, without going through selectTime. setShopHour only updates one share per category. To avoid running townTime's Intl formatting every frame, cache townTime('now', ms).hour for the current epoch minute, recompute it only when Math.floor(ms / 60000) changes, and add the seconds term each frame.

## Edit 54 (B37)

Before:

> snapshot restoration through the narrowly authorized restoration operation.

After:

> snapshot restoration through the narrowly authorized restoration operation. Today every path calls selectTime: the [data-time] buttons (main.js about line 2643) become requestTimePreset; the boot call, the 60-second Now refresh, and the weather callback become refreshSelectedTime; startFrom's restore (about line 3991) becomes the restoration operation.

## Edit 55 (B37)

Before:

> browser-heavy controllers/main/UI are verified through their running-game integration checks.

After:

> browser-heavy controllers/main/UI are verified through their running-game integration checks. buildingContact and the endpoint-clearance helpers live in controllers.js, which Node does not load: Node tests cover the building-collision.js polygon primitives and drink-quests.js's reach predicate, and endpoint clearance is a running-game check.

## Edit 56 (B38)

Before:

> Extend snapshot/startFrom with quest identity/presentation binding, not an authoritative wallet copy.

After:

> Extend snapshot/startFrom with quest identity/presentation binding, not an authoritative wallet copy. Lamp's fallback reload reopens from its saved snapshot (lamp.live); that is a new visit, so startFrom ignores any quest identity in it and new-page recovery fails the saved attempt.

## Edit 57 (A7)

Before:

> because vehicle entry is refused during play.

After:

> because vehicle entry is refused during play. Boot-time callers (cold restorePlace, first-play starts, and startInHelicopter at boot) run before the quest policy is attached and before new-page recovery enables Start, so the guard does not affect them; resetGame and goToStart are guarded entry points.

## Edit 58 (B9/C7 user decision r6)

Before:

> A cafe catalog defect does not disable Bar Run, or the reverse.

After:

> A cafe catalog fault does not disable Bar Run, or the reverse.

## Edit 59 (B9/C7 user decision r6)

Before:

> confirmed missing own frontage or no valid exterior standing point is a catalog defect.

After:

> confirmed missing own frontage or no valid exterior standing point excludes the venue under the catalog exclusion rule.
