# Coffee shop quest

## 1. Problem

Players can freely explore Ann Arbor, but the game needs a small, repeatable challenge that gives them a reason to navigate downtown and the surrounding student areas on foot. The first quest asks a single player to start outside the 7-Eleven by ONDO on South State Street and buy a drink at three randomly selected cafés or tea shops in that walkable area within four minutes, during daytime. Knowing the businesses should help players finish faster, while broad search areas and nearby entrance markers make unfamiliar destinations discoverable. A persistent wallet starting at $1,000 makes each $5 purchase count, with a $15 balance required to start, a $50 completion reward, and purchases kept spent when an attempt fails or the player leaves. The supporting quest system should make this complete activity possible while remaining small enough to extend when another quest is added.

## 2. Technical Plan

The feature has three responsibilities: a quest manager controls the attempt, a coffee quest definition describes its destinations and rules, and a saved player profile owns money and purchase progress. The existing game remains responsible for movement, scenery, cameras, and rendering. The new feature connects to those systems through the game's existing startup, interaction, map, and save paths; it does not replace them or introduce a backend.

```mermaid
flowchart TD
    UI[Quest button, progress, and purchase action] --> Q[Quest manager]
    C[Coffee rules and student-area destination catalog] --> Q
    Q --> P[Saved profile: wallet and attempt]
    Q --> G[Game actions: start placement, midday, travel restrictions]
    Q --> N[Map search areas and nearby doorway markers]
    G --> Q
```

### Starting and ending a run

The discreet Quests button remains available during normal play, full-map viewing, and the game's reduced-HUD view. It opens a small panel containing the coffee quest, rules, current balance, and Start action. Starting requires at least $15, no existing quest, no split-screen session, and no active golf or fishing activity. The displayed requirement is a minimum balance, not an entry charge. Disabled starts explain the unmet requirement.

An accepted start enters a preparation phase that prevents repeated starts and ordinary travel/time changes. It saves the previous time selection, chooses three distinct destinations, switches to the existing midday preset, places the player on foot on a safe sidewalk outside 318 S State Street, and prepares nearby ground and the initial quest presentation. The checked-in address anchor is approximately world (598, 106); the actual spawn must be outside the facade and validated against movement collision. The countdown starts only after the player has a rendered, controllable view at the start. A preparation failure ends the attempt without charging money and restores ordinary controls/time selection.

The active state lasts until the third purchase succeeds, the four-minute deadline is reached, or the player abandons/leaves. Success awards $50 once. Failure awards nothing and keeps previous purchases spent. Terminal cleanup removes guidance, restores travel and the previous time selection, and leaves the player at their current position. It does not restore their pre-quest location, reset their money, or automatically start another attempt. A manual retry draws a fresh set using the same rules, with no cooldown or restriction on repeat completion rewards.

### Destination selection and navigation

The pool includes South University and places a student could reasonably visit on foot during a normal day, rather than stopping at formal downtown district labels. The agreed boundary is a 2 km horizontal radius from the 7-Eleven starting address. This includes downtown, Kerrytown, State Street, South University, central-campus businesses, and nearby neighborhood cafes represented in the game. It is a simple eligibility boundary, not an estimate of walking-route duration or a guarantee that three selected stops fit the four-minute quest. Cafe-classified businesses inside it are eligible, including tea shops. Duplicate signs for one physical business become one destination; separate branches remain separate locations. This uses the game's business data, rather than a live business directory or online menus. Three destinations are chosen without replacement, with no route balancing, guaranteed finish time, or time extension for difficult draws.

Each catalog entry identifies the business, its broad area, and a purchase point at the rendered entrance. The entrance must follow the actual storefront bay and door side, not just the business's original geographic point or sign center. The catalog and entrance resolution are validated against the rendered city before release. A missing or inaccessible entrance is an implementation defect to fix, not an intended source of quest difficulty.

All three names are shown at the start and may be visited in any order. Their map guidance uses fixed, roughly two-block search regions, initially 200 m squares anchored to the world grid. A region contains its cafe but is not centered on it. The list associates each target with its region, distinguishing branches using a broad area label. The map and minimap show regions rather than distant precise pins, route arrows, or distance counters. There is no Hint button.

Within about 25 m, a marker identifies the selected cafe's doorway. It stays local: there is no offscreen arrow or permanent discovery of its exact position after the player leaves the radius. Completed targets no longer show navigation markers. A purchase requires the player on foot within about 2.5 m of the correct exterior entrance and at a compatible height; it must not trigger through a wall or from another floor. A fresh interaction press or explicit touch action purchases one drink. Simply approaching, holding an interaction button, or visiting an unselected business does not spend money.

### Money and durable progress

