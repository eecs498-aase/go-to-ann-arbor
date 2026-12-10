# Design: Side Quests and Inventory

EECS 498 AASE, Hackathon 3. This adds two features from the "Activity" and "Item" lists: **quests**, which are goals that send you across town, and an **inventory** for things you pick up, carry and use. The two are built together: quests hand out the items you collect, deliver and use.

## What the player sees

- **Quest givers.** A gold beacon stands at a few real places: the District Library, Kerrytown, the Michigan Union and the Argo Cascades. Within 25 m of one, the tracker reads *"New quest: Overdue Books: press J to accept"*.
- **Quest tracker** (top right, in the HUD's translucent dark style). It shows the active quest, its current objective, and the distance and direction to the next target, for example *"Return the books to the Library · 340 m NE"*.
- **Objective markers.** A blue beam marks the current target, and items you can collect float and spin in the city.
- **Journal (J).** Lists the quests on offer where you stand (with an Accept button), your active quests and their progress, and your completed quests.
- **Inventory (I).** Shows each item with its count and a short description. Usable items have a Use button, and U uses the selected one.
- **Notices.** The game's existing `showNotice` reports pickups, accepted quests and rewards.

## Quests (first version)

| Quest | Giver | Objectives | Reward |
|---|---|---|---|
| Overdue Books | District Library | Collect 3 books (at the Diag, Hill Auditorium and Nickels Arcade), then return them to the Library | Disposable Camera, 100 pts |
| Market Run | Kerrytown | Pick up a produce crate at the Farmers Market, then deliver it to the Michigan Union | 2 Coffee, 75 pts |
| Photo Tour | Michigan Union (needs the Camera) | *Use* the camera at Burton Tower, Hill Auditorium and the Big House | Block M Pennant, 150 pts |
| River Walk | Argo Cascades | Visit Argo Cascades, the Arb and Gallup Park | Coffee, 100 pts |

Items: **Library Book** and **Produce Crate** are quest items that are carried and delivered. **Disposable Camera** is usable and is not used up. **Coffee** is usable and consumed: drinking one gives a 30 s speed boost on foot. **Block M Pennant** is a keepsake.

## Architecture

The work follows the pattern of golf and fishing: each is its own module, built in `main.js` and handed `showNotice`.

- `Web/js/side-quests-core.js`: **pure logic**, with no three.js and no DOM. It holds the item and quest definitions plus a `QuestBook` class. The class keeps the state (`inventory`, `active`, `completed`, `taken` pickups, `points`) and has these methods: `offersAt(pos)`, `accept(id)`, `update(pos)` (pickups, visits, deliveries), `use(item, pos)`, and `toJSON()`/`fromJSON()`. Every method returns a list of events (`picked`, `delivered`, `completed`, …) for the UI to report.
- `Web/js/side-quests.js`: the **presentation** layer, a `SideQuests` class. It draws the beacons, beams and spinning pickups (a few unlit meshes, placed with `groundHeight`), builds the tracker, journal and inventory DOM, handles the J, I and U keys, and saves through Lamp's `save('sideQuests', …)` / `load`.
- `Web/js/main.js`: three small hooks. It constructs `SideQuests` next to golf and fishing, calls `sideQuests.update(dt, activeEnt.position, mode)` in `frame`, and `controllers.js` multiplies the walking speed by `walkBoost` (1 unless a coffee is active).
- `Web/css/style.css`: the `.sq-*` panel styles, matching the existing HUD.
- Places come from `TELEPORT_LOCATIONS` and `LANDMARKS` in `city-config.js`. The teleport spots were checked by hand to be reachable and in clear view, Each place sits 6 m ahead of its spot, so pickups and givers are on walkable ground, in view when you arrive, and not inside buildings.

## Rules that prevent duplicate items and rewards

- Each pickup has an id that goes into `taken` once collected. It is never drawn or collected again during that quest.
- A completed quest goes into `completed` and is never offered again. Its reward is granted in the same step that marks it completed, and the state is saved right away.
- A delivery removes exactly the required count, and only when you hold that many. If you hold fewer, the objective just waits.
- A visit or photo objective counts each place once (it is kept in a set).
- Quests are accepted one at a time per id, and up to 3 can be active at once.

## Scope / not doing

- No new 3D models or assets. Markers are simple shapes in code.
- No gamepad or touch bindings in the first version. The panels can be clicked or tapped, and the tracker has small Quests and Bag buttons.
- No dropping or trading items.

## Testing

- **Unit (Node):** `node --test tests/side-quests.test.mjs` exercises `QuestBook` directly: accept, collect, deliver (items removed), visit, photo via `use`, coffee consumption, reward granted exactly once, no re-offer after completion, a pickup cannot be taken twice, and the save/load round trip.
- **Manual (Chrome):** run `python3 -m http.server 8000 -d Web` and play each quest end to end, walking and driving. Then reload mid-quest to check that progress persists, and confirm that golf, fishing, getting in and out (F), the cameras (V) and the map (M) still work unchanged.
- **Review pass:** a separate review agent reads the diff looking for bugs and regressions.
