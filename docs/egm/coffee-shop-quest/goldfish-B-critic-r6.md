Critique of docs/designs/coffee-shop-quest.md

I checked the design against the source files it names: shop-types.js, buildings.js, building-footprints.js, tsl-materials.js, shop-interiors.js, town-clock.js, game-clock.js, lamp-game.js, controllers.js, traffic.js, city-config.js, districts.js, terrain.js, main.js, GEO data and docs/audits/coffee-shop-quest.md. I also recomputed the venue data with throwaway Node scripts in the scratchpad. These parts are correct: the 761/78/39+23/38+23 counts, the SHA-256, the TeaHaus ID, the address triple [598,106,318], the 27.65 m anchor offset, the 5.5 m half-width of the nearest segment, the 8.2 m/s top speed, the D values (240/240/250/390/710), "37% Coffee Run" (I get 37.1%), "12 cafés at 06:00", and the door geometry. Everything below is a problem.

## A. Blocking defects in the new builder change (shop-types.js / buildings.js / building-footprints.js)

1. **The quest-only flag would remove every non-quest business from regular storefront buildings.** The existing rule is `r.signFronts = !r.storefronts && r.kind !== 5 && ...` (buildings.js:607). The design says "Where it is false, set `signFronts = 'quest'`". That expression is also false for every record where `storefronts === true`. Those records would be marked quest-only, and the design says quest-only walls "place only quest-frontage signs". So every ordinary downtown storefront building near a quest sign would lose all its other named businesses. The rule must be limited to `!storefronts` records that fail the other parts of the test.

2. **Quest bays narrower than 2.4 m would have no door.** The design lets a quest sign use a bay as narrow as 1.6 m. But the shader in `createStorefront` (tsl-materials.js:756) multiplies its mask by `step(2.4, width)`. A bay under 2.4 m draws no storefront, no door and no open/closed state. tsl-materials.js is not in the 23-file scope, and the design says shader edits need an amendment. So relaxation (3) produces bays that can never have a rendered door. The fix needs either a scope change to the shader or dropping the 1.6 m rule.

3. **Courtyard walls never render as shops.** building-footprints.js:63 sets `kind = i ? WALL_KINDS.rear : ...`. An inner-ring wall stays "rear" whatever `shopWallRow` returns. The design only says to pass courtyard walls to `shopWallRow`. It doesn't change the wall kind, and it doesn't check that `shopWallRow`'s normal assumption ("building on the left", outward normal (-dz, dx)) holds for reversed hole rings. As written, courtyard quest venues get a texture row but no storefront.

4. **The relaxed placement rules apply to all 62 quest signs, including ones that already place correctly today.** "Up to 1.5 m off the wall, 45° off the normal, first qualifying wall in build order" lets a wall built earlier (bucket order) claim a sign that currently attaches to its real facade. That could be a side wall or a neighbour 1.2 m away. Correct storefronts could move to the wrong building. A strict-first pass, with relaxed rules only for signs still unplaced, is needed but not specified.

5. **The design contradicts itself about other businesses' bays.** It says quest signs are "placed before other signs on the same wall" and that a texture row is reserved for each unplaced quest sign. It also says "Every other business's bay allocation is unchanged", and acceptance requires that "bays of non-quest businesses are unchanged". Placing quest signs first changes neighbours' bays, including the rule that lets an unowned bay borrow the business one or two bays away (shop-types.js:189-198). That acceptance check fails by construction.

6. **Whole facades change appearance, despite "No other building, facade, or streaming behavior changes".** Once a wall gets a non-zero row, its whole wall kind becomes `WALL_KINDS.shop` (building-footprints.js:64). On a University, city or museum wall (for example the building that probably holds UMMA Cafe), every bay along that wall becomes a generic shop window with display glass, not just the quest bay. This is a visible regression on buildings that aren't shops, and the design doesn't mention it.

7. **Scaffold sheds can block the new doors.** `namedFront` (the check that keeps scaffold sheds off named shopfronts) uses the strict rule: 1.2 m, cos > 0.8. Building details (sheds, awnings) are placed in buildings.js before `beginShopBays` and before quest bays exist. A sign that places only under the relaxed rule can get a scaffold-shed collider across its new door. That is a structural catalog defect, and the only fix is in building-details.js, which is out of scope.

8. **The quest sign set isn't wired into the rebuild trigger.** The buildings cache in main.js:474 lists its source files, and drink-quests.js isn't among them. The design says main calls `setQuestFrontSigns` "before every rebuild" but never adds drink-quests.js (or the manifest) to that list. Editing the manifest during play won't rebuild the frontages.

9. **"Add builder to scope" still leaves categories blockable forever.** Venues on houses.js records, and signs found only on party (lot-line) walls, remain "catalog defects". Under the category-blocking rule, one of them disables Coffee Run or Bar Run permanently, and the fix is out of scope. The decision didn't close the hole it was meant to close.

10. **Signs could sit visibly off their walls.** Signs accepted 1.5 m out and 45° off the normal would hang that way. `signPlace` re-centres position but the design doesn't say the sign's rotation or offset is normalised.