The profile stores a versioned record containing wallet balance, attempt identity/state, targets, completed purchases, result, and the previous time selection. Money uses integer cents. A genuinely new profile starts at $1,000; joining a quest, retrying, and recovering from a failed quest never initialize it again.

Purchases validate the current attempt, deadline, selected destination, player proximity, and funds. They then save the new balance and completed objective together before the game acknowledges success. The third purchase stores its $5 deduction, terminal success, and $50 reward in the same update. This prevents separate wallet/progress writes from granting a reward twice or charging again for an already completed objective. The displayed wallet stays the player's real persistent balance; there is no $15 quest wallet or reserved-money system.

If a write fails, the purchase is not acknowledged or applied in memory; the player sees that progress could not be saved. Starting is unavailable when persistent storage cannot be used. Invalid saved data is reported rather than silently replacing an existing balance with $1,000. Storage behavior stays local to this game feature; Lamp's generated runtime is not edited.

### Timing, leaving, and development edits

The run uses one monotonic elapsed-time deadline, not accumulated animation-frame deltas or the simulated town clock. Viewing menus, opening the map, losing focus, and background-tab throttling do not extend it. Every purchase checks the deadline itself, so an input cannot buy a drink after time expires just because the next frame has not updated the HUD. At the deadline or later, failure takes precedence over a purchase; a third purchase accepted strictly before the deadline wins.

The persisted attempt is marked in progress from preparation onward. Closing, reloading, or navigating away fails it. Recovery reads the last committed balance and marks an interrupted attempt failed before re-enabling quest actions. A page-hide handler covers navigation and back/forward-cache returns, while startup recovery covers browsers that terminate a page without delivering that event. Background visibility changes only preserve player position; they do not fail the quest.

An in-place Lamp development edit is different from leaving the game: it retains the same attempt, targets, deadline, and purchase record. It cannot reset the timer, redraw targets, or treat an active hot-edit snapshot as an interrupted new visit. A genuine page reload always follows failure recovery. Cleanup and recovery must also restore the pre-quest time selection rather than leaving the city permanently locked to midday.

### Enforcing the activity boundaries

During preparation and active play, the player cannot switch transport modes, enter or ride vehicles/buses/boats/trains, teleport through map clicks/search/landmark buttons, reset to a start position, launch landmark flyovers, start golf/fishing, change the time, or enable split screen. The guards apply before those actions mutate game state; hiding or disabling HUD buttons alone is insufficient. Internal quest placement and terminal recovery have explicit paths to do their necessary work.

Walking, running, jumping, normal camera controls, map orientation/search, and sound remain available. Existing map search can identify streets and landmarks, but quest cafes are not added as searchable exact destinations. Search navigation cannot teleport the player during a run. Quest regions and markers do not feed the map's route-generation feature. The existing city simulation and collisions continue normally.

Purchase interaction uses the existing keyboard/controller interaction path, with cafe buying taking priority when the purchase action is shown, and an equivalent explicit touch button. Quest and wallet displays are shared across input methods. This is one local player's economy; account systems, cloud saves, multiplayer wallets, concurrent-tab coordination, NPC dialogue, real menus, drink inventory, and a general quest scripting language are outside this version.

The architecture is validated with focused checks of state transitions, duplicate input, wallet arithmetic, storage failure, interrupted attempts, and deadline boundaries. Running-game checks cover spawn/entrance accessibility, the downtown catalog, search-area/marker behavior, all input methods, background tabs, midday restoration, and blocked travel paths. File-by-file changes and exact validation responsibilities belong in Detailed Implementation.

### Future ideas (outside this version)

- **Menu integration:** integrate venue menus so a later quest can offer menu-based purchases instead of the single fixed-price doorstep action. Menu sources, item selection, and pricing rules will be designed separately.
- **Nighttime bar runs:** when a future version of the quest is started at night, select bars instead of cafes and have the player buy a drink at each stop. Daytime runs can use cafes/tea shops. This would use the starting world time rather than forcing every run to midday; the current version still forces midday and uses only cafe/tea-shop destinations.

## 3. Alternatives

