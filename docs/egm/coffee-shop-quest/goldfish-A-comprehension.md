---
feature: coffee-shop-quest
reviewer: A
round: 1
date: 2026-12-17
status: complete
design_doc_path: docs/designs/coffee-shop-quest.md
---

# Goldfish A: comprehension report, round 1

The report below is the original comprehension response from this chat, before the eight user-approved follow-up amendments. Completion records that this review and its dispositions are finished; it is not a fresh review of the amended design or a full Goldfish readiness verdict.

1. **What the document is trying to accomplish**

The [design document](/home/angad/aase/go-to-ann-arbor/docs/designs/coffee-shop-quest.md) proposes two repeatable, single-player walking challenges that give exploration a concrete objective:

| Rule | Coffee Run | Bar Run |
|---|---|---|
| Availability | 06:00 inclusive–18:00 exclusive | 18:00 inclusive–06:00 exclusive |
| Destination category | Café-classified businesses, including tea shops | Bar-classified businesses |
| Start | Safe sidewalk outside 318 S State Street, near world `(598, 106)` | Same |
| Objective | Buy drinks at three randomly selected, distinct venues | Same |
| Geographic eligibility | Original venue coordinates within an inclusive 2 km horizontal radius of the anchor | Same |
| Time limit | Four elapsed minutes after preparation | Same |
| Economy | $15 minimum balance; $5 per purchase; $50 completion reward | Same |

The challenge deliberately rewards finding places. Players receive venue names, broad search squares, and nearby doorway markers. The design does not guarantee that a random three-stop draw can be completed within four minutes.

Opening hours are a first-version requirement. Every selected venue must remain continuously open for the whole attempt according to the game’s simulated schedules. The selected world-time preset stays unchanged: Now advances, while fixed presets remain fixed. The quest countdown advances independently.

The supporting architecture separates attempt management, drink-quest rules, persistent money/progress, and presentation. It is intended to support these two quests and modest future extension. Backend services, accounts, cloud saves, concurrent-tab coordination, menus, inventory, consumption, caffeine, and drunkenness are outside scope.

2. **How the system currently works**

The referenced implementation provides the city, storefront data, movement, interaction, map, time controls, and persistence infrastructure. The five proposed quest modules and three proposed test files are absent.

**Application assembly and timing.** [main.js](/home/angad/aase/go-to-ann-arbor/Web/js/main.js:1) imports Lamp’s runtime first, builds or retains scene components, and connects controllers, cameras, activities, map, input, and rendering. Its existing simulation step is clamped to at most 0.05 seconds per frame. That accumulated simulation time would therefore be unsuitable for the proposed deadline.

`selectTime` updates lighting, street life, storefront hours, traffic/crowd settings, and weather effects. It currently supplies storefront hours through `townTime(timeId).hour`. Now is refreshed periodically; ordinary startup selects Now. Hot restoration restores the selected preset through `snapshot`/`startFrom`.

**Business classification and storefront placement.** [shop-types.js](/home/angad/aase/go-to-ann-arbor/Web/js/shop-types.js:19) defines separate `cafe`, `bar`, and `bakery` categories. It loads classifications corresponding to geography sign indices from `Web/data/shop-types.json`.

Storefront walls are divided into bays. Named signs receive an owned bay and may also occupy adjacent bays. Recorded bay metadata includes the source sign, category, business number, position, wall direction, width, building record, and polygon. `signPlace` returns the adjusted sign location. These are useful inputs for resolving actual doors; they are not already a quest entrance catalog.

The existing deterministic identities are:

- `bizNumber(i) = (i * 97 + 31) % 251 + 2`.
- `bayDoorLeft(biz, col)` selects the door side from business number and bay column.

The module contains private category schedules and exports `shopOpenShares(hour)`. Café parameters are `[6.5, 19.5, 2]`; bar parameters are `[15, 26.2, 1]`. These produce gradual opening/closing shares, including overnight behavior. They are not individual real-world venue schedules.

