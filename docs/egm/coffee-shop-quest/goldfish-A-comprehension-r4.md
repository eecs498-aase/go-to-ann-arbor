1. **What the document is trying to accomplish**

The document specifies two repeatable, local single-player challenges that give exploration a concrete purpose:

| Rule | Coffee Run | Bar Run |
|---|---|---|
| Availability | 06:00 inclusive–18:00 exclusive | 18:00 inclusive–06:00 exclusive |
| Destination category | Cafés, including classified tea shops | Bars |
| Start | Safe sidewalk outside 318 S State Street, near world anchor `(598, 106)` | Same |
| Eligible area | Inclusive 2,000 m horizontal radius from that anchor | Same |
| Objective | Buy one drink at each of three randomly selected venues, in any order | Same |
| Time limit | 240 elapsed seconds from control unlock | Same |
| Economy | $15 required to start; each purchase costs $5; completion awards $50 | Same |

The wallet begins at $1,000 and persists between attempts and visits. Start does not deduct or reserve money. Failure preserves committed spending and pays no reward. A successful attempt therefore increases its starting balance by $35.

The challenge deliberately rewards geographical knowledge. Players receive venue names, broad area labels, and fixed 200 m map search squares; exact doorway markers appear only within 25 m. There is no route balancing, guaranteed attainable draw, distant exact target pin, distance counter, or hint action.

This is also an architecture and reliability specification. It defines ownership of quest state, saved money, schedules, clocks, physical interaction checks, UI, input restrictions, streaming preparation, and development-edit retention. It does not claim the feature has been implemented. The five proposed quest modules and four proposed test files are absent in the inspected checkout.

2. **How the system currently works**

**The game already supplies the world and interaction infrastructure.** `Web/index.html` defines the HUD, native popovers, touch controls, and modal full map. `Web/js/main.js` assembles the game, connects controllers, handles actions and time selection, runs the frame loop, saves player state, and participates in Lamp snapshots and disposal. The existing READMEs describe a static browser application using the WebGL 2 rendering path.

There is no existing quest manager, quest wallet, two-card quest panel, or purchase transaction implementation in the proposed module paths.

**Business classification and rendered frontage already exist.** `Web/js/shop-types.js` maps the classification data onto named signs from `GEO.signs`. It maintains:

- Sign classifications and business numbers.
- The sign’s placed location.
- Named shop-bay records, including sign ownership, category, business number, center, width, along-wall direction, building record, and polygon.
- Building outlines and the last supplied business hour.

`shopWallRow` assigns named businesses to owned bays and can extend their visual treatment into adjacent unowned bays. Consequently, a nearby bay or sign center alone does not establish the correct purchase entrance.

`Web/js/buildings.js` resets and rebuilds shop bays and retains collision records. `Web/js/houses.js` streams visible house groups around the player through an existing update hook. These are relevant to keeping catalog identity independent of currently attached presentation meshes.

**Existing opening hours are simulated category schedules.** `shop-types.js` privately owns the `HOURS` table and `shopOpenShares(hour)`. Cafés currently use `[6.5, 19.5, 2]`; bars use `[15, 26.2, 1]`. These values describe opening/closing ramps, including overnight operation, rather than a single hard opening time shared by every business.

The named-business threshold derives from its business number. The storefront shader in `Web/js/tsl-materials.js` uses:

`fract(biz * 0.6180339) <= share - 0.001`

`Web/js/shop-interiors.js` also derives its opening threshold from the bay’s business number. `setShopHour` updates the shared opening shares supplied to rendering.

The actual rendered door is determined by bay width and door side. Its width is 1.12 m, with its center 0.8 m from the chosen bay edge. Thus, an original geographic sign coordinate is not already an authoritative doorway coordinate.

**Two existing clocks have different fixed presets.** `Web/js/town-clock.js` supplies business-time hours:

- Midday: 12.5
- Golden: 18.75
- Twilight: 20.5
- Midnight: 0.25

Its Now calculation uses America/Detroit, currently with minute resolution.

`Web/js/game-clock.js` supplies another clock, including different fixed hours: midday 12:00, golden 19:30, twilight 20:40, and midnight 23:00. The document explicitly preserves the business-hour interpretation from `townTime`.

Currently, `main.js`’s `selectTime` applies lighting, business hours, street life, weather-related effects, and button state through one common function. The feature will need to distinguish user time changes from automatic refresh.

**Persistence is synchronous but deliberately forgiving today.** `Web/lamp-game.js` provides:

- A seeded `random()` source.
- `save(name, value)`, which JSON-serializes and synchronously writes `localStorage` under `lamp.save.<name>`.
- `load(name)`, which returns null for absence, read errors, and invalid JSON.
- Hot-retention facilities, including `lasting` retention.

For wallet initialization, `load` cannot distinguish a new profile from an unreadable or corrupt one. The new profile adapter must therefore read the raw key directly.

`main.js` separately saves player position, transport state, and related player data. Its existing page-hide and visibility handlers save player state; they do not implement quest failure recovery. A comment about preview saves being per-play is not evidence that a preview host meets the new persistent-project-wallet requirement. The design expressly requires host verification.

**Movement already has substantial geometry logic, but no quest policy.** `Web/js/controllers.js` handles mode changes, teleports, buses, trains, standing surfaces, roofs, and collisions. Current direct calls can mutate state immediately: for example, `boardTrain` strips the car and takes train ownership, while `resumeTrain` restores a train before boarding it.

Ordinary teleport searches for a placement and may retain the old position if no destination is found. It is therefore insufficient as proof of a bounded quest spawn.

The controller’s ground calculation includes more than exterior pavement: ramps, decks, activity surfaces, parking structures, tracks, and roofs may affect standing height. Its roof-support set is mutable movement state, not an authoritative exterior-level proof.

`Web/js/building-collision.js` supplies pure polygon containment, contact, box-overlap, and segment-interior calculations. The controller adds vertical bounds and polygon/AABB/OBB collision handling. These provide building blocks for the proposed local queries, rather than an existing complete quest interaction API.

**Streaming currently distinguishes construction from eventual placement internally.** `Web/js/terrain.js` can put a mesh into `layer.built` before a queued callback attaches it to the scene. Valid empty tiles have a distinct representation. Failed cache retrieval can eventually delete a source from the flat-tile map. A readiness implementation cannot equate “built,” “not currently wanted,” or a default ground-height result with safe rendered readiness.

**Map and input paths currently permit ordinary travel.** `Web/js/city-map.js` can teleport from clicks, search matches, landmark buttons, and controller actions. Some paths close the map or clear routes before invoking teleport. It also caches geography in `fullStatic` and `miniCache`.

`Web/js/gamepad-controls.js` routes fresh interaction edges through `onGetInOut`, owns toolbar/popover navigation, and treats View specially when split-screen is possible. `main.js` currently gives View to split-screen toggling when a second controller is connected. `Web/js/touch-controls.js` invokes its contextual transport action on `pointerdown`.

These existing paths explain why the feature requires coordinated guards and input ownership rather than button hiding alone.

**The geographic inputs support the declared source baseline.** Direct parsing confirmed 761 sign rows, 761 classification entries, 78 café/bar-classified sources globally, and 39 café signs plus 23 bar signs inside the radius. The audit supplies the pinned manifest and expected grouping: 38 café destinations and 23 bar destinations, with TeaHaus signs 274/275 consolidated and the cited Curious Coffee and Sweetwaters branches kept separate.

That establishes source inventory. It does not establish safe rendered entrances or a safe spawn.

3. **What changes the feature will introduce**

**Five new modules establish explicit ownership.**

- `quest-profile.js`: schema validation, integer-cent wallet, attempt records, whole-record writes, storage faults, and reconciliation.
- `quest-system.js`: one-attempt lifecycle, preparation, target selection, activation, deadlines, purchases, cancellation, recovery, action policy, and hot rebinding.
- `shop-hours.js`: extracted schedules, business thresholds, full-window eligibility, world-time projection, and the production elapsed-clock calculation.
- `drink-quests.js`: the two definitions, pinned source catalog, deterministic grouping and entrance selection, guidance metadata, bounded spawn search, and pure geometry rules.
- `quest-ui.js`: cards, wallet/status presentation, retry controls, modal/focus behavior, contextual purchase action, and nearby markers.

Nine existing game/page integration files, four test files including the loader, and three READMEs complete the stated 21-path implementation scope. Generated geography, runtime, shaders, native code, backend, menus, consumption, caffeine, and drunkenness remain outside that scope.

**Start becomes a cancellable, durable preparation process.** An accepted Start captures immutable rules, persists a zero-target preparing record, locks travel/time changes, and begins a 60-second preparation limit.

The safe start is resolved through a deterministic 0.5 m grid search within 20 m of `(598, 106)`, using the intended side of S State Street, sidewalk bounds, ground readiness, building exclusion, and body clearance. It faces toward decreasing world z. The address anchor does not prove signage, final height, or a safe standing position.

