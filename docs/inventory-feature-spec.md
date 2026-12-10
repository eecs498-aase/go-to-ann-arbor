# Inventory Feature Spec

## Summary

Add a small, persistent inventory to Go To Ann Arbor. Players can pick up portable objects while on foot, carry them in an eight-slot inventory, select one to visibly hold, and put it back into the inventory or drop it into the world.

The feature should support relaxed city exploration. It does not add an economy, survival needs, combat, or mandatory objectives.

## Goals

- Let the player pick up and keep portable items found around Ann Arbor.
- Make carrying tangible: the selected item appears in the player's hand while walking.
- Let the player inspect, select, stow, and drop items.
- Preserve the inventory across reloads and mode changes.
- Work with keyboard, gamepad, and touch controls, including the existing split-screen mode.
- Keep the feature optional; the player can continue exploring without collecting anything.

## Player flow

1. While on foot, approach a supported item. Show a short contextual prompt with its name and the pickup action.
2. Use the existing context-sensitive interact action to pick it up. The item enters the inventory and disappears from the world.
3. Open the inventory to see item slots, names, and short descriptions. Select an item to hold it visibly.
4. Stow the held item to keep it in the inventory without showing it in the player's hand.
5. Drop an item to place it on the ground nearby. It becomes a world item that can be picked up again.

## Inventory rules

- Capacity: eight slots per player.
- Each item occupies one slot in the first version. Stacks, weight, durability, and item condition are out of scope.
- The held item remains in its inventory slot; holding it does not create extra capacity.
- Picking up an item when the inventory is full leaves it in the world and shows a brief “Inventory full” message.
- Players can hold one item at a time. Changing the selected item stows the old one and holds the new one.
- Items in the first version have no use action. They can be inspected, held, stowed, or dropped.
- Picking up, holding, or dropping items is available on foot. Entering a vehicle stows the held item. The inventory remains available after leaving the vehicle.
- Items cannot be picked up while playing golf, riding a bus, or otherwise in a locked activity state. The prompt should return when the player is free to interact.

## World items

- An object is storable only when its type is explicitly registered in the inventory item catalog as portable and inventory-eligible. Being visible, having a 3D model, or being interactive in another system does not make an object collectible.
- Each registered item type defines its stable type ID, display name, short description, world model, inventory icon, and held model. A placed pickup separately defines its stable instance ID, type ID, world position, and initial availability.
- Only intentionally authored, portable objects are collectible. Do not make every street prop or building detail interactive. New collectible placements must be added to the pickup data; they are not inferred from map or city geometry.
- Vehicles, buses, golf balls, airport equipment, and other objects already controlled by their own gameplay systems are not inventory items by default. They can only be added through an explicit inventory definition and an integration that safely transfers ownership to and from inventory.
- The feature includes item content as well as inventory code: at least three authored item types and nine authored pickup placements must ship with the first version. This lets each player fill eight slots and attempt to collect a ninth item to test the full-inventory case. The placements may reuse the three types. Use lightweight code-built meshes or adapt suitable existing assets; each item also needs an icon and a hand-held representation. Do not require external asset downloads for the MVP.
- A drop starts just in front of the player. Search nearby for the closest valid placement, no farther than 1.5 m from that point.
- A valid placement is on dry, stable, walkable ground at the player's current level, such as a sidewalk, path, plaza, or park ground. Do not place items in water, vehicle travel lanes, steep ground, inside buildings, on unsupported surfaces, or within a solid obstacle or another entity.
- Set the dropped model on the supporting surface so it does not float or sink. Dropped items do not block traffic or pedestrians.
- If no valid placement is found within 1.5 m, keep the item in the inventory and show a brief message that there is no safe place to drop it.
- Inventory-full pickups remain at their original position.

### Pickup copies and ownership

