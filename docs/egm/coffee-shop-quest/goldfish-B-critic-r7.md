I reviewed `docs/designs/coffee-shop-quest.md`, all 534 lines. I checked its claims against the files it references. These include shop-types.js, tsl-materials.js, building-footprints.js, town-clock.js, game-clock.js, lamp-game.js, city-geodata.js, the data JSONs, districts.js, city-config.js, main.js, controllers.js, terrain.js, buildings.js, city-map.js and `docs/audits/coffee-shop-quest.md`. I ran throwaway Node scripts in the scratchpad to recompute counts, opening times and trio statistics. No repo files were modified.

**Claims that check out against the source:** 761 sign rows; 78 cafe/bar sources (52/26); 39/23 raw signs and 38/23 groups inside the radius; TeaHaus 274/275 is the only merged group, with ID `[...,"teahaus",107,-312]`. The address triple `[598,106,318]` exists, 27.65 m from the S State St centreline. `townTime` presets are 12.5/18.75/20.5/0.25 and `gameTime` uses different ones. The 8.2 m/s top speed, the 37% / 46–47% straight-line infeasibility figures (I got 37.1% / 47.3%) and the D table values are right. The door interval (0.24 or width−1.36, 1.12 wide), the `fract(biz*0.6180339) <= share-0.001` threshold, `save`/`load` semantics, the 24-bit `random()` and the selectTime line numbers are right. 12 cafés open at 06:00 holds if the canonical sign is the representative.

---

## 1. Factual errors in the design (verified against source)

1. **The door's "left" rule is wrong. Following it puts the door on the wrong side on every reversed wall.**
   - The doc says the along-wall coordinate runs a→b "unless its reverse flag is set … in which case from b to a."
   - `building-footprints.js:67,73` does write `reverse ? 1-k%2 : k%2`. But `tsl-materials.js:613-614` then flips it again: `flip = mix(step(nWall.z,0), step(0,nWall.x), alongZ)`.
   - For footprint walls `boxLocal` is true (`tsl-materials.js:1278,1487`). So `alongZ = |nz|<=|nx|`, the normal is (−dz, dx), and `flip == reverse` in every non-degenerate case. The two flips cancel.
   - Result: `wallS` is 0 at vertex a on every wall. "Left" is always the a end, which matches `shopWallRow`'s column order and `shop-interiors.js` `r.mirror`.
   - The doc says to write the frontage accessor "by this rule". It does require a running-game comparison, but the written rule is wrong and would be implemented as written.
2. **"Neighboring segments are 15.8 m wide" is only half true.** The segment nearest the anchor runs z 92.7→119.3 (11 m wide). Its north neighbour (z 48.6→92.7) is 15.8 m. Its south neighbour (z 119.3→145.6) is 11 m. The spawn band therefore has three regimes inside the 40 m disk, not two.
3. **The list of selectTime call sites is incomplete.** "Today every path calls selectTime: [data-time], boot, 60-second refresh, weather, startFrom." It misses `resetGame` at `main.js:1940` (`selectTime('now')`). resetGame is guarded during quests, but the doc never says which wrapper (request, refresh or restore) that call becomes.
4. **"Kerrytown" never appears in any label.** The Problem and the eligibility text name Kerrytown, but `neighborhoods.json` has no such neighbourhood (venues there resolve to "North Central"). There is no Kerrytown historic district either.
5. **The label rule reverses the game's existing order without saying so, and two of its branches can never fire.**
   - The doc puts neighbourhood first, then historic district. `placeLabel` (`districts.js:592-594`) does historic first, then neighbourhood.
   - The 52 neighbourhood polygons cover the whole town, so for all 61 venues `historicDistrictAt` and the "State Street area" fallback never run (37 are Downtown, 10 South University, …).
   - The doc requires tests for "each precedence branch" that no production venue reaches, and it never acknowledges the reversal.