## B. Start / spawn search

11. **The spawn band uses the wrong road width for much of the 40 m search area.** The nearest S State St record is a 26.6 m segment, z 92.7 to 119.3, width 11. The records just north and south are 15.8 m wide (half-width 7.9). N University Ave meets State at (625.9, 119.3). The 40 m disk covers roughly z 66 to 146. Using that one segment's 5.5 m half-width gives a band 5.98 to 9.62 m from the centreline. Where the road is 15.8 m wide, that band starts inside the roadway. The design is also unclear whether "projected distance" uses the infinite line or the clamped segment.

12. **`isPointOnSidewalk` doesn't prove a point is on a sidewalk.** It returns `!!blockAt(x,z)` (controllers.js:2409), which is true anywhere on a curb island, including building lots and plazas. The design treats it as sidewalk evidence. Only the band check (point 11) carries that meaning.

13. **The spawn is effectively at a café door.** Amer's Delicatessen (615.8, 91.8) and Chicago Reds (615.9, 98.9) sit on the facade beside the spawn band. Their standing points, 0.6 to 1.4 m out, overlap the band, so a doorway marker and Buy prompt may be live at the moment of unlock. The design doesn't say whether that's intended.

## C. Economy and exploits

14. **The low-funds warning threshold wasn't updated for the $5 abandon penalty.** The worst failure (two purchases then Abandon) now costs $15. So any balance from $15 up to but not including $30 can end below $15. The design still warns only for $15 to $25. At $25, the worst failure leaves $10 with no warning. The tests pin the same wrong boundary.

15. **The abandon penalty is easy to avoid.** "Leaving the page is not charged" and timeout costs nothing extra. A player can Start, see the trio at unlock, then reload (free, instant) or wait out the timer (free). Reroll protection only works against players who use the Abandon button. The design calls rerolling "costed" without addressing reload.

16. **The time limit may leak route length before the free abandon window closes.** D is set at selection, before unlock, while Abandon is still free. The UI must show "the attempt's time limit", but the design never says it stays hidden until unlock. If it's visible during preparation, players can free-reroll for D = 240. 19.7% of Coffee Run trios get D = 240, and many of those are very short tours, so this is a real easy-trio selector.

17. **Penalty when the game itself blocks progress.** If an objective becomes unbuyable through no fault of the player (local loading, a hot-rebuild catalog loading state, an entrance blocked by a vehicle), Abandon still costs $5. The design doesn't consider that case.

18. **Parked cars are treated as temporary but never move.** Parked cars, the player's own car or trailer, and loose boats are all "temporary occupancy", never a catalog defect. A deterministically parked car in front of a door makes that venue unbuyable in every run, with no defect reported and no reroll.

19. **The tests' money expectations are ambiguous.** "$1,000 to $995 after one purchase/failure" is wrong if the failure is Abandon after unlock, which gives $990.

20. **Saved records can't show whether the abandon penalty applied.** A failed/abandoned record with three targets looks the same whether Abandon happened before unlock (free) or after (charged), because activation-before-unlock also stores three targets. Validation and Retry saving can't check the balance change. "Inconsistent terminal state" rejection is therefore unenforceable for this case.

## D. Time limit formula and selection

21. **Nothing tests whether the D formula is fair.** It uses straight lines times 1.3, from canonical sign or standing coordinates. It ignores the Huron River, railway, freeway, building blocks and slopes. There is no acceptance test that the hardest trios can actually be finished; the whole fix rests on unvalidated constants. My computed D ranges: Coffee Run median 420 s, 90th percentile 660 s, maximum 1,150 s (T up to about 5 km). Bar Run median 480 s, maximum 790 s. No upper cap is chosen, and the effect of near-20-minute runs on late-night eligibility isn't discussed.

22. **"46% of Bar Run trios" doesn't quite match.** With a spawn about 20 m east of the anchor I get 47.2%. The figures depend on an unstated spawn point and standing points.

23. **Card availability is ambiguous.** Cards show "fewer than three full-window-open venues", but D isn't known before the draw. The card presumably uses 240 s while the draw uses expiry plus D. A card can say available and preparation then fail after 64 rounds ("Too few venues stay open long enough"), for example near 02:20.

24. **The late-night cutoff depends on D.** "Fewer than three bars from about 02:20" holds only for a 240 to 300 s window. With 300 s the cutoff is about 02:25. With 600 s it is 02:20. With 1,200 s it is 02:10.

25. **The wrong-period advice can be wrong.** Coffee Run's reason "choose Midday or Now" is wrong when it's actually night in Ann Arbor under Now.

26. **The index.html section still says "The fixed limit is essential".** That is left over from the fixed four-minute timer.

## E. Clock and host claims not supported by the referenced files

27. **"In Lamp's preview the runtime sets the clock before other code reads it" isn't backed by lamp-game.js.** lamp-game.js never overrides Date or performance. The claim is unverified.

