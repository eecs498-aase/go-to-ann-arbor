# Food Delivery Game Design

**Status:** Continuous shift implemented; browser playtesting and tuning remain.

## Goal

Deliver meals through the existing 3D Ann Arbor city. Players can carry multiple orders and choose their pickup and drop-off sequence. Orders arrive continuously at an increasing pace. Each order has a two-minute pickup timer and, after pickup, a fresh two-minute delivery timer. There are no rounds or shared timer.

The activity uses existing named restaurants, street addresses, contextual controls, GPS routes, and building footprints. It requires no new online service or city dataset.

## Core loop

1. Start a shift from the Deliveries card. Two orders are initially available.
2. Select an order to route to its restaurant. Its 120-second pickup timer starts when it is assigned. The customer address stays hidden until pickup.
3. Walk within 15 metres and use **F**, the controller get-in/out button, or the matching touch action. One action collects every waiting meal at that restaurant.
4. Each collected meal starts a fresh independent 120-second delivery timer. Other pickup and delivery clocks continue unchanged. Visit more restaurants to carry several meals together.
5. Select any pending order to switch GPS and the building highlight. Pickup buildings are yellow; drop-off buildings are green. A ground ring marks the interaction anchor and an arrow marks the stop above the roof.
6. Walk within 12 metres of the assigned address and use the contextual action to deliver that meal.
7. New orders keep arriving. When either timer expires, fail only that order and continue the shift. End the shift from the HUD whenever desired.

Pickup and drop-off require the player to be on foot, able to interact, and in range. A nearby assigned delivery interaction takes priority over entering a vehicle, including when another order is selected.

## Timers and arrival pace

| Event | Timer or interval |
| --- | --- |
| Order assigned | 120 seconds to pickup |
| Meal picked up | Fresh 120 seconds to deliver |
| First new order | 30 seconds after starting the shift |
| Later arrivals | Interval decreases by 2 seconds each time |
| Fastest arrival interval | 8 seconds |

All pending orders count down independently using the active game loop time, including while the full map is open. Selection and collecting another meal do not reset an existing clock. Suspension does not advance game time. Arrivals are processed chronologically so a newly assigned order only loses time after assignment.

An expired pickup or delivery cannot be completed. Other orders remain active and new ones continue arriving. Completing or failing every currently available order does not end the shift. Track delivered, failed, active, and carried counts; keep up to eight recent resolved orders in the card. There is no money system, leaderboard, or persistent score.

## Selection and data

Select restaurants near the player at assignment, avoiding consecutive repeats when alternatives exist. Address destinations are unique among active orders and preferably 250–900 metres from pickup. Widen the distance band only when necessary, then use the nearest unused valid address. Recycle previously resolved addresses only after exhausting the address book.

The HUD shows every pending order's stage and countdown, recent outcomes, carried count, selected stop and distance, and time until the next incoming order. Players can select pending rows with mouse, touch, or keyboard. Keep row elements stable during timer updates to preserve focus.

After an interaction, route to the carried meal with the least remaining time, or the next uncollected meal. New arrivals preserve the selected route unless there is no selected order. Expiration changes selection only when the selected order expires. Clearing GPS leaves the order card and highlight usable. Ending the shift restores the previous waypoint and clears the activity.

## Highlight alignment

A restaurant sign retains its sign index. Use the shop bay's owning building record and footprint to highlight its actual building, rather than guessing across adjacent businesses. For addresses, prefer a containing footprint, then the nearest footprint within 25 metres. If none can be identified, show the exact destination ring and arrow without highlighting a distant building.

Build overlay vertices directly in the city's world coordinate frame, with the building's actual ground and roof elevations. Preserve rotated footprints and courtyard holes. Geometry checks verify world bounds and storefront ownership; browser confirmation remains necessary for the reported visual offset.

## Runtime state

Shift states: `idle`, `active`. Order stages: `to-pickup`, `to-drop-off`, `delivered`, `expired`. An expired order records which stage failed so an uncollected customer address remains hidden.

Each order stores its ID, restaurant, address, stage, and remaining seconds. The shift stores orders, selection, arrival countdown and interval, issued/delivered/failed counts, and the saved waypoint. Public status is immutable. Refreshing ends the session.

## Acceptance criteria

- Each newly assigned order starts a 120-second pickup clock.
- Pickup gives that meal a fresh 120-second delivery clock without resetting others.
- Multiple meals can be carried; one action collects waiting meals at the same restaurant.
- Pickup and drop-off require an available player on foot and in range.
- An order cannot be delivered before pickup or at a different address.
- Expiring either stage fails only that order; the shift and arrivals continue.
- Arrival intervals shorten from 30 seconds toward 8 seconds.
- New orders preserve the selected route and have unique live destinations.
- Selecting a stop updates GPS and highlighting without changing timers.
- Pickup highlights use the owning storefront footprint and world elevations.
- Ending the shift stops arrivals and restores the previous waypoint.

## Remaining tuning

Browser playtest the pickup/delivery allowances, arrival pace, interaction radii, and awkward sign/address anchors. Confirm highlight alignment in the actual scene. Check City address data reuse terms before public release. Food physics, customer NPCs, persistent scores, and automatic route optimization remain outside scope.
