# Food Delivery Implementation Plan

**Status:** Continuous shift implemented; browser playtesting and tuning remain.

## Current implementation

1. **Candidates:** Pair named restaurant/fast-food signs with their placed positions and sign indices. Load and decompress the existing in-town address book. Select unique live addresses preferably 250–900 metres from pickup, widening only when needed. Recycle resolved destinations after exhausting the book.
2. **Continuous shift:** Start with two orders. Assign incoming orders every 30 seconds initially, shortening the interval by 2 seconds toward an 8-second minimum. Keep the shift active regardless of successful deliveries or failures; end only through the HUD or game reset.
3. **Independent stage timers:** Give each order 120 seconds from assignment to pickup. At pickup, reset that meal to 120 seconds for delivery. Update all pending clocks independently. Fail only the expired order and keep other clocks and arrivals running. Process arrivals chronologically within updates.
4. **Multiple meals and controls:** Existing keyboard, controller, and touch contextual actions collect or deliver nearby assigned meals. One action collects all waiting orders at the same restaurant. Only available players on foot can interact. Unselected nearby orders remain actionable.
5. **HUD and routing:** Show active/delivered/failed counts, carried count, incoming-order countdown and pace, selected stop, and a selectable list of independent timers and recent outcomes. Preserve row identity during updates. New arrivals preserve selection; interactions prefer the most urgent carried meal. Keep GPS clearing independent from the objective, and restore the original waypoint when ending the shift.
6. **Aligned highlights:** Use a sign's owning shop bay and building record for restaurant highlights. Prefer containing or nearby address footprints, limiting guesses to 25 metres. Construct overlay geometry directly in world coordinates at actual building elevations, with exact destination rings and arrows as fallback. Dispose replaced geometry and materials.
7. **Lifecycle:** Update from active game loop `dt`, including while the map is open. Refresh controls and highlights on arrival, expiration, interaction, and selection. Clear on game reset and dispose on teardown. Keep shifts in memory only, with at most eight resolved rows retained.

## Validation

Run `node --test tests/*.test.mjs`. Checks cover both stage timers, overlapping pickups, failures without shift termination, accelerating arrivals, large versus small update consistency, unique/recycled destinations, route restoration, data filtering, immutable status, shop ownership, courtyard/rotated footprints, exact world geometry bounds, and highlight lifecycle.

## Remaining work

Playtest in the browser. Tune the 120-second stage allowances, 30-to-8-second arrival pace, interaction radii, and difficult anchors. Confirm the reported highlight offset is resolved in the rendered scene; coordinate and ownership regressions are covered by automated checks.

## Files

- `Web/js/food-delivery.js`: activity, candidates, independent clocks, arrivals, selectable HUD.
- `Web/js/food-delivery-buildings.js`: footprint and shop ownership preparation, matching.
- `Web/js/food-delivery-highlight.js`: world-coordinate overlays and cleanup.
- `Web/js/main.js`: controls, game loop, shop bay integration, reset, disposal.
- `Web/index.html`, `Web/css/style.css`: delivery card and order list.
- `tests/food-delivery*.test.mjs`, `tests/three-loader.mjs`: rule, data, matching, and Three.js geometry checks.

No new map dataset or online dependency is required.