6. **The late-night bar window is misquoted.**
   - Third-latest bar closing is about 02:30:31 (The Garage Bar 02:36, Old Town Tavern and Grotto 02:31).
   - With the shortest selection window (≤60 s preparation + 240 s), Bar Run drops below three venues at about 02:25:30. With the longest trio (D = 800 s) it is about 02:16. "02:10" is not reached by any trio.
7. **The Problem statement's "time limit of four minutes" is misleading.** Only 20% of café trios and 5.9% of bar trios get 240 s. The median D is 420 s (cafés) and 480 s (bars). The maximum D is 1,150 s (about 19 minutes; The Drip House plus Argus Packard). Players and reviewers are anchored on a number that rarely applies.

## 2. Internal contradictions

1. **Hot-edit retention contradicts the runtime and the doc itself.**
   - The `main.js` section requires "a stable factory and no changing inputs".
   - The `quest-system.test.mjs` section (line 455) requires that "lasting plain session data survives factory/dependency changes".
   - In `lamp-game.js:1640`, during a hot run `redeclare()` returns false, so a changed `bare(source(build))` falls through and the container is rebuilt. A factory change destroys the session. The test as written cannot pass.
2. **The card's availability window is not the selection window.**
   - The quest-ui card says "fewer than three venues open through the 240-second minimum window".
   - Selection requires "from the selection sample through preparation expiry plus 240 s". Preparation expiry is up to 60 s later, so the card's 240-second window is up to 300 s short of what selection needs.
   - Near 02:25 and 06:00 a card can show Bar Run or Coffee Run as available and then fail every Start. No card-time window is defined that matches selection.
3. **Waiting out the timer is said to cost nothing extra, but a recovered timeout is charged.**
   - Nothing about the deadline or unlock is persisted, and startup recovery charges $5 for any saved `active` record.
   - Mobile browsers routinely discard background tabs without firing `pagehide`. A run that genuinely timed out in a hidden tab is recovered as "left" plus $5.
   - The same happens to a crash during certification, before the player ever had control. In-page pre-unlock failure is free, crash pre-unlock failure costs $5.
   - One extra write at unlock (or a persisted deadline epoch) removes both cases. The doc explicitly decides "no second activation write is needed" without weighing this.
4. **Parked cars are called "structural" but the player can move them.** The doc treats "parked cars that the game places at fixed spots" as structural for catalog exclusion. Parked cars can be taken and moved, and the moves persist: `parkedSwaps` and `parkedCars.history` in main.js, reset by `resetGame`. So the eligible catalog depends on the player's earlier car-taking and differs between sessions and before/after a reset. The doc never says which parked-car state the catalog is resolved against, or when.
5. **Two different "Retry" controls.** Card Start/Retry and Retry saving are both called "Retry". The doc admits they are distinct but never addresses the confusion.
6. **Unproven precedence assumption.** The failure precedence puts timeout above left. The page-hide handler therefore has to evaluate expiry before charging, and the doc never says it does. Startup recovery cannot do this at all (see 2.3).

## 3. Faulty or unproven assumptions

1. **Opening hours barely matter, which undercuts most of the machinery.**
   - Under any fixed preset every venue's state is constant: all 38 cafés at Midday, all 23 bars at 00:15 ("Night").
   - Under Now, café closing never matters: the earliest café closes at 18:37, and the longest Coffee Run window ends around 18:20.
   - Bar opening never matters either: the latest bar opens at about 15:30, long before 18:00.
   - So dated DST segments, certificates, the 250 ms GPU bound, per-frame `setShopHour` and endpoint-exclusion proofs only matter under Now in two windows: about 05:30–07:30 (cafés opening) and 01:42–02:42 (bars closing), plus DST nights.
   - The doc never states this. It is the single biggest proportionality question for a design that claims to stay "small enough to extend". The document is about 50k tokens for two doorstep quests.