- **Limit eligibility to formal downtown districts.** Rejected because students also walk to South University, central-campus, and nearby neighborhood businesses. The agreed 2 km radius describes this broader area without excluding businesses solely because of district labels.
- **Select from every cafe in the entire city.** Excluded from this version because the intended pool is the student-walkable area around the State Street start. The game also contains cafe entries several kilometres beyond that area.
- **Guarantee that every random route is beatable, or extend the timer for longer routes.** Rejected because the user accepts difficult draws and failure. Select three distinct locations inside the agreed pool and retain the fixed four-minute deadline.
- **Require coffee-only businesses.** Rejected because tea shops count. Use the game's cafe category, consolidating duplicate signage for a single physical location while keeping separate branches distinct.
- **Remove all destination guidance.** Rejected because relying entirely on local knowledge could make unfamiliar destinations nearly unplayable. Automatic coarse search areas preserve exploration, and nearby doorway markers make the final interaction legible.
- **Show precise destination pins, route arrows, or distance counters from the start.** Excluded because finding the businesses is part of the challenge. Exact doorway markers appear only nearby; broad fixed map regions do not identify the cafe's exact position.
- **Make navigation assistance available through a Hint button.** Explicitly rejected. Search regions are provided automatically, with no extra hint mechanic or hint penalty.
- **Charge $15 upfront, reserve a prepaid quest budget, or replace the wallet with $15 during a run.** Rejected by the user's billing clarification. Starting only checks for $15; each completed doorstep purchase deducts $5 from the persistent wallet.
- **Reset money for retries or refund completed purchases after failure.** Rejected because money persists and purchases stay spent. A failed run earns no reward, while each successful run earns $50.
- **Resume an unfinished run after closing or reloading.** Rejected because leaving fails the quest. Persist the money already spent and recover ordinary travel; a new run requires another explicit Start action.
- **Make selected shops accept purchases regardless of their opening hours.** Rejected in favor of setting the world to midday. Use the existing cafe opening rules, lock time changes during the run, and restore the prior time selection afterward.
- **Measure four minutes by summing animation-frame steps.** Excluded because background tabs throttle frames and the game clamps simulation steps. One elapsed-time deadline continues through maps, panels, and other tabs and is checked before purchases.
- **Treat an in-place development edit as closing the game.** Excluded because Lamp's hot-edit lifecycle preserves the running game. Keep the same attempt and deadline through that lifecycle; actual page reloads still fail the run.
- **Enforce restrictions by hiding the transport controls alone.** Excluded because keyboard/controller actions, nearby vehicle entry, map navigation, resets, and flyovers have separate entry paths. Guard the actions before they mutate game state and also reflect their availability in the UI.
- **Add drink menus, online menu fetching, inventory, or consumption now.** Deferred because the first loop needs only reaching a door and explicitly paying $5. These systems would add unrelated data and interaction work before the basic quest is playable. Menu integration is retained as a future idea above, alongside a time-aware nighttime bar variant; neither is part of this implementation scope.
- **Support split-screen quests or a shared multiplayer economy in this version.** Rejected for the first implementation. Quests are single-player, with starts and split-screen joining guarded so player ownership, objectives, and spending remain unambiguous.
- **Build a general quest scripting framework, account backend, or cloud wallet first.** Deferred because the requested foundation is a small local quest lifecycle and persistent money for one activity. Keep the coffee-specific definition separate so another quest can be added without building a scripting platform now.

## 4. Detailed Implementation

The implementation scope is the nineteen files listed below. Game/runtime code has not been changed by this design session. Changes outside this list require a design amendment rather than an unrecorded expansion of implementation scope. The design document and EGM review/implementation ledgers are process artifacts maintained by their respective workflows.

### `Web/js/quest-profile.js` (new)

**What changes:** Introduce a browser-independent profile store with injected raw-read and whole-record-write adapters. Its version-one record contains a safe-integer cent balance, monotonically increasing attempt number, optional current/last attempt, and pending world-time restoration. An attempt identifies the quest and unique run, preparation/active/succeeded/failed state, exactly three destination IDs, purchased destination IDs, previous time preset, and terminal reason. Normal startup does not need to resume a saved deadline because saved in-progress runs fail on a new page visit.

Distinguish a genuinely absent key from unavailable storage, malformed JSON, unsupported versions, and invalid records. Initialize the absent profile at 100,000 cents only after a successful write. Reject negative/non-integer money, duplicate or unknown purchased IDs, invalid states, and inconsistent completed attempts. Do not erase or repair an invalid existing profile by substituting a new balance.

Updates construct a new record and commit it in one write before replacing the accepted in-memory record. Purchase updates validate the attempt ID and destination ID, deduct 500 cents, and add the objective once. A third purchase adds 5,000 cents and terminal success in that same record. A preparation/start transition checks for at least 1,500 cents without deducting it. Terminal attempts cannot buy or pay out again.

Save failure leaves the previously committed balance/progress unchanged and returns an actionable error. Failure cleanup may still release game restrictions even if its terminal status cannot be written; money-changing actions and new starts remain unavailable until persistence recovers. A pending restoration field records which world-time selection needs restoring. Acknowledge restoration after it is applied; if that acknowledgement fails, retain the pending flag and report the storage fault rather than inventing a successful save.

**Why:** Money and objective progress must agree after every acknowledged action, including interruption around the last purchase. A pure store gives the wallet one owner and supports focused persistence tests without loading Three.js or a DOM.

### `Web/js/quest-system.js` (new)

