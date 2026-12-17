# Pet picker browser checks

Run from the repository root in a Python virtual environment.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium --only-shell
python3 tests/pet_picker.py
```

Each workflow starts with fresh Chromium storage. The test suite replaces
the city entry point with picker setup using the game's HTML, CSS, Lamp
storage and picker module. Touch uses a 390 × 844 viewport. This isolates
the picker from renderer startup, gameplay controls and menu positioning.
The console check ignores the optional Lamp build script missing
from a static checkout.

## Manual integration checks

Serve the game with `python3 -m http.server 8000 --bind 127.0.0.1 --directory Web`
and visit http://127.0.0.1:8000 in a fresh private window. Show the HUD
with the eye button if necessary.

- Click Pets, then Dog, Cat, and Unequip. Repeat by tapping the compact toolbar.
- On a physical controller press View, navigate to Pets with the D-pad,
  use A to open, equip, switch and unequip, then B to dismiss.
- For each input check readable labels, one highlight and Equipped label
  until unequipped, an open menu after selection, no unintended movement
  or jumps, and no unexpected console errors.
