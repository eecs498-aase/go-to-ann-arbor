# Goldfish comprehension report: `docs/designs/coffee-shop-quest.md`

**Sources read:** the design doc (546 lines) and the verification ledger it names, `docs/audits/coffee-shop-quest.md`. I spot-checked these referenced files: `Web/js/town-clock.js`, `game-clock.js`, `shop-types.js`, `buildings.js`, `building-footprints.js`, `tsl-materials.js`, `Web/lamp-game.js` (save/load), `Web/data/addresses.json`, `city-config.js`, `districts.js`, `traffic.js`, `building-collision.js`, `terrain.js`, `controllers.js` and `main.js`. All 25 existing files the doc references are present. The five new modules and `tests/` do not exist yet, as expected. I did not read docs/egm.

## 1. What the document is trying to accomplish

It adds two small, repeatable single-player on-foot challenges to the Ann Arbor game, plus the smallest quest system that supports them.

- **Coffee Run** (cafés and tea shops) is offered 06:00–18:00 game time. **Bar Run** is offered 18:00–06:00.
- The player starts on the S State St sidewalk outside 318 S State St (address anchor world (598, 106)) and must buy a $5 drink at three randomly drawn venues within 2 km. The venues can be visited in any order.
- **Time limit:** D = max(240, 10·ceil((1.3·T/6.0 + 60)/10)) seconds. T is the shortest straight-line tour from the spawn through the three standing points (best of the six orders). There is no cap.
- **Wallet:** one persistent local wallet in integer cents, starting at $1,000.
  - You need $15 to start, but nothing is charged at start.
  - Each purchase is $5 and completing all three pays $50.
  - Abandoning after controls unlock costs $5. Abandoning before unlock is free.
  - Spending stays spent on failure. Being unable to afford a run is an accepted outcome.
- **Venue rules:** selected venues must stay open for the whole possible attempt window, using the game's existing simulated shop hours.
- **Guidance:** 200 m world-grid search squares on the maps, plus doorway markers within 25 m. There are no pins, routes, distance counters or hints.
- **Explicitly out of scope:** menus, caffeine and drunkenness meters, a backend, split-screen play, scripting.

## 2. How the system works today (verified where noted)

- **Clocks.** There are two clocks, and the doc is right that their fixed presets differ.
  - `town-clock.js` `townTime` uses `LOOK_HOUR = {midday 12.5, golden 18.75, twilight 20.5, midnight 0.25}`. Under Now it reads America/Detroit time at whole-minute precision.
  - `game-clock.js` `PRESET_TIME` uses 12:00, 19:30, 20:40 and 23:00.
  - `main.js` `selectTime()` calls `setShopHour(townTime(timeId).hour)`. Now is refreshed every minute and when weather arrives (`askWeather` calls `selectTime('now')`).
- **Shop hours.** `shop-types.js` has a private `HOURS` table, e.g. cafe [6.5, 19.5, 2] and bar [15, 26.2, 1], and `shopOpenShares(hour)` turns it into piecewise-linear ramps.
  - Each business gets `bizNumber(i) = (i*97+31)%251+2`. This is a hash with collisions, which the doc acknowledges.
  - The shader's open test is `step(fract(bay.y*0.6180339), share-0.001)` (`tsl-materials.js:788`).
  - Door position is `doorX = mix(width-1.36, 0.24, doorLeft)`, 1.12 m wide (`tsl-materials.js:795–796`).
- **Shop frontage.**
  - `buildings.js:607` sets `r.signFronts = !r.storefronts && kind!==5 && kind!==6 && (i<5||i>7) && height>=3.1`. The doc calls the loop index `i` "bucket".
  - `building-footprints.js:62` calls `shopWallRow` only on outer walls (`!i`) that are not party walls, and only when `storefronts || signFronts`. Every inner-ring (courtyard) wall gets kind `WALL_KINDS.rear`.
  - `shopWallRow` rejects walls whose bay width is under 2.4 m, signs more than 0.7 m off the 0.18 m line, and facing cosines under 0.9. Signs are placed in order along the wall; the first wall to claim a sign keeps it. `SHOP_BAY_ROWS` = 2048.
- **Persistence.**
  - `lamp-game.js` `save()` writes `localStorage['lamp.save.'+name]`. Serialization errors propagate, and a `setItem` error returns false.
  - `load()` returns null both for a missing key and for an unreadable one. That is why the doc requires raw reads.
  - A comment in `main.js` (near line 1146) says preview `save()` is kept "to one play". This agrees with the doc's position that preview is unsupported.
- **Address.** `addresses.json` is a flat array of [x, z, number] triples. The aligned triple `[598, 106, 318]` exists at index 41268.
- **Other existing pieces.**
  - `nearestRoads`, `neighborhoodAt`, `historicDistrictAt` and the `building-collision.js` polygon exports all exist.
  - `traffic.js` `rideHeight`/`readTrafficBody` are private, and vehicles carry `half`/`halfL`/`halfWidth`/`yawOffset`, as the doc says.
  - `controllers.js` has `teleportActiveTo`, `boardTrain`, `resumeTrain`, `getOnBus`, `isPointOnSidewalk`, `personRoof`, `roofHeightAt`, `collisionBody` and `buildingContact`.
  - `terrain.js` has no `terrainGridReady` yet; `groundHeight` is internal.
- **Missing feature pieces.** There is currently no quest system, wallet, or travel or time-change restriction mechanism.

## 3. Changes the feature introduces (23-file scope)

