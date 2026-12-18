## Goldfish critique: docs/designs/coffee-shop-quest.md

I read the design, every file it names, and docs/audits/coffee-shop-quest.md, which it calls the authoritative manifest. I checked its claims against the source and ran a few read-only Node and Python calculations on the checked-in data. I modified no files.

### A. The design's claims are contradicted by the source

1. **There is no 7-Eleven at the start, and the anchor is not on a sidewalk.**
   - The only "7-Eleven" signs are #171 at (-104.7, 793.9) and #250 at (1268.2, 567.3). Both are about 700 m from the anchor.
   - The frontage beside (598, 106) carries Yogurt Rush (#72, a bakery), Chicago Reds (#71, a cafe), Amer's (#70, a cafe) and Sharetea (#73, a cafe).
   - `nearestRoads(598,106)` puts the S State St centreline (625.4,92.7)→(625.9,119.3) **27.65 m** from the anchor. The anchor sits about 18 m inside the west-side building. The facade line is around x≈615.9, judging by the signs at x≈616 with their 0.18 m offset.
   - With the design's own band (half-width 5.5 + 0.48 to 5.5 + 4.6 − 0.48), the 20 m disk and the 0.48 m clearance from the wall, the feasible spawn area is a sliver about 1.7 m × 15 m (x≈616.4–618, z≈98–114).
   - The design treats the 20 m bound as fixed ("Changing the 20 m bound requires a design amendment"). It was evidently chosen without measuring this distance. Any bench, bike rack, tree or outdoor-seating object in that sliver makes the result `unsafe_spawn`, which blocks release.
   - The Problem statement ("starts outside the 7-Eleven by ONDO") will be visibly false in-game. The design never says what the UI calls the start.
2. **`addresses.json` does not prove "318 S State Street".** It is a flat `[x, z, number]` list with no street field. The number 318 also appears at (706, 75). The triple proves only "some address 318 is here."
3. **`traffic.js` `rideHeight` and `readTrafficBody` are private closures inside `createTrafficSystem`, not exports.** The only exports are `createTrafficSystem`, `createHighwayTraffic`, `freewayLanes` and `VEHICLE_RADIUS`. `traffic.js` is outside the file scope, so main has to copy this logic. The design lists these functions as read-only contracts without saying they cannot be called.
   - The field is `halfL` (falling back to 2.18), not `half`.
   - `v.ay` is routinely `null` for grounded cars (line 2598). The rule "a nonfinite supplied v.ay makes the query unavailable" therefore either disables every query or needs a null/undefined/NaN distinction the design never gives.
4. **"terrain.js exposes readiness separately from point height" is false today.** `groundHeight` returns `0` when `!grid` (terrain.js:1100). The terrain.js section only adds streamed-tile readiness, not a grid-ready flag.
5. **Road width is `w`, not "width"**, and the "4.6 m sidewalk band" has no source.
6. **The Lamp runtime header (lamp-game.js:8–9) says never to use "the clock or localStorage yourself."** The design deliberately reads `localStorage.getItem` raw and uses `Date.now()`, `performance.now()` and `performance.timeOrigin`. It never acknowledges that it breaks this rule or why that is safe on Lamp hosts.
7. **The visual and CPU opening states can differ by about 60 s, not 250 ms.** Today `selectTime('now')` and so `setShopHour` run at most once every 60 s (main.js:3702) and only from the frame loop. `selectTime` is heavy: lighting, street life, traffic shares, weather, colour grade.
   - The design bounds the CPU/GPU *arithmetic* difference to 250 ms. It never specifies a new refresh rate or a lightweight per-frame `setShopHour` path.
   - Either storefronts look open while purchases are refused (or the reverse) for up to a minute, or main calls heavy `selectTime` every frame. Neither is addressed.
8. **The time-preset labels contradict business hours.**
   - The midnight preset button is titled "Night 23:00" (index.html:167), but businesses use 0.25 (00:15).
   - "Golden Hour" maps to 18.75, which is *night*, so Coffee Run is disabled while 35 of 38 cafes render open.
   - The cards show "06:00–18:00 / 18:00–06:00" next to preset labels that disagree. There is no UX reconciliation.

### B. Faulty assumptions that threaten feasibility

9. **The design assumes every one of the 61 groups will have a valid owned bay. The builder excludes whole building classes by design.**
   - `buildings.js:606` sets `signFronts` only for `kind !== 5 && kind !== 6`, buckets outside 5–7, and height ≥ 3.1 ("not the University's or the city's").
   - `building-footprints.js:62` skips party/lot-line walls and inner rings.
   - `shopWallRow` drops signs farther than 0.7 m from a wall, misaligned signs, walls under 2.4 m wide, signs left with no free bay, and everything once rows are exhausted.
   - Bays are recorded only `if (record)`.
   - Likely casualties include UMMA Cafe (University museum) and venues in house records (e.g. The Jefferson Market).
   - Policy: one confirmed defect blocks the whole category, and release. But `buildings.js`, `building-footprints.js` and generated data are outside scope, and the only override table covers grouping/aliases, not entrances. **There is no in-scope way to fix a defect.** Coffee Run may be unshippable by construction, and the design treats this as "acceptance work."
10. **About half of all draws cannot be completed.** Person max speed is 8.2 m/s (controllers.js:4015), so 240 s covers at most 1,968 m. Over every 3-venue combination from the manifest (start plus the best visiting order, Euclidean distance):

    | Quest | Impossible even at a straight-line sprint | Impossible with a 1.3× street detour |
    | --- | --- | --- |
    | Coffee Run | 37% | 53% |
    | Bar Run | 46% | 63% |

    That ignores acceleration, searching 200 m squares and finding doors. "The user accepts difficult draws" is not the same as accepting a coin-flip chance of a mathematically impossible draw, and the design never quantifies it.
11. **Abandon makes rerolls free, which breaks "unbalanced draws" and the economy.** Names appear at activation and Abandon costs $0. A player can reroll at no cost until a cluster comes up. Three in-radius cafe groups (Amer's, Chicago Reds, Sharetea) sit within about 30 m of the spawn. With no cooldown that farms $50 per short attempt. Start → Abandon is also a free teleport to State St from anywhere.
12. **The wallet has no purpose.** Nothing else spends money, a success nets +$35, and insolvency takes about 99 failures. "Makes each $5 purchase count" is hollow. There is no money sink and no other use for money.
13. **There is free, device-dependent planning time.** Names and objectives show at durable activation, before unlock. Preparation can last up to 60 s, and the input-priority list ranks the full map above preparation, implying the map can be opened then. Slow devices get more unmetered route planning.
14. **The 60 s preparation limit is unmeasured.** On streaming/phone tiers, loading the start area from far away may always exceed 60 s. The quest would then be permanently unavailable unless the player first travels near State St, and the design never considers this.
15. **Remote catalog checks on the streaming tier are unresolved.** Clearance checks need "current controller collider records" near every distant venue. On the streaming tier, houses and colliders are streamed (`streamHouses`). Either distant venues stay `catalog_loading` forever and Start is permanently disabled, or they are checked against incomplete geometry and falsely pass. "After required geometry is ready" is undefined for remote venues.
16. **Night availability is misrepresented.** From the HOURS table and actual biz numbers, bars open per hour: 23 through 01:30, 20 at 01:45, 13 at 02:15, 3 at 02:30, and 0 after about 02:42. From about 02:35 to 06:00 every night *no quest at all* is available. The cards advertise "18:00–06:00." This is mentioned only obliquely in acceptance text.

### C. Edge cases not addressed

17. **A second tab destroys the first tab's attempt.** Opening the game in another tab runs startup recovery, which writes a failure for the first tab's live attempt. The first tab is then blocked on its next purchase. "Concurrent play unsupported" hides how ordinary this is. There is no warning, no detection, and no message text.
18. **Quality changes reload the page.** main.js:1969–1976 calls `location.reload()` after a quality change. That path is not in the guarded list, so a quality change mid-quest silently fails the run.
19. **Failed hot swaps reload too.** Lamp reopens the page (`location.reload()`) when a swap fails or a change can't run in place. That fails the run, contradicting the spirit of "do not fail on dev edits." The runtime's `busy` hook, which defers swaps, is never considered and could replace much of the hot-reattachment machinery.
20. **Borrowed bays show non-purchasable doors.** Borrowed adjacent bays render the *target business's* type, biz number and door (shopWallRow "the business a bay away"; groceries reach two bays). The player sees a lit door of the right business that refuses payment.
21. **Adjacent targets are ambiguous.**
    - Neighbouring bays' doors can be about 1.6 m apart when both are on the shared edge. Examples: Curious Coffee and Bløm (7.5 m apart), Quickly and Champs Lounge.
    - "Exterior facade side" has no algorithm.
    - Nothing checks reach from the standing point to the door, only player to standing point.
22. **The selection window is undefined.** Selection requires "open for the entire upcoming four-minute attempt," but the unlock instant isn't known then. Is the window [selection, selection + 240 s] or [selection, prep expiry + 240 s]? With the first, draws near closing time (Bar Run around 02:15–02:40) pass selection and then fail certification. The player sees a preparation failure.
23. **Starts near a period boundary always fail.** A Coffee Run started at 17:59:xx fails if preparation crosses 18:00. The card isn't disabled within the preparation budget of the boundary.
24. **Starting at a fully closed venue dooms the run.** An unexpectedly closed venue at purchase is refused, but the run is not ended. A permanently closed target leaves the player waiting out the timer.
25. **Two vertical tolerances conflict.** One is "vertical difference at most 1.5 m to the standing point" (purchase list). The other is "feet within 0.30 m of exterior height" (local adapter). Which governs?
26. **The pedestrian collision list is incomplete.** NPC pedestrians, borrowed bikes, scooters and hoverboards, deer and animals, curb carts, outdoor seating, bike racks and street furniture are missing. If static furniture is a collider, a café table in front of one door is a "structural defect" that disables the whole category.
27. **"Reset game" behaviour is unspecified.** Outside a quest, does it touch the wallet? The design says only "no reset" in the insolvency context.
28. **`teleportActiveTo` guards break existing callers.** It is used by `restorePlace`/`startFrom` (hot restore), `split-screen.js` and the vehicle-exit fallback (controllers.js:2245). A blanket guard may break hot restore. The narrow-authorization mechanism is described but never mapped to these callers.

### D. Internal contradictions and ambiguities

29. **Test files mix unit tests and running-game checks.** `tests/quest-system.test.mjs` (a Node unit file) is told to cover native-popover dismissal, touch tap/keyboard/AT activation, "actual hot module edits," "actual guarded transport/input entry points in the running game," two-controller View routing, and terrain queued-vs-placed integration. None of these can run in Node under the loader's own restriction (UI, controllers and main excluded).
30. **The loader allowlist excludes data the tests need.** It allows only quest-profile, quest-system, shop-hours, drink-quests, building-collision and town-clock. Yet drink-quests.test must read `city-geodata.js` plus the JSON data.
31. **The loader is probably unnecessary.** Node v23.7 here imports these `.js` ES modules directly through syntax detection; I imported `city-geodata.js` and `city-config.js` without flags. The VM `SourceTextModule` loader adds an experimental-flag dependency to solve a problem that isn't there, and the design pins no Node version.
32. **The manifest is brittle and has no update path.**
    - It is keyed by sign index and requires exactly 761 rows. Adding *any* sign anywhere (a dentist) shifts indices and disables both quests.
    - No script, owner or procedure exists to regenerate the 78-entry manifest or the SHA-256 audit reference.
    - The hash input ("rawTypes") is named but not defined reproducibly.
33. **Grouping rests on undefined "evidence".** "Evidence of the same physical business/entrance", "evidence identifies it as a separate branch" and "conflicting branch/entrance evidence" have no defined source or data.
34. **There are two vertical and range regimes.** "About 25 m / about 2.5 m" appears in the Technical Plan versus exact values in the Detailed Implementation.
35. **Opening identity can diverge.** A grouped TeaHaus representative uses biz 5 (sign 274; threshold 0.09) while the other sign's bay uses biz 102 (threshold 0.039). The two doors of one "venue" can render different open states. The design reports this but doesn't decide what the player should see.
36. **The labels don't fit the venues.** "Buy coffee" appears at tea shops, delis (Amer's, Juicy Kitchen) and farm stops (Argus), because the label follows the definition, not the venue.

### E. Text that assumes conversation history a fresh reader lacks

37. Undefined referents: "the agreed State Street start," "the billing clarification," "the user's latest clarification," "the old exact-0.6 m rule," "this transaction boundary supersedes the earlier requirement that the storage call itself finish before the deadline," "the original cafe-only approach," and "the peanuts drafts." A fresh implementer cannot tell which earlier rules are dead.
38. The document is about 520 lines, dominated by transactional and recovery minutiae for a $5 local-only purchase. The core gameplay questions get little or no treatment: is it fun, is it beatable, what does success look like, what sounds or haptics play. The ratio suggests effort went into reviewer-proofing rather than feasibility.
39. `Web/README.md` and `Web/js/README.md` are untracked in git. "Already exists in the reviewed checkout" is true only for this working tree.

### F. Things that should have been considered

40. **No measured feasibility.** There is no target success rate, playtest criterion or reachable-route analysis, despite readily computable data (see item 10).
41. **Accessibility of a hard time limit.** The timer cannot be extended (WCAG 2.2.1). There is no screen-reader countdown cadence (e.g. 60/30/10 s), only "don't announce every frame."
42. **Content and real-world concerns.** Bar Run gamifies buying drinks at real, named bars for a student audience. Real brands are used (7-Eleven, Starbucks, named bars). In-game hours that differ from real hours may send players to real closed venues.
43. **No logging or telemetry spec**, even though the project already uses `log()` for Lamp agent debugging, and the failure taxonomy is large.
44. **No schema migration or downgrade policy** beyond "unknown versions are invalid," so a rollback bricks the wallet with a blocking error.
45. **No result feedback design.** Purchase and success audio, rumble and celebration are unspecified.
46. **No guard on time-of-day manipulation.** Changing the system clock before Start can pick the period. That may be acceptable, but it isn't stated.
47. **The design's starting premise is wrong, and it doesn't adjust.** The spawn neighbours three cafe venues and a fourth, Starbucks, is close by. The design never considers whether start-adjacent venues should be excluded or whether that hurts the challenge.
