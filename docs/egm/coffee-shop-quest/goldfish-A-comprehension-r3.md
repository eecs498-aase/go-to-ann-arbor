1. **What the document is trying to accomplish**

The document specifies two repeatable single-player walking challenges in the existing Ann Arbor game:

| Rule | Coffee Run | Bar Run |
|---|---|---|
| Availability | 06:00 inclusive to 18:00 exclusive | 18:00 inclusive to 06:00 exclusive |
| Destinations | Cafe-classified businesses, including tea shops | Bar-classified businesses |
| Start | Safe sidewalk outside 318 S State Street, near world (598, 106) | Same |
| Eligible area | Inclusive 2,000 m horizontal radius around the address anchor | Same |
| Objectives | Buy one drink at each of three randomly selected physical venues, in any order | Same |
| Duration | 240 elapsed seconds after controls unlock | Same |
| Economy | $15 minimum to start; $5 per purchase; $50 reward on completion | Same |

The intent is to give exploration a concrete purpose while preserving the challenge of locating unfamiliar businesses. Players receive venue names, A/B/C identifiers, broad area labels, and fixed 200 m map search squares. Exact doorway markers appear only within 25 m. There are no distant exact target pins, automatic quest routes, distance counters, or hints.

The wallet starts at $1,000 and persists locally. Starting checks funds without charging an entry fee. Failed or abandoned attempts retain committed spending; successful attempts net $35. Repeated completions and fresh random retries are allowed without cooldown. Insolvency is accepted: below $15, both quests become unavailable, with no refill or other earning action in this version.

The supporting architecture is deliberately local: a small quest manager, two definitions, a saved profile, shared schedule calculations, and game/UI integration. There is no backend, multiplayer economy, inventory, menu integration, caffeine meter, or drunkenness meter.

This remains a design, not an implemented feature. The five proposed quest modules and three proposed test files are absent in the inspected checkout.

2. **How the system currently works**

**Game assembly and lifecycle.** `Web/index.html` loads the static page and `Web/js/main.js`. Main assembles movement, scenery, transport, activities, cameras, maps, time, input, rendering, saving, and Lamp lifecycle hooks. The existing READMEs describe this ownership and confirm metre coordinates: +x east, +z south, +y up, with the horizontal origin at Main and Liberty.

Main already registers `snapshot`, restoration, and disposal with Lamp. Snapshots include player modes/positions, selected time, map/HUD state, golf, fishing, and split screen. They do not contain a quest wallet or attempt. Existing hot retention preserves expensive objects through `hot(import.meta).keep(...)`; its behavior depends on retained factory text, inputs, dependencies, and options. It does not automatically supply the new attempt lifecycle.

**Persistence.** In `Web/lamp-game.js`:

- `save(name, value)` synchronously JSON-serializes, then calls `localStorage.setItem('lamp.save.' + name, text)`.
- A caught `setItem` error returns `false`; serialization errors occur outside that catch.
- `load(name)` returns `null` both for absence and for read/parse failures.

Consequently, `load` cannot safely distinguish a new wallet from an unreadable or corrupt existing wallet. Main’s existing `savePlayerState()` saves player/vehicle state and parked swaps separately and ignores false results while catching exceptions. Page-hide and hidden visibility currently trigger position saving, not quest failure.

The runtime source establishes the storage mapping, but does not prove browser or Lamp preview storage isolation or failure semantics. Main contains a comment asserting preview saves are limited to one play; the design explicitly treats that behavior as unqualified until host tests establish it.

**World time and business opening.** There are two different existing clocks:

- `townTime` in `town-clock.js` uses business presets midday 12.5, golden 18.75, twilight 20.5, and midnight 0.25. Now uses America/Detroit time with minute precision.
- `gameTime` in `game-clock.js` uses different fixed hours: 12:00, 19:30, 20:40, and 23:00. It serves clocks and related world presentation.

Main currently calls `setShopHour(townTime(timeId).hour)` from `selectTime`, alongside lighting, street-life, weather, and crowd updates. That shared application function currently combines changes the user requests with automatic refresh behavior.

`shop-types.js` owns private category schedules and `shopOpenShares(hour)`. Cafes use `[6.5, 19.5, 2]`; bars use `[15, 26.2, 1]`. These are gradual category opening/closing shares, including overnight intervals, rather than individual real-world venue hours. Named businesses have individual thresholds derived from their business number.

Both storefront shaders and shop interiors compare the fractional part of `biz * 0.6180339` against `share - 0.001`. Therefore, category labels or nominal opening times alone do not determine whether a particular rendered business is open.