**Source geography.** The checked-in geography uses metres east and south from Main Street and Liberty Street. Combining its sign list with shop classifications gives **39 café signs and 23 bar signs within 2 km of `(598, 106)`**, before physical deduplication, opening checks, or entrance validation.

The two TeaHaus signs are present at approximately `(107, -312.4)` and `(107.2, -317.2)`, consistent with the document’s duplicate-sign example. Separate Sweetwaters and Curious Coffee locations also exist, making branch preservation relevant.

The packed address data contains `[598, 106, 318]`, supporting the numerical anchor. The geography’s named signs contain two 7-Elevens at other coordinates and no ONDO sign. Consequently, the source data does **not** independently establish a rendered 7-Eleven/ONDO storefront or a safe sidewalk spawn at the proposed start.

**Movement and interaction.** [controllers.js](/home/angad/aase/go-to-ann-arbor/Web/js/controllers.js:719) currently permits mode changes and transport interactions without a quest action policy. Its teleport operation uses collision-aware placement and resets substantial movement/fall state, but also performs transport-specific mutations. Entering or leaving vehicles can affect ownership, riding state, motion, and bailout behavior.

In `main.js`, the shared `getInOrOut` action currently handles golf, fishing, seats, swings, buses, vehicles, trains, and boats. Keyboard F, controller interaction, and touch already converge on this action. Keyboard repeats are filtered; controller actions use fresh button edges; touch invokes the action on pointer-down.

**Map behavior.** [city-map.js](/home/angad/aase/go-to-ann-arbor/Web/js/city-map.js:1064) supports street/landmark/address search, teleporting, manually selected waypoints, and routes. Search navigation can close the map and click a landmark’s teleport button. Address lookup is asynchronous and can execute a pending `goOnFind` navigation after loading. Restricting only the final teleport callback would leave earlier side effects unguarded.

**Terrain streaming.** [terrain.js](/home/angad/aase/go-to-ann-arbor/Web/js/terrain.js:2061) already has `wantedTiles`, `buildTiles`, initial `streamNear`, and ordinary streaming updates. Ordinary streaming builds bounded batches and may defer scene insertion. Some missing/build-error tiles are logged and retried rather than rejected to a waiting caller. There is no existing readiness operation with the stronger success guarantee this quest requires.

**Persistence and hot edits.** Lamp’s referenced runtime stores `save(name, value)` under `lamp.save.<name>` and returns a success boolean. Its `load` returns `null` for absence, read failure, and malformed JSON, confirming why wallet initialization needs a separate raw-read adapter.

Existing player persistence saves positions, modes, and transport state while tolerating storage failure. Page-hide and visibility listeners already save player state. Hot snapshots preserve gameplay state, including preset, map/HUD, activities, and split-screen state. There is no referenced implementation of the proposed wallet or quest transaction record.

**Presentation.** Existing controller focus navigation targets the HUD toolbar and popovers. Clean-view CSS hides most HUD controls, and the full map sits above ordinary HUD elements. The proposed quest toolbar therefore needs separate placement and input integration to remain accessible in those views.

3. **What changes the feature will introduce**

**An explicit attempt lifecycle.** Start validates period, funds, available venues, activity state, and single-player status. An accepted Start persists preparation without targets, restricts travel/time actions, and safely places the player on foot at the common start.

Preparation waits for ground readiness and the initial presentation. Immediately before controllable play, activation rechecks period, funds, and venue eligibility, selects three targets without replacement, persists activation, and establishes the 240,000 ms deadline. Stale asynchronous completions are rejected by run identity.

Crossing 06:00 or 18:00 after activation does not change the quest or its targets. Preparation failure spends nothing. Terminal cleanup removes guidance and restrictions at the player’s current location.

**A persistent, transactional wallet.** New `quest-profile.js` owns a versioned whole-record profile with integer-cent money, attempt counter, quest/run identity, phase, targets, purchased objectives, starting preset, and terminal reason.

Only genuinely absent storage initializes $1,000. Each purchase saves its $5 deduction and objective completion together. The third purchase saves its deduction, success, and $50 reward together. Thus:

- One purchase followed by failure leaves a new wallet at **$995**.
- A successful run leaves it at **$1,035**.

Repeated input cannot charge or reward twice. Failed writes leave acknowledged money/progress unchanged, display an error, and disable money actions. Invalid existing data must not be replaced with a fresh wallet. Even failed terminal writes must release controls.

**Shared opening calculations.** New `shop-hours.js` extracts the existing schedule calculation. The design specifies matching each business’s opening threshold to the rendered business identity.

For advancing Now, selection must find a continuous open interval whose closing instant is strictly after the four-minute endpoint. Closing exactly at that endpoint disqualifies the venue. Fixed presets require current openness at their constant world hour. Purchase validation rechecks current openness.

**Physical destination catalogs.** New `drink-quests.js` defines both quests, builds the complete category/radius pools, groups equal normalized names within 12 m, preserves branches, and creates stable IDs from category, normalized name, and rounded original coordinates.

A new frontage accessor in `shop-types.js` supplies current bay and building metadata. Doorway arithmetic follows the specified door side and shader dimensions, adds an exterior offset, and samples walkable height.

Purchases require an uncompleted selected target, current openness, foot mode, horizontal distance at most 2.5 m, vertical difference at most 1.5 m, exterior positioning, and a clear interaction path. Missing entrances must be repaired or reported as blockers; silently shrinking the catalog is prohibited.

**Guidance and accessible controls.** New `quest-ui.js`, HTML, CSS, map, controller, and touch changes introduce two quest cards, wallet, availability reasons, Start/Retry, Abandon, timer, objectives, and results.

Maps display fixed 200 m world-grid search cells with A/B/C labels and broad areas. Nearby doorway markers appear within 25 m for unfinished targets. Quest guidance supplies no distant exact pins, automatic routes, distance counters, or Hint button.

**Restrictions across actual action paths.** Controllers, main, and map receive guards before travel side effects. Preparation and active play block mode switching, boarding, teleports, resets/start returns, flyovers, other activities, manual time changes, and split-screen activation. Walking, running, jumping, ordinary cameras, sound, and permitted map exploration remain available.

**Distinct leaving and hot-edit behavior.** Page-hide, reload, navigation, and interrupted-visit recovery fail unfinished attempts while preserving committed spending. Visibility changes alone do not fail them or extend the deadline. Same-page Lamp edits retain manager, targets, purchases, and deadline, then rebind presentation and geometry.

**Validation and file scope.** The document limits implementation to twenty files: five new modules, nine integration files, three tests, and three README updates. Tests cover economy, lifecycle, deadlines, schedules, catalogs, and geometry. Running-game checks remain necessary for entrances, spawn, streaming, input methods, and restriction coverage. The referenced syntax-check script can print failures while returning success, so direct syntax checks are explicitly required.

The following details remain ambiguous or unproven:

- **Safe start and complete entrances:** numerical/source records exist, but rendered accessibility is deferred to implementation validation.
- **Duplicate opening identity:** duplicate signs have sign-derived business numbers. The document does not explicitly resolve which opening identity governs a grouped venue when its chosen physical frontage belongs to another grouped sign.
- **Broad area labels:** their required presentation is clear, but their source or assignment rule is unspecified.
- **Catalog faults:** defects must be surfaced, but the precise rule for blocking an entire quest when some entrances are unresolved is not stated.
- **Storage recovery:** actions are disabled while persistence is unavailable, but retry/revalidation and re-enabling behavior are unspecified.
- **Deadline during a write:** success requires the third purchase to commit strictly before expiry, but the design does not define handling when validation begins before the deadline and the storage write finishes afterward.
- **Clock integration:** the design mentions `gameTime`; the inspected main currently uses `townTime` and lighting preset state. The exact authoritative projection adapter remains to be established.
- **Documentation status:** the two README paths described as new already exist in this checkout. The design allows extending existing drafts, so their content must be preserved and updated.