2. **Under Now, Bar Run's late-night reason never suggests the Night preset.** Coffee Run's reason tells players to choose Midday. Bar Run's "too few bars" reason (02:25–06:00 under Now) says nothing, although switching to Night makes all 23 bars available. The period gate can also be bypassed simply by picking a preset, which the doc accepts but then treats hours as a core requirement.
3. **Money has no use except gating quests.**
   - A success nets +$35. The only other movements are $5 purchases and the $5 penalty.
   - After a few successes insolvency becomes practically unreachable, and the wallet is just a score.
   - "Makes each $5 purchase count" is not delivered.
   - The $5 abandon penalty barely deters rerolling: an easy trio pays $35, and trios with T ≤ 830 m get a generous fixed 240 s.
   - The wallet can be refilled by clearing site data. The doc admits that, but not that it makes "accepted insolvency" pointless.
   - Hand-editing `lamp.save.questProfile` gives any balance. Tamper resistance is never mentioned for money (only for the clock).
4. **Acceptance testing plays the wrong trios.** "Play the five highest-D trios" assumes the hardest trios are the longest. Long trios scale with D. The binding cases are trios whose real walking path is much longer than 1.3× the straight line (river, railway, campus blocks, highways). The doc never computes or tests real-path to straight-line ratios. It also never checks whether the person controller has stamina or other limits on sustained 8.2 m/s.
5. **Remote catalog readiness on streaming tiers is ambiguous.** `exteriorGroundAt` is "ready only when terrainGridReady() is true and any required streamed tile is ready". Catalog resolution needs exterior ground at all 61 entrances, and Start needs a "complete resolved qualifying catalog". If distant entrances need streamed tiles, quests never become available on streaming tiers. If they don't, which tiles are "required"? `groundHeight` reads the global `grid`, not tiles, and the doc doesn't settle it.
6. **The 12-cafés-at-06:00 and bar-closing numbers assume the representative bay belongs to the canonical sign.** Any fallback to another grouped member, or a borrowed or reassigned bay, changes the business number and the counts. The doc says "acceptance confirms" but gives no tolerance or redesign trigger if fewer than three are open.
7. **`random()` comes from the shared global Lamp stream** (seeded from `Date.now()`). Quest draws shift every other system's random sequence and the kept-part replay on hot edits. Lamp preview "sets the clock and random numbers", so draws may be deterministic there. The doc notes preview is unsupported but not the determinism.
8. **Storage persistence.** Safari/WebKit's 7-day cap on script-writable storage (and similar eviction) can silently delete the wallet, which then refills to $1,000. The doc only discusses deliberate deletion. The localStorage quota is shared with `player`, `parkedSwaps`, `slowWork` and Lamp's own keys, so unrelated data can make quest writes fail.
9. **`SHOP_BAY_ROWS = 2048` cap.** `shopWallRow` silently returns 0 once rows run out (`shop-types.js` `if (state.nextRow >= SHOP_BAY_ROWS) return 0`). Doors can vanish depending on build order. This is never listed as an exclusion cause.

## 4. Edge cases not addressed