**New files**
- `quest-profile.js`: a canonical JSON profile with an exact key order, validated with exact string comparison before every write. It handles purchase, reward and penalty transactions, pending failure records, and Retry saving.
- `quest-system.js`: the lifecycle manager.
  - It runs through these states: preparing_location, targets_chosen, activation_committed, certifying, playing, terminal.
  - Its key mechanisms are the validity certificate, a single synchronous unlock sample, a fixed terminal-reason precedence, and binding generations for hot edits.
- `shop-hours.js`: the extracted pure schedule logic, full-window open intervals that handle midnight and DST, and the dual-clock elapsed calculation. That calculation combines Date and performance time with a high-water bias and fails with `clock_changed` on a backward jump over 2,000 ms.
- `drink-quests.js`: the two quest definitions, the embedded 78-entry source manifest, name normalization, all-pairs 12 m grouping, destination IDs, entrance resolution, the bounded spawn search (0.5 m grid within 40 m), and the pure reach predicate.
- `quest-ui.js`: the quest panel, cards, timer, markers, single-modal ownership, and a touch Buy button that acts on click only.
- Tests: three test files plus `tests/quest-module-loader.mjs` (based on vm.SourceTextModule).

**Changed files**
- `shop-types.js`: imports the shared schedule, adds a frontage accessor, and adds `setQuestFrontSigns` with relaxed placement for the 62 quest signs. Those signs are placed first, may sit up to 1.5 m off the wall and 45° off the wall's facing, may use bays down to 1.6 m, get reserved rows, and are the only signs placed on quest-only records.
- `buildings.js`: sets `signFronts='quest'`.
- `building-footprints.js`: lets quest-only records use courtyard walls.
- `terrain.js`: adds readiness tracking for streamed ground, `terrainGridReady`, and a factored exterior-ground calculation.
- `controllers.js`: adds an action-policy guard, a quest placement path, and read-only local queries.
- `main.js`: wires the clock adapter (Now gets sub-minute precision, and `setShopHour` is called every frame under Now), splits time requests into user, automatic and restore paths, keeps the session across hot edits via `hot().keep('questSessionV1')`, and adds input ownership, action guards and page-hide recovery.
- `city-map.js`: adds the dynamic search-cell overlay and teleport guards.
- `gamepad-controls.js`, `touch-controls.js`, `index.html`, `style.css`, and three READMEs.

## Ambiguities, inconsistencies and risks a fresh implementer would hit

1. **The verification ledger is stale against the design.**
   - `docs/audits/coffee-shop-quest.md` still says the spawn search is "within 20 m", both in its Settled decisions and its Spawn checklist row. The design says 40 m and says that changing the bound requires a design amendment.
   - The ledger says the scope has "21 explicit paths"; the design says 23.
   - The design makes this ledger the authoritative holder of the manifest and group table, so an implementer would be checking against conflicting acceptance text.
2. **The `buildings.js` rule may over-apply.** The doc says "Keep that result. Where it is false, set `signFronts='quest'`."
   - That expression is also false for records with `storefronts=true`. If one of those holds a quest sign, it would become quest-only.
   - On a quest-only record only quest signs get bays, so every other business on that storefront building would lose its bays. The doc separately says non-quest bay allocation is "unchanged".
   - The intent was probably `!storefronts && !signFronts`, but this is unstated.
3. **Courtyard walls stay "rear" walls.** `building-footprints.js` assigns `WALL_KINDS.rear` to every inner-ring wall regardless of `signRow`. The doc says to pass courtyard walls to `shopWallRow` but does not say to change the wall-kind formula, and it is unproven that the shader renders a storefront on a rear-kind wall.
4. **The 1.6 m bay may not render properly.**
   - Bay width is uniform across a wall (W/bays). The sign's drawn width is `max(width-0.7, 2)`, which exceeds a 1.6 m bay.
   - Nothing in the doc checks that `createStorefront` renders sensibly below 2.4 m. This is tested only by rendered acceptance.
5. **Wording conflicts about the timer.**
   - The `index.html` section says "The fixed limit is essential… no extension control", but the limit now scales per trio.
   - The Problem section says "four minutes, extended for trios that are far apart". That is consistent with the formula, but "fixed" in `index.html` is a leftover.
6. **There are two different "Retry" actions.** The quest card's Retry (start again) and Retry saving share a word. The doc separates them, but the labels could confuse players.
7. **The `teleportActiveTo` caller mapping is incomplete.**
   - `main.js` calls it at lines 1124 (`startInHelicopter`), 1144 (`restorePlace`), 1155 (first-play starts), 1928 (`resetGame`) and 1987 (`goToStart`).
   - The doc's mapping covers hot `restorePlace`/`startFrom`, split screen and vehicle exit. Cold-start `restorePlace` and first-play `setMode`/teleport calls must run before the policy is active, or after recovery. The doc does not state that ordering.
8. **Identifying the State Street road is unspecified.** The doc says to use the nearest "S State St" road from `GEO.roads`, with the second field as width. It does not say which field holds the name or how to match it.
9. **Claims I could not verify from source:**
   - "From about 02:20, fewer than three bars are open" and "at least 12 cafés from 06:00" depend on the bizNumber thresholds. The doc defers these counts to acceptance.
   - The 37%/46% infeasibility figures and the 27.65 m and 1.7 m × 15 m geometry come with no derivation in the doc.
10. **Runtime convention breach.** The doc deliberately breaks lamp-game.js's rule against reading localStorage or the clock directly, and justifies it. A reviewer should know it is intentional.
11. **The doc is very dense.** Several rules are repeated in three or four places: the admission boundary, pending failure, and certificate and unlock. That makes drift likely, and item 1 is already an example. The behaviour itself is specified in great detail; the risk lies in consistency between sections and with the ledger, not in missing intent.

**Overall:** a fresh agent can understand the goal, the current architecture and the intended changes. The main blockers to implementing exactly as written are items 1–3 and 7.
