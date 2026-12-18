## Goldfish comprehension report: `docs/designs/coffee-shop-quest.md`

I read the whole design (534 lines). I checked its main source claims against the files it names: `Web/lamp-game.js`, `Web/js/town-clock.js`, `Web/js/game-clock.js`, `Web/js/shop-types.js`, `Web/js/tsl-materials.js`, `Web/js/shop-interiors.js`, `Web/js/terrain.js`, `Web/js/city-config.js`, `Web/js/districts.js`, `Web/js/building-footprints.js`, `Web/js/traffic.js`, `Web/js/controllers.js`, `Web/js/main.js`, `Web/js/city-geodata.js`, `Web/data/addresses.json` and `docs/audits/coffee-shop-quest.md`. I did not open `docs/egm/`, only confirmed it exists. No files were modified.

### 1. What the document is trying to accomplish

It adds two small, repeatable on-foot challenges to the Ann Arbor game, plus a minimal quest framework that can take more quests later.

- **Coffee Run (daytime) and Bar Run (nighttime).**
  - The player is placed on the S State St sidewalk outside 318 S State St. The real 7-Eleven by ONDO is there, but the game has no sign for it, so the player-facing text says "318 S State St".
  - The player must buy a $5 drink at each of three randomly drawn venues within 2 km. Coffee Run uses cafés and tea shops; Bar Run uses bars.
- **Time limit.**
  - The formula is `D = max(240, 10·ceil((1.3·T/6.0 + 60)/10))` seconds, where T is the shortest straight-line path from the spawn through all three venues (best of 6 orders).
  - It is at least 4:00 with no upper cap.
- **Quest periods.**
  - Day is 06:00 inclusive to 18:00 exclusive; night is the rest. Both use the game's own clock.
  - The selected time preset is never forced or changed. Under the fixed presets only Midday is daytime, so Golden Hour, Twilight and Night offer only Bar Run.
- **Money.**
  - A saved local wallet starts at $1,000. Starting needs $15, but that is a check, not a charge.
  - Each purchase costs $5 and finishing pays $50. Spending is kept when a run fails.
  - Abandoning or leaving the page after controls unlock costs an extra $5. Being unable to afford a run is accepted, with no bailout.
- **Opening hours.** Only venues that stay open for the whole possible attempt can be drawn, using the game's existing shop schedules.
- **Guidance.** Players get fixed 200 m search squares on the maps and a doorway marker within 25 m of a venue. There are no exact pins, routes, distance counters or hints.

### 2. How the system currently works (verified where possible)

- **Clocks.**
  - `town-clock.js` exports `townTime`, with fixed business hours of midday 12.5, golden 18.75, twilight 20.5 and midnight 0.25 (the `LOOK_HOUR` table). Now uses Ann Arbor (Detroit) time.
  - `game-clock.js` has a different `PRESET_TIME`: 12:00, 19:30, 20:40 and 23:00. This matches the doc's warning not to swap one for the other.
  - `main.js` has a single `selectTime`, called from the `[data-time]` buttons (line 2643), at boot, from the 60-second Now refresh, from the weather callback (about line 3079) and from `startFrom` (line 3991). These match the line numbers the doc cites.
- **Shop opening.**
  - `shop-types.js` has a private `HOURS` table and exports `shopOpenShares`. Cafés are open 6.5–19.5 with a 2-hour ramp; bars are open 15–26.2 (until about 02:12) with a 1-hour ramp.
  - `bizNumber` and `bayDoorLeft` are exported.
  - `shop-interiors.js` line 623 uses the rule `openAt <= share - 0.001`, with `openAt = (biz*0.6180339)%1`. `tsl-materials.js` line 788 uses the same rule on the GPU side.
  - The reported dead zone (no bars from about 02:10 to 06:00) is consistent with the bar closing time of 26.2.
- **Door geometry.** `tsl-materials.js` line 795 puts the door at `doorX = mix(width-1.36, 0.24, doorLeft)` with a width of 1.12. The shop mask is `step(2.4, width)`. Both match the doc. `setShopHour` is exported; `createStorefront` is not, which is fine because the doc only reads it.
- **Saving.** `lamp-game.js` `save()` writes `localStorage.setItem('lamp.save.'+name)` and returns false on error; `JSON.stringify` errors would propagate. `load()` returns null both when the key is missing and when it cannot be read. That is the doc's reason for raw-reading storage instead of using `load()`.
- **Hot edits.** `hot(meta).keep(key, build, {lasting})` exists and supports `lasting`.
- **Address anchor.** `addresses.json` is a flat list of numbers, and contains the triple `[598,106,318]` (at flat index 41268).
- **Geography.**
  - `GEO.frame.sidewalk` is 4.6.
  - `nearestRoads(x,z,radius=60)` is exported from `city-config.js`. It returns `{road, dist, horizontal}` sorted by distance.
  - `neighborhoodAt` and `historicDistrictAt` are exported from `districts.js`.
  - `building-footprints.js` line 67 has the `reverse = (|dz|≥|dx| ? dz : dx) < 0` rule the doc cites.
- **Other.**
  - `controllers.js` has `isPointOnSidewalk`. `traffic.js` has private `rideHeight` and `readTrafficBody`, the latter with `halfL ?? 2.18`.
  - `terrain.js` exports `groundHeight` and streaming functions, but not `terrainGridReady`. The doc says it is to be added.
  - `tests/` does not exist yet. `docs/audits/coffee-shop-quest.md` exists, with the 78-entry manifest and the 38 café / 23 bar group counts.
