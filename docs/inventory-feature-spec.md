# Inventory Feature Spec

## Summary

Add a small, persistent inventory to Go To Ann Arbor. Players can pick up portable objects while on foot, carry them in an eight-slot inventory, select one to visibly hold, and put it back into the inventory or drop it into the world.

The feature should support relaxed city exploration. It does not add an economy, survival needs, combat, or mandatory objectives.

## Goals

- Let the player pick up and keep portable items found around Ann Arbor.
- Make carrying tangible: the selected item appears in the player's hand while walking.
- Let the player inspect, select, stow, use (when supported), and drop items.
- Preserve the inventory across reloads and mode changes.
- Work with keyboard, gamepad, and touch controls, including the existing split-screen mode.
- Keep the feature optional; the player can continue exploring without collecting anything.

## Player flow

1. While on foot, approach a supported item. Show a short contextual prompt with its name and the pickup action.
2. Use the existing context-sensitive interact action to pick it up. The item enters the inventory and disappears from the world.
3. Open the inventory to see item slots, names, and short descriptions. Select an item to hold it visibly.
4. Stow the held item to keep it in the inventory without showing it in the player's hand. If the item has a supported action, offer that action in the item's details.
5. Drop an item to place it on the ground nearby. It becomes a world item that can be picked up again.

## Inventory rules

- Capacity: eight slots per player.
- Each item occupies one slot in the first version. Stacks, weight, durability, and item condition are out of scope.
- The held item remains in its inventory slot; holding it does not create extra capacity.
- Picking up an item when the inventory is full leaves it in the world and shows a brief “Inventory full” message.
- Players can hold one item at a time. Changing the selected item stows the old one and holds the new one.
- Items only support actions explicitly defined for that item. Items without an action can be inspected, held, stowed, or dropped.
- Picking up, holding, or dropping items is available on foot. Entering a vehicle stows the held item. The inventory remains available after leaving the vehicle.
- Items cannot be picked up while playing golf, riding a bus, or otherwise in a locked activity state. The prompt should return when the player is free to interact.

## World items

- An object is storable only when its type is explicitly registered in the inventory item catalog as portable and inventory-eligible. Being visible, having a 3D model, or being interactive in another system does not make an object collectible.
- Each registered item type defines its stable type ID, display name, short description, world model, inventory icon, held model (or an explicit “not holdable” setting), and supported actions. A placed pickup separately defines its stable instance ID, type ID, world position, and initial availability.
- Only intentionally authored, portable objects are collectible. Do not make every street prop or building detail interactive. New collectible placements must be added to the pickup data; they are not inferred from map or city geometry.
- Vehicles, buses, golf balls, airport equipment, and other objects already controlled by their own gameplay systems are not inventory items by default. They can only be added through an explicit inventory definition and an integration that safely transfers ownership to and from inventory.
- The feature includes item content as well as inventory code: at least three authored item types and their world pickup placements must ship with the first version. Use lightweight code-built meshes or adapt suitable existing assets; each item also needs an icon and a hand-held representation if it can be held. Do not require external asset downloads for the MVP.
- Dropped items appear on the nearest safe ground surface, avoid placing inside walls or vehicles, and remain available to pick up.
- If a dropped item cannot be placed safely, keep it in the inventory and explain that it could not be dropped there.
- Inventory-full pickups remain at their original position.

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
- Add an Inventory panel with an eight-slot grid, item name and description, selected-item indicator, and actions for Hold/Stow, Use (when supported), Drop, and Close.
- Use the game's existing input/action mapping for interaction. Do not assign a new hard-coded key that conflicts with current controls. Provide a keyboard shortcut and gamepad binding through the same control system as other HUD actions.
- On touch, tapping an item selects it; clearly labeled buttons perform item actions.
- In split-screen, each player opens and changes their own inventory. Keep the panel within that player's view and prevent one player's actions from changing the other's inventory.
- Show short, non-blocking status messages for pickup, inventory full, item dropped, and item used. Do not rely on color alone to communicate selection or capacity.
- The panel must support keyboard focus, visible focus styling, and screen-reader labels for slots and actions.

## Save, restore, and reset

- Save each player's item IDs, selected/held item, and dropped world-item states with the existing player save data.
- Restore the inventory and dropped items after reload. A held item should return visibly in the player's hand; a stowed item should remain hidden.
- Keep inventory separate for each local player in split-screen.
- The existing **Reset game** action should restore the inventory and collectible world items to their initial state. Update the confirmation text so players know reset removes collected items.
- Handle missing or outdated save data by starting with an empty inventory and the default world-item state. Invalid item IDs should be skipped safely.

## MVP scope

- Inventory panel and eight slots.
- A small, curated set of at least three authored item types, with world models, inventory icons, held representations, and pickup placements.
- Pick up, inspect, hold, stow, and drop.
- Save and restore inventory and dropped items.
- Keyboard, gamepad, touch, and split-screen support.
- No item trading, crafting, shops, missions, item weight, stacking, or container storage in this version.

## Implementation plan

Work in this order so the pickup content and inventory rules are exercised together:

1. **Finalize starter content.** Confirm the three proposed item concepts, names, descriptions, appearance, and safe pickup locations. Check that each location is reachable on foot and does not obstruct traffic or an existing activity.
2. **Define item and pickup data.** Add a small catalog with stable type IDs and the required display, model, icon, held-model, and action fields. Add stable instance IDs and world positions for the initial pickups. Unregistered city props remain non-collectible.
3. **Build the item representations.** Create lightweight world and held meshes and matching inventory icons. Set hand offsets/scales per type. Keep the item meshes inexpensive and consistent with the city’s existing art style.
4. **Implement inventory state and interactions.** Add per-player eight-slot state, proximity prompts, pickup/full-inventory behavior, selecting/holding/stowing, dropping with safe-ground placement, and cleanup when entering or leaving activities and vehicles.
5. **Add the inventory interface and input.** Build the panel, slot selection and item actions; connect it to keyboard, gamepad, touch, and each split-screen player's controls. Ensure closing the panel releases its input focus cleanly.
6. **Persist and reset state.** Save per-player item IDs and held selection, plus world pickup and dropped-item state. Restore them after reload, tolerate old or invalid data, and make Reset Game restore the initial items with a clear confirmation.
7. **Verify the complete player flow.** Manually check pickup at all starter locations, full inventory, hold/stow/drop/re-pickup, safe placement, reload, mode changes, vehicle entry/exit, reset, touch, gamepad, and split-screen independence. Fix issues before adding more item types.

The first implementation should not add more item types until the three starter items work through the full pickup, inventory, held-model, save, and drop flows.

## Acceptance criteria

- A player can pick up an authored item on foot and see it appear in an inventory slot.
- Each starter item has a distinct world appearance, inventory icon, and visible held representation.
- A full inventory does not delete or move a world item.
- A selected item is visible in the player's hand; stowing it removes it from the hand without removing its inventory entry.
- Dropping an item creates a safely placed, reusable world pickup.
- Inventory and dropped items survive reload; switching travel modes does not lose items.
- Each split-screen player can manage their own inventory independently.
- Reset Game clearly warns that it restores the initial inventory and pickup locations.
- Players can close the inventory and resume movement without unintended input remaining held.

## Later extensions

If the MVP is useful, consider stackable consumables, named storage containers, item-specific activities, and collectible sets. Add these only with clear rules for where items can be stored and how they behave in the existing free-roam game.