**What changes:** Introduce a small manager accepting a quest definition, profile store, injected elapsed-time clock, and injected random source. Its public operations cover start validation/preparation, activation after readiness, fresh purchase requests, expiry checks, explicit abandonment, new-page recovery, state subscription, and permitted-action queries. It supports one active attempt; a definition supplies a minimum balance, duration, objective count, unit purchase cost, reward, and restrictions. Do not add an entry-fee deduction to the coffee definition or build a quest scripting language.

Use the states idle/result, preparing, active, succeeded, and failed with explicit terminal reasons: timeout, abandoned, left, preparation failure, and destination unavailable. Generate attempt identity from the persisted attempt counter. Pick three candidates without replacement through Lamp's injected random source and preserve that selection for the life of the run. Repeating Start while preparing/active has no effect. Ignore late preparation callbacks whose attempt ID is no longer current.

Activation creates one 240,000 ms elapsed-time deadline. Check it on ticks, focus/visibility return, and before processing every purchase. Remaining display time is the nonnegative ceiling of milliseconds left divided by 1,000. At or beyond the deadline reject the purchase and end with timeout; strictly before it, a committed third purchase wins. Background visibility does not pause or fail a run.

Keep the same manager/deadline alive across in-place development edits. A new page visit recovers any saved preparing/active attempt as failed and never resumes or redraws it. Navigation/page-hide fails the current attempt; returning through back/forward cache cannot reactivate it. Centralize terminal cleanup notifications and make them idempotent so result messages, restoration, and guidance removal do not repeat.

The manager's restriction queries cover transport, ordinary teleport, reset/start relocation, time change, other activities, and split-screen joining. Define a narrowly scoped internal placement/restoration permission used only by start preparation and cleanup. It must not disable restrictions across an asynchronous wait. A failed persistence operation never grants a purchase/reward; expiry and leaving still release player restrictions and expose a save error.

**Why:** Lifecycle, elapsed time, and economy rules should be testable independently from rendering. The manager gives every input path the same answer about what an active quest permits.

### `Web/js/coffee-quest.js` (new)

**What changes:** Define the coffee run: start address anchor (598, 106), 2,000 m horizontal eligibility radius, three objectives, 240 seconds, 1,500-cent minimum balance, 500-cent purchases, 5,000-cent reward, forced midday, fixed 200 m search cells, 25 m doorway discovery radius, and 2.5 m purchase radius. Keep these tuning values together.

Build the eligible business catalog from the already loaded geography/sign list and shop-type mapping passed in by `main.js`. Include the cafe category, including tea shops. Use original business coordinates for radius inclusion. Normalize names for matching while retaining their display spelling; group equal normalized names no more than 12 m apart as duplicate signs for one location. Keep the grouped sign IDs so a duplicate's rendered frontage can resolve the same destination. Choose a deterministic canonical member and derive a stable destination identity from its normalized name and metre-rounded original coordinates rather than a facade row number or transient array position. Distinct branches outside the duplicate threshold remain independent.

Expose a source-catalog inspection result listing eligible physical destinations and unresolved fronts. Validate that the chosen 12 m deduplication rule consolidates the nearby TeaHaus entries without merging separate branches. All cafe-classified physical locations inside the boundary belong to the intended pool; do not filter by route length, chain name, or personal preference. A cafe without a usable rendered entrance must be fixed or explicitly reported as a design/data blocker before calling the feature complete. Do not silently omit it from the intended pool. Disable starts with a clear reason if the runtime cannot resolve a valid catalog with at least three destinations.

Assign each destination to a world-grid cell using its resolved purchase point, so the highlighted square actually contains the visible entrance. Cells use fixed multiples of 200 m on each horizontal axis. The three objective rows use identifiers A, B, and C plus the business name and broad area label. Multiple targets in one cell share its map outline while remaining separately identified in the list. Do not expose exact coordinates, metre distances, or a precise location in search results.

Resolve purchase eligibility from the selected business's current entrance: player on foot, not on a bus, not falling/ragdolled, within 2.5 m horizontally, within 1.5 m vertically of the walkable doorway height, and on the exterior side of the facade. Require the player to be outside the owning footprint and the path to the exterior interaction point to be clear of blocking building geometry. Use existing polygon/contact helpers through injected geometry checks. Check current cafe opening share at midday using normal shop rules. If more than one target qualifies, present only the nearest eligible entrance, breaking ties by stable destination ID.

Keep entrance-position arithmetic in this pure coffee module, consuming facade metadata from `shop-types.js`. Match the existing storefront shader's 1.12 m door width: its center is 0.8 m from the bay's left edge for a left-side door and 0.8 m from its right edge otherwise. Transform that local location with the supplied bay direction/outward normal and a small exterior interaction offset; sample walkable height using the injected terrain adapter. This arithmetic and the purchase eligibility checks can be tested without importing the browser/material runtime.