- **Fall-back DST night (bars reopen):** bars closing from 01:42 reopen visually when 01:59 repeats. The doc covers selection across "repeated" hours but not what the rendered storefront and the marker/prompt show for an already-selected target.
- **Spring-forward:** every bar's 02:xx tail disappears at once. Selection at 01:58 must exclude all of them. The behaviour is implied but there is no explicit fixture for selection at 01:58 on that date.
- **Startup recovery message:** no UI text tells the player on the next visit that a failure, and possibly a $5 charge, was applied at boot.
- **Wallet initialization timing:** is it at boot for every visitor, or on first opening the quest panel? This decides whether players who never use quests still get a localStorage write and possible fault banners.
- **Keyboard shortcut:** no shortcut opens Quests. Keyboard users must tab to the toolbar, and "reachable by all input methods" is not specified.
- **Standing on a moving vehicle's roof** (`stepOn`) in person mode gives free transport. The doc forbids buying while riding, not being carried while on foot.
- **Several targets in range:** when two targets are a few metres apart (Amer's and Chicago Reds are 7 m apart), the player cannot choose which one they buy from. This doesn't matter for the score but isn't stated as intended.
- **Search squares can reveal the venue:** a 200 m cell containing only one venue of that category gives it away to anyone who knows the map. With 61 venues this is common.
- **Address search routes:** existing address search routes to exact house numbers (`city-map.js:981-993`). Real-world address knowledge gives exact navigation, which partly undercuts "no exact pins or routes". The doc guards go-on-find teleport but keeps routing.
- **Tab discard after expiry while hidden:** see 2.3.
- **Second tab:** opening a second tab charges the first tab's active run $5 via recovery. The doc accepts the failure but never mentions the charge.
- **Bar Run start times:** a Bar Run started at 18:00 under Golden (18.75) is fine. A Bar Run started at about 02:24 under Now passes the card but fails at selection (see 2.2).
- **Signs without bays:** unplaced signs still render at their OSM position over blank wall (`shop-signs.js:101-105`). Excluded venues stay visibly signed, and players will wonder why they are never drawn. No player-facing explanation is specified.

## 5. Things that should have been considered but weren't

- **Explicit interfaces.** There are no signatures or shapes for the manager API, the definition object, the world-clock and elapsed adapters, the local geometry adapter, the frontage accessor's return type, or `createQuestUI` deps beyond names. A fresh implementer has to invent all of them from prose. This is the main barrier to implementing from the document.
- **Extensibility.** The Problem's "small enough to extend" is not demonstrated. Purchase, door, catalog and opening logic all live in drink-specific code and main. The doc never describes what a non-drink quest would reuse.
- **Proportionality.** About 50k tokens, 21 files, dual clocks, certificates, binding generations, a 250 ms GPU bound and exact-string CAS-like comparisons, for a local single-player game whose fixed presets make most of it moot (3.1). Simpler options (persist an unlock flag; drop Now-mode window proofs and recheck at the door; one write at unlock) were not evaluated in Alternatives.
- **Unlock write.** A persisted unlock or deadline write, which removes the unfair recovery penalties, was not considered.
- **Economy.** No money sink, no other spending, and no reason to keep money. This was not discussed.
- **Accessibility of a hard time limit.** "Essential, no extension" is asserted without considering an assist option for motor-impaired players. The panel also steals movement input while the deadline runs.
- **Hosts.** The Xbox web host, the iPhone/iPad Lamp app and native hosts appear in the runtime header. Their storage persistence and clock behaviour are left as "optional" with no statement of whether quests are hidden there.
- **The verification ledger and manifest source are untracked files.** `docs/audits/coffee-shop-quest.md` (which the design calls the authoritative 78-entry manifest), `Web/README.md` and `Web/js/README.md` are untracked. A clean checkout of main lacks them, and the design depends on the audit file before implementation starts. `Assets/Tools/check-js.sh` is mentioned only as "the existing check-js script", with no path.
- **Test fixtures.** The design's sample "Conor O’Neill’s" uses a curly apostrophe. The real data is "Conor O'Neill's" (straight), so the fixture never exercises a real record. The "three differently located Sweetwaters entries remain separate" assertion is trivially true: one is "Sweetwaters Coffee & Tea", a different normalized name.

## 6. Unknowns a fresh agent cannot settle from the doc plus referenced files

- Whether existing controllers have stamina or speed limits beyond `maxSpeed = 8.2`, and real walking routes for any trio.
- Whether catalog resolution on streaming tiers can finish without streaming all 61 entrance areas (3.5).
- Which `parkedCars` state the structural catalog is resolved against (2.4).
- What a page-hide handler does when expiry and leaving coincide (2.6).
- Card-time eligibility window semantics (2.2).
- The actual list of excluded venues. This is pure acceptance work, so it is unknown whether "at least three remain" holds in practice, especially for bars in the 01:42–02:42 ramp.
