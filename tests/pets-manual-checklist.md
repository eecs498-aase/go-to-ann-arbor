# Manual pet testing checklist

Use the [pet spec](../docs/features/pets.md) for the acceptance criteria. Run the checklist in the full city, using a fresh private browser window or a dedicated test profile.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory Web
```

Open [the local game](http://127.0.0.1:8000/) from that profile. Show the HUD with the eye button if needed. Record the build or revision, browser or Lamp version, device, and input method with the results.

## Increment 1 · Choose and save

- [ ] **First launch.** Open Pets with empty storage. Check for **No pet equipped**, the three available species, and **Unequip**.
- [ ] **Select and switch.** Click Dog, Cat, then Ferret. After each choice, the menu stays open and exactly one row is highlighted and marked **Equipped**. Close and reopen the menu to confirm the choice is still selected.
- [ ] **Keyboard.** Navigate to Pets and equip, switch, and unequip with keyboard controls. Confirm focus remains usable, the character stays still, and the menu dismisses with Escape.
- [ ] **Touch.** On a phone or touch viewport, repeat equip, switch, and unequip from the compact Pets button. Confirm every row is reachable and readable.
- [ ] **Controller.** With one controller connected, press View to open toolbar navigation. Use the D-pad to reach Pets and A to open it and select a pet. Switch, unequip, and dismiss with B. Confirm the character stays still while the menu is in use.
- [ ] **Persistence.** Equip Ferret, reload the game, and confirm Ferret remains equipped. Unequip and reload again. Confirm the menu shows **No pet equipped**.
- [ ] **Save failure.** Use the procedure below to try a failed switch and a failed unequip. Confirm the error, the previously selected row, and the saved choice after a reload.

### Simulate a save failure

In the private browser tab, equip Dog. Run this in that tab's developer console to fail writes for the pet choice.

```js
(() => {
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key === 'lamp.save.equippedPet') {
      throw new DOMException('Pet save test', 'QuotaExceededError');
    }
    return setItem.call(this, key, value);
  };
})();
```

Choose Cat, then **Unequip**. Both attempts should show **Could not save your pet choice** while Dog remains equipped in the menu and in the game. Reload to restore normal writes and confirm Dog is still selected.

## Increment 2 · HUD and models

- [ ] **Desktop and compact indicators.** With the menu closed, verify the paw is visible. Switch through all three pets and check that the name changes beside the paw. Unequip and check that the paw remains visible by itself.
- [ ] **Restored indicator.** Reload with a saved pet and confirm the species name appears on the HUD before opening the menu.
- [ ] **Screen reader.** Focus the Pets button on each layout with a screen reader. Check that its accessible name includes the equipped species, or says **Pets** when unequipped.
- [ ] **Unavailable choices.** Check that Rabbit and Parrot each display **Coming soon** and that selection stays on the equipped pet when you try either unavailable row.
- [ ] **Pose preview.** Open the [local model preview](http://127.0.0.1:8000/pet-preview.html). Inspect Dog, Cat, and Ferret in idle, trotting, and seated poses. Look for distinct silhouettes, steady idle movement, alternating steps, and stable seated poses.

## Increment 3 · Follow and ride

- [ ] **Visible on foot.** Near Main Street and William, step out of the car and equip Dog in the chase view. Confirm the model is beside the player and the Pets menu says **Dog is following you**. Walk, stop, and zoom the chase camera in moderately. Confirm the dog stays visible beside you.
- [ ] **Species and scale.** Walk with each species in turn. Confirm that switching replaces the previous model. Check that Ferret follows close by your side and its enlarged model is easy to see while you walk and after you stop.
- [ ] **Walk, run, and stop.** Start slowly, run, turn a corner, and stop. Confirm the pet keeps up, stays on the ground, and settles beside you when you stop.
- [ ] **Obstacle and recovery.** Walk beside a wall or parked car that blocks one flank and check that the pet uses the clear side. Equip in a narrow spot with both flanks blocked and check for the waiting message. Move into the open and confirm the pet reappears. Walk past traffic and confirm the pet leaves player and vehicle movement unaffected.
- [ ] **Teleport and reload.** Teleport on foot from downtown to the Diag. Confirm one pet appears at the new location. Reload there with the pet equipped and confirm it is restored in the walking view.
- [ ] **Compact car.** Enter a compact car with the camera in Chase and equip a pet. Confirm the view stays in Chase and the Pets menu names the passenger. Switch to **First-Person / Cockpit** and look right to see the seated pet.
- [ ] **SUV and car swaps.** Exit, re-enter, then get into an SUV. Repeat the cockpit check with a different species. Confirm the pet appears beside you on every exit, rides in the active car, and leaves the previous seat empty.
- [ ] **Unsupported travel.** With a pet equipped, try each of swimming, cycling, flying, paddling, and riding a motorcycle or bus. Confirm the pet is offscreen during each activity and the Pets menu says it will rejoin you.
- [ ] **Automatic return.** After swimming, walk onto dry ground. After another unsupported ride, enter a passenger car. In both cases the same pet returns without another selection.
- [ ] **Unequip and split screen.** Confirm Unequip removes the companion on foot and in a car. If two controllers are available, equip again and enter split screen. Confirm the primary player has the companion and the second player has no separate pet.

For a failure, capture the location, travel mode, camera preset, selected species, Pets menu status, and a screenshot or short recording. For a rendering issue, also record the graphics quality setting.
