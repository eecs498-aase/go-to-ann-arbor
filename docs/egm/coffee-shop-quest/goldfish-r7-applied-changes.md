# Round 7 applied changes

Date: 2026-12-17. Base: `design-reviewed-r7.md` and `audit-reviewed-r7.md`. User decisions this round: save unlock and deadline; keep the two-controller View change, stated as deliberate; light-column doorway marker; no interfaces section.

## Edit 1 (design; B1.7 four minutes)

Before:

> within a time limit of four minutes, extended for trios that are far apart

After:

> within a time limit of at least four minutes that grows for trios that are far apart (most trios get about seven to eight minutes)

## Edit 2 (design; B3.2 Bar Run reason)

Before:

> or under Now to wait for 06:00 when it is night in Ann Arbor.

After:

> or under Now to wait for 06:00 when it is night in Ann Arbor. Under Now, Bar Run's too-few-venues reason late at night also says that choosing Night offers it.

## Edit 3 (design; B1.6 late-night window)

Before:

> from about 02:10–02:25 (earlier for longer trios) until 06:00

After:

> from about 02:16–02:25 (earlier for longer trios) until 06:00

## Edit 4 (design; B2.2 C7 A5 card window)

Before:

> Starting requires the matching time period, at least three qualifying venues,

After:

> Starting requires the matching time period, at least three qualifying venues (open from now through now + 300 s: the 60-second preparation limit plus the 240-second minimum, the draw pool's window),

## Edit 5 (design; user decision unlock save, B2.3 B2.6)

Before:

> The page-hide handler knows whether control unlocked and charges only then. Startup recovery after a page ended without that handler cannot see the in-memory unlock, so it charges whenever the saved attempt is in the active phase, which includes the few seconds between durable activation and unlock; a saved preparing attempt is free. Waiting out the timer costs nothing extra.

After:

> Control unlock is saved: one extra write at unlock records the attempt's wall-clock deadline (deadlineEpochMs). The page-hide handler first checks the elapsed deadline: if it has passed, the attempt fails as timeout with no penalty; otherwise it charges only if control unlocked. Startup recovery after a page ended without that handler reads the saved record: an attempt with no saved deadline (preparing, or active before unlock) fails free; one whose saved deadline has passed by the new page's Date.now() fails as timeout with no penalty; one whose saved deadline has not passed fails as left and is charged $5. Waiting out the timer costs nothing extra, even in a tab the browser discarded. A changed device clock can move that boundary; like deleting storage, that is accepted for a local-only wallet. On the next visit a recovered failure shows a one-time notice, "Your last run ended when the page closed.", followed by "$5 was charged for leaving." when the penalty applied.

## Edit 6 (design; user decision unlock save, A3)

Before:

> starting time preset, and terminal reason.

After:

> starting time preset, saved deadline (set at control unlock), terminal reason, and charged penalty (penaltyCents).

## Edit 7 (design; B2.4 C3 parked cars)

Before:

> Parked cars that the game places at fixed spots count as structural for catalog resolution: the bounded offset search avoids them, and a venue with no standing point clear of them is excluded.

After:

> Parked cars are not structural, because the player can take and move them: catalog resolution ignores them, and the local purchase checks treat current parked bodies as dynamic occupancy near the player.

## Edit 8 (design; B3.9 bay rows, B4 signs without bays)

Before:

> a sign too far from or not facing any wall;

After:

> a sign too far from or not facing any wall; a sign left without a bay because the bay-texture rows (SHOP_BAY_ROWS) ran out;

## Edit 9 (design; B4 signs without bays)

Before:

> listed with its reason in the inspection output and the audit, and logged. It does not block its quest.

After:

> listed with its reason in the inspection output and the audit, and logged. It does not block its quest. An excluded venue's sign still shows in the world; that is accepted.

## Edit 10 (design; B3.8 storage eviction)

Before:

> Deleting browser storage and then reloading can therefore reset the wallet.

After:

> Deleting browser storage, or the browser evicting site storage after a period without visits, and then reloading can therefore reset the wallet.

## Edit 11 (design; user decision unlock save)

Before:

> Persist preparation from its beginning and mark activation before acknowledging the active run.

After:

> Persist preparation from its beginning, mark activation before acknowledging the active run, and save the deadline at control unlock.

## Edit 12 (design; A4 leaving during catalog_loading)

Before:

> Abandon is free while the run is in catalog_loading, because the game, not the player, is blocking purchases.

After:

> Abandon is free while the run is in catalog_loading, because the game, not the player, is blocking purchases. Leaving the page then is still charged, because new-page recovery cannot tell catalog_loading from ordinary play.

## Edit 13 (design; user decision unlock save, schema)

Before:

> "startPreset":"now"|"midday"|"golden"|"twilight"|"midnight","reason":null|<reason>,"penaltyCents":0|500}}`.

After:

> "startPreset":"now"|"midday"|"golden"|"twilight"|"midnight","deadlineEpochMs":null|<int>,"reason":null|<reason>,"penaltyCents":0|500}}`. deadlineEpochMs is null until the unlock write sets it to the integer Date.now() reading taken with the unlock sample plus D × 1000; it is non-null only in an active record after unlock and in the terminal record of an attempt that unlocked, and penaltyCents 500 requires it to be non-null.

