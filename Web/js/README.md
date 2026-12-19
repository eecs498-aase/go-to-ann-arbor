# Browser modules

Start at [main.js](main.js): it builds the city, composes movement/camera/time/map/input systems, and registers Lamp's frame, snapshot, restore and disposal hooks. Geography is generated in city-geodata.js and adjacent data; do not hand-edit generated geography to repair interaction defects. [../README.md](../README.md) describes the page and runtime.

| Owner | Responsibility |
|---|---|
| controllers.js / cameras.js | Player modes, movement, collision and camera behavior |
| terrain.js / buildings.js / houses.js | Height queries, scene construction and streaming |
| shop-types.js / shop-interiors.js / tsl-materials.js | Existing owned storefront allocation and rendered business state |
| town-clock.js / game-clock.js / lighting.js | Business clock, visual clock and sky; their fixed preset values differ |
| city-map.js | Atlas/minimap geography, search and ordinary navigation |
| gamepad-controls.js / touch-controls.js | Input sources, focus navigation and held-input suppression |
| quest-profile.js | Pure exact-schema wallet validation and synchronous whole-record transactions |
| quest-system.js | Pure lifecycle, restrictions, immutable attempt rules, deadlines and purchase admission |
| drink-quests.js | Pure Coffee Run/Bar Run definitions, pinned catalogs, representative entrances, geometry, draws and guidance cells |
| shop-hours.js | Pure shared category schedules, named-business opening windows, dated world projection and dual-clock health |
| quest-ui.js | Two-card panel, wallet/status, modal/focus ownership, purchase click and local scene markers |

## Drink quest assembly

The [approved design](../../docs/designs/coffee-shop-quest.md) is the contract; [IMPLEMENT.md](../../docs/egm/coffee-shop-quest/IMPLEMENT.md) records exported signatures, adapter/state shapes, open questions and verification. [The audit](../../docs/audits/coffee-shop-quest.md) distinguishes source fixtures from observed gameplay. All rendered entrance/spawn and supported-host acceptance must pass before release.

main supplies the pure manager with a profile store, separate world/elapsed adapters, the runtime's 24-bit random source and current environment queries. The lasting `questSessionV1` plain container retains committed profile state, rules, clocks, targets, placement flags, deadline and pending failure replacement. Implementations, scene bindings and subscribers are rebuilt. Binding generations invalidate old async callbacks, including same-run callbacks after a hot edit. A new page recovers unfinished attempts as failure; a hot edit retains identity and deadlines. Generic snapshots contain binding identity, never authoritative wallet state.

Coffee Run uses cafes/tea shops from 06:00 inclusive to 18:00 exclusive; Bar Run uses bars at other hours. Both use the State Street anchor, inclusive 2 km source radius, three destinations, $15 minimum, $5 purchases and $50 completion reward. Rules and representative entrance/opening identities freeze at Start; current schedules, geometry, occupancy and readiness stay live. Purchased objectives need no further entrance resolution. Unfinished entrance identity/movement beyond .01 m fails the attempt; pending rebuilding disables purchases while its deadline continues.

shop-types exposes owned frontage descriptors and a generation without changing bay allocation. drink-quests owns the complete 78-source manifest, all-pairs grouping before radius filtering, stable archival IDs, representative owned bay choice, actual door math, bounded exterior offsets, fixed map cells and labels. Missing/blocked structural doors are listed and excluded; loading is distinct. controllers supplies fresh endpoint/body/floor queries; main assembles current dynamic obstacles and uses the production pure reach-shape predicate. No cached collider cell, standing set or distant mesh proves local clearance. terrain readiness distinguishes queued, built, placed, valid-empty and failed required tile/layer entries.

Preparation persists zero targets, loads and validates bounded sidewalk placement, renders while locked, draws once, saves activation, certifies geometry/opening windows, then performs the sampled unlock write. The elapsed deadline starts at logical unlock and includes synchronous unlock-save latency. Gameplay never forces midday or rewinds Now. Business presets remain 12.5/18.75/20.5/.25; Now uses townTime plus subminute seconds, projected across dated timezone transitions. Every Now frame sends that same hour to storefronts. Manual time requests are guarded separately from weather/periodic refresh and hot restoration.

The elapsed adapter retains Date/performance origins and high-water bias through edits: suspension/forward wall jumps consume time, small backward corrections cannot extend a deadline, and >2,000 ms backward discrepancy or performance reset ends a run. A fresh explicit Start may establish new origins after terminal cleanup/reconciliation; Retry saving never resets an unfinished clock.

Browser persistence raw-reads the host's `localStorage.getItem('lamp.save.questProfile')` and writes through `save('questProfile', record)` on that same backend. Only genuine cold absence initializes $1,000; corruption, unsupported versions, unexpected deletion and foreign records block money actions. Every write compares the exact acknowledged canonical raw string first. One open game page per storage context is supported; there is no cross-tab atomic lock. Preview with per-play storage is unsupported; a supported optional preview needs persistent project context and matching false/throw-no-mutation semantics.

Purchase validation constructs its replacement and finishes geometry and the raw reread before the final single clock/opening/deadline admission sample and immediate synchronous write. A successful write admitted before expiry counts even if it returns afterward. The third purchase saves deduction, progress, success and reward together. Failed purchases are never queued. Retry saving validates and successfully writes the acknowledged record or exact latched failure replacement; it never replays rejected purchases/rewards, rerolls or refills funds. Terminal cleanup releases controls even if persistence fails. Position persistence is separately checked, best effort and retried with the latest position; position failure cannot undo financial success.

Panel, map, preparation, then world determine input ownership. The panel dismisses popovers, suspends the underlying map's modal ownership, preserves/restores inert state and focus, and consumes Escape/Back. World F/controller interaction and semantic touch click request the same manager purchase; no pointerdown purchase path exists. Held input is suppressed across transitions. In single view primary View reaches toolbar/quests with two controllers; secondary View can request split only when permitted. Coarse cells render dynamically above cached map geography; exact markers appear only nearby.

## Focused verification

Use Node 22 or later; the VM loader imports real pure production modules and allow-listed read-only geometry/clock/geography modules without changing package format:

```sh
node --experimental-vm-modules --test tests/quest-profile.test.mjs tests/quest-system.test.mjs tests/drink-quests.test.mjs
```

Run from the repository root. Syntax-check changed JS with `node --input-type=module --check < path`, inspect `sh Assets/Tools/check-js.sh` output (its exit code is unreliable), and run `git diff --check`. Pure fixtures do not qualify controller wiring, rendered doors/spawn, GPU arithmetic, actual hot edits or browser/device behavior.