After readiness and locked presentation, the manager selects three venues open for the complete upcoming attempt and persists activation while control remains locked. It then finishes expensive checks and prepares a validity certificate. A final synchronous clock/certificate/expiry check immediately enables control and sets the deadline 240 seconds after that sample. Loading and activation saving consume preparation time, not playtime.

Abandon and timeout remain processable even if readiness never settles. A single retained final replacement may restore the chosen safe spawn; repeated placements or new preparation budgets after hot edits are prohibited.

**Catalog resolution becomes complete and deterministic.** Relevant source data must match the pinned manifest. Grouping precedes radius filtering. Same-name fallback groups have a maximum 12 m pairwise diameter, rather than transitive proximity grouping. Destination identity uses canonical original coordinates; opening identity comes from the authoritative owned entrance.

Every intended in-radius group must resolve. A confirmed defective entrance disables its category’s entire quest, including when that venue is currently closed. Loading is distinct from a defect. Temporary vehicle occupancy blocks the immediate local action without invalidating the structural catalog or rerolling targets.

Selected objectives freeze their representative identity, opening identity, door/standing positions, cells, and labels. Rebuilt geometry may rebind them only within the specified 0.01 m positional continuity tolerance.

**Buying becomes a validated local transaction.** Payment requires fresh input, a selected unfinished objective, an open venue, sufficient funds, eligible grounded foot state, correct exterior level/side, and proximity within 2.5 m of both doorway and standing point.

The geometry contract combines exterior-ground checks, a 0.30 m standing tolerance, clear 0.48 m radius/1.9 m height endpoint bodies, and an unobstructed short reach segment at 0.90 m height with 0.05 m horizontal margin. It explicitly does not certify a continuous walking corridor.

The replacement profile is prepared before the final deadline sample. A purchase admitted strictly before expiry succeeds if its synchronous write succeeds, even if that call returns after expiry. The third purchase commits deduction, completion, and reward together. Failed purchases are never queued for replay.

**Failures and recovery preserve money honestly.** New visits fail unfinished records before another Start. Page-hide also fails an unfinished attempt; visibility changes alone do not. Failed terminal persistence releases gameplay restrictions and retains the exact pending failure replacement.

Retry saving validates and reconciles storage before enabling money actions. Corruption, unsupported records, conflicts, and same-page unexpected deletion remain blocking. Cold reload after deletion can initialize an absent wallet because this local-only system cannot distinguish that from first use. Concurrent writes remain unsupported despite pre-write stale-record checks.

**Timing and development edits gain explicit contracts.** The elapsed adapter combines Date and performance samples with a retained high-water bias. Forward wall jumps consume time; a performance reset or backward discrepancy exceeding 2,000 ms fails the attempt. Now projection uses dated Detroit instants and timezone-transition segmentation; fixed presets remain frozen while the elapsed countdown advances.

Hot edits retain plain session data, captured rules, chosen targets, clock origins, preparation expiry, and active deadline. Implementations and adapters are recreated, with binding generations rejecting stale callbacks from the same run.

**UI and action boundaries become coordinated.** The feature adds always-accessible quest controls, including a map-contained opener, preparation status/Abandon, timer/objectives, insolvency explanations, and separate quest retry versus Retry saving actions.

Input priority becomes quest panel, full map, preparation, then world. Overlay transitions suppress held actions until release. One modal owns focus at a time. Touch purchases use semantic click only. Controller View must retain quest-toolbar access when split-screen is prohibited.

Actual controller, map, main, activity, time, and split-screen entry points must refuse restricted actions before ownership, transport, route, or location side effects.

**What remains unknown or underspecified**

The document clearly distinguishes implementation evidence from design intent. Actual entrance/spawn coordinates, rendered accessibility, host storage behavior, suspension behavior, and CPU/GPU opening-transition precision remain unmeasured acceptance work. The audit marks those checks pending; nothing inspected establishes release readiness.

One smaller specification gap remains: the document requires NFKC/case/whitespace/punctuation/accent normalization fixtures and uses “normalized name” in grouping and stable IDs, but does not spell out the exact normalization transformation or archival ID encoding. An implementer would need to choose and pin those details; the expected current manifest/group table constrains the present catalog but does not fully specify those general transformations.

The required release baseline is one recorded desktop Chromium/WebGL 2 environment on full and streaming tiers. Preview and other environments are optional claims. Focused tests and syntax checks cannot substitute for the required production wiring, rendered entrance, spawn, storage, clock, and input observations.