**Business data and rendered entrances.** `city-geodata.js` supplies packed sign records and names. `shop-types.json` supplies classifications indexed by sign. I independently confirmed the document’s raw baseline: 39 cafe signs and 23 bar signs within 2 km of (598, 106), before physical grouping or entrance resolution.

`addresses.json` independently contains `[598, 106, 318]`. This proves an address coordinate, not a safe sidewalk spawn, street-side heading, or visible 7-Eleven/ONDO sign.

`shop-types.js` assigns signs to rendered wall bays. It exposes `shopBays`, original sign indices, business numbers, own-versus-borrowed bay status, bay centres, widths, along-wall directions, building records, and polygons. Adjacent unowned bays can inherit a business’s appearance. Equal business numbers cannot independently prove identity because `bizNumber` is derived modulo a bounded range.

`building-footprints.js` creates facades and calls `shopWallRow`. Building records supply rendered ground height. `buildings.js` rebuilds bay state and maintains building collisions. `houses.js` streams nearby house presentation while retaining house colliders.

The storefront shader places a 1.12 m door beginning 0.24 m from the left edge or at width minus 1.36 m. Its centre is therefore 0.8 m from the relevant edge. Those source facts support the proposed entrance arithmetic, but do not validate accessibility at every cafe/bar doorway.

**Geometry and placement.** Existing controller collision bodies use a 0.48 m radius and 1.9 m height for people. Collision handling considers polygon footprints, bounding boxes, oriented boxes, vertical ranges, standing surfaces, steps, and other world bodies. `building-collision.js` provides polygon containment/contact/overlap and a segment-fraction query, including holes. It does not itself provide the complete continuous, supported walking-cylinder validation required by this design.

Ordinary `teleportActiveTo` can leave buses, restore a car from a train, clear player state, and search for a placement. Its search expands through rings as far as 256 m; failure can retain the old position. Thus its return value is not sufficient proof of the proposed bounded quest spawn.

Direct transport entry points currently mutate state: `boardTrain` strips the car and takes the train; `resumeTrain` restores the train before boarding; `getOnBus` sets riding state. These need guards before their side effects.

**Streaming readiness.** `terrain.js` builds nearby tiles asynchronously. It can place a mesh in `layer.built` before a deferred callback attaches it to the scene. Empty successful tiles are represented separately from failed work. Repeated missing-cache results can remove flat source entries, and old scene layers can later disappear. Existing ordinary streaming therefore cannot be treated as a simple “built means ready” promise.

**Input and maps.** Main’s `getInOrOut` handles golf, fishing, sitting, swings, buses, vehicles, and trains. The full map currently suppresses some world interaction, but there is no quest-wide input owner or action policy.

The map can teleport through clicks, search, deferred search completion, landmark buttons, and controller actions. Some paths close the map or clear routing before calling the external teleport callback. The map caches static geography in `fullStatic` and `miniCache`, so changing objective overlays need a separate dynamic rendering pass.

Gamepad controls already support toolbar/popover focus and fresh button edges. Main currently assigns View to split screen whenever a second controller is connected, preventing the required quest-toolbar behavior. Touch’s contextual interaction currently fires on `pointerdown`, so reusing it unchanged would conflict with the specified semantic click-only purchase button.

Existing CSS hides much of the HUD in clean view. Quest access will need independent placement to remain available there.

3. **What changes the feature will introduce**

**Five new modules and explicit ownership.**

- `quest-profile.js`: validated versioned wallet/attempt records, synchronous whole-record commits, storage fault handling, and reconciliation.
- `quest-system.js`: one preparing/active attempt, immutable rules, deadlines, activation, purchases, cancellation, recovery, restrictions, and rebinding.
- `shop-hours.js`: extracted category schedules plus pure business-opening, continuous-window, world-time projection, and clock-health calculations.
- `drink-quests.js`: both definitions, audited physical catalogs, identity/grouping, entrances, coarse labels, selection, spawn rules, and purchase eligibility.
- `quest-ui.js`: quest access, cards, status, accessible modal behavior, local doorway markers, and touch purchasing.

Nine existing game/page files change: shop types, terrain, controllers, main, map, gamepad controls, touch controls, HTML, and CSS. Three tests and three README updates complete the twenty-file implementation scope. Other corrections require a design amendment.

**Preparation and activation become distinct from timed play.** Accepted Start persists preparation, captures immutable rules and the selected preset, locks ordinary movement/travel/time changes, and begins a 60-second preparation limit. Abandon must work even if readiness never settles.