Resolve and recheck the safe spawn on the sidewalk outside the 318 S State address using existing movement-placement checks. Do not depend on a nonexistent State Street 7-Eleven sign, move the start to one of the two differently located named signs, or rewrite generated geography solely to insert a label. The player faces along the sidewalk with motion reset and a follow camera. Verify the chosen point visually; an address coordinate inside a facade is not an acceptable final spawn.

**Why:** A separate definition and catalog keep local geography and coffee-specific purchase rules out of the generic quest manager. Stable physical destinations preserve any-order progress and prevent duplicate signage from counting twice.

### `Web/js/shop-types.js` (changed)

**What changes:** Add a read-only frontage accessor over existing `shopBays`, named ownership, facade directions, `bayDoorLeft`, building record, and footprint. Prefer the sign's own named bay. Return its current center, width, along-wall direction, outward normal, door side, owning footprint, and ground/floor metadata without modifying bay allocation, materials, or interior opening behavior.

The pure coffee module derives the exterior doorway point from this metadata and the existing shader dimensions; `shop-types.js` does not import the coffee definition. Obtain the metadata from the same record used by the storefront rather than assuming flat y = 0. Return all matching frontages needed to resolve grouped duplicate sign IDs to one physical exterior point. Recompute after bay rebuilding rather than retaining stale facade coordinates.

**Why:** Geographic points and sign centers are not reliable purchase locations. Reusing the rendered frontage makes the visible door and the interaction agree without editing the shader or importing the interior furniture system.

### `Web/js/terrain.js` (changed)

**What changes:** Add one explicit asynchronous operation for preparing the existing streamed ground layers around a requested location. It updates the stream center, waits for an already-running tile batch to settle without racing a second builder, builds the required nearby layers through the existing tile pipeline, and places their results before resolving. Return a readiness result or an error; do not treat missing tiles/build errors as a successful ready signal.

Reuse `wantedTiles`, `buildTiles`, layer bookkeeping, and placement behavior. Add only the promise/readiness bookkeeping needed for this operation to coexist with `updateGroundStreaming`; ordinary frame streaming must retain its current budgets and behavior. On a nonstreaming configuration or when required layers are already ready, complete without rebuilding the world. Export the operation for quest preparation. Cancellation is handled by the caller's attempt identity; an old completion cannot activate an abandoned/replaced quest.

**Why:** Moving from a distant position to State Street must not consume quest time while the ground is absent. An arbitrary delay or waiting two frames cannot prove the streamed start is ready.

### `Web/js/controllers.js` (changed)

**What changes:** Add an optional action-policy callback, defaulting to existing unrestricted behavior. Check it before transport mutations in `setMode` for non-person modes, `enterOrExit` vehicle choices, bus boarding, and train resumption. Ordinary person movement, running, jumping, and physical city collisions remain unchanged. Keep policy guards before state changes such as taking a traffic vehicle or changing ownership.

Guard ordinary `teleportActiveTo` calls during a restricted attempt. Provide a specific quest-start placement path that uses the existing collision-aware placement logic without opening a general temporary bypass. Quest placement safely leaves any current vehicle/bus/train, clears sitting/swinging/chute/fall/motion state, selects person mode, and resets the character at the validated sidewalk point. Reuse existing ownership-release and placement operations rather than resetting every vehicle or changing their looks. Starting from an airborne helicopter or a moving vehicle must not leave the quest player ragdolled at the start.

**Why:** Transport restrictions must survive direct controller calls as well as UI shortcuts. A dedicated placement operation avoids accidentally treating quest startup as a normal moving-vehicle bailout.

### `Web/js/main.js` (changed)

**What changes:** Compose the profile, manager, coffee definition, and presentation. Preserve the first Lamp runtime import. Extend it to obtain Lamp's random source for selection; keep rendering/input imports intact. Retain the profile/manager session through `hot(import.meta).keep` so re-evaluation does not call new-page recovery twice or replace an active deadline.

Provide a local storage adapter using the same `lamp.save.questProfile` key as `save('questProfile', ...)`: read raw storage to distinguish absence, unreadability, and malformed JSON, and write through the existing `save` return value. Do not use `load`'s null fallback to decide that an unreadable wallet is new. Initialize/recover once per page visit before enabling quest controls. On hot reattachment, wire the retained manager into new scene/UI instances without applying an older wallet snapshot over its committed profile.

Build the catalog after shop types and building bays exist, attach the controller policy, and create quest presentation after the map/camera/interaction systems are available. Start preparation closes the full map/panel as needed, checks the minimum balance and single-player/activity conditions, saves preparation, applies midday through `selectTime`, and invokes the dedicated foot placement. Await start-area terrain readiness, update nearby house streaming through its existing update hook, refresh colliders/culling, and render the ready start. Release preparation input suspension and activate the countdown on the next controllable frame. Reject stale asynchronous completions by attempt ID. A readiness failure produces a visible error and restores controls/time without charges.

