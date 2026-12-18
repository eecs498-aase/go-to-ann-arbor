## Goldfish comprehension report: docs/designs/coffee-shop-quest.md

Sources I used: the design doc, `docs/audits/coffee-shop-quest.md` (the doc names it as its verification ledger), and targeted reads of the referenced source files (`town-clock.js`, `game-clock.js`, `shop-types.js`, `tsl-materials.js`, `shop-interiors.js`, `lamp-game.js`, `city-config.js`, `districts.js`, `terrain.js`, `controllers.js`, `main.js`, `city-map.js`, `traffic.js`, `building-collision.js`, `shop-types.json`, `addresses.json`, `city-geodata.js`). I did not read docs/egm or any README. I modified nothing.

---

### 1. What the document is trying to accomplish

It adds two small, repeatable on-foot challenges to the Ann Arbor exploration game. It also adds a minimal quest framework that later quests can extend.

- **Coffee Run** (cafés, tea shops included) runs in the daytime: game hour 06:00 up to but not including 18:00.
- **Bar Run** (bars) runs at night: 18:00 up to but not including 06:00.
- **Each run:**
  - The player starts on foot outside the 7-Eleven by ONDO, at 318 S State St (address anchor world (598, 106)).
  - Three venues are drawn at random. Each must be within 2 km of the anchor and open for the whole upcoming 4-minute window.
  - The player must buy one $5 drink at each of the three, in any order, within 240 s.
- **Economy:**
  - A persistent local wallet starts at $1,000.
  - Starting a run needs $15 but charges nothing.
  - Each purchase costs $5, and purchases stay spent if the run fails.
  - Success pays $50, so a successful run nets +$35.
  - Going below $15 permanently disables both quests. This is accepted on purpose: there is no refill.
- **Guidance:**
  - The map shows 200 m search squares on a fixed world grid, labelled A/B/C with broad area names.
  - A doorway marker appears within about 25 m of a target.
  - There are no exact pins, routes, distance readouts or hints.
- **Non-goals:** no backend, accounts, cloud saves, multiple tabs, menus, inventory, caffeine/drunkenness meters, or scripting language. Menus and the two meters are listed as future ideas.

Most of the doc is not about the gameplay itself. It is about getting a few things exactly right:
- money transactions that survive storage failures and page exits
- a deadline clock that cannot be cheated or stalled
- opening-hours eligibility that matches what the game renders
- blocking every travel/teleport/time-change path during a run
- hot-edit (Lamp) survival
- deterministic catalog identity

### 2. How the system currently works (checked against source)

- **Clocks.** There are two existing clocks with different fixed-preset hours, and the doc correctly says they must not be mixed up.
  - `town-clock.js` `townTime(timeId, ms)`: `LOOK_HOUR = { midday: 12.5, golden: 18.75, twilight: 20.5, midnight: 0.25 }`. "Now" uses America/Detroit time with minute precision only (`hour + minute/60`).
  - `game-clock.js` `PRESET_TIME`: midday 12:00, golden 19:30, twilight 20:40, midnight 23:00. This one is used by Burton Tower and the stars.
  - `main.js` `selectTime(timeId)` calls `setShopHour(townTime(timeId).hour)`, so storefront opening follows townTime. Time-preset buttons (line ~2643) and the periodic Now refresh (line ~3079) both go through `selectTime`. The split into `requestTimePreset` / `refreshSelectedTime` that the doc wants does not exist yet.
- **Opening hours.**
  - `shop-types.js` has a private `HOURS` table, e.g. `cafe: [6.5, 19.5, 2]`, `bar: [15, 26.2, 1]`. `shopOpenShares(hour)` turns it into a piecewise-linear share per category, with overnight handled through `hour + 24`.
  - Each named business has `bizNumber(i) = (i*97+31)%251+2`, derived from the sign index.
  - A bay is open when `fract(biz*0.6180339) <= share - 0.001`. Both the `tsl-materials.js` shader (line 788) and `shop-interiors.js` (lines 154/623) use this rule, as the doc says.