The game must establish a validated foot spawn within 20 m of the address anchor, prepare nearby geometry and a rendered presentation, then choose three venues that remain open for an entire upcoming four-minute window. It saves activation while controls remain locked.

After that save, expensive readiness and opening checks run again. A validity certificate records relevant state/binding/geometry revisions and permissible unlock instants. A final synchronous clock sample verifies that certificate and preparation expiry, immediately unlocks controls, and establishes the deadline exactly 240 seconds later. No storage, render, traversal, notification, or subscriber callback may intervene between that sample and logical unlock.

This ordering prevents loading or save latency from consuming playtime while also preventing stale pre-save opening checks.

**Catalog identity and entrance validity become release requirements.** Sources are grouped before radius filtering. Fallback grouping uses precisely specified normalization and deterministic ordering, with a maximum 12 m distance between every pair of group members. Explicit audited overrides resolve aliases or branch conflicts.

Destination IDs use category, normalized name, and rounded canonical original coordinates. The authoritative purchase entrance may belong to a different grouped sign; that entrance’s business number controls opening checks. Only owned, valid frontage can qualify.

An unresolved intended entrance blocks its whole category, even if that venue is currently closed. Catalog loading and confirmed defects remain distinct. Temporary vehicle occupancy refuses the local purchase without invalidating the structural catalog or rerolling targets.

Purchasing adds current grounded/support checks, the 2.5 m horizontal and 1.5 m vertical limits, correct facade side, outside-footprint clearance, and a continuously supported cylinder passage to the exterior point exactly 0.6 m from the facade. Nearby roofs, disconnected supports, walls, unsupported gaps, and unresolved geometry must refuse payment.

**Money becomes authoritative durable state.** The profile stores safe-integer cents, a safe attempt counter, identities, phases, targets, purchases, starting preset, and terminal reasons. Only genuine initial absence grants $1,000.

Each purchase constructs one replacement record containing both spending and progress. The third includes its deduction, success, and reward atomically. The final deadline check occurs immediately before the synchronous write. Admission strictly before expiry succeeds if saving succeeds, even if the call returns after expiry; admission at expiry refuses without writing.

Failed writes change no acknowledged money/progress and block further money actions. Explicit Retry saving rereads, validates, reconciles, and successfully writes before clearing the fault. It never replays rejected purchases or recreates a lost wallet. Terminal cleanup releases controls even if failure persistence remains pending. Position saving remains separate and best effort.

**Time and lifecycle become explicit contracts.** Quest logic and storefront rendering will share one business-clock adapter preserving `townTime` presets. Now gains subminute precision and dated projection across midnight and timezone transitions. A separate qualified elapsed clock must include suspension and retain health baselines through hot edits.

Leaving, reloading, navigation, and page-hide fail unfinished attempts. Visibility alone does not. Genuine startup recovery preserves committed spending and fails the unfinished record. Same-page Lamp edits retain plain session data, rules, identity, purchases, and deadlines while replacing implementation closures and environment bindings. Binding generations reject stale callbacks even for the same run.

**Restrictions and accessible presentation expand across entry points.** Main, controller, and map operations gain guards before transport, teleport, reset, flyover, time, activity, or split-screen side effects. Foot movement remains available during active world play.

Input ownership follows quest panel → full map → preparation → world. Modal transitions suppress held inputs and prevent a closing press from becoming a purchase. The map gets its own accessible quest opener, dynamic coarse objective overlays, and restricted travel hints. Controller View remains toolbar access when split screen is prohibited, including with two controllers. Touch purchasing uses a separate click-only button.

**Outstanding intent and evidence.** The document clearly identifies several unresolved matters; a fresh implementer cannot infer their answers:

- No audited physical catalog counts, grouping overrides, complete entrance ledger, or verified spawn coordinates/heading/support proof exist yet.
- No elapsed source or clock-discontinuity tolerance has been qualified.
- Browser and Lamp storage backend agreement, isolation, failure semantics, and suspension behavior remain unverified.
- Lamp’s wallet policy—isolated per preview play or persistent across specified preview contexts—is undecided.
- The minimum release host set—browser alone or browser plus Lamp preview—is undecided.
- It remains unproven that persistent remote geometry/support data can certify every required streaming-tier entrance within the listed file scope.
- The implementation ledger is repeatedly required, but the document does not identify its exact output path.

The gameplay intent and transactional ordering are sufficiently explicit to understand and critique. Implementation readiness is expressly conditional on those audits, host-policy decisions, and any resulting scope amendments. Source inspection and future unit tests cannot substitute for the required rendered-game and host evidence.