Integrate quest expiry/state refresh at the top of the frame before map-related early returns and before any gamepad purchase processing. Call deadline checks from direct input callbacks as well. `getInOrOut` first handles an eligible quest purchase during an active attempt; otherwise it consumes the restricted interaction without boarding vehicles or starting another activity. `getInNow`, `renderControlHints`, and the touch interaction state show Buy coffee with the $5 price only at an eligible selected door. Keyboard F and controller interaction use a fresh press; held/repeated inputs cannot buy again.

Guard these existing action paths before their side effects: `selectMode`, `travelBy`, `goToStart`, `resetGame`, `getInOrOut`, `startInHelicopter`, `teleportTo`, `toFishingSpot`, the `[data-teleport]` click callback, time-button callbacks/`selectTime`, `startChampionFlyover`, the split-screen frame toggle, `joinSecondPlayer`, and `showSplit` activation. The internal startup/cleanup calls use their dedicated authorized paths. Block beginning golf/fishing while quest-restricted, and reject quest Start while either is active. Gate split-screen intention as well as currently drawn split views so disconnect/reconnect cannot sneak a second player into the quest.

Keep the map available for orientation, street/landmark search highlighting, zooming, and panning. Guard `onTeleport` before it can call `toFishingSpot`. Remove or replace map instructions that promise teleporting while restricted. Existing manual navigation to a player-chosen map point may remain for orientation, but never automatically choose a cafe's exact point or feed a quest target into routing.

Attach removable page-hide, page-show, visibility, and focus listeners owned by this feature. Page-hide fails an in-progress attempt and invokes cleanup; page-show after a back/forward-cache return rechecks failure/recovery. Visibility/focus changes check the elapsed deadline and preserve current player state without failing merely for switching tabs. Integrate cleanup into the existing `game(...).dispose` path to remove presentation/listeners while preserving the retained manager for an in-place edit. Actual leaving is distinguished by page lifecycle events/new-page boot, not by every development dispose.

Extend `snapshot`/`startFrom` with quest attempt identity/presentation binding and restoration ordering, without copying an authoritative wallet into the generic snapshot. An active retained quest forces person mode and midday before rendering; a failed recovered quest restores its previous world-time selection instead of reapplying an old midday snapshot. Save player position after start placement, purchases, and terminal cleanup so restart restores the latest acknowledged action location through existing player persistence. Do not teleport a failed player back to the 7-Eleven.

Apply terminal restoration exactly once, refresh disabled controls, clear all quest overlays/prompts, retain the real balance, and leave the player on foot at their current location. Restore prior time through the existing world-time update path so sky, shop hours, crowd activity, weather presentation, and road conditions stay consistent. Acknowledge pending time restoration in the saved profile. Failed terminal writes release gameplay restrictions but keep money actions disabled with a retryable save-error message.

**Why:** `main.js` is the existing assembly point. Explicit integration points prevent map pauses, hot edits, generic snapshots, and alternative interaction paths from contradicting the quest rules.

### `Web/js/quest-ui.js` (new)

**What changes:** Own quest DOM binding, state rendering, and three lightweight scene doorway markers. Subscribe to manager state and update the actual wallet, preparation message, countdown, A/B/C objective list, availability reasons, Start/Retry, Abandon, and final result. Use text content for business names and messages. Purchases always invoke the manager through the integration callback rather than directly changing the display balance.

Keep the Quests button and compact wallet outside the HUD containers hidden by clean view. The active countdown/progress remains readable with the full map open. Opening the quest panel suspends movement/input without pausing the timer, traps keyboard focus appropriately, and closes with Escape or controller Back. Closing it restores focus and input according to whether the map remains open. Start is explicit; opening the panel does not start the quest. Abandon is explicit and describes that purchases stay spent.

Create markers from shared code-native geometry/materials and reuse them across the three target slots. Show an uncompleted target's marker only inside 25 m and use scene depth behavior so it is associated with the physical doorway, not an offscreen direction arrow. Refresh positions after a valid frontage rebuild. Hide markers during preparation, terminal results, and full-map presentation; map regions continue to provide broad guidance. Dispose the marker resources, subscription, and all new DOM/event bindings on presentation teardown.

**Why:** Presentation should be rebuildable across hot edits without owning money, selection, or deadlines. Shared marker resources keep the addition small in a scene already sensitive to draw count.

### `Web/js/city-map.js` (changed)

