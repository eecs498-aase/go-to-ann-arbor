# Diag-to-Kinesiology tutorial

Walk up to the bronze Block M in the Diag, press **F**, and start the Diag quest from **Quests**. Follow the objective to the University of Michigan School of Kinesiology Building. When you reach the building approach on foot, the HUD shows **Quest Complete**. The walk teaches players how to get around Central Campus by reading the map and choosing their own route.

This document describes the existing player-one tutorial and its regression checks. The [campus quest and Store design](campus-quests-and-store.md) defines the release scope, catalog, rewards, and saved data.

## Player flow

1. **Find the M.** Place a visible quest marker above the bronze Block M. Show the same marker on the bottom-left minimap when the M is in view and on the full map opened with **M**. Label the quest markers **Quests** in the full-map legend and name the starting pin **The Diag · Block M**. Inspecting the quest pin should preserve the player’s location, since the full map normally teleports on click.
2. **Start at the M.** On foot within 10 m of the center of the inlay, show **F · View Quests** (controller **X**) in a high-contrast maize prompt. Use the existing interaction input and show only the action it will take. The journal stays available at the M and from the full map during other quests. Give an in-progress activity or vehicle exit priority. Otherwise, the visible quest prompt takes priority over nearby vehicle entry.
3. **Find the entrance.** Show **Walk to the School of Kinesiology** on the HUD. Show the tracked objective at the Diag-facing main entrance in the world and on both maps. The Block M stays marked in the world and on the full map, and remains on the minimap when in view. Let players use campus paths and landmarks to choose their route, and keep the objective active during detours.
4. **Arrive on foot.** Complete the quest when the player walks across the edge of the building approach at ground level. Award coins once and show **Quest Complete** with **School of Kinesiology** and the coins earned. Clear the tracked objective. The Block M marker stays available for the journal. A visit before accepting, a drive-by, or a teleport into the marked area leaves the quest uncompleted. A player who teleports into the area can step out and walk back in. The player can replay the tutorial without earning a second reward.

## Kinesiology entrance

The marker is at `(x: 808, z: 222.6)` on the exterior walkway (approximately `42.27765, -83.73858`). The estimated doorway center is `(x: 808, z: 221.3)`.

- U-M’s exterior map marks the main entrance on the south face of the southeast projection, facing the Diag. The corresponding edge in the [game’s building footprint](../../Web/js/building-geodata.bin.gz) runs from `(799, 221.5)` to `(817, 221.0)`. Its midpoint gives the doorway estimate. [U-M exterior map, page 1](https://www.kines.umich.edu/sites/default/files/2026-04/Kinesiology%20Building%20Exterior%20Map%20Revised_0.pdf#page=1)
- At `x = 808`, the walkway centerline is `z = 222.62`, about 1.4 m outside the wall. The marker stays here as a landmark. Completion accepts ground-level approaches within 9 m of the building bounds on any side. [Game walkway data](../../Web/js/city-geodata.js) · [Coordinate conversion](../../Assets/Tools/build-annarbor.py#L41)

## Choices to challenge

- **Why press F on the M?** The landmark makes the start easy to remember, but requiring players to stand exactly on the inlay makes a small target fiddly and clashes with the campus tradition around stepping on it. The nearby prompt makes the interaction discoverable and optional.
- **Is the walk long enough?** The entrance is about 84 m from the Block M in a straight line. That makes for a quick first quest, but the short walk may call for only one meaningful route choice. Playtest with a newcomer and ask them to retrace the walk or point out a landmark they used. If they can finish just by following the world marker, treat this quest as a short campus orientation and use a longer route for more navigation practice.
- **How much guidance teaches navigation?** A destination pin gives players a bearing and leaves the turns up to them. Check whether a newcomer can plan the walk using the two maps and recognize where they are along the way.
- **Does “Quest Complete” say enough?** The exact phrase gives a clear finish, but the building name tells the player what counted. Keep the finish grounded in reaching the entrance.

## Code hooks

- `Web/js/diag-m.js` provides the Block M anchor. `Web/js/main.js` uses that anchor for the world marker and opens the journal from `getInOrOut()`. `Web/js/quests.js` handles acceptance and checks the approach during movement. `main.js` displays the resulting completion notice.
- `Web/js/city-map.js` draws the quest pin on both maps and handles pin inspection before the teleport action. `Web/index.html` supplies the full-map **Quests** button and legend.

## Tutorial state

Use `diag-to-kinesiology` as the stable quest ID. Derive the marker and objective from its current stage. For the entrance check, sample the starting position before each on-foot movement update so a teleport or vehicle exit cannot count as walking in. The accepted or completed tutorial stage and its first-clear reward claim persist across reloads. Older saves with the reward claim open with the quest complete. The [shared save design](campus-quests-and-store.md#implementation-and-saves) governs progress, reward claims, and equipped items.

## Tutorial regression checks

1. **Place the world marker.** Start at the Diag and confirm the marker sits over the bronze Block M. Walk up to it from a campus path and check that it is easy to spot.
2. **Add the map pins.** Confirm the M appears on the bottom-left minimap in range and on the full map under **Quests**. Inspect the full-map pin and check that player one stays in place.
3. **Accept the quest.** Confirm **F · View Quests** appears on foot within 10 m and stands out from the other control hints. Try **F** and controller **X** with a vehicle nearby. The prompt should match the action, and a vehicle exit or active activity should still take priority. Confirm player two cannot start the quest.
4. **Show the destination.** Accept the quest and check that the HUD objective appears and all three markers move to the Diag-facing Kinesiology entrance. Reload and confirm the tracked destination persists. Walk there from the M and verify the marker sits on reachable pavement.
5. **Complete on arrival.** Walk into the marked area and confirm **Quest Complete** appears once and clears the tracked objective. Confirm the M marker is still available. Try visiting before acceptance, driving through, and teleporting into the area. After teleporting, step out and walk back in to verify that the walk counts.
6. **Award and save coins.** Finish with a fresh save and confirm the completion notice shows 100 coins earned and the HUD balance rises from 0 to 100. Reload, select Replay in Quests, and finish again to check that the HUD balance stays at 100.
7. **Buy the Maize Hoodie.** Open the Store with 0 coins and check the shortfall. After earning 100 coins, buy the 80-coin hoodie. Check that the HUD and Store both show 20 coins and the hoodie shows **Owned**. Reload and reopen the Store to verify that the hoodie stays owned and cannot be bought twice. Close the screen and confirm movement controls work again.
8. **Equip and reload.** Choose **Equip** on the owned Maize Hoodie. Close the Store and check that player one wears it and the coin balance stays at 20. Reload and verify that the hoodie is still visible and the card shows **Equipped** and offers **Unequip**.