## Edit 14 (design; user decision unlock save)

Before:

> Failure of the initial preparing write or activation write immediately ends

After:

> Failure of the initial preparing write, activation write, or unlock write immediately ends

## Edit 15 (design; C6 certificate period)

Before:

> for which the selected period and all three venues remain valid for the attempt's complete window of D seconds

After:

> for which the selected period is valid at the unlock sample and all three venues remain open for the attempt's complete window of D seconds (an active quest may then cross 06:00 or 18:00)

## Edit 16 (design; user decision unlock save)

Before:

> The deadline is retained in page memory; no second activation write is needed, and leaving before unlock recovers the persisted active record as failure.

After:

> The final synchronous transition, immediately after its certificate sample and without yielding, writes the active record with deadlineEpochMs (the unlock write); only a true result enables control, and that write's own synchronous duration counts against the time limit. The elapsed deadline stays in page memory; the saved wall-clock deadline is used only by new-page recovery. Leaving before unlock recovers the persisted active record, which has no saved deadline, as a free failure.

## Edit 17 (design; C5 offset transitions)

Before:

> project dated instants ms + duration in America/Detroit, splitting at timezone-offset transitions.

After:

> project dated instants ms + duration in America/Detroit, splitting at timezone-offset transitions. Find a transition by comparing the America/Detroit UTC offset (townTime's local hour and date against the UTC instant) at the window's start and end; a window shorter than a day contains at most one transition, so when they differ, bisect the instants to 1 ms. This is bounded and is not a minute-step scan.

## Edit 18 (design; B fixtures)

Before:

> "Conor O’Neill’s" becomes "conor o’neill’s".

After:

> "Conor O’Neill’s" becomes "conor o’neill’s"; the real source "Conor O'Neill's" becomes "conor o'neill's".

## Edit 19 (design; C9 sign rows)

Before:

> validate complete seven-value sign rows, finite coordinates, name/type indices,

After:

> validate complete seven-value sign rows ([x, z, facing degrees, width, height, name index, sign category], as shop-signs.js reads them), finite coordinates, a name index inside GEO.signs.names, an integer sign category,

## Edit 20 (design; C8 group table)

Before:

> The current group-membership table is authoritative for this source revision;

After:

> The current group-membership table is authoritative for this source revision: drink-quests.js runs the grouping algorithm at runtime, and tests assert that its in-radius result equals the audit's table (38 cafe and 23 bar groups); out-of-radius groups are checked only through the manifest, because they are never drawn;

## Edit 21 (design; B fixtures)

Before:

> all three differently located Sweetwaters entries remain separate.

After:

> the two same-name Sweetwaters sources 182 and 295 remain separate groups.

## Edit 22 (design; A1 C2 B3.5 remote ground readiness)

Before:

> exteriorGroundAt reports ready only when terrainGridReady() is true and any required streamed tile is ready, so

After:

> For remote catalog resolution exteriorGroundAt needs only terrainGridReady(), because groundHeight reads the loaded height grid, not streamed tiles; local purchase and placement checks also require the streamed tiles around the player that terrain.js's readiness operation tracks, so

## Edit 23 (design; B1.1 C4 door side)

Before:

> building-footprints.js runs that coordinate from wall point a to b unless its reverse flag is set ((|dz| ≥ |dx| ? dz : dx) < 0), in which case from b to a.

After:

> On every footprint wall that coordinate runs from wall point a to b. building-footprints.js reverses its stored coordinate when ((|dz| ≥ |dx| ? dz : dx) < 0), but on footprint walls the shader's reading flip (tsl-materials.js, `flip = mix(step(nWall.z, 0), step(0, nWall.x), alongZ)`) equals that reverse flag and undoes it, so the reverse flag is not applied. This matches shopWallRow's bay column order and bay centre, and shop-interiors.js.

## Edit 24 (design; B1.5 label order)

Before:

> Test each precedence branch, empty names, shared cells, and fallback behavior.

After:

> This order (neighborhood first) deliberately reverses the game's placeLabel (city-config.js), which puts a historic district first, so a venue label names its neighborhood. The neighborhood polygons cover every current in-radius venue, so the district and State Street area branches are reached only by fixtures; test each precedence branch with fixtures, plus empty names, shared cells, and fallback behavior.

## Edit 25 (design; C16 B1.2 segment widths)

Before:

> (5.5 m for the segment nearest the anchor; neighboring segments are 15.8 m wide)

After:

> (5.5 m for the segment nearest the anchor and for the segment south of it, both 11 m wide; the segment north of it is 15.8 m wide, so the band steps outward there)

## Edit 26 (design; A1 terrain section)

Before:

> **What changes:** Add an asynchronous readiness operation for streamed ground around a location.

After:

> **What changes:** Export terrainGridReady(), true once the height grid has loaded (used as described under drink-quests.js). Add an asynchronous readiness operation for streamed ground around a location.

## Edit 27 (design; A2 C14 half-width)

Before:

> half-width v.halfWidth (1.0 m if absent)

After:

> half-width v.halfWidth (1.0 m if absent, a conservative choice of this design; readTrafficBody itself has no half-width default)

## Edit 28 (design; C11 B1.3 selectTime sites)

Before:

> the boot call, the 60-second Now refresh, and the weather callback become refreshSelectedTime; startFrom's restore (about line 3991) becomes the restoration operation.

After:

> the boot call (about line 3092, which selects 'now' as today), the 60-second Now refresh, and the weather callback become refreshSelectedTime; startFrom's restore (about line 3991) becomes the restoration operation; resetGame's selectTime('now') (about line 1940) becomes requestTimePreset('now'), reached only when reset is allowed, so it is refused during preparation and play like any manual time change.

## Edit 29 (design; user decision pad View, C10)

Before:

> Before Start in a two-controller single-view session, primary View opens the toolbar; secondary View may request split only when permitted.

After:

> This deliberately changes ordinary two-controller play, with or without a quest. Today View on either pad toggles split screen (main.js about line 3572), so a controller cannot reach the toolbar while a second pad is connected. In single view, primary View opens the toolbar and secondary View turns split screen on when permitted; once split is on, View on either pad turns it off.

## Edit 30 (design; C12 golf caller)

Before:

> and the vehicle-exit fallback runs only inside the quest placement authorization because vehicle entry is refused during play.

After:

> and the vehicle-exit fallback runs only inside the quest placement authorization because vehicle entry is refused during play. golf-play.js's ball placement (about line 470) cannot run because golf is refused during preparation and play, and restoration never reactivates a golf snapshot.

## Edit 31 (design; C13 hot edit vs fallback reload)

Before:

> that is a new visit, so startFrom ignores any quest identity in it and new-page recovery fails the saved attempt.

After:

> that is a new visit, so startFrom ignores any quest identity in it and new-page recovery fails the saved attempt. Main tells the two apart by the lasting questSessionV1 container: after a same-page hot edit it still holds the session, and after a fallback reload it is a fresh empty object, so any quest identity in the snapshot is stale.

## Edit 32 (design; B2.2 C7 A5 card window)

Before:

> fewer than three venues open through the 240-second minimum window

After:

> fewer than three venues open from now through now + 300 s (the 60-second preparation limit plus the 240-second minimum, the draw pool's window)

## Edit 33 (design; user decision marker, C15)

Before:

> Own three shared-resource scene markers; show an uncompleted target's doorway marker only inside 25 m with scene depth association, never an offscreen arrow.

After:

> Own three shared-resource scene markers. Each is a thin translucent vertical light column about 3 m tall at the door's exterior standing point, warm amber for Coffee Run and blue for Bar Run, depth-tested so buildings hide it. Show an uncompleted target's marker only inside 25 m, never an offscreen arrow.

## Edit 34 (design; user decision unlock save, tests)

Before:

> Test the leaving penalty: page-hide after unlock charges, page-hide before unlock does not, startup recovery charges a saved active attempt but not a saved preparing one,

After:

> Test the leaving penalty: page-hide after unlock charges, page-hide before unlock or after the elapsed deadline does not, startup recovery charges a saved attempt whose saved deadline has not passed but not one without a saved deadline or one whose saved deadline has passed (recorded as timeout), a failed unlock write ends free with preparation_failed, the one-time recovery notice appears,

## Edit 35 (design; B2.1 hot keep)

Before:

> verify lasting plain session data survives factory/dependency changes while current implementations replace old closures.

After:

> verify lasting plain session data survives edits to main, manager, profile, and definition code while the keep factory and inputs stay unchanged, and that current implementations replace old closures. Changing the keep factory itself rebuilds the container under Lamp's keep rules (lamp-game.js), so the factory must never change; that case is not supported.

## Edit 36 (design; C17 check-js path)

Before:

> the existing check-js script is supplementary

After:

> `sh Assets/Tools/check-js.sh` is supplementary

## Edit 37 (design; B3.4 acceptance trios)

Before:

> Play the five highest-D trios of each quest on foot;

After:

> Play the five highest-D trios of each quest on foot, plus at least three trios per quest whose straight lines cross the river, the railway, or large campus blocks;

## Edit 38 (audit; C1 audit catalog row)

Before:

> Defects never shrink the pool. |

After:

> A venue the existing builder gives no valid door is excluded and listed with its reason; that is the only way the pool shrinks. |

## Edit 39 (audit; user decision unlock save, audit settled decisions)

Before:

> - Each trio's time limit is max(240 s, the specified tour-based formula); there is no upper cap. Abandoning, or leaving the page, after control unlock costs $5.

After:

> - Each trio's time limit is max(240 s, the specified tour-based formula); there is no upper cap. Abandoning, or leaving the page, after control unlock costs $5. Unlock saves a wall-clock deadline, so new-page recovery charges only an unlocked attempt whose saved deadline has not passed; a run that timed out while the page was gone is a free timeout.