**What changes:** Add a quest-overlay input containing only coarse search cells and their A/B/C associations, plus an action-availability predicate for teleporting. Draw active uncompleted cells on the full map and visible portions on the minimap in a subdued distinct style. Cells shared by targets are drawn once with combined objective identifiers. Rendering, bounds fitting, and hover text must not introduce exact cafe points, coordinates, pins, or distances. Do not add quest cafes to `searchPlaceList` or automatically set the waypoint from a quest objective.

Check teleport availability before closing the map, clearing routes, calling `onTeleport`, or clicking a landmark button in `goTo`, `goToSearch`, `teleportAt`, and controller map actions. Ordinary search still highlights streets/landmarks. Suppress automatic go-on-find behavior while restricted, including deferred address-search completions that began before the quest. Replace click/Enter/controller hints with orientation-only wording during a run, and restore normal hints afterward.

**Why:** The map supplies coarse help and is also a major teleport bypass. It needs both a visual overlay contract and guarded action behavior.

### `Web/js/gamepad-controls.js` (changed)

**What changes:** Include the independent quest toolbar and open quest panel in controller focus navigation alongside the existing HUD toolbar/popovers. The player must be able to reach Quests, Start, Abandon, and Close without a mouse. While the panel has focus, consume its navigation/activation/back actions before movement or world interaction and suppress held buttons when returning to play. Preserve the existing controller labels, input-source handling, and normal toolbar behavior.

Keep the purchase action routed through `onGetInOut` on a fresh interaction press. Mode cycling and split-screen actions remain guarded by the shared main/controller policy. The UI must not advertise restricted transport actions. Closing the map remains available so a controller player can return to the quest toolbar; do not silently reuse a map-navigation press as a purchase.

**Why:** A visible quest button is insufficient on a controller-only device unless the existing focus system can reach its panel and actions.

### `Web/js/touch-controls.js` (changed)

**What changes:** Extend the existing contextual get-in/out button to support quest purchase availability and a Buy coffee — $5 label with a cup icon. Reuse its existing fresh-pointer callback into `getInOrOut`; do not add a second touch purchase path. Hide/disable the ordinary interaction affordance while quest-restricted and no purchase is available. Preserve held movement/jump behavior and restore normal contextual labels/availability after cleanup. Respect the map/quest-panel input suspension so overlay taps cannot buy or move the player underneath.

**Why:** Touch players need an explicit purchase action with the same eligibility and spending rules as keyboard/controller users.

### `Web/index.html` (changed)

**What changes:** Add a separate always-visible quest toolbar with Quests and wallet text, a small accessible quest panel, active countdown/progress region, objective rows, availability/error/result text, and explicit Start/Retry, Abandon, and Close buttons. Give the panel an accessible name, state changes an appropriate live status, and use a timer display that does not announce every animation frame. Add a code-native cup symbol to the existing SVG sprite for the touch purchase button. The ordinary page entry/import map remains unchanged.

**Why:** Stable markup gives the new presentation and existing input navigation concrete, accessible targets while keeping quest access independent of clean-view HUD hiding.

### `Web/css/style.css` (changed)

**What changes:** Style the quest toolbar discreetly, the wallet clearly, and active timer/progress compactly using the current HUD colors/type. Define stacking above the full map for quest access/panel and below fatal/loading overlays where appropriate. Keep the independent toolbar visible in `hud-minimized` and touch layouts; place it clear of the existing place signs, map buttons, safe-area insets, and touch joystick/actions. Add panel focus/disabled states, responsive objective layout, terminal/save-error text, and subdued search-area legend styling. Avoid layout changes to unrelated game panels.

**Why:** The button must remain visible without competing with the game view or becoming inaccessible on narrow/touch screens.

### `tests/quest-profile.test.mjs` (new)

**What changes:** Use Node's built-in test runner and injected in-memory/failing storage adapters to verify first initialization, no reinitialization of existing balances, missing versus unreadable/corrupt data, exact cent arithmetic, no startup charge, and failed-write behavior. Verify $1,000 → $995 after one purchase/failure and $1,000 → $1,035 after completion. Test duplicate destination purchase, duplicate final action/reward, and interrupted preparing/active records. Verify the stored record and acknowledged in-memory state agree after each successful or failed transition, including restoration acknowledgements.

**Why:** These are observable economy guarantees; a visual playthrough alone will not reliably exercise interrupted writes or repeated terminal input.

### `tests/quest-system.test.mjs` (new)

**What changes:** Inject a controllable clock, random source, store, and readiness completions. Cover refusal below $15, no fee, exactly three distinct targets, repeated Start, cancellation while preparing, late readiness completion, countdown beginning only at readiness, any-order purchases, expiry without frame ticks, purchase immediately before versus at the deadline, repeated terminal events, and repeat rewarded attempts. Cover page-hide/back-forward/new-page failure versus background visibility and same-page hot reattachment. Verify policy availability during preparing/active/result/fault states and cleanup notifications even when a terminal save fails.

