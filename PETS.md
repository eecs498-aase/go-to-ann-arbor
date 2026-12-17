# Equipable pets for Go To Ann Arbor

## Player experience

Open **Pets** in the HUD to choose a **Dog**, **Cat**, or **Ferret**. The primary player can equip one pet at a time, switch pets, or choose **Unequip**. The choice is saved locally in the current browser or Lamp profile.

The pet rides in the passenger seat while you drive and is visible from the first-person view. On foot, it appears beside you, follows as you walk or run, and settles when you stop. It catches up after you teleport and rides with you when you change cars.

The pet waits offscreen while you bike, fly, boat, swim, or ride in a vehicle without passenger space. It rejoins you on dry ground or in a passenger car.

## Choosing a pet

```mermaid
flowchart TD
    A[Open Pets from the HUD] --> B[See all three pets and the current choice]
    B --> C[Choose a pet]
    B --> D[Choose Unequip]
    C --> E[Save the choice and mark it Equipped]
    D --> F[Save No pet equipped]
    E --> G[Close the menu and return to play]
    F --> G
    G --> H[Reopen or reload to see the saved choice]
```

## Increment 1 · Choose and save a pet

- Use the existing HUD, compact controls, and popover navigation. Show all three choices and an **Unequip** action. Keep the menu open after a selection so the player can see which row is marked **Equipped**.
- Use the Lamp save helpers with the `equippedPet` key. Store a species ID or `null`. Missing or unrecognized data starts with no pet equipped. If saving fails, show a message and keep the previous choice.
- Verify selection and switching, unequipping, and persistence after reload. Check the menu with mouse, keyboard, touch, and controller.

## Increment 2 · HUD and procedural models

The Pets buttons show the equipped name. Rabbit and Parrot each have a **Coming soon** badge inside the picker.

| Requirements | Acceptance | Tests |
| --- | --- | --- |
| R01–R02 | Both Pets buttons always show a paw while visible, including with no selection. | T15, T18, T23 |
| R03–R05 | Keep Dog visible with the menu closed, update immediately through Cat and Ferret, and clear the name on Unequip. Repeat on compact controls. | T16–T18, T23 |
| R06 | Restore the saved name before opening the menu. Unequipped and invalid saves show no name. | T19, T20, T24 |
| R07 | Failed switches and failed unequips preserve the previous name. | T21 |
| R08 | Screen readers announce the equipped species on both buttons. | T22 |
| R09 | Dog, Cat and Ferret have distinct procedural geometry. | T25, T27 |
| R10 | Each model supports idle, trotting and seated poses with finite transforms. | T26, T27 |

Run `python3 tests/pet_picker.py` for T01–T26. For T27 serve Web with `python3 -m http.server --directory Web` and open [the preview](http://localhost:8000/pet-preview.html). Inspect Dog, Cat and Ferret from top to bottom at a common display scale. Check silhouettes, breathing, diagonal foot movement and resting haunches.

## Future companion behavior

- Add procedural Rabbit and Parrot models. Rabbits hop. Parrots flap at low height and perch when stopped.
- Attach the companion to the active car's chassis and fit the pose to the cabin. Reattach it when the player changes cars or the car's model is replaced. Check the passenger seat from first person in a compact car and an SUV.
- On foot, follow a point behind and to one side of the player. Use the game's ground and collision queries, try the other side when blocked, and place the pet at a clear spot nearby after teleporting or when it falls far behind. The pet has no physical collision with players or traffic.
- Verify the pet follows and settles, avoids walls, rejoins after teleporting, and moves between foot travel and cars without leaving a duplicate.
