1. **What the document is trying to accomplish**

The design adds two repeatable, local single-player challenges to the existing exploration game:

| Rule | Coffee Run | Bar Run |
|---|---|---|
| Availability | 06:00 inclusive–18:00 exclusive | 18:00 inclusive–06:00 exclusive |
| Destinations | Cafe-classified businesses, including tea shops | Bar-classified businesses |
| Objective | Buy one drink at each of three randomly selected physical venues | Same |
| Eligibility boundary | Inclusive 2 km radius around world `(598, 106)` | Same |
| Attempt duration | Four minutes after preparation finishes | Same |

Both quests start on foot outside the intended 318 S State Street location, described as the 7-Eleven by ONDO. The coordinate is an address anchor; the document explicitly does not claim that it proves safe sidewalk placement or matching rendered signage.

Players get enough guidance to discover unfamiliar venues without receiving exact long-distance navigation: names, A/B/C identifiers, broad geographic labels, fixed 200 m grid squares on both maps, and doorway markers within 25 m. Purchases require a fresh explicit interaction at the correct exterior entrance.

A persistent shared wallet starts at $1,000. Start requires $15 without charging it. Each purchase costs $5; completing all three awards $50. Thus a successful first run ends at $1,035, while failing after one purchase leaves $995. Failure, abandonment, and leaving preserve committed spending. Repeat rewards have no cooldown. Insolvency below $15 is an accepted permanent outcome in this version.

The architectural goal is a small reusable lifecycle and economy supporting these two definitions. Accounts, cloud saves, multiplayer economy, menus, inventory, caffeine/drunkenness meters, and a general quest language are excluded.

2. **How the current system works in relation to this feature**

The referenced files establish several existing mechanisms the feature will reuse.

- **Application ownership:** `Web/js/main.js` assembles the scene, controllers, cameras, map, activities, time controls, persistence, and frame lifecycle. Its first import is `Web/lamp-game.js`. It currently snapshots player entities, camera, selected time, map/HUD state, split-screen state, golf, fishing, and train state for restoration across edits.

- **Persistence:** `Web/lamp-game.js` implements synchronous `save(name, value)` by JSON-serializing and calling `localStorage.setItem('lamp.save.' + name, text)`. It returns false for a caught storage-write exception, while serialization happens outside that catch. `load()` returns null for missing, unreadable, or malformed storage, making it unsuitable for distinguishing a new wallet from a damaged one. `main.js` separately saves player position and vehicle state; its current save helper ignores false results and catches exceptions.

- **Hot edits:** The runtime exposes `hot(import.meta).keep(...)`, and main already uses retained objects and snapshot restoration. This supplies a retention mechanism, but there is no existing quest lifecycle in the inspected integration paths to preserve or recover.

- **World clocks:** There are two differing fixed-preset clocks. `townTime()` in `town-clock.js` supplies business hours: midday 12.5, golden 18.75, twilight 20.5, midnight 0.25. Its Now calculation uses America/Detroit and minute precision. `game-clock.js` instead uses midday 12:00, golden 19:30, twilight 20:40, and midnight 23:00. Main currently sends `townTime(timeId).hour` to `setShopHour()`. The design correctly identifies that substituting the other clock would change business availability.

- **Business schedules:** `shop-types.js` owns category schedules and calculates opening shares with linear opening/closing ramps, checking both the current hour and hour plus 24 for overnight schedules. Cafe parameters are `[6.5, 19.5, 2]`; bar parameters are `[15, 26.2, 1]`. These are simulated category schedules, not fetched individual venue hours. `tsl-materials.js` and `shop-interiors.js` use the business-specific threshold based on `(biz * 0.6180339) % 1`, compared with category share minus `0.001`.

- **Business identities and frontage:** `city-geodata.js` contains packed signs, and `shop-types.json` classifies them by sign index. I independently reproduced the document’s raw in-radius counts: **39 cafe signs and 23 bar signs**, before physical grouping or doorway resolution. `shop-types.js` assigns signs to storefront bays while building facades and records owned versus borrowed bays, sign identity, business number, width, wall direction, building record, and polygon. These records rebuild with facades. A sign location and a physical business entrance are therefore already distinct concepts in the source.

- **Door and floor geometry:** `createStorefront` places a 1.12 m door beginning either 0.24 m from the left edge or width minus 1.36 m. Building facade geometry carries actual building-ground metadata. `building-collision.js` provides polygon containment/contact and segment-fraction primitives, including holes; it does not itself expose the complete proposed standing-surface identity and walking-cylinder sweep adapter.

- **Movement and relocation:** Controllers already implement foot movement, collision resolution, vehicles, trains, buses, seating, swings, falls, and parachutes. Public paths such as `setMode`, `teleportActiveTo`, `boardTrain`, `resumeTrain`, and `getOnBus` currently mutate state without a quest policy. `boardTrain` strips/claims equipment, and `resumeTrain` restores a train before boarding. Ordinary teleport searches for a clear destination and can retain the old position when none is found, which cannot satisfy the proposed bounded quest-spawn contract.

- **Streaming:** Terrain streaming distinguishes built meshes from eventual attachment in practice: on spread-load tiers, meshes enter `layer.built` before queued placement callbacks attach them. Empty tiles are represented by null, while repeated cache misses can remove a flat source. Houses stream through an existing update hook, with colliders retained even when visual house geometry is absent. A quest cannot infer complete start-area readiness merely from a built-map entry.