**Why:** Deadline and lifecycle correctness depend on event ordering that is difficult to reproduce by playing manually.

### `tests/coffee-quest.test.mjs` (new)

**What changes:** Use small geometry fixtures plus the checked-in geography/shop-type JSON to verify inclusive 2 km radius filtering, tea-shop inclusion, physical-location deduplication, branch separation, stable destination IDs, and unbalanced random draws remaining allowed. Verify fixed 200 m cells contain the resolved entrance, including negative coordinates and shared-cell targets. Verify door-side offsets against the existing shader dimensions through pure resolver math, ground/height handling, and refusal from behind walls, another floor, unselected/completed doors, or out of purchase range. Verify the intended 318 S State anchor is used, not either differently located named 7-Eleven.

The source-catalog check reports every eligible physical business and verifies an explicit disposition for unresolved entrances. It must not pass by shrinking the pool until only three easy entries remain. Rendering/accessibility still requires the running-game checks below.

**Why:** Catalog mistakes directly change quest difficulty or make a purchase impossible; these tests protect the agreed student-area scope and doorstep semantics.

### `Web/js/README.md` (new)

**What changes:** Add the four quest module entries and a concise description of lifecycle/profile ownership, purchase routing, the elapsed deadline, and source-catalog/door resolution. Document the focused Node test command and the distinction between interrupted page visits and hot edits. This file is absent from the PR's target base; create a concise game-module entry point during implementation. If the separately drafted peanuts map has merged by then, extend it at this same path and preserve its existing content/review status.

**Why:** The peanuts map should point the next session at the new feature's owners rather than forcing it to rediscover the integration in `main.js`.

### `Web/README.md` (new)

**What changes:** Create a concise page-shell entry point covering the browser entry and quest toolbar/panel, and note that the quest/wallet save is local to the game profile and uses the existing runtime storage interface. Link to the game module map rather than repeating its detailed rules. This file is absent from the PR's target base; if the separately drafted peanuts README has merged before implementation, extend that file at the same enumerated path instead.

**Why:** The always-visible quest controls are a new page-shell responsibility and should be discoverable from this entry point.

### `README.md` (changed)

**What changes:** Add a short developer-navigation entry pointing quest/money work at the new quest modules and this design. If a common-task table is present, add a row there; otherwise use a concise paragraph without rebuilding the README hierarchy. Preserve the public running instructions, credits, and any existing codebase-map entries. The earlier peanuts documentation is a separate change and is not a prerequisite for this design PR.

**Why:** A fresh session at the repository root should find this feature through the same map as the existing subsystems.

### Implementation validation and completion criteria

Run the three focused test files with Node's built-in runner and ES-module default enabled: `node --experimental-default-type=module --test tests/quest-profile.test.mjs tests/quest-system.test.mjs tests/coffee-quest.test.mjs`. Syntax-check every changed/new JavaScript module directly; the existing `check-js.sh` is supplementary because its printed failures do not reliably set a failing exit code. Run `git diff --check`. The code under implementation must pass these checks; this design-only session does not claim to have run nonexistent tests.

In a running game, inspect every eligible physical cafe's resolved entrance and the 7-Eleven spawn on both a full and a streaming tier. Confirm no selected location requires entering a solid wall or buying from a different level; record the inspected catalog and any source-data defects in the implementation ledger. Exercise a normal three-stop run and a deliberately failed run, verifying exact balances, fresh targets on retry, completed marker removal, no unsolicited spending, and no duplicate reward from rapid input.

Check keyboard F, a real or emulated controller's interaction/focus navigation, and touch pointer actions. Check the quest button/panel and timer with clean view, the full map, a narrow touch layout, and keyboard focus. Verify the map remains useful for orientation while every teleport entry is blocked. Exercise mode keys, controller bumpers, nearby vehicle/bus/train/boat interactions, reset/start shortcuts, flyovers, time controls, and second-controller connection while restricted; ordinary behavior must return after success, timeout, and abandon.

Start from a distant position on a streaming tier and from a moving vehicle/airborne helicopter. Confirm preparation displays progress, safely reaches the intended sidewalk on foot, and gives the player the full four minutes after readiness. Test closing/reloading after zero, one, and two purchases; navigating away/back; switching tabs past expiry; and a hot edit mid-run. Verify stored spending, failure/no payout on leaving, unchanged deadline/targets on an in-place edit, restored prior world time, and released controls on every terminal path.

Report any unavailable browser/device checks as outstanding validation rather than treating a syntax/test pass as proof of rendered gameplay. Do not mark implementation complete while spawn/catalog correctness, transaction behavior, or travel/timer enforcement remains unresolved. No generated geography, Lamp runtime, Three.js vendor/fork bundle, Swift/native-host code, online menus, or backend is in this file scope.