- **Doors.** In `tsl-materials.js` `createStorefront`, `doorX = mix(width-1.36, 0.24, doorLeft)` and the door is 1.12 m wide, so its centre is 0.8 m from the chosen edge. `bayDoorLeft(biz, col) = (biz+col)%2===1`. This matches the doc.
- **Venue data.**
  - `GEO.signs.list` holds 7 values per sign. `shop-types.json` has 761 classifications and 78 cafe/bar entries.
  - I recomputed from the audit manifest: 39 cafe and 23 bar signs are within 2,000 m of (598, 106). Every manifest category matches `shop-types.json`.
  - I did not independently verify the 38 cafe / 23 bar group counts (only TeaHaus 274/275 merging), the SHA-256, or the 761 sign rows. I only confirmed there are 761 classifications.
  - `addresses.json` contains `598,106,318`.
- **Persistence and randomness.**
  - `lamp-game.js` `save(name, v)` JSON-stringifies and calls `localStorage.setItem('lamp.save.'+name)`. It returns false on a setItem error; a stringify error throws.
  - `load` returns null both for a missing key and for a read or parse error. The doc rightly says not to use `load` to detect "absent".
  - `random()` is xorshift64*, seeded from `Date.now()`, and returns `q/16777216` (24-bit), as the doc says.
  - `hot(import.meta).keep(key, build, {lasting})` exists.
- **Geography helpers.**
  - `neighborhoodAt` and `historicDistrictAt` are exported from `districts.js`. `nearestRoads(x, z, radius)` is exported from `city-config.js` and used elsewhere.
  - `sidewalkHeight: 0.22` is in `city-config.js`. `controllers.getGroundHeight` adds it when `isPointOnSidewalk`.
- **Entry points the doc wants guarded all exist:**
  - `main.js`: `selectMode`, `travelBy`, `goToStart`, `resetGame`, `getInOrOut`, `startInHelicopter`, `teleportTo`, `toFishingSpot`, `startChampionFlyover`, `joinSecondPlayer`, `closePopovers`, `[data-teleport]` buttons, `gamepadControls.viewIsSplit`
  - `controllers.js`: `teleportActiveTo`, `boardTrain`, `resumeTrain`, `enterOrExit`, `getOnBus`, `roofHeightAt`, `personRoof`, `_personStanding`, `_colliderCells`
  - `city-map.js`: `goToSearch`, `onTeleport`, `fullStatic`, `miniCache`
  - `traffic.js`: `rideHeight`, `readTrafficBody`, though these are internal functions, not exports
  - `building-collision.js`: exports `polygonContact` and `polygonSegmentFraction`
- **What does not exist yet:** any quest, wallet, timer or quest UI. None of the five new modules or the `tests/` directory exist.

### 3. What changes the feature introduces

The doc declares a closed scope of 21 files:

- **Five new modules:**
  - `quest-profile.js`: a versioned wallet/attempt record in integer cents with strict validation. It uses one whole-record synchronous write per transaction and a pending failure record for "Retry saving".
  - `quest-system.js`: the lifecycle manager. Phases are preparing, then active, then succeeded/failed. In-page substates are preparing_location, targets_chosen, activation_committed, certifying, playing, terminal. It handles the validity certificate, the 60 s preparation limit, a 240 s deadline that starts when controls unlock, a fixed order of failure reasons, and binding generations for hot edits.
  - `shop-hours.js`: the HOURS table pulled out into a pure module, plus open-interval logic covering the full 4-minute window (DST-aware for Now). It also holds the dual-clock elapsed adapter (Date.now plus performance.now, with a high-water bias; a backward jump over 2,000 ms fails the run with `clock_changed`).
  - `drink-quests.js`: the two definitions; the embedded 78-entry manifest; name normalization; grouping duplicate signs (every pair within 12 m); destination IDs built as JSON tuples; picking one representative entrance per venue; 0.6–1.4 m standing-point search; reach and endpoint geometry checks; partial Fisher–Yates draw; area labels; deterministic sidewalk spawn search on a 0.5 m grid within 20 m.
  - `quest-ui.js`: the cards, a single owner for modal focus, markers, and a touch purchase button that only responds to click.
