# Delivery Rush

Pick up an order downtown, drive it to the drop-off before time runs out, and score points for the time left.

## Rules

1. **Pick up:** stop your car at the pickup spot on Main Street (between William and Liberty) for 1 second.
2. **Drop-off:** one is chosen at random: Kerrytown, Michigan Union, Amtrak Station or Michigan Stadium. The map shows the GPS route to it.
3. **Timer:** 20 seconds, plus 1 second for every 10 m of the route, so far drop-offs get more time.
4. **Deliver:** get your car within 25 m of the drop-off. **Score = whole seconds left × 10.**
5. **Fail:** the order is lost if time runs out, or if you teleport or reset the game. Getting out of the car is allowed, but only the car can deliver.
6. **Best score:** the highest single delivery. It is saved in the browser and survives reloads and Reset game.
7. **Again:** after a delivery or a fail, drive back to Main Street for the next order.

## How it fits the game

| Need | What the game already has | What we do |
| --- | --- | --- |
| Route | Setting `mapSystem.waypoint = { x, z, name }` makes `Web/js/city-map.js` draw the street route on both maps. It clears itself within 25 m. | Set it at pickup. Set it again if the player clears or replaces it mid-delivery. Export `findRoute` to measure the route's length. |
| Messages | `showNotice(text, secs)` in `Web/js/main.js` shows a short line that fades. | Use it for "Order picked up", "Delivered" and "Time's up". The countdown needs its own small element that stays on screen. |
| Saving | `save(name, value)` and `load(name)` in `Web/lamp-game.js` (golf uses them for `golfBest`). | Save the best score as `deliveryBest`. |
| Mini-games | Golf is a class in its own file, updated every frame and quit by Reset game. | Same shape: a new `Web/js/delivery-rush.js`, with a few lines of wiring in `main.js`. |

## Build steps

Run the game with `python3 -m http.server 8000 --directory Web`, then open http://localhost:8000.

| Step | Build | How you test it |
| --- | --- | --- |
| 1. Pickup | New file; stopping at Main Street picks up an order. | Teleport to Main Street and stop. "Order picked up" appears once. |
| 2. Route | Random drop-off and GPS route; arriving says "Delivered". | Pick up, follow the maize line on the minimap, arrive. |
| 3. Timer | On-screen countdown; "Time's up" at zero. | Deliver once in time, then pick up and sit still until it runs out. |
| 4. Score | Points on delivery, best score saved and shown. | Deliver, note the score, reload. The best is still there. A slower run doesn't replace it. |
| 5. Edge cases | Teleport and reset cancel; a cleared route comes back. | Mid-delivery, try each one. Teleporting must not score. |

## Not in this version

Traffic penalties, chains of several orders, a 3D marker at the pickup or drop-off, and split-screen second player.
