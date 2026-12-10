# Food Delivery Implementation Plan

**Status:** Draft

## Approach

Build the smallest playable loop around existing city data and controls. Keep order and round logic in one activity module, reuse the map’s current GPS waypoint, and avoid new services, map layers, or input bindings.

## Steps

### 1. Assemble runtime candidates

- In `Web/js/food-delivery.js`, build the restaurant list from `GEO.signs` and the already-loaded `shop-types.js` types.
- Include only named `restaurant` and `fast_food` entries with usable positions. Keep names paired with their positions.
- Load and decompress `Web/data/address-search.json.gz` when a shift starts. Reuse its `streets` and `[x, z, number, streetIndex]` records to choose and display destinations.
- Pick restaurant targets near the player or last delivery and addresses 250–900 metres from the restaurant. Expand the address range only if no candidates are available.

### 2. Implement the activity state machine

- Add `Web/js/food-delivery.js` with `startShift`, `startRound`, `interact`, `update`, `endShift`, and a read-only status method for the HUD.
- Start round one with two orders and 180 seconds. Increase the required order count by one after each clear; reset the timer for the next round.
- Generate one order at a time. Show the restaurant stop first; reveal the address after pickup; select the next restaurant after delivery.
- Track `idle`, `active`, `round-clear`, and `timeout` shift states, plus `to-pickup` and `to-drop-off` order stages.
- Keep the shift in memory only. Do not add save/restore behavior.

### 3. Reuse the existing map route

- On shift start, save `mapSystem.waypoint`.
- Set the map waypoint to the active restaurant or address, using its name and world position. Replace it when the order stage changes.
- Leave the order card usable if the player clears the map route manually.
- Restore the saved waypoint when the player ends the shift or the round times out. A retry starts with a fresh objective route.

### 4. Connect pickup and drop-off to existing controls

- Add a `getInNow()` branch in `Web/js/main.js` that returns **Pick up food** or **Drop off food** when the player is on foot, an order is active, and the current stop is in range.
- Add the matching early branch to `getInOrOut()` so the existing keyboard, controller, and touch get-in/out controls perform the delivery action.
- Preserve current behavior outside that active interaction range. Reject interactions while the player is riding, fallen, sitting, or otherwise unable to interact.
- Refresh the control labels when the order stage or proximity changes.

### 5. Add the HUD and start/continue actions

- Add a **Deliveries** control to `Web/index.html` with **Start shift**, **Next round**, **Retry round**, and **End shift** actions as appropriate to the shift state.
- Add a compact persistent order card for round progress, timer, active stop, distance, and carried-food icon.
- Style the card in `Web/css/style.css` to match existing HUD panels and remain readable on touch screens.
- Show short notices for pickup, successful delivery, round clear, and timeout.

### 6. Wire the update lifecycle

- Construct the activity in `Web/js/main.js` after city shop types and the map system are available.
- Call `foodDelivery.update(dt)` alongside the existing golf and fishing updates.
- Refresh the proximity prompt and HUD from the active player’s position and mode.
- Count down from the game loop's `dt` only during an active round. Keep the timer running while the full map is open.

### 7. Tune the small set of constants

- Begin with a 180-second round, a 15-metre restaurant radius, a 12-metre address radius, and 250–900-metre pickup-to-address distances.
- Adjust only these values and the restaurant anchors during the first play pass. Keep distance bands stable across rounds so the increasing order count drives the difficulty.

## Files

- New: `Web/js/food-delivery.js`
- Update: `Web/js/main.js`
- Update: `Web/index.html`
- Update: `Web/css/style.css`
- No new map dataset or online dependency is planned.

## Completion order

Implement steps 1–2 first so orders can be generated and advanced without UI. Then wire the existing interaction and waypoint in steps 3–4. Finish with the HUD and lifecycle in steps 5–6, and tune the constants last. The feature is ready when it meets the design doc’s acceptance criteria.