- Each authored pickup can be collected once by each local player. It represents a separate logical copy for player 1 and player 2, even though both copies use the same world location and appearance.
- Collecting a pickup removes it only from that player's view and transfers that player's copy into their inventory. The other player still sees the pickup and can collect their own copy. A player cannot collect the same authored pickup twice.
- In split-screen, show each player's copy state in that player's viewport: a pickup collected by player 1 remains visible in player 2's half until player 2 collects it. When playing in one view, show that player's uncollected pickups.
- Evaluate pickup visibility for the player seat whose camera is currently being rendered. Do not globally hide a shared pickup mesh when one player collects it, since that would also hide the other player's copy in their render pass.
- Holding or stowing an item changes only how that player's copy is carried; it remains in that player's inventory.
- Dropping an inventory copy creates one shared world item visible to both players. Either player can pick up that dropped instance; if they both try at once, the first successful interaction owns it. Dropped instances are not duplicated on pickup.
- Every item instance exists in exactly one place: as an uncollected per-player pickup copy, in one player's inventory (held or stowed), or as one shared dropped world item. Saving and restoring must preserve these states without accidentally duplicating or losing item instances.

### Item state model

- **Item type:** stable `typeId` plus the display name, description, world model, inventory icon, and held model shared by all copies of that type.
- **Pickup source:** stable `pickupId` plus `typeId` and world position. Each pickup source starts with one item instance per player seat.
- **Item instance:** stable ID derived from its pickup source and player seat (for example, `campus-flyer-01:p1`). Its location is exactly one of: that seat's uncollected pickup, a player's inventory, or the shared dropped world. The instance ID stays the same as the item moves.
- **Player inventory:** an ordered list of that seat's item instance IDs, with at most one held item ID. A held item remains in the list.
- **Dropped item:** the same item instance at a world position, available to either player. Picking it up moves that instance into the successful player's inventory.
- Persist the instance locations and per-seat inventories as one versioned inventory state so a save cannot mark the same instance as both a pickup and an inventory item. Reset returns every instance to its initial per-seat pickup location.

### Current project content

The current game has no general-purpose collectible items or inventory. It has specific interactions such as taking vehicles and driving airport equipment, but those are not portable inventory pickups. The inventory feature therefore needs both an item catalog and a small, newly authored set of world pickup placements.

### Proposed starter items

Use three small, non-consumable keepsakes to exercise different shapes and locations without adding new gameplay systems:

- A folded campus event flyer near Central Campus.
- A piece of market produce near the Farmers Market.
- A folded trail brochure near Gallup Park or the Border to Border Trail.

These are initial content proposals. Confirm their final names, exact placement, and appearance while implementing them. Each is inspectable and can be held, stowed, or dropped; none grants an advantage or claims to represent an actual event or business.

## Interface and controls

- Add an Inventory button to the HUD and a compact-bar button on touch screens.
- Add an Inventory panel with an eight-slot grid, item name and description, selected-item indicator, and actions for Hold/Stow, Drop, and Close.
- Use the game's existing input/action mapping for interaction. Do not assign a new hard-coded key that conflicts with current controls. Provide a keyboard shortcut and gamepad binding through the same control system as other HUD actions.
- On touch, tapping an item selects it; clearly labeled buttons perform item actions.
- Opening the inventory suspends movement and actions for the player who opened it, and protects their active entity from being moved or knocked down by collisions while the panel is open. The city simulation continues, and in split-screen the other player remains in control. Closing the inventory resumes that player's controls without replaying held input.
- In split-screen, each player opens and changes their own inventory. Keep the panel within that player's half of the view and prevent one player's actions from changing the other's inventory. The other player's view and controls remain usable while the panel is open.
- Show short, non-blocking status messages for pickup, inventory full, and item dropped. Do not rely on color alone to communicate selection or capacity.
- The panel must support keyboard focus, visible focus styling, and screen-reader labels for slots and actions.

## Save, restore, and reset

- Persist each local player's inventory across a full app/browser restart, along with per-player collected-pickup state, each item's owner, held/stowed state, and shared dropped world-item state. Player 2's inventory and pickup progress must persist even though the current durable player save primarily stores player 1's state.
- Identify owners by the stable local player seat (player 1 or player 2), not by a temporary gamepad connection. Player 2's inventory remains saved when that controller disconnects or the game closes.
- Restore the inventory and dropped items after restart or reload. A held item should return visibly in the player's hand; a stowed item should remain hidden. Ownership transitions must not create duplicate copies when saving during or after a pickup/drop.
- Keep inventory separate for each local player in split-screen while keeping dropped items in the shared world.
- The existing **Reset game** action should restore the inventory and collectible world items to their initial state. Update the confirmation text so players know reset removes collected items.
- Handle missing or outdated save data by starting with an empty inventory and the default world-item state. Invalid item IDs should be skipped safely.