- **Map and input:** The map currently permits search-result and map-point teleporting, including deferred address-search completion, and caches geographic rendering in `fullStatic` and `miniCache`. Gamepad controls already provide toolbar focus and fresh-button suppression, but main currently reserves View for split-screen toggling when a second controller connects. Touch already has a pointerdown contextual get-in/out action. The HTML contains the full-map modal; clean-view CSS hides most toolbar content.

- **Geographic labels:** `districts.js` supplies neighborhood and historic-district names. `city-config.js` supplies nearest named roads within a radius. The referenced data contains 52 neighborhoods and 15 historic districts. `addresses.json` contains the exact packed triple `[598, 106, 318]`; this confirms the numerical anchor, not its rendered sidewalk safety.

3. **What changes the feature will introduce**

The proposed implementation changes twenty files: five new modules, nine existing runtime/page files, three tests, and three READMEs.

The new ownership is explicit:

- `quest-profile.js`: versioned, validated, whole-record wallet and attempt persistence.
- `quest-system.js`: one-attempt lifecycle, deadlines, cancellation, policy, recovery, and save reconciliation.
- `shop-hours.js`: shared pure opening calculations and continuous full-window eligibility.
- `drink-quests.js`: the two definitions, catalogs, deterministic physical grouping, entrances, selection, guidance cells, and purchase geometry rules.
- `quest-ui.js`: toolbar, cards, accessible modal behavior, progress/results, save retry, and nearby markers.

Start becomes a durable preparation phase with a maximum of 60 seconds. It captures immutable rules and the current time preset, persists preparation, locks ordinary movement/travel/time changes, safely exits transport, and places the player at a verified sidewalk point within 20 m of the address anchor. Ground, colliders, nearby presentation, and physical standing state must be ready before activation.

After readiness, the manager selects three venues that remain open throughout the upcoming four minutes and saves activation while controls remain locked. It then takes a fresh clock sample and rechecks the period, funds, catalog, placement, preparation limit, and the **same three targets** for another full four-minute window. Only then does it establish the deadline and unlock synchronously. A failed final check terminates without spending or rerolling.

The elapsed countdown is separate from world time. Fixed presets remain fixed but do not pause the attempt. Now advances through dated America/Detroit instants, including timezone transitions. Once active, crossing 06:00 or 18:00 does not replace or cancel the chosen quest.

Purchases become synchronous financial transactions. The manager validates the selected objective, current opening state, physical state, funds, support surface, and clear exterior approach, then prepares a replacement profile. Immediately before writing, it checks that admission is strictly before the monotonic deadline. A successful admitted write counts even if storage returns after expiry. The third write includes deduction, completion, and reward together. Failed writes acknowledge nothing and block further money actions.

Retry saving rereads and validates storage, reconciles unfinished or pending terminal state, and requires a successful write before clearing the fault. It cannot refill a missing wallet, replay a rejected purchase, extend an active deadline, or overwrite an unfinished attempt with a fresh Start. Separate position-save failure remains best effort and cannot undo financial commitment.

Catalog construction becomes deterministic and audited. It groups duplicate signs before applying the radius, preserves branches, uses canonical source coordinates for stable destination identity, and separately resolves an authoritative owned entrance and its opening identity. A confirmed unresolved intended entrance disables its entire category, even when that venue is currently closed. Loading remains a distinct state.

Purchase geometry becomes stricter than distance alone: grounded person mode, at most 2.5 m horizontally and 1.5 m vertically from the exterior standing point, compatible continuous supporting surface, correct facade side, cylinder outside the owning footprint, and a clear 0.48 m radius/1.9 m height cylinder passage. Roofs, other floors, intervening walls, and unresolved queries refuse payment.

Main, controllers, and maps gain guards before travel/activity side effects. Manual time changes, vehicles/transit, teleports, resets, flyovers, golf/fishing, and split-screen activation are prohibited during preparation/play. Walking, running, jumping, normal cameras, map navigation, search highlighting, sound, and city simulation remain available during ordinary active world play.

Input ownership becomes panel → full map → preparation → world. The panel suppresses world actions while deadlines continue. Modal focus, map ownership, controller navigation, touch purchasing, and held-input suppression must agree. Quest access remains reachable in clean view and on the full map, including primary-controller View access when another controller connects.

Leaving fails unfinished attempts; visibility changes alone do not. Hot edits retain the same manager, identity, rules, purchases, clock origin, and deadline. Binding generations invalidate stale callbacks, including callbacks belonging to the same retained run.

The document is detailed about intended behavior, but explicitly leaves these matters unresolved:

- Audited physical venue counts, grouping/alias overrides, authoritative entrances, and complete source coverage.
- Verified spawn coordinates, sidewalk/support evidence, and every entrance’s accessibility on full and streaming tiers.
- A chosen elapsed source proven to include suspension in each supported host.
- Clock-discontinuity tolerance and browser/Lamp storage isolation and failure qualification.
- Concrete production support-surface identities and cylinder-sweep implementation.
- Whether audit findings require changes outside the twenty-file scope.

Those are implementation-readiness or release blockers, not established facts. The design permits additional corrections only after amending its scope. It also explicitly requires running-game evidence; passing injected tests or syntax checks cannot establish rendered entrances, spawn safety, host contracts, or complete input-policy wiring.