- **Not verified:**
  - the 761-row and 78-source counts and the SHA-256;
  - the claim of at least 12 cafés open at 06:00;
  - the 37% and 46–47% figures for trios that could not be finished in four minutes;
  - that Amer's Delicatessen and Chicago Reds face the spawn sidewalk;
  - that the sidewalk strip within 20 m of the anchor is about 1.7 × 15 m;
  - the 5.5 m and 15.8 m S State St segment widths.

### 3. What changes the feature introduces

The doc lists 21 files and says any change outside them needs a design amendment. The breakdown adds up: 5 new modules + 9 changed files + 3 tests + 1 loader + 3 READMEs.

- **New modules:**
  - `quest-profile.js`: the versioned wallet record. Exact JSON key order, integer cents, run IDs like `["drink-attempt",1,n]` and destination IDs like `["drink-destination",1,cat,name,x,z]`. It keeps a pending failure record to save later, and handles Retry saving.
  - `quest-system.js`: the run lifecycle (preparing, activation, certificate, unlock, terminal), a fixed order for choosing a failure reason, binding generations for hot edits, and the step that accepts a purchase and saves it in one go.
  - `shop-hours.js`: the shop schedules moved out of `shop-types.js` into pure code, open-for-the-whole-window checks, Now projection across timezone changes, and the elapsed clock (combines `Date.now` and `performance.now`, keeps the highest offset seen, and fails if the clock jumps back more than 2,000 ms).
  - `drink-quests.js`: the two quest definitions, the source manifest check, name normalization, grouping duplicate signs (all within 12 m of each other), choosing the entrance to use, the time-limit formula, the partial Fisher–Yates draw with up to 64 retries, the reach check, and the pure parts of the spawn search.
  - `quest-ui.js`: the quest cards, timer, A/B/C list, modal and focus handling, doorway markers, and the touch Buy button.
- **Changed files:**
  - `shop-types.js`: uses the shared schedules and adds a frontage accessor and a frontage generation counter.
  - `terrain.js`: adds a readiness operation for streamed ground.
  - `controllers.js`: adds an action-policy guard, a dedicated quest placement, and read-only ground, person-space and obstacle queries.
  - `main.js`: wires everything together. Splits `selectTime` into `requestTimePreset`, `refreshSelectedTime` and a restore operation; calls `setShopHour` every frame under Now; adds many guards and page-hide recovery.
  - `city-map.js`: draws the search-square overlay and guards map teleports.
  - `gamepad-controls.js`, `touch-controls.js`, `index.html`, `style.css`: quest controls and input routing.
- **Tests:** `tests/quest-module-loader.mjs` (uses `vm.SourceTextModule`) and three Node test files. Also an update to `README.md`, `Web/README.md` and `Web/js/README.md`.

### Ambiguities and inconsistencies a fresh implementer would hit

1. **`terrainGridReady()` and `exteriorGroundAt` are not in the terrain.js section.** The drink-quests section (line 287) adds `terrainGridReady()` to terrain.js and says the exterior-ground base is "factored within the already scoped controllers/terrain files". But the `terrain.js` entry (lines 315–321) only describes the streaming readiness operation.
2. **The vehicle width default does not match the game.** The doc says to mirror `readTrafficBody` with `halfWidth` defaulting to 1.0 m. The actual `readTrafficBody` uses `body.halfW = v.halfWidth` with no default. Only the `halfL ?? 2.18` default really matches. So the 1.0 m is a new choice presented as copying existing behaviour.
3. **`penaltyCents` is missing from one field list.** The "Money and durable progress" list of stored fields (line 70) leaves it out, but the exact schema (line 203) requires it. Its value is never stated for preparing, active or succeeded records; 0 is implied but not said.
4. **Leaving during catalog_loading.** Abandon during catalog_loading is free because the game is blocking purchases. Leaving the page at the same point is not exempted: page-hide after unlock charges $5, and startup recovery charges any saved active attempt. Whether leaving there should also be free is not stated.
5. **The availability window at Start is unclear.** Cards use "open through the 240-second minimum window". Selection uses "selection sample to preparation expiry + 240 s", where expiry is Start + 60 s. Which window the Start-time "at least three qualifying venues" check uses is not stated explicitly.
6. **Two "Retry" actions.** Retry (a fresh Start) and Retry saving share a word. They are distinguished in text, but this is easy to get wrong.
7. **Preview storage.** The doc accepts that today's Lamp preview silently gives a fresh $1,000 wallet each play, and neither detects nor disables it. The claim in `main.js` that the preview sets the clock first is noted as unverified. The reader has to accept "unsupported but still running" behaviour.
8. **Release depends on unmeasured results.** Spawn coordinates, which venues have usable doors, the 250 ms CPU/GPU opening-time bound, and the timer tuning are all left as implementation acceptance work. The doc says so honestly, but the result is that:
   - the number of drawable venues is unknown until rendering;
   - the doc allows adjusting the pace, detour factor or door allowance after play-testing;
   - a design amendment is required if the 40 m spawn bound must change, and failing to find a valid spawn blocks release.
9. **Size and density.** The doc is long and heavily cross-referenced ("specified under main below", "described under quest-system"). The design is mostly self-consistent, but key rules, such as the penalty conditions and the purchase-acceptance step, are restated in four or five places with slightly different wording. That raises the risk of drift.

**Overall:** the intent (two time-gated drink quests, a saved wallet, a timer scaled to route length, only venues open for the whole run, coarse guidance) comes through clearly. The source claims I checked were accurate, apart from items 1–3 above.
