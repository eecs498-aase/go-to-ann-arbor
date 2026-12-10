# Food Delivery Game Design

**Status:** Draft

## Goal

Add a short arcade delivery activity to Go To Ann Arbor. Players travel through the existing 3D city, pick up one meal at a restaurant, and carry it to a randomly selected street address. Each round gives the player the same amount of time and asks for more deliveries than the last round.

The feature reuses the city’s existing business and address data. It does not need a new map, live service, restaurant interiors, or customer characters.

## Core loop

1. Start a delivery shift from the HUD. The first round requires two orders and starts a three-minute timer.
2. The order card names a nearby restaurant and shows the distance. The game’s GPS route points to it.
3. Get out and walk within range of the restaurant. Press the game’s contextual action to pick up the food.
4. The order card reveals a random street address. The GPS route switches to that address.
5. Walk within range of the address and press the contextual action to drop off the food.
6. The food is removed, the delivery count increases, and a new order begins at a restaurant near the last address.
7. Deliver every order before the timer reaches zero to clear the round. The next round has one more order and a fresh three-minute timer. A timeout ends the shift and shows the round’s progress.

An order is always completed in sequence: restaurant pickup, then address drop-off. The player carries only one meal at a time. Travel by foot, car, or bike is allowed; pickup and drop-off require the player to be on foot. The player can end the shift from the HUD at any time.

## Round and scoring rules

| Round | Orders required | Time limit |
| --- | ---: | ---: |
| 1 | 2 | 3 minutes |
| 2 | 3 | 3 minutes |
| 3 | 4 | 3 minutes |
| Later rounds | Previous round + 1 | 3 minutes |

These are starting values for tuning. The time limit applies to the whole round, including travel and interaction. It continues while the full map is open. The timer uses the game’s active frame time, so time does not elapse while the game is suspended. Time does not carry from one round to the next.

Each completed order is worth one delivery. The round summary shows deliveries completed, deliveries required, and total shift deliveries. A round clear pauses play and offers **Next round**; a timeout offers **Retry round** or **End shift**. Retrying starts a fresh set of destinations at the same round number. There is no money system or online leaderboard in the first version.

## Restaurant and address selection

### Restaurants

Use named `restaurant` and `fast_food` businesses already represented by `GEO.signs` and `Web/data/shop-types.json`. Select a restaurant near the player for the first pickup. For later orders, select one near the previous delivery address, avoiding the same restaurant when other choices are nearby. Keep the first version to visible, named businesses in the detailed part of the city.

The game’s sign coordinates are a practical pickup anchor, though a sign may sit on a wall rather than at a door. Use a generous interaction radius and adjust a small number of bad anchors by hand if needed. The player never enters the restaurant.

### Delivery addresses

Choose a unique address from `Web/data/address-search.json.gz`. It contains a house number, street name, and world position for each address. Pick randomly from addresses roughly 250–900 metres from the pickup restaurant, measured in a straight line. Keep the addresses in the playable city. If a distance band yields no candidates, widen it before falling back to the nearest valid address.

The customer address is generated with the order but remains hidden until pickup. Show it as a full street address after pickup. Address points are already used by the game; the City of Ann Arbor catalog lists their reuse license as unspecified, so check the terms before distributing another copy of that data. The feature uses no owner names or other resident information.

## Interaction and feedback

Use the existing contextual get-in/get-out control rather than adding a new key: **F** on keyboard, the current get-in/out controller button, and the matching touch button. While the player is on foot and within range of an active pickup or drop-off, the control hint changes to **Pick up food** or **Drop off food**. During an active shift, that delivery action takes priority over entering a nearby vehicle when the prompt is shown.

The delivery card stays visible during a shift and shows:

- Round number, completed orders, and required orders.
- Remaining time.
- Current stop: restaurant name before pickup, street address after pickup.
- Distance to the active stop and whether food is being carried.
- A brief pickup, delivery, round-clear, or timeout message.

Use the existing map waypoint and GPS route for the active stop; restore the player’s previous waypoint when the shift ends. The card and address remain visible if the player clears the route. A small food-bag icon is enough to show carried state; a hand-held food prop can be added later if it fits easily.

## Runtime data and states

The activity has four shift states: **idle**, **active**, **round clear**, and **timeout**. While active, the current order has two states: **to pickup** and **to drop-off**. After drop-off, either the next order starts or the round clears.

The order record needs only the selected restaurant name and world position, address text and world position, and current stage. The shift record needs the round number, orders required, orders delivered, remaining time, and the player’s previous map waypoint. State is session-only; refreshing the page ends the shift.

Pickup and drop-off checks use horizontal distance in the game’s world coordinates. Initial interaction radii are 15 metres for restaurants and 12 metres for addresses. Accept an action only while the player is on foot and able to interact. A stop does not complete from driving past it.

## First version boundaries

Include one active order at a time, random address selection, a fixed timer per round, increasing order counts, the HUD card, contextual interaction, and the existing GPS route.

Leave out multi-order carrying, route optimization, restaurant interiors, customer NPCs, food physics, cash/tips, persistent scores, online services, and a new navigation system. The food bag is a HUD indicator for the first version.

## Acceptance criteria

- An order cannot be delivered before pickup at its assigned restaurant.
- The address is hidden until pickup and delivery counts only at the assigned address.
- The player must be on foot and in range to pick up or drop off.
- A completed delivery clears the carried-food state and starts the next order.
- Round one starts with two orders; every cleared round adds one order and resets the same timer.
- Timeout prevents further pickups or deliveries and reports round progress.
- Random destinations are unique within a round, remain in the playable city, and stay within the configured distance band when possible.
- Ending the shift restores the player’s previous map waypoint.

## Open decisions

- Confirm whether the initial three-minute limit is playable at the current car and walking speeds.
- Choose the final interaction radii after checking the shop-sign and address anchors.
- Check the City’s address data reuse terms before preparing a public release.
