# Campus quests and Store

The goal is for players to learn how campus buildings, paths, streets, and river access points connect. A quest succeeds as a teaching tool if a player can name the destination and point to a path or landmark they used. The full scope covers player one, three quests, and 24 Store items. The existing [Diag-to-Kinesiology tutorial](quests.md) and Maize Hoodie are the first quest and purchase in the same progression. Players keep their existing coins, claims, ownership, and equipped hoodie.

## Release quests

| Quest | What the player does | What it teaches | First reward |
| --- | --- | --- | ---: |
| Diag to Kinesiology | Start in Quests, then walk into the building approach. The Diag-facing entrance is the navigation landmark. | Find the Diag and recognize a building by its entrance. | 100 coins |
| [Books for Class](books-for-class.md) | At North Quad, pick up one clearly marked stack of course books from the pavement. Walk to the Diag-side approach to Mason Hall and hand them in at an exterior drop-off labeled **Mason Hall · Room 1437**. | Connect State Street to the Diag and learn which building contains the classroom. | 125 coins |
| Bike to the Arb | Ride into a 35 m approach zone near Geddes Avenue or Washington Heights, or ride at least 6 m within one. Dismount and use **F** within 9 m of the world photo on the path nearest that approach. | Find campus’s east edge, choose a way to the Arb, and switch from riding to walking at the entrance. | 175 coins |

