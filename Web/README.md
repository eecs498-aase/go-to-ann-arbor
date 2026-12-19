# Browser page

Serve this directory with any static HTTP server and open index.html. There is no build step. index.html supplies the import map and HUD; js/main.js composes Lamp's lifecycle with the scene, movement, camera, world clock, maps and input systems. CSS lives in css/style.css; generated geography and other data live in js/ and data/. Three.js bundles and lamp-game.js are runtime dependencies. See the [module map](js/README.md) for owners, clock/storage adapters and focused tests, and the [root README](../README.md) for running instructions and credits.

## Quests and controls

The independent Quests/wallet toolbar remains available in ordinary and clean view; the full map contains an equivalent opener. Both open one two-card panel: Coffee Run (06:00–18:00) and Bar Run (18:00–06:00). Each starts on foot at 318 S State St and asks for three $5 drinks in any order, with at least four minutes and more time for spread-out venues. Completion pays $50. The chosen world time stays selected. Panel/map viewing and background tabs do not pause deadlines.

Start needs $15, matching hours, at least three qualifying entrances and a single-player session without golf/fishing. It immediately shows preparation and free Abandon while terrain, sidewalk placement and a locked render become ready. No target names/search areas appear until control unlock. Walking/running/jumping and ordinary cameras remain available during play; transport, teleport, manual time, other activities, quality reload and split screen are guarded. Abandon/leaving after unlock costs $5; an already expired attempt has no leaving penalty. Money spent before failure stays spent. There is no first-version bailout or refill below $15; a balance below $30 warns before Start without another confirmation.

Panel input owns focus over the map and world. Close/Escape/controller Back dismiss only the panel and restore the map/opener beneath it; a fresh later dismissal closes the map. Keyboard F, fresh controller interaction and the explicit cup purchase button share the same validated purchase. The purchase button uses semantic click only. Controller View reaches quests through toolbar focus even with a second controller connected in single view; secondary View requests split only when allowed. Touch transport controls are suppressed while quest restrictions apply.

## Local saves and recovery

Both quests share one persistent local wallet starting at $1,000. Purchases, progress and completion rewards save as a single record. One open game page per storage context is supported. Another tab's edits, malformed/newer saves, unavailable storage or an acknowledged wallet that disappears refuse money actions. Cold reload after storage deletion may initialize a new history; this local-only limitation is not an in-game refill.

Retry saving is explicit and separate from quest Retry/Start. It rereads/validates the expected record, completes required failure reconciliation and successfully saves before removing the money-action block. It cannot replay a rejected purchase/reward or create unexpected fresh funds. After terminal cleanup ordinary exploration remains available even when saving stays blocked. Position persistence is best effort and reports errors separately from wallet state; a position-save failure never refunds or repeats a purchase.

Browser adapters require working synchronous localStorage reads/writes and Date/performance clocks. Runtime refusals distinguish clock unavailability/change, storage faults, catalog loading/faults, local presentation readiness and scheduled closures. A preview is supported only if it supplies the same adapter semantics and a persistent wallet per project shared across plays/reloads/instances. Today's per-play Lamp preview storage is unsupported; no automatic preview detection or substitute namespace is provided.

The [design](../docs/designs/coffee-shop-quest.md), [implementation ledger](../docs/egm/coffee-shop-quest/IMPLEMENT.md) and [acceptance audit](../docs/audits/coffee-shop-quest.md) record the contract, implementation state and actual observations. Rendered gameplay and host qualification must be checked before release.
