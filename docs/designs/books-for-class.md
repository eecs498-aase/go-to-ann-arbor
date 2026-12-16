# Books for Class

Books is the first new quest in the [campus quest and Store release order](campus-quests-and-store.md#ship-order). Player one collects a stack of course books outside North Quad and hands it in outside Mason Hall for **Room 1437**. The route teaches players how to get from the State Street side of campus to the Diag and recognize Mason Hall from campus paths. First completion pays **125 coins** through the shared economy, bringing the combined Diag and Books rewards to **225 coins**.

## Pickup and handoff

Coordinates below are the implemented anchors in game meters. Pick up the books within **4 m** of the stand. Delivery completes when a grounded player walks within **12 m** of the Diag-side path segment along Mason Hall. The approach spans `x = 769–776` and `z = 264–362` before the radius is applied.

| Stage | In-game anchor | What the player sees |
| --- | --- | --- |
| Pickup | **North Quad · State Street courtyard approach**, `(x: 646.8, z: -143.9)`. This is where the short path from State Street meets the courtyard approach in the game’s path data. | A large maize-topped stack on a waist-high stand and **F · Pick up books**. |
| Handoff | **Mason Hall · Diag-side approach**, `(x: 770, z: 330.8)`. This is on the mapped spur from the Diag path toward the building, several meters east of the footprint. | A marked exterior drop-off labeled **Mason Hall · Room 1437** and a walking objective. Entering the approach on foot hands over the books. |

The anchors come from the game’s paths and building footprints. The stack and handoff are fictional quest props. U-M’s campus tour identifies the Diag-facing Mason Hall entrance and the classroom list confirms Room 1437. The points above are outdoor approaches, with no claim about which doors lead to that classroom. [Game path data](../../Web/js/city-geodata.js) · [Game footprint data](../../Web/js/building-geodata.bin.gz) · [Michigan Housing](https://housing.umich.edu/residence-hall/north-quadrangle/) · [U-M Mason Hall tour](https://tour.umich.edu/text-based/locations/mason-hall/) · [U-M classroom list](https://lsa.umich.edu/technology-services/services/classroom-support-training/lecture-capture.html)

The points are about **490 m apart in a straight line**. Suggest South State Street and the Diag as bearings and let players choose where to cross into campus. Check the actual walking distance and crossings during the anchor playtest.

## Quest states

| State | Objective and interaction | Transition |
| --- | --- | --- |
| Available | The **Quests** list shows Books and its first-clear reward. The full map shows the pickup location. | Track Books to start. |
| Awaiting pickup | **Find the book stand at North Quad**. The stack and active pins point to the pickup. | Approach on foot and press **F** or controller **X**. On save success, hide the stack and move the objective to Mason Hall. |
| Carrying books | **Books collected · Walk to Mason Hall from the Diag**. The HUD confirms the player has the books. Nothing needs to be held in the character’s hands. | Walk into the Diag-side approach. On save success, show **Quest Complete**, clear the objective, and credit the first reward if unclaimed. |
| Complete | The **Quests** list shows completion and offers **Replay**. | Replay returns to Awaiting pickup and preserves the reward claim. |

The tracked quest supplies the objective on the HUD, in the world, and on both maps. Open the journal at the Block M with **F · View Quests** or from **Quests** on the full map. Switching quests preserves the Books stage. On return, the marker shows the next unfinished action. Inspecting a pin keeps the player in place.

A player becomes eligible to pick up the books by entering the radius on foot while grounded. They can stop moving inside it to press the button. Leaving the radius, entering a vehicle, teleporting, reloading, or changing the tracked quest clears that eligibility. A player who starts the stage inside the radius can step out and back in. There is no required transport mode between the two outdoor stops.

## Saved data

- Use the shared player-one record with quest ID `books-for-class`. Save the tracked quest ID and the Books stage. A profile with no Books entry starts Available. Preserve any Diag claim, coin balance, purchases, and outfit selection.
- Derive book possession from Carrying books. Save the stage before removing the stack or showing the handoff. Keep anchor coordinates, prompts, and the reward in the quest definition. Grounded approach eligibility belongs to the current play session.
- Save completion, the reward claim, and the coin credit in one write. A failed pickup save leaves the stack available. A failed handoff save leaves the books with the player. They can retry with **F · Hand in books** while still in range. A replay can complete again while the prior claim prevents a second credit.

## In-game regression checks

1. **Verify both anchors.** Walk from State Street to the book stand, then from the Diag to the handoff. Check that each sits on reachable pavement and that its marker can be seen on approach. Walk the full route to verify crossings and find a recognizable landmark to use in the hint.
2. **Track Books.** Track Books from **Quests** and inspect its full-map pin. Verify the pickup objective and map markers and confirm inspecting the pin keeps the player in place. Switch to the Diag quest and back.
3. **Collect the stack.** Confirm the pickup prompt appears on foot after entering range. Try driving in and teleporting directly into range. Neither should grant the books. Walk out and back in, then collect them and check that the stack disappears and the marker moves to Mason Hall. Reload and confirm the delivery stage resumes.
4. **Hand in the books.** Visit Mason Hall before collecting the stack and verify the handoff cannot advance. After pickup, try arriving by vehicle or teleport, then step out and walk back in. Confirm walking into the approach hands in the books and displays completion once.
5. **Verify rewards and recovery.** On a profile with the Diag reward and 100 unspent coins, finish Books and check for **225 coins**. Reload and replay Books to confirm no second credit. Use a test profile with saves blocked once to verify pickup and handoff stay retryable and the balance changes only after a successful save.
6. **Check what the player learned.** Ask someone new to campus to identify North Quad, Mason Hall, and one street or landmark they used. If they can only recall the marker, improve the route hint before adding more quest mechanics.

## Scope challenged

- **Delivering to a room number should teach the building first.** An exterior handoff gets the player to Mason Hall and leaves classroom-level navigation for a future interior project. A room number is a believable destination label, but this version cannot teach where Room 1437 is inside.
- **One stack and an automatic handoff are enough to test the delivery loop.** A carry animation, multiple loose books, a student NPC, and a deadline add assets or failure states. Defer them until a playtest shows that pickup and handoff need more variety.
- **A strict all-walking rule would add policing to a navigation quest.** Require walking at each interaction and let players decide how to travel between them. If most newcomers use teleports and learn little about the route, test a landmark prompt or walking waypoint before adding a route-wide restriction.
