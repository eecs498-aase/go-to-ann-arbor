# Quests

Walk up to the bronze Block M in the Diag, press **F**, and follow the objective to the University of Michigan School of Kinesiology Building. When you reach the marked entrance on foot, the HUD shows **Quest Complete**. The walk teaches players how to get around Central Campus by reading the map and choosing their own route.

## Player flow

1. **Find the M.** Place a visible quest marker above the bronze Block M. Show the same marker on the bottom-left minimap when the M is in view and on the full map opened with **M**. Label the quest markers **Quests** in the full-map legend and name the starting pin **The Diag · Block M**. Inspecting the quest pin should preserve the player’s location, since the full map normally teleports on click.
2. **Start at the M.** On foot within 2 m of the center of the inlay, show **F · Start quest** (controller **X**). Use the existing interaction input and show only the action it will take. Give an in-progress activity or vehicle exit priority. Otherwise, the visible quest prompt takes priority over nearby vehicle entry.
3. **Find the entrance.** Show **Walk to the School of Kinesiology** on the HUD. Move the quest marker from the M to one reachable exterior entrance in the world and on both maps. Let players use campus paths and landmarks to choose their route, and keep the objective active during detours.
4. **Arrive on foot.** Complete the quest when the player walks across the edge of the marked entrance area at ground level. Award coins once and show **Quest Complete** with **School of Kinesiology** and the coins earned. Clear the objective and all quest markers. A visit before accepting, a drive-by, or a teleport into the marked area leaves the quest uncompleted. A player who teleports into the area can step out and walk back in. The M offers the quest once per play session. Only the first completion earns coins.

## Coins and store

Completing a quest deposits its coin reward into the player's balance. The store shows that balance and sells merch, bikes, and cars for coins. Show each item's price and ownership status. A successful purchase deducts the price and unlocks the item. A player with insufficient coins keeps their balance. Reward amounts and prices are open for playtesting.

## Choices to challenge

- **Why press F on the M?** The landmark makes the start easy to remember, but requiring players to stand exactly on the inlay makes a small target fiddly and clashes with the campus tradition around stepping on it. The nearby prompt makes the interaction discoverable and optional.
- **Why Kinesiology?** The marked entrance gives newcomers a clear target. Playtest with someone unfamiliar with campus and ask them to retrace the walk or point out a landmark they passed. If they only remember following the pin, make the campus paths easier to read on the map.
- **How much guidance teaches navigation?** A destination pin gives players a bearing and leaves the turns up to them. Check whether a newcomer can plan the walk using the two maps and recognize where they are along the way.
- **Does “Quest Complete” say enough?** The exact phrase gives a clear finish, but the building name tells the player what counted. Keep the finish grounded in reaching the entrance.

## Code hooks

- `Web/js/diag-m.js` provides the Block M anchor. In `Web/js/main.js`, use that anchor for the world marker and handle acceptance in `getInOrOut()`. Check arrival after the movement update, account for `teleportTo()`, and use `showNotice()` for completion.
- `Web/js/city-map.js` draws the quest pin on both maps and handles pin inspection before the teleport action. Add the **Quests** legend entry in `Web/index.html`.

## Quest state

Keep one in-memory status per player for the play session (`available`, `active`, or `complete`). While active, track whether the player was inside the entrance area on the last update. Initialize that flag from the landing position after a teleport so it cannot count as walking in. Derive the current marker and objective from the status. Keep the coin balance and purchased items per player across sessions so players can save up. Persist the first reward claim with the balance change to prevent duplicate rewards. The Block M anchor, entrance area, and reward amount are fixed quest data.
