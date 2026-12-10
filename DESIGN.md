# Design: Side Quests and Inventory

EECS 498 AASE, Hackathon 3. This adds two features from the "Activity" and "Item" lists: **quests**, which are goals that send you across town, and an **inventory** for things you pick up, carry and use. The two are built together: quests hand out the items you collect, deliver and use.

## What the player sees

- **Quest givers.** A gold beacon stands at a few real places: the District Library, Kerrytown, the Michigan Union and the Amtrak Station. Within 25 m of one, the tracker offers its quest (*"New quest: Overdue Books · J Accept"*).
- **Quest tracker** (top right, in the HUD's translucent dark style). It shows the active quest, its current objective, the distance and compass direction to the next target, and an arrow turned to the view, for example *"Return the books to the Library · 340 m NE"*.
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
| River Walk | Amtrak Station | Visit Argo Cascades, the Arb and Gallup Park | Coffee, 100 pts |

Items: **Library Book** and **Produce Crate** are quest items that are carried and delivered. **Disposable Camera** is usable and is not used up. **Coffee** is usable and consumed: drinking one on foot gives a 30 s speed boost, and a second cup adds 30 s more. **Block M Pennant** is a keepsake.

## Architecture

The work follows the pattern of golf and fishing: each is its own module, built in `main.js` and handed `showNotice`.

- `Web/js/side-quests-core.js`: **pure logic**, with no three.js and no DOM. It holds the item and quest definitions plus a `QuestBook` class. The class keeps the state (`inventory`, `active`, `completed`, `taken` pickups, `points`) and has these methods: `offersAt(pos)`, `accept(id)`, `update(pos, canPick)` (pickups, visits, and deliveries, which need you on the ground), `use(item, pos)`, and `toJSON()`/`fromJSON()`. Every method returns a list of events (`picked`, `delivered`, `completed`, …) for the UI to report.
- `Web/js/side-quests.js`: the **presentation** layer, a `SideQuests` class. It draws the beacons, beams and spinning pickups (a few unlit meshes, placed with `groundHeight`), builds the tracker, journal and inventory DOM, handles the J, I and U keys, and saves through Lamp's `save('sideQuests', …)` / `load`. Its `dispose()` takes all of that away again when Lamp reloads the code.
- `Web/js/main.js`: small hooks. It constructs `SideQuests` next to golf and fishing, calls `sideQuests.update(dt, now)` in `frame`, and calls `sideQuests.dispose()` in `dispose()`. `controllers.js` multiplies the walking speed by `walkBoost` (1 unless a coffee is active).
- `Web/css/style.css`: the `.sq-*` panel styles, matching the existing HUD.
- Places come from `TELEPORT_LOCATIONS` in `city-config.js`. Those spots were checked by hand to be reachable and in clear view. Each place sits 6 m ahead of its spot, so pickups and givers are on walkable ground, in view as you come up to them, and not inside buildings. Teleporting to a pickup's place collects it on arrival.

## Rules that prevent duplicate items and rewards

- Each pickup has an id that goes into `taken` once collected. It is never drawn or collected again during that quest.
- A completed quest goes into `completed` and is never offered again. Its reward is granted in the same step that marks it completed, and the state is saved right away.
- A delivery removes exactly the required count, and only when you hold that many. If you hold fewer, the objective just waits.
- A visit or photo objective counts each place once (a place already in the step's list of marks is skipped).
- Quests are accepted one at a time per id, and up to 3 can be active at once.
- A save is checked when it's read back: unknown quests, items and places are dropped, and a malformed save never stops the game from starting.

## Scope / not doing

- No new 3D models or assets. Markers are simple shapes in code.
- No gamepad bindings in the first version. On a touch screen the panels and the tracker's Quests, Bag and Accept buttons are tapped. In clean view the tracker is hidden with the rest of the HUD.
- Split screen: the tracker follows player one.
- No dropping or trading items.

## Testing

- **Unit (Node):** `node --test tests/side-quests.test.mjs` exercises `QuestBook` directly: accept, collect, deliver (items removed), visit, photo via `use`, coffee consumption, reward granted exactly once, no re-offer after completion, a pickup cannot be taken twice, the save/load round trip at every step of every quest, and malformed saves.
- **Manual (Chrome):** run `python3 -m http.server 8000 -d Web` and play each quest end to end, walking and driving. Then reload mid-quest to check that progress persists, and confirm that golf, fishing, getting in and out (F), the cameras (V) and the map (M) still work unchanged.
- **Review pass:** a separate review agent reads the diff looking for bugs and regressions.