## MVP scope

- Inventory panel and eight slots.
- A small, curated set of at least three authored item types, with world models, inventory icons, held representations, and pickup placements.
- Pick up, inspect, hold, stow, and drop, with no item-use action.
- Save and restore both players' inventories and the shared dropped-item state across full restarts.
- Keyboard, gamepad, touch, and split-screen support.
- No item trading, crafting, shops, missions, item weight, stacking, or container storage in this version.

## Implementation plan

Work in this order so the pickup content and inventory rules are exercised together:

1. **Finalize starter content.** Confirm the three proposed item concepts, names, descriptions, appearance, and at least nine safe pickup locations. Check that each location is reachable on foot and does not obstruct traffic or an existing activity. Spread placements out so collecting them is part of exploring the city.
2. **Define item and pickup data.** Add a small catalog with stable type IDs and the required display, model, icon, and held-model fields. Give each of at least nine authored pickups a stable source ID and world position. Create one stable item instance per player seat for each source. Unregistered city props remain non-collectible.
3. **Build the item representations.** Create lightweight world and held meshes and matching inventory icons. Set hand offsets/scales per type. Keep the item meshes inexpensive and consistent with the city’s existing art style.
4. **Implement inventory state and interactions.** Add the versioned item-instance state model, per-player eight-slot state, pickup claims and view-specific visibility, proximity prompts, pickup/full-inventory behavior, selecting/holding/stowing, dropping with safe-ground placement, and cleanup when entering or leaving activities and vehicles.
5. **Add the inventory interface and input.** Build the panel and slot selection; connect it to keyboard, gamepad, touch, and each split-screen player's controls. Opening it blocks and protects only that player's active entity while the simulation and other player continue. Ensure closing the panel releases its input focus cleanly.
6. **Persist and reset state.** Save both player-seat inventories and held selections, each seat's pickup claims, and shared dropped-item state across full app/browser restarts. Restore them without duplication, tolerate old or invalid data, and make Reset Game restore both seats' initial pickup availability with a clear confirmation.
7. **Verify the complete player flow.** Manually check each player collecting the same authored pickup once, per-player pickup visibility in split-screen, collecting eight items and having a ninth refused, hold/stow/drop/re-pick-up, safe placement, restart persistence for both player seats, mode changes, vehicle entry/exit, reset, touch, gamepad, and split-screen behavior while one inventory is open and protected. Fix issues before adding more item types.

The first implementation should not add more item types until the three starter items work through the full pickup, inventory, held-model, save, and drop flows.

## Acceptance criteria

- A player can pick up an authored item on foot and see it appear in an inventory slot.
- At least nine pickup placements let one player fill all eight slots and test that a ninth pickup remains available in the world.
- Each player can collect their own copy of the same authored pickup; collecting it does not remove the other player's copy.
- A player cannot collect the same authored pickup more than once, and a dropped copy cannot be duplicated by two players collecting it at once.
- Each starter item has a distinct world appearance, inventory icon, and visible held representation.
- A full inventory does not delete or move a world item.
- A selected item is visible in the player's hand; stowing it removes it from the hand without removing its inventory entry.
- Dropping an item creates a safely placed, reusable world pickup.
- Inventory and dropped items survive reload; switching travel modes does not lose items.
- Each split-screen player can manage their own inventory independently.
- Inventory ownership and dropped items survive a full restart for both player seats.
- Opening one player's inventory stops and protects only that player's active entity; the world and the other split-screen player continue.
- Reset Game clearly warns that it restores the initial inventory and pickup locations.
- Players can close the inventory and resume movement without unintended input remaining held.

## Later extensions

If the MVP is useful, consider stackable consumables, named storage containers, item-specific activities, and collectible sets. Add these only with clear rules for where items can be stored and how they behave in the existing free-roam game.