28. **main.js already says preview saves are per-play.** main.js:1150 reads "Kept with Lamp's save(), which the preview keeps to one play". So the main development host gives a fresh $1,000 every play, contradicting the "Confirmed host policy" of one persistent project wallet. The design only hedges that preview "may see" per-play storage.

29. **The quest panel and per-frame shop hour.** The design calls per-frame `setShopHour` cheap, but the subminute hour comes from `townTime`, which runs `Intl.DateTimeFormat.formatToParts` every frame. The design also doesn't say the per-frame path must bypass `selectTime`, which does lighting, crowds, traffic share, weather and the colour grade.

## F. Traffic and obstruction

30. **The dynamic obstruction list is incomplete.** It covers only `trafficSystem.cars` and `buses`. `highwayTraffic`, `arterialTraffic`, special vehicles, police cruisers, curb carts, motorcycles and scooters aren't listed. Moving bodies with no collision record are ignored, so a purchase can pass through them.

31. **The length rule differs from the existing one.** The design uses the larger of `v.half` and `v.halfL`. `readTrafficBody` uses `v.halfL ?? 2.18`. Behaviour when neither is finite is unspecified.

32. **Police are never mentioned.** Wanted levels, foot pursuits and knock-downs ("caught up with... on foot", traffic.js:3939) during a quest aren't covered. `resetGame` is guarded, but nothing says what a pursuit ending does during a run.

## G. Labels and guidance

33. **The broad-label order is mostly dead logic.** `neighborhoodAt` uses 52 polygons that "tile the town" (districts.js). Every current venue gets a neighbourhood name, and 37 of 61 are "Downtown". The historic-district, street and "State Street area" branches never fire for current data, so the label carries almost no information.

34. **Same-name branches can be hard to tell apart.** Curious Coffee ×2 and Sweetwaters ×2 are both in radius and can be drawn together. Telling them apart rests on area labels that may both say "Downtown".

## H. Door geometry

35. **"Left edge" isn't tied to a direction.** The door formula says 0.24 m from the left edge or width minus 1.36 m. building-footprints.js reverses the wall's u coordinate for some walls (the `reverse` flag, `walls.push(reverse ? 1 - k%2 : k%2, ...)`). The design never states which end "left" is in `shopBays`' (ux, uz) frame, and only says to verify against consumers. This is an unresolved geometry contract, not just an acceptance check.

## I. Stale and contradictory references

36. **The audit ledger contradicts the design.** docs/audits/coffee-shop-quest.md, which the design calls the authoritative fixture, still says the spawn search is "within 20 m" (twice) and "21 explicit paths". It says nothing about the scaled timer, abandon penalty or builder change. The design says 40 m and 23 files.

37. **Some named helpers aren't where the tests can load them.** `buildingContact` lives in controllers.js, a browser module that the Node loader excludes. Yet drink-quests tests are told to "exercise the actual production pure shape calculations" for endpoint clearance. Which pieces are pure and loadable is unspecified. Separately, `terrainGridReady` and `exteriorGroundAt` are correctly new, but `requestTimePreset` and `refreshSelectedTime` don't exist yet (main.js only has `selectTime`). The design doesn't map existing callers, such as weather at main.js:3079 and startFrom at main.js:3991, one by one.

38. **Cold reloads could restore a snapshot.** Lamp's runtime keeps a snapshot in localStorage (`lamp.live`) and reopens with it on a fallback reload. The design extends snapshot/startFrom with "quest identity" but doesn't say startFrom must ignore it on that reopen path. It only says the profile is never overwritten from a snapshot.

## J. Smaller gaps

39. Draw order versus A/B/C labels is never stated.
40. Quickly and Champs Lounge (7.6 m apart) and Curious Coffee and Bløm Mead (7.5 m apart) are both quest signs. Under quest-first allocation they compete for adjacent bays, and the loser becomes a defect.
41. The "Coffee" classification includes a deli, Juicy Kitchen, The Jefferson Market and Argus Farm Stop. The design takes the classification as given without saying whether these belong in Coffee Run.
42. Fixed street furniture as a structural defect needs an out-of-scope fix, and that fix path isn't named.
43. There is no performance budget for the 1 Hz card refresh, which runs full-window opening intervals over 61 venues.

Files referenced: /home/angad/aase/go-to-ann-arbor/docs/designs/coffee-shop-quest.md, /home/angad/aase/go-to-ann-arbor/docs/audits/coffee-shop-quest.md, /home/angad/aase/go-to-ann-arbor/Web/js/shop-types.js, /home/angad/aase/go-to-ann-arbor/Web/js/buildings.js, /home/angad/aase/go-to-ann-arbor/Web/js/building-footprints.js, /home/angad/aase/go-to-ann-arbor/Web/js/tsl-materials.js, /home/angad/aase/go-to-ann-arbor/Web/js/controllers.js, /home/angad/aase/go-to-ann-arbor/Web/js/main.js, /home/angad/aase/go-to-ann-arbor/Web/js/traffic.js, /home/angad/aase/go-to-ann-arbor/Web/js/districts.js, /home/angad/aase/go-to-ann-arbor/Web/lamp-game.js.