North Quad is a residence hall at 105 South State Street. U-M lists Mason Hall 1437 as a classroom. The book drop-off is a fictional quest marker outside Mason Hall. [Michigan Housing](https://housing.umich.edu/residence-hall/north-quadrangle/) · [U-M classroom list](https://lsa.umich.edu/technology-services/services/classroom-support-training/lecture-capture.html)

U-M identifies Geddes and Washington Heights as Arb entrances and designates the trails for walking. The quest puts both cycling targets by the entrance approaches and asks players to dismount for the photo. [U-M Arb trail guide](https://mbgna.umich.edu/trails-arb)

### Ship order

The build order was **Books for Class**, then **Bike to the Arb**, then the expanded **Store**. Earlier quests and first-clear rewards carry forward. **Ride to Argo** is deferred and contributes no coins to this release.

### Quest flow and navigation

- On foot within 10 m of the Block M, press **F · View Quests**. The full map opened with **M** also has a **Quests** button. The journal starts or tracks any of the three quests and offers **Replay** for completed quests. One quest supplies the HUD objective and the active markers in the world and both maps. The Block M stays marked in the world, on the full map, and on the minimap whenever it is in view. Inspecting a quest pin keeps the player in place.
- Books requires an on-foot approach to the stand before **F · Pick up books** appears. The HUD then confirms **Books collected**, and entering the Mason Hall approach on foot completes the delivery. Kinesiology similarly requires walking into its approach. Driving or teleporting into either handoff area leaves the stage pending.
- The Arb shows both entrance areas on the full map and minimap. On bike arrival, the photo replaces the active world diamond on the path tied to that entrance. Dismount and press **F · Pick up photo** within 9 m at ground level. The pickup works while standing still. Teleporting, stopping, or crossing while airborne earns no arrival credit. If you land inside the circle, ride at least 6 m on the ground. The starting bike qualifies.
- Switching quests preserves progress. Replay resets the chosen quest and preserves its first-clear claim. All three quests resume their saved stages across reloads. Older profiles with a Kinesiology reward claim show that quest as complete.

### What to challenge

- **Walking past a pin can become busywork.** The short Diag walk is enough to teach the controls. Give the Arb and river routes distinct decisions, such as finding the correct gate or choosing a street versus a trail approach. Ask first-time players to find their way back or point to a landmark they used. Change routes that only teach players to follow diamonds.
- **An actual classroom delivery is a bigger build.** Walkable interiors would require floor-plan verification, door and collision work, indoor navigation, and an accessible route. Start at a believable exterior handoff tied to a real classroom. Revisit the interior if players want practice finding rooms, since the exterior version teaches building-level navigation.
- **Car and bike objectives work best as separate approaches.** A shared waterfront finish is feasible. The routes need distinct checkpoints and safe stopping points. The Arb trails should be a walking leg. Keep Argo as an optional campus-to-city quest so the game still emphasizes campus.
- **A lost-books simulation adds little to the learning goal.** Use one stack and automatic carrying. Loose physics objects, several books, timed deliveries, NPC schedules, and losing items in transit add failure cases. Test whether pickup and delivery are enough variety before adding any of those mechanics.

## Release Store and economy

Open **Store** from the toolbar. Each of the six categories has four items: **Hoodies**, **Shirts**, **Shoes**, **Pants**, **Bikes**, and **Cars**. Each card shows a still render of the in-game model, product type, price, and any ownership or equipment status. Prices range from 35 coins for a basic shirt to 320 for the hatchback. The [catalog](../../Web/js/store.js) defines the individual prices. Clothing uses the existing player model with distinct colors and a hood on the hoodie options. Bike options include a cargo rack and electric assist. Car options include separate sedan, wagon, roadster, and compact bodies.

Buy each item once. Owned items can be equipped, switched, or unequipped from the Store at any time. One top, one pair of pants, one pair of shoes, one personal bike, and one personal car can be equipped at once. Unequipping keeps ownership and restores the default gear in that slot. The Store shows the currently equipped bike and car even while the player is walking. **Ride now** takes the equipped bike out at Gallup Park and **Drive now** takes the equipped car out downtown.

### Release budgets

Players start with **0 coins** and can buy each item once. Before shipping a Store item, verify that a fresh profile can afford it at its listed price using only first-clear rewards from playable quests in that release. Count future quests once they ship. If a price exceeds the release budget, lower it or keep the item out of the Store. List first-clear rewards in **Quests** so players can plan purchases.

| Latest quest shipped | Total earnable coins | Coins after the 80-coin hoodie | 320-coin hatchback |
| --- | ---: | ---: | --- |
| Diag to Kinesiology | 100 | 20 | Hold |
| Books for Class | 225 | 145 | Hold |
| Bike to the Arb | 400 | 320 | Eligible |

The catalog checks all car prices against the first-clear total after reserving 80 coins for the hoodie. The 320-coin hatchback is available with Arb included. Buying the Campus Bike and hoodie leaves **180 coins** after all three quests. Players who want the hatchback in this release need to save for it. Buying one item leaves fewer coins for the other categories. Players choose which items to own within the 400-coin total.

Price tiers reflect product type and vehicle features. Keep the base vehicles usable throughout so buying a ride is optional.

## Cuts and why

| Cut from this release | Why |
| --- | --- |
| Separate tutorial-only catalog, the 100-coin hatchback and bike, and the old e-bike and sports car prices | One catalog keeps prices and earning expectations consistent. The existing hoodie stays at 80 coins. |
| Indoor dorm and classroom routes | The exterior North Quad pickup and Mason Hall handoff teach building-level navigation. Accurate interiors require floor plans, walkable doors, collision, and indoor wayfinding. |
| Loose book physics, loss in transit, NPC schedules, and timers | One tracked stack teaches pickup and delivery with fewer ways to lose progress. |
| Ride to Argo | The release focuses on the campus book route and the Arb. Argo’s reward stays out of price calculations. |
| Vehicle travel inside the Arb | The walking leg teaches the gate and paths and follows the Arb’s visitor guidance. [U-M Arb trail guide](https://mbgna.umich.edu/trails-arb) |
| Repeatable coin earnings, refunds, and a complete catalog collection in one save | The initial economy uses three predictable rewards and meaningful purchase choices. Revisit this if playtests show players routinely regret their first purchases. |
| Live 3D Store previews and new branded product assets | Still renders of the purchasable models show what players get with less rendering and asset work. |
| Split-screen quests and Store progression | The HUD, map tracking, and existing save belong to player one. A shared or second wallet would require a separate design. |

## Implementation and saves

| File | Responsibility |
| --- | --- |
| `Web/js/quests.js` | Stable quest IDs, stage rules, movement and interaction checks, anchors, and rewards. Arb retains its original `walk-into-the-arb` ID so earlier claims carry over. |
| `Web/js/main.js` | Hooks quest checks into input and movement, updates the HUD and world markers, renders the Store, and saves progress and purchases. |
| `Web/js/city-map.js`, `Web/js/quest-photo.js` | Draw map pins and Arb areas, handle pin inspection, and switch the Arb world marker from a diamond to the photo. |
| `Web/js/store.js`, `Web/data/store/` | Product prices, eligibility, purchase and equip rules, and product pictures. |
| `Web/js/controllers.js`, `Web/js/pedestrians.js` | Apply clothing to player rigs and update personal bike and car models. |

The `playerEconomy` record uses `load()` and `save()` from `Web/lamp-game.js`. It stores `coins`, `claimedQuestIds`, `ownedItemIds`, and `questProgress` with the tracked ID, Kinesiology stage, Books stage, Arb stage, and Arb approach. The equipped slots are `selectedMerchId` (legacy field shared by shirts and hoodies), `selectedShoesId`, `selectedPantsId`, `selectedBikeId`, and `selectedCarId`. An unequipped slot is null. A failed save preserves the last confirmed wallet and progress.

Bike choices apply immediately and are restored on load. Personal car changes apply once the car is stationary. Applying an equipped Store car clears any parked copies previously left by the player. That removal persists in the parked-car save. When the player has a borrowed vehicle, **Drive now** leaves it behind and brings out the equipped personal car. Vehicle positions and the active travel mode use the game’s existing player save.

## In-game regression checks

1. **Journal and map.** Open Quests at the Block M and from the full map. Switch quests, inspect the pins, and confirm pin inspection keeps the player in place. Complete Kinesiology on foot within 9 m of the building bounds and replay it without a second reward.
2. **Books.** Find the stand, pick up the stack, reload, and complete the delivery from the Diag-side approach. Try visiting the handoff first, driving there, and teleporting there to verify none completes delivery.
3. **Arb.** Ride into the 35 m circle at Geddes `(1948.2, 428.5)` or Washington Heights `(1775.9, -104.5)`. If already inside, ride at least 6 m within the circle. Check that the world photo appears at the corresponding path, `(1952.6, 372.5)` or `(1806.8, -120)`. Dismount and press **F** within 9 m. Reload at the photo stage, then complete and replay to check the one-time 175-coin award.
4. **Apparel.** Inspect all six categories and their four pictured products each. Buy a top, pants, and shoes. Equip them together, switch the top, and reload. Unequip an item and confirm its ownership and the balance persist.
5. **Rides.** Equip a bike while cycling and verify its appearance updates immediately. From walking, use **Ride now** at the Store and check the Gallup Park start. Equip a car and use **Drive now** to start downtown. Reload after equipping and again after unequipping each ride. Verify the correct ride appears and the purchase remains owned.
