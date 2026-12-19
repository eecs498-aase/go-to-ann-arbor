# Equipable pets for Go To Ann Arbor

## Player experience

Open **Pets** in the HUD to choose a **Dog**, **Cat**, or **Ferret**. The primary player can equip one pet at a time, switch pets, or choose **Unequip**. The choice is saved locally in the current browser or Lamp profile.

The pet rides in the passenger seat while you drive and is visible from the first-person view. On foot, it appears beside you, follows as you walk or run, and settles when you stop. It catches up after you teleport and rides with you when you change cars.

When game sound is on, the Dog occasionally barks, the Cat meows, and the Ferret makes a short series of dooks. You can hear them nearby on foot or in the passenger seat.

The pet waits offscreen while you bike, fly, boat, swim, or ride in a vehicle without passenger space. It rejoins you on dry ground or in a passenger car.

## Significant decisions

| Increment | Decision |
| --- | --- |
| 1 | Use the existing Pets menu on the desktop and compact HUDs. Give the primary player one equipped pet and an explicit **Unequip** action. Keep the menu open after a choice so the result is visible. |
| 1 | Save the choice in the current browser or Lamp profile under `equippedPet`. Preserve the current choice and show an error if a save fails. |
| 2 | Offer Dog, Cat, and Ferret with distinct procedural models. Keep Rabbit and Parrot visible as disabled **Coming soon** choices. Show the equipped species on the HUD beside the paw. |
| 3 | Have the pet follow on foot and ride in a passenger seat. Preserve the player's camera view when equipping. Have the pet wait offscreen during swimming and travel without a passenger seat, then rejoin automatically. |
| 3 | Bring the Ferret closer to the player and make it a little bigger. It follows 0.9 m to the side instead of 1.3 m, and its model dimensions are about 19% larger than the initial Ferret model. |

## Increment 1 · Choose and save a pet

### Acceptance criteria

1. Open the Pets menu from the desktop or compact HUD. Dog, Cat, Ferret, and **Unequip** are reachable using the game's mouse, keyboard, touch, and controller navigation.
2. Equip or switch pets. The menu stays open and exactly one enabled species is highlighted and marked **Equipped**. When several choices are made quickly, the last successful choice is selected.
3. Choose **Unequip**. The selection clears and the menu says **No pet equipped**.
4. Reload in the same browser or Lamp profile. Restore the saved species or the unequipped state. Missing and unrecognized values start unequipped.
5. If saving a switch or unequip fails, show **Could not save your pet choice** and preserve the previously equipped species. Reloading restores that same species.

## Increment 2 · HUD and procedural models

### Acceptance criteria

1. The visible Pets button shows a paw on both HUD layouts, including when unequipped.
2. The equipped name appears beside the paw with the menu closed and updates on each successful switch. Unequip clears the name. A failed save preserves it.
3. The saved name is visible before the menu opens on reload. Both buttons have an accessible name that includes the equipped species when applicable.
4. Rabbit and Parrot each show **Coming soon** and are disabled.
5. Dog, Cat, and Ferret have recognizable, distinct silhouettes. Each model supports idle, trotting, and seated poses with stable geometry and finite transforms.

## Increment 3 · Follow and ride

### Acceptance criteria

1. Equip Dog, Cat, and Ferret in turn and reload with a saved pet. At most one companion appears and it belongs to the primary player. Unequipping removes it. A failed switch or unequip preserves the existing companion.
2. On dry ground the pet is visible beside the player in the walking chase view, follows at walking and running speed, and settles when the player stops. The larger Ferret stays closer to the player's side.
3. The pet follows the ground and avoids solid obstacles, tries the opposite side when blocked, and catches up at a clear nearby spot after a teleport or when it falls far behind. If both arrival spots are blocked, it waits until one clears. It has no effect on player or traffic movement.
4. Equipping in a compact car or SUV leaves the current camera view selected. The Pets menu says **Dog is in the passenger seat**, or names the selected species. In **First-Person / Cockpit**, looking right reveals the seated pet.
5. Exiting, re-entering, or changing passenger cars moves the same companion between your side and the active passenger seat as travel changes, including when the chassis is replaced. There is at most one companion throughout.
6. Swimming, biking, flying, boating, and boarding a vehicle without a passenger seat put the pet offscreen. The menu says the pet will rejoin you on dry ground or in a passenger car. The pet returns automatically in either supported mode.

## Verification

Run the [browser regression suite](tests/README.md) for the picker, persistence, HUD, model poses, and companion controller. Use the [manual testing checklist](tests/pets-manual-checklist.md) to verify the feature in the full city, including physical-controller navigation and the rendered chase and cockpit views.
