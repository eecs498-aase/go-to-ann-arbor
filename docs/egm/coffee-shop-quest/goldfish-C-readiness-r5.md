NOT-READY

1. §4 main.js says the sampled subminute hour goes to `setShopHour`, and §4 shop-hours.js requires the CPU and rendered opening transitions to stay within 250 ms of world time under Now. The doc never says how often `setShopHour` must be called. Today `Web/js/main.js` calls it only from `selectTime`, and the Now refresh runs about every 60 s (lines 3702–3704) using `townTime`'s whole-minute hour. That would miss the 250 ms bound by up to a minute. Should storefronts be re-synced every frame, on a fixed cadence, or only around transitions? And is the existing per-minute `selectTime('now')` refresh replaced or kept?

2. §4 main.js says "take townTime('now', ms).hour, and add the same sample's fractional minute". `townTime` (`Web/js/town-clock.js`) already returns hour + minute/60, and its `Intl` parts have no seconds. Does "fractional minute" mean (seconds + ms)/3600? How is the Detroit-local second derived: from `ms % 60000`, or from a new `Intl` field?

3. §4 drink-quests.js ("Remote catalog resolution") says "terrain.js exposes readiness separately from point height" as if it exists. In `Web/js/terrain.js`, `groundHeight` returns 0 when `!grid`, and nothing in the export list reports readiness. The audit ledger says "add explicit ready state", but §4 terrain.js only describes the async streamed-tile readiness operation. What is the point/grid-readiness API (name, signature, whether it is exported), and does `exteriorGroundAt`'s `ready` flag come from it?

4. §2 "Destination selection" and the §4 drink-quests.js snapshot list include a "search-grid origin", but no value is given. Only "anchored to the world grid" and 200 m are stated. Is the origin world (0,0), with cell = floor(x/200)? Where is the A/B/C label drawn within a cell?

5. The 25 m marker radius and 2.5 m purchase radius are written as "about" in §2 and exact in §4 drink-quests.js. For the marker, is the 25 m horizontal or 3D, and is it measured to the door centre or the standing point?

6. §4 drink-quests.js requires the player to be on "the exterior facade side" at purchase, but never gives the test. Is it the sign of the dot product with the bay's outward normal, the "outside owning footprint" check alone, or something else?

7. §4 quest-profile.js describes the record's contents but not its JSON shape. Missing: field names (version key, balance, counter, attempt), whether "current/last attempt" is one field or two, the stored form of the starting preset (e.g. 'now' | 'midday' | 'golden' | 'twilight' | 'midnight'), and how the attempt's quest ID and run ID are stored. Without this, validation and the "exact pending replacement" comparison cannot be written.

8. §2 "Money and durable progress" and §4 quest-profile.js say every write first rereads storage and requires "the expected last acknowledged record". Is the comparison raw-string equality with the last written JSON text, or deep equality after parsing? The two behave differently when another writer re-serializes the same data.

9. §2 says "storage events also trigger validation" and a changed record blocks money actions. During an active or preparing attempt, does a detected external change also end the run (with which reason?), or does play continue with purchases disabled until Retry saving?

10. `Web/lamp-game.js`'s header tells game code to "never [use] Math.random, the clock or localStorage yourself". The design reads `localStorage.getItem` and `Date.now()`/`performance.now()`/`performance.timeOrigin` directly (§4 main.js, §4 shop-hours.js). Is this deviation from the runtime's contract intended? Has it been checked against hosts where the runtime controls the clock? `main.js` line 1 says "in Lamp's preview it sets the clock and random numbers before anything reads them".

11. `Web/js/main.js` line 1148 says Lamp's `save()` storage "the preview keeps to one play", so the current preview uses per-play storage. The §4 host policy says such a preview is unsupported and must report quests unavailable, and also says no `__lampLive` detection may be used. What mechanism makes the adapter report unavailable in today's preview? If there is none, what should an implementer do there: enable quests with a per-play wallet, or something else?

12. `tests/quest-module-loader.mjs` (§4) limits loading to six modules (`quest-profile.js`, `quest-system.js`, `shop-hours.js`, `drink-quests.js`, `building-collision.js`, `town-clock.js`). Yet `tests/drink-quests.test.mjs` must consume `Web/js/city-geodata.js` (an ES module, `export const GEO = …`) plus two JSON files. Is `city-geodata.js` added to the loader's allow-list, or parsed as text by the test? The scope rule ("changes outside this list require amendment") makes this a decision, not an implementation detail.

13. §4 drink-quests.js start search uses "road half-width" from "the existing road records" and "the 4.6 m sidewalk band". The source of 4.6 appears to be `GEO.frame.sidewalk`, but the doc doesn't say. Is the road record's width the full carriageway width, so half-width = width/2? Should the band be read from `GEO.frame.sidewalk` or hard-coded into the rules snapshot?

14. §2 "Enforcing the activity boundaries" and §4 main.js require guarding "manual time-button/shortcut requests". In `Web/js/main.js` I found only the `[data-time]` buttons (line 2643), and no keyboard time shortcut. Which shortcut is meant? Is a new one expected?

15. §4 quest-ui.js and `Web/index.html` list both "Start/Retry" on cards and a separate "Retry saving". The doc never says how quest Retry differs from Start: when it appears, and whether it is just Start relabelled after a result.

16. §2 "Starting and ending a run" and §4 main.js say to "refresh quest-card availability as world time advances". Availability includes the full-window test across all in-radius venues, but no cadence is given (per frame, per second, per minute, on focus). Is this left to the implementer?

17. §4 drink-quests.js requires the representative door's visible state to match the CPU result within the precision bound, and the doc expects grouped duplicate signs to show different rendered opening states. Should the inspection output only report a non-representative member sign that shows OPEN while the representative is closed (or the reverse)? Or is that a defect that blocks the catalog?

18. §2 says "Use one modal owner at a time" and the panel "first dismisses every native :popover-open interface" via main's `closePopovers`. `closePopovers` exists at `Web/js/main.js` line 2571 but is a local function inside main. Is quest-ui.js meant to receive it by injection from main? The doc implies injection but never states the interface between main and quest-ui (constructor arguments and callbacks).