- **Nine changed files:**
  - `shop-types.js`: imports the shared schedule; adds a read-only accessor for storefront bays and a frontage generation counter.
  - `terrain.js`: a readiness promise for streamed ground, plus a point-ready state.
  - `controllers.js`: an action-policy callback, guarded transport paths, a dedicated quest placement call, and read-only ground/space/obstacle queries.
  - `main.js`: wires everything together, adds the world-clock and elapsed adapters, splits time requests, guards actions, keeps a hot session container `questSessionV1`, adds page-hide recovery and input ownership.
  - `city-map.js`: a dynamic overlay for the search cells, teleport guards, and a quest opener inside the map.
  - `gamepad-controls.js`, `touch-controls.js`, `index.html`, `style.css`.
- **Tests:** three Node test files plus a `vm.SourceTextModule` loader.
- **READMEs:** three updates.

---

### Ambiguities, gaps and risks

1. **Fixed presets make Coffee Run almost unplayable.** Business hours come from townTime: golden 18.75, twilight 20.5, midnight 0.25. Only the midday preset (12.5) is daytime, so a player on golden, twilight or midnight can never start Coffee Run without switching to midday or Now. The rules imply this, but the doc never says it outright, and it does not say whether the card should tell the player to change the preset.
2. **Predictable unavailability windows are not spelled out.** From the existing HOURS table:
   - The bar share hits 0 around 02:42, so Bar Run is unavailable from roughly 02:30–02:42 until 06:00. The doc's acceptance list does mention "unavailable late-night periods with too few open bars".
   - The café share is only 0.25 at 06:00 and ramps up from there, so Coffee Run may be unavailable early in the morning too.
   The doc gives no expected numbers, and I did not compute how many venues are open per hour.
3. **The spawn heading depends on an unstated axis convention.** The design says to face "toward decreasing world z"; the audit says "northbound". These agree only if −z is north. The manifest data suggests it is (Casey's and Gandy Dancer have large negative z), but neither doc states it.
4. **Terrain point-height readiness is underspecified.** drink-quests says "terrain.js exposes readiness separately from point height", which reads as if it already exists. The audit says to add it, but the `terrain.js` section only describes the async streamed-ground readiness. The point-query readiness change is implied rather than listed.
5. **"Preserve the first Lamp runtime import"** (main.js section) is unexplained. I assume it means keep the existing `import ... from '../lamp-game.js'` on line 2. The doc also does not discuss how Lamp's `random()` draw counter ("skip the draws its build made") interacts with hot edits. Probably harmless, since selection happens once per attempt, but it is unaddressed.
6. **Several rules cite conversation history I cannot see:** "agreed", "the user's latest clarification", "billing clarification", "user-approved". The decisions themselves are stated, so implementation is not blocked, but their rationale and provenance cannot be checked.
7. **The ledger file is untracked.** `docs/audits/coffee-shop-quest.md` exists on disk but is not tracked by git (`docs/` is untracked). The design depends on it for the authoritative 78-entry manifest. If it is lost, the manifest is gone.
8. **Some claims I could not verify:**
   - the 38 cafe / 23 bar group counts
   - the SHA-256 digest
   - the TeaHaus ID `["drink-destination",1,"cafe","teahaus",107,-312]`, which is plausible: round(107) = 107 and round(−312.4) = −312
   - the 4.6 m sidewalk band (I did not find this constant)
   - the traffic fields `v.ay`, `v.air`, `yawOffset`, `half`/`halfWidth`
   - whether a named "S State St" polyline exists in the road records (`city-config.js` has a `state_street` district entry)
9. **Density makes the doc hard to use.** At about 520 lines, the same rules are repeated three or four times: the purchase-admission boundary, the unlock certificate, Retry saving. A few statements also supersede earlier ones in place, e.g. "This transaction boundary supersedes the earlier requirement..." in the Timing section. A fresh implementer can follow it, but has to reconcile the repetitions by hand and could miss that a rule was overridden.
10. **Policies whose user-facing effect is only implied:**
    - The geographic rule tests only the canonical sign location, so a venue's entrance can lie outside 2 km. This is stated.
    - A confirmed structural defect in any one in-radius entrance disables that whole category's Start until it is fixed, even when that venue is closed. This is stated, but in practice one bad door among 38 cafés blocks Coffee Run for everyone.

**Overall:** the doc carries enough intent and detail for a fresh agent to understand and implement the feature. The source facts I spot-checked are accurate. The main gaps are the ones above: what fixed presets mean for the player, an unstated axis convention, terrain point-readiness ownership, and a lot of repetition.
